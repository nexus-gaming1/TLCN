const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');

const { GameAssignmentService } = require('../../../src/services/gameAssignmentService');
const computerSocketService = require('../../../src/services/computerSocketService');
const registerMachineSocket = require('../../../src/sockets/machineSocket');
const { ComputerStatus, RemotePairingStatus } = require('../../../src/constants/enums');

function createMockModels(overrides = {}) {
  const tx = {
    LOCK: { UPDATE: 'UPDATE' },
    committed: false,
    rolledBack: false,
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; }
  };

  return {
    sequelize: {
      async transaction(cb) {
        return await cb(tx);
      }
    },
    Game: {
      async findOne() { return { game_id: 1, name: 'Valorant', is_available: true, is_deleted: false, executable_path: 'C:\\Games\\Valorant\\Valorant.exe' }; },
      async findAll() { return []; }
    },
    GameCategory: {
      async findAll() { return [{ category_id: 1, name: 'FPS' }]; }
    },
    Computer: {
      async findAll() { return []; }
    },
    ComputerZone: {
      async findAll() { return [{ zone_id: 1, zone_name: 'VIP Zone' }]; }
    },
    ComputerGame: {
      async findAll() { return []; },
      async findOne() { return null; },
      async bulkCreate() { return []; },
      async destroy() { return 0; },
      async count() { return 0; }
    },
    RentalSession: {
      Status: { ACTIVE: 'ACTIVE', LOGGED_OUT: 'LOGGED_OUT', ENDED: 'ENDED' },
      async findOne() { return null; }
    },
    RemotePairing: {},
    ...overrides
  };
}

// ============================================================================
// 1. ADMIN: Game - Computer Assignments Unit Tests
// ============================================================================
test('[GAME-ASSIGN-01] getGameAssignments returns assigned, available computers and zones', async () => {
  const models = createMockModels({
    Computer: {
      async findAll() {
        return [
          { computer_id: 1, computer_name: 'PC-01', status: 'ONLINE', zone_id: 1, toJSON() { return this; } },
          { computer_id: 2, computer_name: 'PC-02', status: 'OFFLINE', zone_id: 1, toJSON() { return this; } }
        ];
      }
    },
    ComputerGame: {
      async findAll() { return [{ computer_id: 1 }]; }
    }
  });

  const service = new GameAssignmentService(models, {}, { getAll: () => ({}) });
  const res = await service.getGameAssignments(1);

  assert.equal(res.game.game_id, 1);
  assert.equal(res.assignedComputers.length, 1);
  assert.equal(res.assignedComputers[0].computer_id, 1);
  assert.equal(res.availableComputers.length, 1);
  assert.equal(res.availableComputers[0].computer_id, 2);
  assert.equal(res.zones.length, 1);
});

test('[GAME-ASSIGN-02] getGameAssignments rejects invalid gameId (400) and missing game (404)', async () => {
  const models = createMockModels({
    Game: { async findOne() { return null; } }
  });
  const service = new GameAssignmentService(models, {}, { getAll: () => ({}) });

  await assert.rejects(() => service.getGameAssignments('abc'), (e) => e.statusCode === 400);
  await assert.rejects(() => service.getGameAssignments(999), (e) => e.statusCode === 404);
});

test('[GAME-ASSIGN-03] assignComputers supports single, batch (dedup + partial fail), zone (preview + commit), and all', async () => {
  const createdRecords = [];
  const models = createMockModels({
    Computer: {
      async findAll(opts) {
        if (opts?.where?.zone_id) {
          return [{ computer_id: 2, computer_name: 'PC-02', zone_id: 1 }, { computer_id: 3, computer_name: 'PC-03', zone_id: 1 }];
        }
        return [{ computer_id: 1 }, { computer_id: 2 }];
      }
    },
    ComputerGame: {
      async findAll() { return [{ computer_id: 1 }]; },
      async bulkCreate(recs) { createdRecords.push(...recs); return recs; },
      async count() { return 2; }
    }
  });

  const service = new GameAssignmentService(models, {}, { getAll: () => ({}) });

  // Single
  const singleRes = await service.assignComputers(1, { mode: 'single', computer_id: 2 });
  assert.equal(singleRes.assignedCount, 1);
  assert.deepEqual(singleRes.assignedIds, [2]);

  // Batch with duplicate (1), invalid ('bad'), and missing (99)
  const batchRes = await service.assignComputers(1, { mode: 'batch', computer_ids: [1, 2, 2, 'bad', 99] });
  assert.equal(batchRes.assignedCount, 1);
  assert.equal(batchRes.skippedCount, 1);
  assert.equal(batchRes.failedItems.length, 2);

  // Zone preview
  const previewRes = await service.assignComputers(1, { mode: 'zone', zone_ids: [1], preview: true });
  assert.equal(previewRes.preview, true);
  assert.equal(previewRes.totalInZones, 2);
  assert.equal(previewRes.toAssignCount, 1);

  // Zone commit
  const zoneRes = await service.assignComputers(1, { mode: 'zone', zone_ids: [1] });
  assert.equal(zoneRes.assignedCount, 1);

  // All
  const allRes = await service.assignComputers(1, { mode: 'all' });
  assert.equal(allRes.assignedCount, 1);
  assert.ok(createdRecords.length >= 4);
});

