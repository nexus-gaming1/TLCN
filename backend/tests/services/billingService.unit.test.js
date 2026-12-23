const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const db = require('../../src/models');
const billingService = require('../../src/services/billingService');
const computerSocketService = require('../../src/services/computerSocketService');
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

test('[BILLING-SERVICE-01] findPricingPlan uses same-day LOCAL plan as REMOTE fallback and finds zone plans', async (t) => {
  const at = new Date('2026-12-02T10:00:00.000Z');
  const localFallback = {
    apply_date: '2026-12-02',
    isApplicable: (type) => type === 'LOCAL'
  };
  const wrongDay = {
    apply_date: '2026-12-01',
    isApplicable: (type) => type === 'REMOTE'
  };
  const zone = {
    zone_id: 7,
    async getPricingPlans() { return [localFallback, wrongDay]; }
  };

  assert.equal(await billingService.findPricingPlan({ is_remote_enabled: true, ComputerZone: zone }, at), localFallback);
  assert.equal(await billingService.findPricingPlan({ is_remote_enabled: true, ComputerZone: { zone_id: 7, async getPricingPlans() { return [wrongDay]; } } }, at), null);
  assert.equal(await billingService.findPricingPlan({
    is_remote_enabled: false,
    ComputerZone: {
      zone_id: 7,
      async getPricingPlans() {
        return [{ isApplicable: () => false, apply_date: null }];
      }
    }
  }, at), null);
  await assert.rejects(
    billingService.findPricingPlan({ computer_id: 9, zone_id: 100 }, at),
    /Không tìm thấy khu vực/
  );

  t.mock.method(db.ComputerZone, 'findByPk', async () => ({
    zone_id: 7,
    async getPricingPlans() { return []; }
  }));
  assert.equal(await billingService.findPricingPlan({ computer_id: 9, zone_id: 7 }, at), null);
});

test('[BILLING-SERVICE-02] findPricingPlan falls back to the associated zone ID when its plans are not loaded', async (t) => {
  const at = new Date('2026-12-02T10:00:00.000Z');
  const plans = [{ isApplicable: () => true, apply_date: null }];
  const zone = {
    zone_id: 7,
    async getPricingPlans(options) {
      assert.deepEqual(options.where, { is_active: true });
      return plans;
    }
  };
  let queriedZoneId;

  t.mock.method(db.ComputerZone, 'findByPk', async (zoneId) => {
    queriedZoneId = zoneId;
    return zone;
  });

  const result = await billingService.findPricingPlan({
    ComputerZone: { zone_id: 7 },
    is_remote_enabled: false
  }, at);

  assert.equal(queriedZoneId, 7);
  assert.equal(result, plans[0]);
});

test('[BILLING-SERVICE-03] authorizeLogin returns machine, member, session, combo, plan, and balance decisions', async (t) => {
  const transactions = [];
  t.mock.method(db.sequelize, 'transaction', async () => {
    const tx = transaction();
    transactions.push(tx);
    return tx;
  });
  t.mock.method(db.Computer, 'findByPk', async (id) => id === 0 ? null : ({ computer_id: id }));
  t.mock.method(db.User, 'findOne', async ({ where }) => {
    if (where.username === 'no-member') return { memberProfile: null };
    const memberId = {
      resume: 2,
      other: 3,
      combo: 4,
      poor: 5,
      funded: 6
    }[where.username];
    return {
      memberProfile: {
        member_id: memberId,
        bonus_balance: 0,
        real_balance: where.username === 'funded' ? 10 : 0
      }
    };
  });
  t.mock.method(db.RentalSession, 'findOne', async ({ where }) => {
    if (where.member_id === 2) return { computer_id: 4 };
    if (where.member_id === 3) return { computer_id: 5 };
    return null;
  });
  t.mock.method(billingService, 'getActiveCombo', async (memberId) =>
    memberId === 4 ? { combo_time_id: 30 } : null);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 600 }));

  assert.equal((await billingService.authorizeLogin({ username: 'x', computerId: 0 })).code, 'MACHINE_NOT_FOUND');
  assert.equal((await billingService.authorizeLogin({ username: 'no-member', computerId: 1 })).code, 'MEMBER_REQUIRED');
  const resumed = await billingService.authorizeLogin({ username: 'resume', computerId: 4 });
  assert.equal(resumed.resumedSession.computer_id, 4);
  assert.equal((await billingService.authorizeLogin({ username: 'other', computerId: 8 })).code, 'MEMBER_ALREADY_IN_USE');

  const combo = await billingService.authorizeLogin({ username: 'combo', computerId: 9 });
  assert.equal(combo.allowed, true);
  assert.equal(combo.combo.combo_time_id, 30);

  const insufficient = await billingService.authorizeLogin({ username: 'poor', computerId: 10 });
  assert.equal(insufficient.code, 'INSUFFICIENT_BALANCE');
  const funded = await billingService.authorizeLogin({ username: 'funded', computerId: 11 });
  assert.equal(funded.allowed, true);
  assert.equal(funded.plan.price_per_hour, 600);
  assert.equal(transactions[0].rolledBack, true);
  assert.equal(transactions[2].committed, true);
});

