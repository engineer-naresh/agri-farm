# Design

## Context

See `proposal.md` for motivation and scope. Today:
- `payments` models a single hop (`PENDING | SUCCESS | FAILED`) with providers `ESEWA | KHALTI | QR`.
- `consultation.controller.ts` stubs `ESEWA`/`KHALTI` as instant `SUCCESS`, unlocks `chat_rooms` immediately on payment (or on admin `verifyQrPayment`), and `acceptBooking` pre-inserts a dummy `ESEWA` row.
- `technician_documents`, `ai_request_images`, and `messages` use private transitional `BYTEA` columns (`file_data` / `image_data`) pending Supabase Storage credentials.
- `technician_profiles` has no receiving payout account details, and there is no single admin receiving account configuration table.

## Goals / Non-Goals

**Goals:**
- Route 100% of V1 consultation payments (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`) through one single admin receiving account with manual verification on both hops.
- Separate Hop 1 (`payments`: Farmer -> Admin) from Hop 2 (`payment_payouts`: Admin -> Technician) so retries on either hop never force the other party to redo valid work.
- Enforce exact `INT8` whole-NPR commission math on `FINAL` (`20%` kept by admin by default, snapshotted per payment).
- Guarantee chat unlocks only on `ADVANCE` payout `TECH_CONFIRMED` and locks immediately on `FINAL` payment `ADMIN_CONFIRMED`.
- Require technician payout account details during KYC submission and gate booking acceptance if an existing approved technician lacks them.

**Non-Goals:**
- Automated eSewa/Khalti webhook settlement or bank payout APIs (deferred to future phase; same Hop 2 payout table can be reused).
- Refunds, chargebacks, multi-currency support, or tax invoicing.
- Replacing transitional `BYTEA` private file storage with Supabase Storage in this change (keep `storage_bucket` + `storage_key` columns so swapping later is non-breaking).

## Decisions

### 1. Split Hop 1 (`payments`) and Hop 2 (`payment_payouts`)
- **Decision**: Extend `payments` for Hop 1 (Farmer -> Admin) and add `payment_payouts` (1:N from `payments`) for Hop 2 (Admin -> Technician).
- **Rationale**: A rejected farmer screenshot retries Hop 1 (`payments`) with a new `idempotency_key`. A technician dispute (`TECH_DISPUTED`) retries Hop 2 (`payment_payouts`) with a new admin transfer screenshot without invalidating the confirmed farmer payment.
- **Alternative considered**: Adding all payout columns directly onto `payments` — rejected because it mixes two actors' retry histories, weakens uniqueness constraints, and muddies timestamps/audit attribution.

### 2. State Machine & Booking Coupling
```text
HOP 1: payments (Farmer -> Admin)
  [Farmer submits + screenshot] --> AWAITING_ADMIN_REVIEW
                                      |-- (admin reject + reason) --> ADMIN_REJECTED (farmer retries)
                                      +-- (admin verify & confirm) -> ADMIN_CONFIRMED
                                          * FINAL: locks consultation chat immediately

HOP 2: payment_payouts (Admin -> Technician, only after Hop 1 is ADMIN_CONFIRMED)
  [Admin transfers + screenshot] -> SENT_AWAITING_TECH_CONFIRM
                                      |-- (tech dispute + reason) --> TECH_DISPUTED (admin re-transfers)
                                      +-- (tech verify receipt) ----> TECH_CONFIRMED
                                          * ADVANCE: bookings.status = CONFIRMED + create chat_rooms
```
- **Decision**: Keep `bookings.status` coarse (`ACCEPTED_AWAITING_ADVANCE` through both advance hops until `TECH_CONFIRMED` flips it to `CONFIRMED`).
- **Rationale**: Minimizes changes to booking overlap GiST exclusion (`bookings_no_overlap`) and existing booking queries, while detailed payment progress lives on `payments` + latest `payment_payouts`.

### 3. Database Schema & Migration (`sequelize-cli`)
- **Enums**:
  - `payment_provider`: add `'BANK_TRANSFER'` (now `ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`).
  - `payment_status`: introduce `'AWAITING_ADMIN_REVIEW'`, `'ADMIN_CONFIRMED'`, `'ADMIN_REJECTED'` (preserving existing `'PENDING'`, `'SUCCESS'`, `'FAILED'` during transition/backfill or migrating existing rows cleanly).
  - New `payout_status`: `'SENT_AWAITING_TECH_CONFIRM'`, `'TECH_CONFIRMED'`, `'TECH_DISPUTED'`.
- **New table `platform_payment_settings`** (singleton, `id` INT2 CHECK `id = 1`):
  - `receiving_method` (`payment_provider`), `account_name` VARCHAR(150), `account_number` VARCHAR(100), `bank_name` VARCHAR(150) nullable, `qr_storage_bucket`, `qr_storage_key`, `qr_mime_type` CHECK (`image/jpeg`, `image/png`), `qr_size_bytes`, `qr_file_data` BYTEA nullable, `final_commission_percent` INT2 DEFAULT 20 CHECK (0..100), `updated_by` UUID FK -> `users(id)`, `updated_at`.
- **Alter `technician_profiles`**:
  - `payout_method` (`payment_provider`) nullable at DB level (enforced required on KYC submit & booking accept so existing seeded rows don't fail migration), `payout_account_name`, `payout_account_number`, `payout_bank_name` nullable, `payout_qr_storage_bucket`, `payout_qr_storage_key`, `payout_qr_mime_type`, `payout_qr_size_bytes`, `payout_qr_file_data` BYTEA nullable.
- **Alter `payments`**:
  - Add `commission_percent_snapshot` INT2 NOT NULL DEFAULT 0 CHECK (0..100).
  - Add `admin_commission_amount` INT8 NOT NULL DEFAULT 0 CHECK (>= 0).
  - Add `technician_payout_amount` INT8 NOT NULL DEFAULT 0 CHECK (>= 0).
  - Add CHECK `payments_split_chk`: `admin_commission_amount + technician_payout_amount = amount` (for new/migrated rows where `technician_payout_amount` is backfilled to `amount` on legacy rows).
  - Add `screenshot_bucket`, `screenshot_key`, `screenshot_mime_type`, `screenshot_size_bytes`, `screenshot_file_data` BYTEA.
  - Add `reviewed_by` UUID FK -> `users(id)`, `reviewed_at` TIMESTAMPTZ, `rejection_reason` TEXT.
  - Replace/update partial unique index: `payments_one_confirmed_uq` on `(booking_id, payment_type) WHERE status IN ('ADMIN_CONFIRMED', 'SUCCESS')`.
- **New table `payment_payouts`**:
  - `id` UUID PK, `payment_id` UUID FK -> `payments(id)` ON DELETE RESTRICT, `booking_id` UUID FK -> `bookings(id)` ON DELETE RESTRICT, `technician_id` UUID FK -> `users(id)` ON DELETE RESTRICT, `amount` INT8 CHECK (>= 0), `currency` CHAR(3) DEFAULT `'NPR'`, `payout_method` (`payment_provider`), `reference_id` VARCHAR(120) nullable, `screenshot_bucket`, `screenshot_key`, `screenshot_mime_type`, `screenshot_size_bytes`, `screenshot_file_data` BYTEA, `status` (`payout_status`), `sent_by` UUID FK -> `users(id)`, `sent_at` TIMESTAMPTZ, `tech_verified_at` TIMESTAMPTZ nullable, `dispute_reason` TEXT nullable, `created_at`, `updated_at`.
  - Partial unique index `payouts_one_confirmed_uq` on `(payment_id) WHERE status = 'TECH_CONFIRMED'`.

### 4. Commission Calculation (`INT8` Whole NPR)
- For `ADVANCE`: `commissionPct = 0`, `adminCommissionAmount = 0`, `technicianPayoutAmount = amount`.
- For `FINAL`: read `final_commission_percent` from `platform_payment_settings` (default `20`), snapshot into `commission_percent_snapshot`, compute `adminCommissionAmount = Math.round((amount * commissionPct) / 100)`, `technicianPayoutAmount = amount - adminCommissionAmount`.
- Snapshot happens inside the DB transaction when Hop 1 is created so future changes to `final_commission_percent` never retroactively mutate historical payments.

### 5. Private Screenshot Storage & Validation
- Reuse `hasValidImageSignature` / `parseImageDataUrl` from `consultation.controller.ts` (PNG/JPEG only, magic-byte check, max 10 MB).
- List endpoints return only `hasScreenshot: boolean` (never raw bytes).
- Dedicated authenticated endpoints stream bytes with `Content-Type`, `Content-Disposition: inline`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.

### 6. API Surface (`/api/v1`)
- **Platform payment settings**:
  - `GET /payment-settings` (authenticated `FARMER`/`TECHNICIAN`/`ADMIN`): returns active receiving account details (no raw bytes) + `hasQrImage` + `finalCommissionPercent`.
  - `GET /payment-settings/qr` (authenticated): streams platform QR image inline.
  - `PUT /admin/payment-settings` (`ADMIN`): updates account details, optional QR upload, `finalCommissionPercent`; logs `UPDATE_PAYMENT_SETTINGS`.
- **Hop 1 — Farmer -> Admin**:
  - `POST /bookings/:id/payments` (`FARMER`): accepts `{ paymentType, provider, referenceId?, idempotencyKey?, screenshot: { name, dataUrl } }`. Creates `AWAITING_ADMIN_REVIEW` row, snapshots commission split, notifies active admins.
  - `GET /payments/:id/screenshot` (`ADMIN`, booking's `FARMER`, or assigned `TECHNICIAN`): streams Hop 1 screenshot.
  - `PATCH /admin/payments/:id/confirm` (`ADMIN`): verifies funds arrived -> `ADMIN_CONFIRMED`, logs `CONFIRM_PAYMENT`, notifies farmer; if `FINAL`, locks chat immediately.
  - `PATCH /admin/payments/:id/reject` (`ADMIN`): requires `reason` -> `ADMIN_REJECTED`, logs `REJECT_PAYMENT`, notifies farmer.
- **Hop 2 — Admin -> Technician**:
  - `POST /admin/payments/:id/payout` (`ADMIN`): accepts `{ payoutMethod, referenceId?, screenshot: { name, dataUrl } }`, creates `payment_payouts` row in `SENT_AWAITING_TECH_CONFIRM` for `technician_payout_amount`, logs `SEND_PAYOUT`, notifies technician.
  - `GET /payouts/:id/screenshot` (`ADMIN`, booking's `FARMER`, or assigned `TECHNICIAN`): streams Hop 2 screenshot.
  - `GET /technician/payouts` (`TECHNICIAN`): lists technician's incoming/historical payouts + summary net earnings.
  - `PATCH /technician/payouts/:id/confirm` (`TECHNICIAN`): sets `TECH_CONFIRMED`; if `ADVANCE`, atomically transitions `bookings.status = 'CONFIRMED'` and creates `chat_rooms` row; notifies admin and farmer.
  - `PATCH /technician/payouts/:id/dispute` (`TECHNICIAN`): requires `reason`, sets `TECH_DISPUTED`, notifies active admins.
- **Technician payout details**:
  - `PUT /technician/verification` & `PUT /technician/profile`: require/update payout details + optional QR image.
  - `GET /technician/payout-qr` (`TECHNICIAN` owner) & `GET /admin/technicians/:id/payout-qr` (`ADMIN`): stream payout QR inline.

### 7. Frontend Touchpoints
- **Farmer**:
  - `FarmerPaymentView.tsx`: loads `GET /payment-settings`, displays single admin account + QR preview, method selector (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`), optional ref code, mandatory PNG/JPEG screenshot uploader with preview.
  - `FarmerBookingsView.tsx`: displays Hop 1 / Hop 2 sub-statuses and Retry action when `ADMIN_REJECTED`.
  - `FarmerChatsView.tsx` & `TechnicianChatView.tsx`: lock composer when `finalConfirmed` (`FINAL` payment `ADMIN_CONFIRMED` or legacy `SUCCESS`).
