const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const machineStore = require('../../src/stores/machineStore');
const billingService = require('../../src/services/billingService');
const computerSocketService = require('../../src/services/computerSocketService');
const pairingManagementService = require('../../src/services/pairingManagementService');
const registerMachineSocket = require('../../src/sockets/machineSocket');
const { ComputerStatus } = require('../../src/constants/enums');

function fakeIo() {
  const handlers = new Map();
  const emitted = [];
  return {
    handlers,
    emitted,
    on(event, handler) { handlers.set(event, handler); },
    emit(event, payload) { emitted.push({ event, payload }); },
    connect(socket) { handlers.get('connection')(socket); }
  };
}

function fakeSocket(id = 'socket-1') {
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
      assert.equal(typeof handler, 'function', `No handler registered for ${event}`);
      return handler(...args);
    }
  };
}

function useManualInterval(t) {
  const intervals = [];
  t.mock.method(global, 'setInterval', (callback, delay) => {
    const interval = { callback, delay, unrefCalled: false, unref() { this.unrefCalled = true; } };
    intervals.push(interval);
    return interval;
  });
  return intervals;
}

function register(t, socket = fakeSocket()) {
  const intervals = useManualInterval(t);
  const io = fakeIo();
  registerMachineSocket(io);
  io.connect(socket);
  return { io, socket, intervals };
}

function removeMachine(machineId) {
  const machine = machineStore.machines.get(machineId);
  if (machine?.socketId) machineStore.socketMap.delete(machine.socketId);
  machineStore.machines.delete(machineId);
}

test('[MACHINE-SOCKET-UNIT-01] registerMachineSocket starts an unrefed heartbeat timer and sends initial machine list', (t) => {
  t.mock.method(machineStore, 'getAll', () => ({ 'PC-1': { machineId: 'PC-1' } }));
  const { io, socket, intervals } = register(t);

  assert.equal(intervals.length, 1);
  assert.equal(intervals[0].delay, 5000);
  assert.equal(intervals[0].unrefCalled, true);
  assert.deepEqual(socket.emitted, [{
    event: 'machines:list',
    payload: { 'PC-1': { machineId: 'PC-1' } }
  }]);

  io.emit('machines:list', { test: true });
  assert.deepEqual(io.emitted, [{ event: 'machines:list', payload: { test: true } }]);
});

test('[MACHINE-SOCKET-UNIT-02] register ignores invalid payloads and still joins valid agents without a database computer', async (t) => {
  const { io, socket } = register(t);
  const machine = {
    machineId: 'PC-NODB',
    localIp: '10.0.0.90',
    status: ComputerStatus.IN_USE,
    currentUser: 'alice',
    memberId: 9
  };
  const storeRegister = t.mock.method(machineStore, 'register', (_socketId, data) =>
    data.machineId === 'PC-NODB' || data.machineId === 'PC-NODB-ONLINE'
      ? { ...machine, machineId: data.machineId }
      : null);
  let registerComputer = null;
  const findComputer = t.mock.method(db.Computer, 'findOne', async () => registerComputer);
  const logout = t.mock.method(computerSocketService, 'logout', () => {});
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  const warning = t.mock.method(console, 'warn', () => {});

  await socket.trigger('register', null);
  await socket.trigger('register', {});
  assert.equal(storeRegister.mock.callCount(), 0);

  await socket.trigger('register', {
    machineId: 'PC-NODB',
    status: ComputerStatus.ONLINE
  });

  assert.equal(warning.mock.callCount(), 2);
  assert.equal(storeRegister.mock.callCount(), 1);
  assert.equal(findComputer.mock.callCount(), 1);
  assert.deepEqual(socket.joined, ['machine:PC-NODB']);
  assert.equal(logout.mock.callCount(), 0);

  registerComputer = {
    computer_id: 90,
    status: ComputerStatus.ONLINE,
    async save() {}
  };
  await socket.trigger('register', {
    machineId: 'PC-NODB-ONLINE'
  });
  assert.deepEqual(logout.mock.calls[0].arguments, ['PC-NODB-ONLINE']);
  assert.deepEqual(socket.joined, ['machine:PC-NODB', 'machine:PC-NODB-ONLINE']);
  assert.equal(io.emitted.at(-1).payload.machineId, 'PC-NODB-ONLINE');
});

