# consultation-chat-and-reviews Specification

## Purpose
Provides one private text-and-image chat room per accepted/confirmed consultation booking and enforces single post-completion farmer reviews.

## Requirements

### Requirement: One Chat Room per Booking
Each confirmed consultation booking SHALL have exactly one `chat_rooms` row enforced by a unique constraint on `booking_id`. Only the booking's farmer and assigned technician MAY read or send messages in that room. Any administrative access MUST be explicitly authorized and recorded in `admin_action_logs`.

#### Scenario: Create chat room on confirmed advance
- **WHEN** a booking's `ADVANCE` payment is verified as `SUCCESS` and the booking transitions to `CONFIRMED`
- **THEN** the system creates the unique `chat_rooms` record for that booking and notifies both parties

#### Scenario: Block non-participant access
- **WHEN** a user who is neither the booking's farmer nor assigned technician requests chat messages or posts a message
- **THEN** the system denies access with an authorization error

### Requirement: Text and Image Chat Messages
Chat rooms SHALL support `TEXT` and `IMAGE` messages stored in `messages` (`chat_room_id`, `sender_id`, `message_type`, `content`, `image_bucket`, `image_storage_key`, `image_mime_type`, `read_at`, `created_at`). Enforced by `messages_content_chk`: a `TEXT` message MUST have non-empty `content` and null `image_storage_key`; an `IMAGE` message MUST have a non-null `image_storage_key` referencing private Supabase Storage (`image/jpeg` or `image/png`). Voice and video calls are out of scope for V1.

#### Scenario: Send text message
- **WHEN** a participant sends `message_type = TEXT` with non-empty content
- **THEN** the system validates participation, persists the `messages` row, and delivers it to the room

#### Scenario: Send image message
- **WHEN** a participant sends `message_type = IMAGE` with a valid PNG/JPEG file
- **THEN** the system validates MIME type, file signature, and size, stores the image in private Supabase Storage, and persists the `messages` row with `image_bucket`, `image_storage_key`, and `image_mime_type`

#### Scenario: Reject empty text message
- **WHEN** a participant sends `message_type = TEXT` with empty or whitespace-only content
- **THEN** the system rejects the message with a validation error

### Requirement: Single Review per Completed Booking
Only the booking's farmer SHALL be able to submit a `reviews` row for a `COMPLETED` booking, with an integer `rating` between 1 and 5 (`reviews_rating_check`) and an optional `comment`. The database MUST enforce a unique constraint on `reviews.booking_id`.

#### Scenario: Submit valid review
- **WHEN** the booking's farmer submits a rating of 4 with a comment after the booking reaches `COMPLETED`
- **THEN** the system persists the `reviews` row linked to the booking, farmer, and technician

#### Scenario: Reject duplicate or premature review
- **WHEN** a farmer attempts to submit a second review for the same booking or review a booking that is not `COMPLETED`
- **THEN** the system rejects the request
