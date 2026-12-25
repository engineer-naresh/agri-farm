"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "technician_documents"
      ADD COLUMN IF NOT EXISTS "file_data" BYTEA;
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE "technician_documents"
      DROP COLUMN IF EXISTS "file_data";
    `);
  },
};
