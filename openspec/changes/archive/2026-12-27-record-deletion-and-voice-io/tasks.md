# Tasks

- [x] 1.1 Add `DELETE /api/v1/ai/requests/:id` (`FARMER` owner or `ADMIN`) in `backend/src/feature/ai/ai.controllers.ts` and `ai.routes.ts`.
- [x] 1.2 Add `DELETE /api/v1/chat-rooms/:bookingId` and transactional `DELETE /api/v1/bookings/:id` (with `ADMIN` audit logging) in `backend/src/feature/consultation/consultation.controller.ts` and `consultation.routes.ts`.
- [x] 1.3 Add `POST /api/v1/ai/transcribe` and `POST /api/v1/ai/speak` in `backend/src/feature/ai/ai.controllers.ts` and `ai.routes.ts`.
- [x] 2.1 Add `deleteAiRequestApi`, `deleteChatRoomApi`, `deleteBookingApi`, `transcribeAiAudioApi`, and `speakAiTextApi` in `client/lib/api.ts`.
- [x] 2.2 Create `client/components/ConfirmDeleteModal.tsx` with reusable `TrashIcon`.
- [x] 2.3 Add delete buttons and confirmation modals to `FarmerHistoryView`, `FarmerAiResponseView`, `FarmerBookingsView`, `FarmerChatsView`, `TechnicianChatView`, `TechnicianDashboardView`, and `AdminRecordsView`.
- [x] 2.4 Create `VoiceInputButton.tsx` and `ReadAloudButton.tsx` and integrate them into `HeroAiInput`, `FarmerDashboard`, and `FarmerAiResponseView`.
- [x] 3.1 Add English and Nepali translations in `client/messages/en.json` and `client/messages/ne.json`.
- [x] 4.1 Verify backend `tsc` build, frontend `tsc --noEmit`, ESLint on modified client files, and i18n JSON validity.
- [x] 4.2 Sync OpenSpec main specs and archive change.
