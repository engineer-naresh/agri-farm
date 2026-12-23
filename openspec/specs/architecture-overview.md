# Agri-Farm (Agro Clinic) — Architecture & System Overview

**Version:** 1.0.0  
**Status:** Target V1 baseline (repo currently at initial skeleton)  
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
| Auth & Email | Google OAuth + Phone OTP. **`email` is required (non-null, unique) and restricted to `@gmail.com` only.** Store OAuth links in `AuthAccount`; never store plaintext OTPs or unnecessary Google access tokens. |
| Technician KYC | Technicians submit private **KYC documents** (`TechnicianDocument`) before approval. No `bio` field on `TechnicianProfile`. |
| Problem Scope | **Crop and Animal** issues; PNG/JPEG only; max **5 images** per diagnosis. |
| AI Caching | When a farmer approves an AI response, save/cache the prompt and approved answer for history and faster subsequent lookups. |
| Storage | **Supabase Storage**. Private buckets + short-lived signed URLs for diagnosis, chat, and KYC files; public bucket only for landing-page showcase assets. |
| Booking & Payments | **20% advance** requested **only after technician accepts**; **80% final** requested at/after completion. Separate `Payment` rows for installments and retry attempts. Providers: `ESEWA`, `KHALTI`, `QR` (manual admin verification for QR; server-side verification for eSewa/Khalti). |
| Consultation Chat | One `ChatRoom` per booking; text and image messages only (no voice/video in V1). |
| Reviews | One 1–5 star review per completed booking by the booking's farmer. |
| Notifications | In-app `Notification` records + email (Gmail) delivery tracking. SMS delivery can be plugged in behind the notification service interface. |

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

## 5. Sequelize Data Model (22 Entities)

### Identity, Profiles & KYC
1. `User` — `id` (UUID PK), `role` (`FARMER`/`TECHNICIAN`/`ADMIN`), `name`, `email` (NOT NULL, UNIQUE, must match `@gmail.com`), `phone` (nullable, UNIQUE, E.164), `phoneVerifiedAt`, `avatarUrl`, `isActive`, timestamps.
2. `AuthAccount` — `id`, `userId` (FK), `provider` (`GOOGLE`), `providerAccountId` (Google `sub`), `createdAt`. Unique `(provider, providerAccountId)`.
3. `OtpChallenge` — `id`, `userId` (nullable FK), `phone`, `codeHash`, `purpose`, `expiresAt`, `consumedAt`, `attemptCount`, `createdAt`.
4. `FarmerProfile` — `userId` (PK/FK), `province`, `district`, `farmSize` (nullable DECIMAL), `farmSizeUnit` (nullable).
5. `FarmerCrop` — `id`, `farmerId` (FK), `crop` (extensible; initial: `DHAN`, `MAKAI`, `GEHU`), `createdAt`.
6. `TechnicianProfile` — `userId` (PK/FK), `experienceYears`, `consultationFee` (DECIMAL, NPR), `province`, `district`, `serviceArea` (nullable), `verificationStatus` (`PENDING`/`APPROVED`/`REJECTED`/`SUSPENDED`), `availabilityStatus` (`AVAILABLE`/`UNAVAILABLE`), `approvedAt`, `approvedBy`, timestamps. **No `bio` field.**
7. `TechnicianSpecialization` — `id`, `technicianId` (FK), `specialization`.
8. `TechnicianAvailability` — `id`, `technicianId` (FK), `dayOfWeek`, `startTime`, `endTime`.
9. `TechnicianDocument` — `id`, `technicianId` (FK), `documentType`, `storageProvider` (`SUPABASE`), `storageKey`, `mimeType`, `sizeBytes`, `verificationStatus` (`PENDING`/`APPROVED`/`REJECTED`), `reviewedBy` (nullable FK), `reviewNote` (nullable), `createdAt`, `updatedAt`. Stored in **private** bucket only.
10. `TechnicianStatusHistory` — `id`, `technicianId` (FK), `actorId` (FK), `oldStatus`, `newStatus`, `reason`, `createdAt`.

