const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const billingService = require('../../src/services/billingService');
const computerSocketService = require('../../src/services/computerSocketService');
const pairingManagementService = require('../../src/services/pairingManagementService');
const machineStore = require('../../src/stores/machineStore');
const { ComputerStatus, RemotePairingStatus } = require('../../src/constants/enums');

function transaction() {
  return {
    LOCK: { UPDATE: 'UPDATE' },
    finished: false,
    committed: false,
    rolledBack: false,
    async commit() { this.committed = true; this.finished = 'commit'; },
    async rollback() { this.rolledBack = true; this.finished = 'rollback'; }
  };
}

function pairingIntent(overrides = {}) {
  return {
    id: 'intent-1',
    computer_id: 1,
    rental_session_id: 10,
    pairing_id: 'pair-1',
    status: RemotePairingStatus.PENDING,
    expires_at: new Date(Date.now() + 60000),
    computer: { computer_id: 1, computer_name: 'PC-1' },
    rentalSession: {
      member_id: 10,
      status: db.RentalSession.Status.ACTIVE,
      member: { userInfo: { username: 'member-10' } }
    },
    async save() { this.saved = true; },
    async update(fields) { Object.assign(this, fields); },
    ...overrides
  };
}

test('[PAIRING-SERVICE-01] pairing status helpers skip absent identifiers and keep zero total amount', async (t) => {
  const updates = [];
  const events = [];
  t.mock.method(db.Computer, 'update', async (...args) => updates.push(args));
  t.mock.method(db.RentalSession, 'update', async (...args) => updates.push(args));
  t.mock.method(machineStore, 'getAll', () => ({}));
  t.mock.method(computerSocketService, 'broadcastMachineStatus', (...args) => events.push(args));
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', (payload) => events.push(payload));

  await pairingManagementService.syncComputerStatus(null, null, ComputerStatus.ONLINE);
  await pairingManagementService.endRentalSession(null);
  await pairingManagementService.endRentalSession(1, db.RentalSession.Status.ENDED, null);
  await pairingManagementService.endRentalSession(2, db.RentalSession.Status.ENDED, 0);
  await pairingManagementService.syncComputerStatus(
    { computer_id: 3, computer_name: 'PC-3' }, null, ComputerStatus.LOCKED, 'alice'
  );
  await pairingManagementService.rollbackPairingResources(null);

  assert.equal(updates.length, 3);
  assert.equal(updates[0][0].total_amount, undefined);
  assert.equal(updates[1][0].total_amount, 0);
  assert.equal(events[0][1], ComputerStatus.LOCKED);
  assert.equal(events[1].currentUser, 'alice');
});

