"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const { sequelize } = queryInterface;

    await sequelize.query(`
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE EXTENSION IF NOT EXISTS btree_gist;

      -- ENUM types (14)
      CREATE TYPE "user_role" AS ENUM ('FARMER', 'TECHNICIAN', 'ADMIN');
      CREATE TYPE "subject_type" AS ENUM ('CROP', 'ANIMAL');
      CREATE TYPE "verification_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
      CREATE TYPE "availability_status" AS ENUM ('AVAILABLE', 'UNAVAILABLE');
      CREATE TYPE "request_status" AS ENUM ('SUBMITTED', 'AI_PROCESSING', 'AI_COMPLETED', 'TECHNICIAN_RECOMMENDED', 'BOOKED', 'RESOLVED', 'CLOSED', 'FAILED');
      CREATE TYPE "severity_level" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN');
      CREATE TYPE "ai_status" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
      CREATE TYPE "booking_status" AS ENUM ('PENDING_TECHNICIAN', 'ACCEPTED_AWAITING_ADVANCE', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'DISPUTED');
      CREATE TYPE "payment_type" AS ENUM ('ADVANCE', 'FINAL');
      CREATE TYPE "payment_provider" AS ENUM ('ESEWA', 'KHALTI', 'QR');
      CREATE TYPE "payment_status" AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
      CREATE TYPE "message_type" AS ENUM ('TEXT', 'IMAGE');
      CREATE TYPE "notification_channel" AS ENUM ('IN_APP', 'EMAIL', 'SMS');
      CREATE TYPE "notification_status" AS ENUM ('PENDING', 'SENT', 'FAILED', 'READ');

      -- 1. users
      CREATE TABLE "users" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "role" "user_role" NOT NULL,
        "name" VARCHAR(150) NOT NULL,
        "email" VARCHAR(255) NOT NULL,
        "password_hash" VARCHAR(255),
        "phone" VARCHAR(24),
        "phone_verified_at" TIMESTAMPTZ,
        "avatar_url" TEXT,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "users_gmail_only_chk"
          CHECK (LOWER(email) ~ '^[a-z0-9._%+-]+@gmail\\.com$')
      );
      CREATE UNIQUE INDEX "users_email_uq" ON "users" (LOWER(email));
      CREATE UNIQUE INDEX "users_phone_uq" ON "users" ("phone") WHERE "phone" IS NOT NULL;
      CREATE INDEX "users_role_active_idx" ON "users" ("role", "is_active");

      -- 2. phone_otps
      CREATE TABLE "phone_otps" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "phone" VARCHAR(24) NOT NULL,
        "code_hash" TEXT NOT NULL,
        "purpose" VARCHAR(40) NOT NULL,
        "expires_at" TIMESTAMPTZ NOT NULL,
        "consumed_at" TIMESTAMPTZ,
        "attempt_count" INT4 NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "phone_otps_user_idx" ON "phone_otps" ("user_id", "created_at" DESC);
      CREATE INDEX "phone_otps_phone_idx" ON "phone_otps" ("phone", "expires_at");

      -- 3. farmer_profiles
      CREATE TABLE "farmer_profiles" (
        "user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "province" VARCHAR(100),
        "district" VARCHAR(100),
        "farm_size" NUMERIC CHECK (farm_size IS NULL OR farm_size >= 0),
        "farm_size_unit" VARCHAR(32),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- 4. crops
      CREATE TABLE "crops" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" VARCHAR(50) NOT NULL UNIQUE,
        "name" VARCHAR(120) NOT NULL,
        "subject_type" "subject_type" NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- 5. farmer_crops
      CREATE TABLE "farmer_crops" (
        "farmer_id" UUID NOT NULL REFERENCES "farmer_profiles"("user_id") ON DELETE CASCADE,
        "crop_id" UUID NOT NULL REFERENCES "crops"("id") ON DELETE RESTRICT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY ("farmer_id", "crop_id")
      );
      CREATE INDEX "farmer_crops_crop_idx" ON "farmer_crops" ("crop_id");

      -- 6. technician_profiles
      CREATE TABLE "technician_profiles" (
        "user_id" UUID PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
        "specialization" VARCHAR(150) NOT NULL,
        "experience_years" INT4 NOT NULL CHECK (experience_years >= 0),
        "consultation_fee" INT8 NOT NULL CHECK (consultation_fee >= 0),
        "province" VARCHAR(100),
        "district" VARCHAR(100),
        "verification_status" "verification_status" NOT NULL DEFAULT 'PENDING',
        "availability_status" "availability_status" NOT NULL DEFAULT 'AVAILABLE',
        "reviewed_by" UUID REFERENCES "users"("id") ON DELETE SET NULL,
        "reviewed_at" TIMESTAMPTZ,
        "rejection_reason" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "technician_search_idx" ON "technician_profiles" ("verification_status", "availability_status", "district");
      CREATE INDEX "technician_reviewer_idx" ON "technician_profiles" ("reviewed_by");

      -- 7. technician_documents
      CREATE TABLE "technician_documents" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "technician_id" UUID NOT NULL REFERENCES "technician_profiles"("user_id") ON DELETE CASCADE,
        "document_type" VARCHAR(80) NOT NULL,
        "storage_bucket" VARCHAR(120) NOT NULL,
        "storage_key" TEXT NOT NULL,
        "mime_type" VARCHAR(120),
        "size_bytes" INT8 CHECK (size_bytes IS NULL OR size_bytes >= 0),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "technician_documents_tech_idx" ON "technician_documents" ("technician_id");

      -- 8. technician_availability
      CREATE TABLE "technician_availability" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "technician_id" UUID NOT NULL REFERENCES "technician_profiles"("user_id") ON DELETE CASCADE,
        "day_of_week" INT2 NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
        "start_time" TIME NOT NULL,
        "end_time" TIME NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "availability_time_chk" CHECK (end_time > start_time)
      );
      CREATE INDEX "technician_availability_idx" ON "technician_availability" ("technician_id", "day_of_week");

      -- 9. ai_requests
      CREATE TABLE "ai_requests" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "farmer_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "crop_id" UUID NOT NULL REFERENCES "crops"("id") ON DELETE RESTRICT,
        "description" TEXT NOT NULL,
        "status" "request_status" NOT NULL DEFAULT 'SUBMITTED',
        "farmer_approved_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "ai_requests_farmer_idx" ON "ai_requests" ("farmer_id", "created_at" DESC);
      CREATE INDEX "ai_requests_crop_idx" ON "ai_requests" ("crop_id");

      -- 10. ai_request_images
      CREATE TABLE "ai_request_images" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "ai_request_id" UUID NOT NULL REFERENCES "ai_requests"("id") ON DELETE CASCADE,
        "storage_bucket" VARCHAR(120) NOT NULL,
        "storage_key" TEXT NOT NULL,
        "mime_type" VARCHAR(120) NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png')),
        "size_bytes" INT8 NOT NULL CHECK (size_bytes > 0),
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "ai_request_images_req_idx" ON "ai_request_images" ("ai_request_id");

      -- 11. ai_responses
      CREATE TABLE "ai_responses" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "ai_request_id" UUID NOT NULL UNIQUE REFERENCES "ai_requests"("id") ON DELETE CASCADE,
        "provider" VARCHAR(50) NOT NULL,
        "model" VARCHAR(120),
        "prompt_version" VARCHAR(40),
        "answer_text" TEXT,
        "severity" "severity_level" NOT NULL DEFAULT 'UNKNOWN',
        "recommend_technician" BOOLEAN NOT NULL DEFAULT false,
        "confidence" NUMERIC CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
        "status" "ai_status" NOT NULL DEFAULT 'PENDING',
        "raw_response" JSONB,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- 12. bookings
      CREATE TABLE "bookings" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "ai_request_id" UUID REFERENCES "ai_requests"("id") ON DELETE SET NULL,
        "farmer_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "technician_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "scheduled_start_at" TIMESTAMPTZ NOT NULL,
        "scheduled_end_at" TIMESTAMPTZ NOT NULL,
        "consultation_fee_snapshot" INT8 NOT NULL CHECK (consultation_fee_snapshot >= 0),
        "advance_amount" INT8 NOT NULL CHECK (advance_amount >= 0),
        "final_amount" INT8 NOT NULL CHECK (final_amount >= 0),
        "status" "booking_status" NOT NULL DEFAULT 'PENDING_TECHNICIAN',
        "farmer_note" TEXT,
        "accepted_at" TIMESTAMPTZ,
        "rejected_at" TIMESTAMPTZ,
        "completed_at" TIMESTAMPTZ,
        "cancelled_at" TIMESTAMPTZ,
        "advance_due_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "bookings_amount_chk" CHECK (advance_amount + final_amount = consultation_fee_snapshot),
        CONSTRAINT "bookings_parties_chk" CHECK (farmer_id <> technician_id),
        CONSTRAINT "bookings_time_chk" CHECK (scheduled_end_at > scheduled_start_at),
        CONSTRAINT "bookings_no_overlap"
          EXCLUDE USING gist (
            "technician_id" WITH =,
            tstzrange("scheduled_start_at", "scheduled_end_at") WITH &&
          )
          WHERE (
            "status" IN (
              'ACCEPTED_AWAITING_ADVANCE'::"booking_status",
              'CONFIRMED'::"booking_status",
              'IN_PROGRESS'::"booking_status"
            )
          )
      );
      CREATE INDEX "bookings_ai_req_idx" ON "bookings" ("ai_request_id");
      CREATE INDEX "bookings_farmer_idx" ON "bookings" ("farmer_id", "created_at" DESC);
      CREATE INDEX "bookings_tech_idx" ON "bookings" ("technician_id", "scheduled_start_at", "status");

      -- 13. payments
      CREATE TABLE "payments" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "booking_id" UUID NOT NULL REFERENCES "bookings"("id") ON DELETE RESTRICT,
        "payment_type" "payment_type" NOT NULL,
        "provider" "payment_provider" NOT NULL,
        "amount" INT8 NOT NULL CHECK (amount >= 0),
        "currency" CHAR(3) NOT NULL DEFAULT 'NPR',
        "transaction_id" VARCHAR(120),
        "idempotency_key" VARCHAR(160) NOT NULL UNIQUE,
        "status" "payment_status" NOT NULL DEFAULT 'PENDING',
        "verified_at" TIMESTAMPTZ,
        "failure_reason" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "payments_booking_idx" ON "payments" ("booking_id", "payment_type", "status");
      CREATE UNIQUE INDEX "payments_one_success_uq"
        ON "payments" ("booking_id", "payment_type")
        WHERE status = 'SUCCESS'::"payment_status";
      CREATE UNIQUE INDEX "payments_txn_uq"
        ON "payments" ("provider", "transaction_id")
        WHERE transaction_id IS NOT NULL;

      -- 14. chat_rooms
      CREATE TABLE "chat_rooms" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "booking_id" UUID NOT NULL UNIQUE REFERENCES "bookings"("id") ON DELETE CASCADE,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- 15. messages
      CREATE TABLE "messages" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "chat_room_id" UUID NOT NULL REFERENCES "chat_rooms"("id") ON DELETE CASCADE,
        "sender_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "message_type" "message_type" NOT NULL,
        "content" TEXT,
        "image_bucket" VARCHAR(120),
        "image_storage_key" TEXT,
        "image_mime_type" VARCHAR(120) CHECK (image_mime_type IS NULL OR image_mime_type IN ('image/jpeg', 'image/png')),
        "read_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "messages_content_chk" CHECK (
          (message_type = 'TEXT'::"message_type" AND content IS NOT NULL AND length(btrim(content)) > 0 AND image_storage_key IS NULL)
          OR (message_type = 'IMAGE'::"message_type" AND image_storage_key IS NOT NULL)
        )
      );
      CREATE INDEX "messages_room_idx" ON "messages" ("chat_room_id", "created_at");

      -- 16. reviews
      CREATE TABLE "reviews" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "booking_id" UUID NOT NULL UNIQUE REFERENCES "bookings"("id") ON DELETE CASCADE,
        "farmer_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "technician_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "rating" INT2 NOT NULL CHECK (rating >= 1 AND rating <= 5),
        "comment" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "reviews_tech_idx" ON "reviews" ("technician_id", "created_at" DESC);

      -- 17. notifications
      CREATE TABLE "notifications" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "type" VARCHAR(80) NOT NULL,
        "title" VARCHAR(200) NOT NULL,
        "body" TEXT,
        "channel" "notification_channel" NOT NULL DEFAULT 'IN_APP',
        "status" "notification_status" NOT NULL DEFAULT 'PENDING',
        "related_entity_type" VARCHAR(80),
        "related_entity_id" UUID,
        "sent_at" TIMESTAMPTZ,
        "read_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "notifications_user_idx" ON "notifications" ("user_id", "status", "created_at" DESC);

      -- 18. admin_action_logs
      CREATE TABLE "admin_action_logs" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "admin_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "action" VARCHAR(100) NOT NULL,
        "entity_type" VARCHAR(100) NOT NULL,
        "entity_id" UUID,
        "reason" TEXT,
        "metadata" JSONB,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX "admin_logs_admin_idx" ON "admin_action_logs" ("admin_id", "created_at" DESC);
      CREATE INDEX "admin_logs_entity_idx" ON "admin_action_logs" ("entity_type", "entity_id");
    `);
  },

  async down(queryInterface) {
    const { sequelize } = queryInterface;

    await sequelize.query(`
      DROP TABLE IF EXISTS "admin_action_logs";
      DROP TABLE IF EXISTS "notifications";
      DROP TABLE IF EXISTS "reviews";
      DROP TABLE IF EXISTS "messages";
      DROP TABLE IF EXISTS "chat_rooms";
      DROP TABLE IF EXISTS "payments";
      DROP TABLE IF EXISTS "bookings";
      DROP TABLE IF EXISTS "ai_responses";
      DROP TABLE IF EXISTS "ai_request_images";
      DROP TABLE IF EXISTS "ai_requests";
      DROP TABLE IF EXISTS "technician_availability";
      DROP TABLE IF EXISTS "technician_documents";
      DROP TABLE IF EXISTS "technician_profiles";
      DROP TABLE IF EXISTS "farmer_crops";
      DROP TABLE IF EXISTS "crops";
      DROP TABLE IF EXISTS "farmer_profiles";
      DROP TABLE IF EXISTS "phone_otps";
      DROP TABLE IF EXISTS "users";

      DROP TYPE IF EXISTS "notification_status";
      DROP TYPE IF EXISTS "notification_channel";
      DROP TYPE IF EXISTS "message_type";
      DROP TYPE IF EXISTS "payment_status";
      DROP TYPE IF EXISTS "payment_provider";
      DROP TYPE IF EXISTS "payment_type";
      DROP TYPE IF EXISTS "booking_status";
      DROP TYPE IF EXISTS "ai_status";
      DROP TYPE IF EXISTS "severity_level";
      DROP TYPE IF EXISTS "request_status";
      DROP TYPE IF EXISTS "availability_status";
      DROP TYPE IF EXISTS "verification_status";
      DROP TYPE IF EXISTS "subject_type";
      DROP TYPE IF EXISTS "user_role";
    `);
  },
};