### Diagnosis & AI
11. `Diagnosis` — `id`, `farmerId` (FK), `subjectType` (`CROP`/`ANIMAL`), `cropType` (nullable), `animalType` (nullable), `description`, `status` (`SUBMITTED`/`AI_PROCESSING`/`AI_COMPLETED`/`TECHNICIAN_RECOMMENDED`/`BOOKED`/`RESOLVED`/`CLOSED`/`FAILED`), `createdAt`, `updatedAt`.
12. `DiagnosisImage` — `id`, `diagnosisId` (FK), `storageProvider`, `storageKey`, `url` (or signed-URL reference), `mimeType`, `sizeBytes`, `createdAt`. Max 5 per diagnosis.
13. `AIAnalysis` — `id`, `diagnosisId` (FK), `provider` (`GEMINI`/`OPENROUTER`/`GROQ`/`OTHER`), `model`, `promptVersion`, `answerText`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`/`UNKNOWN`), `recommendTechnician`, `confidence` (nullable), `status` (`PENDING`/`SUCCESS`/`FAILED`), `cacheHit` (boolean), `cachedEntryId` (nullable FK), `farmerApprovedAt` (nullable), `rawResponse` (JSONB nullable, no PII), `createdAt`. Append-only.
14. `AIApprovedCache` — `id`, `subjectType` (`CROP`/`ANIMAL`), `categoryType` (crop or animal type), `normalizedPrompt`, `promptHash` (indexed), `sourceAnalysisId` (FK), `approvedAnswerText`, `severity`, `recommendTechnician`, `hitCount`, `isActive`, `createdAt`, `updatedAt`.

### Booking, Chat & Consultation
15. `Booking` — `id`, `diagnosisId` (FK), `farmerId` (FK), `technicianId` (FK), `scheduledStartAt`, `scheduledEndAt`, `consultationFeeSnapshot` (DECIMAL), `advanceAmount` (DECIMAL, 20%), `finalAmount` (DECIMAL, 80%), `status`, `farmerNote` (nullable), `resolutionOutcome` (nullable), `acceptedAt`, `rejectedAt`, `completedAt`, `cancelledAt`, timestamps.
16. `ChatRoom` — `id`, `bookingId` (UNIQUE FK), `isActive` (boolean), `createdAt`.
17. `ChatMessage` — `id`, `chatRoomId` (FK), `senderId` (FK), `messageType` (`TEXT`/`IMAGE`), `content` (nullable), `readAt` (nullable), `createdAt`.
18. `ChatMessageImage` — `id`, `messageId` (FK), `storageProvider`, `storageKey`, `url`, `mimeType`, `sizeBytes`.

### Money & Feedback
19. `Payment` — `id`, `bookingId` (FK), `paymentType` (`ADVANCE`/`FINAL`), `provider` (`ESEWA`/`KHALTI`/`QR`), `amount` (DECIMAL), `currency` (default `NPR`), `transactionId` (nullable), `idempotencyKey` (UNIQUE), `status` (`PENDING`/`SUCCESS`/`FAILED`), `verifiedAt`, `failureReason`, timestamps. Partial unique index in SQL migration: at most one `SUCCESS` row per `(bookingId, paymentType)`.
20. `Review` — `id`, `bookingId` (UNIQUE FK), `farmerId` (FK), `technicianId` (FK), `rating` (1–5), `comment` (nullable), `createdAt`.

### Platform Operations
21. `Notification` — `id`, `userId` (FK), `type`, `title`, `body`, `channel` (`IN_APP`/`EMAIL`/`SMS`), `status` (`PENDING`/`SENT`/`FAILED`/`READ`), `relatedEntityType`, `relatedEntityId`, `sentAt`, `readAt`, `createdAt`.
22. `AdminAuditLog` — `id`, `adminId` (FK), `action`, `entityType`, `entityId`, `reason`, `metadata` (JSONB), `createdAt`.

---

## 6. Booking & Payment State Machine

```text
  PENDING_TECHNICIAN
     |         |
  (reject)  (accept)
     v         v
  REJECTED  ACCEPTED_AWAITING_ADVANCE  <--- (advance FAILED: keep row, allow retry)
               |              |
          (deadline)    (advance SUCCESS)
               v              v
            EXPIRED       CONFIRMED  (create/enable ChatRoom)
                              |
                         (start time)
                              v
                         IN_PROGRESS
                              |
                         (complete)
                              v
                          COMPLETED  (request 80% final payment; allow review per policy)

  Additional terminal states: CANCELLED, DISPUTED
