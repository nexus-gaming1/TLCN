const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const machineStore = require('../../src/stores/machineStore');
const billingService = require('../../src/services/billingService');
const computerSocketService = require('../../src/services/computerSocketService');
const registerMachineSocket = require('../../src/sockets/machineSocket');
const { ComputerStatus, RemotePairingStatus } = require('../../src/constants/enums');

function fakeIo() {
  const handlers = new Map();
  const emitted = [];
  return {
    handlers,
    emitted,
    on(event, handler) { handlers.set(event, handler); },
    emit(event, payload) { emitted.push({ event, payload }); },
    to() { return { emit() {} }; },
    connect(socket) { handlers.get('connection')(socket); }
  };
}

function fakeSocket(id = 'sock-1') {
  const handlers = new Map();
  const emitted = [];
  const joined = [];
  return {
    id,
    handlers,
    emitted,
    joined,
    on(event, handler) { handlers.set(event, handler); },
    emit(event, payload) { emitted.push({ event, payload }); },
    join(room) { joined.push(room); },
    async trigger(event, ...args) {
      const handler = handlers.get(event);
      assert.equal(typeof handler, 'function', `Missing handler for ${event}`);
      return handler(...args);
    }
  };
}

function setupSocketTest(t) {
  const intervals = [];
  t.mock.method(global, 'setInterval', (callback, delay) => {
    const interval = { callback, delay, unref() {} };
    intervals.push(interval);
    return interval;
  });
  const io = fakeIo();
  registerMachineSocket(io);
  return { io, intervals };
}

function cleanupMachine(machineId) {
  const m = machineStore.machines.get(machineId);
  if (m?.socketId) machineStore.socketMap.delete(m.socketId);
  machineStore.machines.delete(machineId);
}

// ============================================================================
// Kịch bản 1: Máy mất kết nối thực sự (> HEARTBEAT_TIMEOUT_MS)
// ============================================================================
test('[SYNC-01] Real disconnect after heartbeat timeout bills session, closes ACTIVE session, cancels pairings & marks OFFLINE', async (t) => {
  const { io, intervals } = setupSocketTest(t);
  const socket = fakeSocket('sock-real-off');
  io.connect(socket);

  const computer = {
    computer_id: 501,
    computer_name: 'PC-SYNC-01',
    ip_address: '10.0.5.1',
    mac_address: 'AA:BB:CC:DD:05:01',
    status: ComputerStatus.IN_USE,
    async save() { this.saved = true; }
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.Computer, 'findAll', async () => []);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 9001,
    computer_id: 501,
    member_id: 77,
    started_at: new Date('2026-12-08T05:00:00Z'),
    member: { userInfo: { username: 'user77' } }
  }));
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { rental_session_id: 9001, computer_id: 501, member_id: 77 }
  ]);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => {
    sessionUpdates.push(args);
    return [1];
  });
  t.mock.method(db.RemotePairing, 'findAll', async () => [
    { id: 'rp-501', rental_session_id: 9001, status: RemotePairingStatus.PAIRED }
  ]);
  t.mock.method(db.RemotePairing, 'update', async () => [1]);

  const billMock = t.mock.method(billingService, 'billSession', async () => ({ charged: 1000, ended: false }));
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  t.after(() => cleanupMachine('PC-SYNC-01'));

  await socket.trigger('register', {
    machineId: 'PC-SYNC-01',
    localIp: '10.0.5.1',
    macAddress: 'AA:BB:CC:DD:05:01',
    status: ComputerStatus.IN_USE
  });

  // 1. Immediate disconnect must defer OFFLINE & keep session ACTIVE
  await socket.trigger('disconnect', 'transport close');
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdates.length, 0);
  assert.equal(machineStore.get('PC-SYNC-01').connectionState, 'DISCONNECTED');

  // 2. Simulate > 15s passing without reconnect
  const m = machineStore.get('PC-SYNC-01');
  m.lastHeartbeat = new Date(Date.now() - 20000).toISOString();
  m.disconnectedAt = new Date(Date.now() - 20000).toISOString();

  await intervals[0].callback();

  assert.equal(m.status, ComputerStatus.OFFLINE);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(billMock.mock.callCount(), 1);
  assert.equal(sessionUpdates.length, 1);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
  assert.equal(emitEndedMock.mock.callCount(), 1);
  assert.equal(io.emitted.some((e) => e.event === 'machine:updated' && e.payload.status === ComputerStatus.OFFLINE), true);
});