- **Admin**:
  - New **Payment Settings** tab/section in Admin Portal (`AdminRecordsView` or dedicated route `/dashboard/admin/payment-settings`) for receiving account, QR image, and `final_commission_percent`.
  - `AdminRecordsView.tsx` Payments tab: shows Hop 1 screenshot modal + Confirm/Reject (with reason); for `ADMIN_CONFIRMED` rows shows commission split (`20%` admin / `80%` tech on `FINAL`), technician's payout details + QR preview, and Send Payout modal (screenshot upload + method + ref); displays `TECH_DISPUTED` badge + Re-send Payout action.
  - `AdminDashboardView.tsx`: summary cards for pending reviews, pending payouts, disputed payouts, gross collected, commission retained, and net payouts confirmed.
- **Technician**:
  - `TechnicianVerificationView.tsx` & `TechnicianProfileAvailabilityView.tsx`: required payout account form (method, account name, account number, bank name if `BANK_TRANSFER`, optional QR upload).
  - `TechnicianRequestDetailView.tsx`: shows payout status banner / prompt to add payout details before accepting.
  - `TechnicianDashboardView.tsx` (or new Payouts tab/section): shows incoming `SENT_AWAITING_TECH_CONFIRM` payouts with admin screenshot preview, Confirm Received / Report Not Received (with reason) buttons, and updates Earnings card to sum `TECH_CONFIRMED` net payouts.

