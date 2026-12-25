# ERD Relationships

Synced with the live Supabase PostgreSQL database after migration `202612240002-reconcile-erd-schema.cjs`. See [architecture-overview.md](./architecture-overview.md) for full column definitions and API architecture.

## ER Diagram

```mermaid
erDiagram
  users ||--o| farmer_profiles : "has"
  users ||--o| technician_profiles : "has"
  users ||--o{ phone_otps : "verifies"
  users ||--o{ technician_profiles : "reviews (reviewed_by)"
  farmer_profiles ||--o{ farmer_crops : "grows"
  crops ||--o{ farmer_crops : "selected_in"
  technician_profiles ||--o{ technician_documents : "submits"
  technician_profiles ||--o{ technician_availability : "schedules"
  users ||--o{ ai_requests : "creates (farmer_id)"
  crops ||--o{ ai_requests : "subject_of"
  ai_requests ||--o{ ai_request_images : "attaches"
  ai_requests ||--o| ai_responses : "receives"
  users ||--o{ bookings : "books (farmer_id)"
  users ||--o{ bookings : "assigned (technician_id)"
  ai_requests ||--o{ bookings : "optional (ai_request_id)"
  bookings ||--o{ payments : "paid_by"
  bookings ||--o| chat_rooms : "opens"
  chat_rooms ||--o{ messages : "contains"
  users ||--o{ messages : "sends (sender_id)"
  bookings ||--o| reviews : "reviewed_by"
  users ||--o{ reviews : "writes (farmer_id)"
  users ||--o{ reviews : "receives (technician_id)"
  users ||--o{ notifications : "notified"
  users ||--o{ admin_action_logs : "logs (admin_id)"
```

## 1:1 Relationships

| Tables | Join / Enforcement | Relationship summary |
|---|---|---|
| `users` <-> `farmer_profiles` | PK/FK `farmer_profiles.user_id -> users.id` (`ON DELETE CASCADE`) | A user can have at most one farmer profile; each farmer profile belongs to one user. |
| `users` <-> `technician_profiles` | PK/FK `technician_profiles.user_id -> users.id` (`ON DELETE CASCADE`) | A user can have at most one technician profile; each technician profile belongs to one user. |
| `ai_requests` <-> `ai_responses` | UNIQUE FK `ai_responses.ai_request_id -> ai_requests.id` (`ON DELETE CASCADE`) | An AI request has at most one response; each response belongs to one request. |
| `bookings` <-> `chat_rooms` | UNIQUE FK `chat_rooms.booking_id -> bookings.id` (`ON DELETE CASCADE`) | A booking has at most one chat room; each chat room belongs to one booking. |
| `bookings` <-> `reviews` | UNIQUE FK `reviews.booking_id -> bookings.id` (`ON DELETE CASCADE`) | A booking has at most one review; each review belongs to one booking. |

## 1:N Relationships

| Parent (1) | Child (N) | FK Column | Relationship summary |
|---|---|---|---|
| `users` | `phone_otps` | `user_id` (`ON DELETE CASCADE`) | A user can have many phone OTP records; each OTP belongs to one user. |
| `users` | `technician_profiles` | `reviewed_by` (`ON DELETE SET NULL`, nullable) | A user referenced by `reviewed_by` can review many technician profiles; each such profile references one reviewer. |
| `farmer_profiles` | `farmer_crops` | `farmer_id` (`ON DELETE CASCADE`) | A farmer profile can have many farmer-crop rows; each row references one farmer profile. |
| `crops` | `farmer_crops` | `crop_id` (`ON DELETE RESTRICT`) | A crop can appear in many farmer-crop rows; each row references one crop. |
| `technician_profiles` | `technician_documents` | `technician_id` (`ON DELETE CASCADE`) | A technician profile can have many documents; each document references one technician profile. |
| `technician_profiles` | `technician_availability` | `technician_id` (`ON DELETE CASCADE`) | A technician profile can have many availability rows; each row references one technician profile. |
| `users` | `ai_requests` | `farmer_id` (`ON DELETE CASCADE`) | A user can create many AI requests; each request references one farmer user. |
| `crops` | `ai_requests` | `crop_id` (`ON DELETE RESTRICT`) | A crop can be referenced by many AI requests; each request references one crop. |
| `ai_requests` | `ai_request_images` | `ai_request_id` (`ON DELETE CASCADE`) | An AI request can have many images; each image belongs to one request. |
| `users` | `bookings` | `farmer_id` (`ON DELETE RESTRICT`) | A user can be referenced by many bookings as the farmer (`farmer_id`); each booking references one farmer user. |
| `users` | `bookings` | `technician_id` (`ON DELETE RESTRICT`) | A user can be referenced by many bookings as the technician (`technician_id`); each booking references one technician user. |
| `ai_requests` | `bookings` | `ai_request_id` (`ON DELETE SET NULL`, nullable) | An AI request can be referenced by many bookings; each booking may reference one request through the optional `ai_request_id`. |
| `bookings` | `payments` | `booking_id` (`ON DELETE RESTRICT`) | A booking can have many payment records, including retry records; each payment belongs to one booking. |
| `chat_rooms` | `messages` | `chat_room_id` (`ON DELETE CASCADE`) | A chat room can have many messages; each message belongs to one room. |
| `users` | `messages` | `sender_id` (`ON DELETE RESTRICT`) | A user can send many messages; each message references one sender. |
| `users` | `reviews` | `farmer_id` (`ON DELETE RESTRICT`) | A user can be referenced by many reviews as the farmer (`farmer_id`); each review references one farmer user. |
| `users` | `reviews` | `technician_id` (`ON DELETE RESTRICT`) | A user can be referenced by many reviews as the technician (`technician_id`); each review references one technician user. |
| `users` | `notifications` | `user_id` (`ON DELETE CASCADE`) | A user can have many notifications; each notification belongs to one user. |
| `users` | `admin_action_logs` | `admin_id` (`ON DELETE RESTRICT`) | A user can be referenced by many admin action logs; each log references one admin user. |

