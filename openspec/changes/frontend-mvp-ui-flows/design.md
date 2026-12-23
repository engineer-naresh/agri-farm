## Context

The repository started as a backend Express 5 + Sequelize 6 skeleton and a default Next.js 16.4.6 (`client/`) app. Before building live backend APIs and migrations, this change captures the full OpenSpec baseline and the complete interactive frontend UI across all V1 roles using client-side storage stubs.

## Architecture & Visual Design

- **Theme (`client/app/globals.css`)**: Layered meadow/harvest gradient background, subtle terrace contour SVG pattern (`.agri-contour-bg`), frosted glass cards (`.agri-card`), forest-green CTA banner (`.agri-banner-bg`), and soil-forest footer.
- **Interaction**: Full pill buttons (`rounded-full`) with `.btn-agri` hover lift, press squish (`scale(0.94)`), and radial click ripple animation, respecting `prefers-reduced-motion`.
- **Generated Asset**: `client/public/images/hero-farm.jpg` (editorial Nepali terraced rice field photo). Testimonial portraits currently use monogram circle fallbacks (image generator returned temporary HTTP 503 capacity errors).
- **Client-side Preview Stores** (to be replaced with `/api/v1/*` calls in upcoming backend changes):
  - `client/lib/auth.ts`: `agrifarm_auth_user`, `agrifarm_pending_diagnosis`, `agrifarm_pending_signup`
  - `client/lib/farmer.ts`: `agrifarm_farmer_profile`, `agrifarm_farmer_diagnoses`, `agrifarm_farmer_bookings`, `agrifarm_farmer_chat_messages`
  - `client/lib/technician.ts`: `agrifarm_technician_profile`, `agrifarm_technician_requests`, `agrifarm_technician_availability`
  - `client/lib/notifications.ts`: `agrifarm_farmer_read_notifications`, `agrifarm_technician_read_notifications`, `agrifarm:notifications-updated` event
  - `client/lib/admin.ts`: `agrifarm_admin_store`, `agrifarm:admin-updated` event

## Route Map

- Public & Auth: `/`, `/signup`, `/verify-otp`, `/onboarding`, `/login`, `/dashboard`
- Farmer: `/dashboard/farmer`, `/profile`, `/ai-response`, `/history`, `/book-technician`, `/bookings`, `/payment`, `/chats`, `/notifications`
- Technician: `/dashboard/technician`, `/verification`, `/requests`, `/requests/[id]`, `/chat`, `/profile`, `/notifications`
- Admin: `/dashboard/admin`, `/verification`, `/records` (`?tab=users|bookings|payments`)

## Technical Decisions

- Use `useSyncExternalStore` + custom same-tab `Event` dispatch for all `localStorage`/`sessionStorage` reads to satisfy React 19 `react-hooks/set-state-in-effect` and avoid hydration mismatches.
- Keep `FarmerShell` and `TechnicianShell` free of `usePathname()` (rely on explicit `activeKey` props) for clean Next.js 16 `cacheComponents` compatibility.
- Strictly enforce V1 domain constraints in UI copy/validation: required `@gmail.com`-only email, no `ADMIN` self-signup, no technician `bio` field, separate `TEXT` vs `IMAGE` chat messages, and manual admin verification for QR payments.
- Leave open policy decisions un-hardcoded (dispute outcomes, QR verification evidence checklist, seed vs invite admin creation).
