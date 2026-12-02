const test = require('node:test');
const assert = require('node:assert/strict');

const { ComputerService } = require('../../src/services/computerService');
const { ComputerStatus } = require('../../src/constants/enums');

function createService(models, zoneService = {}) {
  return new ComputerService(models, {}, {}, zoneService);
}

test('getAllComputers attaches only the newest status log and handles empty results', async () => {
  const computerA = { computer_id: 1 };
  const computerB = { computer_id: 2 };
  const models = {
    Computer: { async findAll() { return [computerA, computerB]; } },
    ComputerZone: {},
    PricingPlan: {},
    ComputerStatusLog: {
      async findAll() {
        return [
          { computer_id: 1, recorded_at: 20 },
          { computer_id: 1, recorded_at: 10 }
        ];
      }
    },
    Member: {},
    User: {}
  };
  const service = createService(models);
  await service.getAllComputers();
  assert.deepEqual(computerA.ComputerStatusLogs, [{ computer_id: 1, recorded_at: 20 }]);
  assert.deepEqual(computerB.ComputerStatusLogs, []);

  models.Computer.findAll = async () => [];
  assert.deepEqual(await service.getAllComputers(), []);
});

test('getComputerOverview maps combo time, balance-based time, and computers without an active session', async () => {
  const service = createService({
    Computer: {
      async findAll() {
        return [
          {
            computer_id: 1,
            computer_name: 'PC-COMBO',
            ip_address: '10.0.0.1',
            mac_address: 'AA:BB:CC:DD:EE:01',
            status: ComputerStatus.IN_USE,
            ComputerZone: {
              zone_name: 'VIP',
              PricingPlans: [
                { priority: 1, price_per_hour: 600 },
                { priority: 3, price_per_hour: 1200 }
              ]
            },
            rentalSessions: [{
              member_id: 2,
              started_at: 'start-time',
              member: { real_balance: 200, bonus_balance: 100, userInfo: { username: 'player' } },
              comboTime: { end_time: new Date(Date.now() + 120000) }
            }]
          },
          {
            computer_id: 2,
            computer_name: 'PC-BALANCE',
            ComputerZone: { PricingPlans: [{ priority: 1, price_per_hour: 600 }] },
            rentalSessions: [{
              member_id: 3,
              member: { real_balance: 300, bonus_balance: 300, userInfo: null }
            }]
          },
          {
            computer_id: 4,
            computer_name: 'PC-EMPTY',
            ComputerZone: null,
            rentalSessions: []
          },
          {
            computer_id: 5,
            computer_name: 'PC-ZERO-RATE',
            ComputerZone: { PricingPlans: [{ priority: 1, price_per_hour: 0 }] },
            rentalSessions: [{}]
          }
        ];
      }
    },
    ComputerZone: {},
    PricingPlan: {},
    RentalSession: {},
    Member: {},
    User: {},
    ComboTime: {}
  });

  const result = await service.getComputerOverview();
  assert.equal(result[0].hourlyRate, 1200);
  assert.equal(result[0].currentUsername, 'player');
  assert.equal(result[0].hasActiveCombo, true);
  assert.ok(result[0].remainingMinutes >= 1);
  assert.equal(result[1].remainingMinutes, 60);
  assert.equal(result[1].currentUsername, null);
  assert.equal(result[2].memberId, null);
  assert.equal(result[2].remainingMinutes, null);
  assert.equal(result[3].hourlyRate, 0);
  assert.equal(result[3].remainingMinutes, null);
});

test('createComputer supports fully specified addresses, default profile, and zone validation', async () => {
  let payload;
  let validations = 0;
  const service = createService({
    Computer: {
      async findOne() { return null; },
      async create(data) { payload = data; return data; }
    },
    HardwareProfile: {
      async findOne() { return null; }
    },
    sequelize: {
      async transaction(callback) { return callback({ id: 'tx' }); }
    }
  }, {
    async validateCapacity(zoneId) {
      validations++;
      assert.equal(zoneId, 2);
    }
  });

  const created = await service.createComputer({
    computer_name: ' PC-02 ',
    ip_address: '10.0.0.2',
    mac_address: 'AA:BB:CC:DD:EE:02',
    zone_id: '2',
    is_remote_enabled: 1
  });
  assert.equal(created.computer_name, 'PC-02');
  assert.equal(payload.hardware_profile_id, 1);
  assert.equal(payload.is_remote_enabled, true);
  assert.equal(validations, 1);
});

test('createComputer retries deadlocks and surfaces non-deadlock failures', async () => {
  let calls = 0;
  const service = createService({
    Computer: {
      async findOne() { return null; },
      async create() {
        calls++;
        if (calls === 1) {
          const error = new Error('deadlock');
          error.parent = { code: 'ER_LOCK_DEADLOCK' };
          throw error;
        }
        return { computer_id: 9, async save() {} };
      }
    },
    sequelize: { async transaction(callback) { return callback({}); } }
  });
  const result = await service.createComputer({});
  assert.equal(result.computer_name, 'PC-009');
  assert.equal(calls, 2);

  const failure = new Error('database offline');
  const failingService = createService({
    Computer: {
      async findOne() { return null; },
      async create() { throw failure; }
    },
    sequelize: { async transaction(callback) { return callback({}); } }
  });
  await assert.rejects(failingService.createComputer({}), (error) => {
    assert.equal(error, failure);
    assert.equal(error.statusCode, 500);
    return true;
  });
});

