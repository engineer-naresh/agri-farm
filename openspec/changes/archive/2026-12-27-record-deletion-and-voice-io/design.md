# Design

## Record Deletion Strategy
- **AI Diagnosis (`ai_requests`)**: `ai_request_images`, `ai_responses`, and `ai_messages` already declare `ON DELETE CASCADE`, and `bookings.ai_request_id` declares `ON DELETE SET NULL`. A direct ownership-checked `DELETE FROM ai_requests WHERE id = :id` removes the diagnosis and all dependent AI data without affecting linked bookings.
- **Chat Rooms (`chat_rooms`)**: `messages.chat_room_id` declares `ON DELETE CASCADE`, so deleting a `chat_rooms` row purges all text/image messages and `image_data` bytes while preserving the parent booking record.
- **Bookings (`bookings`)**: `payments.booking_id`, `payment_payouts.booking_id`, and `payment_payouts.payment_id` declare `ON DELETE RESTRICT`. Inside a single Sequelize transaction with `SELECT ... FOR UPDATE`, the handler removes:
  1. `notifications` where `related_entity_type = 'BOOKING' AND related_entity_id = :bookingId`
  2. `payment_payouts` linked by `booking_id` or `payments.booking_id`
  3. `payments` linked by `booking_id`
  4. `bookings` row (cascading `chat_rooms`, `messages`, and `reviews`)
  5. When caller role is `ADMIN`, appends `DELETE_BOOKING` to `admin_action_logs` with `{ previousStatus, farmerId, technicianId }`.

## Confirmation Modal & Client Sync
- `ConfirmDeleteModal` provides consistent Escape/backdrop dismissal, busy state, and destructive warning copy tailored to each entity type.
- `deleteBookingApi` dispatches `notifyAdminDataUpdated()` and `notifyChatsUpdated()`.
- `deleteChatRoomApi` dispatches `notifyChatsUpdated()`.

## Voice Input & Read-Aloud
- `POST /api/v1/ai/transcribe` validates allowed audio data URLs (≤ 5 MB), forwards inline audio to Gemini with language-aware transcription instructions (`ne` Devanagari / `en` English), and maps Gemini `429` responses to HTTP `429`.
- `POST /api/v1/ai/speak` validates text length (≤ 4000 chars), requests Gemini TTS audio (`GEMINI_TTS_MODEL`, default `gemini-3.8-flash-lite-tts`), wraps raw PCM/L16 responses as WAV, and returns `{ mimeType, audioBase64 }`.
- `VoiceInputButton` supports browser Web Speech API (`mode="browser"` for logged-out landing page) and authenticated Gemini recording/transcription (`mode="gemini"` inside the farmer portal).
- `ReadAloudButton` plays Gemini TTS audio and falls back gracefully if unavailable.
