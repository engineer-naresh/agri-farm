# technician-discovery-and-availability Specification

## Purpose
Allows farmers to discover approved technicians by specialization, location, experience, and fee, and manages technician weekly availability and booking-slot conflict checks.

## Requirements

### Requirement: Discover Only Approved Technicians
The public/farmer technician directory endpoint SHALL return only technicians whose `verification_status` is `APPROVED`. Technicians who are `PENDING`, `REJECTED`, or `SUSPENDED` MUST NOT appear in search results or accept new bookings.

#### Scenario: Filter approved technicians
- **WHEN** a farmer queries technicians filtered by `specialization`, `district`, or availability
- **THEN** the system returns `APPROVED` `technician_profiles` showing name, specialization, experience years, consultation fee (NPR), location, availability status, and rating summary (without any `bio` field or private KYC documents)

#### Scenario: Exclude unapproved or suspended technician
- **WHEN** a technician has `verification_status` of `PENDING`, `REJECTED`, or `SUSPENDED`
- **THEN** the technician is omitted from directory listings and any attempt to book them fails authorization/validation

### Requirement: Technician Profile and Fee Management
An authenticated technician SHALL maintain their `specialization` (on `technician_profiles`), `experience_years` (`>= 0`), `consultation_fee` (`INT8` whole NPR, `>= 0`), `province`, `district`, and `availability_status` (`AVAILABLE` or `UNAVAILABLE`). Changes to a technician's fee MUST NOT retroactively alter existing bookings.

#### Scenario: Technician updates consultation fee
- **WHEN** an approved technician changes `consultation_fee`
- **THEN** future bookings snapshot the new fee while previously created bookings retain their original `consultation_fee_snapshot`

### Requirement: Weekly Availability and Slot Conflict Prevention
Technicians SHALL define recurring weekly windows in `technician_availability` (`day_of_week` 0–6, `start_time`, `end_time`). The system SHALL compute available consultation slots from weekly availability while excluding conflicting active bookings. Double-booking overlap is enforced in PostgreSQL by the `bookings_no_overlap` `EXCLUDE USING gist` constraint.

#### Scenario: Query available slots for a technician
- **WHEN** a farmer requests available slots for an approved technician
- **THEN** the system returns only slots inside the technician's `technician_availability` windows when `availability_status = AVAILABLE` and without overlapping active bookings

#### Scenario: Prevent double booking on overlapping slot
- **WHEN** a farmer attempts to request a slot that overlaps an existing active booking (`ACCEPTED_AWAITING_ADVANCE`, `CONFIRMED`, or `IN_PROGRESS`) for the same technician
- **THEN** PostgreSQL / the booking transaction rejects the overlapping slot
