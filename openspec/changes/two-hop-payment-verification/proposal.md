# Proposal

## Why

Agri-Farm currently marks `ESEWA` and `KHALTI` payments as instant `SUCCESS`, unlocks consultation chat before the technician actually receives funds, and relies on a text-only reference code for `QR` payments. To maintain financial transparency and centralized money management, every farmer payment (both 20% advance and 80% final) must flow through a single admin receiving account with screenshot-based manual verification across both hops (Farmer -> Admin -> Technician), keeping a 20% platform commission on the final installment.

## What Changes

- **BREAKING**: Replace instant-stub gateway verification and single-hop QR verification with one unified V1 manual two-hop payment workflow for every payment method (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`). `provider` records the payment rail used by the farmer.
- Introduce a **two-hop escrow/verification ledger**:
  - **Hop 1 (`payments`, Farmer -> Admin)**: Farmer pays the single admin receiving account and uploads a PNG/JPEG payment screenshot (plus optional transaction reference). Admin inspects the screenshot, confirms actual funds arrived (`ADMIN_CONFIRMED`), or rejects with a required reason (`ADMIN_REJECTED`, allowing retry).
  - **Hop 2 (`payment_payouts`, Admin -> Technician)**: After admin confirms Hop 1, admin transfers `technician_payout_amount` to the technician's profile payout account and uploads a transfer screenshot (plus optional reference/method). Technician inspects the screenshot, verifies actual funds arrived (`TECH_CONFIRMED`), or reports an issue (`TECH_DISPUTED`, allowing admin to re-transfer with new proof without requiring the farmer to re-pay).
- Add **final-installment commission**: Admin retains **20% of the `FINAL` payment** (`0%` on `ADVANCE`). Snapshotted `commission_percent_snapshot`, `admin_commission_amount`, and `technician_payout_amount` use `INT8` whole NPR with `admin_commission_amount + technician_payout_amount = amount`.
- Add **`platform_payment_settings`** singleton table editable from the Admin Portal (receiving method, account name, account number, optional bank name, QR image, and `final_commission_percent` defaulting to `20`). All updates append to `admin_action_logs`.
- Require **technician payout account details** on `technician_profiles` (`payout_method`, `payout_account_name`, `payout_account_number`, optional `payout_bank_name`, optional `payout_qr_*`) during KYC verification submission. Existing approved technicians without payout details are prompted to add them before accepting new bookings.
- **BREAKING**: Change **chat unlock and lock timing**:
  - Chat unlocks (`bookings.status = 'CONFIRMED'` + `chat_rooms` row creation) **only** when the technician confirms receipt (`TECH_CONFIRMED`) of the `ADVANCE` payout.
  - Chat locks as soon as the admin confirms (`ADMIN_CONFIRMED`) the `FINAL` payment.
- Stop pre-inserting a dummy `ESEWA` `PENDING` payment row inside `acceptBooking`; create Hop 1 `payments` rows only when the farmer submits payment evidence.
- Update technician earnings calculations to sum `TECH_CONFIRMED` net payouts rather than gross booking fees.
- Add persistent `IN_APP` notifications and `admin_action_logs` audit entries for every state transition across both hops and platform payment settings changes.

## Capabilities

### New Capabilities
<!-- None; all changes extend or replace existing domain capabilities. -->

### Modified Capabilities
- `payments`: Replace instant-stub/single-hop rules with the unified manual two-hop workflow (`payments` + `payment_payouts`), symmetric screenshot evidence, 20% `FINAL` commission split, `platform_payment_settings`, and separate retry invariants.
- `consultation-chat-and-reviews`: Update chat room creation/unlock to occur on `ADVANCE` payout `TECH_CONFIRMED`, and chat lock to occur on `FINAL` payment `ADMIN_CONFIRMED`.
- `scheduled-booking`: Remove pre-creation of dummy `ADVANCE` payment rows on booking acceptance and require technician payout details before accepting new bookings.
- `identity-and-profiles`: Require technicians to provide receiving payout account details during KYC verification submission and expose them to admins for payout transfers.
- `notifications-and-admin-analytics`: Add notifications for all Hop 1 / Hop 2 transitions, audit logging for payout/commission/settings actions, and gross/commission/payout aggregate metrics.

## Impact

- **Database & Migrations (`backend/src/migrations/`)**: New migration extending `payments`, `technician_profiles`, and enum types (`payment_provider` += `BANK_TRANSFER`; new `payment_status` values; new `payout_status` enum), and adding `payment_payouts` and `platform_payment_settings` tables. Screenshots use the repo's transitional private `BYTEA` pattern (`storage_bucket`, `storage_key`, `mime_type`, `size_bytes`, `file_data`) pending Supabase Storage credentials.
- **Backend API (`backend/src/feature/`)**: Consultation (`acceptBooking`, payment submission/screenshot upload, chat lock/unlock), Technician (profile & KYC payout details, incoming payout list/screenshot/confirm/dispute), and Admin (payment settings & QR image, Hop 1 confirm/reject, Hop 2 payout send/screenshot, updated analytics).
- **Frontend (`client/components/`, `client/app/`, `client/lib/api.ts`)**: Farmer payment & booking views, Technician KYC/profile/dashboard/payouts views, Admin payment settings & records/payout modal views, and chat lock state updates.
- **Documentation**: Baseline specs synced on archive; `openspec/specs/architecture-overview.md` and `openspec/specs/erd-relationships.md` updated to reflect the new architecture and tables. Note: `openspec/config.yaml` still lists commission structure as deferred Phase 2 and should be updated separately by the project maintainer when ready.
