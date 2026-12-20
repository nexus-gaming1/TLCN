'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableDesc = await queryInterface.describeTable('game');
      if (!tableDesc.cover_image_public_id) {
        await queryInterface.addColumn('game', 'cover_image_public_id', {
          type: Sequelize.STRING(255),
          allowNull: true,
          defaultValue: null
        });
      }
    } catch (err) {
      console.warn('[Migration] add-cover-image-public-id-to-game skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const tableDesc = await queryInterface.describeTable('game');
      if (tableDesc.cover_image_public_id) {
        await queryInterface.removeColumn('game', 'cover_image_public_id');
      }
    } catch (err) {
      console.warn('[Migration] remove cover_image_public_id from game skipped:', err.message);
    }
  }
};