test('updateComputer validates duplicate names and updates remote and profile fields', async () => {
  const computer = {
    computer_id: 1,
    computer_name: 'PC-01',
    zone_id: 2,
    async save() { return this; }
  };
  let duplicate = true;
  const service = createService({
    Computer: {
      async findByPk(id) { return id === 999 ? null : computer; },
      async findOne() { return duplicate ? { computer_id: 2 } : null; }
    }
  });
  await assert.rejects(
    service.updateComputer(1, { computer_name: 'PC-02' }),
    (error) => error.statusCode === 400 && /đã tồn tại/.test(error.message)
  );

  duplicate = false;
  const updated = await service.updateComputer(1, {
    computer_name: ' PC-02 ',
    is_remote_enabled: false,
    hardware_profile_id: '18'
  });
  assert.equal(updated.computer_name, 'PC-02');
  assert.equal(updated.is_remote_enabled, false);
  assert.equal(updated.hardware_profile_id, 18);
  assert.equal(await service.updateComputer(999, {}), null);
});

test('updateComputer logs status changes in a transaction and rolls back failed log writes', async () => {
  const computer = {
    computer_id: 1,
    status: ComputerStatus.OFFLINE,
    async save() { return this; }
  };
  let rolledBack = false;
  const service = createService({
    Computer: { async findByPk() { return computer; } },
    ComputerStatusLog: {
      async create() { throw new Error('log write failed'); }
    },
    sequelize: {
      async transaction() {
        return {
          async commit() {},
          async rollback() { rolledBack = true; }
        };
      }
    }
  });
  await assert.rejects(
    service.updateComputer(1, { status: ComputerStatus.ONLINE }),
    /log write failed/
  );
  assert.equal(rolledBack, true);
  assert.equal(computer.status, ComputerStatus.ONLINE);
});

test('deleteComputer refuses REMOTE machines and returns an error status', async () => {
  const service = createService({
    Computer: {
      async findByPk() {
        return { status: ComputerStatus.REMOTE };
      }
    }
  });
  await assert.rejects(
    service.deleteComputer(1),
    (error) => error.statusCode === 400 && /Không thể xóa/.test(error.message)
  );
});

test('getRoomLayoutGrid counts unknown statuses and applies zone display defaults', async (t) => {
  const service = createService({
    ComputerZone: {
      async findAll() {
        return [{
          zone_id: 1,
          zone_name: 'Zone 1',
          description: null,
          max_capacity: 0,
          code_prefix: '',
          tier_level: 0,
          PricingPlans: [{ is_active: false, price_per_hour: 0 }]
        }];
      }
    },
    PricingPlan: {}
  });
  t.mock.method(service, 'getAllComputers', async () => [{
    computer_id: 10,
    computer_name: 'PC-10',
    status: 'CUSTOM_STATE',
    zone_id: 1,
    ComputerZone: { zone_name: 'Zone 1' }
  }]);

  const grid = await service.getRoomLayoutGrid();
  assert.equal(grid.summary.custom_state, 1);
  assert.equal(grid.summary.total, 1);
  assert.equal(grid.zones[0].description, '');
  assert.equal(grid.zones[0].code_prefix, 'PC-');
  assert.equal(grid.zones[0].tier_level, 1);
  assert.equal(grid.zones[0].max_capacity, 0);
  assert.equal(grid.zones[0].price_per_hour, 0);
  assert.equal(grid.zones[0].total_stations, 1);
});

test('getRoomLayoutGrid propagates zone query failures with a server error status', async (t) => {
  const service = createService({
    ComputerZone: {
      async findAll() { throw new Error('zone query failed'); }
    },
    PricingPlan: {}
  });
  t.mock.method(service, 'getAllComputers', async () => []);
  await assert.rejects(service.getRoomLayoutGrid(), (error) => {
    assert.equal(error.message, 'zone query failed');
    assert.equal(error.statusCode, 500);
    return true;
  });
});

test('getComputerById forwards results and annotates database errors', async () => {
  const computer = { computer_id: 10 };
  const service = createService({
    Computer: { async findByPk() { return computer; } },
    ComputerZone: {},
    ComputerStatusLog: {}
  });
  assert.equal(await service.getComputerById(10), computer);

  const failure = new Error('query failed');
  const failingService = createService({
    Computer: { async findByPk() { throw failure; } },
    ComputerZone: {},
    ComputerStatusLog: {}
  });
  await assert.rejects(failingService.getComputerById(10), (error) => {
    assert.equal(error, failure);
    assert.equal(error.statusCode, 500);
    return true;
  });
});

test('pairRemoteComputer reports missing stations as a not-found error', async () => {
  const service = createService({
    Computer: { async findByPk() { return null; } }
  });
  await assert.rejects(
    service.pairRemoteComputer(999, 'pair-code'),
    (error) => error.statusCode === 404 && error.message === 'Computer not found'
  );
});