test('[BILLING-SERVICE-04] authorizeLogin rolls back when no plan is available and propagates database errors', async (t) => {
  const tx = transaction();
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.Computer, 'findByPk', async () => ({ computer_id: 1 }));
  t.mock.method(db.User, 'findOne', async () => ({
    memberProfile: { member_id: 1, real_balance: 100, bonus_balance: 0 }
  }));
  t.mock.method(db.RentalSession, 'findOne', async () => null);
  t.mock.method(billingService, 'getActiveCombo', async () => null);
  t.mock.method(billingService, 'findPricingPlan', async () => null);

  assert.equal((await billingService.authorizeLogin({ username: 'member', computerId: 1 })).code, 'PRICING_PLAN_NOT_FOUND');
  assert.equal(tx.rolledBack, true);

  const failedTx = transaction();
  t.mock.method(db.sequelize, 'transaction', async () => failedTx);
  t.mock.method(db.Computer, 'findByPk', async () => { throw new Error('query failed'); });
  await assert.rejects(
    billingService.authorizeLogin({ username: 'member', computerId: 1 }),
    /query failed/
  );
  assert.equal(failedTx.rolledBack, true);
    const expectedError = new Error('query failed');

  t.mock.method(db.sequelize, 'transaction', async () => failedTx);

  t.mock.method(db.Computer, 'findByPk', async () => {
    throw expectedError;
  });

  await assert.rejects(
    billingService.authorizeLogin({
      username: 'member',
      computerId: 1
    }),
    (error) => error === expectedError
  );

  assert.equal(failedTx.rolledBack, true);
});

test('[BILLING-SERVICE-05] getActiveCombo selects a tier-compatible combo and returns null when none applies', async (t) => {
  t.mock.method(db.ComboTime, 'findAll', async () => [
    { combo_time_id: 1, allowed_tier: 1 },
    { combo_time_id: 2, allowed_tier: 3 },
    { combo_time_id: 3, allowed_tier: null }
  ]);
  const compatible = await billingService.getActiveCombo(10, {
    ComputerZone: { tier_level: 2 }
  });
  assert.equal(compatible.combo_time_id, 2);

  t.mock.method(db.ComboTime, 'findAll', async () => [
    { combo_time_id: 1, allowed_tier: 1 }
  ]);
  assert.equal(await billingService.getActiveCombo(10, { ComputerZone: { tier_level: 2 } }), null);
  t.mock.method(db.ComboTime, 'findAll', async () => [
    { combo_time_id: 4, allowed_tier: null }
  ]);
  assert.equal((await billingService.getActiveCombo(10, {})).combo_time_id, 4);
});