test('[PAIRING-SERVICE-02] createPairingIntent rejects missing inputs and authorizes a fresh remote rental', async (t) => {
  await assert.rejects(
    pairingManagementService.createPairingIntent({ memberId: 1 }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    pairingManagementService.createPairingIntent({ computerId: 1 }),
    (error) => error.statusCode === 401
  );

  const tx = transaction();
  const computer = {
    computer_id: 41,
    computer_name: 'REMOTE-41',
    ip_address: '10.0.0.41',
    is_remote_enabled: true,
    status: ComputerStatus.ONLINE,
    async save() { return this; }
  };
  const member = { member_id: 12, userInfo: { username: 'remote-user' } };
  const session = { rental_session_id: 88, status: db.RentalSession.Status.ACTIVE, started_at: new Date() };
  const events = [];
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.Computer, 'findByPk', async () => computer);
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  t.mock.method(db.RemotePairing, 'create', async (data) => ({
    id: 'intent-41',
    ...data,
    created_at: new Date()
  }));
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(billingService, 'authorizeLogin', async () => ({ allowed: true, combo: null }));
  t.mock.method(billingService, 'startSession', async () => session);
  t.mock.method(machineStore, 'getAll', () => ({
    'REMOTE-41': { machineId: 'REMOTE-41', localIp: '10.0.0.41' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  const detect = t.mock.method(computerSocketService, 'startPairingDetection', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', (...args) => events.push(args));
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', (payload) => events.push(payload));
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  const result = await pairingManagementService.createPairingIntent({
    memberId: 12,
    computerId: 41,
    timeoutSeconds: 1
  });
  assert.equal(tx.committed, true);
  assert.equal(computer.status, ComputerStatus.LOCKED);
  assert.equal(result.intent.ipAddress, '10.0.0.41');
  assert.equal(result.session.rentalSessionId, 88);
  assert.ok(new Date(result.intent.expiresAt).getTime() - Date.now() >= 59000);
  assert.equal(detect.mock.callCount(), 1);
  assert.equal(detect.mock.calls[0].arguments[0], 'REMOTE-41');
  assert.ok(events.some((event) => Array.isArray(event) && event[0] === 'remote:pairing:started'));
});

test('[PAIRING-SERVICE-03] getPairingStatus checks ownership, returns connected IP, and expires stale pending intent', async (t) => {
  const intent = {
    id: 'expired',
    computer_id: 5,
    rental_session_id: 50,
    status: RemotePairingStatus.PENDING,
    expires_at: new Date(Date.now() - 1000),
    rentalSession: { member_id: 7 },
    computer: { computer_id: 5, computer_name: 'PC-5', ip_address: '10.0.0.5' },
    async save() {}
  };
  const events = [];
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-5': { machineId: 'PC-5', localIp: '10.0.0.55', ipv6: '2001:db8::5' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});

  await assert.rejects(
    pairingManagementService.getPairingStatus({ intentId: 'expired', memberId: 8, role: 'MEMBER' }),
    (error) => error.statusCode === 403
  );
  const status = await pairingManagementService.getPairingStatus({
    intentId: 'expired',
    memberId: 7,
    role: 'MEMBER'
  });
  assert.equal(intent.status, RemotePairingStatus.EXPIRED);
  assert.equal(status.ipAddress, '10.0.0.55');
  assert.equal(status.ipv6, '2001:db8::5');
  assert.ok(events.some(([name]) => name === 'remote:pairing:failed'));
});

test('[PAIRING-SERVICE-04] handlePairingDetected ignores invalid input, expires candidates, and truncates device details', async (t) => {
  const tx = transaction();
  const expired = {
    id: 'old',
    expires_at: new Date(Date.now() - 1000)
  };
  const pending = {
    id: 'new',
    computer_id: 2,
    rental_session_id: 20,
    status: RemotePairingStatus.PENDING,
    expires_at: new Date(Date.now() + 60000),
    async save() {}
  };
  const events = [];
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RemotePairing, 'findAll', async () => [expired, pending]);
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  assert.equal(await pairingManagementService.handlePairingDetected({ pairingId: '' }), null);
  const detected = await pairingManagementService.handlePairingDetected({
    computerId: 2,
    pairingId: ' pair-2 ',
    deviceName: 'N'.repeat(260),
    deviceAddress: 'A'.repeat(110)
  });
  assert.equal(detected, pending);
  assert.equal(pending.pairing_id, 'pair-2');
  assert.equal(pending.device_name.length, 255);
  assert.equal(pending.device_address.length, 100);
  assert.ok(events.some(([name]) => name === 'remote:pairing:detected'));
});

test('[PAIRING-SERVICE-05] confirmPairing marks success and auto-logs in the connected member', async (t) => {
  const tx = transaction();
  const intent = {
    id: 'success',
    computer_id: 3,
    rental_session_id: 30,
    pairing_id: 'sunshine-3',
    status: RemotePairingStatus.PENDING,
    expires_at: new Date(Date.now() + 60000),
    device_name: 'Moonlight',
    computer: { computer_id: 3, computer_name: 'PC-3' },
    rentalSession: {
      member_id: 30,
      status: db.RentalSession.Status.ACTIVE,
      member: { userInfo: { username: 'player3' } }
    },
    async save() {},
    async update(fields) { Object.assign(this, fields); }
  };
  const eventNames = [];
  const login = t.mock.method(computerSocketService, 'login', () => {});
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-3': { machineId: 'PC-3', localIp: '10.0.0.3' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async (_id, data) => {
    assert.equal(data.pin, '4321');
    return { success: true };
  });
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (name) => eventNames.push(name));
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});

  const result = await pairingManagementService.confirmPairing({
    intentId: 'success',
    memberId: 30,
    pin: ' 4321 '
  });
  assert.equal(result.success, true);
  assert.equal(intent.status, RemotePairingStatus.PAIRED);
  assert.equal(login.mock.callCount(), 1);
  assert.equal(login.mock.calls[0].arguments[1], 'player3');
  assert.ok(eventNames.includes('remote:pairing:completed'));
});

