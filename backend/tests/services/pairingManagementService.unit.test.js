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

test('pairing status helpers skip absent identifiers and keep zero total amount', async (t) => {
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

  assert.equal(updates.length, 3);
  assert.equal(updates[0][0].total_amount, undefined);
  assert.equal(updates[1][0].total_amount, 0);
  assert.equal(events[0][1], ComputerStatus.LOCKED);
  assert.equal(events[1].currentUser, 'alice');
});

test('createPairingIntent rejects missing inputs and authorizes a fresh remote rental', async (t) => {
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

test('getPairingStatus checks ownership, returns connected IP, and expires stale pending intent', async (t) => {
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

test('handlePairingDetected ignores invalid input, expires candidates, and truncates device details', async (t) => {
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

test('confirmPairing marks success and auto-logs in the connected member', async (t) => {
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

test('confirmPairing reports offline agent and rolls back failed confirmation resources', async (t) => {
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

test('cancelPairingIntent authorizes the linked user and stops detection on its connected machine', async (t) => {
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

test('cancelPairingIntent rejects missing and unauthorized intents', async (t) => {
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
