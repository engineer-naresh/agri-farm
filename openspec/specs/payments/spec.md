# payments Specification

## Purpose
Handles the two-installment consultation payment workflow (20% advance after acceptance, 80% final after completion), supporting eSewa, Khalti, and manually verified QR payments with idempotency, retry history, and server-side verification.

## Requirements

### Requirement: Two-Installment Payment Policy
Consultation fees MUST be split into two separate installments stored in `payments`: `ADVANCE` (20% of `consultation_fee_snapshot`) and `FINAL` (80% of `consultation_fee_snapshot`). Monetary values MUST use `INT8` whole NPR (never floating-point numbers), defaulting to `currency = 'NPR'`. An `ADVANCE` payment request MUST NOT be created until the technician accepts the booking.

#### Scenario: Advance created only after acceptance
- **WHEN** a farmer submits a booking in `PENDING_TECHNICIAN` status
- **THEN** no payment is collected or requested until the technician transitions the booking to `ACCEPTED_AWAITING_ADVANCE`

#### Scenario: Final installment created on completion
- **WHEN** a consultation transitions to `COMPLETED` (or technician requests final settlement per policy)
- **THEN** the system creates a `FINAL` payment request for 80% of `consultation_fee_snapshot`

### Requirement: Multiple Payment Attempts and Single Successful Installment
The system SHALL allow multiple `payments` rows for the same `(booking_id, payment_type)` so failed attempts can be retried without overwriting history. The database MUST enforce at most one `SUCCESS` payment per `(booking_id, payment_type)` (via `payments_one_success_uq`) and unique `(provider, transaction_id)` when present (`payments_txn_uq`). Every payment initiation MUST carry a unique `idempotency_key`.

#### Scenario: Retry after failed advance payment
- **WHEN** an `ADVANCE` payment attempt fails
- **THEN** the failed row remains persisted with `status = FAILED` and `failure_reason`, the booking stays `ACCEPTED_AWAITING_ADVANCE`, and the farmer can initiate a new attempt with a new `idempotency_key`

#### Scenario: Duplicate callback ignored idempotently
- **WHEN** a provider webhook/callback delivers the same verified success event twice
- **THEN** the system does not duplicate payment settlement or double-confirm the booking

### Requirement: Server-Side Payment Verification
The backend MUST NEVER trust frontend success redirects or user-uploaded payment screenshots as proof of payment.
- For `ESEWA` and `KHALTI`, the backend MUST verify callbacks/status against the provider's server-side API/signature.
- For `QR` payments, V1 MUST require manual admin verification (recorded in `admin_action_logs`) before setting `status = SUCCESS`.

#### Scenario: Verified advance confirms booking
- **WHEN** an `ADVANCE` payment is verified as `SUCCESS` on an `ACCEPTED_AWAITING_ADVANCE` booking
- **THEN** inside a database transaction the system sets `payments.status = SUCCESS` and `verified_at`, transitions `bookings.status` to `CONFIRMED`, creates the booking's single `chat_rooms` record, and notifies both participants

#### Scenario: Unverified QR screenshot submitted
- **WHEN** a farmer submits a QR payment reference or screenshot
- **THEN** the payment remains `PENDING` until an admin verifies and approves it
