"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const { sequelize } = queryInterface;

    // Enum updates must run cleanly before referencing new values in indexes/defaults.
    await sequelize.query(`
      ALTER TYPE "payment_provider" ADD VALUE IF NOT EXISTS 'BANK_TRANSFER';
    `);
    await sequelize.query(`
      ALTER TYPE "payment_status" ADD VALUE IF NOT EXISTS 'AWAITING_ADMIN_REVIEW';
    `);
    await sequelize.query(`
      ALTER TYPE "payment_status" ADD VALUE IF NOT EXISTS 'ADMIN_CONFIRMED';
    `);
    await sequelize.query(`
      ALTER TYPE "payment_status" ADD VALUE IF NOT EXISTS 'ADMIN_REJECTED';
    `);
    await sequelize.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payout_status') THEN
          CREATE TYPE "payout_status" AS ENUM (
            'SENT_AWAITING_TECH_CONFIRM',
            'TECH_CONFIRMED',
            'TECH_DISPUTED'
          );
        END IF;
      END $$;
    `);

    // 1. Single admin receiving account & commission settings (singleton row id = 1)
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "platform_payment_settings" (
        "id" INT2 PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
        "receiving_method" "payment_provider" NOT NULL DEFAULT 'QR',
        "account_name" VARCHAR(150) NOT NULL DEFAULT 'AgriFarm Admin Account',
        "account_number" VARCHAR(100) NOT NULL DEFAULT 'Configure in Admin Portal',
        "bank_name" VARCHAR(150),
        "qr_storage_bucket" VARCHAR(120),
        "qr_storage_key" TEXT,
        "qr_mime_type" VARCHAR(120) CHECK ("qr_mime_type" IS NULL OR "qr_mime_type" IN ('image/jpeg', 'image/png')),
        "qr_size_bytes" INT8 CHECK ("qr_size_bytes" IS NULL OR "qr_size_bytes" > 0),
        "qr_file_data" BYTEA,
        "final_commission_percent" INT2 NOT NULL DEFAULT 20 CHECK ("final_commission_percent" >= 0 AND "final_commission_percent" <= 100),
        "updated_by" UUID REFERENCES "users"("id") ON DELETE SET NULL,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      INSERT INTO "platform_payment_settings" ("id", "receiving_method", "account_name", "account_number", "final_commission_percent")
      VALUES (1, 'QR', 'AgriFarm Admin Account', 'Configure in Admin Portal', 20)
      ON CONFLICT ("id") DO NOTHING;
    `);

    // 2. Technician payout account details (nullable in DB for legacy rows; enforced in API for KYC & accept)
    await sequelize.query(`
      ALTER TABLE "technician_profiles"
        ADD COLUMN IF NOT EXISTS "payout_method" "payment_provider",
        ADD COLUMN IF NOT EXISTS "payout_account_name" VARCHAR(150),
        ADD COLUMN IF NOT EXISTS "payout_account_number" VARCHAR(100),
        ADD COLUMN IF NOT EXISTS "payout_bank_name" VARCHAR(150),
        ADD COLUMN IF NOT EXISTS "payout_qr_storage_bucket" VARCHAR(120),
        ADD COLUMN IF NOT EXISTS "payout_qr_storage_key" TEXT,
        ADD COLUMN IF NOT EXISTS "payout_qr_mime_type" VARCHAR(120),
        ADD COLUMN IF NOT EXISTS "payout_qr_size_bytes" INT8,
        ADD COLUMN IF NOT EXISTS "payout_qr_file_data" BYTEA;

      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'tech_payout_qr_mime_chk'
        ) THEN
          ALTER TABLE "technician_profiles"
            ADD CONSTRAINT "tech_payout_qr_mime_chk"
            CHECK ("payout_qr_mime_type" IS NULL OR "payout_qr_mime_type" IN ('image/jpeg', 'image/png'));
        END IF;
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'tech_payout_qr_size_chk'
        ) THEN
          ALTER TABLE "technician_profiles"
            ADD CONSTRAINT "tech_payout_qr_size_chk"
            CHECK ("payout_qr_size_bytes" IS NULL OR "payout_qr_size_bytes" > 0);
        END IF;
      END $$;
    `);

    // 3. Extend Hop 1 `payments` table (Farmer -> Admin)
    await sequelize.query(`
      ALTER TABLE "payments"
        ADD COLUMN IF NOT EXISTS "commission_percent_snapshot" INT2 NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "admin_commission_amount" INT8 NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "technician_payout_amount" INT8 NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "screenshot_bucket" VARCHAR(120),
        ADD COLUMN IF NOT EXISTS "screenshot_key" TEXT,
        ADD COLUMN IF NOT EXISTS "screenshot_mime_type" VARCHAR(120),
        ADD COLUMN IF NOT EXISTS "screenshot_size_bytes" INT8,
        ADD COLUMN IF NOT EXISTS "screenshot_file_data" BYTEA,
        ADD COLUMN IF NOT EXISTS "reviewed_by" UUID REFERENCES "users"("id") ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT;

      -- Backfill legacy rows so split invariant holds before adding CHECK constraint
      UPDATE "payments"
      SET "technician_payout_amount" = "amount",
          "admin_commission_amount" = 0,
          "commission_percent_snapshot" = 0
      WHERE "admin_commission_amount" + "technician_payout_amount" <> "amount";

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_commission_pct_chk') THEN
          ALTER TABLE "payments"
            ADD CONSTRAINT "payments_commission_pct_chk"
            CHECK ("commission_percent_snapshot" >= 0 AND "commission_percent_snapshot" <= 100);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_commission_amt_chk') THEN
          ALTER TABLE "payments"
            ADD CONSTRAINT "payments_commission_amt_chk"
            CHECK ("admin_commission_amount" >= 0 AND "technician_payout_amount" >= 0);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_split_chk') THEN
          ALTER TABLE "payments"
            ADD CONSTRAINT "payments_split_chk"
            CHECK ("admin_commission_amount" + "technician_payout_amount" = "amount");
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_screenshot_mime_chk') THEN
          ALTER TABLE "payments"
            ADD CONSTRAINT "payments_screenshot_mime_chk"
            CHECK ("screenshot_mime_type" IS NULL OR "screenshot_mime_type" IN ('image/jpeg', 'image/png'));
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_screenshot_size_chk') THEN
          ALTER TABLE "payments"
            ADD CONSTRAINT "payments_screenshot_size_chk"
            CHECK ("screenshot_size_bytes" IS NULL OR "screenshot_size_bytes" > 0);
        END IF;
      END $$;

      DROP INDEX IF EXISTS "payments_one_success_uq";
      CREATE UNIQUE INDEX IF NOT EXISTS "payments_one_confirmed_uq"
        ON "payments" ("booking_id", "payment_type")
        WHERE status IN ('ADMIN_CONFIRMED'::"payment_status", 'SUCCESS'::"payment_status");
    `);

    // 4. Create Hop 2 `payment_payouts` table (Admin -> Technician)
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS "payment_payouts" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "payment_id" UUID NOT NULL REFERENCES "payments"("id") ON DELETE RESTRICT,
        "booking_id" UUID NOT NULL REFERENCES "bookings"("id") ON DELETE RESTRICT,
        "technician_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "amount" INT8 NOT NULL CHECK ("amount" >= 0),
        "currency" CHAR(3) NOT NULL DEFAULT 'NPR',
        "payout_method" "payment_provider" NOT NULL,
        "reference_id" VARCHAR(120),
        "screenshot_bucket" VARCHAR(120) NOT NULL,
        "screenshot_key" TEXT NOT NULL,
        "screenshot_mime_type" VARCHAR(120) NOT NULL CHECK ("screenshot_mime_type" IN ('image/jpeg', 'image/png')),
        "screenshot_size_bytes" INT8 NOT NULL CHECK ("screenshot_size_bytes" > 0),
        "screenshot_file_data" BYTEA,
        "status" "payout_status" NOT NULL DEFAULT 'SENT_AWAITING_TECH_CONFIRM',
        "sent_by" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
        "sent_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "tech_verified_at" TIMESTAMPTZ,
        "dispute_reason" TEXT,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS "payment_payouts_payment_idx" ON "payment_payouts" ("payment_id", "created_at" DESC);
      CREATE INDEX IF NOT EXISTS "payment_payouts_booking_idx" ON "payment_payouts" ("booking_id", "status");
      CREATE INDEX IF NOT EXISTS "payment_payouts_tech_idx" ON "payment_payouts" ("technician_id", "status", "created_at" DESC);

      CREATE UNIQUE INDEX IF NOT EXISTS "payouts_one_confirmed_uq"
        ON "payment_payouts" ("payment_id")
        WHERE status = 'TECH_CONFIRMED'::"payout_status";
    `);
  },

  async down(queryInterface) {
    const { sequelize } = queryInterface;

    await sequelize.query(`
      DROP TABLE IF EXISTS "payment_payouts";
      DROP INDEX IF EXISTS "payments_one_confirmed_uq";

      ALTER TABLE "payments"
        DROP CONSTRAINT IF EXISTS "payments_split_chk",
        DROP CONSTRAINT IF EXISTS "payments_commission_amt_chk",
        DROP CONSTRAINT IF EXISTS "payments_commission_pct_chk",
        DROP CONSTRAINT IF EXISTS "payments_screenshot_mime_chk",
        DROP CONSTRAINT IF EXISTS "payments_screenshot_size_chk",
        DROP COLUMN IF EXISTS "commission_percent_snapshot",
        DROP COLUMN IF EXISTS "admin_commission_amount",
        DROP COLUMN IF EXISTS "technician_payout_amount",
        DROP COLUMN IF EXISTS "screenshot_bucket",
        DROP COLUMN IF EXISTS "screenshot_key",
        DROP COLUMN IF EXISTS "screenshot_mime_type",
        DROP COLUMN IF EXISTS "screenshot_size_bytes",
        DROP COLUMN IF EXISTS "screenshot_file_data",
        DROP COLUMN IF EXISTS "reviewed_by",
        DROP COLUMN IF EXISTS "reviewed_at",
        DROP COLUMN IF EXISTS "rejection_reason";

      CREATE UNIQUE INDEX IF NOT EXISTS "payments_one_success_uq"
        ON "payments" ("booking_id", "payment_type")
        WHERE status = 'SUCCESS'::"payment_status";

      ALTER TABLE "technician_profiles"
        DROP CONSTRAINT IF EXISTS "tech_payout_qr_mime_chk",
        DROP CONSTRAINT IF EXISTS "tech_payout_qr_size_chk",
        DROP COLUMN IF EXISTS "payout_method",
        DROP COLUMN IF EXISTS "payout_account_name",
        DROP COLUMN IF EXISTS "payout_account_number",
        DROP COLUMN IF EXISTS "payout_bank_name",
        DROP COLUMN IF EXISTS "payout_qr_storage_bucket",
        DROP COLUMN IF EXISTS "payout_qr_storage_key",
        DROP COLUMN IF EXISTS "payout_qr_mime_type",
        DROP COLUMN IF EXISTS "payout_qr_size_bytes",
        DROP COLUMN IF EXISTS "payout_qr_file_data";

      DROP TABLE IF EXISTS "platform_payment_settings";
      DROP TYPE IF EXISTS "payout_status";
    `);
  },
};