// ============================================================================
// Kịch bản 2: Máy mất kết nối tạm thời rồi reconnect trong grace period
// ============================================================================
test('[SYNC-02] Temporary disconnect followed by reconnect within grace period preserves ACTIVE session', async (t) => {
  const { io, intervals } = setupSocketTest(t);
  const socket1 = fakeSocket('sock-temp-1');
  const socket2 = fakeSocket('sock-temp-2');
  io.connect(socket1);

  const computer = {
    computer_id: 502,
    computer_name: 'PC-SYNC-02',
    ip_address: '10.0.5.2',
    status: ComputerStatus.IN_USE,
    async save() {}
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 9002,
    computer_id: 502,
    member_id: 78,
    started_at: new Date('2026-12-08T05:00:00Z'),
    member: { userInfo: { username: 'user78' } }
  }));
  const sessionUpdateMock = t.mock.method(db.RentalSession, 'update', async () => [0]);
  const billMock = t.mock.method(billingService, 'billSession', async () => ({ charged: 0, ended: false }));

  t.after(() => cleanupMachine('PC-SYNC-02'));

  await socket1.trigger('register', {
    machineId: 'PC-SYNC-02',
    localIp: '10.0.5.2',
    status: ComputerStatus.IN_USE
  });

  // Temporary disconnect
  await socket1.trigger('disconnect', 'ping timeout');
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdateMock.mock.callCount(), 0);

  // Timeout check runs 3s later (still within 15s grace period)
  await intervals[0].callback();
  assert.equal(machineStore.get('PC-SYNC-02').status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdateMock.mock.callCount(), 0);

  // Machine reconnects with new socket
  io.connect(socket2);
  await socket2.trigger('register', {
    machineId: 'PC-SYNC-02',
    localIp: '10.0.5.2',
    status: ComputerStatus.IN_USE
  });

  const restored = machineStore.get('PC-SYNC-02');
  assert.equal(restored.socketId, 'sock-temp-2');
  assert.equal(restored.connectionState, 'CONNECTED');
  assert.equal(restored.disconnectedAt, null);
  assert.equal(restored.memberId, 78);
  assert.equal(billMock.mock.callCount(), 0);
  assert.equal(sessionUpdateMock.mock.callCount(), 0);
});

// ============================================================================
// Kịch bản 3: Backend restart — bảo toàn trong grace period, dọn phiên mồ côi sau timeout
// ============================================================================
test('[SYNC-03] Backend restart preserves sessions during grace period and reconciles orphaned DB sessions after timeout', async (t) => {
  const realDateNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, 'now', () => fakeNow);

  const { io, intervals } = setupSocketTest(t);

  const orphanComputer = {
    computer_id: 503,
    computer_name: 'PC-ORPHAN-503',
    ip_address: '10.0.5.3',
    mac_address: 'AA:BB:CC:DD:05:03',
    status: ComputerStatus.IN_USE,
    async save() { this.saved = true; }
  };

  t.mock.method(db.Computer, 'findAll', async () => [orphanComputer]);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findAll', async () => [
    {
      rental_session_id: 9003,
      computer_id: 503,
      member_id: 79,
      computer: { computer_id: 503, computer_name: 'PC-ORPHAN-503', status: ComputerStatus.OFFLINE }
    }
  ]);
  const sessionUpdateMock = t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const billMock = t.mock.method(billingService, 'billSession', async () => ({ charged: 500, ended: false }));
  const emitEndedMock = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});

  // 1. Within startup grace period (5s < 15s): MUST NOT close orphaned session
  fakeNow += 5000;
  await intervals[0].callback();
  assert.equal(orphanComputer.status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdateMock.mock.callCount(), 0);

  // 2. After startup grace period (> 15s): orphan machine that never reconnected is reconciled
  fakeNow += 15000;
  await intervals[0].callback();

  assert.equal(orphanComputer.status, ComputerStatus.OFFLINE);
  assert.equal(billMock.mock.callCount(), 2); // 1 from nonOfflineComputer + 1 from orphaned activeSession on OFFLINE computer
  assert.equal(sessionUpdateMock.mock.callCount(), 2);
  assert.equal(emitEndedMock.mock.callCount(), 2);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
  assert.equal(io.emitted.some((e) => e.event === 'machine:updated' && e.payload.computerId === 503), true);
  void realDateNow;
});