test('[GAME-ASSIGN-04] assignComputers validates invalid payloads and modes', async () => {
  const models = createMockModels();
  const service = new GameAssignmentService(models, {}, { getAll: () => ({}) });

  await assert.rejects(() => service.assignComputers(1, { mode: 'single', computer_id: -1 }), (e) => e.statusCode === 400);
  await assert.rejects(() => service.assignComputers(1, { mode: 'batch', computer_ids: [] }), (e) => e.statusCode === 400);
  await assert.rejects(() => service.assignComputers(1, { mode: 'batch', computer_ids: ['x'] }), (e) => e.statusCode === 400);
  await assert.rejects(() => service.assignComputers(1, { mode: 'zone', zone_ids: [] }), (e) => e.statusCode === 400);
  await assert.rejects(() => service.assignComputers(1, { mode: 'zone', zone_ids: ['bad'] }), (e) => e.statusCode === 400);
  await assert.rejects(() => service.assignComputers(1, { mode: 'unknown' }), (e) => e.statusCode === 400);

  // Empty computers list returns 0 assigned cleanly
  const emptyAll = await service.assignComputers(1, { mode: 'all' });
  assert.equal(emptyAll.assignedCount, 0);
});

test('[GAME-ASSIGN-05] unassignComputer and unassignComputers handle success, 404, and 400 validation', async () => {
  const models = createMockModels({
    ComputerGame: {
      async destroy(opts) {
        if (opts?.where?.computer_id === 999) return 0;
        return 1;
      },
      async count() { return 0; }
    }
  });
  const service = new GameAssignmentService(models, {}, { getAll: () => ({}) });

  const single = await service.unassignComputer(1, 2);
  assert.equal(single.removedCount, 1);

  await assert.rejects(() => service.unassignComputer(1, 999), (e) => e.statusCode === 404);
  await assert.rejects(() => service.unassignComputers(1, []), (e) => e.statusCode === 400);
  await assert.rejects(() => service.unassignComputers(1, ['bad']), (e) => e.statusCode === 400);

  const batch = await service.unassignComputers(1, [2, 3]);
  assert.equal(batch.removedCount, 1);
});

// ============================================================================
// 2. CUSTOMER: Catalog Filtering (NO_SESSION, LOCAL, REMOTE)
// ============================================================================
test('[CUSTOMER-GAMES-01] getCustomerGames returns all games for NO_SESSION and LOCAL, and filters by computer for REMOTE', async () => {
  const allGames = [
    { game_id: 1, name: 'Valorant', category_id: 1, GameCategory: { category_id: 1, name: 'FPS' }, toJSON() { return this; } },
    { game_id: 2, name: 'League of Legends', category_id: 2, GameCategory: { category_id: 2, name: 'MOBA' }, toJSON() { return this; } }
  ];

  // Case 1: NO_SESSION
  const noSessionService = new GameAssignmentService(
    createMockModels({
      Game: { async findAll() { return allGames; } }
    }),
    {},
    { getAll: () => ({}) }
  );
  const resNoSession = await noSessionService.getCustomerGames(null, { search: 'Val', category_id: 1 });
  assert.equal(resNoSession.sessionContext.sessionMode, 'NO_SESSION');
  assert.equal(resNoSession.games.length, 2);

  // Case 2: LOCAL (ACTIVE session without PAIRED RemotePairing)
  const localService = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 10,
            computer: { computer_id: 5, computer_name: 'PC-05', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      },
      ComputerGame: { async findAll() { return [{ game_id: 1 }]; } },
      Game: { async findAll() { return allGames; } }
    }),
    {},
    { getAll: () => ({}) }
  );
  const resLocal = await localService.getCustomerGames(10);
  assert.equal(resLocal.sessionContext.sessionMode, 'LOCAL');
  assert.equal(resLocal.games[0].is_assigned_to_computer, true);
  assert.equal(resLocal.games[1].is_assigned_to_computer, false);

  // Case 3: REMOTE (ACTIVE session with PAIRED RemotePairing) -> only linked games
  let capturedWhere = null;
  const remoteService = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 11,
            computer: { computer_id: 6, computer_name: 'CLOUD-06', status: ComputerStatus.IN_USE },
            remotePairings: [{ status: RemotePairingStatus.PAIRED }]
          };
        }
      },
      ComputerGame: { async findAll() { return [{ game_id: 1 }]; } },
      Game: {
        async findAll(opts) {
          capturedWhere = opts.where;
          return [allGames[0]];
        }
      }
    }),
    {},
    { getAll: () => ({}) }
  );
  const resRemote = await remoteService.getCustomerGames(10);
  assert.equal(resRemote.sessionContext.sessionMode, 'REMOTE');
  assert.equal(resRemote.games.length, 1);
  assert.ok(capturedWhere.game_id);

  // Case 4: REMOTE with 0 linked games returns []
  const remoteEmptyService = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 12,
            computer: { computer_id: 7, computer_name: 'CLOUD-07', status: ComputerStatus.IN_USE },
            remotePairings: [{ status: RemotePairingStatus.PAIRED }]
          };
        }
      },
      ComputerGame: { async findAll() { return []; } }
    }),
    {},
    { getAll: () => ({}) }
  );
  const resRemoteEmpty = await remoteEmptyService.getCustomerGames(10);
  assert.equal(resRemoteEmpty.games.length, 0);
});