test('[BILLING-SERVICE-06] getMemberActiveSession handles missing relations and nullable pricing plans', async (t) => {
  let activeSession = {
    rental_session_id: 21,
    computer_id: 7,
    status: db.RentalSession.Status.ACTIVE,
    billing_mode: db.RentalSession.BillingMode.PAY_AS_YOU_GO
  };
  let planResult = null;
  const requestedRentalTypes = [];
  t.mock.method(db.RentalSession, 'findOne', async () => activeSession);
  t.mock.method(billingService, 'findPricingPlan', async (_computer, _at, rentalType) => {
    requestedRentalTypes.push(rentalType);
    if (planResult instanceof Error) throw planResult;
    return planResult;
  });

  const noRelations = await billingService.getMemberActiveSession(7);
  assert.equal(noRelations.hasActiveSession, true);
  assert.equal(noRelations.session.computer_name, 'Máy #7');
  assert.equal(noRelations.session.computer_status, ComputerStatus.IN_USE);
  assert.equal(noRelations.session.zone_name, null);
  assert.equal(noRelations.session.total_balance, 0);
  assert.equal(noRelations.session.rental_type, 'LOCAL');
  assert.equal(noRelations.session.remaining_minutes, null);

  activeSession = {
    ...activeSession,
    computer: { computer_name: 'REMOTE-7', status: ComputerStatus.REMOTE },
    member: { real_balance: 300, bonus_balance: 100 },
    remotePairings: null,
    comboTime: { end_time: new Date(Date.now() - 60000) }
  };
  const remoteWithExpiredCombo = await billingService.getMemberActiveSession(7);
  assert.equal(remoteWithExpiredCombo.session.rental_type, 'REMOTE');
  assert.equal(remoteWithExpiredCombo.session.has_active_combo, true);
  assert.equal(remoteWithExpiredCombo.session.remaining_minutes, 0);
  assert.equal(remoteWithExpiredCombo.session.real_balance, 300);
  assert.equal(remoteWithExpiredCombo.session.bonus_balance, 100);
  assert.equal(remoteWithExpiredCombo.session.total_balance, 400);

  activeSession = {
    ...activeSession,
    computer: { computer_name: 'REMOTE-7', status: ComputerStatus.IN_USE },
    remotePairings: [{ id: 'pair-7' }],
    comboTime: null
  };
  planResult = { price_per_hour: 1200 };
  const remotePairingSession = await billingService.getMemberActiveSession(7);
  assert.equal(remotePairingSession.session.rental_type, 'REMOTE');
  assert.equal(remotePairingSession.session.hourly_rate, 1200);
  assert.equal(remotePairingSession.session.remaining_minutes, 20);
  assert.equal(requestedRentalTypes[0], 'REMOTE');
  assert.equal(requestedRentalTypes[1], 'REMOTE');

  // Base zone plan applies MembershipRank discount_percent to hourly_rate and remaining_minutes
  activeSession = {
    ...activeSession,
    member: {
      real_balance: 300,
      bonus_balance: 180,
      MembershipRank: { discount_percent: 20 }
    }
  };
  const discountedSession = await billingService.getMemberActiveSession(7);
  assert.equal(discountedSession.session.hourly_rate, 960);
  assert.equal(discountedSession.session.remaining_minutes, 30);

  activeSession.computer = { computer_name: 'PC-7', status: ComputerStatus.IN_USE };
  planResult = new Error('pricing unavailable');
  const pricingError = await billingService.getMemberActiveSession(7);
  assert.equal(pricingError.session.hourly_rate, null);
  assert.equal(pricingError.session.remaining_minutes, null);
});

test('[BILLING-SERVICE-07] getMemberActiveSession rejects invalid member IDs and returns no session when none is active', async (t) => {
  let queries = 0;
  t.mock.method(db.RentalSession, 'findOne', async () => {
    queries++;
    return null;
  });

  assert.deepEqual(await billingService.getMemberActiveSession('not-a-member'), {
    hasActiveSession: false,
    session: null
  });
  assert.deepEqual(await billingService.getMemberActiveSession(0), {
    hasActiveSession: false,
    session: null
  });
  assert.equal(queries, 0);

  assert.deepEqual(await billingService.getMemberActiveSession(15), {
    hasActiveSession: false,
    session: null
  });
  assert.equal(queries, 1);
});

