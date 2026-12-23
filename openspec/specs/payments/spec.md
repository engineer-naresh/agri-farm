# payments Specification

## Purpose
Handles the two-installment consultation payment workflow (20% advance after acceptance, 80% final after completion), supporting eSewa, Khalti, and manually verified QR payments with idempotency, retry history, and server-side verification.

## Requirements

### Requirement: Two-Installment Payment Policy
Consultation fees MUST be split into two separate installments stored in `Payment`: `ADVANCE` (20% of `consultationFeeSnapshot`) and `FINAL` (80% of `consultationFeeSnapshot`). Monetary values MUST use `DECIMAL` (or integer paisa), never floating-point numbers, defaulting to currency `NPR`. An `ADVANCE` payment request MUST NOT be created until the technician accepts the booking.

#### Scenario: Advance created only after acceptance
- **WHEN** a farmer submits a booking in `PENDING_TECHNICIAN` status
- **THEN** no payment is collected or requested until the technician transitions the booking to `ACCEPTED_AWAITING_ADVANCE`

#### Scenario: Final installment created on completion
- **WHEN** a consultation transitions to `COMPLETED` (or technician requests final settlement per policy)
- **THEN** the system creates a `FINAL` payment request for 80% of `consultationFeeSnapshot`

### Requirement: Multiple Payment Attempts and Single Successful Installment
The system SHALL allow multiple `Payment` rows for the same `(bookingId, paymentType)` so failed attempts can be retried without overwriting history. The database MUST enforce at most one `SUCCESS` payment per `(bookingId, paymentType)` (via a partial unique SQL index in a Sequelize migration and transactional checks). Every payment initiation MUST carry a unique `idempotencyKey`.

#### Scenario: Retry after failed advance payment
- **WHEN** an `ADVANCE` payment attempt fails
- **THEN** the failed row remains persisted with `status = FAILED` and `failureReason`, the booking stays `ACCEPTED_AWAITING_ADVANCE`, and the farmer can initiate a new attempt with a new `idempotencyKey`

#### Scenario: Duplicate callback ignored idempotently
- **WHEN** a provider webhook/callback delivers the same verified success event twice
- **THEN** the system does not duplicate payment settlement or double-confirm the booking

### Requirement: Server-Side Payment Verification
The backend MUST NEVER trust frontend success redirects or user-uploaded payment screenshots as proof of payment.
- For `ESEWA` and `KHALTI`, the backend MUST verify callbacks/status against the provider's server-side API/signature.
- For `QR` payments, V1 MUST require manual admin verification (recorded in `AdminAuditLog`) before setting `status = SUCCESS`.

#### Scenario: Verified advance confirms booking
- **WHEN** an `ADVANCE` payment is verified as `SUCCESS` on an `ACCEPTED_AWAITING_ADVANCE` booking
- **THEN** inside a database transaction the system sets `Payment.status = SUCCESS` and `verifiedAt`, transitions `Booking.status` to `CONFIRMED`, creates/enables the booking's single `ChatRoom`, and notifies both participants

#### Scenario: Unverified QR screenshot submitted
- **WHEN** a farmer submits a QR payment reference or screenshot
- **THEN** the `Payment` remains `PENDING` until an admin verifies and approves it
