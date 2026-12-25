# Design: Auth State Reset, Gemini 3.5 Flash-Lite, and KYC Document Preview

## Auth Button Reset & Clean Logout

Next.js 16 with `cacheComponents: true` can retain recently visited client routes via React `<Activity>` state preservation. When `LoginForm` or sibling auth forms set their submit flag to `true` and called `router.push(...)` without resetting the flag, navigating back after logout restored the button in its disabled `"Signing in..."` state.

We address this in two layers:
1. Every auth/onboarding form resets its pending flag immediately after navigation completes and in a `useEffect` cleanup (which React 19 runs when hiding an `<Activity>` boundary or unmounting).
2. Shell logout handlers (`FarmerShell`, `TechnicianShell`, `AdminShell`, `RoleDashboardView`) navigate to `/login` using `window.location.assign("/login")` so cached client state, unread badge listeners, and role-specific data are fully discarded on logout.

## Gemini 3.5 Flash-Lite & Larger JSON Limit

- Google returned HTTP `404 NOT_FOUND` for `models/gemini-2.5-flash` with instructions to migrate to `models/gemini-3.5-flash-lite`.
- `backend/src/feature/ai/ai.controllers.ts` defaults to `gemini-3.5-flash-lite` while allowing override via optional `process.env.GEMINI_MODEL`.
- Gemini 3.5 responses can include `thoughtSignature` metadata or thought parts, so text extraction selects the first part where `!p.thought && typeof p.text === "string"`.
- `express.json({ limit: "30mb" })` prevents HTTP `413` rejections on multi-photo AI requests and KYC document uploads encoded as base64 data URLs.

## Transitional Private KYC Document Storage & Preview

### Spec-vs-Environment Tradeoff
The target architecture calls for Supabase Storage private buckets with short-lived signed URLs (`storage_bucket` + `storage_key`). In the current environment, `SUPABASE_BUCKET_URL` is a placeholder (`"your-supabase-bucket-url"`) and no `SUPABASE_SERVICE_ROLE_KEY` is configured. To unblock admin KYC verification immediately without exposing files publicly or losing files across container restarts:
- Add nullable `file_data BYTEA` to `technician_documents` via migration `202612250001-add-file-data-to-technician-documents.cjs`.
- Keep `storage_bucket` and `storage_key` populated so a future move to Supabase Storage only swaps the storage backend behind the same streaming endpoints.
- Never select `file_data` in list endpoints (`listAdminTechnicians`, `getTechnicianProfile`); return only `(file_data IS NOT NULL) AS has_file`.

### Security Controls
- `GET /api/v1/admin/technicians/:id/documents/:docId` sits behind `requireAuth` + `requireRole("ADMIN")`.
- `GET /api/v1/technician/documents/:docId` verifies `technician_id = req.auth.sub`.
- Both validate UUID parameters, restrict MIME types to `image/png`, `image/jpeg`, `application/pdf`, sanitize filenames, and return `Content-Disposition: inline`, `Cache-Control: private, no-store`, and `X-Content-Type-Options: nosniff`.
- Client modals fetch documents with `credentials: "include"`, convert to temporary `URL.createObjectURL` blobs, revoke URLs on close, and render images via `<img>` and PDFs via `<iframe>`.

### Legacy Rows & Resubmissions
- Resubmissions send `{ id }` for previously stored documents to preserve their `file_data` instead of blindly deleting all rows.
- Documents created before `202612250001` have `file_data = NULL` (`hasFile: false`). The Admin UI displays `"Preview unavailable — ask technician to re-upload"` instead of a broken preview, and the technician UI blocks resubmitting a missing-file row until it is replaced.
