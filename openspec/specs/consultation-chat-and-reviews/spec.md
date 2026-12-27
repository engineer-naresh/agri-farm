# consultation-chat-and-reviews Specification

## Purpose
Provides one private text-and-image chat room per accepted/confirmed consultation booking and enforces single post-completion farmer reviews.

## Requirements

### Requirement: One Chat Room per Booking
Each confirmed consultation booking SHALL have exactly one `chat_rooms` row enforced by a unique constraint on `booking_id`. Only the booking's farmer and assigned technician MAY read or send messages in that room. Any administrative access MUST be explicitly authorized and recorded in `admin_action_logs`. Chat rooms MUST unlock only after the technician confirms receipt of the `ADVANCE` payout and SHALL remain open for messaging even after the `FINAL` payment is confirmed by admin.

#### Scenario: Create chat room on confirmed advance
- **WHEN** an `ADVANCE` payout transitions to `TECH_CONFIRMED` and the booking transitions to `CONFIRMED`
- **THEN** the system creates the unique `chat_rooms` record for that booking and notifies both parties

#### Scenario: Chat remains locked before technician confirms advance payout
- **WHEN** a farmer submits an `ADVANCE` screenshot or an admin sets `payments.status = ADMIN_CONFIRMED` or sends the payout, but the technician has not yet confirmed receipt
- **THEN** no `chat_rooms` record exists and the booking remains `ACCEPTED_AWAITING_ADVANCE`

#### Scenario: Chat remains open after final payment confirmation
- **WHEN** a `FINAL` payment transitions to `ADMIN_CONFIRMED` (or legacy `SUCCESS`)
- **THEN** the room displays a `PAID` badge while keeping message sending enabled for both farmer and technician, and the farmer chat header displays a **Rebook Technician** button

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

#### Scenario: View full chat image in lightbox or new tab
- **WHEN** a participant clicks a chat image thumbnail or its **View full** / **Open in tab** links
- **THEN** the image opens in a full-viewport portal lightbox (`document.body`, with **Open in Tab**, **Download**, Escape/backdrop close) or directly in a new browser tab via the authenticated `blob:` URL

#### Scenario: Unread chat message indicators and focus-aware read tracking
- **WHEN** the other participant has sent messages with `messages.read_at IS NULL`
- **THEN** `GET /api/v1/chat-rooms` returns per-room `unreadCount` and `totalUnreadCount`, showing pulsing `bg-harvest` count badges on the **Chats** sidebar links (polled every 10s while visible), room rows (highlighted with amber border and bold preview), and `Open Chat` links in `FarmerBookingsView`, `TechnicianDashboardView`, and `TechnicianRequestDetailView`; chat views require explicit room selection (no auto-select of `rooms[0]`) and pass `?markRead=false` to `GET /api/v1/chat-rooms/:bookingId/messages` while the tab is hidden or unfocused, marking messages read and dispatching `CHATS_SYNC_EVENT` once visible and focused

#### Scenario: Technician request detail streams inside Suspense fallback
- **WHEN** a technician navigates to `/dashboard/technician/requests/[id]`
- **THEN** the page resolves route `params` inside a React `<Suspense>` boundary displaying a skeleton fallback before rendering `TechnicianRequestDetailView`

### Requirement: Rebook Technician from Completed Chat
When a farmer's consultation chat has a confirmed final payment (`finalPaid = true`), the UI SHALL display a **Rebook Technician** button in the farmer chat header beside the `PAID` badge and on the completed booking card (`status === "COMPLETED" && finalConfirmed`) linking to `/dashboard/farmer/book-technician?technicianId=<id>` so the full booking, advance payment, consultation chat, and final settlement cycle can repeat.

#### Scenario: Rebook technician from paid chat header
- **WHEN** a farmer views a chat room whose `FINAL` payment has been confirmed (`PAID`)
- **THEN** a **Rebook Technician** button appears in the header beside the `PAID` badge while keeping chat open, linking to `/dashboard/farmer/book-technician?technicianId=<technicianId>`