// ============================================================================
// Kịch bản 4: Socket reconnect liên tục & late disconnect từ socket cũ
// ============================================================================
test('[SYNC-04] Rapid reconnect flaps and stale socket disconnect do not close session or double-bill', async (t) => {
  const { io } = setupSocketTest(t);
  const s1 = fakeSocket('flap-1');
  const s2 = fakeSocket('flap-2');
  const s3 = fakeSocket('flap-3');
  io.connect(s1);

  const computer = {
    computer_id: 504,
    computer_name: 'PC-FLAP-04',
    ip_address: '10.0.5.4',
    status: ComputerStatus.IN_USE,
    async save() {}
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 9004,
    computer_id: 504,
    member_id: 80,
    started_at: new Date(),
    member: { userInfo: { username: 'user80' } }
  }));
  const sessionUpdateMock = t.mock.method(db.RentalSession, 'update', async () => [0]);
  const billMock = t.mock.method(billingService, 'billSession', async () => ({}));

  t.after(() => cleanupMachine('PC-FLAP-04'));

  await s1.trigger('register', { machineId: 'PC-FLAP-04', localIp: '10.0.5.4', status: ComputerStatus.IN_USE });
  io.connect(s2);
  await s2.trigger('register', { machineId: 'PC-FLAP-04', localIp: '10.0.5.4', status: ComputerStatus.IN_USE });

  // Late disconnect from old socket s1 MUST be ignored
  await s1.trigger('disconnect', 'transport close');
  assert.equal(machineStore.get('PC-FLAP-04').socketId, 'flap-2');
  assert.equal(machineStore.get('PC-FLAP-04').connectionState, 'CONNECTED');

  // Rapid disconnect s2 -> reconnect s3
  await s2.trigger('disconnect', 'transport error');
  io.connect(s3);
  await s3.trigger('register', { machineId: 'PC-FLAP-04', localIp: '10.0.5.4', status: ComputerStatus.IN_USE });

  assert.equal(machineStore.get('PC-FLAP-04').socketId, 'flap-3');
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdateMock.mock.callCount(), 0);
  assert.equal(billMock.mock.callCount(), 0);
});

// ============================================================================
// Kịch bản 5: Máy không có RentalSession vẫn chuyển OFFLINE khi mất kết nối thực sự
// ============================================================================
test('[SYNC-05] Idle ONLINE machine without RentalSession transitions to OFFLINE after timeout', async (t) => {
  const { io, intervals } = setupSocketTest(t);
  const socket = fakeSocket('sock-idle-505');
  io.connect(socket);

  const computer = {
    computer_id: 505,
    computer_name: 'PC-IDLE-05',
    ip_address: '10.0.5.5',
    status: ComputerStatus.ONLINE,
    async save() { this.saved = true; }
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  const statusLogMock = t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(db.RentalSession, 'findAll', async () => []);
  t.mock.method(db.RentalSession, 'update', async () => [0]);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const broadcastStatusMock = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});

  t.after(() => cleanupMachine('PC-IDLE-05'));

  await socket.trigger('register', {
    machineId: 'PC-IDLE-05',
    localIp: '10.0.5.5',
    status: ComputerStatus.ONLINE
  });

  const m = machineStore.get('PC-IDLE-05');
  m.lastHeartbeat = new Date(Date.now() - 18000).toISOString();

  await intervals[0].callback();

  assert.equal(m.status, ComputerStatus.OFFLINE);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(statusLogMock.mock.callCount(), 1);
  assert.equal(broadcastStatusMock.mock.callCount(), 1);
});

