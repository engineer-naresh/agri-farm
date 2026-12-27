# Proposal: Technician Review Flow and Dashboard Visibility

## Why
1. The `reviews` database table and technician-rating aggregation existed, and `openspec/specs/consultation-chat-and-reviews/spec.md` specified single post-completion reviews, but neither the backend submission route nor the farmer review UI had been implemented.
2. When a farmer submitted a review, the technician received a `REVIEW_RECEIVED` notification, yet the review rating and comment were not surfaced anywhere on the technician dashboard, request detail view, or notification action target.

## What Changes
- **Backend Consultation API (`consultation.controller.ts`, `consultation.routes.ts`)**:
  - Add `POST /api/v1/bookings/:id/review` (`requireAuth`, `requireRole("FARMER")`) validating UUID `bookingId`, integer `rating` (1–5), optional `comment` (max 1000 chars), ownership (`farmer_id === req.auth.sub`), `COMPLETED` booking status, and uniqueness (`409` on duplicate or PostgreSQL `23505`).
  - Insert an `IN_APP` `REVIEW_RECEIVED` notification for the technician linked to the booking (`related_entity_type = 'BOOKING'`, `related_entity_id = bookingId`).
  - Extend `GET /api/v1/bookings/my` to `LEFT JOIN reviews` and return `reviewed` and `review` (`{ id, rating, comment, createdAt }`) for both farmers and technicians.
  - Extend `GET /api/v1/chat-rooms` to return `reviewed` boolean per room.
- **Farmer Review UI & Entry Points (`client/app/dashboard/farmer/review/page.tsx`, `FarmerReviewView.tsx`, `FarmerBookingsView.tsx`, `FarmerChatsView.tsx`, `api.ts`)**:
  - Add `BookingReviewApiItem` and `submitBookingReviewApi(...)` in `client/lib/api.ts`.
  - Build `/dashboard/farmer/review?bookingId=<id>` with interactive 1–5 star rating selector, optional comment textarea (with 1000-char counter), loading/error/not-completed/already-reviewed/success states, and **Back to My Bookings** / **Rebook Technician** actions.
  - Show **★ Leave Review** (or **★ Reviewed · X/5** badge with comment preview) on settled bookings (`status === "COMPLETED" && finalConfirmed`) in `FarmerBookingsView.tsx`, and in paid chat headers (`finalPaid`) in `FarmerChatsView.tsx`.
- **Technician Review Visibility (`TechnicianDashboardView.tsx`, `TechnicianRequestDetailView.tsx`, `TechnicianNotificationsView.tsx`)**:
  - Add a clickable **Average Rating** KPI card (`★ avg` + review count) and a **Reviews** tab in `TechnicianDashboardView.tsx` listing submitted reviews (stars, rating, farmer, district, booking ref, date, comment, and **View Booking** link), newest first.
  - Show a compact **★ X/5** badge beside the farmer name in the **History** table for reviewed bookings.
  - Display a **Farmer Review** card on `TechnicianRequestDetailView.tsx` when `booking.reviewed && booking.review` is present.
  - Route `REVIEW_RECEIVED` notifications directly to `/dashboard/technician/requests/<bookingId>` with an amber dot and **View Review** label.
- **Localization (`en.json`, `ne.json`)**: Add complete English and Nepali translations across `farmerReview`, `farmerBookings`, `farmerChats`, `techDashboard`, `techRequestDetail`, and `techNotifications`.

## Impact
- `consultation-chat-and-reviews`: Implements `POST /api/v1/bookings/:id/review`, farmer post-completion review UI and entry points, `REVIEW_RECEIVED` notification routing, and technician dashboard/detail review visibility.
- `frontend-mvp-ui-flows`: Completes task `7.1 Build Farmer Review screen (/dashboard/farmer/review)`.