test('[MACHINE-SOCKET-UNIT-03] register stops when the machine store rejects an otherwise valid agent', async (t) => {
  const { io, socket } = register(t);
  const storeRegister = t.mock.method(machineStore, 'register', () => null);
  const findComputer = t.mock.method(db.Computer, 'findOne', async () => {
    throw new Error('must not query an unregistered machine');
  });

  await socket.trigger('register', { machineId: 'PC-REJECTED' });

  assert.equal(storeRegister.mock.callCount(), 1);
  assert.equal(findComputer.mock.callCount(), 0);
  assert.deepEqual(socket.joined, []);
  assert.equal(io.emitted.some((event) => event.event === 'machine:updated'), false);
});

test('[MACHINE-SOCKET-UNIT-04] register creates a session for an active local agent and maintains linked session details', async (t) => {
  const { io, socket } = register(t);
  const computer = {
    computer_id: 21,
    computer_name: 'PC-21',
    ip_address: '10.0.0.21',
    status: ComputerStatus.ONLINE,
    saves: 0,
    async save() { this.saves++; }
  };
  const activeSession = {
    member_id: 31,
    started_at: new Date('2026-12-02T10:00:00.000Z'),
    member: { userInfo: { username: 'alice' } }
  };
  const sessionQueries = [];
  t.mock.method(machineStore, 'register', (socketId, data) => {
    const machine = {
      machineId: data.machineId,
      localIp: data.localIp,
      status: data.status,
      currentUser: data.username,
      memberId: data.memberId,
      socketId
    };
    machineStore.machines.set(data.machineId, machine);
    machineStore.socketMap.set(socketId, data.machineId);
    return machine;
  });
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.RentalSession, 'findOne', async () => {
    sessionQueries.push(true);
    return sessionQueries.length === 1 ? null : activeSession;
  });
  t.mock.method(db.Member, 'findByPk', async (memberId) => ({ member_id: memberId }));
  const startSession = t.mock.method(billingService, 'startSession', async (params) => {
    assert.equal(params.memberId, 31);
    assert.equal(params.computerId, 21);
    assert.equal(params.startedAt.toISOString(), '2026-12-02T10:00:00.000Z');
    return activeSession;
  });
  const logStatus = t.mock.method(db.ComputerStatusLog, 'create', async (...args) => args);
  const syncTime = t.mock.method(computerSocketService, 'syncMemberSessionTime', () => {
    throw new Error('session time service unavailable');
  });
  t.after(() => removeMachine('PC-21'));

  await socket.trigger('register', {
    machineId: 'PC-21',
    localIp: '10.0.0.21',
    status: ComputerStatus.IN_USE,
    memberId: 31,
    sessionStartedAt: '2026-12-02T10:00:00.000Z'
  });

  const machine = machineStore.get('PC-21');
  assert.equal(startSession.mock.callCount(), 1);
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(computer.saves, 1);
  assert.equal(logStatus.mock.callCount(), 1);
  assert.equal(machine.currentUser, 'alice');
  assert.equal(machine.memberId, 31);
  assert.equal(machine.sessionStartedAt, activeSession.started_at);
  assert.deepEqual(syncTime.mock.calls[0].arguments, [31]);
  assert.deepEqual(socket.joined, ['machine:PC-21']);
  assert.equal(io.emitted.at(-1).payload, machine);
});

test('[MACHINE-SOCKET-UNIT-05] register uses fallback session timestamps and tolerates missing session member details', async (t) => {
  const { socket } = register(t);
  const computer = {
    computer_id: 24,
    computer_name: 'PC-SESSION-FALLBACK',
    ip_address: '10.0.0.24',
    status: ComputerStatus.ONLINE,
    async save() {}
  };
  const sessions = [null, {}];
  const machine = {
    machineId: computer.computer_name,
    localIp: computer.ip_address
  };
  t.mock.method(machineStore, 'register', (socketId) => {
    machine.socketId = socketId;
    machineStore.machines.set(machine.machineId, machine);
    machineStore.socketMap.set(socketId, machine.machineId);
    return machine;
  });
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.RentalSession, 'findOne', async () => sessions.shift());
  t.mock.method(db.Member, 'findByPk', async (memberId) => ({ member_id: memberId }));
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(computerSocketService, 'logout', () => {});
  const startSession = t.mock.method(billingService, 'startSession', async ({ startedAt }) => {
    assert.ok(startedAt instanceof Date);
    return { started_at: startedAt };
  });
  const syncTime = t.mock.method(computerSocketService, 'syncMemberSessionTime', async () => []);
  t.after(() => removeMachine(machine.machineId));

  await socket.trigger('register', {
    machineId: machine.machineId,
    localIp: machine.localIp,
    status: ComputerStatus.IN_USE,
    memberId: 240
  });

  assert.equal(startSession.mock.callCount(), 1);
  assert.equal(syncTime.mock.callCount(), 1);
  assert.equal(machine.currentUser, null);
  assert.equal(machine.memberId, null);
  assert.equal(machine.sessionStartedAt, null);
});

