'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableDesc = await queryInterface.describeTable('members');
      if (!tableDesc.bonus_balance) {
        await queryInterface.addColumn('members', 'bonus_balance', {
          type: Sequelize.DECIMAL(15, 2),
          defaultValue: 0.00
        });
      }
    } catch (err) {
      console.warn('[Migration] restore-bonus-balance skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const tableDesc = await queryInterface.describeTable('members');
      if (tableDesc.bonus_balance) {
        await queryInterface.removeColumn('members', 'bonus_balance');
      }
    } catch (err) {
      console.warn('[Migration] revert restore-bonus-balance skipped:', err.message);
    }
  }
};