const test = require('node:test');
const assert = require('node:assert/strict');

const { ComputerService } = require('../../src/services/computerService');
const { ComputerStatus } = require('../../src/constants/enums');
const machineStore = require('../../src/stores/machineStore');

function createService(models, zoneService = {}) {
  return new ComputerService(models, {}, {}, zoneService);
}

test('[COMPUTER-SERVICE-01] getAllComputers attaches only the newest status log and handles empty results', async () => {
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

test('[COMPUTER-SERVICE-02] getComputerOverview maps combo time, balance-based time, and computers without an active session', async () => {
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

test('[COMPUTER-SERVICE-03] createComputer supports fully specified addresses, default profile, and zone validation', async () => {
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

test('[COMPUTER-SERVICE-04] createComputer retries deadlocks and surfaces non-deadlock failures', async () => {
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

test('[COMPUTER-SERVICE-05] updateComputer validates duplicate names and updates remote and profile fields', async () => {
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

test('[COMPUTER-SERVICE-06] updateComputer logs status changes in a transaction and rolls back failed log writes', async () => {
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

test('[COMPUTER-SERVICE-07] deleteComputer refuses REMOTE machines and returns an error status', async () => {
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

test('[COMPUTER-SERVICE-08] pairRemoteComputer annotates unexpected database failures', async () => {
  const service = createService({
    Computer: {
      async findByPk() { throw new Error('computer lookup failed'); }
    }
  });

  await assert.rejects(service.pairRemoteComputer(1, 'pair-code'), (error) => {
    assert.equal(error.message, 'computer lookup failed');
    assert.equal(error.statusCode, 500);
    return true;
  });
});

test('[COMPUTER-SERVICE-09] getRoomLayoutGrid counts unknown statuses and applies zone display defaults', async (t) => {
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

test('[COMPUTER-SERVICE-10] getRoomLayoutGrid propagates zone query failures with a server error status', async (t) => {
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

test('[COMPUTER-SERVICE-11] getComputerById forwards results and annotates database errors', async () => {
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

test('[COMPUTER-SERVICE-12] pairRemoteComputer reports missing stations as a not-found error', async () => {
  const service = createService({
    Computer: { async findByPk() { return null; } }
  });
  await assert.rejects(
    service.pairRemoteComputer(999, 'pair-code'),
    (error) => error.statusCode === 404 && error.message === 'Computer not found'
  );
});

test('[COMPUTER-SERVICE-13] getAllComputers omits optional associations and annotates query failures', async () => {
  const computer = { computer_id: 1 };
  const service = createService({
    Computer: { async findAll() { return [computer]; } }
  });

  const result = await service.getAllComputers();
  assert.deepEqual(result, [computer]);
  assert.equal(computer.ComputerStatusLogs, undefined);

  const failure = new Error('computer query failed');
  const failingService = createService({
    Computer: { async findAll() { throw failure; } }
  });
  await assert.rejects(failingService.getAllComputers(), (error) => {
    assert.equal(error, failure);
    assert.equal(error.statusCode, 500);
    return true;
  });

  const knownFailure = new Error('forbidden');
  knownFailure.statusCode = 403;
  const knownFailureService = createService({
    Computer: { async findAll() { throw knownFailure; } }
  });
  await assert.rejects(knownFailureService.getAllComputers(), (error) => {
    assert.equal(error.statusCode, 403);
    return true;
  });
});

test('[COMPUTER-SERVICE-14] getAllComputers includes available hardware profiles and attaches an empty log list', async () => {
  const computer = { computer_id: 8 };
  const hardwareProfile = {};
  const service = createService({
    Computer: {
      async findAll(options) {
        assert.ok(options.include.some((include) => include.model === hardwareProfile));
        return [computer];
      }
    },
    ComputerZone: {},
    PricingPlan: {},
    HardwareProfile: hardwareProfile,
    ComputerStatusLog: { async findAll() { return []; } },
    Member: {},
    User: {}
  });

  assert.deepEqual(await service.getAllComputers(), [computer]);
  assert.deepEqual(computer.ComputerStatusLogs, []);
});

test('[COMPUTER-SERVICE-15] getComputerOverview logs and rethrows database errors', async (t) => {
  const failure = new Error('overview query failed');
  const service = createService({
    Computer: { async findAll() { throw failure; } }
  });
  const log = t.mock.method(console, 'error', () => {});

  await assert.rejects(service.getComputerOverview(), (error) => {
    assert.equal(error, failure);
    return true;
  });
  assert.equal(log.mock.callCount(), 1);
});

test('[COMPUTER-SERVICE-16] createComputer validates IP/MAC formats and rejects duplicate addresses', async () => {
  const serviceForFindOne = (duplicateField) => createService({
    Computer: {
      async findOne({ where }) {
        return duplicateField && Object.prototype.hasOwnProperty.call(where, duplicateField)
          ? { computer_id: 2 }
          : null;
      },
      async create(data) { return data; }
    },
    sequelize: { async transaction(callback) { return callback({}); } }
  });

  await assert.rejects(
    serviceForFindOne(null).createComputer({ ip_address: '999.1.1.1' }),
    (error) => error.statusCode === 400 && /IPv4/.test(error.message)
  );
  await assert.rejects(
    serviceForFindOne(null).createComputer({ mac_address: 'not-a-mac' }),
    (error) => error.statusCode === 400 && /MAC/.test(error.message)
  );
  await assert.rejects(
    serviceForFindOne('computer_name').createComputer({ computer_name: ' PC-02 ' }),
    (error) => error.statusCode === 400 && /PC-02/.test(error.message)
  );
  await assert.rejects(
    serviceForFindOne('ip_address').createComputer({ ip_address: '10.0.0.2' }),
    (error) => error.statusCode === 400 && /10.0.0.2/.test(error.message)
  );
  await assert.rejects(
    serviceForFindOne('mac_address').createComputer({ mac_address: 'AA:BB:CC:DD:EE:02' }),
    (error) => error.statusCode === 400 && /AA:BB:CC:DD:EE:02/.test(error.message)
  );
});

test('[COMPUTER-SERVICE-17] createComputer resolves a zone profile and generates missing identifiers atomically', async () => {
  let createdData;
  let savedOptions;
  let profileQueries = 0;
  let capacityZone;
  const service = createService({
    Computer: {
      async findOne() { return null; },
      async create(data) {
        createdData = data;
        return {
          ...data,
          computer_id: 251,
          async save(options) { savedOptions = options; }
        };
      }
    },
    HardwareProfile: {
      async findOne({ where }) {
        profileQueries++;
        if (where.zone_id === 3) return { profile_id: 33 };
        throw new Error('unexpected default-profile query');
      }
    },
    sequelize: { async transaction(callback) { return callback({ id: 'atomic-tx' }); } }
  }, {
    async validateCapacity(zoneId) { capacityZone = zoneId; }
  });

  const created = await service.createComputer({ zone_id: '3', status: ComputerStatus.ONLINE });

  assert.equal(capacityZone, 3);
  assert.equal(profileQueries, 1);
  assert.equal(createdData.hardware_profile_id, 33);
  assert.equal(createdData.zone_id, 3);
  assert.equal(createdData.status, ComputerStatus.ONLINE);
  assert.equal(createdData.computer_name.startsWith('PC-PENDING-'), true);
  assert.equal(created.computer_name, 'PC-251');
  assert.equal(created.ip_address, '192.168.2.2');
  assert.equal(created.mac_address, 'F4:D4:88:5A:02:51');
  assert.equal(savedOptions.transaction.id, 'atomic-tx');
});

test('[COMPUTER-SERVICE-18] createComputer uses a default profile for generated identifiers and avoids saving complete input twice', async () => {
  const createdRecords = [];
  let defaultProfileQueries = 0;
  const service = createService({
    Computer: {
      async findOne() { return null; },
      async create(data) {
        const record = {
          ...data,
          computer_id: createdRecords.length + 10,
          saveCount: 0,
          async save() { this.saveCount++; }
        };
        createdRecords.push(record);
        return record;
      }
    },
    HardwareProfile: {
      async findOne() {
        defaultProfileQueries++;
        return { profile_id: 77 };
      }
    },
    sequelize: { async transaction(callback) { return callback({}); } }
  });

  const generated = await service.createComputer({
    hardware_profile_id: '0',
    is_remote_enabled: false
  });
  const complete = await service.createComputer({
    computer_name: ' PC-11 ',
    ip_address: '10.0.0.11',
    mac_address: 'AA:BB:CC:DD:EE:11',
    zone_id: 0,
    hardware_profile_id: 9
  });
  const partial = await service.createComputer({
    computer_name: ' PC-PARTIAL ',
    ip_address: '10.0.0.12'
  });
  const macOnly = await service.createComputer({
    computer_name: 'PC-MAC-ONLY',
    mac_address: 'AA:BB:CC:DD:EE:13'
  });

  assert.equal(defaultProfileQueries, 3);
  assert.equal(generated.computer_name, 'PC-010');
  assert.equal(generated.ip_address, '192.168.1.11');
  assert.equal(generated.mac_address, 'F4:D4:88:5A:00:10');
  assert.equal(generated.saveCount, 1);
  assert.equal(complete.computer_name, 'PC-11');
  assert.equal(complete.ip_address, '10.0.0.11');
  assert.equal(complete.mac_address, 'AA:BB:CC:DD:EE:11');
  assert.equal(complete.saveCount, 0);
  assert.equal(createdRecords[1].zone_id, 1);
  assert.equal(createdRecords[1].hardware_profile_id, 9);
  assert.equal(partial.computer_name, 'PC-PARTIAL');
  assert.equal(partial.ip_address, '10.0.0.12');
  assert.equal(partial.mac_address, 'F4:D4:88:5A:00:12');
  assert.equal(partial.saveCount, 1);
  assert.equal(macOnly.computer_name, 'PC-MAC-ONLY');
  assert.equal(macOnly.ip_address, '192.168.1.14');
  assert.equal(macOnly.mac_address, 'AA:BB:CC:DD:EE:13');
  assert.equal(macOnly.saveCount, 1);
});

test('[COMPUTER-SERVICE-19] createComputer retries original and message deadlocks but stops after the third failure', async () => {
  const makeService = (create) => createService({
    Computer: {
      async findOne() { return null; },
      create
    },
    sequelize: { async transaction(callback) { return callback({}); } }
  });

  let originalAttempts = 0;
  const originalRetry = makeService(async () => {
    originalAttempts++;
    if (originalAttempts === 1) {
      const error = new Error('lock wait');
      error.original = { code: 'ER_LOCK_DEADLOCK' };
      throw error;
    }
    return { computer_id: 8, async save() {} };
  });
  assert.equal((await originalRetry.createComputer({})).computer_id, 8);
  assert.equal(originalAttempts, 2);

  let messageAttempts = 0;
  const messageRetry = makeService(async () => {
    messageAttempts++;
    if (messageAttempts === 1) throw new Error('Deadlock found while locking row');
    return { computer_id: 9, async save() {} };
  });
  assert.equal((await messageRetry.createComputer({})).computer_id, 9);
  assert.equal(messageAttempts, 2);

  let deadlockAttempts = 0;
  const exhausted = makeService(async () => {
    deadlockAttempts++;
    const error = new Error('deadlock');
    error.parent = { code: 'ER_LOCK_DEADLOCK' };
    throw error;
  });
  await assert.rejects(exhausted.createComputer({}), (error) => {
    assert.equal(error.message, 'deadlock');
    assert.equal(error.statusCode, 500);
    return true;
  });
  assert.equal(deadlockAttempts, 3);
});

test('[COMPUTER-SERVICE-20] updateComputer validates address formats and duplicate IP/MAC values', async () => {
  const computer = {
    computer_id: 1,
    computer_name: 'PC-01',
    ip_address: '10.0.0.1',
    mac_address: 'AA:BB:CC:DD:EE:01',
    zone_id: 1,
    async save() { return this; }
  };
  let duplicateField = null;
  const service = createService({
    Computer: {
      async findByPk() { return computer; },
      async findOne({ where }) {
        return duplicateField && Object.prototype.hasOwnProperty.call(where, duplicateField)
          ? { computer_id: 2 }
          : null;
      }
    }
  });

  await assert.rejects(
    service.updateComputer(1, { ip_address: '300.0.0.1' }),
    (error) => error.statusCode === 400 && /IPv4/.test(error.message)
  );
  await assert.rejects(
    service.updateComputer(1, { mac_address: '00-00-00' }),
    (error) => error.statusCode === 400 && /MAC/.test(error.message)
  );
  duplicateField = 'ip_address';
  await assert.rejects(
    service.updateComputer(1, { ip_address: '10.0.0.2' }),
    (error) => error.statusCode === 400 && /đã được gán/.test(error.message)
  );
  duplicateField = 'mac_address';
  await assert.rejects(
    service.updateComputer(1, { mac_address: 'AA:BB:CC:DD:EE:02' }),
    (error) => error.statusCode === 400 && /đã được gán/.test(error.message)
  );

  duplicateField = null;
  const updated = await service.updateComputer(1, {
    ip_address: '  ',
    mac_address: '  '
  });
  assert.equal(updated.ip_address, null);
  assert.equal(updated.mac_address, null);
});

test('[COMPUTER-SERVICE-21] updateComputer persists status, zone defaults, explicit profile, and unchanged status without a status log', async () => {
  const computer = {
    computer_id: 4,
    computer_name: 'PC-04',
    status: ComputerStatus.OFFLINE,
    zone_id: 1,
    saves: [],
    async save(options) { this.saves.push(options); return this; }
  };
  const validations = [];
  const transactions = [];
  const logWrites = [];
  const service = createService({
    Computer: { async findByPk() { return computer; } },
    ComputerStatusLog: {
      async create(data, options) { logWrites.push({ data, options }); }
    },
    sequelize: {
      async transaction() {
        const tx = {
          async commit() { this.committed = true; },
          async rollback() { this.rolledBack = true; }
        };
        transactions.push(tx);
        return tx;
      }
    }
  }, {
    async validateCapacity(zoneId) { validations.push(zoneId); }
  });

  await service.updateComputer(4, {
    zone_id: '2',
    status: ComputerStatus.ONLINE,
    is_remote_enabled: 'yes'
  });
  assert.deepEqual(validations, [2]);
  assert.equal(computer.zone_id, 2);
  assert.equal(computer.hardware_profile_id, 2);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(computer.is_remote_enabled, true);
  assert.equal(transactions[0].committed, true);
  assert.equal(logWrites.length, 1);
  assert.equal(logWrites[0].data.session_type, 'SYSTEM');

  await service.updateComputer(4, {
    zone_id: 2,
    hardware_profile_id: '15',
    status: ComputerStatus.ONLINE,
    is_remote_enabled: false
  });
  assert.deepEqual(validations, [2]);
  assert.equal(computer.hardware_profile_id, 15);
  assert.equal(computer.is_remote_enabled, false);
  assert.equal(transactions.length, 2);
  assert.equal(transactions[1].committed, true);
  assert.equal(logWrites.length, 1);
});

test('[COMPUTER-SERVICE-22] deleteComputer handles missing records, soft delete, fallback save, and persistence failures', async () => {
  const missingService = createService({ Computer: { async findByPk() { return null; } } });
  assert.equal(await missingService.deleteComputer(1), false);

  let softDeleted = 0;
  const softDeleteService = createService({
    Computer: {
      async findByPk() {
        return { status: ComputerStatus.OFFLINE, async softDelete() { softDeleted++; } };
      }
    }
  });
  assert.equal(await softDeleteService.deleteComputer(2), true);
  assert.equal(softDeleted, 1);

  const legacyComputer = {
    status: ComputerStatus.ONLINE,
    async save() { this.saved = true; }
  };
  const legacyService = createService({
    Computer: { async findByPk() { return legacyComputer; } }
  });
  assert.equal(await legacyService.deleteComputer(3), true);
  assert.equal(legacyComputer.is_deleted, true);
  assert.ok(legacyComputer.deleted_at instanceof Date);
  assert.equal(legacyComputer.status, ComputerStatus.MAINTENANCE);
  assert.equal(legacyComputer.saved, true);

  const saveFailureService = createService({
    Computer: {
      async findByPk() {
        return { status: ComputerStatus.ONLINE, async save() { throw new Error('delete save failed'); } };
      }
    }
  });
  await assert.rejects(saveFailureService.deleteComputer(4), (error) => {
    assert.equal(error.message, 'delete save failed');
    assert.equal(error.statusCode, 500);
    return true;
  });
});

test('[COMPUTER-SERVICE-23] delegated zone and hardware methods forward arguments and results', async () => {
  const calls = [];
  const computerZoneService = {
    async getAllZones() { calls.push(['getAllZones']); return ['zones']; },
    async createZone(data) { calls.push(['createZone', data]); return data; },
    async updateZone(id, data) { calls.push(['updateZone', id, data]); return id; },
    async deleteZone(id) { calls.push(['deleteZone', id]); return true; },
    async restoreZone(id) { calls.push(['restoreZone', id]); return false; }
  };
  const hardwareProfileService = {
    async getHardwareSpecs() { calls.push(['getHardwareSpecs']); return ['specs']; },
    async createHardwareSpec(data) { calls.push(['createHardwareSpec', data]); return data; },
    async updateHardwareSpec(id, data) { calls.push(['updateHardwareSpec', id, data]); return id; },
    async deleteHardwareSpec(id) { calls.push(['deleteHardwareSpec', id]); return true; },
    async toggleHardwareSpec(id, active) { calls.push(['toggleHardwareSpec', id, active]); return active; }
  };
  const service = new ComputerService({}, hardwareProfileService, {}, computerZoneService);
  const zone = { zone_name: 'VIP' };
  const spec = { profile_name: 'Gaming' };

  assert.deepEqual(await service.getAllZones(), ['zones']);
  assert.equal(await service.createZone(zone), zone);
  assert.equal(await service.updateZone(2, zone), 2);
  assert.equal(await service.deleteZone(2), true);
  assert.equal(await service.restoreZone(2), false);
  assert.deepEqual(await service.getHardwareSpecs(), ['specs']);
  assert.equal(await service.createHardwareSpec(spec), spec);
  assert.equal(await service.updateHardwareSpec(3, spec), 3);
  assert.equal(await service.deleteHardwareSpec(3), true);
  assert.equal(await service.toggleHardwareSpec(3, false), false);
  assert.deepEqual(calls, [
    ['getAllZones'],
    ['createZone', zone],
    ['updateZone', 2, zone],
    ['deleteZone', 2],
    ['restoreZone', 2],
    ['getHardwareSpecs'],
    ['createHardwareSpec', spec],
    ['updateHardwareSpec', 3, spec],
    ['deleteHardwareSpec', 3],
    ['toggleHardwareSpec', 3, false]
  ]);
});

test('[COMPUTER-SERVICE-24] getRoomLayoutGrid groups known statuses and supports singular and missing pricing plans', async (t) => {
  const service = createService({
    ComputerZone: {
      async findAll() {
        return [
          {
            zone_id: 1,
            zone_name: 'Zone One',
            max_capacity: null,
            PricingPlan: { is_active: true, price_per_hour: '750' }
          },
          {
            zone_id: 2,
            zone_name: 'Zone Two',
            PricingPlan: { is_active: false, price_per_hour: 500 }
          },
          {
            zone_id: 3,
            zone_name: 'Zone Three',
            PricingPlans: [{ is_active: true, price_per_hour: '1200' }]
          },
          {
            zone_id: 4,
            zone_name: 'Zone Four',
            PricingPlans: []
          },
          {
            zone_id: 5,
            zone_name: 'Zone Five'
          }
        ];
      }
    },
    PricingPlan: {}
  });
  t.mock.method(service, 'getAllComputers', async () => [
    {
      computer_id: 1,
      computer_name: 'PC-1',
      status: ComputerStatus.ONLINE,
      zone_id: 1
    },
    {
      computer_id: 2,
      computer_name: 'PC-2',
      status: ComputerStatus.OFFLINE,
      zone_id: 2
    },
    {
      computer_id: 3,
      computer_name: 'PC-3',
      zone_id: 3
    }
  ]);

  const grid = await service.getRoomLayoutGrid();
  assert.equal(grid.summary.online, 1);
  assert.equal(grid.summary.offline, 1);
  assert.equal(grid.summary[''], 1);
  assert.equal(grid.summary.total, 3);
  assert.equal(grid.zones[0].max_capacity, null);
  assert.equal(grid.zones[0].price_per_hour, 750);
  assert.equal(grid.zones[1].price_per_hour, 500);
  assert.equal(grid.zones[2].price_per_hour, 1200);
  assert.equal(grid.zones[3].price_per_hour, 0);
});

test('[COMPUTER-SERVICE-25] getComputerOverview sorts plans with default priorities', async () => {
  const service = createService({
    Computer: {
      async findAll() {
        return [{
          computer_id: 6,
          computer_name: 'PC-6',
          status: ComputerStatus.ONLINE,
          ComputerZone: {
            PricingPlans: [
              { price_per_hour: 100 },
              { price_per_hour: 200 }
            ]
          },
          rentalSessions: []
        }];
      }
    },
    ComputerZone: {},
    PricingPlan: {},
    RentalSession: {},
    Member: {},
    User: {},
    ComboTime: {}
  });

  const [overview] = await service.getComputerOverview();
  assert.equal(overview.hourlyRate, 100);
  assert.equal(overview.remainingMinutes, 0);
});

test('[COMPUTER-SERVICE-26] getRemoteComputers maps direct, address/id fallback, and unmatched machines', async (t) => {
  const direct = {
    computer_id: 1,
    computer_name: 'DIRECT',
    ip_address: '10.0.0.1',
    toJSON() { return { computer_id: this.computer_id, computer_name: this.computer_name }; }
  };
  const byIp = { computer_id: 2, computer_name: 'IP-FALLBACK', ip_address: '10.0.0.2' };
  const byId = { computer_id: 3, computer_name: 'ID-FALLBACK', ip_address: '10.0.0.3' };
  const unmatched = { computer_id: 4, computer_name: 'UNMATCHED', ip_address: null };
  const service = createService({
    Computer: {
      async findAll() { return [direct, byIp, byId, unmatched]; }
    },
    ComputerZone: {},
    PricingPlan: {},
    HardwareProfile: {}
  });
  const machineDirect = { machineId: 'direct-machine', localIp: '10.0.0.11', ipv6: '2001:db8::11' };
  const machineIp = { machineId: 'ip-machine', localIp: '10.0.0.2', ipv6: null };
  const machineId = { machineId: '3', localIp: '10.0.0.33', ipv6: '2001:db8::33' };
  t.mock.method(machineStore, 'getAll', () => ({
    first: null,
    second: machineIp,
    third: machineId
  }));
  t.mock.method(machineStore, 'get', (name) => name === 'DIRECT' ? machineDirect : null);

  const result = await service.getRemoteComputers();
  assert.deepEqual(result[0], {
    computer_id: 1,
    computer_name: 'DIRECT',
    ip_address: '10.0.0.1',
    localIp: '10.0.0.11',
    ipv6: '2001:db8::11'
  });
  assert.equal(result[1].localIp, '10.0.0.2');
  assert.equal(result[1].ipv6, null);
  assert.equal(result[2].localIp, '10.0.0.33');
  assert.equal(result[2].ipv6, '2001:db8::33');
  assert.equal(result[3].localIp, null);
  assert.equal(result[3].ipv6, null);
});

test('[COMPUTER-SERVICE-27] getRemoteComputers annotates database errors and preserves existing status codes', async () => {
  const error = new Error('remote query failed');
  const service = createService({
    Computer: { async findAll() { throw error; } }
  });
  await assert.rejects(service.getRemoteComputers(), (caught) => {
    assert.equal(caught, error);
    assert.equal(caught.statusCode, 500);
    return true;
  });

  const knownError = new Error('unauthorized');
  knownError.statusCode = 401;
  const knownErrorService = createService({
    Computer: { async findAll() { throw knownError; } }
  });
  await assert.rejects(knownErrorService.getRemoteComputers(), (caught) => {
    assert.equal(caught.statusCode, 401);
    return true;
  });
});

test('[COMPUTER-SERVICE-28] getRemoteComputers handles an unavailable machine store', async (t) => {
  const service = createService({
    Computer: {
      async findAll() {
        return [{
          computer_id: 7,
          computer_name: 'PC-7',
          ip_address: '10.0.0.7'
        }];
      }
    }
  });
  t.mock.method(machineStore, 'getAll', () => null);
  t.mock.method(machineStore, 'get', () => null);

  const [computer] = await service.getRemoteComputers();
  assert.equal(computer.localIp, '10.0.0.7');
  assert.equal(computer.ipv6, null);
});
