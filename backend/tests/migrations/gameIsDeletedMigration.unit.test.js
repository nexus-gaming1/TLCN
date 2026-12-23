const test = require('node:test');
const assert = require('node:assert/strict');

const migration = require('../../src/migrations/20261219000001-add-is-deleted-to-game');

test('[GAME-MIGRATION-01] 20261219000001-add-is-deleted-to-game up/down is idempotent and handles missing table or errors', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const Sequelize = { BOOLEAN: 'BOOLEAN', DATE: 'DATE' };

  // 1) Missing table -> no-op
  let addCalls = 0;
  await migration.up({
    describeTable: async () => { throw new Error('no table'); },
    addColumn: async () => { addCalls++; }
  }, Sequelize);
  assert.equal(addCalls, 0);

  // 2) Both columns missing -> adds is_deleted (false) and deleted_at (null)
  const added = [];
  await migration.up({
    describeTable: async () => ({ game_id: {} }),
    addColumn: async (table, col, def) => { added.push({ table, col, def }); }
  }, Sequelize);
  assert.equal(added.length, 2);
  assert.equal(added[0].table, 'game');
  assert.equal(added[0].col, 'is_deleted');
  assert.equal(added[0].def.defaultValue, false);
  assert.equal(added[1].col, 'deleted_at');
  assert.equal(added[1].def.defaultValue, null);

  // 3) Columns already exist -> skipped
  await migration.up({
    describeTable: async () => ({ game_id: {}, is_deleted: {}, deleted_at: {} }),
    addColumn: async () => { added.push({ unexpected: true }); }
  }, Sequelize);
  assert.equal(added.length, 2);

  // 4) up() error during addColumn is caught and warned
  await migration.up({
    describeTable: async () => ({ game_id: {} }),
    addColumn: async () => { throw new Error('alter failed'); }
  }, Sequelize);

  // 5) down() missing table -> no-op; both present -> removes both; error -> caught
  const removed = [];
  await migration.down({
    describeTable: async () => null,
    removeColumn: async () => { removed.push('unexpected'); }
  });
  assert.equal(removed.length, 0);

  await migration.down({
    describeTable: async () => ({ is_deleted: {}, deleted_at: {} }),
    removeColumn: async (table, col) => { removed.push({ table, col }); }
  });
  assert.deepEqual(removed, [
    { table: 'game', col: 'deleted_at' },
    { table: 'game', col: 'is_deleted' }
  ]);

  await migration.down({
    describeTable: async () => ({ is_deleted: {}, deleted_at: {} }),
    removeColumn: async () => { throw new Error('drop failed'); }
  });
  assert.equal(warn.mock.callCount(), 2);
});
