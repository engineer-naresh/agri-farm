# notifications-and-admin-analytics Specification

## Purpose
Persists in-app and email (with optional SMS adapter) notifications with delivery status tracking, and provides server-side aggregate admin analytics, operational monitoring, and audit logging.

## Requirements

### Requirement: Persistent Multi-Channel Notifications
The system SHALL record notifications in the `notifications` table with `user_id`, `type`, `title`, `body`, `channel` (`IN_APP`, `EMAIL`, or `SMS`), `status` (`PENDING`, `SENT`, `FAILED`, `READ`), `related_entity_type`, `related_entity_id`, `sent_at`, `read_at`, and `created_at`. One row SHOULD be created per channel to track independent delivery status. Users MUST only be able to read or mark read their own notifications.

#### Scenario: Booking event creates in-app and email notifications
- **WHEN** a booking is created, accepted, rejected, confirmed, or completed, or a technician KYC status changes
- **THEN** the system writes `IN_APP` and `EMAIL` notification records (and `SMS` when configured) and records delivery status (`SENT` or `FAILED`)

#### Scenario: User marks own notification as read
- **WHEN** an authenticated user marks their own notification read
- **THEN** the system updates `status = READ` and sets `read_at`

### Requirement: Server-Side Admin Analytics
The admin analytics endpoint SHALL compute all dashboard metrics using server-side aggregate SQL/Sequelize queries (never by loading all rows into the browser). Operational lists MUST be paginated and restricted to `ADMIN` users, covering user, technician, AI, booking, payment, commission, payout, rating, and notification failure aggregates.

#### Scenario: Admin retrieves analytics dashboard
- **WHEN** an `ADMIN` requests `/api/v1/admin/analytics`
- **THEN** the system returns aggregated platform metrics including `pendingPaymentReviews`, `pendingPayoutTransfers`, `disputedPayouts`, `grossCollected`, `adminCommissionRetained`, and `technicianPayoutsConfirmed` computed in PostgreSQL

#### Scenario: Non-admin blocked from analytics and operational lists
- **WHEN** a `FARMER` or `TECHNICIAN` requests admin analytics, technician verification lists, payment settings, or audit logs
- **THEN** the system rejects the request with `403 Forbidden`

### Requirement: Privileged Action Audit Log
All privileged administrative actions—including technician KYC approval/rejection/suspension, Hop 1 payment confirmation/rejection, Hop 2 payout transfers, platform payment settings updates, user activation toggles, dispute resolution, and exceptional chat access—MUST append an immutable `admin_action_logs` record containing `admin_id`, `action`, `entity_type`, `entity_id`, optional `reason`, `metadata` (JSONB), and `created_at`.

#### Scenario: Record manual QR payment verification
- **WHEN** an admin confirms or rejects an `AWAITING_ADMIN_REVIEW` Hop 1 payment submission (including QR payments)
- **THEN** the system updates the payment status transactionally and appends an `admin_action_logs` entry attributing the action (and reason on rejection) to that admin

#### Scenario: Record Hop 2 payout transfer and settings update
- **WHEN** an admin records a payout transfer screenshot or updates `platform_payment_settings`
- **THEN** the system appends an `admin_action_logs` entry with relevant payout or settings metadata

### Requirement: Two-Hop Payment Workflow Notifications
The system SHALL persist `IN_APP` notifications at every state transition of Hop 1 (`payments`) and Hop 2 (`payment_payouts`) so the next responsible party is prompted to act without manual polling across disconnected channels.

#### Scenario: Next actor notified on each payment transition
- **WHEN** a farmer submits a screenshot, an admin confirms or rejects it, an admin sends a payout transfer, or a technician confirms or disputes receipt
- **THEN** the system writes `notifications` rows addressed to the next actor (active admins on submission/dispute, farmer on confirm/reject/final settlement, assigned technician on payout sent, and both participants when `ADVANCE` payout unlocks chat)