// ============================================================================
// Kịch bản 6: Nhiều sự kiện disconnect / timeout đồng thời (chống xử lý trùng lặp)
// ============================================================================
test('[SYNC-06] Duplicate disconnect events and concurrent timeout ticks do not double-process session close', async (t) => {
  const { io, intervals } = setupSocketTest(t);
  const socket = fakeSocket('sock-dup-506');
  io.connect(socket);

  const computer = {
    computer_id: 506,
    computer_name: 'PC-DUP-06',
    ip_address: '10.0.5.6',
    status: ComputerStatus.IN_USE,
    async save() {}
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => ({
    rental_session_id: 9006,
    computer_id: 506,
    member_id: 81,
    started_at: new Date(),
    member: { userInfo: { username: 'user81' } }
  }));
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { rental_session_id: 9006, computer_id: 506, member_id: 81 }
  ]);
  const sessionUpdateMock = t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);

  let billResolve;
  const billGate = new Promise((r) => { billResolve = r; });
  const billMock = t.mock.method(billingService, 'billSession', async () => {
    await billGate;
    return { charged: 0, ended: false };
  });

  t.after(() => cleanupMachine('PC-DUP-06'));

  await socket.trigger('register', {
    machineId: 'PC-DUP-06',
    localIp: '10.0.5.6',
    status: ComputerStatus.IN_USE
  });

  // Duplicate disconnect calls on same socketId
  await Promise.all([
    socket.trigger('disconnect', 'transport close'),
    socket.trigger('disconnect', 'transport close')
  ]);

  // Simulate timeout and fire two concurrent interval ticks while billSession is in flight
  const m = machineStore.get('PC-DUP-06');
  m.lastHeartbeat = new Date(Date.now() - 20000).toISOString();
  m.disconnectedAt = new Date(Date.now() - 20000).toISOString();

  const tick1 = intervals[0].callback();
  const tick2 = intervals[0].callback();
  billResolve();
  await Promise.all([tick1, tick2]);

  assert.equal(billMock.mock.callCount(), 1);
  assert.equal(sessionUpdateMock.mock.callCount(), 1);
});

// ============================================================================
// Kịch bản 7: Máy kết nối lại sau khi đã bị xác định OFFLINE
// ============================================================================
test('[SYNC-07] Machine reconnecting after being marked OFFLINE clears disconnectedAt and follows register recovery rules', async (t) => {
  const { io, intervals } = setupSocketTest(t);
  const s1 = fakeSocket('sock-rejoin-1');
  const s2 = fakeSocket('sock-rejoin-2');
  io.connect(s1);

  const computer = {
    computer_id: 507,
    computer_name: 'PC-REJOIN-07',
    ip_address: '10.0.5.7',
    status: ComputerStatus.ONLINE,
    async save() {}
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(db.RentalSession, 'findAll', async () => []);
  t.mock.method(db.RentalSession, 'update', async () => [0]);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);

  t.after(() => cleanupMachine('PC-REJOIN-07'));

  await s1.trigger('register', { machineId: 'PC-REJOIN-07', localIp: '10.0.5.7', status: ComputerStatus.ONLINE });
  const m = machineStore.get('PC-REJOIN-07');
  m.lastHeartbeat = new Date(Date.now() - 20000).toISOString();

  await intervals[0].callback();
  assert.equal(m.status, ComputerStatus.OFFLINE);
  assert.equal(computer.status, ComputerStatus.OFFLINE);

  // Reconnect after being OFFLINE
  io.connect(s2);
  await s2.trigger('register', { machineId: 'PC-REJOIN-07', localIp: '10.0.5.7', status: ComputerStatus.ONLINE });

  const rejoined = machineStore.get('PC-REJOIN-07');
  assert.equal(rejoined.status, ComputerStatus.ONLINE);
  assert.equal(rejoined.socketId, 'sock-rejoin-2');
  assert.equal(rejoined.connectionState, 'CONNECTED');
  assert.equal(rejoined.disconnectedAt, null);
  assert.equal(computer.status, ComputerStatus.ONLINE);
});

