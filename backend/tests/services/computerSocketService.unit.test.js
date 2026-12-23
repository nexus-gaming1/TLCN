const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const computerSocketService = require('../../src/services/computerSocketService');
const machineStore = require('../../src/stores/machineStore');
const { ComputerStatus } = require('../../src/constants/enums');

test('[COMPUTER-SOCKET-01] socket commands and notifications are sent to the correct rooms with normalized payloads', () => {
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

test('[COMPUTER-SOCKET-02] socket methods requiring initialization throw, while optional broadcasts safely no-op', () => {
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

test('[COMPUTER-SOCKET-03] syncMemberSessionTime ignores invalid IDs, matches connected machines, and emits computed balances', async (t) => {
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
    assert.equal(events[0].payload.realBalance, 300);
    assert.equal(events[0].payload.bonusBalance, 300);
    assert.equal(events[0].payload.totalBalance, 600);
    assert.equal(events[1].payload.bonusBalance, 300);
    assert.equal(events[2].payload.totalBalance, 600);
    assert.equal(events[4].payload.realBalance, 300);
    assert.equal(events[4].payload.bonusBalance, 300);
    assert.equal(events[4].payload.totalBalance, 600);
  } finally {
    computerSocketService.init(previousIo);
    machineStore.machines.delete('PC-SYNC');
    machineStore.machines.delete('SOCKET-9');
  }
});

test('[COMPUTER-SOCKET-04] syncMemberSessionTime returns null on database failures and still emits balance for no active sessions', async (t) => {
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

test('[COMPUTER-SOCKET-05] confirmSunshinePairing resolves ACK, ignores malformed ACKs, and rejects after timeout', async () => {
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

test('[COMPUTER-SOCKET-06] syncMemberSessionTime resolves applicable REMOTE/LOCAL plans, apply_date, rank discount, and expired combos', async (t) => {
  const previousIo = computerSocketService.io;
  const events = [];
  computerSocketService.init({ emit: (event, payload) => events.push({ event, payload }) });
  const todayStr = new Date().toISOString().slice(0, 10);

  t.mock.method(db.Member, 'findByPk', async () => ({
    member_id: 18,
    real_balance: 900,
    bonus_balance: 0,
    MembershipRank: { discount_percent: 10 },
    userInfo: { username: 'vip-user' }
  }));

  t.mock.method(db.RentalSession, 'findAll', async () => [
    // 1. Remote session with REMOTE plan rejected, LOCAL same-day fallback accepted + expired comboTime
    {
      computer: {
        computer_id: 18,
        computer_name: 'PC-18',
        ip_address: '10.0.0.18',
        status: ComputerStatus.IN_USE,
        is_remote_enabled: true,
        ComputerZone: {
          zone_id: 2,
          PricingPlans: [
            {
              pricing_plan_id: 1,
              priority: 10,
              price_per_hour: 1000,
              apply_date: todayStr,
              isApplicable: (type) => type === 'LOCAL'
            },
            {
              pricing_plan_id: 2,
              priority: 20,
              price_per_hour: 500,
              apply_date: '2020-01-01',
              isApplicable: () => false
            }
          ]
        }
      },
      remotePairings: [{ id: 1, status: 'PAIRED' }],
      started_at: new Date(),
      comboTime: {
        status: 'EXPIRED',
        end_time: new Date(Date.now() - 60000)
      }
    },
    // 2. Local session where no plan matches (non-applicable) + active future combo
    {
      computer: {
        computer_id: 19,
        computer_name: 'PC-19',
        ip_address: '10.0.0.19',
        status: ComputerStatus.IN_USE,
        is_remote_enabled: false,
        ComputerZone: {
          zone_id: 1,
          PricingPlans: [
            {
              pricing_plan_id: 3,
              priority: 1,
              price_per_hour: 1000,
              isApplicable: () => false
            }
          ]
        }
      },
      remotePairings: [],
      started_at: new Date(),
      comboTime: {
        status: 'ACTIVE',
        end_time: new Date(Date.now() + 180000)
      }
    }
  ]);

  try {
    const result = await computerSocketService.syncMemberSessionTime(18);
    assert.equal(result.length, 2);
    // Date-specific plan does not stack rank discount -> 1000/hr -> 900 balance = 54 min; expired combo ignored
    assert.equal(result[0].hourlyRate, 1000);
    assert.equal(result[0].hasActiveCombo, false);
    assert.equal(result[0].remainingMinutes, 54);

    // No applicable plan -> hourlyRate null, but active combo gives ~3 mins
    assert.equal(result[1].hourlyRate, null);
    assert.equal(result[1].hasActiveCombo, true);
    assert.ok(result[1].remainingMinutes >= 2 && result[1].remainingMinutes <= 3);
  } finally {
    computerSocketService.init(previousIo);
  }
});


test('[COMPUTER-SOCKET-07] syncMemberSessionTime applies MembershipRank discount_percent on base zone plans', async (t) => {
  const previousIo = computerSocketService.io;
  const events = [];
  computerSocketService.init({ emit: (event, payload) => events.push({ event, payload }) });

  t.mock.method(db.Member, 'findByPk', async () => ({
    member_id: 28,
    real_balance: 400,
    bonus_balance: 200,
    MembershipRank: { discount_percent: 25 },
    userInfo: { username: 'gold-user' }
  }));

  t.mock.method(db.RentalSession, 'findAll', async () => [
    {
      computer: {
        computer_id: 28,
        computer_name: 'PC-28',
        ip_address: '10.0.0.28',
        status: ComputerStatus.IN_USE,
        is_remote_enabled: false,
        ComputerZone: {
          zone_id: 1,
          PricingPlans: [
            {
              pricing_plan_id: 10,
              priority: 1,
              price_per_hour: 1200,
              isApplicable: () => true
            }
          ]
        }
      },
      remotePairings: [],
      started_at: new Date(),
      comboTime: null
    }
  ]);

  try {
    const result = await computerSocketService.syncMemberSessionTime(28);
    assert.equal(result.length, 1);
    assert.equal(result[0].hourlyRate, 900);
    assert.equal(result[0].remainingMinutes, 40);
  } finally {
    computerSocketService.init(previousIo);
  }
});
