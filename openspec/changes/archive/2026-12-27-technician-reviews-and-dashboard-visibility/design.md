# Design: Technician Review Flow and Dashboard Visibility

## Backend Design
- Reuse the existing `reviews` table from `202612240001-initial-schema.cjs` (no new migration required).
- `POST /api/v1/bookings/:id/review` executes inside a Sequelize transaction:
  1. Validates `bookingId` UUID, integer `rating` in `1..5`, and trimmed `comment` length `<= 1000`.
  2. Locks the booking row with `FOR UPDATE`.
  3. Verifies existence (`404`), farmer ownership (`403`), `status === 'COMPLETED'` (`400`), and absence of an existing review (`409`, plus `23505` unique-violation guard).
  4. Inserts the `reviews` row and creates an `IN_APP` `REVIEW_RECEIVED` notification for `booking.technician_id`.
- `listMyBookings` performs `LEFT JOIN reviews rv ON rv.booking_id = b.id` so both farmer and technician views receive `reviewed` and `review` with zero extra API round-trips.
- `listMyChatRooms` exposes `EXISTS (SELECT 1 FROM reviews rv WHERE rv.booking_id = b.id) AS reviewed` so paid chat headers can toggle between **Leave Review** and **Reviewed**.

## Frontend Design
- `/dashboard/farmer/review/page.tsx` wraps `<FarmerReviewView />` in `<FarmerShell activeKey="bookings">` and `<Suspense>`, matching the pattern used by `/dashboard/farmer/payment/page.tsx`.
- Farmer entry points appear on completed/settled bookings (`FarmerBookingsView`) and paid chat headers (`FarmerChatsView`).
- Technician visibility reuses `fetchMyBookings()` data already fetched by `TechnicianDashboardView` and `TechnicianRequestDetailView`:
  - 4th KPI card (**Average Rating**) switches directly to the **Reviews** tab.
  - **Reviews** tab sorts reviewed bookings newest first by `review.createdAt`.
  - **History** table displays a compact `★ X/5` pill on reviewed rows.
  - `TechnicianNotificationsView` routes `REVIEW_RECEIVED` notifications directly to `/dashboard/technician/requests/<bookingId>`.
