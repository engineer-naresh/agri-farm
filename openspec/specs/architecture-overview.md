# Agri-Farm (Agro Clinic) — Architecture & System Overview

**Version:** 1.0.0  
**Status:** Active V1 baseline (reconciled with live 18-table Supabase PostgreSQL schema)  
**Stack:** PostgreSQL + Sequelize 6 (`sequelize-cli`) + Express 5 (TypeScript, ESM) + Next.js 16.4.6 / React 19.3 / Tailwind CSS 4.3 + Supabase Storage

---

## 1. Product Intent & Problem Statement

Farmers facing crop diseases or livestock health issues often struggle with slow, fragmented, and undocumented access to reliable help. Technicians lack structured case details before consultations and a single record of conversations, outcomes, and payments.

Agri-Farm (Agro Clinic) provides one mobile-first web platform that combines:
1. **AI-assisted preliminary guidance:** A farmer submits a crop or animal problem with a description and 1–5 PNG/JPEG images. An external AI service returns structured guidance, severity, and a recommendation on whether to book a technician. Farmer-approved answers are cached for history and faster reuse.
2. **Human technician consultations:** Approved technicians (verified via private KYC documents) accept scheduled consultations, communicate via a booking-linked chat room (text and images), record outcomes, and receive structured payments (20% advance + 80% final).
3. **Platform administration:** Admins review KYC documents, approve/reject/suspend technicians, monitor bookings/payments/users, and view aggregate platform analytics.

AI output is **informational guidance, not a confirmed diagnosis**. The farmer remains in control of whether to follow AI guidance or book a technician.

---

## 2. Confirmed V1 Decisions

