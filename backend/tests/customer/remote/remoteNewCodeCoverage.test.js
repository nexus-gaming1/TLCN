const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const EventEmitter = require('node:events');

const db = require('../../../src/models');
const billingService = require('../../../src/services/billingService');
const computerSocketService = require('../../../src/services/computerSocketService');
const pairingManagementService = require('../../../src/services/pairingManagementService');
const computerService = require('../../../src/services/computerService');
const computerController = require('../../../src/controllers/computerController');
const computerRoutes = require('../../../src/routes/computerRoutes');
const machineStore = require('../../../src/stores/machineStore');
const registerMachineSocket = require('../../../src/sockets/machineSocket');
const { generateAccessToken } = require('../../../src/utils/jwt');
const { ComputerStatus, RemotePairingStatus } = require('../../../src/constants/enums');

function createMockTransaction() {
  return {
    LOCK: { UPDATE: 'UPDATE' },
    committed: false,
    rolledBack: false,
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; }
  };
}

// ============================================================================
// 1. ComputerService.getRemoteComputers (ipv6, localIp & error branches)
// ============================================================================
test('[NEW-CODE-01] [ComputerService] getRemoteComputers maps localIp and ipv6 from machineStore', async (t) => {
  const prevModels = computerService.models;
  computerService.models = {
    Computer: {
      async findAll() {
        return [
          {
            computer_id: 1,
            computer_name: 'CLOUD-01',
            ip_address: '10.0.0.1',
            status: 'ONLINE',
            toJSON() {
              return { computer_id: 1, computer_name: 'CLOUD-01', ip_address: '10.0.0.1', status: 'ONLINE' };
            }
          },
          {
            computer_id: 2,
            computer_name: 'CLOUD-02',
            ip_address: '10.0.0.2',
            status: 'ONLINE'
          }
        ];
      }
    },
    ComputerZone: {},
    PricingPlan: {},
    HardwareProfile: {}
  };

  t.mock.method(machineStore, 'get', (name) => (
    name === 'CLOUD-01' ? { machineId: 'CLOUD-01', localIp: '192.168.1.10', ipv6: '2001:db8::1' } : null
  ));
  t.mock.method(machineStore, 'getAll', () => ({
    '2': { machineId: '2', localIp: '10.0.0.2', ipv6: '2001:db8::2' }
  }));

  try {
    const list = await computerService.getRemoteComputers();
    assert.equal(list.length, 2);
    assert.equal(list[0].localIp, '192.168.1.10');
    assert.equal(list[0].ipv6, '2001:db8::1');
    assert.equal(list[1].localIp, '10.0.0.2');
    assert.equal(list[1].ipv6, '2001:db8::2');
  } finally {
    computerService.models = prevModels;
  }
});

test('[NEW-CODE-02] [ComputerService] getRemoteComputers propagates DB errors with 500', async () => {
  const prevModels = computerService.models;
  computerService.models = {
    Computer: {
      async findAll() {
        throw new Error('DB query failed');
      }
    }
  };
  try {
    await assert.rejects(
      () => computerService.getRemoteComputers(),
      (err) => err.statusCode === 500 && err.message === 'DB query failed'
    );
  } finally {
    computerService.models = prevModels;
  }
});

// ============================================================================
// 2. MachineStore (ipv6 in register and updateHeartbeat)
// ============================================================================
test('[NEW-CODE-03] [MachineStore] register and updateHeartbeat store and update ipv6', () => {
  const registered = machineStore.register('sock-ipv6-1', {
    machineId: 'TEST-IPV6-PC',
    localIp: '10.10.10.10',
    ipv6: 'fe80::1',
    status: 'ONLINE'
  });
  assert.equal(registered.ipv6, 'fe80::1');

  const updated = machineStore.updateHeartbeat('sock-ipv6-1', {
    machineId: 'TEST-IPV6-PC',
    ipv6: '2001:db8::99',
    status: 'ONLINE'
  });
  assert.equal(updated.ipv6, '2001:db8::99');

  const cleared = machineStore.updateHeartbeat('sock-ipv6-1', {
    machineId: 'TEST-IPV6-PC',
    ipv6: '',
    status: 'ONLINE'
  });
  assert.equal(cleared.ipv6, null);

  // Cleanup test entry
  machineStore.machines.delete('TEST-IPV6-PC');
  machineStore.socketMap.delete('sock-ipv6-1');
});

