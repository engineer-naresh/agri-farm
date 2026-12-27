## MODIFIED Requirements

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
