"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "ai_request_images"
      ADD COLUMN IF NOT EXISTS "file_data" BYTEA;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "ai_request_images"
      DROP COLUMN IF EXISTS "file_data";
    `);
  },
};
