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
The system SHALL execute AI analysis through an abstract provider interface (supporting `GEMINI`, `OPENROUTER`, `GROQ`, or `OTHER`). The default Gemini model SHALL be `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`), extracting non-thought text parts safely and accepting JSON payloads up to `30mb` for base64 multi-image uploads. Diagnosis creation (`POST /api/v1/ai/requests`) SHALL accept an optional `language` field (`"ne"` or `"en"`, defaulting to `"ne"`), instructing the AI provider to write farmer-facing narrative fields (`possibleProblem`, `observations`, `safeNextSteps`, `missingInformation`) in simple everyday Nepali (Devanagari script) when `"ne"` or simple English when `"en"`, keeping JSON keys and `severity` enum values in English, using matching-language fallback strings, and recording `prompt_version` as `v2-ne` or `v2-en`. Each `ai_requests` record has at most one `ai_responses` row (1:1 enforced by UNIQUE `ai_request_id`) capturing `provider`, `model`, `prompt_version`, `answer_text`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`/`UNKNOWN`), `recommend_technician`, optional `confidence` (0–1), `status` (`PENDING`/`SUCCESS`/`FAILED`), optional `raw_response` (JSONB, free of unnecessary PII), and `created_at`.

#### Scenario: AI analysis succeeds
- **WHEN** the AI provider returns a valid structured assessment
- **THEN** the system stores the `ai_responses` row with `status = SUCCESS` and updates `ai_requests.status` to `AI_COMPLETED` (or `TECHNICIAN_RECOMMENDED` when severity is `CRITICAL` or `recommend_technician = true`)

#### Scenario: AI analysis returns Nepali guidance by default
- **WHEN** a farmer submits a diagnosis request with `language = "ne"` (or omits `language`)
- **THEN** the backend prompts Gemini to produce `possibleProblem`, `observations`, `safeNextSteps`, and `missingInformation` in simple everyday Nepali (Devanagari script) with English JSON keys/`severity`, applies Nepali fallbacks if fields are empty, and persists `prompt_version = 'v2-ne'`

#### Scenario: AI analysis returns English guidance when English is selected
- **WHEN** a farmer submits a diagnosis request with `language = "en"`
- **THEN** the backend prompts Gemini to produce the narrative fields in simple English, applies English fallbacks if fields are empty, and persists `prompt_version = 'v2-en'`

#### Scenario: AI provider fails
- **WHEN** the AI provider times out or returns an error
- **THEN** the system records `ai_responses` with `status = FAILED`, preserves the `ai_requests` row and its images, updates `ai_requests.status = FAILED`, and lets the farmer retry or book a technician

### Requirement: Informational Guidance and Critical Case Recommendation
AI responses (both the initial preliminary assessment card and every follow-up AI reply bubble) MUST display the informational disclaimer (`यो AI बाट प्राप्त सुझाव मात्र हो, प्रमाणित निदान होइन।` in Nepali / `This is suggested solution by AI, not confirmed diagnosis.` in English) rendered with slightly larger bold typography (`font-bold`). When `severity = CRITICAL` or `recommend_technician = true`, the UI/API response MUST prominently recommend booking an approved technician and show appropriate urgent-care guidance.

#### Scenario: Critical case recommends technician
- **WHEN** an `ai_responses` result has `severity = CRITICAL` or `recommend_technician = true`
- **THEN** the `ai_requests` record is flagged `TECHNICIAN_RECOMMENDED` and exposes a direct path to browse approved technicians

#### Scenario: Mandatory disclaimer appears after every AI response
- **WHEN** a farmer views an initial AI diagnosis or receives follow-up AI replies
- **THEN** each AI response displays the localized disclaimer directly beneath its content in bold, slightly enlarged text

### Requirement: Multi-Turn AI Follow-Up Conversation with Free-Tier Turn Limit
Each AI diagnosis request SHALL support persisted multi-turn follow-up prompts stored in `ai_messages` (`id`, `ai_request_id`, `sender` in `FARMER`/`AI`, `content`, `created_at`) via `POST /api/v1/ai/requests/:id/messages` (farmer-only, UUID-validated, non-empty up to `2000` characters). Follow-up calls SHALL pass initial case context, stored PNG/JPEG images (cumulative cap `12 MB`), initial `ai_responses.answer_text`, and up to the last `20` messages to Gemini (`gemini-3.5-flash-lite` default) in the requested language (`ne`/`en`), with strict `user`/`model` role alternation. Responses SHALL concatenate all non-thought text parts (`extractGeminiText`), use `maxOutputTokens: 4096` so Nepali (Devanagari) and thinking-model replies do not truncate mid-sentence, instruct the model to end with a finished sentence, and log a warning when `finishReason === "MAX_TOKENS"`. To protect Gemini Free Tier quota, follow-up turns per diagnosis SHALL be capped by `AI_MAX_FOLLOW_UP_MESSAGES` (default `2`), checked both before calling Gemini and atomically inside the persistence transaction (`FOR UPDATE`), and upstream Gemini `429` responses SHALL return HTTP `429`.

#### Scenario: Farmer sends a follow-up question within the 2-turn limit
- **WHEN** the owning farmer sends a follow-up prompt on a diagnosis with fewer than 2 `FARMER` messages in `ai_messages`
- **THEN** the server invokes Gemini with multi-turn context, persists both the `FARMER` and `AI` rows ordered chronologically, and returns `201` with `userMessage`, `assistantMessage`, `maxFollowUpMessages`, and `remainingFollowUps`

#### Scenario: Follow-up limit reached blocks extra Gemini calls
- **WHEN** the owning farmer attempts a 3rd follow-up prompt (when default limit `2` is used)
- **THEN** the backend returns HTTP `429` without calling Gemini and the UI displays a limit-reached notice while hiding the input composer and suggestion chips

#### Scenario: Gemini rate limit returns 429 without orphan messages
- **WHEN** Gemini responds with HTTP `429` during a follow-up call
- **THEN** the backend returns HTTP `429` with a retry/book-technician message and does not persist an unanswered `FARMER` message

### Requirement: Farmer Approval Recording
After receiving an AI response, the farmer SHALL be able to either approve the answer or proceed to book a technician. When the farmer approves the answer, the system SHALL record `ai_requests.farmer_approved_at`. (A separate `AIApprovedCache` table is deferred beyond the 18-table V1 schema.)

#### Scenario: Farmer approves AI answer
- **WHEN** the owning farmer clicks approve on a successful AI response
- **THEN** the system sets `ai_requests.farmer_approved_at` and preserves the request and response in history

### Requirement: Public Crop and Animal Catalog Endpoint
The system SHALL expose `GET /api/v1/ai/crops` without authentication so both the public landing-page AI input and the authenticated farmer dashboard display the same active `crops` catalog rows (`id`, `code`, `name`, `subjectType` for `CROP` and `ANIMAL`).

#### Scenario: Landing page loads categories dynamically while logged out
- **WHEN** an unauthenticated visitor opens the landing page and `HeroAiInput` requests `GET /api/v1/ai/crops`
- **THEN** the server responds with `200 OK` and all active `crops` rows grouped into `Crops` and `Animals` options (including entries such as `Vegetables` when active in the database)

#### Scenario: Catalog fetch failure exposes retry
- **WHEN** `GET /api/v1/ai/crops` fails on the landing page
- **THEN** the category selector shows an error message with a `Retry` action and disables selection until categories load

### Requirement: Pending Diagnosis Draft Image Persistence Across Authentication
When a visitor submits the landing-page AI input with attached PNG/JPEG photos, the client SHALL persist both the draft metadata (`sessionStorage`) and the attached image binaries (`IndexedDB`) before redirecting to signup/login or the dashboard, restore those photos into the farmer dashboard's New Diagnosis form on mount, and clear both stores after successful diagnosis submission.

#### Scenario: Attached photos survive signup or sign-in redirect
- **WHEN** a visitor attaches 1–5 valid PNG/JPEG images on the landing page, selects a dynamic category, enters a description, and clicks `Get Answer`
- **THEN** the client writes metadata to `sessionStorage` and awaits saving the image blobs to IndexedDB before navigating, and the farmer dashboard restores the category, description, and attached photo previews automatically

#### Scenario: Restoring draft images does not overwrite manual uploads
- **WHEN** a farmer already added photos manually before IndexedDB restoration finishes
- **THEN** the dashboard keeps the manually uploaded photos intact

#### Scenario: Successful submission clears draft metadata and images
- **WHEN** the farmer submits the restored diagnosis request and the API succeeds
- **THEN** `clearPendingDiagnosis()` removes both the `sessionStorage` draft entry and the IndexedDB image record

### Requirement: Delete AI Diagnosis Request
The owning farmer or an `ADMIN` SHALL be able to permanently delete an `ai_requests` record via `DELETE /api/v1/ai/requests/:id` (UUID-validated). Deleting the row MUST cascade to `ai_request_images`, `ai_responses`, and `ai_messages` and set `bookings.ai_request_id = NULL` on any linked booking.

#### Scenario: Farmer deletes own AI diagnosis from history or detail page
- **WHEN** the owning farmer confirms deletion on `FarmerHistoryView` (AI Answers tab) or `FarmerAiResponseView`
- **THEN** the backend removes the `ai_requests` row and cascaded records, returning `200 { id, deleted: true }`, and the UI removes the item (or navigates back to `/dashboard/farmer/history`)

#### Scenario: Reject deleting another farmer's AI diagnosis
- **WHEN** a non-admin user attempts to delete an `ai_requests` row owned by another farmer
- **THEN** the backend returns `403 Forbidden`

### Requirement: Voice Input Transcription
The system SHALL expose `POST /api/v1/ai/transcribe` (farmer-only, JSON limit `10mb`, allowed audio data URLs up to `5 MB`) using Gemini to transcribe spoken Nepali (Devanagari script) or English into plain text. `VoiceInputButton` SHALL support browser speech recognition (`mode="browser"`) on `HeroAiInput` and authenticated Gemini recording/transcription (`mode="gemini"`) on `FarmerDashboard` and `FarmerAiResponseView`.

#### Scenario: Farmer records Nepali or English speech for diagnosis input
- **WHEN** an authenticated farmer records up to 60 seconds of audio and stops recording
- **THEN** the backend transcribes the clip via Gemini and returns `{ transcript }`, appending the text to the input field (or returning HTTP `422` if no clear speech is detected and HTTP `429` on rate limit)

### Requirement: AI Response Read-Aloud
The system SHALL expose `POST /api/v1/ai/speak` (farmer-only, text max `4000` characters) returning `{ mimeType, audioBase64 }` synthesized via Gemini TTS (`GEMINI_TTS_MODEL`, default `gemini-3.8-flash-lite-tts`), wrapping raw PCM/L16 output as WAV. `ReadAloudButton` SHALL appear on the initial AI assessment card and each AI follow-up reply bubble in `FarmerAiResponseView` with browser speech synthesis fallback.

#### Scenario: Farmer listens to AI guidance aloud
- **WHEN** a farmer clicks **Listen** on an AI diagnosis card or follow-up reply
- **THEN** `ReadAloudButton` plays the generated speech audio and allows stopping playback cleanly
