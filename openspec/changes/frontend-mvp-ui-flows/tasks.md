## 1. OpenSpec Baseline

- [x] 1.1 Explore repo, resolve ORM/email/AI-cache/KYC decisions, and write `openspec/config.yaml`
- [x] 1.2 Write `openspec/specs/architecture-overview.md` (22 Sequelize entities, state machine, API outline)
- [x] 1.3 Write and strictly validate all 7 capability specs under `openspec/specs/` (`7/7 passed`)

## 2. Theme, Landing & Auth Flows

- [x] 2.1 Configure agricultural contour theme, glass cards, curved pill buttons, and `.btn-agri` click/ripple animations
- [x] 2.2 Build Landing page (`/`) with hero image, interactive `AI Input` card, steps, testimonials, technician CTA, and footer
- [x] 2.3 Build Sign Up (`/signup`) with `@gmail.com`-only check, password toggle, Nepal phone validation, and saved prompt banner
- [x] 2.4 Build OTP Verification (`/verify-otp`) with 6-digit autofill/paste and 60s resend timer
- [x] 2.5 Build Onboarding (`/onboarding`) role selector (`Farmer` default / `Technician`)
- [x] 2.6 Build Login (`/login`) with role-based dashboard redirect and `/dashboard` router

## 3. Farmer Portal

- [x] 3.1 Build `FarmerShell` sidebar with live unread notification badge and mobile drawer
- [x] 3.2 Build Farmer Profile (`/dashboard/farmer/profile`) with cascading Nepal province/district and crop pills
- [x] 3.3 Build Farmer Dashboard (`/dashboard/farmer`) with 3 live stat cards and `New Diagnosis` form
- [x] 3.4 Build AI Response (`/dashboard/farmer/ai-response`) with photo gallery, structured guidance, `Answer Approved`, and `Book Technician`
- [x] 3.5 Build History (`/dashboard/farmer/history`) with search, 3 tabs, and table
- [x] 3.6 Build Book Technician (`/dashboard/farmer/book-technician`) with filters, verified technician list, and 20%/80% fee breakdown
- [x] 3.7 Build My Bookings (`/dashboard/farmer/bookings`) covering all 5 lifecycle states
- [x] 3.8 Build Payment (`/dashboard/farmer/payment`) for 20% advance and 80% final (`eSewa`, `Khalti`, `QR`)
- [x] 3.9 Build Consultation Chat (`/dashboard/farmer/chats`) with separate `TEXT` and `IMAGE` messages
- [x] 3.10 Build Notifications (`/dashboard/farmer/notifications`) with `Mark all read` and deep links

## 4. Technician Portal

- [x] 4.1 Build `TechnicianShell` sidebar with locked states until `APPROVED` and live unread notification badge
- [x] 4.2 Build Get Verified KYC (`/dashboard/technician/verification`) with private document upload and status banner
- [x] 4.3 Build Technician Dashboard & Requests (`/dashboard/technician`, `/requests`) with 4 stat cards and 3 tabs
- [x] 4.4 Build Booking Request Detail (`/dashboard/technician/requests/[id]`) matching 2-column wireframe
- [x] 4.5 Build Consultation Chat (`/dashboard/technician/chat`) with outcome note, `Mark Complete`, and `Request Final 80%`
- [x] 4.6 Build Profile & Weekly Availability (`/dashboard/technician/profile`) without `bio` field
- [x] 4.7 Build Technician Notifications (`/dashboard/technician/notifications`)

## 5. Admin Portal

- [x] 5.1 Build `AdminShell` sidebar with live Pending KYC and QR-to-verify badges
- [x] 5.2 Build A1 Admin Dashboard (`/dashboard/admin`) with summary cards, action cards, status charts, and audit log table
- [x] 5.3 Build A2 Technician Verification (`/dashboard/admin/verification`) with status tabs, required reject/suspend reasons, and audit logging
- [x] 5.4 Build A3 Records (`/dashboard/admin/records`) with search, filter, and pagination for `Users`, `Bookings` (disputes), and `Payments` (`Verify QR`)

## 6. Runtime Fixes & Verification

- [x] 6.1 Fix browser-extension hydration warnings (`suppressHydrationWarning` on `<html>` and `<body>`)
- [x] 6.2 Fix Next.js 16 `usePathname()` blocking prerender error in `FarmerShell` and `TechnicianShell`
- [x] 6.3 Pass `tsc --noEmit` and `eslint` across `client/`

## 7. Follow-Up (Not Started Yet)

- [x] 7.1 Build Farmer Review screen (`/dashboard/farmer/review`)
- [ ] 7.2 Bootstrap `backend/src/index.ts`, Sequelize 6 models/migrations, and `seedAdmin.ts`
- [ ] 7.3 Replace `localStorage`/`sessionStorage` stubs with live `/api/v1/*` and Supabase Storage integrations
