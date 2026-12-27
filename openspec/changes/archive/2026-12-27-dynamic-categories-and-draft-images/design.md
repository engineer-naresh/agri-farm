# Design: Dynamic Landing Page Categories and Pending Diagnosis Image Persistence

## Context

`GET /api/v1/ai/crops` returns only non-sensitive catalog fields (`id`, `code`, `name`, `subjectType`) from active `crops` rows. Removing `requireAuth` from that single route lets the landing page share one source of truth with `FarmerDashboard`.

For draft photos, `sessionStorage` holds ~5 MB per origin, whereas a diagnosis allows up to 5 × 10 MB images. Storing only metadata in `sessionStorage` (preserving compatibility with `SignupForm` and `RoleDashboardView`) and storing raw `Blob`/`File` objects in IndexedDB prevents quota failures and survives navigation, reloads, and auth redirects.

## Decisions

1. **Public catalog route (`backend/src/feature/ai/ai.routes.ts`, `ai.controllers.ts`):**
   - Drop `requireAuth` on `GET /api/v1/ai/crops` and type `listCrops` with Express `Request`.
   - Keep `POST /api/v1/ai/requests` and all other AI routes protected by `requireAuth` and `requireRole`.
2. **Dynamic `HeroAiInput` selector (`client/components/HeroAiInput.tsx`):**
   - Fetch via existing `fetchCropCatalog()` inside `useEffect` with an unmount cancellation guard and `categoryReloadKey` for retry.
   - Map option values as `${subjectType === "ANIMAL" ? "animal" : "crop"}:${code}` and label as `${groupLabel} — ${name}` so `FarmerDashboard` pre-selection (`initialDraft?.category?.split(":")[1]`) works unchanged.
3. **IndexedDB draft image store (`client/lib/auth.ts`, `HeroAiInput.tsx`, `FarmerDashboard.tsx`):**
   - Database: `agrifarm_pending_diagnosis_db` (v1), object store: `images`, keyPath: `key`, single record key: `"latest"`.
   - All IndexedDB helpers swallow errors gracefully so private browsing or restricted environments never block navigation.
   - `HeroAiInput.handleSubmit` awaits `savePendingDiagnosisImages(...)` before calling `router.push(...)` so even already-authenticated redirects find the committed images on arrival.
   - `FarmerDashboard` reads IndexedDB on mount when `initialDraft.imageCount > 0`, converts each `Blob` to a `dataUrl` via `FileReader`, applies `prev.length > 0 ? prev : validPhotos`, and marks the status hint with `suppressHydrationWarning`.
   - `clearPendingDiagnosis()` removes the `sessionStorage` key and triggers `clearPendingDiagnosisImages()`.
