# Proposal: Dynamic Landing Page Categories and Pending Diagnosis Image Persistence

## Why

Two issues affected the landing-page AI diagnosis intake flow:
1. **Stale hardcoded categories:** `HeroAiInput` used a hardcoded `CATEGORY_GROUPS` list that had drifted out of sync with the `crops` table (omitting `Vegetables` and `Buffalo`), while `GET /api/v1/ai/crops` required authentication so logged-out visitors could not load the catalog.
2. **Dropped photos after sign-in/sign-up:** Submitting the landing-page form saved only `imageNames` and `imageCount` to `sessionStorage`, so after signing in or completing signup/OTP, the farmer dashboard's New Diagnosis form restored category and description without the attached photos.

## What Changes

- **Public crop/animal catalog endpoint (`ai-diagnosis`):**
  - Remove `requireAuth` from `GET /api/v1/ai/crops` so both logged-out landing page visitors and authenticated farmers read the exact same active `crops` catalog (`CROP` and `ANIMAL`).
  - Update `listCrops` controller signature to use Express `Request`.
- **Dynamic landing-page category selector (`ai-diagnosis`):**
  - Replace hardcoded `CATEGORY_GROUPS` in `HeroAiInput` with live data from `fetchCropCatalog()`, grouped under `Crops` and `Animals`.
  - Preserve the `crop:<CODE>` / `animal:<CODE>` pending draft format so dashboard pre-selection remains compatible.
  - Add loading, empty, and error/retry states to the landing-page category selector.
- **Pending diagnosis image persistence across auth (`ai-diagnosis`):**
  - Persist attached PNG/JPEG `File`/`Blob` objects in browser IndexedDB (`agrifarm_pending_diagnosis_db`) via `savePendingDiagnosisImages`, `readPendingDiagnosisImages`, and `clearPendingDiagnosisImages` in `client/lib/auth.ts` (avoiding `sessionStorage`'s ~5 MB quota).
  - Await image persistence in `HeroAiInput` before redirecting to `/signup?from=diagnosis` or the dashboard.
  - Restore saved draft images into `FarmerDashboard` on mount (without overwriting manually selected photos), show restoring status text, and clear IndexedDB images alongside `sessionStorage` metadata when `clearPendingDiagnosis()` runs after submission.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `ai-diagnosis`: Expose `GET /api/v1/ai/crops` as a public catalog endpoint for landing-page intake and persist/restore pending diagnosis draft images in IndexedDB across authentication redirects.

## Impact

- **Backend:** `backend/src/feature/ai/ai.routes.ts`, `backend/src/feature/ai/ai.controllers.ts`.
- **Client:** `client/lib/auth.ts`, `client/components/HeroAiInput.tsx`, `client/components/FarmerDashboard.tsx`.
- **Database:** No schema or migration changes (reads existing `crops` table).
