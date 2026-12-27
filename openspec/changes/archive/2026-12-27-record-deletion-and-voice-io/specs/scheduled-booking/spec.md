## ADDED Requirements

### Requirement: Delete Booking with Transactional Cleanup
A booking participant (`farmer_id` or `technician_id`) or an `ADMIN` SHALL be able to permanently delete a booking via `DELETE /api/v1/bookings/:id` (UUID-validated). Inside a single transaction (`SELECT ... FOR UPDATE`), the backend MUST remove related `notifications`, `payment_payouts`, `payments` (handling `ON DELETE RESTRICT`), and the `bookings` row (cascading `chat_rooms`, `messages`, and `reviews`). When invoked by an `ADMIN`, the transaction MUST append a `DELETE_BOOKING` entry to `admin_action_logs`.

#### Scenario: Delete booking from farmer, technician, or admin UI
- **WHEN** an authorized user confirms deletion via `ConfirmDeleteModal` in `FarmerBookingsView`, `FarmerHistoryView` (Consultations tab), `TechnicianDashboardView` (Requests or History tab), or `AdminRecordsView` (Bookings tab)
- **THEN** the backend atomically removes the booking and dependent rows, returns `200 { id, deleted: true }`, and the client dispatches `notifyAdminDataUpdated()` and `notifyChatsUpdated()`

#### Scenario: Reject unauthorized booking deletion
- **WHEN** a non-admin user who is neither the farmer nor technician of the booking calls `DELETE /api/v1/bookings/:id`
- **THEN** the backend returns `403 Forbidden`
