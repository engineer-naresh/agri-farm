# Design: AI Follow-Up Chat, Free-Tier Limit, and Full Localization

## Database Design
- Added `ai_messages` (`202612270003-add-ai-messages.cjs`) linked to `ai_requests(id) ON DELETE CASCADE` so the existing 1:1 `ai_requests` <-> `ai_responses` contract remains intact while storing ordered follow-up turns (`sender` CHECK `'FARMER' | 'AI'`).
- Inserts inside a transaction use `clock_timestamp()` and `GREATEST(clock_timestamp(), afterTime + interval '1 millisecond')` so each AI reply strictly orders after its triggering farmer prompt.

## Gemini Multi-Turn & Rate-Limit Protection
- Shared helpers `extractGeminiText` and `appendGeminiTurn` ensure non-thought text extraction and strict alternating `user`/`model` role ordering.
- Follow-up context includes the initial case metadata, stored PNG/JPEG images up to a cumulative 12 MB cap, initial `ai_responses.answer_text`, and the last 20 follow-up messages.
- `MAX_FOLLOW_UP_TURNS` reads `AI_MAX_FOLLOW_UP_MESSAGES` and defaults to `2` for the Gemini Free Tier. The limit is checked both **before** invoking Gemini (avoiding wasted quota) and **atomically inside the DB transaction** via `SELECT id FROM ai_requests WHERE id = :id FOR UPDATE`.
- Failed Gemini calls do not persist orphan farmer messages; HTTP `429` from Gemini maps to `GeminiRateLimitError` and returns `429`.

## Localization Strategy
- `crops` catalog rows are translated client-side via the `crops` namespace keyed by stable `crops.code` (`DHAN`, `GEHU`, `MAKAI`, `VEGETABLES`, `OTHER_CROP`, `COW`, `GOAT`, `POULTRY`, `OTHER_ANIMAL`) with `tCrops.has(code) ? tCrops(code) : fallbackName` so unmapped future DB entries still render cleanly.
- Backend booking endpoints (`consultation.controller.ts`, `admin.controller.ts`) now include `cropCode` (`c.code`) so Technician and Admin views share the same translation mechanism.
- Province and district `<select>` option values remain canonical English strings matching backend validation while all UI labels, units, placeholders, and validation messages are localized.
