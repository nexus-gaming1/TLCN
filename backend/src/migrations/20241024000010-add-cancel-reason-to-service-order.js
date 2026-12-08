'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableDesc = await queryInterface.describeTable('service_order');
      if (!tableDesc.cancel_reason) {
        await queryInterface.addColumn('service_order', 'cancel_reason', {
          type: Sequelize.STRING(500),
          allowNull: true,
          defaultValue: null
        });
      }
    } catch (err) {
      console.warn('[Migration] add-cancel-reason-to-service-order skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const tableDesc = await queryInterface.describeTable('service_order');
      if (tableDesc.cancel_reason) {
        await queryInterface.removeColumn('service_order', 'cancel_reason');
      }
    } catch (err) {
      console.warn('[Migration] remove cancel_reason skipped:', err.message);
    }
  }
};