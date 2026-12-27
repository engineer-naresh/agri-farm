# Tasks

## 1. Google OAuth Sign-In and Sign-Up

- [x] 1.1 Install `google-auth-library` in `backend/package.json` (`backend/pnpm-lock.yaml`), declare `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend/src/shared/env.ts` and `backend/.env.example`.
- [x] 1.2 Implement `googleAuthController` in `backend/src/feature/auth/auth.controller.ts` and mount `POST /api/v1/auth/google` in `backend/src/feature/auth/auth.routes.ts`.
- [x] 1.3 Add `client/lib/google-auth.ts` and `googleAuthRequest()` in `client/lib/api.ts`, and wire "Continue with Google" in `client/components/LoginForm.tsx` and `client/components/SignupForm.tsx`.

## 2. Focus-Aware Chat Unread Tracking and Cross-View Badges

- [x] 2.1 Support `?markRead=false` in `getBookingMessages` (`backend/src/feature/consultation/consultation.controller.ts`) and add `{ markRead?: boolean }` option to `fetchBookingMessages()` in `client/lib/api.ts`.
- [x] 2.2 Update `client/components/FarmerChatsView.tsx` and `client/components/TechnicianChatView.tsx` to require explicit conversation selection, pass focus/visibility-aware `markRead`, highlight unread rooms, and emit `CHATS_SYNC_EVENT` on unread total changes.
- [x] 2.3 Add 10-second visibility-aware chat count polling to `FarmerShell.tsx`, `TechnicianShell.tsx`, `FarmerBookingsView.tsx`, `TechnicianDashboardView.tsx`, and `TechnicianRequestDetailView.tsx`, rendering pulsing `bg-harvest` badges on `Open Chat` links.
- [x] 2.4 Wrap `TechnicianRequestDetailPage` (`client/app/dashboard/technician/requests/[id]/page.tsx`) async `params` resolution in `<Suspense>` with a loading skeleton fallback.

## 3. Tailwind v4 Canonical Class Fixes & Verification

- [x] 3.1 Replace `min-w-[20px]` → `min-w-5`, `rounded-[2rem]` → `rounded-4xl`, `bg-gradient-to-br` → `bg-linear-to-br`, and `min-h-[540px]` → `min-h-135` in `client/components/FarmerShell.tsx` and `client/components/TechnicianShell.tsx`.
- [x] 3.2 Verify Tailwind v4 `canonicalizeCandidates` returns `0` warnings, `eslint` reports `0` errors on both shell components, and `tsc --noEmit` passes in both `backend` and `client`.