// ============================================================================
// 3. ComputerSocketService (login isRemote, broadcastMachineStatus/Update, emitCustomerSessionEnded)
// ============================================================================
test('[NEW-CODE-04] [ComputerSocketService] emits remote login, machine broadcasts, and customer session ended', () => {
  const emitted = [];
  const prevIo = computerSocketService.io;

  const mockIo = {
    to(room) {
      return {
        emit(event, payload) {
          emitted.push({ room, event, payload });
        }
      };
    },
    emit(event, payload) {
      emitted.push({ room: null, event, payload });
    }
  };

  try {
    computerSocketService.init(null);
    // Safe no-ops when io is null
    computerSocketService.broadcastMachineStatus(1, 'ONLINE');
    computerSocketService.broadcastMachineUpdate({ computerId: 1 });
    computerSocketService.emitCustomerSessionEnded(10, { reason: 'TEST' });
    assert.equal(emitted.length, 0);

    computerSocketService.init(mockIo);
    computerSocketService.login('PC-01', 'alice', true);
    computerSocketService.broadcastMachineStatus(1, 'LOCKED');
    computerSocketService.broadcastMachineUpdate({ computerId: 1, status: 'LOCKED' });
    computerSocketService.emitCustomerSessionEnded(10, { reason: 'USER_LOGOUT' });

    assert.equal(emitted.length, 4);
    assert.deepEqual(emitted[0], {
      room: 'machine:PC-01',
      event: 'session:login',
      payload: { command: 'LOGIN', username: 'alice', isRemote: true }
    });
    assert.deepEqual(emitted[1], {
      room: null,
      event: 'machine:status',
      payload: { computerId: 1, status: 'LOCKED' }
    });
    assert.deepEqual(emitted[2], {
      room: null,
      event: 'machine:updated',
      payload: { computerId: 1, status: 'LOCKED' }
    });
    assert.equal(emitted[3].room, 'customer:10');
    assert.equal(emitted[3].event, 'rental:session_ended');
    assert.equal(emitted[3].payload.memberId, 10);
    assert.equal(emitted[3].payload.reason, 'USER_LOGOUT');
  } finally {
    computerSocketService.init(prevIo);
  }
});

// ============================================================================
// 4. BillingService edge branches (ComboTime, invalid IDs, PENDING pairing, error fallback)
// ============================================================================
test('[NEW-CODE-05] [BillingService] getMemberActiveSession handles invalid ID, active comboTime, and pricing fallback', async (t) => {
  const invalid = await billingService.getMemberActiveSession('abc');
  assert.deepEqual(invalid, { hasActiveSession: false, session: null });

  const futureEnd = new Date(Date.now() + 30 * 60000);
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 101,
    computer_id: 9,
    member_id: 20,
    status: 'ACTIVE',
    billing_mode: 'COMBO',
    started_at: new Date(),
    computer: {
      computer_id: 9,
      computer_name: 'VIP-09',
      status: ComputerStatus.IN_USE,
      ComputerZone: null
    },
    comboTime: { end_time: futureEnd },
    member: { real_balance: 5000, bonus_balance: 2000 },
    remotePairings: []
  }));
  t.mock.method(billingService, 'findPricingPlan', async () => {
    throw new Error('No plan');
  });

  const res = await billingService.getMemberActiveSession(20);
  assert.equal(res.hasActiveSession, true);
  assert.equal(res.session.has_active_combo, true);
  assert.equal(res.session.hourly_rate, null);
  assert.ok(res.session.remaining_minutes >= 29 && res.session.remaining_minutes <= 31);
});

test('[NEW-CODE-06] [BillingService] logoutMemberActiveSession handles 401, 404, 409 and PENDING pairing socket errors', async (t) => {
  await assert.rejects(
    () => billingService.logoutMemberActiveSession(null),
    (err) => err.statusCode === 401
  );

  const tx1 = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx1);
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  await assert.rejects(
    () => billingService.logoutMemberActiveSession(10),
    (err) => err.statusCode === 404
  );
  assert.equal(tx1.rolledBack, true);

  const tx2 = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx2);
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 88,
    member_id: 10,
    status: 'LOGGED_OUT'
  }));
  await assert.rejects(
    () => billingService.logoutMemberActiveSession(10, 88),
    (err) => err.statusCode === 409
  );
  assert.equal(tx2.rolledBack, true);

  // PENDING pairing + socket throwing error should be caught gracefully
  const tx3 = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx3);
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 89,
    computer_id: 5,
    member_id: 10,
    status: 'ACTIVE',
    computer: {
      computer_id: 5,
      computer_name: 'PC-05',
      status: ComputerStatus.LOCKED,
      async save() { return this; }
    },
    async save() { return this; }
  }));
  t.mock.method(db.RemotePairing, 'findAll', async () => [
    { id: 'pending-1', status: RemotePairingStatus.PENDING }
  ]);
  t.mock.method(db.RemotePairing, 'update', async () => [1]);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(machineStore, 'getAll', () => ({}));
  t.mock.method(computerSocketService, 'logout', () => { throw new Error('Socket not init'); });
  t.mock.method(computerSocketService, 'stopPairingDetection', () => { throw new Error('Socket not init'); });
  t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  const result = await billingService.logoutMemberActiveSession(10);
  assert.equal(tx3.committed, true);
  assert.equal(result.success, true);
});

