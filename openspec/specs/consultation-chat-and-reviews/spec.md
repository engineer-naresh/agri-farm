# consultation-chat-and-reviews Specification

## Purpose
Provides one private text-and-image chat room per accepted/confirmed consultation booking and enforces single post-completion farmer reviews.

## Requirements

### Requirement: One Chat Room per Booking
Each confirmed consultation booking SHALL have exactly one `chat_rooms` row enforced by a unique constraint on `booking_id`. Only the booking's farmer and assigned technician MAY read or send messages in that room. Any administrative access MUST be explicitly authorized and recorded in `admin_action_logs`. Chat rooms MUST unlock only after the technician confirms receipt of the `ADVANCE` payout and MUST lock for new messages once the admin confirms receipt of the `FINAL` payment.

#### Scenario: Create chat room on confirmed advance
- **WHEN** an `ADVANCE` payout transitions to `TECH_CONFIRMED` and the booking transitions to `CONFIRMED`
- **THEN** the system creates the unique `chat_rooms` record for that booking and notifies both parties

#### Scenario: Chat remains locked before technician confirms advance payout
- **WHEN** a farmer submits an `ADVANCE` screenshot or an admin sets `payments.status = ADMIN_CONFIRMED` or sends the payout, but the technician has not yet confirmed receipt
- **THEN** no `chat_rooms` record exists and the booking remains `ACCEPTED_AWAITING_ADVANCE`

#### Scenario: Chat locks when admin confirms final payment
- **WHEN** a `FINAL` payment transitions to `ADMIN_CONFIRMED`
- **THEN** the backend rejects new messages with `403 Forbidden` and the client disables the chat composer while keeping message history readable

#### Scenario: Block non-participant access
- **WHEN** a user who is neither the booking's farmer nor assigned technician requests chat messages or posts a message
- **THEN** the system denies access with an authorization error

### Requirement: Text and Image Chat Messages
Chat rooms SHALL support `TEXT` and `IMAGE` messages stored in `messages` (`chat_room_id`, `sender_id`, `message_type`, `content`, `image_bucket`, `image_storage_key`, `image_mime_type`, `image_data`, `read_at`, `created_at`). Enforced by `messages_content_chk`: a `TEXT` message MUST have non-empty `content` and null `image_storage_key`; an `IMAGE` message MUST have a non-null `image_storage_key` referencing private storage (`image/jpeg` or `image/png`). While Supabase Storage credentials are pending, uploaded image bytes are stored in nullable `messages.image_data` (`BYTEA`) and streamed exclusively through `GET /api/v1/chat-rooms/:bookingId/messages/:messageId/image` to room participants with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. Voice and video calls are out of scope for V1.

#### Scenario: Send text message
- **WHEN** a participant sends `message_type = TEXT` with non-empty content
- **THEN** the system validates participation, persists the `messages` row, and delivers it to the room

#### Scenario: Send image message
- **WHEN** a participant sends `message_type = IMAGE` with a valid PNG/JPEG file (or selects up to 5 images in `ChatComposer` with an optional caption attached to the last image)
- **THEN** the system validates MIME type, file signature, and size (max 10 MB), stores the image bytes privately, persists the `messages` row with `image_bucket`, `image_storage_key`, `image_mime_type`, and serves previews via authenticated blob fetches

#### Scenario: Reject empty text message
- **WHEN** a participant sends `message_type = TEXT` with empty or whitespace-only content
- **THEN** the system rejects the message with a validation error

#### Scenario: Reject invalid or oversized chat image
- **WHEN** a participant attempts to send a non-PNG/JPEG file, spoofed signature, or file exceeding 10 MB
- **THEN** the system rejects the message with `400 Bad Request`

### Requirement: Rebook Technician from Completed Chat
When a farmer's consultation chat is closed (`finalPaid` / `FINAL` payment confirmed by admin), the UI SHALL display a **Rebook Technician** button inside the disabled chat footer and on the completed booking card that navigates to `/dashboard/farmer/book-technician?technicianId=<id>` so the full booking, advance payment, consultation chat, and final settlement cycle can repeat.

#### Scenario: Rebook technician from closed chat footer
- **WHEN** a farmer views a chat room whose `FINAL` payment has been confirmed and the composer is disabled
- **THEN** a **Rebook Technician** button appears next to the locked notice and links to `/dashboard/farmer/book-technician?technicianId=<technicianId>`

#### Scenario: Rebook technician from completed booking card
- **WHEN** a farmer views a `COMPLETED` booking with `finalConfirmed = true` on My Bookings
- **THEN** a **Rebook Technician** button appears and links to `/dashboard/farmer/book-technician?technicianId=<technicianId>`

### Requirement: Single Review per Completed Booking
Only the booking's farmer SHALL be able to submit a `reviews` row for a `COMPLETED` booking, with an integer `rating` between 1 and 5 (`reviews_rating_check`) and an optional `comment`. The database MUST enforce a unique constraint on `reviews.booking_id`.

#### Scenario: Submit valid review
- **WHEN** the booking's farmer submits a rating of 4 with a comment after the booking reaches `COMPLETED`
- **THEN** the system persists the `reviews` row linked to the booking, farmer, and technician

#### Scenario: Reject duplicate or premature review
- **WHEN** a farmer attempts to submit a second review for the same booking or review a booking that is not `COMPLETED`
- **THEN** the system rejects the request
