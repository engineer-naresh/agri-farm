# Spec Delta

## MODIFIED Requirements

### Requirement: Provider-Agnostic AI Analysis and Persistence
The system SHALL execute AI analysis through an abstract provider interface (supporting `GEMINI`, `OPENROUTER`, `GROQ`, or `OTHER`). The default Gemini model SHALL be `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`), extracting non-thought text parts safely and accepting JSON payloads up to `30mb` for base64 multi-image uploads. Each `ai_requests` record has at most one `ai_responses` row (1:1 enforced by UNIQUE `ai_request_id`) capturing `provider`, `model`, `prompt_version`, `answer_text`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`/`UNKNOWN`), `recommend_technician`, optional `confidence` (0–1), `status` (`PENDING`/`SUCCESS`/`FAILED`), optional `raw_response` (JSONB, free of unnecessary PII), and `created_at`.

#### Scenario: AI analysis succeeds
- **WHEN** the AI provider returns a valid structured assessment
- **THEN** the system stores the `ai_responses` row with `status = SUCCESS` and updates `ai_requests.status` to `AI_COMPLETED` (or `TECHNICIAN_RECOMMENDED` when severity is `CRITICAL` or `recommend_technician = true`)

#### Scenario: AI provider fails
- **WHEN** the AI provider times out or returns an error
- **THEN** the system records `ai_responses` with `status = FAILED`, preserves the `ai_requests` row and its images, updates `ai_requests.status = FAILED`, and lets the farmer retry or book a technician