```

---

## 7. Key Indexes & Constraints

- `User(role, isActive)`; unique `User(email)` (NOT NULL, `@gmail.com` check); unique `User(phone)` where not null.
- Unique `AuthAccount(provider, providerAccountId)`.
- `TechnicianProfile(verificationStatus, availabilityStatus, district)`.
- `TechnicianDocument(technicianId, verificationStatus)`.
- `Diagnosis(farmerId, createdAt)`.
- `AIAnalysis(diagnosisId, createdAt)`; `AIApprovedCache(subjectType, categoryType, promptHash)`.
- `Booking(technicianId, scheduledStartAt, status)` and `Booking(farmerId, createdAt)`.
- `Payment(bookingId, paymentType, status)`; unique `Payment(idempotencyKey)`; partial unique SQL index on `(bookingId, paymentType) WHERE status = 'SUCCESS'`.
- Unique `ChatRoom(bookingId)`; `ChatMessage(chatRoomId, createdAt)`.
- Unique `Review(bookingId)`.
- `Notification(userId, status, createdAt)`.
- CHECK constraints: rating 1–5; experienceYears >= 0; money fields >= 0; crop/animal consistency on `Diagnosis`.

---

## 8. Suggested API Surface (`/api/v1`)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/google` | Verify Google sign-in (`@gmail.com` required) |
| POST | `/auth/otp/request` | Send phone OTP |
| POST | `/auth/otp/verify` | Verify phone OTP |
| POST | `/profiles/onboarding` | Select `FARMER` or `TECHNICIAN` and create profile |
| GET/PATCH | `/farmer/profile` | Maintain farmer profile & crops |
| GET/PATCH | `/technician/profile` | Maintain technician profile & availability |
| POST/GET | `/technician/kyc-documents` | Upload/list private KYC documents |
| GET | `/admin/technicians?status=PENDING` | List technician applications |
| GET | `/admin/technicians/:id/kyc-documents` | View signed URLs for KYC review |
| PATCH | `/admin/technicians/:id/status` | Approve / reject / suspend technician |
| POST | `/diagnoses` | Create crop/animal diagnosis |
| POST | `/diagnoses/:id/images` | Attach up to 5 PNG/JPEG images |
| POST | `/diagnoses/:id/analyze` | Run AI analysis (checking approved cache first) |
| POST | `/analyses/:id/approve` | Farmer approves AI answer (persists to cache) |
| GET | `/technicians` | Search approved technicians |
| GET | `/technicians/:id/slots` | List available consultation slots |
| POST | `/bookings` | Request scheduled booking |
| PATCH | `/bookings/:id/accept` | Technician accepts (creates 20% advance request) |
| PATCH | `/bookings/:id/reject` | Technician rejects |
| POST | `/bookings/:id/payments` | Initiate advance or final payment attempt |
| POST | `/payments/:id/callback` | Verified payment provider webhook/callback |
| GET | `/bookings/:id/chat` | Retrieve chat room & history |
| POST | `/chat-rooms/:id/messages` | Send text or image message |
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