test('[MACHINE-SOCKET-UNIT-06] register preserves maintenance and logs out agents without an active local session', async (t) => {
  const { io, socket } = register(t);
  const computer = {
    computer_id: 22,
    computer_name: 'PC-22',
    ip_address: '10.0.0.22',
    status: ComputerStatus.MAINTENANCE,
    saves: 0,
    async save() { this.saves++; }
  };
  t.mock.method(machineStore, 'register', (socketId, data) => {
    const machine = { machineId: data.machineId, localIp: data.localIp, socketId };
    machineStore.machines.set(data.machineId, machine);
    machineStore.socketMap.set(socketId, data.machineId);
    return machine;
  });
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  const logout = t.mock.method(computerSocketService, 'logout', () => {});
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  t.after(() => removeMachine('PC-22'));

  await socket.trigger('register', {
    machineId: 'PC-22',
    localIp: '10.0.0.22',
    status: ComputerStatus.ONLINE
  });

  assert.equal(computer.status, ComputerStatus.MAINTENANCE);
  assert.equal(computer.saves, 1);
  assert.equal(statusLog.mock.callCount(), 0);
  assert.equal(logout.mock.callCount(), 1);
  assert.equal(machineStore.get('PC-22').currentUser, null);
  assert.equal(io.emitted.at(-1).payload.machineId, 'PC-22');
});

test('[MACHINE-SOCKET-UNIT-07] register closes stale database sessions and ignores a failed fail-closed logout', async (t) => {
  const { io, socket } = register(t);
  const computer = {
    computer_id: 23,
    computer_name: 'PC-STALE-SESSION',
    ip_address: '10.0.0.23',
    status: ComputerStatus.IN_USE,
    saves: 0,
    async save() { this.saves++; }
  };
  const machine = {
    machineId: computer.computer_name,
    localIp: computer.ip_address,
    socketId: socket.id
  };
  t.mock.method(machineStore, 'register', () => {
    machineStore.machines.set(machine.machineId, machine);
    machineStore.socketMap.set(socket.id, machine.machineId);
    return machine;
  });
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.RentalSession, 'findOne', async () => ({ rental_session_id: 230 }));
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  const logout = t.mock.method(computerSocketService, 'logout', () => {
    throw new Error('socket unavailable');
  });
  t.after(() => removeMachine(machine.machineId));

  await socket.trigger('register', {
    machineId: machine.machineId,
    localIp: machine.localIp,
    status: ComputerStatus.ONLINE
  });

  assert.equal(sessionUpdates.length, 1);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(computer.saves, 1);
  assert.equal(logout.mock.callCount(), 1);
  assert.equal(machineStore.get(machine.machineId).currentUser, null);
  assert.deepEqual(io.emitted.at(-1).payload, machine);
});

test('[MACHINE-SOCKET-UNIT-08] heartbeat links a member, synchronizes valid status, and ignores invalid or unknown sockets', async (t) => {
  const { io, socket } = register(t);
  const machine = {
    machineId: 'PC-HB',
    localIp: '10.0.0.30',
    macAddress: 'AA:BB:CC:DD:EE:30',
    currentUser: 'alice',
    memberId: null,
    status: ComputerStatus.ONLINE,
    performance: null
  };
  const computer = {
    computer_id: 30,
    computer_name: 'PC-HB',
    status: ComputerStatus.ONLINE,
    saves: 0,
    async save() { this.saves++; }
  };
  t.mock.method(machineStore, 'updateHeartbeat', (socketId, data) => {
    if (socketId !== socket.id || data.machineId !== machine.machineId) return null;
    machine.ipv6 = data.ipv6 || null;
    machine.performance = data.performance || machine.performance;
    machine.status = data.status || machine.status;
    return machine;
  });
  let heartbeatUser = { memberProfile: { member_id: 300 } };
  t.mock.method(db.User, 'findOne', async () => heartbeatUser);
  t.mock.method(db.Computer, 'findOne', async () => computer);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});

  await socket.trigger('heartbeat', null);
  await socket.trigger('heartbeat', {
    machineId: 'PC-HB',
    status: 'UNKNOWN',
    ipv6: '2001:db8::30',
    performance: { cpu: 20 }
  });
  assert.equal(machine.memberId, 300);
  assert.equal(computer.saves, 0);
  assert.deepEqual(io.emitted.slice(-2).map((event) => event.event), [
    'machine:heartbeat',
    'machine:updated'
  ]);
  assert.equal(io.emitted.at(-2).payload.ipv6, '2001:db8::30');

  machine.status = ComputerStatus.ONLINE;
  await socket.trigger('heartbeat', {
    machineId: 'PC-HB',
    status: ComputerStatus.IN_USE,
    performance: { cpu: 45 }
  });
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(computer.saves, 1);
  assert.equal(statusLog.mock.callCount(), 1);
  assert.deepEqual(io.emitted.at(-2).payload.performance, { cpu: 45 });
  assert.equal(await machineStore.updateHeartbeat('wrong-socket', { machineId: 'PC-HB' }), null);

  machine.memberId = null;
  heartbeatUser = null;
  await socket.trigger('heartbeat', {
    machineId: 'PC-HB',
    status: 'UNKNOWN'
  });
  assert.equal(machine.memberId, null);

  await socket.trigger('heartbeat', {
    machineId: 'PC-HB',
    status: ComputerStatus.OFFLINE
  });
  assert.equal(sessionUpdates.length, 1);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(computer.saves, 2);
  assert.equal(statusLog.mock.callCount(), 2);
});