test('[BILLING-SERVICE-08] connected-machine matching returns null when no address or identifier matches', (t) => {
  const machines = [
    null,
    { machineId: 'stale-machine', localIp: '10.0.0.10', macAddress: 'AA:BB:CC:DD:EE:10' }
  ];
  let connectedMachines = machines;
  t.mock.method(machineStore, 'getAll', () => connectedMachines);
  assert.equal(billingService._findConnectedMachine(null), null);
  assert.equal(billingService._findConnectedMachine({
    computer_id: 12,
    computer_name: 'PC-12',
    ip_address: '10.0.0.12',
    mac_address: 'AA:BB:CC:DD:EE:12'
  }), null);

  machines.push({ machineId: 'ip-match', localIp: ' 10.0.0.20 ', macAddress: 'AA:BB:CC:DD:EE:20' });
  assert.equal(billingService._findConnectedMachine({
    computer_id: 20,
    ip_address: '::ffff:10.0.0.20',
    mac_address: '00:00:00:00:00:20'
  }).machineId, 'ip-match');

  machines.splice(0, machines.length, {
    machineId: 'mac-match',
    localIp: '10.0.0.30',
    macAddress: 'aa-bb-cc-dd-ee-30'
  });
  assert.equal(billingService._findConnectedMachine({
    computer_id: 30,
    ip_address: null,
    mac_address: 'AA:BB:CC:DD:EE:30'
  }).machineId, 'mac-match');

  machines.splice(0, machines.length, {
    machineId: '31',
    localIp: '10.0.0.99',
    macAddress: 'AA:BB:CC:DD:EE:99'
  });
  assert.equal(billingService._findConnectedMachine({
    computer_id: 31,
    computer_name: 'PC-31',
    ip_address: null,
    mac_address: 'AA:BB:CC:DD:EE:31'
  }).machineId, '31');

  machines[0].machineId = 'PC-32';
  assert.equal(billingService._findConnectedMachine({
    computer_id: 32,
    computer_name: 'PC-32',
    ip_address: null,
    mac_address: 'AA:BB:CC:DD:EE:32'
  }).machineId, 'PC-32');

  machines.splice(0, machines.length);
  connectedMachines = null;
  assert.equal(billingService._findConnectedMachine({
    computer_id: 33,
    ip_address: null,
    mac_address: null
  }), null);
});

test('[BILLING-SERVICE-09] startSession creates a PAYG or combo session, while endSession updates it', async (t) => {
  const existingSession = { rental_session_id: 99 };
  let activeSession = null;
  t.mock.method(db.RentalSession, 'findOne', async () => activeSession);
  const create = t.mock.method(db.RentalSession, 'create', async (data) => data);
  const startedAt = new Date('2026-12-02T10:00:00.000Z');
  const payg = await billingService.startSession({ memberId: 3, computerId: 4, startedAt });
  assert.equal(payg.billing_mode, db.RentalSession.BillingMode.PAY_AS_YOU_GO);
  assert.equal(payg.combo_time_id, null);

  const combo = await billingService.startSession({
    memberId: 3,
    computerId: 4,
    combo: { combo_time_id: 12 },
    startedAt
  });
  assert.equal(combo.billing_mode, db.RentalSession.BillingMode.COMBO);
  assert.equal(combo.combo_time_id, 12);
  assert.equal(create.mock.callCount(), 2);
  activeSession = existingSession;
  assert.equal(await billingService.startSession({ memberId: 3, computerId: 4 }), existingSession);
  assert.equal(create.mock.callCount(), 2);

  const session = { async save(options) { this.options = options; } };
  await billingService.endSession(session, db.RentalSession.Status.LOGGED_OUT, startedAt);
  assert.equal(session.status, db.RentalSession.Status.LOGGED_OUT);
  assert.equal(session.ended_at, startedAt);
  assert.equal(session.options, undefined);
});

test('[BILLING-SERVICE-10] billSession consumes a combo minute without charging, then bills bonus before real balance', async (t) => {
  const tx = transaction();
  const startedAt = new Date('2026-12-02T10:00:00.000Z');
  const session = {
    status: db.RentalSession.Status.ACTIVE,
    member_id: 20,
    computer: { computer_id: 5 },
    last_billed_at: startedAt,
    total_amount: 0,
    async save() { return this; }
  };
  const member = {
    bonus_balance: 4,
    real_balance: 6,
    async save() { return this; }
  };
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RentalSession, 'findByPk', async () => session);
  t.mock.method(db.Member, 'findByPk', async () => member);
  let minute = 0;
  t.mock.method(billingService, 'getActiveCombo', async () => (++minute === 1 ? { combo_time_id: 15 } : null));
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 600 }));

  const result = await billingService.billSession(50, new Date(startedAt.getTime() + 120000));
  assert.equal(result.charged, 10);
  assert.equal(result.ended, false);
  assert.equal(member.bonus_balance, 0);
  assert.equal(member.real_balance, 0);
  assert.equal(session.total_amount, 10);
  assert.equal(session.combo_time_id, null);
  assert.equal(session.last_billed_at.getTime(), startedAt.getTime() + 120000);
  assert.equal(tx.committed, true);
});

