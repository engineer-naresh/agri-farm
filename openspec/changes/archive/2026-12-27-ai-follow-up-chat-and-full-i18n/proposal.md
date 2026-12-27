# Proposal: AI Follow-Up Conversation, Mandatory Disclaimers, and Full Portal Localization

## Why
1. Farmers could previously submit only one AI diagnosis request with no way to ask follow-up questions about the same crop/animal case.
2. Because the project currently runs on the Gemini Free Tier (`gemini-3.5-flash-lite`), unbounded follow-up turns risk hitting API rate limits (`429`).
3. Every AI response (initial assessment and every follow-up reply) must clearly remind farmers that the guidance is a preliminary AI suggestion, not a confirmed diagnosis.
4. Dynamic crop/animal category names from Supabase and several farmer/shared UI screens (Book Technician, Farmer Chats, ChatComposer, ChatImageBubble, Farmer Profile, Change Password) still displayed English text when the user selected Nepali (`ne`).

## What Changes
- **Database (`202612270003-add-ai-messages.cjs`)**: Add `ai_messages` table (`id`, `ai_request_id`, `sender` in `FARMER`/`AI`, `content`, `created_at`) with index on `(ai_request_id, created_at ASC)` and `ON DELETE CASCADE`.
- **Backend AI API (`ai.controllers.ts`, `ai.routes.ts`)**:
  - Add `POST /api/v1/ai/requests/:id/messages` (farmer-only, UUID-validated, max 2000 chars) performing multi-turn Gemini calls with original case context, stored diagnosis images (cumulative cap 12 MB), initial `ai_responses.answer_text`, and up to the last 20 follow-up messages.
  - Enforce a configurable per-diagnosis follow-up limit (`AI_MAX_FOLLOW_UP_MESSAGES`, default `2`) before calling Gemini and atomically inside the persistence transaction using `SELECT ... FOR UPDATE`.
  - Detect Gemini `429` responses and return HTTP `429` with a clear retry/technician-booking message.
  - Return `messages`, `maxFollowUpMessages`, and `remainingFollowUps` from `GET /api/v1/ai/requests/:id` and limit metadata from `POST .../messages`.
- **Backend Booking APIs (`consultation.controller.ts`, `admin.controller.ts`)**: Include `cropCode` (`crops.code`) alongside `cropName` / `crop` so Technician and Admin portals can localize category names.
- **Frontend AI Follow-Up & Disclaimer (`FarmerAiResponseView.tsx`, `api.ts`)**:
  - Add the follow-up conversation panel with localized quick suggestion chips, chat bubbles, thinking state, Enter-to-send, auto-scroll, remaining question badge (`X / 2`), and locked notice when the limit is reached.
  - Display the mandatory disclaimer after the initial preliminary assessment **and** after every AI follow-up reply with slightly larger bold typography (`font-bold`).
- **Full Localization (`en.json`, `ne.json` & client components)**:
  - Add `crops` dictionary keyed by DB `crops.code` and apply it across `HeroAiInput`, `FarmerDashboard`, `FarmerAiResponseView`, `FarmerHistoryView`, `FarmerProfileForm`, `BookTechnicianView`, `TechnicianRequestDetailView`, and `AdminRecordsView` (with graceful fallback to `crop.name`).
  - Add and wire `bookTechnician`, `farmerChats`, `chatComposer`, `chatImageBubble`, `farmerProfile` (including land size units), and `changePassword` namespaces.

## Impact
- `ai-diagnosis`: Adds multi-turn follow-up conversation persistence, free-tier 2-turn limit + rate-limit handling, and per-reply mandatory disclaimer rendering.
- `localization-and-legal-pages`: Adds localized `crops` catalog display across all portals (`cropCode` exposed in technician/admin booking APIs) and expands Nepali/English coverage to Book Technician, Farmer Chats, shared chat media components, Farmer Profile, and Change Password.
