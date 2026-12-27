# Proposal: Action Indicators, Chat Image Lightbox Fix, and Unlocked Post-Payment Chat

## Why

1. Farmers and technicians needed the same pulsing `bg-harvest` indicator dots and count pill badges used on **Notifications** across **Dashboard**, **Bookings**, **Requests**, **Payouts**, and **Chats** so pending actions and unread messages are immediately visible.
2. Chat image previews rendered a `fixed inset-0` modal inside `.animate-pop-in` (which retains `transform`), trapping and clipping the modal inside the message bubble with no way to open the full image in a new tab.
3. Locking consultation chat after final payment prevented follow-up advice between the farmer and technician after settlement.

## What Changes

- **Action & unread indicators (`consultation-chat-and-reviews`, `scheduled-booking`)**:
  - Shared `canFarmerPayAdvance`, `canFarmerPayFinal`, and `countFarmerActionablePayments` helpers in `client/lib/api.ts`, plus `notifyAdminDataUpdated()` calls on `acceptBookingApi`, `rejectBookingApi`, `submitBookingPaymentApi`, and `completeBookingApi`.
  - Farmer sidebar **Dashboard** & **Bookings** (and the **Pending Payments** card in `FarmerDashboard`) show pulsing harvest indicators for actionable 20% advance / 80% final payments.
  - Technician sidebar **Dashboard** (`pendingRequests + pendingPayouts`) & **Requests** (`pendingRequests`), plus the **Requests** and **Payouts** tabs inside `TechnicianDashboardView`, show pulsing harvest indicators matching **Notifications**.
  - Added unread tracking using existing `messages.read_at`: `listMyChatRooms` returns per-room `unreadCount` and `totalUnreadCount`; `getBookingMessages` marks incoming unread messages read (`read_at = NOW()`) and returns `markedReadCount`. Added `CHATS_SYNC_EVENT` / `notifyChatsUpdated()` and pulsing indicators on the **Chats** sidebar item and unselected chat room rows.
- **Chat image viewer & Open in tab (`consultation-chat-and-reviews`)**:
  - Rendered the `ChatImageBubble` full-screen lightbox via `createPortal(..., document.body)` to escape `.animate-pop-in` containing blocks.
  - Added **View full**, **Open in tab** (authenticated `blob:` URL), **Download**, Escape/backdrop close, and body scroll lock.
- **Keep chats open after final payment (`consultation-chat-and-reviews`)**:
  - Removed the `403` chat-lock check in `postBookingMessage`, set `chatLocked: false` in `confirmAdminPayment`, kept `ChatComposer` enabled in both `FarmerChatsView` and `TechnicianChatView`, updated badges from `Closed` / `PAID · CHAT CLOSED` to `Paid` / `PAID`, kept unread badges visible on paid rooms, and moved **Rebook Technician** into the farmer chat header beside `PAID`.
  - Updated chat-lock wording in `admin.controller.ts`, `FarmerPaymentView.tsx`, and `AdminRecordsView.tsx`.

## Impact

- **Backend**: `consultation.controller.ts`, `admin.controller.ts`.
- **Client**: `lib/api.ts`, `FarmerShell.tsx`, `FarmerDashboard.tsx`, `FarmerBookingsView.tsx`, `FarmerChatsView.tsx`, `FarmerPaymentView.tsx`, `TechnicianShell.tsx`, `TechnicianDashboardView.tsx`, `TechnicianChatView.tsx`, `ChatImageBubble.tsx`, `AdminRecordsView.tsx`.
- **No database migration required**: reuses existing `messages.read_at`.
