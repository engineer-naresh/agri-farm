# Proposal: Google OAuth Sign-In, Focus-Aware Chat Unread Indicators, and Tailwind v4 Canonical Classes

## Why

Three sets of improvements were completed in the working tree:
1. **Google OAuth sign-in/sign-up was still a stub:** `LoginForm` and `SignupForm` showed placeholder messages for "Continue with Google" without a backend endpoint or Google Identity Services integration.
2. **Unread chat badge accuracy and cross-view visibility:** Polling `GET /api/v1/chat-rooms/:bookingId/messages` always marked messages as read even when the tab was unfocused/hidden, chat views auto-selected `rooms[0]` before the user clicked a conversation, shell sidebars only refreshed chat counts on events instead of periodically, and `Open Chat` buttons on bookings/dashboard/request-detail views did not display per-booking unread counts.
3. **Tailwind CSS v4 canonical class warnings:** `FarmerShell.tsx` and `TechnicianShell.tsx` emitted 4 `tailwindcss(suggestCanonicalClasses)` warnings each (`min-w-[20px]`, `rounded-[2rem]`, `bg-gradient-to-br`, `min-h-[540px]`).

## What Changes

- **Google OAuth authentication (`identity-and-profiles`):**
  - Add `google-auth-library` (`^11.4.1`), required env vars `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (`backend/src/shared/env.ts`, `backend/.env.example`), and `POST /api/v1/auth/google` (`googleAuthController`) using Google Identity Services `postmessage` authorization code exchange.
  - Verify ID token audience and `email_verified`, enforce `@gmail.com`, reject `ADMIN` self-registration, create new `users` rows with `passwordHash: null` and optional `avatarUrl`, backfill missing `avatarUrl` for existing users, issue the signed HTTP-only session cookie, and return `{ user, isNewUser }`.
  - Add `client/lib/google-auth.ts` and `googleAuthRequest()` in `client/lib/api.ts`, and wire "Continue with Google" in `LoginForm` and `SignupForm` with pending/disabled state and cancellation handling.
- **Focus-aware chat read tracking & unread indicators (`consultation-chat-and-reviews`):**
  - Support `?markRead=false` on `GET /api/v1/chat-rooms/:bookingId/messages` and pass `{ markRead?: boolean }` from `fetchBookingMessages()` in `client/lib/api.ts`.
  - In `FarmerChatsView` and `TechnicianChatView`, remove automatic `rooms[0]` selection (render an explicit empty selection prompt), mark messages read only when the document is both visible and focused, re-check on `focus` and `visibilitychange`, highlight unread rooms with amber border and bold preview, and call `notifyChatsUpdated()` when `totalUnreadCount` changes.
  - Add 10-second visibility-aware chat count polling to `FarmerShell`, `TechnicianShell`, `FarmerBookingsView`, `TechnicianDashboardView`, and `TechnicianRequestDetailView`, rendering pulsing `bg-harvest` unread badges on `Open Chat` buttons.
  - Wrap `TechnicianRequestDetailPage` async `params` resolution in React `<Suspense>` with a skeleton fallback.
- **Tailwind v4 canonical classes (`FarmerShell`, `TechnicianShell`):**
  - Replace `min-w-[20px]` → `min-w-5`, `rounded-[2rem]` → `rounded-4xl`, `bg-gradient-to-br` → `bg-linear-to-br`, and `min-h-[540px]` → `min-h-135` in both shell components (zero computed CSS change, 0 `suggestCanonicalClasses` warnings).

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `identity-and-profiles`: Enable Google OAuth (`POST /api/v1/auth/google`) for `@gmail.com` sign-in and role-gated onboarding via `postmessage` authorization code flow.
- `consultation-chat-and-reviews`: Add `?markRead=false` focus-aware read tracking, explicit room selection, cross-view unread chat badges with 10s visibility-aware polling, `<Suspense>` fallback for technician request detail, and Tailwind v4 canonical shell classes.

## Impact

- **Backend:** `backend/.env.example`, `backend/package.json`, `backend/pnpm-lock.yaml`, `backend/src/shared/env.ts`, `backend/src/feature/auth/auth.controller.ts`, `backend/src/feature/auth/auth.routes.ts`, `backend/src/feature/consultation/consultation.controller.ts`.
- **Client:** `client/lib/google-auth.ts`, `client/lib/api.ts`, `client/components/LoginForm.tsx`, `client/components/SignupForm.tsx`, `client/components/FarmerShell.tsx`, `client/components/TechnicianShell.tsx`, `client/components/FarmerBookingsView.tsx`, `client/components/FarmerChatsView.tsx`, `client/components/TechnicianChatView.tsx`, `client/components/TechnicianDashboardView.tsx`, `client/components/TechnicianRequestDetailView.tsx`, `client/app/dashboard/technician/requests/[id]/page.tsx`.
- **Database:** No schema or migration changes (uses existing `users.password_hash` nullable/optional, `users.avatar_url`, and `messages.read_at`).