// ============================================================================
// 3. CUSTOMER: Launch Game Validation & Socket.IO Flow
// ============================================================================
test('[CUSTOMER-LAUNCH-01] launchCustomerGame enforces all security, state & path checks', async () => {
  const baseService = new GameAssignmentService(createMockModels(), {}, { getAll: () => ({}) });

  // Unauthenticated & invalid ID
  await assert.rejects(() => baseService.launchCustomerGame(null, 1), (e) => e.statusCode === 401);
  await assert.rejects(() => baseService.launchCustomerGame(10, 'bad'), (e) => e.statusCode === 400);

  // No active session
  await assert.rejects(() => baseService.launchCustomerGame(10, 1), (e) => e.statusCode === 403 && e.code === 'NO_ACTIVE_SESSION');

  // Invalid/cancelled remote pairing
  const invalidPairingSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: [{ status: RemotePairingStatus.CANCELLED }]
          };
        }
      }
    }),
    {},
    { getAll: () => ({}) }
  );
  await assert.rejects(() => invalidPairingSvc.launchCustomerGame(10, 1), (e) => e.code === 'INVALID_REMOTE_PAIRING');

  // Offline / disconnected computer
  const offlineSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.OFFLINE },
            remotePairings: []
          };
        }
      }
    }),
    {},
    { getAll: () => ({}) }
  );
  await assert.rejects(() => offlineSvc.launchCustomerGame(10, 1), (e) => e.code === 'COMPUTER_UNAVAILABLE');

  const disconnectedSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      }
    }),
    {},
    { getAll: () => ({}) }
  );
  await assert.rejects(() => disconnectedSvc.launchCustomerGame(10, 1), (e) => e.code === 'COMPUTER_DISCONNECTED');

  // Game unassigned
  const unassignedSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      },
      ComputerGame: { async findOne() { return null; } }
    }),
    {},
    { getAll: () => ({ 'PC-02': { machineId: 'PC-02', socketId: 's1', status: 'IN_USE' } }) }
  );
  await assert.rejects(() => unassignedSvc.launchCustomerGame(10, 1), (e) => e.code === 'GAME_NOT_ASSIGNED');

  // Missing executable_path
  const noPathSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      },
      Game: { async findOne() { return { game_id: 1, name: 'Val', is_available: true, executable_path: '   ' }; } },
      ComputerGame: { async findOne() { return { game_id: 1, computer_id: 2 }; } }
    }),
    {},
    { getAll: () => ({ 'PC-02': { machineId: 'PC-02', socketId: 's1', status: 'IN_USE' } }) }
  );
  await assert.rejects(() => noPathSvc.launchCustomerGame(10, 1), (e) => e.statusCode === 400);
});

