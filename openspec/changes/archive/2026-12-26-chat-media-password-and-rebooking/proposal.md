# Proposal: Diagnosis & Chat Image Previews, Password Change, Payout Snapshot, and Rebook Flow

## Why

Alongside the two-hop payment verification rollout, farmers and technicians needed:
1. Reliable private previews for diagnosis/booking photos and multi-image chat attachments while Supabase Storage credentials remain unconfigured.
2. Self-service password changes on Farmer and Technician profile pages.
3. Immutable recipient account snapshots on Hop 2 `payment_payouts` records so historical transfers stay accurate even if a technician later updates their payout details.
4. A one-click **Rebook Technician** flow when a consultation chat finishes so farmers can seamlessly start a new booking cycle with the same technician.

## What Changes

- **Diagnosis & booking photo storage + preview (`ai-diagnosis`, `scheduled-booking`)**:
  - Migration `backend/src/migrations/202612250002-add-file-data-to-ai-request-images.cjs` adds nullable `file_data BYTEA` to `ai_request_images`.
  - Added `GET /api/v1/ai/requests/:id/images/:imageId` streaming stored PNG/JPEG bytes inline (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`) for the owning farmer, assigned technician via booking, or `ADMIN`.
  - Allowed attaching up to 5 photos directly when creating a booking or extending a linked AI diagnosis photo set, rendered through `ProtectedImage` in `FarmerAiResponseView`, `BookTechnicianView`, and `TechnicianRequestDetailView`.
- **Chat multi-image attachments & preview (`consultation-chat-and-reviews`)**:
  - Migration `backend/src/migrations/202612260001-add-image-data-to-messages.cjs` adds nullable `image_data BYTEA` to `messages`.
  - Updated `POST /api/v1/chat-rooms/:bookingId/messages` to validate PNG/JPEG MIME type, magic bytes, and 10 MB max size and persist bytes privately; added `GET /api/v1/chat-rooms/:bookingId/messages/:messageId/image` for room participants only.
  - Added `ChatComposer` (multi-image upload up to 5 photos per turn with optional caption on the last photo) and `ChatImageBubble` across `FarmerChatsView` and `TechnicianChatView`.
- **In-profile password change (`identity-and-profiles`)**:
  - Added `PATCH /api/v1/auth/password` (`FARMER` and `TECHNICIAN`) validating current password, minimum 8 chars, distinctness, and confirmation match, updating bcrypt `password_hash` and refreshing the session cookie.
  - Added `ChangePasswordCard` to farmer and technician profile pages.
- **Payout recipient snapshot (`payments`)**:
  - Migration `backend/src/migrations/202612270002-add-payout-recipient-snapshot.cjs` adds `recipient_account_name`, `recipient_account_number`, and `recipient_bank_name` columns to `payment_payouts`.
- **Rebook Technician after completed chat (`consultation-chat-and-reviews`, `scheduled-booking`)**:
  - Added optional `disabledAction` slot to `ChatComposer` and rendered a **Rebook Technician** button in `FarmerChatsView` when `finalPaid` closes the chat, as well as on `COMPLETED` bookings with `finalConfirmed = true` in `FarmerBookingsView`.
  - Updated `BookTechnicianView` to read `?technicianId=<id>` and pre-select that approved technician (falling back with an info banner if no longer approved/listed), letting the full booking, advance payment, chat, and final settlement cycle repeat cleanly.

## Capabilities

### Modified Capabilities
- `ai-diagnosis`: Transitional private `file_data` storage and RBAC-protected inline streaming endpoint for diagnosis/booking images.
- `consultation-chat-and-reviews`: Multi-image chat uploads with private preview endpoint and **Rebook Technician** action on completed chats.
- `scheduled-booking`: Photo attachment on direct bookings and `?technicianId=<id>` pre-selection for repeat bookings.
- `identity-and-profiles`: Authenticated `PATCH /api/v1/auth/password` flow for farmers and technicians.
- `payments`: Recipient account snapshot columns on `payment_payouts`.

## Impact

- **Database**: `202612250002-add-file-data-to-ai-request-images.cjs`, `202612260001-add-image-data-to-messages.cjs`, `202612270002-add-payout-recipient-snapshot.cjs`.
- **Backend**: `ai.controllers.ts`, `ai.routes.ts`, `auth.controller.ts`, `auth.routes.ts`, `consultation.controller.ts`, `consultation.routes.ts`, `admin.controller.ts`, `technician.controller.ts`, `shared/image-validation.ts`.
- **Client**: `ChatComposer.tsx`, `ChatImageBubble.tsx`, `ChangePasswordCard.tsx`, `ProtectedImage.tsx`, `PayoutAccountFields.tsx`, `lib/image.ts`, `lib/api.ts`, `FarmerAiResponseView.tsx`, `BookTechnicianView.tsx`, `FarmerBookingsView.tsx`, `FarmerChatsView.tsx`, `TechnicianChatView.tsx`, `TechnicianRequestDetailView.tsx`, farmer & technician profile pages.