| Area | Locked Decision |
|---|---|
| ORM & DB | **PostgreSQL + Sequelize 6** with `sequelize-cli` migrations (replace `sequelize.sync({ alter: true })` for durable schema changes). |
| Frontend | **Next.js 16.4.6** (App Router, React 19.3, Tailwind CSS 4.3, `pnpm`). |
| Backend | **Express 5.3 + TypeScript 7** (`type: "module"`, `pnpm`). |
| Roles | Single `User` table with enum `FARMER`, `TECHNICIAN`, `ADMIN`. No client self-promotion to `ADMIN`. |
| Auth & Email | Email + password + JWT session cookie + Phone OTP (`phone_otps`). **`email` is required (non-null, unique lowercase) and restricted to `@gmail.com` only.** Plaintext OTPs are never stored (`code_hash` only). |
| Technician KYC | Technicians submit private **KYC documents** (`technician_documents`) before approval. No `bio` field on `technician_profiles`. |
| Problem Scope | **Crop and Animal** issues modeled through the `crops` catalog (`subject_type`: `CROP` / `ANIMAL`); PNG/JPEG only; max **5 images** per diagnosis (`ai_request_images`). |
| AI Caching | Farmer approval timestamp is stored on `ai_requests.farmer_approved_at`; AI output is stored 1:1 in `ai_responses`. |
| AI & Body Limit | Default Gemini model is **`gemini-3.5-flash-lite`** (overridable via `GEMINI_MODEL`), extracting non-thought text parts. Express JSON payload limit is `30mb` for base64 image and KYC uploads. |
| Storage | **Supabase Storage** (target). Private buckets (`storage_bucket` + `storage_key`) + short-lived signed URLs for diagnosis, chat, and KYC files (no static `url` column stored on `ai_request_images`). Until Supabase Storage credentials are configured, transitional private server-side `BYTEA` columns (`technician_documents.file_data`, `ai_request_images.file_data`, `messages.image_data`, payment/payout `*_file_data`, and QR `*_file_data`) serve authorized previews with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`. |
| Booking & Payments | **20% advance** requested **only after technician accepts**; **80% final** requested at/after completion. Monetary fields use `INT8` whole NPR. **Active change (`two-hop-payment-verification`)**: every V1 method (`ESEWA`, `KHALTI`, `QR`, `BANK_TRANSFER`) routes through a single admin receiving account (`platform_payment_settings`) with symmetric screenshot proof across Hop 1 (`payments`: Farmer -> Admin) and Hop 2 (`payment_payouts`: Admin -> Technician). Admin retains **20% of `FINAL`** (`0%` on `ADVANCE`). Chat unlocks only on `ADVANCE` payout `TECH_CONFIRMED` and remains open after `FINAL` payment `ADMIN_CONFIRMED`. |
| Consultation Chat | One `chat_rooms` record per booking; text and multi-image `messages` (up to 5 PNG/JPEG per turn, max 10 MB each, streamed privately with full-viewport portal lightbox and **Open in tab** / **Download** actions; no voice/video in V1). Tracks unread counts via existing `messages.read_at`. Rooms remain open after final payment with a `PAID` badge and a **Rebook Technician** button in the farmer header linking to `/dashboard/farmer/book-technician?technicianId=<id>`. |
| Reviews | One 1–5 star review per completed booking by the booking's farmer (`reviews`). |
| Notifications | In-app `notifications` records + email/SMS channel tracking. |
| Audit Logs | Single canonical `admin_action_logs` table (duplicate unused `admin_audit_logs` table removed). |

---

## 3. Current Codebase Baseline & Gaps

As of exploration, the repository is an early skeleton:
- `backend/src/config/connection.ts`: Initializes Sequelize against `DATABASE_URL` with SSL (`rejectUnauthorized: false`). Calls `dotenv.config()` redundantly before importing `env.ts`.
- `backend/src/config/index.ts`: Calls `sequelize.sync({ alter: true })` and swallows connection errors.
- `backend/src/shared/env.ts`: Validates `NODE_ENV`, `PORT`, `DATABASE_PASSWORD`, `DATABASE_URL`, `CLIENT_URL`, `GEMINI_API_KEY`, `SUPABASE_BUCKET_URL`. Missing Supabase key, Google OAuth, email/SMTP, OTP/SMS, and payment gateway variables.
- `backend/src/index`: Empty and missing `.ts` extension.
- `backend/src/feature/`: Empty stubs for `ai/`, `auth/` (empty dir), `roles/admin/KYC/`, and `roles/admin/profile/` (note singular/plural filename inconsistency between `KYC/` and `profile/`). No `farmer/` or `technician/` feature modules yet.
- `backend/package.json`: Only `db:check` and placeholder `test` script; no `dev`/`build`/`start` scripts.
- `backend/tsconfig.json`: `"types": []` with `rootDir`/`outDir` commented out.
- `client/`: Default Next.js 16 boilerplate (`layout.tsx`, `page.tsx`), empty `app/api/`, `cacheComponents` & `partialPrefetching` enabled in `next.config.ts`. Check `client/AGENTS.md` and `node_modules/next/dist/docs/` before editing client code.

---

## 4. Logical Architecture

```text
+--------------------+      HTTPS / REST (/api/v1)      +-------------------------+
|  Farmer / Tech /   | -------------------------------> |     Express 5 API       |
|  Admin Web Client  | <------------------------------- |  (Modular Monolith)     |
|  (Next.js 16 App)  |      WS / Realtime (Chat)        +-------------------------+
+--------------------+                                     |    |     |      |
                                                           v    |     |      v
                                                  +--------+    |     |  +--------+
                                                  |Postgres|    |     |  |Payments|
                                                  |Sequel. |    |     |  |eSewa/  |
                                                  +--------+    |     |  |Khalti/ |
                                                                v     |  |QR      |
                                                        +----------+  |  +--------+
                                                        | Supabase |  |
                                                        | Storage  |  v
                                                        +----------+ +------------+
                                                                     | AI Service |
                                                                     | Gemini /   |
                                                                     | OpenRouter/|
                                                                     | Groq +     |
                                                                     | Cache      |
                                                                     +------------+
