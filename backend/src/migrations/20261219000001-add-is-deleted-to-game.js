'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    try {
      const tableDesc = await queryInterface.describeTable('game').catch(() => null);
      if (!tableDesc) return;

      if (!tableDesc.is_deleted) {
        await queryInterface.addColumn('game', 'is_deleted', {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false
        });
      }

      if (!tableDesc.deleted_at) {
        await queryInterface.addColumn('game', 'deleted_at', {
          type: Sequelize.DATE,
          allowNull: true,
          defaultValue: null
        });
      }
    } catch (err) {
      console.warn('[Migration] add-is-deleted-to-game skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const tableDesc = await queryInterface.describeTable('game').catch(() => null);
      if (!tableDesc) return;

      if (tableDesc.deleted_at) {
        await queryInterface.removeColumn('game', 'deleted_at');
      }
      if (tableDesc.is_deleted) {
        await queryInterface.removeColumn('game', 'is_deleted');
      }
    } catch (err) {
      console.warn('[Migration] remove is_deleted/deleted_at from game skipped:', err.message);
    }
  }
};
