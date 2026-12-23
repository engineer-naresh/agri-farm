## Why

Establish the OpenSpec V1 baseline documentation and build the complete, clickable AgriFarm (Agro Clinic) frontend UI across Landing, Auth/Onboarding, Farmer, Technician, and Admin flows so product flows can be reviewed end-to-end before wiring live PostgreSQL/Sequelize backend APIs and Supabase Storage.

## What Changes

- **OpenSpec baseline specs** under `openspec/config.yaml` and `openspec/specs/` (7 validated capability specs + `architecture-overview.md`) locking V1 decisions: Sequelize 6 + migrations, required `@gmail.com`-only email, private technician KYC documents (no `bio` field), AI answer caching on farmer approval, crop + animal scope, and 20% advance / 80% final payments.
- **Public & Auth/Onboarding UI** (`client/`):
  - Landing page (`/`) with agricultural meadow/contour theme, curved `rounded-full` pill buttons, `.btn-agri` press/ripple click animations, editorial hero photo (`/images/hero-farm.jpg`), interactive AI Input card (up to 5 PNG/JPEG photos, crops/animals dropdown, description), 4-step guide, testimonials, Technician CTA banner, and footer.
  - Sign Up (`/signup`) with Gmail-only validation, password show/hide toggle, Nepal `+977-XXXXXXXXXX` phone input, Google OAuth button, and saved diagnosis prompt banner.
  - OTP Verification (`/verify-otp`) with 6-digit autofill/paste inputs and 60s resend cooldown.
  - Onboarding (`/onboarding`) role selector (`Farmer` default vs `Technician`; never exposes `ADMIN`).
  - Login (`/login`) with Gmail-only validation, `Forgot Password?`, Google OAuth button, and role-based dashboard redirection.
- **Farmer Portal** (`/dashboard/farmer/*`):
  - Shared `FarmerShell` sidebar (`Profile`, `Dashboard`, `Bookings`, `Chats`, `History`, `Notifications` with live unread badge, `Logout`).
  - Profile (`/profile`), Dashboard with 3 stat cards & New Diagnosis (`/dashboard/farmer`), AI Response (`/ai-response`), History (`/history`), Book Technician (`/book-technician`), My Bookings with all 5 states (`/bookings`), Payment for 20% advance & 80% final (`/payment`), Consultation Chat (`/chats`), and Notifications (`/notifications`).
- **Technician Portal** (`/dashboard/technician/*`):
  - Shared `TechnicianShell` sidebar (auto-locks `Dashboard`, `Requests`, `Chats` until `APPROVED`; live unread `Notifications` badge).
  - Get Verified KYC (`/verification`), Dashboard & Requests (`/dashboard/technician`, `/requests`), Booking Request detail (`/requests/[id]`), Consultation Chat + Outcome Note + Mark Complete + Request Final 80% (`/chat`), Profile & Weekly Availability (`/profile`), and Notifications (`/notifications`).
- **Admin Portal** (`/dashboard/admin/*`):
  - Shared `AdminShell` sidebar with live Pending verification & QR-to-verify badges.
  - A1 Dashboard (`/dashboard/admin`) with summary cards, action cards, status charts, and Recent Admin Actions audit log.
  - A2 Technician Verification (`/verification`) with `Pending`/`Approved`/`Rejected`/`Suspended` tabs, private doc review, required reject/suspend reasons, and audit logging.
  - A3 Records (`/records`) with searchable, filterable, paginated `Users`, `Bookings` (Dispute `Resolve`), and `Payments` (`Verify QR` manual confirmation; no action on `FAILED`).
- **Client-side runtime fixes**:
  - Added `suppressHydrationWarning` on `<html>` and `<body>` in `client/app/layout.tsx` to avoid browser-extension attribute hydration noise.
  - Removed unnecessary `usePathname()` calls from `FarmerShell` and `TechnicianShell` to prevent Next.js 16 `cacheComponents` blocking prerender errors on dynamic routes.

## Out of Scope (Next Changes)

- Backend Express 5 bootstrap (`backend/src/index.ts`), Sequelize 6 models/migrations, `seedAdmin.ts`, and live `/api/v1/*` API endpoints.
- Real Supabase Storage uploads & short-lived signed URLs for diagnosis, chat, and KYC files.
- Real Google OAuth, SMS OTP, email delivery, eSewa/Khalti callbacks, and AI provider calls.
- Farmer post-completion Review screen (`/dashboard/farmer/review`) and live auth guards.
- Admin policy finalization for dispute decisions (refund/cancel/close) and QR verification evidence.
