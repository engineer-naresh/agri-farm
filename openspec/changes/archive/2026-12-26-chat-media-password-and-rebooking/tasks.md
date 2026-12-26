# Tasks

## 1. Media Storage & Previews

- [x] 1.1 Add migration `202612250002-add-file-data-to-ai-request-images.cjs` and `GET /api/v1/ai/requests/:id/images/:imageId` with farmer/assigned-technician/admin authorization.
- [x] 1.2 Support attaching up to 5 PNG/JPEG photos during booking creation and display authenticated previews via `ProtectedImage`.
- [x] 1.3 Add migration `202612260001-add-image-data-to-messages.cjs`, `GET /api/v1/chat-rooms/:bookingId/messages/:messageId/image`, `ChatComposer` (multi-image upload), and `ChatImageBubble`.

## 2. Password Change & Payout Recipient Snapshot

- [x] 2.1 Add `PATCH /api/v1/auth/password` (`FARMER`, `TECHNICIAN`) and `ChangePasswordCard` on farmer and technician profile pages.
- [x] 2.2 Add migration `202612270002-add-payout-recipient-snapshot.cjs` to store `recipient_account_name`, `recipient_account_number`, and `recipient_bank_name` on `payment_payouts`.

## 3. Rebook Technician Flow

- [x] 3.1 Add `disabledAction` slot to `ChatComposer` and render **Rebook Technician** inside `FarmerChatsView` when `finalPaid` is `true` and inside `FarmerBookingsView` when `status === "COMPLETED" && finalConfirmed`.
- [x] 3.2 Update `BookTechnicianView` to read `?technicianId=<id>`, pre-select the matching approved technician, and show a fallback notice if unavailable.