```

### Suggested Backend Service Boundaries
- `AuthService` (Google OAuth, `@gmail.com` enforcement, OTP, RBAC)
- `ProfileService` (onboarding, farmer & technician profiles)
- `TechnicianVerificationService` (KYC upload/review, status history, audit log)
- `DiagnosisService` (crop/animal case intake, image validation)
- `AIAnalysisService` (provider adapter, structured output, approved-answer cache)
- `AvailabilityService` (weekly schedule, slot generation, conflict detection)
- `BookingService` (state machine, fee snapshot, transitions)
- `PaymentService` (installments, retries, idempotency, verification webhooks)
- `ChatService` (room lifecycle, participant auth, text/image messages)
- `ReviewService` (eligibility, single review per booking)
- `NotificationService` (in-app + email delivery records, optional SMS adapter)
- `AdminAnalyticsService` (server-side aggregates & paginated operational lists)

---

## 5. PostgreSQL Data Model (18 Canonical ERD Tables)

All 18 tables are managed via `sequelize-cli` migrations in `backend/src/migrations/`. The duplicate `admin_audit_logs` table, unused `users.google_id` column, redundant `ai_request_images.url` column, conflicting `users` CHECK constraints, and duplicate `users_role_is_active_idx` index were removed in `202612240002-reconcile-erd-schema.cjs`.

### Identity, Profiles & KYC
1. `users` — `id` (UUID PK), `role` (`user_role`), `name`, `email` (NOT NULL, unique lowercase, `@gmail.com` CHECK), `password_hash` (nullable), `phone` (nullable, unique where not null), `phone_verified_at` (nullable), `avatar_url` (nullable), `is_active` (bool), `created_at`, `updated_at`.
2. `phone_otps` — `id` (UUID PK), `user_id` (FK -> `users.id`), `phone`, `code_hash`, `purpose`, `expires_at`, `consumed_at` (nullable), `attempt_count` (`>= 0`), `created_at`.
3. `farmer_profiles` — `user_id` (PK/FK -> `users.id`), `province` (nullable), `district` (nullable), `farm_size` (nullable NUMERIC `>= 0`), `farm_size_unit` (nullable), `created_at`, `updated_at`.
4. `crops` — `id` (UUID PK), `code` (UNIQUE), `name`, `subject_type` (`subject_type`: `CROP`/`ANIMAL`), `is_active` (bool), `created_at`.
5. `farmer_crops` — `farmer_id` (FK -> `farmer_profiles.user_id`), `crop_id` (FK -> `crops.id`), `created_at`. Composite PK `(farmer_id, crop_id)`.
6. `technician_profiles` — `user_id` (PK/FK -> `users.id`), `specialization`, `experience_years` (INT4 `>= 0`), `consultation_fee` (INT8 `>= 0`, NPR), `province` (nullable), `district` (nullable), `verification_status` (`verification_status`), `availability_status` (`availability_status`), `reviewed_by` (nullable FK -> `users.id`), `reviewed_at` (nullable), `rejection_reason` (nullable), `created_at`, `updated_at`. **No `bio` field.**
7. `technician_documents` — `id` (UUID PK), `technician_id` (FK -> `technician_profiles.user_id`), `document_type`, `storage_bucket`, `storage_key`, `mime_type` (nullable), `size_bytes` (nullable INT8 `>= 0`), `file_data` (nullable BYTEA — transitional private store until Supabase Storage credentials are configured, added in `202612250001-add-file-data-to-technician-documents.cjs`), `created_at`. Served only through RBAC-protected endpoints (`ADMIN` or owning `TECHNICIAN`).
8. `technician_availability` — `id` (UUID PK), `technician_id` (FK -> `technician_profiles.user_id`), `day_of_week` (INT2 0–6), `start_time` (TIME), `end_time` (TIME, `> start_time`), `created_at`.

### AI Requests & Responses
9. `ai_requests` — `id` (UUID PK), `farmer_id` (FK -> `users.id`), `crop_id` (FK -> `crops.id`), `description`, `status` (`request_status`), `farmer_approved_at` (nullable), `created_at`, `updated_at`.
10. `ai_request_images` — `id` (UUID PK), `ai_request_id` (FK -> `ai_requests.id`), `storage_bucket`, `storage_key`, `mime_type` (`image/jpeg` or `image/png`), `size_bytes` (INT8 `> 0`), `created_at`. (Static `url` removed; use signed URLs.)
11. `ai_responses` — `id` (UUID PK), `ai_request_id` (UNIQUE FK -> `ai_requests.id`), `provider`, `model` (nullable), `prompt_version` (nullable), `answer_text` (nullable), `severity` (`severity_level`), `recommend_technician` (bool), `confidence` (nullable NUMERIC 0–1), `status` (`ai_status`), `raw_response` (nullable JSONB), `created_at`.

### Booking, Payments, Chat & Reviews
12. `bookings` — `id` (UUID PK), `ai_request_id` (nullable FK -> `ai_requests.id` ON DELETE SET NULL), `farmer_id` (FK -> `users.id`), `technician_id` (FK -> `users.id`), `scheduled_start_at`, `scheduled_end_at` (`> scheduled_start_at`), `consultation_fee_snapshot` (INT8 `>= 0`), `advance_amount` (INT8 `>= 0`), `final_amount` (INT8 `>= 0`), `status` (`booking_status`), `farmer_note` (nullable), `accepted_at`, `rejected_at`, `completed_at`, `cancelled_at`, `advance_due_at`, `created_at`, `updated_at`. Checks: `advance_amount + final_amount = consultation_fee_snapshot`, `farmer_id <> technician_id`.
13. `payments` — `id` (UUID PK), `booking_id` (FK -> `bookings.id`), `payment_type` (`payment_type`: `ADVANCE`/`FINAL`), `provider` (`payment_provider`: `ESEWA`/`KHALTI`/`QR`), `amount` (INT8 `>= 0`), `currency` (CHAR(3), default `'NPR'`), `transaction_id` (nullable), `idempotency_key` (UNIQUE), `status` (`payment_status`), `verified_at` (nullable), `failure_reason` (nullable), `created_at`, `updated_at`.
14. `chat_rooms` — `id` (UUID PK), `booking_id` (UNIQUE FK -> `bookings.id`), `created_at`.
15. `messages` — `id` (UUID PK), `chat_room_id` (FK -> `chat_rooms.id`), `sender_id` (FK -> `users.id`), `message_type` (`message_type`: `TEXT`/`IMAGE`), `content` (nullable), `image_bucket` (nullable), `image_storage_key` (nullable), `image_mime_type` (nullable), `read_at` (nullable), `created_at`.
16. `reviews` — `id` (UUID PK), `booking_id` (UNIQUE FK -> `bookings.id`), `farmer_id` (FK -> `users.id`), `technician_id` (FK -> `users.id`), `rating` (INT2 1–5), `comment` (nullable), `created_at`.

### Platform Operations
17. `notifications` — `id` (UUID PK), `user_id` (FK -> `users.id`), `type`, `title`, `body` (nullable), `channel` (`notification_channel`: `IN_APP`/`EMAIL`/`SMS`), `status` (`notification_status`: `PENDING`/`SENT`/`FAILED`/`READ`), `related_entity_type` (nullable), `related_entity_id` (nullable UUID), `sent_at` (nullable), `read_at` (nullable), `created_at`.
18. `admin_action_logs` — `id` (UUID PK), `admin_id` (FK -> `users.id`), `action`, `entity_type`, `entity_id` (nullable UUID), `reason` (nullable), `metadata` (nullable JSONB), `created_at`.

### ERD Relationships Summary
- **1:1 (5):** `users` <-> `farmer_profiles`, `users` <-> `technician_profiles`, `ai_requests` <-> `ai_responses`, `bookings` <-> `chat_rooms`, `bookings` <-> `reviews`.
- **1:N (19):** `users` -> `phone_otps`, `users` -> `technician_profiles` (`reviewed_by`), `farmer_profiles` -> `farmer_crops`, `crops` -> `farmer_crops`, `technician_profiles` -> `technician_documents`, `technician_profiles` -> `technician_availability`, `users` -> `ai_requests`, `crops` -> `ai_requests`, `ai_requests` -> `ai_request_images`, `users` -> `bookings` (`farmer_id`), `users` -> `bookings` (`technician_id`), `ai_requests` -> `bookings` (optional `ai_request_id`), `bookings` -> `payments`, `chat_rooms` -> `messages`, `users` -> `messages`, `users` -> `reviews` (`farmer_id`), `users` -> `reviews` (`technician_id`), `users` -> `notifications`, `users` -> `admin_action_logs`.
- **M:N (1):** `farmer_profiles` <-> `crops` via `farmer_crops`.

---

## 6. Booking & Payment State Machine

> Updated for the active OpenSpec change `two-hop-payment-verification` (see [../changes/two-hop-payment-verification/design.md](../changes/two-hop-payment-verification/design.md)).

```text
  PENDING_TECHNICIAN
     |         |
  (reject)  (accept -- requires technician payout details; no payment row yet)
     v         v
  REJECTED  ACCEPTED_AWAITING_ADVANCE
               |              |
          (deadline)    (Farmer pays single admin account + screenshot)
               v              v
            EXPIRED    payments: AWAITING_ADMIN_REVIEW
                         |-- (admin reject + reason) --> ADMIN_REJECTED (retry)
                         +-- (admin verify & confirm) -> ADMIN_CONFIRMED
                                                           |
                                            (admin transfers + payout screenshot)
                                                           v
                                            payment_payouts: SENT_AWAITING_TECH_CONFIRM
                                              |-- (tech dispute + reason) --> TECH_DISPUTED (re-transfer)
                                              +-- (tech verify receipt) ----> TECH_CONFIRMED
                                                                                |
                                                                                v
                                                                            CONFIRMED (create/unlock ChatRoom)
                                                                                |
                                                                           (first message)
                                                                                v
                                                                           IN_PROGRESS
                                                                                |
                                                                           (complete)
                                                                                v
                                                                            COMPLETED
                                                                                |
                                                         (FINAL 80% same Hop 1 -> Hop 2 flow:
                                                          - Chat remains open after FINAL ADMIN_CONFIRMED (PAID badge)
                                                          - Admin keeps 20% of FINAL, sends 80% to tech)

  Additional terminal states: CANCELLED, DISPUTED