test('[BILLING-SERVICE-11] billSession skips inactive sessions, ends on insufficient balance, and rolls back pricing errors', async (t) => {
  const inactiveTx = transaction();
  t.mock.method(db.sequelize, 'transaction', async () => inactiveTx);
  t.mock.method(db.RentalSession, 'findByPk', async () => null);
  assert.deepEqual(await billingService.billSession(1), { charged: 0, ended: false });
  assert.equal(inactiveTx.rolledBack, true);

  const startedAt = new Date('2026-12-02T10:00:00.000Z');
  const insufficientTx = transaction();
  const session = {
    rental_session_id: 2,
    status: db.RentalSession.Status.ACTIVE,
    member_id: 3,
    computer: {
      computer_id: 4,
      computer_name: 'PC-04',
      status: ComputerStatus.IN_USE,
      async save() { return this; }
    },
    last_billed_at: startedAt,
    total_amount: 0,
    async save() { return this; }
  };
  const member = { bonus_balance: 0, real_balance: 0, async save() { return this; } };
  t.mock.method(db.sequelize, 'transaction', async () => insufficientTx);
  t.mock.method(db.RentalSession, 'findByPk', async () => session);
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(billingService, 'getActiveCombo', async () => null);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 600 }));
  t.mock.method(computerSocketService, 'logout', () => { throw new Error('socket unavailable'); });
  const result = await billingService.billSession(2, new Date(startedAt.getTime() + 60000));
  assert.equal(result.ended, true);
  assert.equal(session.status, db.RentalSession.Status.INSUFFICIENT_BALANCE);
  assert.equal(session.ended_at.getTime(), startedAt.getTime() + 60000);
  assert.equal(insufficientTx.committed, true);

  session.status = db.RentalSession.Status.ACTIVE;
  session.last_billed_at = startedAt;
  const failedTx = transaction();
  t.mock.method(db.sequelize, 'transaction', async () => failedTx);
  t.mock.method(billingService, 'findPricingPlan', async () => null);
  await assert.rejects(
    billingService.billSession(2, new Date(startedAt.getTime() + 60000)),
    /Không tìm thấy bảng giá/
  );
  assert.equal(failedTx.rolledBack, true);
});

test('[BILLING-SERVICE-12] billSession broadcasts session termination when insufficient balance logout succeeds', async (t) => {
  const tx = transaction();
  const startedAt = new Date('2026-12-02T10:00:00.000Z');
  const computer = {
    computer_id: 24,
    computer_name: 'PC-24',
    status: ComputerStatus.IN_USE,
    async save() { this.saved = true; }
  };
  const session = {
    rental_session_id: 124,
    status: db.RentalSession.Status.ACTIVE,
    member_id: 14,
    computer,
    last_billed_at: startedAt,
    total_amount: 0,
    async save() { return this; }
  };
  const member = {
    bonus_balance: 4,
    real_balance: 5,
    async save() { return this; }
  };
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RentalSession, 'findByPk', async () => session);
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(billingService, 'getActiveCombo', async () => null);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 600 }));
  const logout = t.mock.method(computerSocketService, 'logout', () => {});
  const status = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const update = t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  const ended = t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});

  const result = await billingService.billSession(124, new Date(startedAt.getTime() + 60000));

  assert.equal(result.ended, true);
  assert.equal(result.charged, 0);
  assert.equal(member.bonus_balance, 4);
  assert.equal(member.real_balance, 5);
  assert.equal(session.status, db.RentalSession.Status.INSUFFICIENT_BALANCE);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(computer.saved, true);
  assert.equal(tx.committed, true);
  assert.deepEqual(logout.mock.calls[0].arguments, ['PC-24']);
  assert.deepEqual(status.mock.calls[0].arguments, [24, ComputerStatus.ONLINE]);
  assert.deepEqual(update.mock.calls[0].arguments[0], {
    machineId: 'PC-24',
    computerId: 24,
    status: ComputerStatus.ONLINE,
    currentUser: null,
    memberId: null
  });
  assert.deepEqual(ended.mock.calls[0].arguments, [14, {
    rentalSessionId: 124,
    computerId: 24,
    computerName: 'PC-24',
    status: db.RentalSession.Status.INSUFFICIENT_BALANCE,
    reason: 'INSUFFICIENT_BALANCE'
  }]);
});

