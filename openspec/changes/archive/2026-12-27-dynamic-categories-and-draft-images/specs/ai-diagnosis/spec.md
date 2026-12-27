## ADDED Requirements

### Requirement: Public Crop and Animal Catalog Endpoint
The system SHALL expose `GET /api/v1/ai/crops` without authentication so both the public landing-page AI input and the authenticated farmer dashboard display the same active `crops` catalog rows (`id`, `code`, `name`, `subjectType` for `CROP` and `ANIMAL`).

#### Scenario: Landing page loads categories dynamically while logged out
- **WHEN** an unauthenticated visitor opens the landing page and `HeroAiInput` requests `GET /api/v1/ai/crops`
- **THEN** the server responds with `200 OK` and all active `crops` rows grouped into `Crops` and `Animals` options (including entries such as `Vegetables` when active in the database)

#### Scenario: Catalog fetch failure exposes retry
- **WHEN** `GET /api/v1/ai/crops` fails on the landing page
- **THEN** the category selector shows an error message with a `Retry` action and disables selection until categories load

### Requirement: Pending Diagnosis Draft Image Persistence Across Authentication
When a visitor submits the landing-page AI input with attached PNG/JPEG photos, the client SHALL persist both the draft metadata (`sessionStorage`) and the attached image binaries (`IndexedDB`) before redirecting to signup/login or the dashboard, restore those photos into the farmer dashboard's New Diagnosis form on mount, and clear both stores after successful diagnosis submission.

#### Scenario: Attached photos survive signup or sign-in redirect
- **WHEN** a visitor attaches 1–5 valid PNG/JPEG images on the landing page, selects a dynamic category, enters a description, and clicks `Get Answer`
- **THEN** the client writes metadata to `sessionStorage` and awaits saving the image blobs to IndexedDB before navigating, and the farmer dashboard restores the category, description, and attached photo previews automatically

#### Scenario: Restoring draft images does not overwrite manual uploads
- **WHEN** a farmer already added photos manually before IndexedDB restoration finishes
- **THEN** the dashboard keeps the manually uploaded photos intact

#### Scenario: Successful submission clears draft metadata and images
- **WHEN** the farmer submits the restored diagnosis request and the API succeeds
- **THEN** `clearPendingDiagnosis()` removes both the `sessionStorage` draft entry and the IndexedDB image record