```

---

## 7. Key Indexes & Constraints

- `users`: `users_role_active_idx` on `(role, is_active)`; unique `users_email_uq` on `LOWER(email)` (NOT NULL, `users_gmail_only_chk` regex check); partial unique `users_phone_uq` on `phone WHERE phone IS NOT NULL`.
- `phone_otps`: `(user_id, created_at DESC)`, `(phone, expires_at)`.
- `farmer_crops`: composite PK `(farmer_id, crop_id)`, index on `crop_id`.
- `technician_profiles`: `technician_search_idx` on `(verification_status, availability_status, district)`, `technician_reviewer_idx` on `reviewed_by`.
- `technician_documents`: `(technician_id)`.
- `technician_availability`: `(technician_id, day_of_week)`, CHECK `end_time > start_time`, `day_of_week BETWEEN 0 AND 6`.
- `ai_requests`: `(farmer_id, created_at DESC)`, `(crop_id)`.
- `ai_request_images`: `(ai_request_id)`, MIME check (`image/jpeg`, `image/png`), `size_bytes > 0`.
- `ai_responses`: UNIQUE `(ai_request_id)`, `confidence` between 0 and 1.
- `bookings`: `(technician_id, scheduled_start_at, status)`, `(farmer_id, created_at DESC)`, `(ai_request_id)`, GiST exclusion constraint `bookings_no_overlap` preventing overlapping active bookings (`ACCEPTED_AWAITING_ADVANCE`, `CONFIRMED`, `IN_PROGRESS`), CHECKs for money sum, distinct parties, and valid time range.
- `payments`: `(booking_id, payment_type, status)`, UNIQUE `(idempotency_key)`, partial unique `payments_one_success_uq` on `(booking_id, payment_type) WHERE status = 'SUCCESS'`, partial unique `payments_txn_uq` on `(provider, transaction_id) WHERE transaction_id IS NOT NULL`.
- `chat_rooms`: UNIQUE `(booking_id)`.
- `messages`: `(chat_room_id, created_at)`, CHECK ensuring `TEXT` has non-empty `content` and no image key, and `IMAGE` has `image_storage_key`.
- `reviews`: UNIQUE `(booking_id)`, `(technician_id, created_at DESC)`, CHECK `rating BETWEEN 1 AND 5`.
- `notifications`: `(user_id, status, created_at DESC)`.
- `admin_action_logs`: `(admin_id, created_at DESC)`, `(entity_type, entity_id)`.

---

## 8. Suggested API Surface (`/api/v1`)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/google` | Verify Google sign-in (`@gmail.com` required) |
| POST | `/auth/otp/request` | Send phone OTP |
| POST | `/auth/otp/verify` | Verify phone OTP |
| PATCH | `/auth/password` | Change password for authenticated `FARMER` / `TECHNICIAN` |
| POST | `/profiles/onboarding` | Select `FARMER` or `TECHNICIAN` and create profile |
| GET/PATCH | `/farmer/profile` | Maintain farmer profile & crops |
| GET/PATCH | `/technician/profile` | Maintain technician profile & availability |
| POST/GET | `/technician/kyc-documents` | Upload/list private KYC documents |
| GET | `/technician/documents/:docId` | Stream owning technician's private KYC document inline |
| GET | `/admin/technicians?status=PENDING` | List technician applications |
| GET | `/admin/technicians/:id/documents/:docId` | Stream technician KYC document inline for admin review |
| PATCH | `/admin/technicians/:id/status` | Approve / reject / suspend technician |
| POST | `/diagnoses` | Create crop/animal diagnosis |
| POST | `/diagnoses/:id/images` | Attach up to 5 PNG/JPEG images |
| GET | `/ai/requests/:id/images/:imageId` | Stream private diagnosis/booking image inline (farmer/assigned tech/admin) |
| POST | `/diagnoses/:id/analyze` | Run AI analysis (checking approved cache first) |
| POST | `/analyses/:id/approve` | Farmer approves AI answer (persists to cache) |
| GET | `/technicians` | Search approved technicians |
| GET | `/technicians/:id/slots` | List available consultation slots |
| POST | `/bookings` | Request scheduled booking |
| PATCH | `/bookings/:id/accept` | Technician accepts (creates 20% advance request) |
| PATCH | `/bookings/:id/reject` | Technician rejects |
| POST | `/bookings/:id/payments` | Submit Hop 1 payment screenshot (`AWAITING_ADMIN_REVIEW`) |
| GET | `/payment-settings` | View single admin receiving account & commission % |
| PUT | `/admin/payment-settings` | Update single admin receiving account / QR / commission % |
| PATCH | `/admin/payments/:id/confirm` | Admin confirms Hop 1 receipt (locks chat on `FINAL`) |
| PATCH | `/admin/payments/:id/reject` | Admin rejects Hop 1 proof with required reason |
| POST | `/admin/payments/:id/payout` | Admin records Hop 2 payout transfer + screenshot |
| GET | `/technician/payouts` | List technician's incoming & confirmed net payouts |
| PATCH | `/technician/payouts/:id/confirm` | Technician confirms receipt (unlocks chat on `ADVANCE`) |
| PATCH | `/technician/payouts/:id/dispute` | Technician disputes Hop 2 payout with required reason |
| GET | `/payments/:id/screenshot` | Stream private Hop 1 payment screenshot |
| GET | `/payouts/:id/screenshot` | Stream private Hop 2 payout screenshot |
| GET | `/bookings/:id/chat` | Retrieve chat room & history |
| POST | `/chat-rooms/:id/messages` | Send text or image message |
| GET | `/chat-rooms/:bookingId/messages/:messageId/image` | Stream private chat image inline (participants only) |
| PATCH | `/bookings/:id/complete` | Complete consultation & record outcome |
| POST | `/bookings/:id/review` | Submit single 1–5 star review |
| GET | `/notifications` | List user notifications |
| PATCH | `/notifications/:id/read` | Mark notification read |
| GET | `/admin/analytics` | Server-side aggregate dashboard metrics |