test('[BILLING-SERVICE-13] logoutMemberActiveSession safely handles offline computers and sessions without a computer', async (t) => {
  const transactions = [transaction(), transaction()];
  let txIndex = 0;
  const offlineComputer = {
    computer_id: 50,
    computer_name: 'PC-OFFLINE',
    status: ComputerStatus.OFFLINE,
    saves: 0,
    async save() { this.saves++; }
  };
  const sessions = [
    {
      rental_session_id: 501,
      computer_id: 50,
      member_id: 50,
      status: db.RentalSession.Status.ACTIVE,
      computer: offlineComputer,
      async save() { return this; }
    },
    {
      rental_session_id: 502,
      computer_id: 51,
      member_id: 50,
      status: db.RentalSession.Status.ACTIVE,
      computer: null,
      async save() { return this; }
    }
  ];
  const logoutCalls = [];
  const statusEvents = [];
  const endedEvents = [];
  t.mock.method(db.sequelize, 'transaction', async () => transactions[txIndex++]);
  t.mock.method(db.RentalSession, 'findOne', async () => sessions.shift());
  t.mock.method(db.RemotePairing, 'findAll', async () => []);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  t.mock.method(machineStore, 'getAll', () => ({}));
  t.mock.method(computerSocketService, 'logout', (machineId) => logoutCalls.push(machineId));
  t.mock.method(computerSocketService, 'broadcastPairingEvent', () => {});
  t.mock.method(computerSocketService, 'broadcastMachineStatus', (...args) => statusEvents.push(args));
  t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'emitCustomerSessionEnded', (...args) => endedEvents.push(args));

  const offlineResult = await billingService.logoutMemberActiveSession(50, 501);
  const missingComputerResult = await billingService.logoutMemberActiveSession(50, 502);
  assert.equal(offlineResult.success, true);
  assert.equal(missingComputerResult.computer_name, null);
  assert.equal(offlineComputer.status, ComputerStatus.OFFLINE);
  assert.equal(offlineComputer.saves, 0);
  assert.equal(statusLog.mock.callCount(), 0);
  assert.deepEqual(logoutCalls, ['PC-OFFLINE']);
  assert.deepEqual(statusEvents, [[50, ComputerStatus.ONLINE]]);
  assert.equal(endedEvents.length, 2);
  assert.equal(endedEvents[1][1].computerName, null);
  assert.equal(transactions.every((tx) => tx.committed), true);
});

test('[BILLING-SERVICE-14] logoutMemberActiveSession validates ownership and active-session state with rollback', async (t) => {
  const transactions = [transaction(), transaction(), transaction()];
  let txIndex = 0;
  const records = [
    null,
    { rental_session_id: 61, member_id: 999, status: db.RentalSession.Status.ACTIVE },
    { rental_session_id: 62, member_id: 60, status: db.RentalSession.Status.ENDED }
  ];
  t.mock.method(db.sequelize, 'transaction', async () => transactions[txIndex++]);
  t.mock.method(db.RentalSession, 'findOne', async () => records.shift());

  await assert.rejects(
    billingService.logoutMemberActiveSession('invalid', 60),
    (error) => error.statusCode === 401
  );
  await assert.rejects(
    billingService.logoutMemberActiveSession(60, 60),
    (error) => error.statusCode === 404
  );
  await assert.rejects(
    billingService.logoutMemberActiveSession(60, 61),
    (error) => error.statusCode === 403
  );
  await assert.rejects(
    billingService.logoutMemberActiveSession(60, 62),
    (error) => error.statusCode === 409
  );

  assert.equal(txIndex, 3);
  assert.equal(transactions.every((tx) => tx.rolledBack), true);
});

