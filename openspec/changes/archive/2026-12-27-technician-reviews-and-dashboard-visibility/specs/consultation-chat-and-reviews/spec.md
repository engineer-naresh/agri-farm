## ADDED Requirements

### Requirement: Farmer Review Submission UI and Entry Points
The system SHALL expose `POST /api/v1/bookings/:id/review` (`FARMER` role, booking owner, `COMPLETED` status, unique per booking) and provide `/dashboard/farmer/review?bookingId=<id>` so farmers can submit a 1–5 star rating and optional comment (max 1000 characters). Submitting a review SHALL create an `IN_APP` `REVIEW_RECEIVED` notification for the assigned technician linked to the booking.

#### Scenario: Submit review from settled booking or paid chat
- **WHEN** a farmer views a settled booking (`status === "COMPLETED" && finalConfirmed`) on My Bookings or a paid chat header (`finalPaid = true`) that has not yet been reviewed
- **THEN** a **Leave Review** link routes to `/dashboard/farmer/review?bookingId=<bookingId>`, and once submitted displays a **Reviewed** badge (with rating and optional comment preview on My Bookings)

#### Scenario: Reject invalid, premature, or duplicate review
- **WHEN** a user submits a review with an out-of-range rating, for a non-owned booking, for a booking that is not `COMPLETED`, or for a booking that already has a review
- **THEN** the API rejects the request with `400`, `403`, or `409` respectively

### Requirement: Technician Review Visibility and Notification Routing
`GET /api/v1/bookings/my` SHALL return `reviewed` and `review` (`{ id, rating, comment, createdAt }`) for both farmers and technicians, and `GET /api/v1/chat-rooms` SHALL return `reviewed`. The technician portal MUST surface received reviews on the dashboard, request detail view, and notifications.

#### Scenario: View reviews on technician dashboard
- **WHEN** a technician opens `/dashboard/technician`
- **THEN** an **Average Rating** KPI card (clicking opens the **Reviews** tab), a **Reviews** tab listing all farmer reviews newest first with stars, comment, farmer info, and **View Booking** link, and `★ X/5` badges in the **History** table display submitted reviews

#### Scenario: View review on request detail and from notification
- **WHEN** a technician clicks a `REVIEW_RECEIVED` notification or opens a reviewed booking's request detail page (`/dashboard/technician/requests/[id]`)
- **THEN** the notification navigates directly to that request detail page (**View Review**) where a **Farmer Review** card displays the star rating, submission date, and comment