test('[PAIRING-SERVICE-06] confirmPairing reports offline agent and rolls back failed confirmation resources', async (t) => {
  const offlineTx = transaction();
  const offlineIntent = {
    id: 'offline',
    status: RemotePairingStatus.PENDING,
    pairing_id: 'pair-offline',
    computer_id: 1,
    rental_session_id: 10,
    expires_at: new Date(Date.now() + 60000),
    computer: { computer_id: 1, computer_name: 'PC-1' },
    rentalSession: { member_id: 10, status: db.RentalSession.Status.ACTIVE },
    async save() {},
    async update(fields) { Object.assign(this, fields); }
  };
  t.mock.method(db.sequelize, 'transaction', async () => offlineTx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => offlineIntent);
  t.mock.method(machineStore, 'getAll', () => ({}));
  t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  await assert.rejects(
    pairingManagementService.confirmPairing({ intentId: 'offline', memberId: 10, pin: '1234' }),
    (error) => error.statusCode === 503
  );
  assert.equal(offlineIntent.status, RemotePairingStatus.FAILED);

  const failingTx = transaction();
  const failingIntent = {
    ...offlineIntent,
    id: 'sunshine-failure',
    status: RemotePairingStatus.PENDING,
    computer: { computer_id: 1, computer_name: 'PC-1' },
    rentalSession: { member_id: 10, status: db.RentalSession.Status.ACTIVE }
  };
  t.mock.method(db.sequelize, 'transaction', async () => failingTx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => failingIntent);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1' }
  }));
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async () => ({
    success: false,
    error: 'PIN rejected'
  }));
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  await assert.rejects(
    pairingManagementService.confirmPairing({ intentId: 'sunshine-failure', memberId: 10, pin: '1234' }),
    (error) => error.statusCode === 400 && error.message === 'PIN rejected'
  );
  assert.equal(failingIntent.status, RemotePairingStatus.FAILED);
  assert.equal(failingIntent.failure_reason, 'PIN rejected');
});

test('[PAIRING-SERVICE-07] cancelPairingIntent authorizes the linked user and stops detection on its connected machine', async (t) => {
  const intent = {
    id: 'cancel-connected',
    computer_id: 14,
    rental_session_id: 140,
    status: RemotePairingStatus.PENDING,
    rentalSession: { member_id: 40 },
    computer: {
      computer_id: 14,
      computer_name: 'PC-14',
      ip_address: '10.0.0.14'
    },
    async save() {}
  };
  const txUpdates = [];
  const events = [];
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(db.Member, 'findByPk', async () => ({ user_id: 99 }));
  t.mock.method(db.RentalSession, 'update', async (...args) => txUpdates.push(args));
  t.mock.method(db.Computer, 'update', async (...args) => txUpdates.push(args));
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-14': { machineId: 'PC-14', localIp: '10.0.0.14' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  const stop = t.mock.method(computerSocketService, 'stopPairingDetection', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  const result = await pairingManagementService.cancelPairingIntent({
    intentId: intent.id,
    memberId: 99,
    role: 'MEMBER'
  });
  assert.equal(result.success, true);
  assert.equal(intent.status, RemotePairingStatus.CANCELLED);
  assert.equal(stop.mock.callCount(), 1);
  assert.equal(stop.mock.calls[0].arguments[0], 'PC-14');
  assert.equal(txUpdates.length, 2);
  assert.ok(events.some(([name]) => name === 'remote:pairing:cancelled'));
});

test('[PAIRING-SERVICE-08] cancelPairingIntent rejects missing and unauthorized intents', async (t) => {
  await assert.rejects(
    pairingManagementService.cancelPairingIntent({}),
    (error) => error.statusCode === 400
  );

  t.mock.method(db.RemotePairing, 'findByPk', async () => null);
  await assert.rejects(
    pairingManagementService.cancelPairingIntent({
      intentId: 'missing',
      memberId: 1,
      role: 'MEMBER'
    }),
    (error) => error.statusCode === 404
  );

  t.mock.method(db.RemotePairing, 'findByPk', async () => ({
    id: 'foreign',
    status: RemotePairingStatus.PENDING,
    rentalSession: { member_id: 2 }
  }));
  t.mock.method(db.Member, 'findByPk', async () => null);
  await assert.rejects(
    pairingManagementService.cancelPairingIntent({
      intentId: 'foreign',
      memberId: 1,
      role: 'MEMBER'
    }),
    (error) => error.statusCode === 403
  );
});

