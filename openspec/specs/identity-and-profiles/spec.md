# identity-and-profiles Specification

## Purpose
Manages user authentication, mandatory Gmail-only account identity, role-based onboarding, farmer and technician profiles, private technician KYC document submission, and administrator verification lifecycle with full auditability.

## Requirements

### Requirement: Single User Account Model with Gmail-Only Email
The system SHALL store all users (`FARMER`, `TECHNICIAN`, `ADMIN`) in a single `users` table with `user_role` enum enforcement. Every account MUST have a non-null, unique lowercase `email` ending with `@gmail.com` (enforced by `users_email_uq` and `users_gmail_only_chk`). Clients MUST NOT be permitted to register as or promote themselves to `ADMIN`.

#### Scenario: Register with a valid Gmail address
- **WHEN** a user registers with `farmer@gmail.com`
- **THEN** the system creates the `users` record with a bcrypt `password_hash` and sends a phone OTP challenge

#### Scenario: Reject non-Gmail email address
- **WHEN** a user attempts to register or log in with `user@unknown.com`
- **THEN** the system rejects the request with a validation error indicating only `@gmail.com` addresses are allowed

#### Scenario: Reject missing email address
- **WHEN** an account creation payload lacks an email address
- **THEN** the system rejects the request because `email` is `NOT NULL`

#### Scenario: Block self-promotion to ADMIN
- **WHEN** a client sends role `ADMIN` during registration or onboarding
- **THEN** the system rejects the request and preserves least-privilege authorization; `ADMIN` accounts are created only via controlled seed or invite processes

### Requirement: Email/Password, Google OAuth, and Session Cookie Authentication
The system SHALL authenticate users via email + bcrypt-hashed `password_hash` or via Google OAuth (`POST /api/v1/auth/google` using Google Identity Services `postmessage` authorization code exchange) and issue an HTTP-only signed JWT session cookie. Google OAuth MUST verify the ID token audience against `GOOGLE_CLIENT_ID`, require `email_verified = true` and a `@gmail.com` email address, block deactivated accounts and `ADMIN` self-registration, create new `users` rows with `password_hash = null` and optional `avatar_url`, backfill missing `avatar_url` on existing accounts, and return `{ user, isNewUser }` (`201` for new users routed to `/onboarding`, `200` for existing users routed to their dashboard). Auth form buttons MUST reset their pending/disabled state on navigation and cleanup, and logout MUST clear cached client-side role state so users can immediately sign in again without manually refreshing the page.

#### Scenario: Login with valid credentials
- **WHEN** an active user submits a valid `@gmail.com` email and matching password
- **THEN** the system sets the signed session cookie and returns the serialized user profile without `password_hash`

#### Scenario: Sign in or sign up with verified Google account
- **WHEN** a user clicks **Continue with Google** on `/login` or `/signup`, completes the Google popup, and sends the authorization code to `POST /api/v1/auth/google`
- **THEN** the backend exchanges the code, verifies the ID token and `@gmail.com` email, sets the signed HTTP-only session cookie, returns `201` with `isNewUser = true` for a new user (routed to `/onboarding`) or `200` with `isNewUser = false` for an existing user (routed to their role dashboard)

#### Scenario: Cancel Google popup gracefully
- **WHEN** a user closes the Google sign-in popup or denies access (`popup_closed` / `access_denied`)
- **THEN** the form re-enables its buttons without showing an error banner

#### Scenario: Sign in again immediately after logout
- **WHEN** an authenticated user logs out and lands on `/login`
- **THEN** all cached client-side session state is cleared and the Login button is immediately enabled and interactive without requiring a manual page refresh

### Requirement: Phone OTP Verification
The system SHALL support phone number verification using short-lived hashed OTP challenges stored in `phone_otps` (`user_id` FK, `phone`, `code_hash`, `purpose`, `expires_at`, `consumed_at`, `attempt_count`). Plaintext OTPs MUST NOT be persisted. Sending and verification attempts MUST be rate-limited.

#### Scenario: Verify valid OTP
- **WHEN** a user submits a matching OTP before `expires_at` on an unconsumed `phone_otps` row
- **THEN** the system marks `consumed_at`, sets `users.phone` (E.164 unique where not null) and `users.phone_verified_at`, and records verification

#### Scenario: Reject expired or already consumed OTP
- **WHEN** a user submits an expired or consumed OTP
- **THEN** the system rejects verification and increments `attempt_count` without revealing sensitive metadata

### Requirement: Role Onboarding and Profiles
After authentication, a user without a profile SHALL select either `FARMER` or `TECHNICIAN` during onboarding. The system SHALL create `farmer_profiles` or `technician_profiles` inside a database transaction.

#### Scenario: Farmer onboarding
- **WHEN** a new user selects `FARMER` and submits province, district, optional farm size/unit, and crops selected from the `crops` catalog (stored in `farmer_crops` M:N join table)
- **THEN** the system creates the `farmer_profiles` and `farmer_crops` records and grants immediate access to farmer features

#### Scenario: Technician onboarding starts pending
- **WHEN** a new user selects `TECHNICIAN` and submits `specialization`, `experience_years`, `consultation_fee` (`INT8` NPR, non-negative), `province`, `district`, and `technician_availability` windows
- **THEN** the system creates `technician_profiles` (without any `bio` field) with `verification_status = PENDING`

