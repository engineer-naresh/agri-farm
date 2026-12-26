# Tasks

## 1. Database Migration & Schema

- [x] 1.1 Create Sequelize migration `backend/src/migrations/202612270001-two-hop-payment-verification.cjs` adding enum values (`payment_provider += 'BANK_TRANSFER'`, `payment_status += 'AWAITING_ADMIN_REVIEW' | 'ADMIN_CONFIRMED' | 'ADMIN_REJECTED'`, new `payout_status`), creating `platform_payment_settings` (seeded singleton `id = 1`, `final_commission_percent = 20`), adding payout columns to `technician_profiles`, adding commission/screenshot/review columns and `payments_split_chk` to `payments` (backfilling legacy rows), creating `payment_payouts`, and adding `payments_one_confirmed_uq` and `payouts_one_confirmed_uq`; verify `npx sequelize-cli db:migrate` succeeds cleanly on Postgres.
- [x] 1.2 Add a shared image validation helper (PNG/JPEG MIME check, magic-byte signature, max 10 MB) in `backend/src/shared/` reused by payment screenshots, payout screenshots, and QR images; verify invalid MIME types, spoofed signatures, and oversized payloads return `400 Bad Request`.

## 2. Backend: Platform Payment Settings & Technician Payout Details

- [x] 2.1 Implement `GET /api/v1/payment-settings`, `GET /api/v1/payment-settings/qr`, and `PUT /api/v1/admin/payment-settings` (RBAC `ADMIN`, logs `UPDATE_PAYMENT_SETTINGS` in `admin_action_logs`); verify non-admins receive `403 Forbidden` and updates persist and stream the QR image with `private, no-store` headers.
- [x] 2.2 Update technician KYC submission (`submitTechnicianVerification`) and profile endpoints (`getTechnicianProfile`, `updateTechnicianProfile`) to require `payout_method`, `payout_account_name`, `payout_account_number` (plus `payout_bank_name` for `BANK_TRANSFER`) and support optional PNG/JPEG `payout_qr`; add `GET /api/v1/technician/payout-qr` and `GET /api/v1/admin/technicians/:id/payout-qr` with RBAC checks and verify missing payout fields return `400 Bad Request`.

## 3. Backend: Booking Guard, Hop 1 (`payments`), Hop 2 (`payment_payouts`), and Chat Locking

- [x] 3.1 Update `acceptBooking` in `backend/src/feature/consultation/consultation.controller.ts` to stop pre-inserting a dummy `ESEWA` row and reject acceptance with `400 Bad Request` if the technician lacks payout details; verify accepted bookings enter `ACCEPTED_AWAITING_ADVANCE` with zero `payments` rows.
- [x] 3.2 Replace stubbed `payBookingInstallment` with Hop 1 submission (`POST /api/v1/bookings/:id/payments`) accepting `paymentType`, `provider`, optional `referenceId`, `idempotencyKey`, and required PNG/JPEG `screenshot`; snapshot `commission_percent_snapshot` (`0` for `ADVANCE`, `platform_payment_settings.final_commission_percent` for `FINAL`), enforce whole-NPR `INT8` split, set status `AWAITING_ADMIN_REVIEW`, notify active admins, and add `GET /api/v1/payments/:id/screenshot` with participant/`ADMIN` RBAC; verify duplicate `idempotency_key` is idempotent and `ESEWA`/`KHALTI` never auto-succeed.
- [x] 3.3 Replace `verifyQrPayment` in `backend/src/feature/roles/admin/admin.controller.ts` with `PATCH /api/v1/admin/payments/:id/confirm` and `PATCH /api/v1/admin/payments/:id/reject` (required `reason`), logging to `admin_action_logs`, notifying the farmer, and locking chat immediately when `FINAL` becomes `ADMIN_CONFIRMED` (without creating `chat_rooms` on `ADVANCE`); verify retry submission works after `ADMIN_REJECTED`.
- [x] 3.4 Implement Hop 2 admin payout transfer (`POST /api/v1/admin/payments/:id/payout`) with required PNG/JPEG transfer screenshot, `GET /api/v1/payouts/:id/screenshot`, and technician endpoints (`GET /api/v1/technician/payouts`, `PATCH /api/v1/technician/payouts/:id/confirm`, `PATCH /api/v1/technician/payouts/:id/dispute` with required `reason`); inside a transaction, `ADVANCE` payout `TECH_CONFIRMED` transitions `bookings.status` to `CONFIRMED`, creates `chat_rooms`, and notifies both parties; verify `TECH_DISPUTED` leaves Hop 1 `ADMIN_CONFIRMED` so admin can re-transfer.
- [x] 3.5 Update `listMyBookings`, `listMyChatRooms`, `getBookingMessages`, and `postBookingMessage` to return granular Hop 1/Hop 2 statuses, `finalConfirmed` chat-lock flag, and reject new messages with `403 Forbidden` once `FINAL` is `ADMIN_CONFIRMED` (or legacy `SUCCESS`).
- [x] 3.6 Update `getAdminAnalytics` and `listAdminPayments` to include `pendingPaymentReviews`, `pendingPayoutTransfers`, `disputedPayouts`, `grossCollected`, `adminCommissionRetained`, `technicianPayoutsConfirmed`, commission split fields, technician payout details, and `hasScreenshot` flags; verify `pnpm build` / `tsc --noEmit` passes in `backend/`.

