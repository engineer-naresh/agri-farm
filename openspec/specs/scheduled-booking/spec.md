# scheduled-booking Specification

## Purpose
Manages scheduled consultation requests linking a farmer's diagnosis with an approved technician, enforcing fee snapshotting, atomic state transitions, and booking lifecycle notifications.

## Requirements

### Requirement: Create Scheduled Booking Request
A farmer SHALL be able to request a scheduled booking with an `APPROVED`, `AVAILABLE` technician for one of the farmer's own diagnoses. The system MUST snapshot the technician's current `consultationFee` into `consultationFeeSnapshot` and calculate `advanceAmount` (20%) and `finalAmount` (80%) inside a transaction.

#### Scenario: Farmer requests valid scheduled booking
- **WHEN** a farmer books an approved technician for an open slot with a diagnosis they own
- **THEN** the system creates a `Booking` with `status = PENDING_TECHNICIAN`, snapshots the fee and 20%/80% amounts, and notifies the technician

#### Scenario: Reject booking for unapproved technician or foreign diagnosis
- **WHEN** a farmer attempts to book a `PENDING`/`REJECTED`/`SUSPENDED` technician or attach a diagnosis owned by another farmer
- **THEN** the system rejects the booking request

### Requirement: Server-Enforced Booking State Machine
All booking state transitions MUST run inside backend service methods using database transactions, rejecting invalid client-requested jumps. Allowed flow: `PENDING_TECHNICIAN` -> `ACCEPTED_AWAITING_ADVANCE` -> `CONFIRMED` -> `IN_PROGRESS` -> `COMPLETED`, with alternate/terminal states `REJECTED`, `EXPIRED`, `CANCELLED`, and `DISPUTED`. See [architecture-overview.md](../architecture-overview.md) for the full transition diagram.

#### Scenario: Technician accepts booking
- **WHEN** the assigned approved technician accepts a `PENDING_TECHNICIAN` booking
- **THEN** inside a single transaction the system sets `status = ACCEPTED_AWAITING_ADVANCE`, records `acceptedAt`, creates an `ADVANCE` payment request for 20%, and notifies the farmer

#### Scenario: Technician rejects booking
- **WHEN** the assigned technician rejects a `PENDING_TECHNICIAN` booking
- **THEN** the system sets `status = REJECTED`, records `rejectedAt`, notifies the farmer, and creates no payment record

#### Scenario: Reject invalid state jump
- **WHEN** any client attempts to move a `PENDING_TECHNICIAN` booking directly to `CONFIRMED` or `COMPLETED`
- **THEN** the system rejects the transition with an error

### Requirement: Problem Solved Outcome Definition
A diagnosis/problem SHALL be counted as resolved/solved only when an associated booking reaches `COMPLETED` and a `resolutionOutcome` is recorded by the technician or farmer. An AI response alone MUST NOT mark a problem as solved.

#### Scenario: Consultation completed with outcome
- **WHEN** the technician completes an `IN_PROGRESS` booking and submits `resolutionOutcome`
- **THEN** the system transitions the booking to `COMPLETED`, records `completedAt`, and updates the linked diagnosis status to `RESOLVED`
