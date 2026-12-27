# Proposal: Record Deletion (AI History, Chats, Bookings) & Voice I/O

## Why
- Farmers, technicians, and admins accumulated old AI diagnosis history, consultation chat rooms, and test/stale bookings in PostgreSQL with no way to delete them from the UI or API.
- Farmers also benefit from voice-to-text input and audio playback of AI guidance in both Nepali and English.

## What Changes
- **Backend deletion APIs**:
  - `DELETE /api/v1/ai/requests/:id` (`FARMER` owner or `ADMIN`) deletes an AI diagnosis record (cascading `ai_request_images`, `ai_responses`, and `ai_messages`, and setting `bookings.ai_request_id = NULL`).
  - `DELETE /api/v1/chat-rooms/:bookingId` (booking participant or `ADMIN`) deletes a chat room and all cascaded `messages` (including `image_data`) while preserving the booking.
  - `DELETE /api/v1/bookings/:id` (booking participant or `ADMIN`) atomically removes related `notifications`, `payment_payouts`, `payments`, and the `bookings` row (cascading `chat_rooms`, `messages`, and `reviews`), and logs `DELETE_BOOKING` to `admin_action_logs` when invoked by an `ADMIN`.
- **Frontend deletion UI**:
  - Added reusable `ConfirmDeleteModal` and `TrashIcon` (`client/components/ConfirmDeleteModal.tsx`).
  - Added `deleteAiRequestApi`, `deleteChatRoomApi`, and `deleteBookingApi` in `client/lib/api.ts`.
  - Added delete buttons with confirmation across `FarmerHistoryView` (AI Answers and Consultations tabs), `FarmerAiResponseView`, `FarmerBookingsView`, `FarmerChatsView` (sidebar and header), `TechnicianChatView` (sidebar and header), `TechnicianDashboardView` (Requests and History tabs), and `AdminRecordsView` (Bookings tab).
- **Voice input & read-aloud**:
  - Added `POST /api/v1/ai/transcribe` (Gemini speech-to-text, max 5 MB audio) and `POST /api/v1/ai/speak` (Gemini TTS with PCM-to-WAV wrapping, max 4000 chars) in `ai.controllers.ts` and `ai.routes.ts`.
  - Added `VoiceInputButton` (`mode="browser"` on `HeroAiInput`, `mode="gemini"` on `FarmerDashboard` and `FarmerAiResponseView`) and `ReadAloudButton` on `FarmerAiResponseView` (initial assessment and AI follow-up replies) with browser speech synthesis fallback.
- **Localization**:
  - Added full English and Nepali translations in `client/messages/en.json` and `client/messages/ne.json`.

## Impact
- **Database**: No schema migration required; existing FK cascades and transactional cleanup handle all dependencies.
- **Security**: RBAC and resource ownership checks enforced on every new `DELETE` and voice endpoint.
