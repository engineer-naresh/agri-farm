# frontend-mvp-ui Delta Specification

## ADDED Requirements

### Requirement: Complete V1 Role-Based UI Navigation Flow
The Next.js 16 client application SHALL provide cohesive, mobile-first agricultural-themed screens connecting landing, authentication, onboarding, and role-specific dashboards (`FARMER`, `TECHNICIAN`, `ADMIN`) using curved `rounded-full` buttons and tactile click/ripple animations.

#### Scenario: Logged-out farmer submits diagnosis prompt on landing page
- **WHEN** a logged-out user attaches 1–5 PNG/JPEG photos, selects a crop or animal category, enters a description, and clicks `Get Answer`
- **THEN** the prompt metadata is saved in `sessionStorage` and the user is redirected to `/signup?from=diagnosis`, then `/verify-otp`, then `/onboarding`

#### Scenario: Login redirects by role
- **WHEN** a user logs in with a `@gmail.com` email address
- **THEN** they are routed to `/dashboard/farmer`, `/dashboard/technician`, or `/dashboard/admin` according to their resolved role

### Requirement: Live Sidebar Notification & Pending-Action Indicators
Role shells SHALL show live unread/pending count indicators that update immediately within the same browser tab when items are read or processed.

#### Scenario: Farmer or technician marks notifications read
- **WHEN** a user clicks `Mark read` or `Mark all read`
- **THEN** the sidebar unread bell dot and numeric count pill update immediately via the `agrifarm:notifications-updated` event

#### Scenario: Admin approves KYC or verifies QR payment
- **WHEN** an admin approves/rejects/suspends a technician or verifies a pending QR payment
- **THEN** the action is appended to the audit log and both the A1 dashboard action cards and Admin sidebar badges update immediately via `agrifarm:admin-updated`

### Requirement: Next.js 16 Prerender & Hydration Compatibility
Shared dashboard shells MUST NOT call `usePathname()` outside `<Suspense>` when `cacheComponents: true` is enabled, and `RootLayout` MUST suppress benign extension-injected attribute warnings on `<html>` and `<body>`.

#### Scenario: Visit dynamic technician request route
- **WHEN** a user opens `/dashboard/technician/requests/[id]`
- **THEN** the page renders without blocking prerender errors from `TechnicianShell`
