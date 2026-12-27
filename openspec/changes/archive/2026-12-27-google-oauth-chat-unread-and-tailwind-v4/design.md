# Design: Google OAuth, Focus-Aware Chat Unread Tracking, and Tailwind v4 Shells

## Google OAuth Authorization Code Flow (`postmessage`)
- The client loads Google Identity Services (`https://accounts.google.com/gsi/client`) lazily once via `requestGoogleAuthCode()` using `NEXT_PUBLIC_GOOGLE_CLIENT_ID` and `ux_mode: "popup"`, `select_account: true`.
- The backend exchanges the authorization code via `OAuth2Client.getToken({ code, redirect_uri: "postmessage" })` and verifies the returned `id_token` against `env.GOOGLE_CLIENT_ID`.
- Gmail-only (`GMAIL_REGEX`), `email_verified`, active-user check, and `ADMIN` self-registration prevention mirror the standard email/password policy.
- New users are created with `passwordHash: null` and `phone: null` and routed to `/onboarding` to complete profile setup; existing users reuse their account (backfilling `avatarUrl` if previously empty) and route directly to their role dashboard.
- User cancellations (`access_denied`, `popup_closed`) throw `GoogleAuthCancelledError` and return quietly without displaying an error banner.

## Focus-Aware Chat Read Tracking & Polling
- `GET /api/v1/chat-rooms/:bookingId/messages` skips the `UPDATE messages SET read_at = NOW()` query when `?markRead=false` is passed.
- Both chat views compute `canMarkRead = document.visibilityState === "visible" && document.hasFocus()`, preventing background tabs or split windows from clearing unread badges prematurely, and immediately re-fetch on `focus` and `visibilitychange`.
- Removing the `rooms[0]?.bookingId` fallback ensures opening `/dashboard/farmer/chats` or `/dashboard/technician/chat` without `?bookingId=` does not silently mark the first room as read.
- `FarmerShell`, `TechnicianShell`, `FarmerBookingsView`, `TechnicianDashboardView`, and `TechnicianRequestDetailView` poll `fetchMyChatRooms()` every 10 seconds only while `document.visibilityState === "visible"`, and subscribe to `CHATS_SYNC_EVENT` for immediate updates.

## Tailwind CSS v4 Canonical Classes
- Updated both portal shells to match Tailwind v4.3.3 canonical utilities (`min-w-5`, `rounded-4xl`, `bg-linear-to-br`, `min-h-135`), yielding identical computed CSS and clearing all `tailwindcss(suggestCanonicalClasses)` diagnostics.
