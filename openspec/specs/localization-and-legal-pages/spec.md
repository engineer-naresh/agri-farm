# localization-and-legal-pages Specification

## Purpose
Provides cookie-persisted Nepali-default (`ne`) and English (`en`) internationalization across the AgriFarm client UI, Devanagari typography, language switching controls, reusable localized footer navigation, and standalone Privacy Policy and Terms & Conditions pages.

## Requirements

### Requirement: Cookie-Persisted Nepali-Default and English Localization
The client application SHALL use `next-intl` with supported locales `ne` (default) and `en`, persisting user selection in the `NEXT_LOCALE` cookie (`path = "/"`, `sameSite = "lax"`, 1-year `maxAge`) via the `setLocale` Server Action without altering application route paths. Message catalogs (`client/messages/ne.json` and `client/messages/en.json`) MUST maintain complete key parity across all UI namespaces, `RootLayout` MUST load `Noto_Sans_Devanagari` into `--font-sans`, and `document.documentElement.lang` MUST stay synchronized with the active locale.

#### Scenario: First-time visitor sees Nepali by default
- **WHEN** a visitor opens the app without a `NEXT_LOCALE` cookie
- **THEN** the server resolves locale `ne`, loads `client/messages/ne.json`, sets `<html lang="ne">`, and renders the UI in Nepali using `Noto_Sans_Devanagari`

#### Scenario: User switches language between Nepali and English
- **WHEN** a user clicks `EN` or `नेपाली` in `LanguageSwitcher`
- **THEN** `setLocale` updates the `NEXT_LOCALE` cookie, updates `document.documentElement.lang`, and calls `router.refresh()` so server and client components immediately render in the selected language

### Requirement: Language Switcher Availability Across Pages and Portals
The `LanguageSwitcher` component SHALL be accessible on the public `Navbar`, authentication and onboarding pages (`/login`, `/signup`, `/verify-otp`, `/onboarding`), and inside `FarmerShell`, `TechnicianShell`, and `AdminShell` (supporting compact mobile and full desktop layouts).

#### Scenario: Switch language from any portal or auth screen
- **WHEN** a user opens `/login`, `/signup`, `/verify-otp`, `/onboarding`, or any farmer, technician, or admin dashboard route
- **THEN** a `LanguageSwitcher` control is visible and functional on both mobile and desktop viewports

### Requirement: Reusable Localized Footer and Legal Pages
The application SHALL provide a reusable localized `Footer` component (`about`, `contact`, `privacy`, `terms`, and social links) and standalone localized routes at `/privacy` and `/terms` rendered with the shared `Navbar` and `Footer`.

#### Scenario: Navigate to Privacy Policy or Terms & Conditions
- **WHEN** a user clicks the Privacy Policy or Terms link in the footer
- **THEN** the app navigates to `/privacy` or `/terms` and displays the six-section policy document in the active locale with a back-to-home link