// ============================================================================
// Kịch bản 8: Lỗi DB, lỗi billing, findByComputer edge cases
// ============================================================================
test('[SYNC-08] Billing/DB errors during timeout and reconciliation are handled gracefully without inconsistent state', async (t) => {
  const realDateNow = Date.now;
  let fakeNow = 1_700_000_000_000;
  t.mock.method(Date, 'now', () => fakeNow);

  const { io, intervals } = setupSocketTest(t);
  const socket = fakeSocket('sock-err-508');
  io.connect(socket);

  const computer = {
    computer_id: 508,
    computer_name: 'PC-ERR-08',
    ip_address: '10.0.5.8',
    mac_address: 'AA:BB:CC:DD:05:08',
    status: ComputerStatus.IN_USE,
    async save() {}
  };

  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { rental_session_id: 9008, computer_id: 508, member_id: 82 }
  ]);
  const sessionUpdateMock = t.mock.method(db.RentalSession, 'update', async () => [1]);
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  t.mock.method(billingService, 'billSession', async () => {
    throw new Error('Billing DB lock timeout');
  });
  t.mock.method(db.Computer, 'findAll', async () => {
    throw new Error('DB connection lost during reconcile');
  });
  const warnMock = t.mock.method(console, 'warn', () => {});
  const errMock = t.mock.method(console, 'error', () => {});

  t.after(() => cleanupMachine('PC-ERR-08'));

  await socket.trigger('register', {
    machineId: 'PC-ERR-08',
    localIp: '10.0.5.8',
    macAddress: 'AA:BB:CC:DD:05:08',
    status: ComputerStatus.IN_USE
  });

  // Verify findByComputer matches when both IP and MAC match (normalized, without computer_name)
  assert.equal(
    machineStore.findByComputer({ ip_address: '10.0.5.8', mac_address: 'AA:BB:CC:DD:05:08' }).machineId,
    'PC-ERR-08'
  );
  assert.equal(
    machineStore.findByComputer({ ip_address: '::ffff:10.0.5.8', mac_address: 'aa-bb-cc-dd-05-08' }).machineId,
    'PC-ERR-08'
  );
  assert.equal(machineStore.findByComputer({ computer_name: 'PC-ERR-08' }), null);
  assert.equal(machineStore.findByComputer({ ip_address: '10.0.5.8' }), null);
  assert.equal(machineStore.findByComputer({ mac_address: 'AA:BB:CC:DD:05:08' }), null);
  assert.equal(machineStore.findByComputer(null), null);
  assert.equal(machineStore.findByComputer({ computer_name: 'NOPE' }), null);

  const m = machineStore.get('PC-ERR-08');
  m.lastHeartbeat = new Date(fakeNow - 20000).toISOString();

  // Trigger timeout + reconciliation past grace period
  fakeNow += 20000;
  await intervals[0].callback();

  assert.equal(warnMock.mock.callCount(), 1);
  assert.equal(sessionUpdateMock.mock.callCount(), 1);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(errMock.mock.callCount(), 1);
  void realDateNow;
});