test('[BILLING-SERVICE-15] logoutMemberActiveSession resets a connected machine and cancels active remote pairings despite socket errors', async (t) => {
  const tx = transaction();
  const computer = {
    computer_id: 70,
    computer_name: 'PC-70',
    ip_address: '10.0.0.70',
    mac_address: 'AA:BB:CC:DD:EE:70',
    status: ComputerStatus.LOCKED,
    async save(options) { this.saveOptions = options; }
  };
  const session = {
    rental_session_id: 170,
    computer_id: 70,
    member_id: 70,
    status: db.RentalSession.Status.ACTIVE,
    computer,
    async save(options) { this.saveOptions = options; }
  };
  const pairings = [
    { id: 'pending-70', status: RemotePairingStatus.PENDING },
    { id: 'paired-70', status: RemotePairingStatus.PAIRED }
  ];
  const machine = {
    machineId: 'connected-70',
    localIp: '10.0.0.70',
    status: ComputerStatus.IN_USE,
    currentUser: 'member70',
    memberId: 70,
    sessionStartedAt: 'started',
    remainingMinutes: 5
  };
  const updatePairings = t.mock.method(db.RemotePairing, 'update', async () => [2]);
  const statusLog = t.mock.method(db.ComputerStatusLog, 'create', async () => ({}));
  const warnings = t.mock.method(console, 'warn', () => {});
  const logout = t.mock.method(computerSocketService, 'logout', () => {
    throw new Error('socket unavailable');
  });
  const stopDetection = t.mock.method(computerSocketService, 'stopPairingDetection', () => {
    throw new Error('socket unavailable');
  });
  const pairingEvents = [];
  t.mock.method(computerSocketService, 'broadcastPairingEvent', (...args) => pairingEvents.push(args));
  const statusEvent = t.mock.method(computerSocketService, 'broadcastMachineStatus', () => {});
  const updateEvent = t.mock.method(computerSocketService, 'broadcastMachineUpdate', () => {});
  t.mock.method(computerSocketService, 'emitCustomerSessionEnded', () => {});
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RentalSession, 'findOne', async ({ where }) => {
    assert.deepEqual(where, { rental_session_id: 170 });
    return session;
  });
  t.mock.method(db.RemotePairing, 'findAll', async () => pairings);
  t.mock.method(machineStore, 'getAll', () => ({ 'connected-70': machine }));

  const result = await billingService.logoutMemberActiveSession(70, 170);

  assert.equal(result.success, true);
  assert.equal(tx.committed, true);
  assert.equal(computer.status, ComputerStatus.ONLINE);
  assert.equal(session.status, db.RentalSession.Status.LOGGED_OUT);
  assert.equal(updatePairings.mock.callCount(), 1);
  assert.deepEqual(updatePairings.mock.calls[0].arguments[0], {
    status: RemotePairingStatus.CANCELLED,
    completed_at: session.ended_at,
    failure_reason: 'Khách hàng chủ động đăng xuất phiên thuê'
  });
  assert.deepEqual(updatePairings.mock.calls[0].arguments[1].where, {
    id: { [Op.in]: ['pending-70', 'paired-70'] }
  });
  assert.equal(statusLog.mock.callCount(), 1);

  assert.equal(machine.status, ComputerStatus.ONLINE);
  assert.equal(machine.currentUser, null);
  assert.equal(machine.memberId, null);
  assert.equal(machine.sessionStartedAt, null);
  assert.equal(machine.remainingMinutes, null);
  assert.ok(Number.isFinite(Date.parse(machine.lastStatusChange)));
  assert.deepEqual(logout.mock.calls[0].arguments, ['connected-70']);
  assert.deepEqual(stopDetection.mock.calls[0].arguments, ['connected-70', { intentId: 'pending-70' }]);
  assert.equal(warnings.mock.callCount(), 1);
  assert.deepEqual(pairingEvents.map(([event, payload]) => [event, payload.intentId]), [
    ['remote:pairing:cancelled', 'pending-70'],
    ['remote:pairing:cancelled', 'paired-70']
  ]);
  assert.deepEqual(statusEvent.mock.calls[0].arguments, [70, ComputerStatus.ONLINE]);
  assert.equal(updateEvent.mock.callCount(), 1);
});

test('[BILLING-SERVICE-16] billActiveSessions processes each active session and returns the count', async (t) => {
  const billed = [];
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { rental_session_id: 1 },
    { rental_session_id: 2 }
  ]);
  t.mock.method(billingService, 'billSession', async (id) => { billed.push(id); });
  assert.equal(await billingService.billActiveSessions(), 2);
  assert.deepEqual(billed, [1, 2]);
});

