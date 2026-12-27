# Design: Nepali/English i18n, Language-Aware AI Diagnosis, and Legal Pages

## Cookie-Based `next-intl` Architecture (No URL Prefix Churn)
- Uses `next-intl` without locale path prefixes so existing routes (`/`, `/login`, `/signup`, `/dashboard/...`, `/privacy`, `/terms`) and OAuth/internal links remain unchanged.
- `NEXT_LOCALE` cookie stores `"ne"` or `"en"` (`defaultLocale = "ne"`, `maxAge = 1 year`, `sameSite = "lax"`, `path = "/"`).
- `client/i18n/request.ts` reads the cookie on every server request and dynamically imports `client/messages/{locale}.json`.
- `I18nProvider` wraps the app in `RootLayout` inside `<Suspense>` and passes server-resolved `locale` and `messages` to `NextIntlClientProvider`, while `LocaleSync` keeps `document.documentElement.lang` aligned on the client.
- `LanguageSwitcher` invokes the `setLocale` Server Action inside `useTransition`, updates `document.documentElement.lang`, and calls `router.refresh()` to re-render server and client trees immediately.
- `Noto_Sans_Devanagari` (weights `400`–`800`) is loaded via `next/font/google` alongside `Geist` and appended to `--font-sans` in `globals.css` so Devanagari text renders cleanly across platforms.

## Message Catalog Organization
- Both `client/messages/ne.json` and `client/messages/en.json` mirror 30 feature-scoped namespaces with 815 leaf keys and zero missing keys in either direction (`common`, `nav`, `footer`, `home`, `heroAi`, `privacy`, `terms`, auth/onboarding, and farmer/technician/admin portal namespaces).

## Language-Aware Gemini Prompting
- `normalizeLanguage(body?.language)` returns `"en"` only when explicitly requested and defaults to `"ne"`.
- For `"ne"`, the prompt instructs Gemini to write farmer-facing JSON fields (`possibleProblem`, `observations`, `safeNextSteps`, `missingInformation`) in simple, everyday Nepali (Devanagari script) while keeping JSON keys and `severity` enum values strictly in English so backend parsing and severity badge logic stay language-independent.
- Fallback strings used when Gemini omits or blanks fields match the requested language, and `ai_responses.prompt_version` records `v2-ne` or `v2-en` for observability.

## Reusable Footer & Legal Pages
- `Footer.tsx` is a Server Component consuming the `footer` namespace and renders About, Contact, Privacy Policy, Terms, and Social links.
- `/privacy` and `/terms` are Server Component routes consuming `privacy`, `terms`, and `common` namespaces with shared `Navbar` and `Footer`.
