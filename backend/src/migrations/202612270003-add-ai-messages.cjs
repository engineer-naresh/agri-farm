"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      CREATE TABLE IF NOT EXISTS "ai_messages" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "ai_request_id" UUID NOT NULL REFERENCES "ai_requests"("id") ON DELETE CASCADE,
        "sender" VARCHAR(16) NOT NULL CHECK ("sender" IN ('FARMER', 'AI')),
        "content" TEXT NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS "ai_messages_request_idx"
        ON "ai_messages" ("ai_request_id", "created_at" ASC);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      DROP TABLE IF EXISTS "ai_messages";
    `);
  },
};