test('[PAIRING-SERVICE-09] findConnectedMachine normalizes addresses and handles missing or unmatched machines', (t) => {
  let machines = [];
  t.mock.method(machineStore, 'getAll', () => machines);

  assert.equal(pairingManagementService.findConnectedMachine(null), null);
  assert.equal(pairingManagementService.findConnectedMachine({
    computer_id: 1,
    ip_address: null,
    mac_address: null
  }), null);

  machines = null;
  assert.equal(pairingManagementService.findConnectedMachine({ computer_id: 1 }), null);

  machines = [{ machineId: 'other', localIp: '10.0.0.99', macAddress: 'AA:BB:CC:DD:EE:99' }];
  assert.equal(pairingManagementService.findConnectedMachine({
    computer_id: 1,
    ip_address: '10.0.0.1',
    mac_address: 'AA:BB:CC:DD:EE:01'
  }), null);

  machines = [null, { machineId: 'ip-match', localIp: ' 10.0.0.2 ' }];
  assert.equal(pairingManagementService.findConnectedMachine({
    computer_id: 2,
    ip_address: '::ffff:10.0.0.2'
  }).machineId, 'ip-match');

  machines = [{ machineId: 'mac-match', macAddress: 'aa-bb-cc-dd-ee-03' }];
  assert.equal(pairingManagementService.findConnectedMachine({
    computer_id: 3,
    mac_address: 'AA:BB:CC:DD:EE:03'
  }).machineId, 'mac-match');

  machines = [{ machineId: '4' }];
  assert.equal(pairingManagementService.findConnectedMachine({ computer_id: 4 }).machineId, '4');
  machines = [{ machineId: 'PC-5' }];
  assert.equal(pairingManagementService.findConnectedMachine({ computer_name: 'PC-5' }).machineId, 'PC-5');
});

test('[PAIRING-SERVICE-10] createPairingIntent rejects invalid resources and conflicting sessions with rollback', async (t) => {
  const transactions = [];
  const baseComputer = () => ({
    computer_id: 41,
    computer_name: 'REMOTE-41',
    is_remote_enabled: true,
    async save() { return this; }
  });
  const baseMember = () => ({ member_id: 12, userInfo: { username: 'remote-user' } });
  const scenarios = [
    { computer: null, statusCode: 404 },
    { computer: { ...baseComputer(), is_remote_enabled: false }, statusCode: 400 },
    { member: null, statusCode: 404 },
    { member: { member_id: 12, userInfo: null }, statusCode: 400 },
    { authorization: { allowed: false }, statusCode: 403 },
    {
      rentalSession: { rental_session_id: 80, member_id: 99 },
      statusCode: 409
    },
    {
      rentalSession: { rental_session_id: 80, member_id: 12 },
      intents: [{
        rental_session_id: 81,
        expires_at: new Date(Date.now() + 60000)
      }],
      statusCode: 409
    }
  ];
  let current;

  t.mock.method(db.sequelize, 'transaction', async () => {
    const tx = transaction();
    transactions.push(tx);
    return tx;
  });
  t.mock.method(db.Computer, 'findByPk', async () =>
    current.computer === undefined ? baseComputer() : current.computer);
  t.mock.method(db.Member, 'findByPk', async () =>
    current.member === undefined ? baseMember() : current.member);
  t.mock.method(db.RentalSession, 'findOne', async () => current.rentalSession || null);
  t.mock.method(db.RemotePairing, 'findAll', async () => current.intents || []);
  const authorize = t.mock.method(billingService, 'authorizeLogin', async () =>
    current.authorization || { allowed: true, combo: null });
  t.mock.method(billingService, 'startSession', async () => {
    throw new Error('startSession should not run for rejected requests');
  });

  for (const scenario of scenarios) {
    current = scenario;
    await assert.rejects(
      pairingManagementService.createPairingIntent({ memberId: 12, computerId: 41 }),
      (error) => error.statusCode === scenario.statusCode
    );
  }

  assert.equal(transactions.length, scenarios.length);
  assert.ok(transactions.every((tx) => tx.rolledBack));
  assert.equal(authorize.mock.callCount(), 1);
});

