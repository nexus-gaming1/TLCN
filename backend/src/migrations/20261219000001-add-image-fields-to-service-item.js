'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableDesc = await queryInterface.describeTable('service_item');
      if (!tableDesc.image_url) {
        await queryInterface.addColumn('service_item', 'image_url', {
          type: Sequelize.STRING(500),
          allowNull: true,
          defaultValue: null
        });
      }
      if (!tableDesc.image_public_id) {
        await queryInterface.addColumn('service_item', 'image_public_id', {
          type: Sequelize.STRING(255),
          allowNull: true,
          defaultValue: null
        });
      }
    } catch (err) {
      console.warn('[Migration] add-image-fields-to-service-item skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const tableDesc = await queryInterface.describeTable('service_item');
      if (tableDesc.image_public_id) {
        await queryInterface.removeColumn('service_item', 'image_public_id');
      }
      if (tableDesc.image_url) {
        await queryInterface.removeColumn('service_item', 'image_url');
      }
    } catch (err) {
      console.warn('[Migration] remove image fields from service_item skipped:', err.message);
    }
  }
};