# Tasks

- [x] 1.1 Add shared farmer payment helpers and dispatch `notifyAdminDataUpdated()` on booking/payment mutations in `client/lib/api.ts`.
- [x] 1.2 Add pulsing harvest indicators on Farmer **Dashboard**, **Bookings**, and **Pending Payments** card, and on Technician **Dashboard**, **Requests**, and the **Requests** / **Payouts** tabs.
- [x] 1.3 Add unread chat tracking via `messages.read_at` in `consultation.controller.ts`, `CHATS_SYNC_EVENT` in `client/lib/api.ts`, and pulsing indicators on **Chats** nav links and unselected chat rooms.
- [x] 2.1 Move `ChatImageBubble` lightbox to `createPortal(..., document.body)` and add **View full**, **Open in tab**, and **Download** actions.
- [x] 3.1 Remove the `FINAL` payment chat lock in `postBookingMessage`, `confirmAdminPayment`, `FarmerChatsView`, and `TechnicianChatView`; move **Rebook Technician** to the farmer chat header beside the `PAID` badge; update copy in `FarmerPaymentView` and `AdminRecordsView`.
