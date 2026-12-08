'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, _Sequelize) {
    const addCol = async (table, colName, colType) => {
      try {
        await queryInterface.sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${colName}\` ${colType}`);
      } catch (_err) {
        // Column already exists
      }
    };

    const addUniqueIndex = async (table, indexName, colName) => {
      try {
        await queryInterface.sequelize.query(`ALTER TABLE \`${table}\` ADD UNIQUE INDEX \`${indexName}\` (\`${colName}\`)`);
      } catch (_err) {
        // Index already exists
      }
    };

    await addCol('users', 'email', 'VARCHAR(255) NULL');
    await addCol('users', 'google_id', 'VARCHAR(255) NULL');
    await addUniqueIndex('users', 'uq_users_email', 'email');
    await addUniqueIndex('users', 'uq_users_google_id', 'google_id');
  },

  async down(queryInterface, _Sequelize) {
    const dropIndex = async (table, indexName) => {
      try {
        await queryInterface.sequelize.query(`ALTER TABLE \`${table}\` DROP INDEX \`${indexName}\``);
      } catch (_err) {
        // Ignore if missing
      }
    };

    const dropCol = async (table, colName) => {
      try {
        await queryInterface.sequelize.query(`ALTER TABLE \`${table}\` DROP COLUMN \`${colName}\``);
      } catch (_err) {
        // Ignore if missing
      }
    };

    await dropIndex('users', 'uq_users_email');
    await dropIndex('users', 'uq_users_google_id');
    await dropCol('users', 'email');
    await dropCol('users', 'google_id');
  }
};