// ============================================================================
// 5. ComputerController & Routes (/my-session & /my-session/logout)
// ============================================================================
test('[NEW-CODE-07] [ComputerController & Routes] /my-session and /my-session/logout enforce auth and return JSON', async (t) => {
  t.mock.method(billingService, 'getMemberActiveSession', async (memberId) => ({
    hasActiveSession: true,
    session: { rental_session_id: 12, member_id: memberId, computer_name: 'PC-12' }
  }));
  t.mock.method(billingService, 'logoutMemberActiveSession', async (memberId, sessionId) => ({
    success: true,
    rental_session_id: sessionId || 12,
    member_id: memberId,
    status: 'LOGGED_OUT',
    message: 'Đã kết thúc phiên thuê máy thành công.'
  }));

  const app = express();
  app.use(express.json());
  app.use('/api/computers', computerRoutes);
  app.use((err, _req, res, _next) => {
    res.status(err.statusCode || 500).json({ status: 'error', message: err.message });
  });

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/computers`;

  try {
    // 401 when missing token
    const unauthRes = await fetch(`${baseUrl}/my-session`);
    assert.equal(unauthRes.status, 401);

    const token = generateAccessToken({ user_id: 42, username: 'member42', role: 'MEMBER' });
    const getRes = await fetch(`${baseUrl}/my-session`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(getRes.status, 200);
    const getBody = await getRes.json();
    assert.equal(getBody.data.hasActiveSession, true);
    assert.equal(getBody.data.session.computer_name, 'PC-12');

    const postRes = await fetch(`${baseUrl}/my-session/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ rental_session_id: 12 })
    });
    assert.equal(postRes.status, 200);
    const postBody = await postRes.json();
    assert.equal(postBody.data.success, true);
    assert.equal(postBody.data.status, 'LOGGED_OUT');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('[NEW-CODE-08] [ComputerController] getMyActiveSession & logoutMyActiveSession forward errors to next()', async (t) => {
  t.mock.method(billingService, 'getMemberActiveSession', async () => {
    throw new Error('Service failure');
  });
  t.mock.method(billingService, 'logoutMemberActiveSession', async () => {
    const err = new Error('Forbidden');
    err.statusCode = 403;
    throw err;
  });

  let nextErr1 = null;
  await computerController.getMyActiveSession({ user: { user_id: 1 } }, {}, (e) => { nextErr1 = e; });
  assert.equal(nextErr1.message, 'Service failure');

  let nextErr2 = null;
  await computerController.logoutMyActiveSession({ user: { user_id: 1 }, body: {} }, {}, (e) => { nextErr2 = e; });
  assert.equal(nextErr2.statusCode, 403);
});

// ============================================================================
// 6. PairingManagementService (syncComputerStatus, endRentalSession, rollback, cancelPairingIntent PAIRED)
// ============================================================================
test('[NEW-CODE-09] [PairingManagementService] cancelPairingIntent on PAIRED intent logs out machine & emits session_ended', async (t) => {
  const mockIntent = {
    id: 'intent-paired-99',
    computer_id: 7,
    rental_session_id: 700,
    status: RemotePairingStatus.PAIRED,
    rentalSession: { member_id: 33 },
    computer: { computer_id: 7, computer_name: 'CLOUD-07', ip_address: '10.0.0.7', mac_address: 'AA:BB:CC:DD:EE:07' },
    async save() { return this; }
  };

  t.mock.method(db.RemotePairing, 'findByPk', async () => mockIntent);
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.Computer, 'update', async () => [1]);
  t.mock.method(machineStore, 'getAll', () => ({
    'CLOUD-07': { machineId: 'CLOUD-07', localIp: '10.0.0.7', macAddress: 'AA:BB:CC:DD:EE:07' }
  }));
  t.mock.method(machineStore, 'updateStatus', () => {});

  const logoutMock = t.mock.method(computerSocketService, 'logout', () => {});
  const broadcastPairingMock = t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const broadcastUpdateMock = t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  const res = await pairingManagementService.cancelPairingIntent({
    intentId: 'intent-paired-99',
    memberId: 33,
    role: 'MEMBER'
  });

  assert.equal(res.success, true);
  assert.equal(mockIntent.status, RemotePairingStatus.CANCELLED);
  assert.equal(logoutMock.mock.callCount(), 1);
  assert.equal(broadcastPairingMock.mock.callCount(), 1);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
  assert.equal(broadcastUpdateMock.mock.callCount(), 1);
  assert.equal(emitEndedMock.mock.callCount(), 1);
});

