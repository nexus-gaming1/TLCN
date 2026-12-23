const test = require('node:test');
const assert = require('node:assert/strict');
const { getSupportedComputersByGame } = require('../../../src/services/gameSupportedComputersHelper');

test('[GAME-SUPPORTED-01] getSupportedComputersByGame handles empty inputs and missing models', async () => {
  const resEmpty = await getSupportedComputersByGame({}, []);
  assert.strictEqual(resEmpty.size, 0);

  const resNoModels = await getSupportedComputersByGame({}, [1, 2]);
  assert.strictEqual(resNoModels.size, 0);

  const resNoLinks = await getSupportedComputersByGame({
    ComputerGame: { findAll: async () => [] },
    Computer: { findAll: async () => [] }
  }, [1]);
  assert.strictEqual(resNoLinks.size, 0);

  const resInvalidCompIds = await getSupportedComputersByGame({
    ComputerGame: { findAll: async () => [{ game_id: 1, computer_id: 0 }] },
    Computer: { findAll: async () => [] }
  }, [1]);
  assert.strictEqual(resInvalidCompIds.size, 0);
});

test('[GAME-SUPPORTED-02] getSupportedComputersByGame groups and sorts supported computers by game_id', async () => {
  const models = {
    ComputerGame: {
      findAll: async () => [
        { game_id: 1, computer_id: 5 },
        { game_id: 1, computer_id: 2 },
        { game_id: 1, computer_id: 99 }, // missing computer_name -> skipped
        { game_id: 2, computer_id: 3 }
      ]
    },
    Computer: {
      findAll: async () => [
        { computer_id: 2, computer_name: 'VIP-02' },
        { computer_id: 3, computer_name: 'STD-03' },
        { computer_id: 5, computer_name: 'VIP-05' }
      ]
    }
  };

  const result = await getSupportedComputersByGame(models, [1, 2]);

  assert.deepStrictEqual(result.get(1), [
    { computer_id: 2, computer_name: 'VIP-02' },
    { computer_id: 5, computer_name: 'VIP-05' }
  ]);
  assert.deepStrictEqual(result.get(2), [
    { computer_id: 3, computer_name: 'STD-03' }
  ]);
});
