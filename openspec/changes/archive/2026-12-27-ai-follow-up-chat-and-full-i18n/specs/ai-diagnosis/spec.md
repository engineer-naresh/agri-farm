## ADDED Requirements

### Requirement: Multi-Turn AI Follow-Up Conversation with Free-Tier Turn Limit
Each AI diagnosis request SHALL support persisted multi-turn follow-up prompts stored in `ai_messages` (`id`, `ai_request_id`, `sender` in `FARMER`/`AI`, `content`, `created_at`) via `POST /api/v1/ai/requests/:id/messages` (farmer-only, UUID-validated, non-empty up to `2000` characters). Follow-up calls SHALL pass initial case context, stored PNG/JPEG images (cumulative cap `12 MB`), initial `ai_responses.answer_text`, and up to the last `20` messages to Gemini (`gemini-3.5-flash-lite` default) in the requested language (`ne`/`en`), with strict `user`/`model` role alternation. To protect Gemini Free Tier quota, follow-up turns per diagnosis SHALL be capped by `AI_MAX_FOLLOW_UP_MESSAGES` (default `2`), checked both before calling Gemini and atomically inside the persistence transaction (`FOR UPDATE`), and upstream Gemini `429` responses SHALL return HTTP `429`.

#### Scenario: Farmer sends a follow-up question within the 2-turn limit
- **WHEN** the owning farmer sends a follow-up prompt on a diagnosis with fewer than 2 `FARMER` messages in `ai_messages`
- **THEN** the server invokes Gemini with multi-turn context, persists both the `FARMER` and `AI` rows ordered chronologically, and returns `201` with `userMessage`, `assistantMessage`, `maxFollowUpMessages`, and `remainingFollowUps`

#### Scenario: Follow-up limit reached blocks extra Gemini calls
- **WHEN** the owning farmer attempts a 3rd follow-up prompt (when default limit `2` is used)
- **THEN** the backend returns HTTP `429` without calling Gemini and the UI displays a limit-reached notice while hiding the input composer and suggestion chips

#### Scenario: Gemini rate limit returns 429 without orphan messages
- **WHEN** Gemini responds with HTTP `429` during a follow-up call
- **THEN** the backend returns HTTP `429` with a retry/book-technician message and does not persist an unanswered `FARMER` message

## MODIFIED Requirements

### Requirement: Informational Guidance and Critical Case Recommendation
AI responses (both the initial preliminary assessment card and every follow-up AI reply bubble) MUST display the informational disclaimer (`यो AI बाट प्राप्त सुझाव मात्र हो, प्रमाणित निदान होइन।` in Nepali / `This is suggested solution by AI, not confirmed diagnosis.` in English) rendered with slightly larger bold typography (`font-bold`). When `severity = CRITICAL` or `recommend_technician = true`, the UI/API response MUST prominently recommend booking an approved technician and show appropriate urgent-care guidance.

#### Scenario: Critical case recommends technician
- **WHEN** an `ai_responses` result has `severity = CRITICAL` or `recommend_technician = true`
- **THEN** the `ai_requests` record is flagged `TECHNICIAN_RECOMMENDED` and exposes a direct path to browse approved technicians

#### Scenario: Mandatory disclaimer appears after every AI response
- **WHEN** a farmer views an initial AI diagnosis or receives follow-up AI replies
- **THEN** each AI response displays the localized disclaimer directly beneath its content in bold, slightly enlarged text
