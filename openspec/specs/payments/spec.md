# payments Specification

## Purpose
Handles the two-installment consultation payment workflow (20% advance after acceptance, 80% final after completion) through a single admin receiving account with two-hop manual screenshot verification (Farmer -> Admin -> Technician), final-installment platform commission splitting, idempotency, and retry history.

## Requirements

### Requirement: Two-Installment Payment Policy
Consultation fees MUST be split into two installments in `payments`: `ADVANCE` (20% of `consultation_fee_snapshot`) and `FINAL` (80% of `consultation_fee_snapshot`). Monetary values MUST use `INT8` whole NPR (never floats), defaulting to `currency = 'NPR'`. An `ADVANCE` payment row MUST NOT be created until the farmer submits payment proof after technician acceptance.

#### Scenario: Advance created only after acceptance
- **WHEN** a farmer submits a booking in `PENDING_TECHNICIAN` status or a technician accepts it into `ACCEPTED_AWAITING_ADVANCE`
- **THEN** no `payments` row is created until the farmer submits payment proof to the single admin receiving account

#### Scenario: Final installment created on completion
- **WHEN** a consultation transitions to `COMPLETED`
- **THEN** the farmer can submit a `FINAL` payment for 80% of `consultation_fee_snapshot` to the single admin receiving account

### Requirement: Multiple Payment Attempts and Single Successful Installment
The system SHALL allow multiple `payments` rows for the same `(booking_id, payment_type)` so rejected attempts can be retried without overwriting history. The database MUST enforce at most one `ADMIN_CONFIRMED` payment per `(booking_id, payment_type)` and unique `(provider, transaction_id)` when present. Every submission MUST carry a unique `idempotency_key`.

#### Scenario: Retry after failed advance payment
- **WHEN** an admin rejects a farmer's payment submission with a reason
- **THEN** the rejected row remains persisted with `status = ADMIN_REJECTED` and `rejection_reason`, and the farmer can submit a new attempt with a new `idempotency_key`

#### Scenario: Duplicate callback ignored idempotently
- **WHEN** the same `idempotency_key` or verified payment event is submitted twice
- **THEN** the system does not create a duplicate `payments` row or duplicate settlement

### Requirement: Server-Side Payment Verification
The backend MUST NEVER treat frontend redirects or uploaded screenshots alone as automatic proof of payment. In V1, every payment method (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`) MUST route through the single admin receiving account and use the two-hop manual verification flow: Hop 1 (Farmer -> Admin) in `payments` and Hop 2 (Admin -> Technician) in `payment_payouts`.

#### Scenario: Unverified QR screenshot submitted
- **WHEN** a farmer pays the admin account using any supported method (`ESEWA`, `KHALTI`, `QR`, or `BANK_TRANSFER`) and uploads a valid PNG/JPEG screenshot
- **THEN** the payment remains `AWAITING_ADMIN_REVIEW` until an admin verifies funds in the admin account and confirms or rejects it

#### Scenario: Admin confirms or rejects Hop 1 payment
- **WHEN** an admin checks the single admin account and confirms a payment
- **THEN** `payments.status` becomes `ADMIN_CONFIRMED` with `reviewed_by` and `reviewed_at` inside a transaction and an `admin_action_logs` entry is recorded; rejection requires a non-empty `rejection_reason`

#### Scenario: Verified advance confirms booking
- **WHEN** an admin confirms an `ADVANCE` payment, transfers the payout with a screenshot, and the assigned technician confirms receipt
- **THEN** inside a transaction `payment_payouts.status` becomes `TECH_CONFIRMED`, `bookings.status` transitions to `CONFIRMED`, and the booking's unique `chat_rooms` record is created

### Requirement: Final Payment Commission Split
For `ADVANCE` payments, the admin commission MUST be `0%` (`technician_payout_amount = amount`). For `FINAL` payments, the system MUST snapshot `commission_percent_snapshot` from `platform_payment_settings.final_commission_percent` (default `20`), compute `INT8` whole-NPR amounts with `admin_commission_amount = ROUND(amount * pct / 100)` and `technician_payout_amount = amount - admin_commission_amount`, and enforce `admin_commission_amount + technician_payout_amount = amount`.

#### Scenario: Calculate split on Rs 1000 booking
- **WHEN** a Rs 1000 booking has `ADVANCE` (Rs 200) and `FINAL` (Rs 800) with default `20%` final commission
- **THEN** `ADVANCE` yields `admin_commission_amount = 0` and `technician_payout_amount = 200`, and `FINAL` yields `admin_commission_amount = 160` and `technician_payout_amount = 640`

### Requirement: Admin-to-Technician Payout Verification
After Hop 1 is `ADMIN_CONFIRMED`, the admin SHALL transfer `technician_payout_amount` to the technician's profile payout account and upload a PNG/JPEG transfer screenshot (plus optional reference code and method) creating a `payment_payouts` row in `SENT_AWAITING_TECH_CONFIRM`. Each payout row snapshots recipient account details (`recipient_account_name`, `recipient_account_number`, optional `recipient_bank_name`). The database MUST enforce at most one `TECH_CONFIRMED` payout per `payment_id`.

#### Scenario: Technician confirms receipt of payout
- **WHEN** the assigned technician verifies funds arrived and clicks confirm on a `SENT_AWAITING_TECH_CONFIRM` payout
- **THEN** the system sets `status = TECH_CONFIRMED` and `tech_verified_at`

#### Scenario: Technician disputes payout without forcing farmer retry
- **WHEN** the assigned technician reports funds were not received with a required `dispute_reason`
- **THEN** `payment_payouts.status` becomes `TECH_DISPUTED`, the Hop 1 `payments` row stays `ADMIN_CONFIRMED`, and the admin can create a new payout attempt with updated proof

### Requirement: Single Admin Receiving Account Settings
The platform SHALL maintain a singleton `platform_payment_settings` record editable only by `ADMIN` users storing the receiving payment method, account holder name, account number/ID, optional bank name, optional PNG/JPEG QR image, and `final_commission_percent` (default `20`, range `0..100`). Every update MUST append an `admin_action_logs` entry.

#### Scenario: Farmer views admin receiving account before paying
- **WHEN** an authenticated farmer opens the payment screen for an accepted or completed booking
- **THEN** the system returns the active `platform_payment_settings` receiving details and private QR image preview so the farmer sends funds only to the single admin account

#### Scenario: Non-admin blocked from editing payment settings
- **WHEN** a `FARMER` or `TECHNICIAN` attempts to update `platform_payment_settings`
- **THEN** the system rejects the request with `403 Forbidden`

### Requirement: Private Payment Screenshot Validation and Access
All Hop 1 farmer screenshots, Hop 2 admin payout screenshots, and platform QR images MUST be validated server-side as PNG or JPEG (MIME type, magic-byte signature, max 10 MB) and served exclusively through RBAC-protected endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.

#### Scenario: Reject invalid screenshot file
- **WHEN** a farmer or admin uploads a non-PNG/JPEG file, corrupted signature, or file exceeding 10 MB
- **THEN** the system rejects the request with `400 Bad Request`

#### Scenario: Block unauthorized screenshot access
- **WHEN** a user who is neither an `ADMIN` nor a participant of the booking requests a payment or payout screenshot
- **THEN** the system denies access with `403 Forbidden`
