# Proposal: Nepali/English Internationalization, Language-Aware AI Diagnosis, and Legal/Footer Pages

## Why

Three sets of user-facing improvements were completed in the working tree:
1. **Bilingual Nepali/English UI (`next-intl`):** Previously the entire client UI was hardcoded in English even though AgriFarm serves Nepali farmers. Adding cookie-persisted Nepali-default (`ne`) and English (`en`) localization makes the landing page, auth/onboarding flows, and farmer/technician/admin dashboards accessible in both languages.
2. **Language-aware AI diagnosis responses:** `POST /api/v1/ai/requests` previously always prompted Gemini in English with English fallback messages. Passing the active UI locale lets Gemini return plain, farmer-friendly Nepali (Devanagari) or English guidance while keeping structured JSON keys and `severity` enums canonical.
3. **Reusable footer and standalone legal pages:** The landing-page footer was previously inline in `client/app/page.tsx` without dedicated policy pages. Extracting a localized `Footer` component and adding `/privacy` and `/terms` routes gives users clear, bilingual contact, privacy, and terms documentation.

## What Changes

- **Client internationalization (`localization-and-legal-pages`):**
  - Add `next-intl` (`^4.17.5`) wired through `createNextIntlPlugin("./i18n/request.ts")` in `client/next.config.ts`.
  - Add `client/i18n/config.ts` (`locales = ["ne", "en"]`, `defaultLocale = "ne"`, `LOCALE_COOKIE = "NEXT_LOCALE"`), `client/i18n/request.ts` (server request config reading `NEXT_LOCALE`), and `client/i18n/actions.ts` (`setLocale` Server Action persisting the cookie for 1 year with `sameSite: "lax"`).
  - Add `client/components/I18nProvider.tsx`, `client/components/LocaleSync.tsx`, and `client/components/LanguageSwitcher.tsx` (compact and full variants), keeping `<html lang>` synchronized on server render, hydration, and switches.
  - Add `Noto_Sans_Devanagari` in `client/app/layout.tsx` and wire `--font-noto-devanagari` into `--font-sans` in `client/app/globals.css`, wrapped in `<Suspense>` + `<I18nProvider>`.
  - Add complete bilingual message catalogs in `client/messages/ne.json` and `client/messages/en.json` (815 keys each, full key parity across 30 namespaces).
  - Translate landing, auth, onboarding, farmer, technician, and admin pages/components and place `LanguageSwitcher` in `Navbar`, auth/onboarding headers, and all three portal shells (`FarmerShell`, `TechnicianShell`, `AdminShell`).
- **Reusable footer & legal pages (`localization-and-legal-pages`):**
  - Extract localized `client/components/Footer.tsx` with About, Contact, Privacy Policy, Terms, and Social links.
  - Add localized `/privacy` (`client/app/privacy/page.tsx`) and `/terms` (`client/app/terms/page.tsx`) pages sharing `Navbar` and `Footer`.
- **Language-aware AI diagnosis (`ai-diagnosis`):**
  - Accept optional `language?: "ne" | "en"` in `createAiRequest` (`backend/src/feature/ai/ai.controllers.ts`) and `createAiRequestApi()` (`client/lib/api.ts`), normalizing to `"ne"` by default.
  - Pass language-specific prompt instructions to Gemini (everyday Devanagari Nepali terms while keeping JSON keys and `severity` enum in English), use localized fallback strings for missing fields, and store `prompt_version` as `v2-ne` or `v2-en`.
  - Send the active `useLocale()` value from `client/components/FarmerDashboard.tsx` when submitting diagnosis requests.

## Capabilities

### New Capabilities
- `localization-and-legal-pages`: Cookie-persisted Nepali-default (`ne`) and English (`en`) internationalization via `next-intl`, Devanagari typography, language switcher across all shells/pages, reusable localized footer, and `/privacy` and `/terms` routes.

### Modified Capabilities
- `ai-diagnosis`: Accept optional `language` (`"ne" | "en"`, defaulting to `"ne"`) on diagnosis creation, instruct Gemini in the target language with localized fallbacks, and record `v2-ne` / `v2-en` in `ai_responses.prompt_version`.

## Impact

- **Backend:** `backend/src/feature/ai/ai.controllers.ts`.
- **Client:** `client/package.json`, `client/pnpm-lock.yaml`, `client/next.config.ts`, `client/i18n/{config,request,actions}.ts`, `client/messages/{ne,en}.json`, `client/app/{globals.css,layout.tsx,page.tsx,login/page.tsx,signup/page.tsx,verify-otp/page.tsx,onboarding/page.tsx,privacy/page.tsx,terms/page.tsx}`, `client/lib/api.ts`, and `client/components/{I18nProvider,LocaleSync,LanguageSwitcher,Footer,Navbar,HeroAiInput,LoginForm,SignupForm,OtpVerifyForm,OnboardingRoleSelector,PayoutAccountFields,FarmerShell,FarmerDashboard,FarmerAiResponseView,FarmerBookingsView,FarmerHistoryView,FarmerNotificationsView,TechnicianShell,TechnicianDashboardView,TechnicianRequestDetailView,TechnicianChatView,TechnicianNotificationsView,TechnicianProfileAvailabilityView,TechnicianVerificationView,AdminShell,AdminDashboardView,AdminPaymentSettingsView,AdminRecordsView,AdminVerificationView}.tsx`.
- **Database:** No schema or migration changes (uses existing `ai_responses.prompt_version`).