test('[MACHINE-SOCKET-UNIT-09] status updates reject stale ONLINE state and close sessions on OFFLINE', async (t) => {
  const { io, socket } = register(t);
  const machine = {
    machineId: 'PC-STATUS',
    localIp: '10.0.0.40',
    socketId: socket.id,
    status: ComputerStatus.IN_USE
  };
  const computer = {
    computer_id: 40,
    computer_name: 'PC-STATUS',
    status: ComputerStatus.IN_USE,
    saves: 0,
    async save() { this.saves++; }
  };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(db.Computer, 'findOne', async () => computer);
  let activeSession = { rental_session_id: 400 };
  t.mock.method(db.RentalSession, 'findOne', async () => activeSession);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  const pairings = [{ id: 'pair-40', rental_session_id: 400 }];
  t.mock.method(db.RemotePairing, 'findAll', async () => pairings);
  const pairingUpdates = [];
  t.mock.method(db.RemotePairing, 'update', async (...args) => pairingUpdates.push(args));
  const pairingEvent = t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  const warning = t.mock.method(console, 'warn', () => {});

  await socket.trigger('status:update', null);
  await socket.trigger('status:update', { machineId: 'PC-STATUS', status: ComputerStatus.ONLINE });
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(machine.status, ComputerStatus.IN_USE);
  assert.equal(computer.saves, 0);
  assert.equal(io.emitted.some((event) => event.event === 'machine:updated'), false);

  activeSession = null;
  await socket.trigger('status:update', { machineId: 'PC-STATUS', status: ComputerStatus.OFFLINE });
  assert.equal(machine.status, ComputerStatus.OFFLINE);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(computer.saves, 1);
  assert.equal(sessionUpdates.length, 1);
  assert.equal(pairingUpdates.length, 1);
  assert.deepEqual(pairingEvent.mock.calls[0].arguments[0], 'remote:pairing:cancelled');
  assert.equal(statusLog.mock.callCount(), 1);
  assert.equal(io.emitted.at(-1).event, 'machine:updated');
});

test('[MACHINE-SOCKET-UNIT-10] status updates handle unknown machines, omitted or invalid status, and missing computer IDs', async (t) => {
  const { io, socket } = register(t);
  const machine = {
    machineId: 'PC-STATUS-EDGE',
    localIp: '10.0.0.41',
    socketId: socket.id,
    status: ComputerStatus.IN_USE
  };
  const computer = {
    computer_id: 41,
    status: ComputerStatus.IN_USE,
    saves: 0,
    async save() { this.saves++; }
  };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  const findComputer = t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  const findPairings = t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));

  await socket.trigger('status:update', {
    machineId: 'PC-NOT-REGISTERED',
    status: ComputerStatus.OFFLINE
  });
  assert.equal(findComputer.mock.callCount(), 0);
  assert.equal(io.emitted.some((event) => event.event === 'machine:updated'), false);

  await socket.trigger('status:update', { machineId: machine.machineId });
  assert.equal(machine.status, ComputerStatus.IN_USE);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(computer.saves, 1);

  await socket.trigger('status:update', {
    machineId: machine.machineId,
    status: 'UNKNOWN'
  });
  assert.equal(machine.status, 'UNKNOWN');
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(statusLog.mock.callCount(), 1);

  delete computer.computer_id;
  await socket.trigger('status:update', {
    machineId: machine.machineId,
    status: ComputerStatus.OFFLINE
  });
  assert.equal(sessionUpdates.length, 1);
  assert.equal(findPairings.mock.callCount(), 0);
  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(statusLog.mock.callCount(), 2);
});

