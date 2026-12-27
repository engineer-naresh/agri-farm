## ADDED Requirements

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
