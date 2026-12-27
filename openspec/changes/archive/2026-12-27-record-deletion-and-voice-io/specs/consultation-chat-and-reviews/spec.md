## ADDED Requirements

### Requirement: Delete Chat Room and Messages
A booking participant (`farmer_id` or `technician_id`) or an `ADMIN` SHALL be able to permanently delete a consultation chat room and all its messages (including `image_data` bytes) via `DELETE /api/v1/chat-rooms/:bookingId` (UUID-validated) without deleting the parent booking record.

#### Scenario: Participant deletes a chat conversation
- **WHEN** the booking's farmer or assigned technician confirms deletion from the sidebar room list or conversation header in `FarmerChatsView` or `TechnicianChatView`
- **THEN** the backend deletes the `chat_rooms` row (cascading all `messages`), returns `200 { bookingId, roomId, deleted: true }`, and the client dispatches `CHATS_SYNC_EVENT` and removes the room from view

#### Scenario: Reject non-participant chat deletion
- **WHEN** a non-admin user who is neither the farmer nor technician of the booking attempts `DELETE /api/v1/chat-rooms/:bookingId`
- **THEN** the backend returns `403 Forbidden`