test('[MACHINE-SOCKET-UNIT-11] login ACK rejects stale machine, missing machine, missing member, and unauthorized users', async (t) => {
  const { socket } = register(t);
  let mode = 'missing-computer';
  const computer = {
    computer_id: 51,
    computer_name: 'PC-LOGIN',
    ip_address: '10.0.0.51',
    status: ComputerStatus.ONLINE,
    async save() {}
  };
  const machine = {
    machineId: 'PC-LOGIN',
    localIp: '10.0.0.51',
    socketId: socket.id
  };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(machineStore, 'get', (id) => id === machine.machineId ? machine : null);
  t.mock.method(db.Computer, 'findOne', async () => mode === 'missing-computer' ? null : computer);
  t.mock.method(db.User, 'findOne', async () =>
    mode === 'missing-member' ? null : { memberProfile: { member_id: 510 } });
  let rolledBack = 0;
  t.mock.method(db.sequelize, 'transaction', async () => ({
    LOCK: { UPDATE: 'UPDATE' },
    async commit() {},
    async rollback() { rolledBack += 1; }
  }));
  t.mock.method(billingService, 'authorizeLogin', async () => ({
    allowed: false,
    code: 'INSUFFICIENT_BALANCE',
    message: 'Insufficient balance'
  }));
  const startSession = t.mock.method(billingService, 'startSession', async () => {
    throw new Error('must not start denied login');
  });

  const initialSocketEmits = socket.emitted.length;
  await socket.trigger('login:ack', null);
  await socket.trigger('login:ack', {
    machineId: 'PC-LOGIN',
    success: false,
    username: 'alice',
    error: 'agent rejected credentials'
  });
  machine.socketId = 'new-owner-socket';
  await socket.trigger('login:ack', { machineId: 'PC-LOGIN', success: true, username: 'alice' });
  assert.equal(socket.emitted.length, initialSocketEmits);

  machine.socketId = socket.id;
  await socket.trigger('login:ack', { machineId: 'PC-LOGIN', success: true, username: 'alice' });
  assert.equal(socket.emitted.at(-1).payload.code, 'MACHINE_NOT_FOUND');
  mode = 'missing-member';
  await socket.trigger('login:ack', { machineId: 'PC-LOGIN', success: true, username: 'alice' });
  assert.equal(socket.emitted.at(-1).payload.code, 'MEMBER_REQUIRED');
  mode = 'denied';
  await socket.trigger('login:ack', { machineId: 'PC-LOGIN', success: true, username: 'alice' });
  assert.deepEqual(socket.emitted.at(-1).payload, {
    code: 'INSUFFICIENT_BALANCE',
    message: 'Insufficient balance'
  });
  assert.equal(rolledBack, 1);
  assert.equal(startSession.mock.callCount(), 0);
});

test('[MACHINE-SOCKET-UNIT-12] login ACK starts an authorized session and updates computer and machine state', async (t) => {
  const { io, socket } = register(t);
  let committed = 0;
  const mockTx = {
    LOCK: { UPDATE: 'UPDATE' },
    async commit() { committed += 1; },
    async rollback() {}
  };
  t.mock.method(db.sequelize, 'transaction', async () => mockTx);
  const computer = {
    computer_id: 52,
    computer_name: 'PC-LOGIN-OK',
    ip_address: '10.0.0.52',
    status: ComputerStatus.ONLINE,
    async save(opts) {
      this.saved = true;
      this.savedTx = opts?.transaction;
    }
  };
  const machine = { machineId: computer.computer_name, localIp: computer.ip_address, socketId: socket.id };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(machineStore, 'get', (id) => id === machine.machineId ? machine : null);
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.User, 'findOne', async () => ({ memberProfile: { member_id: 520 } }));
  t.mock.method(billingService, 'authorizeLogin', async () => ({ allowed: true, combo: { combo_time_id: 8 } }));
  const sessionStart = new Date('2026-12-02T10:30:00.000Z');
  const startSession = t.mock.method(billingService, 'startSession', async (data) => {
    assert.deepEqual(data, {
      memberId: 520,
      computerId: 52,
      combo: { combo_time_id: 8 }
    });
    return { started_at: sessionStart };
  });
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  const syncTime = t.mock.method(computerSocketService, 'syncMemberSessionTime', () => {
    throw new Error('session time service unavailable');
  });

  await socket.trigger('login:ack', {
    machineId: machine.machineId,
    success: true,
    username: 'alice'
  });

  assert.equal(startSession.mock.callCount(), 1);
  assert.equal(machine.status, 'IN_USE');
  assert.equal(machine.currentUser, 'alice');
  assert.equal(machine.memberId, 520);
  assert.equal(machine.sessionStartedAt, sessionStart);
  assert.equal(computer.status, ComputerStatus.IN_USE);
  assert.equal(computer.saved, true);
  assert.equal(computer.savedTx, mockTx);
  assert.equal(committed, 1);
  assert.equal(statusLog.mock.callCount(), 1);
  assert.deepEqual(syncTime.mock.calls[0].arguments, [520]);
  assert.equal(io.emitted.at(-1).payload.machineId, machine.machineId);
});

