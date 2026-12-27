# Tasks

## 1. Public Dynamic Crop Catalog

- [x] 1.1 Remove `requireAuth` from `GET /api/v1/ai/crops` in `backend/src/feature/ai/ai.routes.ts` and change `listCrops` in `backend/src/feature/ai/ai.controllers.ts` to accept Express `Request`; verify with `pnpm --dir backend run build`.
- [x] 1.2 Replace hardcoded `CATEGORY_GROUPS` in `client/components/HeroAiInput.tsx` with `fetchCropCatalog()`, grouped under `Crops` and `Animals`, with loading/empty/retry states and preserved `crop:<CODE>` / `animal:<CODE>` draft format; verify with `pnpm --dir client exec tsc --noEmit` and `eslint components/HeroAiInput.tsx`.

## 2. Pending Diagnosis Image Persistence

- [x] 2.1 Add IndexedDB helpers (`savePendingDiagnosisImages`, `readPendingDiagnosisImages`, `clearPendingDiagnosisImages`) in `client/lib/auth.ts` and invoke `clearPendingDiagnosisImages()` inside `clearPendingDiagnosis()`; verify with `pnpm --dir client exec tsc --noEmit` and `eslint lib/auth.ts`.
- [x] 2.2 Await `savePendingDiagnosisImages(...)` in `client/components/HeroAiInput.tsx` before redirecting to `/signup?from=diagnosis` or the dashboard; verify with `pnpm --dir client exec eslint components/HeroAiInput.tsx`.
- [x] 2.3 Restore saved IndexedDB images as base64 data URLs on mount in `client/components/FarmerDashboard.tsx` without overwriting manual uploads, show restoring status with `suppressHydrationWarning`, and verify with `pnpm --dir client exec tsc --noEmit` and `eslint components/FarmerDashboard.tsx`.