test('[PAIRING-SERVICE-11] createPairingIntent expires stale intents and replaces the same session intent', async (t) => {
  const tx = transaction();
  const computer = {
    computer_id: 42,
    computer_name: 'REMOTE-42',
    ip_address: '10.0.0.42',
    is_remote_enabled: true,
    status: ComputerStatus.LOCKED,
    async save() { this.saved = true; }
  };
  const member = { member_id: 12, userInfo: null };
  const rentalSession = {
    rental_session_id: 88,
    member_id: 12,
    status: db.RentalSession.Status.ACTIVE,
    started_at: new Date('2026-12-02T10:00:00.000Z')
  };
  const oldIntents = [
    {
      rental_session_id: 88,
      expires_at: new Date(Date.now() - 1000),
      async save() { this.saved = true; }
    },
    {
      rental_session_id: '88',
      expires_at: new Date(Date.now() + 60000),
      async save() { this.saved = true; }
    }
  ];
  const events = [];
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.Computer, 'findByPk', async () => computer);
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(db.RentalSession, 'findOne', async () => rentalSession);
  t.mock.method(db.RemotePairing, 'findAll', async () => oldIntents);
  const create = t.mock.method(db.RemotePairing, 'create', async (data) => ({
    id: 'fresh-42',
    created_at: new Date(),
    ...data
  }));
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'getAll', () => ({}));
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', (payload) => events.push(payload));
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  const result = await pairingManagementService.createPairingIntent({
    memberId: 12,
    computerId: 42,
    timeoutSeconds: 30
  });

  assert.equal(tx.committed, true);
  assert.equal(oldIntents[0].status, RemotePairingStatus.EXPIRED);
  assert.equal(oldIntents[0].failure_reason, 'Hết hạn thời gian ghép nối');
  assert.equal(oldIntents[1].status, RemotePairingStatus.CANCELLED);
  assert.equal(oldIntents[1].failure_reason, 'Thay thế bởi yêu cầu ghép nối mới');
  assert.equal(oldIntents.every((intent) => intent.saved), true);
  assert.equal(create.mock.callCount(), 1);
  assert.equal(create.mock.calls[0].arguments[0].rental_session_id, 88);
  assert.equal(result.intent.ipAddress, '10.0.0.42');
  assert.equal(result.computer.computerId, 42);
  assert.equal(events.find((event) => !Array.isArray(event)).currentUser, null);
  assert.equal(events.at(-1)[0], 'remote:pairing:started');
});

