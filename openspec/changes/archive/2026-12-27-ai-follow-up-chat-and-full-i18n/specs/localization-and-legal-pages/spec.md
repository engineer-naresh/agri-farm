## ADDED Requirements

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
