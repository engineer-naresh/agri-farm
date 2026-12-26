"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "messages"
      ADD COLUMN IF NOT EXISTS "image_data" BYTEA;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "messages"
      DROP COLUMN IF EXISTS "image_data";
    `);
  },
};