test('[PAIRING-SERVICE-12] getPairingStatus validates the ID and allows staff to view non-expired intents', async (t) => {
  let findCalls = 0;
  const intent = pairingIntent({
    id: 'staff-visible',
    status: RemotePairingStatus.PAIRED,
    rentalSession: null,
    computer: { computer_id: 1, ip_address: '10.0.0.1' }
  });
  t.mock.method(db.RemotePairing, 'findByPk', async () => {
    findCalls++;
    return findCalls === 1 ? null : intent;
  });
  t.mock.method(machineStore, 'getAll', () => ({}));

  await assert.rejects(
    pairingManagementService.getPairingStatus({ memberId: 1, role: 'MEMBER' }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    pairingManagementService.getPairingStatus({ intentId: 'missing', memberId: 1, role: 'ADMIN' }),
    (error) => error.statusCode === 404
  );
  const status = await pairingManagementService.getPairingStatus({
    intentId: intent.id,
    memberId: 1,
    role: 'EMPLOYEE'
  });

  assert.equal(status.status, RemotePairingStatus.PAIRED);
  assert.equal(status.ipAddress, '10.0.0.1');
  assert.equal(status.ipv6, null);
  assert.equal(findCalls, 2);
});

test('[PAIRING-SERVICE-13] handlePairingDetected commits ambiguous matches and returns null after query errors', async (t) => {
  const transactions = [transaction(), transaction(), transaction(), transaction()];
  const uniqueIntent = {
    id: 'unique',
    computer_id: 3,
    rental_session_id: 30,
    expires_at: new Date(Date.now() + 60000),
    status: RemotePairingStatus.PENDING,
    async save() { this.saved = true; }
  };
  const results = [
    [],
    [
      { expires_at: new Date(Date.now() + 60000) },
      { expires_at: new Date(Date.now() + 60000) }
    ],
    [uniqueIntent],
    new Error('pairing lookup failed')
  ];
  let transactionIndex = 0;
  let queryIndex = 0;
  const warnings = t.mock.method(console, 'warn', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  t.mock.method(db.sequelize, 'transaction', async () => transactions[transactionIndex++]);
  t.mock.method(db.RemotePairing, 'findAll', async (options) => {
    assert.equal(Object.hasOwn(options.where, 'computer_id'), false);
    const result = results[queryIndex++];
    if (result instanceof Error) throw result;
    return result;
  });

  assert.equal(await pairingManagementService.handlePairingDetected({
    pairingId: 'pair-with-no-match',
    computerId: 0
  }), null);
  assert.equal(await pairingManagementService.handlePairingDetected({
    pairingId: 'pair-with-ambiguous-match'
  }), null);
  const detectedWithoutDetails = await pairingManagementService.handlePairingDetected({
    pairingId: 'pair-with-empty-details'
  });
  assert.equal(detectedWithoutDetails, uniqueIntent);
  assert.equal(uniqueIntent.device_name, null);
  assert.equal(uniqueIntent.device_address, null);
  assert.equal(await pairingManagementService.handlePairingDetected({
    pairingId: 'pair-with-query-error'
  }), null);

  assert.equal(transactions[0].committed, true);
  assert.equal(transactions[1].committed, true);
  assert.equal(transactions[2].committed, true);
  assert.equal(transactions[3].rolledBack, true);
  assert.equal(warnings.mock.callCount(), 2);
  assert.equal(errors.mock.callCount(), 1);
});

test('[PAIRING-SERVICE-14] confirmPairing rejects invalid PINs and invalid intent states with rollback', async (t) => {
  const cases = [
    { intent: null, statusCode: 404 },
    { intent: pairingIntent({ rentalSession: { member_id: 99, status: db.RentalSession.Status.ACTIVE } }), statusCode: 403 },
    { intent: pairingIntent({ rentalSession: { member_id: 10, status: db.RentalSession.Status.ENDED } }), statusCode: 400 },
    { intent: pairingIntent({ status: RemotePairingStatus.PAIRED }), statusCode: 400 },
    { intent: pairingIntent({ status: RemotePairingStatus.CANCELLED }), statusCode: 400 },
    { intent: pairingIntent({ expires_at: new Date(Date.now() - 1000) }), statusCode: 400, expires: true },
    { intent: pairingIntent({ status: RemotePairingStatus.CONFIRMING }), statusCode: 409 },
    { intent: pairingIntent({ pairing_id: null }), statusCode: 400 }
  ];
  const transactions = [];
  let current;
  t.mock.method(db.sequelize, 'transaction', async () => {
    const tx = transaction();
    transactions.push(tx);
    return tx;
  });
  t.mock.method(db.RemotePairing, 'findByPk', async () => current);

  await assert.rejects(
    pairingManagementService.confirmPairing({ intentId: 'intent-1', pin: '12' }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    pairingManagementService.confirmPairing({ intentId: 'intent-1' }),
    (error) => error.statusCode === 400
  );
  await assert.rejects(
    pairingManagementService.confirmPairing({ intentId: '', pin: '1234' }),
    (error) => error.statusCode === 400
  );
  assert.equal(transactions.length, 0);

  for (const scenario of cases) {
    current = scenario.intent;
    await assert.rejects(
      pairingManagementService.confirmPairing({
        intentId: 'intent-1',
        memberId: 10,
        pin: '1234'
      }),
      (error) => error.statusCode === scenario.statusCode
    );
  }

  assert.equal(transactions.length, cases.length);
  assert.ok(transactions.every((tx) => tx.rolledBack));
  assert.equal(cases.find((scenario) => scenario.expires).intent.status, RemotePairingStatus.EXPIRED);
});

test('[PAIRING-SERVICE-15] confirmPairing falls back to member lookup and tolerates auto-login errors', async (t) => {
  const transactions = [transaction(), transaction()];
  const firstIntent = pairingIntent({
    id: 'fallback-login',
    rentalSession: {
      member_id: 10,
      status: db.RentalSession.Status.ACTIVE,
      member: { userInfo: null }
    }
  });
  const secondIntent = pairingIntent({
    id: 'no-login-user',
    rentalSession: {
      member_id: null,
      status: db.RentalSession.Status.ACTIVE,
      member: { userInfo: null }
    }
  });
  const intents = [firstIntent, secondIntent];
  const events = [];
  const errors = t.mock.method(console, 'error', () => {});
  const warnings = t.mock.method(console, 'warn', () => {});
  const memberLookup = t.mock.method(db.Member, 'findByPk', async () => ({
    userInfo: { username: 'resolved-user' }
  }));
  const login = t.mock.method(computerSocketService, 'login', () => {
    throw new Error('agent login unavailable');
  });
  let txIndex = 0;
  t.mock.method(db.sequelize, 'transaction', async () => transactions[txIndex++]);
  t.mock.method(db.RemotePairing, 'findByPk', async () => intents.shift());
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1', localIp: '10.0.0.1' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async () => ({ success: true }));
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});

  const fallbackResult = await pairingManagementService.confirmPairing({
    intentId: firstIntent.id,
    memberId: 10,
    pin: '1234'
  });
  const noUserResult = await pairingManagementService.confirmPairing({
    intentId: secondIntent.id,
    memberId: 10,
    pin: '1234',
    role: 'ADMIN'
  });

  assert.equal(fallbackResult.success, true);
  assert.equal(noUserResult.success, true);
  assert.equal(firstIntent.status, RemotePairingStatus.PAIRED);
  assert.equal(secondIntent.status, RemotePairingStatus.PAIRED);
  assert.deepEqual(memberLookup.mock.calls[0].arguments.slice(0, 1), [10]);
  assert.deepEqual(login.mock.calls[0].arguments, ['PC-1', 'resolved-user', true]);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(warnings.mock.callCount(), 1);
  assert.ok(events.some(([name]) => name === 'remote:pairing:completed'));
  assert.ok(transactions.every((tx) => tx.committed));
});

test('[PAIRING-SERVICE-16] confirmPairing preserves Sunshine errors when local resource rollback also fails', async (t) => {
  const tx = transaction();
  const intent = pairingIntent({
    id: 'sunshine-throws',
    computer: {
      computer_id: 1,
      computer_name: 'PC-1',
      ip_address: '10.0.0.1'
    }
  });
  const events = [];
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1' }
  }));
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async () => {
    throw new Error('Sunshine timed out');
  });
  t.mock.method(db.RentalSession, 'update', async () => {
    throw new Error('database unavailable during rollback');
  });
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  await assert.rejects(
    pairingManagementService.confirmPairing({
      intentId: intent.id,
      memberId: 10,
      pin: '1234'
    }),
    (error) => error.message === 'Sunshine timed out' && error.statusCode === 500
  );

  assert.equal(tx.committed, true);
  assert.equal(intent.status, RemotePairingStatus.FAILED);
  assert.equal(intent.failure_reason, 'Sunshine timed out');
  assert.ok(events.some(([name, payload]) =>
    name === 'remote:pairing:failed' && payload.reason === 'Sunshine timed out'));
});

