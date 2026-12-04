const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const computerSocketService = require('../../src/services/computerSocketService');
const machineStore = require('../../src/stores/machineStore');
const { ComputerStatus } = require('../../src/constants/enums');

test('socket commands and notifications are sent to the correct rooms with normalized payloads', () => {
  const emitted = [];
  const previousIo = computerSocketService.io;
  computerSocketService.init({
    to(room) { return { emit: (event, payload) => emitted.push({ room, event, payload }) }; },
    emit: (event, payload) => emitted.push({ room: null, event, payload })
  });
  try {
    computerSocketService.login('PC-1', 'alice');
    computerSocketService.logout('PC-1');
    computerSocketService.sendCommand('PC-1', 'STOP');
    computerSocketService.sendNotification('PC-1', { title: 'Private', isGrouped: false });
    computerSocketService.broadcastNotification({ title: 'Public' });
    computerSocketService.broadcastCommand('RELOAD');
    computerSocketService.startPairingDetection('PC-1', { intentId: 4 });
    computerSocketService.stopPairingDetection('PC-1', { intentId: 4 });

    assert.deepEqual(emitted.map((item) => item.event), [
      'session:login', 'session:logout', 'command', 'notification',
      'notification', 'command', 'remote:pairing:start_detection',
      'remote:pairing:stop_detection'
    ]);
    assert.equal(emitted[0].payload.isRemote, false);
    assert.equal(emitted[2].payload.message, null);
    assert.equal(emitted[3].payload.isGrouped, false);
    assert.equal(emitted[4].payload.isGrouped, true);
    assert.ok(emitted[3].payload.id);
  } finally {
    computerSocketService.init(previousIo);
  }
});

test('socket methods requiring initialization throw, while optional broadcasts safely no-op', () => {
  const previousIo = computerSocketService.io;
  computerSocketService.init(null);
  try {
    assert.throws(() => computerSocketService.login('pc', 'user'), /chưa được khởi tạo/);
    assert.throws(() => computerSocketService.broadcastCommand('STOP'), /chưa được khởi tạo/);
    computerSocketService.broadcastPairingEvent('event', {});
    computerSocketService.broadcastMachineStatus(1, ComputerStatus.ONLINE);
    computerSocketService.broadcastMachineUpdate({ computerId: 1 });
    computerSocketService.emitCustomerSessionEnded(0);

    const emitted = [];
    computerSocketService.init({ emit: (...args) => emitted.push(args) });
    computerSocketService.emitCustomerSessionEnded(0);
    assert.deepEqual(emitted, []);
  } finally {
    computerSocketService.init(previousIo);
  }
});

test('syncMemberSessionTime ignores invalid IDs, matches connected machines, and emits computed balances', async (t) => {
  const events = [];
  const previousIo = computerSocketService.io;
  const machine = { machineId: 'PC-SYNC', localIp: '10.0.0.8', currentUser: 'old-user' };
  const ipMatchedMachine = { machineId: 'SOCKET-9', localIp: '10.0.0.9' };
  machineStore.machines.set('PC-SYNC', machine);
  machineStore.machines.set('SOCKET-9', ipMatchedMachine);
  computerSocketService.init({ emit: (event, payload) => events.push({ event, payload }) });
  t.mock.method(db.Member, 'findByPk', async () => ({
    member_id: 8,
    real_balance: 300,
    bonus_balance: 300,
    userInfo: { username: 'new-user' }
  }));
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { computer: null },
    {
      computer: {
        computer_id: 8,
        computer_name: 'PC-SYNC',
        ip_address: '10.0.0.8',
        status: ComputerStatus.IN_USE,
        ComputerZone: { PricingPlans: [{ priority: 1, price_per_hour: 600 }] }
      },
      started_at: new Date(),
      comboTime: null
    },
    {
      computer: {
        computer_id: 9,
        computer_name: 'PC-09',
        ip_address: '10.0.0.9',
        mac_address: 'AA:BB:CC:DD:EE:09',
        status: ComputerStatus.ONLINE,
        ComputerZone: { PricingPlans: [] }
      },
      started_at: new Date(),
      comboTime: null
    }
  ]);
  try {
    assert.equal(await computerSocketService.syncMemberSessionTime(null), null);
    assert.equal(await computerSocketService.syncMemberSessionTime('not-a-number'), null);
    const result = await computerSocketService.syncMemberSessionTime('8');
    assert.equal(result.length, 2);
    assert.equal(result[0].remainingMinutes, 60);
    assert.equal(machine.currentUser, 'new-user');
    assert.equal(result[1].machineId, 'SOCKET-9');
    assert.equal(result[1].remainingMinutes, null);
    assert.deepEqual(events.map((event) => event.event), [
      'machine:updated', 'session:time_updated',
      'machine:updated', 'session:time_updated',
      'member:balance_updated'
    ]);
    assert.equal(events[2].payload.totalBalance, 600);
  } finally {
    computerSocketService.init(previousIo);
    machineStore.machines.delete('PC-SYNC');
    machineStore.machines.delete('SOCKET-9');
  }
});

test('syncMemberSessionTime returns null on database failures and still emits balance for no active sessions', async (t) => {
  const previousIo = computerSocketService.io;
  const events = [];
  computerSocketService.init({ emit: (event) => events.push(event) });
  t.mock.method(db.Member, 'findByPk', async () => ({
    member_id: 8,
    real_balance: 0,
    bonus_balance: 0
  }));
  t.mock.method(db.RentalSession, 'findAll', async () => []);
  try {
    assert.deepEqual(await computerSocketService.syncMemberSessionTime(8), []);
    assert.deepEqual(events, ['member:balance_updated']);

    t.mock.method(db.Member, 'findByPk', async () => { throw new Error('database offline'); });
    assert.equal(await computerSocketService.syncMemberSessionTime(8), null);
  } finally {
    computerSocketService.init(previousIo);
  }
});

test('confirmSunshinePairing resolves ACK, ignores malformed ACKs, and rejects after timeout', async () => {
  const previousIo = computerSocketService.io;
  const emitted = [];
  computerSocketService.init({
    to(room) { return { emit: (event, payload) => emitted.push({ room, event, payload }) }; }
  });
  try {
    computerSocketService.handlePairingAck(undefined);
    computerSocketService.handlePairingAck({ intentId: 'unknown' });
    const confirmation = computerSocketService.confirmSunshinePairing('PC-1', {
      intentId: 'ack-1',
      pairingId: 'pair-1',
      pin: '1234',
      deviceName: 'phone'
    }, 1000);
    const ack = { intentId: 'ack-1', success: true };
    computerSocketService.handlePairingAck(ack);
    assert.equal(await confirmation, ack);
    assert.equal(emitted[0].room, 'machine:PC-1');
    assert.equal(emitted[0].payload.pin, '1234');
    assert.equal(computerSocketService.pendingPairingConfirmations.has('ack-1'), false);

    await assert.rejects(
      computerSocketService.confirmSunshinePairing('PC-1', { intentId: 'timeout-1' }, 1),
      /Timeout/
    );
    assert.equal(computerSocketService.pendingPairingConfirmations.has('timeout-1'), false);
  } finally {
    computerSocketService.init(previousIo);
  }
});
