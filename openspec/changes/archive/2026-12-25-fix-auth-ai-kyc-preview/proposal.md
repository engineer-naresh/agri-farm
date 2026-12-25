# Proposal: Fix Auth Button State, AI Diagnosis Model, and Admin KYC Document Preview

## Why

Three production-blocking issues affected users after the initial Supabase + Sequelize integration:
1. **Auth buttons stuck after logout:** Under Next.js 16 `cacheComponents: true`, navigating away from `/login` (or other auth forms) while `isSubmitting` is `true` preserved the disabled state across route transitions, forcing users to hard-refresh after logging out to sign in again.
2. **AI diagnosis failing (`ai failed`):** The backend called `models/gemini-2.5-flash`, which now returns `404 NOT_FOUND` for new API users (`Please update your code to use models/gemini-3.5-flash-lite`). In addition, Express's `2mb` JSON payload limit rejected multi-photo base64 uploads.
3. **Admin could not view submitted technician KYC documents:** `SUPABASE_BUCKET_URL` is still a placeholder in `.env` and the verification flow only persisted document metadata (`storage_key`, `mime_type`, `size_bytes`), leaving admins unable to inspect uploaded IDs/certificates before approving technicians.

## What Changes

- **Client auth form state & logout lifecycle (`identity-and-profiles`):**
  - Reset submitting/verifying/continuing/redirecting flags before navigation and in `useEffect` cleanup across `LoginForm`, `SignupForm`, `OtpVerifyForm`, `OnboardingRoleSelector`, and `HeroAiInput`.
  - Perform a full reload to `/login` (`window.location.assign("/login")`) on logout in `FarmerShell`, `TechnicianShell`, `AdminShell`, and `RoleDashboardView` so cached client state is cleared across roles.
- **AI diagnosis provider update (`ai-diagnosis`):**
  - Switch the default Gemini model from `gemini-2.5-flash` to `gemini-3.5-flash-lite` (overridable via `GEMINI_MODEL`).
  - Extract the non-thought text part safely from Gemini responses containing `thoughtSignature` / `thought` metadata.
  - Increase Express JSON body limit from `2mb` to `30mb` to accommodate base64 photo and KYC uploads.
- **Technician KYC file storage & authenticated preview (`identity-and-profiles`):**
  - Add migration `202612250001-add-file-data-to-technician-documents.cjs` adding nullable `file_data BYTEA` to `technician_documents` as a transitional private store until Supabase Storage credentials are configured (preserving `storage_bucket` and `storage_key` columns for seamless future migration).
  - Accept PNG/JPEG/PDF data URLs (up to 10 MB) on `POST /api/v1/technician/verification`, preserve already-stored documents when updating profile details, and expose `hasFile` metadata without sending raw bytes in list queries.
  - Serve private inline document previews via `GET /api/v1/admin/technicians/:id/documents/:docId` (`ADMIN` only) and `GET /api/v1/technician/documents/:docId` (owning `TECHNICIAN` only) with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
  - Add in-page modal preview (images and PDFs, Download, Open in New Tab) in `AdminVerificationView` and `TechnicianVerificationView`, with an explicit fallback message for legacy rows lacking `file_data`.

## Capabilities

### Modified Capabilities
- `identity-and-profiles`: Reset auth form submitting states / clean logout reload, and support private server-side KYC document byte storage and authenticated inline preview for admins and owning technicians.
- `ai-diagnosis`: Use `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`), extract non-thought text parts, and support base64 image payloads up to 30 MB.

## Impact

- **Database:** `backend/src/migrations/202612250001-add-file-data-to-technician-documents.cjs` adds nullable `file_data BYTEA` to `technician_documents`.
- **Backend:** `backend/src/index.ts`, `backend/src/feature/ai/ai.controllers.ts`, `backend/src/feature/roles/admin/admin.controller.ts`, `backend/src/feature/roles/admin/admin.routes.ts`, `backend/src/feature/roles/technician/technician.controller.ts`, `backend/src/feature/roles/technician/technician.routes.ts`.
- **Client:** `client/lib/api.ts`, `client/lib/technician.ts`, `client/components/LoginForm.tsx`, `client/components/SignupForm.tsx`, `client/components/OtpVerifyForm.tsx`, `client/components/OnboardingRoleSelector.tsx`, `client/components/HeroAiInput.tsx`, `client/components/FarmerShell.tsx`, `client/components/TechnicianShell.tsx`, `client/components/AdminShell.tsx`, `client/components/RoleDashboardView.tsx`, `client/components/TechnicianVerificationView.tsx`, `client/components/AdminVerificationView.tsx`.
- **Docs:** `openspec/specs/architecture-overview.md`, `openspec/specs/erd-relationships.md`.
