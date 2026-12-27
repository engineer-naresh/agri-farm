# Tasks

## 1. Client Internationalization (`next-intl`)

- [x] 1.1 Install `next-intl` in `client/package.json` (`client/pnpm-lock.yaml`) and wrap `client/next.config.ts` with `createNextIntlPlugin("./i18n/request.ts")`.
- [x] 1.2 Create `client/i18n/config.ts`, `client/i18n/request.ts`, and `client/i18n/actions.ts` for cookie-persisted (`NEXT_LOCALE`) Nepali-default (`ne`) and English (`en`) locales.
- [x] 1.3 Add `Noto_Sans_Devanagari` in `client/app/layout.tsx`, append `--font-noto-devanagari` in `client/app/globals.css`, and create `I18nProvider.tsx`, `LocaleSync.tsx`, and `LanguageSwitcher.tsx`.
- [x] 1.4 Author matching 815-key message catalogs in `client/messages/ne.json` and `client/messages/en.json` across 30 namespaces.
- [x] 1.5 Localize landing, auth, onboarding, farmer, technician, and admin pages/components and expose `LanguageSwitcher` in `Navbar`, auth/onboarding pages, and all three portal shells.

## 2. Reusable Footer and Legal Pages

- [x] 2.1 Extract localized `client/components/Footer.tsx` from `client/app/page.tsx` with About, Contact, Privacy, Terms, and Social sections.
- [x] 2.2 Create localized `/privacy` (`client/app/privacy/page.tsx`) and `/terms` (`client/app/terms/page.tsx`) routes using `Navbar` and `Footer`.

## 3. Language-Aware AI Diagnosis

- [x] 3.1 Accept optional `language` (`"ne" | "en"`, defaulting to `"ne"`) in `backend/src/feature/ai/ai.controllers.ts`, add language-specific Gemini instructions and fallback messages, and record `prompt_version` as `v2-ne` or `v2-en`.
- [x] 3.2 Add optional `language?: "ne" | "en"` to `createAiRequestApi()` in `client/lib/api.ts` and pass the active `useLocale()` value from `client/components/FarmerDashboard.tsx`.