## Risks / Trade-offs

- **[Risk] Slower chat unlock vs. instant gateway stub** -> Mitigation: Clear multi-step progress tracker on Farmer Bookings and Technician Request Detail, plus immediate `IN_APP` notifications for every handoff.
- **[Risk] Legacy rows in Supabase lack screenshots/payout details** -> Mitigation: Backfill `technician_payout_amount = amount` on existing `payments`, keep `payout_*` nullable at DB level (enforced at API level for new KYC submissions and booking accepts), and treat legacy `SUCCESS` rows as settled alongside `ADMIN_CONFIRMED`.
- **[Risk] Admin/technician misclicking Confirm without verifying bank/wallet** -> Mitigation: Keep explicit warning banners next to confirm buttons reminding reviewers that screenshots are evidence only, not proof of funds.
- **[Risk] Storing `BYTEA` screenshots increases Postgres size** -> Mitigation: Enforce 10 MB limit, keep `storage_bucket` + `storage_key` columns, and migrate binaries to Supabase Storage once credentials are provisioned.

## Migration Plan

1. Add migration `202612270001-two-hop-payment-verification.cjs`:
   - Add enum values (`payment_provider += 'BANK_TRANSFER'`, `payment_status += 'AWAITING_ADMIN_REVIEW' | 'ADMIN_CONFIRMED' | 'ADMIN_REJECTED'`, create `payout_status`). Note: PostgreSQL `ALTER TYPE ... ADD VALUE` cannot run inside a transaction block on older setups, so run enum additions outside transaction or in separate statements properly handled by Sequelize.
   - Create `platform_payment_settings` and seed singleton row `id = 1` with `final_commission_percent = 20`.
   - Alter `technician_profiles` and `payments` with new columns and backfill `technician_payout_amount = amount` before adding `payments_split_chk`.
   - Create `payment_payouts` and partial unique indexes `payments_one_confirmed_uq` and `payouts_one_confirmed_uq`.
2. Deploy backend endpoints before frontend switchover.
3. Update `openspec/specs/erd-relationships.md` and `openspec/specs/architecture-overview.md` to reflect the 20-table schema (`platform_payment_settings`, `payment_payouts`).
4. **Rollback**: Reverse API deploy and run migration `down()` (note: dropping enum values in PostgreSQL requires recreating types if rolled back cleanly).