## 4. Frontend: Farmer, Technician, and Admin Flows

- [x] 4.1 Update `client/lib/api.ts` types and API helpers for platform payment settings, Hop 1 screenshot submission/preview, admin confirm/reject/payout endpoints, technician payout profile/confirmation/dispute endpoints, and `finalConfirmed` chat lock flag.
- [x] 4.2 Update `FarmerPaymentView.tsx` and `FarmerBookingsView.tsx` to display the single admin receiving account and QR image, method picker (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`), mandatory screenshot uploader with preview, granular Hop 1/Hop 2 status badges, and Retry flow on `ADMIN_REJECTED`.
- [x] 4.3 Update `TechnicianVerificationView.tsx` and `TechnicianProfileAvailabilityView.tsx` to require payout account details (+ optional QR image); update `TechnicianRequestDetailView.tsx` to prompt missing payout details before accepting; update `TechnicianDashboardView.tsx` (and/or add a Payouts panel) to review admin transfer screenshots, confirm/dispute payouts, and calculate earnings from `TECH_CONFIRMED` net payouts.
- [x] 4.4 Add Admin Payment Settings UI (receiving account, QR upload, `final_commission_percent` editor), update `AdminRecordsView.tsx` Payments tab with screenshot viewer modals, Confirm/Reject controls, commission breakdown + technician payout account preview + Send/Re-send Payout modal, and update `AdminDashboardView.tsx` summary cards.
- [x] 4.5 Update `FarmerChatsView.tsx` and `TechnicianChatView.tsx` to reflect `finalConfirmed` chat locking and update empty-state copy to state chat unlocks after the technician confirms the 20% advance payout; verify `tsc --noEmit` and `eslint` pass in `client/`.

## 5. End-to-End Verification

- [ ] 5.1 Walk through a full `ADVANCE` + `FINAL` cycle end to end (booking accept -> Hop 1 farmer screenshot -> reject & retry -> admin confirm -> `FINAL` locks chat -> Hop 2 admin payout screenshot -> tech dispute & re-transfer -> tech confirm unlocks chat on `ADVANCE` and settles net 80% of `FINAL` with 20% kept by admin) and verify `admin_action_logs`, `notifications`, and `INT8` split invariants match expected totals.

## Workflow follow-up

- Sync delta specs and archive `two-hop-payment-verification` after implementation is verified.
- Update `openspec/config.yaml` separately to remove "tax/commission structure" from deferred Phase 2 decisions if desired.