test('[MACHINE-SOCKET-UNIT-13] logout ACK honors failure responses and closes a successful member session', async (t) => {
  const { io, socket } = register(t);
  const computer = {
    computer_id: 61,
    computer_name: 'PC-LOGOUT',
    ip_address: '10.0.0.61',
    status: ComputerStatus.IN_USE,
    saves: 0,
    async save() { this.saves++; }
  };
  const machine = {
    machineId: computer.computer_name,
    localIp: computer.ip_address,
    socketId: socket.id,
    status: ComputerStatus.IN_USE,
    currentUser: 'alice',
    memberId: 610,
    sessionStartedAt: new Date(),
    remainingMinutes: 10
  };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(machineStore, 'get', (id) => id === machine.machineId ? machine : null);
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.User, 'findOne', async () => ({ memberProfile: { member_id: 610 } }));
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  const activePairings = [{ id: 'pair-61', rental_session_id: 610 }];
  t.mock.method(db.RemotePairing, 'findAll', async () => activePairings);
  const pairingUpdates = [];
  t.mock.method(db.RemotePairing, 'update', async (...args) => pairingUpdates.push(args));
  const pairingBroadcast = t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  const ended = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});

  machineStore.socketMap.delete(socket.id);
  await socket.trigger('logout:ack', null);
  machineStore.socketMap.set(socket.id, machine.machineId);
  assert.equal(machine.status, ComputerStatus.IN_USE);
  await socket.trigger('logout:ack', {
    machineId: machine.machineId,
    success: false,
    error: 'agent rejected logout'
  });
  assert.equal(machine.status, ComputerStatus.IN_USE);
  assert.equal(sessionUpdates.length, 0);

  await socket.trigger('client:logout', { username: 'alice' });
  assert.equal(machine.status, ComputerStatus.ONLINE);
  assert.equal(machine.currentUser, null);
  assert.equal(machine.memberId, null);
  assert.equal(machine.sessionStartedAt, null);
  assert.equal(machine.remainingMinutes, null);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(computer.saves, 1);
  assert.equal(sessionUpdates.length, 1);
  assert.equal(pairingUpdates.length, 1);
  assert.equal(pairingBroadcast.mock.callCount(), 1);
  assert.deepEqual(ended.mock.calls[0].arguments, [610, {
    computerId: 61,
    computerName: 'PC-LOGOUT',
    status: db.RentalSession.Status.LOGGED_OUT,
    reason: 'CLIENT_LOGOUT'
  }]);
  assert.equal(statusLog.mock.callCount(), 1);
  assert.equal(io.emitted.at(-1).event, 'machine:updated');
});

test('[MACHINE-SOCKET-UNIT-14] logout leaves rental records untouched when the username has no member profile', async (t) => {
  const { socket } = register(t);
  const computer = {
    computer_id: 62,
    computer_name: 'PC-NO-MEMBER',
    ip_address: '10.0.0.62',
    status: ComputerStatus.IN_USE,
    async save() {}
  };
  const machine = {
    machineId: computer.computer_name,
    localIp: computer.ip_address,
    socketId: socket.id,
    status: ComputerStatus.IN_USE,
    currentUser: 'former-member',
    memberId: 620
  };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(machineStore, 'get', (id) => id === machine.machineId ? machine : null);
  t.mock.method(db.Computer, 'findOne', async () => computer);
  t.mock.method(db.User, 'findOne', async () => ({ memberProfile: null }));
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  const ended = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  await socket.trigger('client:logout', { machineId: machine.machineId });

  assert.equal(machine.status, ComputerStatus.ONLINE);
  assert.equal(machine.currentUser, null);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(sessionUpdates.length, 0);
  assert.equal(ended.mock.callCount(), 0);
});

