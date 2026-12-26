"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "payment_payouts"
        ADD COLUMN IF NOT EXISTS "recipient_account_name" VARCHAR(150),
        ADD COLUMN IF NOT EXISTS "recipient_account_number" VARCHAR(100),
        ADD COLUMN IF NOT EXISTS "recipient_bank_name" VARCHAR(150);
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "payment_payouts"
        DROP COLUMN IF EXISTS "recipient_account_name",
        DROP COLUMN IF EXISTS "recipient_account_number",
        DROP COLUMN IF EXISTS "recipient_bank_name";
    `);
  },
};
