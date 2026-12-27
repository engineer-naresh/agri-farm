# Tasks

- [x] 1.1 Create and run migration `202612270003-add-ai-messages.cjs` against Supabase PostgreSQL.
- [x] 1.2 Add `POST /api/v1/ai/requests/:id/messages` with multi-turn Gemini context, `AI_MAX_FOLLOW_UP_MESSAGES` (default `2`), atomic limit enforcement, and `429` rate-limit handling.
- [x] 1.3 Include `messages`, `maxFollowUpMessages`, and `remainingFollowUps` in `GET /api/v1/ai/requests/:id`.
- [x] 1.4 Build follow-up chat section in `FarmerAiResponseView.tsx` with remaining-turn badge, limit-reached notice, suggestion chips, and bold slightly larger disclaimer after both initial and follow-up AI responses.
- [x] 2.1 Expose `cropCode` in technician/farmer booking (`consultation.controller.ts`) and admin booking (`admin.controller.ts`) APIs.
- [x] 2.2 Add `crops` dictionary keyed by `crops.code` in `client/messages/ne.json` and `client/messages/en.json` and wire into all farmer, technician, and admin crop displays.
- [x] 2.3 Translate `BookTechnicianView`, `FarmerChatsView`, `ChatComposer`, `ChatImageBubble`, `FarmerProfileForm` (including land units), and `ChangePasswordCard` across `en.json` and `ne.json`.
- [x] 3.1 Verify backend build (`pnpm build`), client typecheck (`tsc --noEmit`), ESLint on all touched files, and i18n JSON validity.
- [x] 3.2 Sync OpenSpec main specs and archive change.