test('[MACHINE-SOCKET-UNIT-15] command ACK and remote pairing events validate payloads and forward callbacks', async (t) => {
  const { socket } = register(t);
  const handledDetected = t.mock.method(pairingManagementService, 'handlePairingDetected', async () => {});
  const handledAck = t.mock.method(computerSocketService, 'handlePairingAck', () => {});
  const error = t.mock.method(console, 'error', () => {});
  const log = t.mock.method(console, 'log', () => {});

  await socket.trigger('command:ack', null);
  await socket.trigger('command:ack', {
    machineId: 'PC-ACK',
    command: 'STOP',
    success: true,
    error: 'agent reported a warning'
  });
  await socket.trigger('command:ack', {
    machineId: 'PC-ACK',
    command: 'START',
    success: true
  });
  await socket.trigger('remote:pairing:detected', null);
  await socket.trigger('remote:pairing:detected', {
    computerId: 7,
    pairingId: 'pair-7',
    deviceName: 'Moonlight'
  });
  await socket.trigger('remote:pairing:ack', null);
  await socket.trigger('remote:pairing:ack', { intentId: 'pair-7', success: true });

  assert.equal(log.mock.callCount(), 2);
  assert.match(log.mock.calls[0].arguments[0], /Error=agent reported a warning/);
  assert.doesNotMatch(log.mock.calls[1].arguments[0], /Error=/);
  assert.deepEqual(handledDetected.mock.calls[0].arguments[0], {
    machineId: undefined,
    computerId: 7,
    pairingId: 'pair-7',
    deviceName: 'Moonlight',
    deviceAddress: undefined
  });
  assert.deepEqual(handledAck.mock.calls[0].arguments, [{ intentId: 'pair-7', success: true }]);
  assert.equal(error.mock.callCount(), 0);
});

test('[MACHINE-SOCKET-UNIT-16] remote pairing forwarding catches synchronous and asynchronous dependency errors', async (t) => {
  const { socket } = register(t);
  t.mock.method(pairingManagementService, 'handlePairingDetected', async () => {
    throw new Error('pairing handler failed');
  });
  t.mock.method(computerSocketService, 'handlePairingAck', () => {
    throw new Error('ACK handler failed');
  });
  const errors = t.mock.method(console, 'error', () => {});

  await socket.trigger('remote:pairing:detected', { pairingId: 'pair-1' });
  await socket.trigger('remote:pairing:ack', { intentId: 'pair-1' });

  assert.equal(errors.mock.callCount(), 2);
});

test('[MACHINE-SOCKET-UNIT-17] disconnect closes sessions, cancels pairings, syncs status, and broadcasts offline', async (t) => {
  const { io, socket } = register(t);
  const computer = {
    computer_id: 71,
    computer_name: 'PC-DISCONNECT',
    ip_address: '10.0.0.71',
    status: ComputerStatus.IN_USE,
    async save() { this.saved = true; }
  };
  const machine = {
    machineId: computer.computer_name,
    localIp: computer.ip_address,
    socketId: socket.id,
    status: ComputerStatus.IN_USE
  };
  t.mock.method(machineStore, 'handleDisconnect', (socketId) => {
    if (socketId !== socket.id) return null;
    machine.status = ComputerStatus.OFFLINE;
    machine.socketId = null;
    return { machineId: machine.machineId, machine };
  });
  t.mock.method(db.Computer, 'findOne', async () => computer);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});

  await socket.trigger('disconnect', 'transport close');

  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(computer.saved, true);
  assert.equal(sessionUpdates.length, 1);
  assert.equal(statusLog.mock.callCount(), 1);
  assert.equal(io.emitted.at(-1).event, 'machine:updated');
  assert.equal(io.emitted.at(-1).payload.status, ComputerStatus.OFFLINE);
});

