# ai-diagnosis Specification

## Purpose
Handles crop and animal problem submissions with validated image uploads, AI-assisted preliminary analysis behind a swappable provider interface, critical-case escalation guidance, and farmer-approved AI answer caching for faster repeat lookups.

## Requirements

### Requirement: Crop and Animal Diagnosis Intake
A farmer SHALL be able to create an `ai_requests` record referencing a `crops` catalog row via `crop_id` (where `crops.subject_type` is `CROP` or `ANIMAL`) and a problem `description`.

#### Scenario: Submit valid crop or animal diagnosis
- **WHEN** a farmer submits a valid `crop_id` and non-empty `description`
- **THEN** the system persists an `ai_requests` row with `status = SUBMITTED` owned by that farmer (`farmer_id`)

#### Scenario: Reject invalid crop reference
- **WHEN** a farmer submits a missing or nonexistent `crop_id`
- **THEN** the system rejects the request via validation and the FK constraint on `ai_requests.crop_id`

### Requirement: Validated Multi-Image Upload
Each `ai_requests` record SHALL accept up to 5 images stored with metadata in `ai_request_images` (`storage_bucket`, `storage_key`, `mime_type`, `size_bytes`). Static `url` columns are NOT stored. While Supabase Storage credentials are pending, uploaded file bytes are persisted in nullable `ai_request_images.file_data` (`BYTEA`) and streamed inline via `GET /api/v1/ai/requests/:id/images/:imageId` with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff` (authorized only for the owning farmer, assigned technician via booking, or `ADMIN`). Only `image/png` and `image/jpeg` files validated by MIME type, file signature, and size (`> 0`) SHALL be accepted.

#### Scenario: Upload up to five valid PNG/JPEG images
- **WHEN** a farmer uploads 3 valid JPEG/PNG images to their AI request
- **THEN** the server validates MIME type, file signature, and size, stores the image bytes privately, and persists 3 `ai_request_images` records

#### Scenario: Authorized user previews stored diagnosis image
- **WHEN** the owning farmer, assigned technician for a booking linked to the `ai_request_id`, or an `ADMIN` requests `GET /api/v1/ai/requests/:id/images/:imageId`
- **THEN** the server streams the validated image inline with private `no-store` headers and exposes `hasFile` metadata in detail/booking responses

#### Scenario: Reject sixth image or invalid file type
- **WHEN** a farmer attempts to attach a 6th image or a non-PNG/JPEG file (or spoofed extension)
- **THEN** the system rejects the upload without persisting the invalid file

### Requirement: Provider-Agnostic AI Analysis and Persistence
The system SHALL execute AI analysis through an abstract provider interface (supporting `GEMINI`, `OPENROUTER`, `GROQ`, or `OTHER`). The default Gemini model SHALL be `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`), extracting non-thought text parts safely and accepting JSON payloads up to `30mb` for base64 multi-image uploads. Each `ai_requests` record has at most one `ai_responses` row (1:1 enforced by UNIQUE `ai_request_id`) capturing `provider`, `model`, `prompt_version`, `answer_text`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`/`UNKNOWN`), `recommend_technician`, optional `confidence` (0–1), `status` (`PENDING`/`SUCCESS`/`FAILED`), optional `raw_response` (JSONB, free of unnecessary PII), and `created_at`.

#### Scenario: AI analysis succeeds
- **WHEN** the AI provider returns a valid structured assessment
- **THEN** the system stores the `ai_responses` row with `status = SUCCESS` and updates `ai_requests.status` to `AI_COMPLETED` (or `TECHNICIAN_RECOMMENDED` when severity is `CRITICAL` or `recommend_technician = true`)

#### Scenario: AI provider fails
- **WHEN** the AI provider times out or returns an error
- **THEN** the system records `ai_responses` with `status = FAILED`, preserves the `ai_requests` row and its images, updates `ai_requests.status = FAILED`, and lets the farmer retry or book a technician

### Requirement: Informational Guidance and Critical Case Recommendation
AI responses MUST be presented as informational preliminary guidance, not confirmed diagnoses. When `severity = CRITICAL` or `recommend_technician = true`, the UI/API response MUST prominently recommend booking an approved technician and show appropriate urgent-care guidance.

#### Scenario: Critical case recommends technician
- **WHEN** an `ai_responses` result has `severity = CRITICAL` or `recommend_technician = true`
- **THEN** the `ai_requests` record is flagged `TECHNICIAN_RECOMMENDED` and exposes a direct path to browse approved technicians

### Requirement: Farmer Approval Recording
After receiving an AI response, the farmer SHALL be able to either approve the answer or proceed to book a technician. When the farmer approves the answer, the system SHALL record `ai_requests.farmer_approved_at`. (A separate `AIApprovedCache` table is deferred beyond the 18-table V1 schema.)

#### Scenario: Farmer approves AI answer
- **WHEN** the owning farmer clicks approve on a successful AI response
- **THEN** the system sets `ai_requests.farmer_approved_at` and preserves the request and response in history
