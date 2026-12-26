# scheduled-booking Specification

## Purpose
Manages scheduled consultation requests linking a farmer's diagnosis with an approved technician, enforcing fee snapshotting, atomic state transitions, and booking lifecycle notifications.

## Requirements

### Requirement: Create Scheduled Booking Request
A farmer SHALL be able to request a scheduled booking with an `APPROVED`, `AVAILABLE` technician, optionally linking one of the farmer's own `ai_requests` via the nullable `ai_request_id` and optionally attaching up to 5 PNG/JPEG photos (creating or extending an `ai_requests` photo set). The system MUST snapshot the technician's current `consultation_fee` into `consultation_fee_snapshot` and calculate `advance_amount` (20%) and `final_amount` (80%) inside a transaction (`INT8` whole NPR, enforcing `advance_amount + final_amount = consultation_fee_snapshot`, `farmer_id <> technician_id`, and `scheduled_end_at > scheduled_start_at`). The booking page SHALL support `?technicianId=<id>` to pre-select an approved technician for repeat bookings, falling back to the first available technician with a notice if the requested technician is unavailable or unapproved.

#### Scenario: Farmer requests valid scheduled booking
- **WHEN** a farmer books an approved technician for an open slot (with or without an `ai_request_id` or attached photos)
- **THEN** the system creates a `bookings` row with `status = PENDING_TECHNICIAN`, snapshots the fee and 20%/80% amounts, and notifies the technician

#### Scenario: Repeat booking pre-selects previously booked technician
- **WHEN** a farmer navigates to `/dashboard/farmer/book-technician?technicianId=<id>` for an approved technician
- **THEN** the booking form pre-selects that technician with fresh date, time slot, note, and photo inputs, and submitting creates a new `PENDING_TECHNICIAN` booking (no overlap constraint blocks completed bookings)

#### Scenario: Reject booking for unapproved technician or foreign AI request
- **WHEN** a farmer attempts to book a `PENDING`/`REJECTED`/`SUSPENDED` technician or attach an `ai_request_id` owned by another farmer
- **THEN** the system rejects the booking request

### Requirement: Server-Enforced Booking State Machine
All booking state transitions MUST run inside backend service methods using database transactions, rejecting invalid client-requested jumps. Allowed flow: `PENDING_TECHNICIAN` -> `ACCEPTED_AWAITING_ADVANCE` -> `CONFIRMED` -> `IN_PROGRESS` -> `COMPLETED`, with alternate/terminal states `REJECTED`, `EXPIRED`, `CANCELLED`, and `DISPUTED`. See [architecture-overview.md](../architecture-overview.md) for the full transition diagram.

#### Scenario: Technician accepts booking
- **WHEN** an approved technician with payout account details configured accepts a `PENDING_TECHNICIAN` booking
- **THEN** inside a single transaction the system sets `status = ACCEPTED_AWAITING_ADVANCE`, records `accepted_at`, creates no `payments` row yet, and notifies the farmer to pay the 20% advance to the single admin receiving account

#### Scenario: Technician without payout account blocked from accepting booking
- **WHEN** an approved technician missing payout account details attempts to accept a `PENDING_TECHNICIAN` booking
- **THEN** the system rejects the request with `400 Bad Request` prompting the technician to configure their payout account in profile first

#### Scenario: Technician rejects booking
- **WHEN** the assigned technician rejects a `PENDING_TECHNICIAN` booking
- **THEN** the system sets `status = REJECTED`, records `rejected_at`, notifies the farmer, and creates no payment record

#### Scenario: Reject invalid state jump
- **WHEN** any client attempts to move a `PENDING_TECHNICIAN` booking directly to `CONFIRMED` or `COMPLETED`
- **THEN** the system rejects the transition with an error

### Requirement: Problem Solved Outcome Definition
A linked `ai_requests` problem SHALL be counted as resolved/solved only when an associated booking reaches `COMPLETED` and the consultation outcome is recorded (currently appended to `bookings.farmer_note`). An AI response alone MUST NOT mark a problem as solved.

#### Scenario: Consultation completed with outcome
- **WHEN** the technician completes a `CONFIRMED` or `IN_PROGRESS` booking and submits an outcome note
- **THEN** the system transitions the booking to `COMPLETED`, records `completed_at`, and updates any linked `ai_requests` status to `RESOLVED`