test('[MACHINE-SOCKET-UNIT-18] heartbeat timeout closes affected sessions and catches checker failures', async (t) => {
  const { io, intervals } = register(t);
  const timedOut = [
    { machineId: 'PC-TIMEOUT', localIp: '10.0.0.81', status: ComputerStatus.OFFLINE },
    { machineId: 'PC-NO-RECORD', status: ComputerStatus.OFFLINE }
  ];
  const computer = {
    computer_id: 81,
    computer_name: 'PC-TIMEOUT',
    status: ComputerStatus.IN_USE,
    async save() { this.saved = true; }
  };
  t.mock.method(machineStore, 'checkHeartbeatTimeout', () => timedOut);
  t.mock.method(db.Computer, 'findOne', async () => computer);
  const sessionUpdates = [];
  t.mock.method(db.RentalSession, 'update', async (...args) => sessionUpdates.push(args));
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  const log = t.mock.method(console, 'log', () => {});
  const errors = t.mock.method(console, 'error', () => {});

  await intervals[0].callback();

  assert.equal(computer.status, ComputerStatus.OFFLINE);
  assert.equal(computer.saved, true);
  assert.equal(sessionUpdates.length, 1);
  assert.equal(statusLog.mock.callCount(), 1);
  assert.equal(io.emitted.filter((event) => event.event === 'machine:updated').length, 2);
  assert.equal(log.mock.callCount(), 2);

  t.mock.method(machineStore, 'checkHeartbeatTimeout', () => {
    throw new Error('timeout checker failed');
  });
  await intervals[0].callback();
  assert.equal(errors.mock.callCount(), 1);
});

test('[MACHINE-SOCKET-UNIT-19] remote-pairing cleanup logs database errors without rejecting the socket callback', async (t) => {
  const { socket } = register(t);
  const machine = { machineId: 'PC-ERR', localIp: '10.0.0.91', socketId: socket.id };
  machineStore.machines.set(machine.machineId, machine);
  machineStore.socketMap.set(socket.id, machine.machineId);
  t.after(() => removeMachine(machine.machineId));
  t.mock.method(db.Computer, 'findOne', async () => ({
    computer_id: 91,
    status: ComputerStatus.IN_USE,
    async save() {}
  }));
  t.mock.method(db.RentalSession, 'update', async () => {});
  t.mock.method(db.RemotePairing, 'findAll', async () => {
    throw new Error('pairing query failed');
  });
  t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  t.mock.method(db.ComputerStatusLog, 'create', async () => {});
  const error = t.mock.method(console, 'error', () => {});

  await socket.trigger('client:logout', { machineId: machine.machineId, success: true });
  assert.equal(error.mock.callCount(), 1);
  assert.equal(machine.status, ComputerStatus.ONLINE);
});

test('[MACHINE-SOCKET-UNIT-20] socket event handlers catch database/lock errors in syncComputerStatus, register, heartbeat, status:update, and disconnect', async (t) => {
  const { socket } = register(t);
  const warn = t.mock.method(console, 'warn', () => {});
  const error = t.mock.method(console, 'error', () => {});

  const lockMachine = {
    machineId: 'PC-LOCK',
    localIp: '10.0.0.99',
    socketId: socket.id,
    status: ComputerStatus.ONLINE
  };

  machineStore.machines.set(lockMachine.machineId, lockMachine);
  machineStore.socketMap.set(socket.id, lockMachine.machineId);
  t.after(() => removeMachine(lockMachine.machineId));

  let findCall = 0;

  t.mock.method(db.Computer, 'findOne', async () => {
    findCall++;

    if (findCall <= 2) {
      return {
        computer_id: 99,
        computer_name: 'PC-LOCK',
        status: ComputerStatus.ONLINE,
        async save() {
          throw new Error('ER_LOCK_WAIT_TIMEOUT');
        }
      };
    }

    throw new Error('DB connection lost');
  });

  t.mock.method(db.RentalSession, 'findOne', async () => null);

  await socket.trigger('status:update', {
    machineId: 'PC-LOCK',
    status: ComputerStatus.IN_USE
  });

  assert.ok(
    warn.mock.calls.some((c) =>
      String(c.arguments[0]).includes('Failed to sync computer status')
    )
  );

  await socket.trigger('register', {
    machineId: 'PC-LOCK',
    localIp: '10.0.0.99',
    status: ComputerStatus.ONLINE
  });

  await socket.trigger('heartbeat', {
    machineId: 'PC-LOCK',
    status: ComputerStatus.ONLINE
  });

  await socket.trigger('status:update', {
    machineId: 'PC-LOCK',
    status: ComputerStatus.ONLINE
  });

  const machineBeforeDisconnect = machineStore.get('PC-LOCK');

  assert.ok(machineBeforeDisconnect);
  machineBeforeDisconnect.status = ComputerStatus.OFFLINE;
  machineStore.machines.set('PC-LOCK', machineBeforeDisconnect);

  await socket.trigger('disconnect', 'transport close');

  assert.ok(
    error.mock.callCount() >= 4,
    `Expected at least 4 console.error calls, actual: ${error.mock.callCount()}`
  );
});