// ============================================================================
// 7. MachineSocket (registerMachineSocket: machine:register, machine:heartbeat, logout:ack)
// ============================================================================
test('[NEW-CODE-10] [MachineSocket] handles register, heartbeat ipv6, and logout:ack with session_ended', async (t) => {
  const io = new EventEmitter();
  const mockSocket = new EventEmitter();
  mockSocket.id = 'sock-machine-1';
  mockSocket.join = () => {};

  const computerObj = {
    computer_id: 15,
    computer_name: 'PC-15',
    ip_address: '10.0.0.15',
    mac_address: 'AA:BB:CC:DD:EE:15',
    status: ComputerStatus.IN_USE,
    async save() { return this; }
  };

  t.mock.method(db.Computer, 'findOne', async () => computerObj);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 901,
    member_id: 44,
    started_at: new Date(),
    member: { userInfo: { username: 'player44' } }
  }));
  t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.RemotePairing, 'findAll', async () => [{ id: 'rp-1', rental_session_id: 901 }]);
  t.mock.method(db.RemotePairing, 'update', async () => [1]);
  t.mock.method(db.User, 'findOne', async () => ({ user_id: 44, memberProfile: { member_id: 44 } }));

  const broadcastPairingMock = t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  registerMachineSocket(io);
  io.emit('connection', mockSocket);

  // Trigger register
  for (const listener of mockSocket.listeners('register')) {
    await listener({
      machineId: 'PC-15',
      localIp: '10.0.0.15',
      ipv6: '2001:db8::15',
      macAddress: 'AA:BB:CC:DD:EE:15',
      status: ComputerStatus.IN_USE
    });
  }

  // Trigger heartbeat with ipv6
  for (const listener of mockSocket.listeners('heartbeat')) {
    await listener({
      machineId: 'PC-15',
      ipv6: '2001:db8::15b',
      status: ComputerStatus.IN_USE
    });
  }

  // Trigger logout:ack
  for (const listener of mockSocket.listeners('logout:ack')) {
    await listener({
      machineId: 'PC-15',
      success: true,
      username: 'player44'
    });
  }

  assert.equal(broadcastPairingMock.mock.callCount(), 1);
  assert.equal(emitEndedMock.mock.callCount(), 1);
  assert.equal(computerObj.status, ComputerStatus.ONLINE);

  // Cleanup machineStore
  machineStore.machines.delete('PC-15');
  machineStore.socketMap.delete('sock-machine-1');
});

test('[NEW-CODE-11] [BillingService] billSession emits customer session ended when balance is insufficient', async (t) => {
  const tx = createMockTransaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx);

  const mockComputer = {
    computer_id: 3,
    computer_name: 'PC-03',
    status: ComputerStatus.IN_USE,
    ComputerZone: { zone_id: 1 },
    async save() { return this; }
  };

  const pastTime = new Date(Date.now() - 120000);
  const mockSession = {
    rental_session_id: 303,
    computer_id: 3,
    member_id: 19,
    status: 'ACTIVE',
    last_billed_at: pastTime,
    total_amount: 0,
    computer: mockComputer,
    async save() { return this; }
  };

  t.mock.method(db.RentalSession, 'findByPk', async () => mockSession);
  t.mock.method(db.Member, 'findByPk', async () => ({
    member_id: 19,
    real_balance: 0,
    bonus_balance: 0,
    async save() { return this; }
  }));
  t.mock.method(billingService, 'getActiveCombo', async () => null);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 12000 }));

  const logoutMock = t.mock.method(computerSocketService, 'logout', () => {});
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const broadcastUpdateMock = t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  const res = await billingService.billSession(303, new Date());

  assert.equal(tx.committed, true);
  assert.equal(res.ended, true);
  assert.equal(mockComputer.status, ComputerStatus.ONLINE);
  assert.equal(logoutMock.mock.callCount(), 1);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
  assert.equal(broadcastUpdateMock.mock.callCount(), 1);
  assert.equal(emitEndedMock.mock.callCount(), 1);
});
