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

### Requirement: Localized Crop and Animal Catalog Labels Across Portals
The client application SHALL maintain a `crops` message namespace keyed by canonical `crops.code` values (`DHAN`, `GEHU`, `MAKAI`, `VEGETABLES`, `OTHER_CROP`, `COW`, `GOAT`, `POULTRY`, `OTHER_ANIMAL`) in both `client/messages/ne.json` and `client/messages/en.json`, falling back gracefully to the database `crop.name` when a new code is not yet translated. Booking APIs for farmer/technician (`consultation.controller.ts`) and admin (`admin.controller.ts`) SHALL include `cropCode` so `HeroAiInput`, `FarmerDashboard`, `FarmerAiResponseView`, `FarmerHistoryView`, `FarmerProfileForm`, `BookTechnicianView`, `TechnicianRequestDetailView`, and `AdminRecordsView` all render localized category names.

#### Scenario: Dynamic categories render in Nepali when locale is ne
- **WHEN** a user views category dropdowns, history rows, profile crop chips, linked diagnoses, or technician/admin booking records with locale `ne`
- **THEN** mapped catalog codes render in Nepali Devanagari (e.g., `धान`, `गहुँ`, `मकै`, `तरकारी`, `गाई`, `बाख्रा`, `कुखुरा / पन्छी`, `अन्य`)

#### Scenario: Unmapped catalog code falls back cleanly
- **WHEN** a new active row exists in `crops` without a key in the `crops` message namespace
- **THEN** the UI renders the database `crop.name` string without error

### Requirement: Localized Book Technician, Chat, Profile, and Password Flows
The application SHALL provide complete `ne` and `en` message namespaces for `bookTechnician`, `farmerChats`, `chatComposer`, `chatImageBubble`, `farmerProfile` (including localized land size unit labels while preserving canonical DB unit values), and `changePassword`, maintaining full key parity between `client/messages/ne.json` and `client/messages/en.json`.

#### Scenario: Farmer switches language across booking, chat, and profile pages
- **WHEN** a farmer selects Nepali (`ne`) or English (`en`) while using Book Technician, Chats (including shared photo composer and image viewer), or Profile/Change Password
- **THEN** all labels, hints, badges, validation errors, buttons, and land unit labels render in the active locale
