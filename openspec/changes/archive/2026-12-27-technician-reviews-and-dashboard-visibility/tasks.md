# Tasks

- [x] 1.1 Implement `POST /api/v1/bookings/:id/review` with validation, ownership/status/duplicate guards, and `REVIEW_RECEIVED` technician notification in `consultation.controller.ts` and `consultation.routes.ts`.
- [x] 1.2 Return `reviewed` and `review` fields from `listMyBookings`, and `reviewed` from `listMyChatRooms`.
- [x] 2.1 Add `BookingReviewApiItem`, updated `BookingApiItem`/`ChatRoomApiItem` types, and `submitBookingReviewApi(...)` in `client/lib/api.ts`.
- [x] 2.2 Build `/dashboard/farmer/review` (`page.tsx` and `FarmerReviewView.tsx`) and add **Leave Review** / **Reviewed** entry points in `FarmerBookingsView.tsx` and `FarmerChatsView.tsx`.
- [x] 3.1 Add **Average Rating** KPI card, **Reviews** tab, and **History** rating badges in `TechnicianDashboardView.tsx`.
- [x] 3.2 Add **Farmer Review** card in `TechnicianRequestDetailView.tsx` and direct **View Review** routing for `REVIEW_RECEIVED` notifications in `TechnicianNotificationsView.tsx`.
- [x] 4.1 Add English and Nepali translations in `client/messages/en.json` and `client/messages/ne.json`.
- [x] 5.1 Verify backend/client `tsc --noEmit`, ESLint on touched files, and i18n JSON validity.
- [x] 5.2 Sync OpenSpec main specs, mark task `7.1` complete, and archive change.
