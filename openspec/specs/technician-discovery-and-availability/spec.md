# technician-discovery-and-availability Specification

## Purpose
Allows farmers to discover approved technicians by specialization, location, experience, and fee, and manages technician weekly availability and booking-slot conflict checks.

## Requirements

### Requirement: Discover Only Approved Technicians
The public/farmer technician directory endpoint SHALL return only technicians whose `verificationStatus` is `APPROVED`. Technicians who are `PENDING`, `REJECTED`, or `SUSPENDED` MUST NOT appear in search results or accept new bookings.

#### Scenario: Filter approved technicians
- **WHEN** a farmer queries technicians filtered by specialization, province, district, or availability
- **THEN** the system returns paginated `APPROVED` technician profiles showing name, avatar, specialization(s), experience years, consultation fee (NPR), location, availability status, and rating summary (without any `bio` field or private KYC documents)

#### Scenario: Exclude unapproved or suspended technician
- **WHEN** a technician has `verificationStatus` of `PENDING`, `REJECTED`, or `SUSPENDED`
- **THEN** the technician is omitted from directory listings and any attempt to book them fails authorization/validation

### Requirement: Technician Profile and Fee Management
An authenticated technician SHALL maintain their own specialization(s) (`TechnicianSpecialization`), experience years (`>= 0`), consultation fee (NPR `DECIMAL`, `>= 0`), province, district, optional service area, and `availabilityStatus` (`AVAILABLE` or `UNAVAILABLE`). Changes to a technician's fee MUST NOT retroactively alter existing bookings.

#### Scenario: Technician updates consultation fee
- **WHEN** an approved technician changes `consultationFee`
- **THEN** future bookings snapshot the new fee while previously created bookings retain their original `consultationFeeSnapshot`

### Requirement: Weekly Availability and Slot Conflict Prevention
Technicians SHALL define recurring weekly windows in `TechnicianAvailability` (`dayOfWeek`, `startTime`, `endTime`). The system SHALL compute available consultation slots from weekly availability while excluding conflicting active bookings.

#### Scenario: Query available slots for a technician
- **WHEN** a farmer requests available slots for an approved technician
- **THEN** the system returns only slots inside the technician's `TechnicianAvailability` windows when `availabilityStatus = AVAILABLE` and without overlapping active bookings

#### Scenario: Prevent double booking on overlapping slot
- **WHEN** a farmer attempts to request a slot that overlaps an existing active booking for the same technician
- **THEN** the system rejects the booking request inside a transaction
