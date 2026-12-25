# Spec Delta

## MODIFIED Requirements

### Requirement: Email/Password and Session Cookie Authentication
The system SHALL authenticate users via email + bcrypt-hashed `password_hash` and issue an HTTP-only signed JWT session cookie. Google OAuth columns/tables (`google_id`, `AuthAccount`) are not part of the active 18-table V1 schema and may be reintroduced via a future migration if enabled. Auth form buttons MUST reset their pending/disabled state on navigation and cleanup, and logout MUST clear cached client-side role state so users can immediately sign in again without manually refreshing the page.

#### Scenario: Login with valid credentials
- **WHEN** an active user submits a valid `@gmail.com` email and matching password
- **THEN** the system sets the signed session cookie and returns the serialized user profile without `password_hash`

#### Scenario: Sign in again immediately after logout
- **WHEN** an authenticated user logs out and lands on `/login`
- **THEN** all cached client-side session state is cleared and the Login button is immediately enabled and interactive without requiring a manual page refresh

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