test('[CUSTOMER-LAUNCH-02] launchCustomerGame sends Socket.IO game:launch and prevents duplicate concurrent launch', async () => {
  let resolveLaunch;
  let signalLaunchEntered;
  const launchEntered = new Promise((r) => { signalLaunchEntered = r; });
  const mockSocketSvc = {
    launchGame(_machineId, payload) {
      assert.equal(payload.executablePath, 'C:\\Games\\Valorant\\Valorant.exe');
      return new Promise((res) => {
        resolveLaunch = res;
        signalLaunchEntered();
      });
    }
  };

  const svc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: [{ status: RemotePairingStatus.PAIRED }]
          };
        }
      },
      ComputerGame: { async findOne() { return { game_id: 1, computer_id: 2 }; } }
    }),
    mockSocketSvc,
    { getAll: () => ({ 'PC-02': { machineId: 'PC-02', socketId: 's1', status: 'IN_USE' } }) }
  );

  const p1 = svc.launchCustomerGame(10, 1);
  // Concurrent duplicate launch must fail with 429
  await assert.rejects(() => svc.launchCustomerGame(10, 1), (e) => e.statusCode === 429);

  await launchEntered;
  resolveLaunch({ success: true, message: 'Launched OK' });
  const res = await p1;
  assert.equal(res.success, true);
  assert.equal(res.computerName, 'PC-02');
});

// ============================================================================
// 4. Socket.IO launchGame, handleGameLaunchAck, timeout & machineSocket ACK
// ============================================================================
test('[GAME-SOCKET-01] computerSocketService.launchGame handles ACK success, failure, timeout & machineSocket forwarding', async () => {
  const prevIo = computerSocketService.io;
  const emitted = [];
  const io = new EventEmitter();
  io.to = (room) => ({
    emit(event, payload) {
      emitted.push({ room, event, payload });
    }
  });
  io.emit = () => {};

  const mockSocket = new EventEmitter();
  mockSocket.id = 'sock-game-1';
  mockSocket.join = () => {};

  try {
    computerSocketService.init(io);
    registerMachineSocket(io);
    EventEmitter.prototype.emit.call(io, 'connection', mockSocket);

    // 1. Success ACK via machineSocket 'game:launch:ack'
    const pSuccess = computerSocketService.launchGame('PC-01', {
      requestId: 'req-ok',
      gameId: 1,
      gameName: 'Val',
      executablePath: 'C:\\Val.exe'
    }, 500);
    assert.equal(emitted[0].event, 'game:launch');
    for (const fn of mockSocket.listeners('game:launch:ack')) {
      fn({ requestId: 'req-ok', success: true, message: 'Started' });
    }
    const okRes = await pSuccess;
    assert.equal(okRes.success, true);

    // 2. Failure ACK
    const pFail = computerSocketService.launchGame('PC-01', {
      requestId: 'req-fail',
      gameId: 1,
      gameName: 'Val',
      executablePath: 'C:\\Missing.exe'
    }, 500);
    computerSocketService.handleGameLaunchAck({
      requestId: 'req-fail',
      success: false,
      error: 'Executable not found'
    });
    await assert.rejects(() => pFail, (e) => e.statusCode === 400 && e.message === 'Executable not found');

    // 3. Timeout
    const pTimeout = computerSocketService.launchGame('PC-01', {
      requestId: 'req-timeout',
      gameId: 1,
      gameName: 'Val',
      executablePath: 'C:\\Val.exe'
    }, 20);
    await assert.rejects(() => pTimeout, (e) => e.statusCode === 504);
  } finally {
    computerSocketService.init(prevIo);
  }
});

test('[CUSTOMER-LAUNCH-03] launchCustomerGame handles deleted computer, missing/disabled game, and MAC-matched machine', async () => {
  const missingCompSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return { rental_session_id: 1, computer: null, remotePairings: [] };
        }
      }
    }),
    {},
    { getAll: () => ({}) }
  );
  await assert.rejects(() => missingCompSvc.launchCustomerGame(10, 1), (e) => e.statusCode === 404);

  const missingGameSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', mac_address: 'AA:BB:CC:DD:EE:02', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      },
      Game: { async findOne() { return null; } }
    }),
    {},
    { getAll: () => ({ OTHER: { machineId: 'OTHER', macAddress: 'AA-BB-CC-DD-EE-02', socketId: 's1', status: 'IN_USE' } }) }
  );
  await assert.rejects(() => missingGameSvc.launchCustomerGame(10, 1), (e) => e.statusCode === 404);

  const disabledGameSvc = new GameAssignmentService(
    createMockModels({
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        async findOne() {
          return {
            rental_session_id: 1,
            computer: { computer_id: 2, computer_name: 'PC-02', status: ComputerStatus.IN_USE },
            remotePairings: []
          };
        }
      },
      Game: { async findOne() { return { game_id: 1, name: 'Val', is_available: false }; } }
    }),
    {},
    { getAll: () => ({ 'PC-02': { machineId: 'PC-02', socketId: 's1', status: 'IN_USE' } }) }
  );
  await assert.rejects(() => disabledGameSvc.launchCustomerGame(10, 1), (e) => e.statusCode === 400);
});
