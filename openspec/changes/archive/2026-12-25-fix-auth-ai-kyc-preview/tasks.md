# Tasks

## 1. Auth Button State & Logout Reset
- [x] 1.1 Reset `isSubmitting` / `isVerifying` / `isContinuing` / `isRedirecting` before navigation and on `useEffect` cleanup in `LoginForm.tsx`, `SignupForm.tsx`, `OtpVerifyForm.tsx`, `OnboardingRoleSelector.tsx`, and `HeroAiInput.tsx`.
- [x] 1.2 Update logout handlers in `FarmerShell.tsx`, `TechnicianShell.tsx`, `AdminShell.tsx`, and `RoleDashboardView.tsx` to redirect via `window.location.assign("/login")`.

## 2. AI Diagnosis Provider & Payload Limit
- [x] 2.1 Update `backend/src/feature/ai/ai.controllers.ts` to default to `gemini-3.5-flash-lite` (with optional `GEMINI_MODEL` override) and select the non-thought text part safely.
- [x] 2.2 Increase Express JSON body limit from `2mb` to `30mb` in `backend/src/index.ts`.

## 3. Technician KYC Document Storage & Admin Preview
- [x] 3.1 Add and run migration `backend/src/migrations/202612250001-add-file-data-to-technician-documents.cjs` adding nullable `file_data BYTEA` to `technician_documents`.
- [x] 3.2 Update `technician.controller.ts` and `technician.routes.ts` to persist uploaded PNG/JPEG/PDF bytes (up to 10 MB), preserve existing stored docs on resubmission, expose `hasFile`, and add `GET /api/v1/technician/documents/:docId`.
- [x] 3.3 Update `admin.controller.ts` and `admin.routes.ts` to expose `mimeType`/`hasFile` in `listAdminTechnicians` and add `GET /api/v1/admin/technicians/:id/documents/:docId` with `ADMIN`-only access and security headers.
- [x] 3.4 Update `client/lib/technician.ts`, `client/lib/api.ts`, `TechnicianVerificationView.tsx`, and `AdminVerificationView.tsx` to upload file data URLs, render authenticated modal previews (images and PDFs), and show fallback notices for legacy rows lacking file bytes.

## 4. Verification & Documentation
- [x] 4.1 Verify migration applied cleanly against Supabase Postgres (`pnpm db:migrate`).
- [x] 4.2 Verify `gemini-3.5-flash-lite` multimodal JSON diagnosis call returns HTTP `200` with valid schema fields.
- [x] 4.3 Verify backend `pnpm build` and client `npx tsc --noEmit` succeed cleanly.
- [x] 4.4 Sync deltas to `openspec/specs/` and update `architecture-overview.md` and `erd-relationships.md`.
