'use strict';

const FINANCIAL_CATEGORIES = [
  'SERVICE_SALE',
  'MEMBER_TOPUP',
  'MEMBER_WITHDRAW',
  'REFUND',
  'COMBO_PURCHASE',
  'BONUS_TOPUP',
  'BONUS_WITHDRAW',
  'REFUND_REVERSAL',
  'OTHER'
];

const OLD_FINANCIAL_CATEGORIES = [
  'SERVICE_SALE',
  'MEMBER_TOPUP',
  'MEMBER_WITHDRAW',
  'REFUND',
  'COMBO_PURCHASE',
  'OTHER'
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Mở rộng ENUM cột category của bảng financial_transaction
    try {
      const txnTable = await queryInterface.describeTable('financial_transaction');
      if (txnTable.category) {
        const enumValuesSql = FINANCIAL_CATEGORIES.map((c) => `'${c}'`).join(', ');
        await queryInterface.sequelize.query(
          `ALTER TABLE \`financial_transaction\` MODIFY COLUMN \`category\` ENUM(${enumValuesSql}) NOT NULL`
        );
      }
    } catch (err) {
      console.warn('[Migration] financial_transaction.category ENUM update skipped:', err.message);
    }

    // 2. Thêm 2 cột theo dõi số lượng hoàn tiền & hoàn kho vào bảng service_order_item
    try {
      const orderItemTable = await queryInterface.describeTable('service_order_item');
      if (!orderItemTable.refunded_quantity) {
        await queryInterface.addColumn('service_order_item', 'refunded_quantity', {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0
        });
      }
      if (!orderItemTable.restocked_quantity) {
        await queryInterface.addColumn('service_order_item', 'restocked_quantity', {
          type: Sequelize.INTEGER,
          allowNull: false,
          defaultValue: 0
        });
      }
    } catch (err) {
      console.warn('[Migration] service_order_item columns update skipped:', err.message);
    }
  },

  async down(queryInterface) {
    try {
      const orderItemTable = await queryInterface.describeTable('service_order_item');
      if (orderItemTable.restocked_quantity) {
        await queryInterface.removeColumn('service_order_item', 'restocked_quantity');
      }
      if (orderItemTable.refunded_quantity) {
        await queryInterface.removeColumn('service_order_item', 'refunded_quantity');
      }
    } catch (err) {
      console.warn('[Migration] revert service_order_item columns skipped:', err.message);
    }

    try {
      const txnTable = await queryInterface.describeTable('financial_transaction');
      if (txnTable.category) {
        await queryInterface.sequelize.query(
          "UPDATE `financial_transaction` SET `category` = 'OTHER' WHERE `category` IN ('BONUS_TOPUP', 'BONUS_WITHDRAW', 'REFUND_REVERSAL')"
        );
        const oldEnumSql = OLD_FINANCIAL_CATEGORIES.map((c) => `'${c}'`).join(', ');
        await queryInterface.sequelize.query(
          `ALTER TABLE \`financial_transaction\` MODIFY COLUMN \`category\` ENUM(${oldEnumSql}) NOT NULL`
        );
      }
    } catch (err) {
      console.warn('[Migration] revert financial_transaction.category skipped:', err.message);
    }
  }
};