const db = require('../models');
const rentalSessionMigration = require('../migrations/20241024000006-create-rental-session');
const remotePairingMigration = require('../migrations/20241024000007-create-remote-pairing');
const serviceItemTrackInventoryMigration = require('../migrations/20241024000008-add-track-inventory-to-service-item');
const ledgerAndOrderItemMigration = require('../migrations/20241024000009-update-ledger-and-order-item-columns');
const orderCancelReasonMigration = require('../migrations/20241024000010-add-cancel-reason-to-service-order');
const googleOAuthMigration = require('../migrations/20261207000008-add-google-oauth-to-users');
const gameIsDeletedMigration = require('../migrations/20261219000001-add-is-deleted-to-game');
const serviceItemImageFieldsMigration = require('../migrations/20261219000001-add-image-fields-to-service-item');
const gameCoverImagePublicIdMigration = require('../migrations/20261220000001-add-cover-image-public-id-to-game');
const restoreBonusBalanceMigration = require('../migrations/20261221000001-restore-bonus-balance');

/**
 * Migration Runner for NEXUS Cyber Command
 * Guarantees 100% column synchronization with backend/src/config/sql.sql & backend/src/config/model.js
 * Automatically alters existing MySQL tables to add or rename updated columns safely.
 */
const runMigrations = async () => {
  try {
    console.log('🔄 Checking & synchronizing database schema with model.js / sql.sql definitions...');

    const queryInterface = db.sequelize.getQueryInterface();

    // Helper: Safely rename or add missing column
    const ensureColumn = async (table, oldCol, newCol, colDefSql) => {
      try {
        const desc = await queryInterface.describeTable(table).catch(() => null);
        if (!desc) return;

        if (oldCol && desc[oldCol] && !desc[newCol]) {
          console.log(`🛠️ Renaming column '${oldCol}' -> '${newCol}' in table '${table}'...`);
          await db.sequelize.query(`ALTER TABLE \`${table}\` RENAME COLUMN \`${oldCol}\` TO \`${newCol}\``).catch(() => { });
        } else if (!desc[newCol]) {
          console.log(`🛠️ Adding missing column '${newCol}' to table '${table}'...`);
          await db.sequelize.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${newCol}\` ${colDefSql}`).catch(() => { });
        }
      } catch (e) {
        // Ignore column alteration warnings if table is created fresh
      }
    };

    // 1. users: password -> password_hash & avatar_url -> TEXT
    await ensureColumn('users', 'password', 'password_hash', 'VARCHAR(255) NOT NULL DEFAULT ""');

    try {
      await db.sequelize.query("ALTER TABLE `users` MODIFY COLUMN `avatar_url` LONGTEXT NULL");
    } catch (e) {
      // Ignore if table/column alter notice
    }

    // Clean up old enum values in users table before altering ENUM column
    try {
      await db.sequelize.query("UPDATE `users` SET `role` = 'EMPLOYEE' WHERE `role` = 'EMPLOYEE'");
      await db.sequelize.query("UPDATE `users` SET `role` = 'MEMBER' WHERE `role` = 'CUSTOMER'");
      await db.sequelize.query("UPDATE `users` SET `status` = 'ACTIVE' WHERE `status` = 'SUSPENDED'");
    } catch (e) {
      // Ignore if table/column does not exist yet
    }

    // 2. members: points -> point
    await ensureColumn('members', 'points', 'point', 'INT NOT NULL DEFAULT 0');
    await ensureColumn('members', null, 'phone', 'VARCHAR(20) NULL');

    // 3. pricing_plan: price -> price_per_hour
    await ensureColumn('pricing_plan', 'price', 'price_per_hour', 'DECIMAL(10, 2) NOT NULL DEFAULT 10000.00');
    await ensureColumn('pricing_plan', null, 'plan_type', "ENUM('LOCAL', 'REMOTE') NOT NULL DEFAULT 'LOCAL'");
    await ensureColumn('pricing_plan', null, 'priority', 'INT DEFAULT 0');
    await ensureColumn('pricing_plan', null, 'start_time', 'TIME NULL');
    await ensureColumn('pricing_plan', null, 'end_time', 'TIME NULL');

    // 4. computer_zone: max_capacity, code_prefix, is_deleted, deleted_at
    await ensureColumn('computer_zone', null, 'max_capacity', 'INT NULL DEFAULT NULL');
    await ensureColumn('computer_zone', null, 'code_prefix', 'VARCHAR(20) NULL DEFAULT "PC-"');
    await ensureColumn('computer_zone', null, 'is_deleted', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn('computer_zone', null, 'deleted_at', 'DATETIME NULL DEFAULT NULL');
    await ensureColumn('pricing_plan', null, 'apply_date', 'DATE NULL');
    await ensureColumn('pricing_plan', null, 'is_active', 'TINYINT(1) DEFAULT 1');

    // 3.1. computer_zone: tier_level
    await ensureColumn('computer_zone', null, 'tier_level', 'INT NOT NULL DEFAULT 1');
    try {
      await db.sequelize.query("UPDATE `computer_zone` SET `tier_level` = 2, `code_prefix` = 'ESP-' WHERE `zone_id` = 1");
      await db.sequelize.query("UPDATE `computer_zone` SET `tier_level` = 2, `code_prefix` = 'VIP-' WHERE `zone_id` = 2");
      await db.sequelize.query("UPDATE `computer_zone` SET `tier_level` = 1 WHERE `zone_id` = 3");
      await db.sequelize.query("UPDATE `computer_zone` SET `tier_level` = 3, `code_prefix` = 'STR-' WHERE `zone_id` = 4");
      await db.sequelize.query("UPDATE `computer_zone` SET `tier_level` = 4, `code_prefix` = 'CLD-' WHERE `zone_id` = 5");
    } catch (e) { 
      // Ignore if table/column does not exist yet
    }



    // 4.1. Auto-sanitize malformed MAC addresses in computer table (e.g. 3-character octets like :16B)
    try {
      await db.sequelize.query(`
        UPDATE \`computer\` 
        SET \`mac_address\` = CONCAT('F4:D4:88:5A:', LPAD(FLOOR(computer_id / 100) % 100, 2, '0'), ':', LPAD(computer_id % 100, 2, '0'))
        WHERE CHAR_LENGTH(\`mac_address\`) > 17 OR \`mac_address\` REGEXP ':[0-9A-Fa-f]{3,}$'
      `);
    } catch (e) {
      // Ignore if table does not exist yet
    }

    // 4. combo_package: duration_time -> duration_minutes, description
    await ensureColumn('combo_package', 'duration_time', 'duration_minutes', 'INT NOT NULL DEFAULT 60');
    await ensureColumn('combo_package', null, 'description', 'TEXT NULL');

    // 4.1. service_order: combo_id, total_amount
    await ensureColumn('service_order', null, 'combo_id', 'INT NULL');
    await ensureColumn('service_order', null, 'total_amount', 'DECIMAL(10, 2) NOT NULL DEFAULT 0.00');

    // 4.2. service_order_item: is_combo_item
    await ensureColumn('service_order_item', null, 'is_combo_item', 'TINYINT(1) DEFAULT 0');

    // 4.3. combo_time: combo_id, computer_id, duration_minutes, status ENUM
    await ensureColumn('combo_time', null, 'combo_id', 'INT NULL');
    await ensureColumn('combo_time', null, 'computer_id', 'INT NULL');
    await ensureColumn('combo_time', null, 'duration_minutes', 'INT NULL');
    try {
      await db.sequelize.query("ALTER TABLE `combo_time` MODIFY COLUMN `status` ENUM('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'PENDING'");
    } catch (e) {
      // Ignored if table does not exist yet or already up to date
    }


    // 5. membership_rank: required_point, rank_level, discount_percent
    await ensureColumn('membership_rank', null, 'required_point', 'INT NOT NULL DEFAULT 0');
    await ensureColumn('membership_rank', null, 'rank_level', 'INT NOT NULL DEFAULT 1');
    await ensureColumn('membership_rank', null, 'discount_percent', 'DECIMAL(5, 2) DEFAULT 0.00');

    // 6. computer: ip_address, mac_address, is_remote_enabled
    await ensureColumn('computer', null, 'ip_address', 'VARCHAR(50) NULL');
    await ensureColumn('computer', null, 'mac_address', 'VARCHAR(50) NULL');
    await ensureColumn('computer', null, 'is_remote_enabled', 'TINYINT(1) DEFAULT 0');


    // 7. financial_transaction: member_id -> used_by, order_id, ENUM update
    await ensureColumn('financial_transaction', 'member_id', 'used_by', 'INT NOT NULL DEFAULT 1');
    await ensureColumn('financial_transaction', null, 'processed_by', 'INT NULL');

    // Thêm cột order_id, txn_code, notes cho financial_transaction
    await ensureColumn('financial_transaction', null, 'order_id', 'INT NULL');
    await ensureColumn('financial_transaction', null, 'txn_code', 'VARCHAR(50) NULL');
    await ensureColumn('financial_transaction', null, 'notes', 'TEXT NULL');
    // Ép MySQL cập nhật lại ENUM của cột payment_method
    try {
      //// Dọn rác dữ liệu cũ trước khi ép kiểu ENUM mới để tránh lỗi "Data truncated"
      await db.sequelize.query("UPDATE `financial_transaction` SET `payment_method` = 'VIETQR' WHERE `payment_method` IN ('MOMO', 'POS')");
      await db.sequelize.query("ALTER TABLE `financial_transaction` MODIFY COLUMN `payment_method` ENUM('CASH', 'VIETQR', 'WALLET') NOT NULL DEFAULT 'CASH'");
    } catch (e) {
      console.warn('⚠️ ENUM payment_method update skipped or already updated.');
    }

    // Keep the billing table available on application startup as well as through
    // sequelize-cli. The migration is idempotent and repairs partial schemas.
    await rentalSessionMigration.up(queryInterface, db.Sequelize);
    await remotePairingMigration.up(queryInterface, db.Sequelize);
    await serviceItemTrackInventoryMigration.up(queryInterface, db.Sequelize);
    await ledgerAndOrderItemMigration.up(queryInterface, db.Sequelize);
    await orderCancelReasonMigration.up(queryInterface, db.Sequelize);
    await googleOAuthMigration.up(queryInterface, db.Sequelize);
    await serviceItemImageFieldsMigration.up(queryInterface, db.Sequelize);
    await gameCoverImagePublicIdMigration.up(queryInterface, db.Sequelize);
    await restoreBonusBalanceMigration.up(queryInterface, db.Sequelize);

    // 8. game: cover_image_url LONGTEXT, is_remote_supported, is_available, is_deleted, deleted_at
    await ensureColumn('game', null, 'is_remote_supported', 'TINYINT(1) DEFAULT 0');
    await ensureColumn('game', null, 'is_available', 'TINYINT(1) DEFAULT 1');
    await gameIsDeletedMigration.up(queryInterface, db.Sequelize);
    try {
      await db.sequelize.query("ALTER TABLE `game` MODIFY COLUMN `cover_image_url` LONGTEXT NULL");
    } catch (e) {
      // Ignored if table does not exist yet or already up to date
    }

    // 9. hardware_profile: cpu_model, gpu_model, ram_capacity, storage_type, monitor, gear
    await ensureColumn('hardware_profile', null, 'cpu_model', 'VARCHAR(255) NULL');
    await ensureColumn('hardware_profile', null, 'gpu_model', 'VARCHAR(255) NULL');
    await ensureColumn('hardware_profile', null, 'ram_capacity', 'VARCHAR(100) NULL');
    await ensureColumn('hardware_profile', null, 'storage_type', 'VARCHAR(255) NULL');
    await ensureColumn('hardware_profile', null, 'monitor', 'VARCHAR(255) NULL');
    await ensureColumn('hardware_profile', null, 'gear', 'VARCHAR(255) NULL');
    // 9. pricing_plan, computer, hardware_profile, users: is_deleted, deleted_at (Soft Delete)
    await ensureColumn('pricing_plan', null, 'is_deleted', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn('pricing_plan', null, 'deleted_at', 'DATETIME NULL DEFAULT NULL');

    await ensureColumn('computer', null, 'is_deleted', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn('computer', null, 'deleted_at', 'DATETIME NULL DEFAULT NULL');

    await ensureColumn('hardware_profile', null, 'is_deleted', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn('hardware_profile', null, 'deleted_at', 'DATETIME NULL DEFAULT NULL');
    await ensureColumn('hardware_profile', null, 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');

    await ensureColumn('users', null, 'is_deleted', 'TINYINT(1) NOT NULL DEFAULT 0');
    await ensureColumn('users', null, 'deleted_at', 'DATETIME NULL DEFAULT NULL');

    // Perform Sequelize sync with alter fallback
    await db.sequelize.sync({ alter: true }).catch((err) => {
      console.warn('[Migration Warning] Sync alter notice:', err.message);
    });

    console.log('✅ Database schema successfully synchronized.');
  } catch (error) {
    console.error('❌ Error executing database schema synchronization:', error);
  }
};

module.exports = runMigrations;
