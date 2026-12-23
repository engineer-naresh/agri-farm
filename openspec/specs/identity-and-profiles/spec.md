# identity-and-profiles Specification

## Purpose
Manages user authentication, mandatory Gmail-only account identity, role-based onboarding, farmer and technician profiles, private technician KYC document submission, and administrator verification lifecycle with full auditability.

## Requirements

### Requirement: Single User Account Model with Gmail-Only Email
The system SHALL store all users (`FARMER`, `TECHNICIAN`, `ADMIN`) in a single `User` table with role enum enforcement. Every account MUST have a non-null, unique `email` ending with `@gmail.com`. Clients MUST NOT be permitted to register as or promote themselves to `ADMIN`.

#### Scenario: Register with a valid Gmail address
- **WHEN** a user signs up or completes Google OAuth with `farmer@gmail.com`
- **THEN** the system creates or links the `User` record and allows onboarding

#### Scenario: Reject non-Gmail email address
- **WHEN** a user attempts to register or authenticate with `user@unknown.com`
- **THEN** the system rejects the request with a validation error indicating only `@gmail.com` addresses are allowed

#### Scenario: Reject missing email address
- **WHEN** an account creation or OAuth payload lacks an email address
- **THEN** the system rejects the request because `email` is required

#### Scenario: Block self-promotion to ADMIN
- **WHEN** a client sends role `ADMIN` during onboarding or profile update
- **THEN** the system rejects the request and preserves least-privilege authorization; `ADMIN` accounts are created only via controlled seed or invite processes

### Requirement: Google OAuth Identity Linking
The system SHALL verify Google OAuth tokens server-side (validating issuer and audience), store the stable Google subject identifier (`providerAccountId`) in `AuthAccount` with a unique constraint on `(provider, providerAccountId)`, and MUST NOT store Google access tokens unless a future integration explicitly requires them.

#### Scenario: Link Google identity by stable subject ID
- **WHEN** a user signs in with a valid Google ID token whose email ends in `@gmail.com`
- **THEN** the system verifies the token server-side, finds or creates the `User` and `AuthAccount` using `(GOOGLE, sub)`, and updates display name or avatar URL as needed

### Requirement: Phone OTP Verification
The system SHALL support phone number verification using short-lived hashed OTP challenges stored in `OtpChallenge`. Plaintext OTPs MUST NOT be persisted. Sending and verification attempts MUST be rate-limited.

#### Scenario: Verify valid OTP
- **WHEN** a user submits a matching OTP before `expiresAt` on an unconsumed challenge
- **THEN** the system marks the challenge consumed, sets `User.phone` (E.164 unique) and `User.phoneVerifiedAt`, and records verification

#### Scenario: Reject expired or already consumed OTP
- **WHEN** a user submits an expired or consumed OTP
- **THEN** the system rejects verification and increments/tracks failed attempts without revealing sensitive metadata

### Requirement: Role Onboarding and Profiles
After authentication, a user without a profile SHALL select either `FARMER` or `TECHNICIAN` during onboarding. The system SHALL create `FarmerProfile` or `TechnicianProfile` inside a database transaction.

#### Scenario: Farmer onboarding
- **WHEN** a new user selects `FARMER` and submits province, district, optional farm size/unit, and crops (`DHAN`, `MAKAI`, `GEHU`, or extensible catalog values stored in `FarmerCrop`)
- **THEN** the system creates the `FarmerProfile` and `FarmerCrop` records and grants immediate access to farmer features

#### Scenario: Technician onboarding starts pending
- **WHEN** a new user selects `TECHNICIAN` and submits specialization(s), experience years, consultation fee (NPR `DECIMAL`, non-negative), province, district, and availability
- **THEN** the system creates `TechnicianProfile` (without any `bio` field) with `verificationStatus = PENDING`

### Requirement: Technician KYC Documents
Technicians MUST upload required KYC verification documents to a private Supabase Storage bucket. Metadata SHALL be persisted in `TechnicianDocument` (`documentType`, `storageProvider`, `storageKey`, `mimeType`, `sizeBytes`, `verificationStatus`, review metadata). Private KYC documents MUST only be exposed via short-lived signed URLs to the owning technician and authorized admins.

#### Scenario: Technician uploads KYC document
- **WHEN** a technician uploads a valid KYC file (validated by MIME type, file signature, and size limit)
- **THEN** the system stores the object in a private Supabase bucket, creates a `TechnicianDocument` row with `verificationStatus = PENDING`, and keeps the technician non-bookable until approved

#### Scenario: Unauthorized user attempts to access KYC document
- **WHEN** a farmer or another technician requests a technician's KYC document URL
- **THEN** the system denies access with an authorization error

### Requirement: Admin Technician Verification and Audit History
Administrators SHALL be able to transition technician `verificationStatus` between `PENDING`, `APPROVED`, `REJECTED`, and `SUSPENDED`. Every transition MUST atomically update `TechnicianProfile`, append a `TechnicianStatusHistory` record, write an `AdminAuditLog` entry, and trigger a notification to the technician.

#### Scenario: Admin approves a pending technician with verified KYC
- **WHEN** an admin approves a `PENDING` technician
- **THEN** the system updates `verificationStatus = APPROVED` with `approvedAt` and `approvedBy`, inserts `TechnicianStatusHistory` and `AdminAuditLog` records inside a transaction, and notifies the technician

#### Scenario: Admin rejects or suspends a technician
- **WHEN** an admin rejects or suspends a technician with a reason
- **THEN** the system records the transition and reason in `TechnicianStatusHistory` and `AdminAuditLog`, notifies the technician, and immediately prevents the technician from receiving new bookings