## M:N Relationship

| Tables | Join table | Enforcement | Relationship summary |
|---|---|---|---|
| `farmer_profiles` <-> `crops` | `farmer_crops` | Composite PK `(farmer_id, crop_id)` | A farmer profile can be associated with many crops, and a crop can be associated with many farmer profiles, through `farmer_crops`. |

## Table Coverage (18 Tables)

All 18 canonical tables are live in Supabase PostgreSQL and tracked by `sequelize-cli` migrations:

1. `users`
2. `phone_otps`
3. `farmer_profiles`
4. `crops`
5. `farmer_crops`
6. `technician_profiles`
7. `technician_documents`
8. `technician_availability`
9. `ai_requests`
10. `ai_request_images`
11. `ai_responses`
12. `bookings`
13. `payments`
14. `chat_rooms`
15. `messages`
16. `reviews`
17. `notifications`
18. `admin_action_logs`

## Cleanup Changes Applied in Migration `202612240002-reconcile-erd-schema.cjs`

| Action | Target | Reason |
|---|---|---|
| Dropped table | `admin_audit_logs` | Duplicate unused audit table (0 rows); `admin_action_logs` is canonical and actively used. |
| Altered column | `users.email` -> `NOT NULL` | Enforced required Gmail identity across DB and model. |
| Cleaned CHECKs | `users` | Replaced `users_email_gmail_only_chk` + `users_login_identity_chk` with single strict `users_gmail_only_chk` regex check. |
| Cleaned indexes | `users` | Dropped duplicate `users_role_is_active_idx` (kept `users_role_active_idx`); recreated `users_email_uq` without nullable `WHERE` clause. |
| Dropped column | `users.google_id` (+ `users_google_id_uq`) | Unused in current models, controllers, and env config. |
| Dropped column | `ai_request_images.url` | Redundant static URL column; private Supabase buckets serve signed URLs from `storage_bucket` + `storage_key`. |
| Preserved | `bookings_no_overlap` | Confirmed as active `EXCLUDE USING gist` constraint blocking overlapping active bookings. |
| Preserved | `payments.currency`, `int8` NPR money columns | Actively used by runtime controllers and seed scripts. |

## Follow-Up Migration `202612250001-add-file-data-to-technician-documents.cjs`

| Action | Target | Reason |
|---|---|---|
| Added column | `technician_documents.file_data` (`BYTEA`, nullable) | Transitional private binary store so admins can view submitted KYC images/PDFs before Supabase Storage credentials are configured. List queries return only `hasFile` (`file_data IS NOT NULL`). |

## Key Constraints & Partial Unique Indexes

- `users_email_uq`: `UNIQUE (LOWER(email))`
- `users_phone_uq`: `UNIQUE (phone) WHERE phone IS NOT NULL`
- `users_gmail_only_chk`: `CHECK (LOWER(email) ~ '^[a-z0-9._%+-]+@gmail\.com$')`
- `bookings_no_overlap`: `EXCLUDE USING gist (technician_id WITH =, tstzrange(scheduled_start_at, scheduled_end_at) WITH &&) WHERE status IN ('ACCEPTED_AWAITING_ADVANCE', 'CONFIRMED', 'IN_PROGRESS')`
- `bookings_amount_chk`: `CHECK (advance_amount + final_amount = consultation_fee_snapshot)`
- `bookings_parties_chk`: `CHECK (farmer_id <> technician_id)`
- `bookings_time_chk`: `CHECK (scheduled_end_at > scheduled_start_at)`
- `payments_one_success_uq`: `UNIQUE (booking_id, payment_type) WHERE status = 'SUCCESS'`
- `payments_txn_uq`: `UNIQUE (provider, transaction_id) WHERE transaction_id IS NOT NULL`
- `messages_content_chk`: enforces non-empty `content` (and no image key) for `TEXT`, and required `image_storage_key` for `IMAGE`
- `reviews_rating_check`: `CHECK (rating >= 1 AND rating <= 5)`