### Requirement: Technician KYC Documents
Technicians MUST upload required KYC verification documents (`image/png`, `image/jpeg`, or `application/pdf`, up to 10 MB each). Metadata SHALL be persisted in `technician_documents` (`technician_id`, `document_type`, `storage_bucket`, `storage_key`, `mime_type`, `size_bytes`, `created_at`). While Supabase Storage credentials are not yet configured, uploaded file bytes are persisted in nullable `technician_documents.file_data` (`BYTEA`) and streamed exclusively through RBAC-protected endpoints (`GET /api/v1/admin/technicians/:id/documents/:docId` for `ADMIN`, `GET /api/v1/technician/documents/:docId` for the owning `TECHNICIAN`) with `Content-Disposition: inline`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.

#### Scenario: Technician uploads KYC document
- **WHEN** a technician uploads a valid KYC file (validated by MIME type, data URL format, and 10 MB size limit)
- **THEN** the system persists the `technician_documents` row including its file bytes (until Supabase Storage is enabled), preserves previously stored documents on resubmission, and keeps the technician non-bookable until approved

#### Scenario: Admin views submitted KYC document before approval
- **WHEN** an `ADMIN` clicks View Document or Open Tab on a technician document with stored bytes (`hasFile = true`)
- **THEN** the backend streams the file inline with its validated MIME type and private no-store headers, and the admin UI renders images or PDFs inside a preview modal

#### Scenario: Legacy KYC document lacks stored file bytes
- **WHEN** an `ADMIN` views a document submitted before file storage was enabled (`hasFile = false`)
- **THEN** the admin UI clearly indicates that preview is unavailable and asks the technician to re-upload the document

#### Scenario: Unauthorized user attempts to access KYC document
- **WHEN** a farmer or another technician requests a technician's KYC document endpoint
- **THEN** the system denies access with an authorization error

### Requirement: Admin Technician Verification and Audit History
Administrators SHALL be able to transition technician `verification_status` between `PENDING`, `APPROVED`, `REJECTED`, and `SUSPENDED`. Every transition MUST atomically update `technician_profiles` (`reviewed_by`, `reviewed_at`, `rejection_reason`), append an `admin_action_logs` entry, and insert a `notifications` record for the technician.

#### Scenario: Admin approves a pending technician with verified KYC
- **WHEN** an admin approves a `PENDING` technician
- **THEN** the system updates `verification_status = APPROVED` with `reviewed_at` and `reviewed_by`, inserts an `admin_action_logs` record inside a transaction, and notifies the technician

#### Scenario: Admin rejects or suspends a technician
- **WHEN** an admin rejects or suspends a technician with a reason
- **THEN** the system saves `rejection_reason` on `technician_profiles`, records the transition and reason in `admin_action_logs`, notifies the technician, and immediately prevents the technician from receiving new bookings

### Requirement: Technician Payout Account Details
Technicians MUST configure their receiving payout account (`payout_method` in `ESEWA | KHALTI | QR | BANK_TRANSFER`, `payout_account_name`, `payout_account_number`, optional `payout_bank_name` required when `BANK_TRANSFER`, and optional PNG/JPEG `payout_qr` image) during KYC verification submission and may update them later in their profile. Payout details MUST be visible only to the owning technician and `ADMIN` users.

#### Scenario: Reject KYC submission without payout details
- **WHEN** a technician submits KYC verification without `payout_method`, `payout_account_name`, or `payout_account_number`
- **THEN** the system rejects the submission with `400 Bad Request`

#### Scenario: Reject bank transfer payout without bank name
- **WHEN** a technician selects `BANK_TRANSFER` as `payout_method` without providing `payout_bank_name`
- **THEN** the system rejects the request with `400 Bad Request`

#### Scenario: Admin views technician payout account during payout transfer
- **WHEN** an `ADMIN` views an `ADMIN_CONFIRMED` payment ready for Hop 2 transfer
- **THEN** the system returns the assigned technician's payout details and private payout QR preview (when uploaded)

#### Scenario: Block non-admin and foreign user access to payout QR
- **WHEN** a farmer or another technician requests a technician's payout QR image endpoint
- **THEN** the system denies access with `403 Forbidden`

### Requirement: Authenticated Password Change
Authenticated `FARMER` and `TECHNICIAN` accounts with password login configured SHALL be able to change their password via `PATCH /api/v1/auth/password` from their profile page (`ChangePasswordCard`). The endpoint MUST verify the current password, require a new password of at least 8 characters different from the current password, enforce confirmation match when provided, update the bcrypt `password_hash`, and refresh the signed session cookie.

#### Scenario: Farmer or technician updates password
- **WHEN** an authenticated `FARMER` or `TECHNICIAN` submits a valid current password and a distinct new password (8+ characters) matching confirmation
- **THEN** the system updates `password_hash`, refreshes the session cookie, and returns `200 OK`

#### Scenario: Reject wrong current password or weak new password
- **WHEN** a user submits an incorrect current password, a new password shorter than 8 characters, mismatched confirmation, or the same password
- **THEN** the system rejects the request (`401` for wrong current password, `400` for validation errors) without modifying `password_hash`