test('[BILLING-SERVICE-17] getEffectiveHourlyRate applies rank discount only to base zone plans and never stacks on promos', () => {
  const basePlan = { price_per_hour: 10000, start_time: null, end_time: null, apply_date: null };
  const goldenHourPlan = { price_per_hour: 6000, start_time: '13:00:00', end_time: '17:00:00', apply_date: null };
  const nightPlan = { price_per_hour: 4000, start_time: '23:00:00', end_time: '06:00:00', apply_date: null };
  const weekendPlan = { price_per_hour: 8000, start_time: null, end_time: null, apply_date: '2026-10-18' };

  assert.equal(billingService.getEffectiveHourlyRate(basePlan, 0), 10000);
  assert.equal(billingService.getEffectiveHourlyRate(basePlan, 3), 9700);
  assert.equal(billingService.getEffectiveHourlyRate(basePlan, 5), 9500);
  assert.equal(billingService.getEffectiveHourlyRate(basePlan, 10), 9000);

  // Special promo plans must NOT stack with rank discount
  assert.equal(billingService.getEffectiveHourlyRate(goldenHourPlan, 10), 6000);
  assert.equal(billingService.getEffectiveHourlyRate(nightPlan, 10), 4000);
  assert.equal(billingService.getEffectiveHourlyRate(weekendPlan, 10), 8000);
});

test('[BILLING-SERVICE-18] transactionService._syncMemberRankByPoints upgrades rank when crossing thresholds', async () => {
  const transactionService = require('../../src/services/transactionService');
  const originalFindAllRanks = transactionService.memberRepo.findAllRanks;
  transactionService.memberRepo.findAllRanks = async () => [
    { rank_id: 1, name: 'Đồng', required_point: 0, discount_percent: 0 },
    { rank_id: 2, name: 'Bạc', required_point: 500, discount_percent: 3 },
    { rank_id: 3, name: 'Vàng', required_point: 1500, discount_percent: 5 },
    { rank_id: 4, name: 'Kim Cương', required_point: 3000, discount_percent: 10 }
  ];

  try {
    const member = { member_id: 10, point: 499, rank_id: 1 };
    await transactionService._syncMemberRankByPoints(member);
    assert.equal(member.rank_id, 1);

    member.point = 500;
    await transactionService._syncMemberRankByPoints(member);
    assert.equal(member.rank_id, 2);

    member.point = 1600;
    await transactionService._syncMemberRankByPoints(member);
    assert.equal(member.rank_id, 3);

    member.point = 3200;
    await transactionService._syncMemberRankByPoints(member);
    assert.equal(member.rank_id, 4);
  } finally {
    transactionService.memberRepo.findAllRanks = originalFindAllRanks;
  }
});

test('[BILLING-SERVICE-19] billSession logs warning when syncMemberSessionTime rejects after billing a minute', async (t) => {
  const tx = transaction();
  const startedAt = new Date('2026-12-02T10:00:00.000Z');
  const session = {
    rental_session_id: 51,
    status: db.RentalSession.Status.ACTIVE,
    member_id: 21,
    computer: { computer_id: 5 },
    last_billed_at: startedAt,
    total_amount: 0,
    async save() { return this; }
  };
  const member = {
    bonus_balance: 10,
    real_balance: 0,
    async save() { return this; }
  };
  t.mock.method(db.sequelize, 'transaction', async () => tx);
  t.mock.method(db.RentalSession, 'findByPk', async () => session);
  t.mock.method(db.Member, 'findByPk', async () => member);
  t.mock.method(billingService, 'getActiveCombo', async () => null);
  t.mock.method(billingService, 'findPricingPlan', async () => ({ price_per_hour: 600 }));
  t.mock.method(computerSocketService, 'syncMemberSessionTime', async () => {
    throw new Error('socket sync failed');
  });
  const warn = t.mock.method(console, 'warn', () => {});

  const result = await billingService.billSession(51, new Date(startedAt.getTime() + 60000));
  assert.equal(result.charged, 10);
  await new Promise((r) => setImmediate(r));
  assert.ok(warn.mock.calls.some((c) => String(c.arguments[0]).includes('Không thể đồng bộ thời gian phiên qua Socket.IO')));
});