#### Scenario: Rebook technician from completed booking card
- **WHEN** a farmer views a `COMPLETED` booking with `finalConfirmed = true` on My Bookings
- **THEN** a **Rebook Technician** button appears and links to `/dashboard/farmer/book-technician?technicianId=<technicianId>`

### Requirement: Single Review per Completed Booking
Only the booking's farmer SHALL be able to submit a `reviews` row for a `COMPLETED` booking via `POST /api/v1/bookings/:id/review`, with an integer `rating` between 1 and 5 (`reviews_rating_check`) and an optional `comment` (max 1000 characters). The database MUST enforce a unique constraint on `reviews.booking_id`. Submitting a review SHALL create an `IN_APP` `REVIEW_RECEIVED` notification for the assigned technician linked to the booking (`related_entity_type = 'BOOKING'`, `related_entity_id = bookingId`).

#### Scenario: Submit valid review
- **WHEN** the booking's farmer submits a rating of 4 with a comment after the booking reaches `COMPLETED`
- **THEN** the system persists the `reviews` row linked to the booking, farmer, and technician and notifies the technician with `REVIEW_RECEIVED`

#### Scenario: Reject duplicate or premature review
- **WHEN** a farmer attempts to submit a second review for the same booking or review a booking that is not `COMPLETED`
- **THEN** the system rejects the request

### Requirement: Farmer Review UI and Entry Points
The frontend SHALL provide `/dashboard/farmer/review?bookingId=<id>` with a 1–5 star rating selector, optional comment box (1000-character limit), and localized EN/NE states (loading, error, not completed, already reviewed, submitted confirmation with **Rebook Technician** and **Back to My Bookings**). Settled bookings (`status === "COMPLETED" && finalConfirmed`) on My Bookings and paid chat headers (`finalPaid = true`) SHALL show **Leave Review** before submission and a **Reviewed** badge afterward.

#### Scenario: Review entry points toggle after submission
- **WHEN** a farmer submits a review for a settled booking
- **THEN** My Bookings displays **Reviewed · X/5** (with the submitted comment when present) and the paid chat header displays **Reviewed** instead of **Leave Review**

### Requirement: Technician Review Visibility and Notification Routing
`GET /api/v1/bookings/my` SHALL return `reviewed` and `review` (`{ id, rating, comment, createdAt }`) for both farmers and technicians, and `GET /api/v1/chat-rooms` SHALL return `reviewed`. The technician dashboard (`/dashboard/technician`) SHALL display a clickable **Average Rating** KPI card, a **Reviews** tab listing all received reviews newest first with stars, comment, farmer metadata, and **View Booking** link, and compact `★ X/5` badges in the **History** table. `/dashboard/technician/requests/[id]` SHALL render a **Farmer Review** card for reviewed bookings, and `REVIEW_RECEIVED` notifications SHALL display **View Review** linking straight to that booking detail page.

#### Scenario: Navigate from review notification to review card
- **WHEN** a technician clicks **View Review** on a `REVIEW_RECEIVED` notification
- **THEN** the app opens `/dashboard/technician/requests/[id]` showing the **Farmer Review** card with rating, date, and comment

### Requirement: Delete Chat Room and Messages
A booking participant (`farmer_id` or `technician_id`) or an `ADMIN` SHALL be able to permanently delete a consultation chat room and all its messages (including `image_data` bytes) via `DELETE /api/v1/chat-rooms/:bookingId` (UUID-validated) without deleting the parent booking record.

#### Scenario: Participant deletes a chat conversation
- **WHEN** the booking's farmer or assigned technician confirms deletion from the sidebar room list or conversation header in `FarmerChatsView` or `TechnicianChatView`
- **THEN** the backend deletes the `chat_rooms` row (cascading all `messages`), returns `200 { bookingId, roomId, deleted: true }`, and the client dispatches `CHATS_SYNC_EVENT` and removes the room from view

#### Scenario: Reject non-participant chat deletion
- **WHEN** a non-admin user who is neither the farmer nor technician of the booking attempts `DELETE /api/v1/chat-rooms/:bookingId`
- **THEN** the backend returns `403 Forbidden`