---

## 9. Functional & Non-Functional Requirements Traceability

- **FR-01 to FR-04** → [identity-and-profiles/spec.md](./identity-and-profiles/spec.md)
- **FR-05 to FR-07** → [technician-discovery-and-availability/spec.md](./technician-discovery-and-availability/spec.md)
- **FR-08 to FR-10** → [ai-diagnosis/spec.md](./ai-diagnosis/spec.md)
- **FR-11 to FR-12** → [scheduled-booking/spec.md](./scheduled-booking/spec.md)
- **FR-13 to FR-15, FR-17 (payment)** → [payments/spec.md](./payments/spec.md)
- **FR-16 to FR-18** → [consultation-chat-and-reviews/spec.md](./consultation-chat-and-reviews/spec.md)
- **FR-19 to FR-20** → [notifications-and-admin-analytics/spec.md](./notifications-and-admin-analytics/spec.md)
- **NFR-01..NFR-11 (MVP enforced):** Server-side RBAC, hashed OTPs with short expiry, server-verified OAuth tokens, MIME/signature/size/count upload validation, PII & private-media protection, DB transactions for booking/payment state changes, payment idempotency keys, indexed filter columns, AI provider adapter, external media storage, Sequelize migrations + enums + foreign keys.
- **NFR-12..NFR-16 (Pre-production):** Observability logging, bounded retries with backoff, `DECIMAL`/paisa money representation, audit logging, mobile-first low-bandwidth UX.