test('[PAIRING-SERVICE-17] confirmPairing uses the default failure reason when Sunshine returns no error', async (t) => {
  const tx = transaction();
  const intent = pairingIntent({ id: 'sunshine-no-error' });
  const events = [];
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1' }
  }));
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async () => ({ success: false }));
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  await assert.rejects(
    pairingManagementService.confirmPairing({
      intentId: intent.id,
      memberId: 10,
      pin: '1234'
    }),
    (error) => error.statusCode === 400 && error.message === 'Xác nhận mã PIN với Sunshine thất bại.'
  );

  assert.equal(tx.committed, true);
  assert.equal(intent.status, RemotePairingStatus.FAILED);
  assert.equal(intent.failure_reason, 'Xác nhận mã PIN với Sunshine thất bại.');
  assert.ok(events.some(([name, payload]) =>
    name === 'remote:pairing:failed' && payload.reason === 'Xác nhận mã PIN với Sunshine thất bại.'));
});

test('[PAIRING-SERVICE-18] confirmPairing reports a fallback message for errors without a message', async (t) => {
  const tx = transaction();
  const intent = pairingIntent({ id: 'sunshine-empty-error' });
  const events = [];
  const fallbackMessage = 'Lỗi giao tiếp với máy trạm khi xác nhận PIN.';
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RemotePairing, 'findByPk', async () => intent);
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1' }
  }));
  t.mock.method(computerSocketService, 'confirmSunshinePairing', async () => {
    throw new Error('');
  });
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  await assert.rejects(
    pairingManagementService.confirmPairing({
      intentId: intent.id,
      memberId: 10,
      pin: '1234'
    }),
    (error) => error.statusCode === 500
  );

  assert.equal(intent.status, RemotePairingStatus.FAILED);
  assert.equal(intent.failure_reason, fallbackMessage);
  assert.ok(events.some(([name, payload]) =>
    name === 'remote:pairing:failed' && payload.reason === fallbackMessage));
});

