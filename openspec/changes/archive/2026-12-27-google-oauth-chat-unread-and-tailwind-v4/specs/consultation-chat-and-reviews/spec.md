## MODIFIED Requirements

### Requirement: Text and Image Chat Messages
Chat rooms SHALL support `TEXT` and `IMAGE` messages stored in `messages` (`chat_room_id`, `sender_id`, `message_type`, `content`, `image_bucket`, `image_storage_key`, `image_mime_type`, `image_data`, `read_at`, `created_at`). `GET /api/v1/chat-rooms/:bookingId/messages` SHALL support `?markRead=false` so background or unfocused polling does not clear unread state prematurely.

#### Scenario: Focus-aware unread tracking and explicit room selection
- **WHEN** a participant opens the Chats page without a `bookingId` query param, or leaves an open conversation tab hidden/unfocused while polling
- **THEN** the UI displays an explicit conversation selection prompt (instead of auto-selecting the first room), passes `markRead=false` while unfocused/hidden, highlights unread rooms with amber styling and bold preview text, and refreshes unread counts every 10 seconds while visible across portal sidebars and `Open Chat` links (`FarmerBookingsView`, `TechnicianDashboardView`, `TechnicianRequestDetailView`)