---

## 10. Recommended Implementation Order

1. Clean up backend bootstrap (`src/index.ts`, `tsconfig.json`, scripts, remove duplicate `dotenv.config()`), configure `sequelize-cli` migrations, seed initial `ADMIN` user.
2. `identity-and-profiles` (Google OAuth + `@gmail.com`, OTP, onboarding, profiles, KYC documents, admin approval).
3. `technician-discovery-and-availability`.
4. `scheduled-booking` + `consultation-chat-and-reviews` (core non-AI farmer → technician loop first).
5. `payments` (20% advance, 80% final, retries, verification).
6. `ai-diagnosis` (image upload, provider adapter, critical recommendation, approved-answer cache).
7. `notifications-and-admin-analytics` (in-app + email, optional SMS, dashboard aggregates, audit logs, security review).

---

## 11. Deferred Decisions (Phase 2 / Pre-Launch)

Per product direction, these remain intentionally open until Phase 1 is complete:
- Final launch countries, regions, languages, measurement units, and tax rules.
- Exact advance payment expiry window (suggested starting point: 30 minutes, configurable).
- Review eligibility timing (immediately after completion vs after final 80% payment).
- Exact SMS/email/AI vendor SLAs, pricing/commission fees, refund/dispute policies, and data-retention periods.
- Full initial animal catalog beyond starter types (`COW`, `BUFFALO`, `GOAT`, `POULTRY`).