test('[PAIRING-SERVICE-19] cancelPairingIntent logs out a paired remote session and leaves already-cancelled intents unchanged', async (t) => {
  const paired = pairingIntent({
    id: 'paired-cancel',
    status: RemotePairingStatus.PAIRED,
    rentalSession: { member_id: 40 },
    computer: {
      computer_id: 1,
      computer_name: 'PC-1',
      ip_address: '10.0.0.1'
    }
  });
  const pairedWithoutOwnerOrComputer = pairingIntent({
    id: 'paired-no-owner',
    status: RemotePairingStatus.PAIRED,
    rentalSession: null,
    computer: null
  });
  const alreadyCancelled = pairingIntent({
    id: 'already-cancelled',
    status: RemotePairingStatus.CANCELLED
  });
  const intents = [paired, pairedWithoutOwnerOrComputer, alreadyCancelled];
  const updates = [];
  const ended = [];
  const events = [];
  const logout = t.mock.method(computerSocketService, 'logout', () => {});
  const emitEnded = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', (...args) => ended.push(args));
  t.mock.method(db.RemotePairing, 'findByPk', async () => intents.shift());
  t.mock.method(db.Member, 'findByPk', async () => ({ user_id: 0, member_id: 99 }));
  t.mock.method(db.RentalSession, 'update', async (...args) => updates.push(args));
  t.mock.method(db.Computer, 'update', async (...args) => updates.push(args));
  t.mock.method(machineStore, 'getAll', () => ({
    'PC-1': { machineId: 'PC-1', localIp: '10.0.0.1' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => events.push(args));

  const pairedResult = await pairingManagementService.cancelPairingIntent({
    intentId: paired.id,
    memberId: 99,
    role: 'MEMBER'
  });
  const pairedWithoutOwnerResult = await pairingManagementService.cancelPairingIntent({
    intentId: pairedWithoutOwnerOrComputer.id,
    memberId: 77,
    role: 'ADMIN'
  });
  const cancelledResult = await pairingManagementService.cancelPairingIntent({
    intentId: alreadyCancelled.id,
    memberId: 1,
    role: 'ADMIN'
  });

  assert.equal(pairedResult.success, true);
  assert.equal(paired.status, RemotePairingStatus.CANCELLED);
  assert.equal(paired.failure_reason, 'Người dùng đã hủy phiên thuê từ xa');
  assert.equal(pairedWithoutOwnerResult.success, true);
  assert.equal(cancelledResult.success, true);
  assert.equal(alreadyCancelled.saved, undefined);
  assert.equal(updates.length, 4);
  assert.deepEqual(logout.mock.calls[0].arguments, ['PC-1']);
  assert.deepEqual(emitEnded.mock.calls[0].arguments, [40, {
    rentalSessionId: paired.rental_session_id,
    computerId: paired.computer_id,
    computerName: 'PC-1',
    status: db.RentalSession.Status.LOGGED_OUT,
    reason: 'REMOTE_CANCELLED'
  }]);
  assert.deepEqual(emitEnded.mock.calls[1].arguments, [77, {
    rentalSessionId: pairedWithoutOwnerOrComputer.rental_session_id,
    computerId: pairedWithoutOwnerOrComputer.computer_id,
    computerName: null,
    status: db.RentalSession.Status.LOGGED_OUT,
    reason: 'REMOTE_CANCELLED'
  }]);
  assert.equal(emitEnded.mock.callCount(), 2);
  assert.equal(events.length, 2);
});
