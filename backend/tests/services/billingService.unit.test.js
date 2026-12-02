const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../../src/models');
const billingService = require('../../src/services/billingService');
const computerSocketService = require('../../src/services/computerSocketService');
const { ComputerStatus } = require('../../src/constants/enums');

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

test('findPricingPlan uses same-day LOCAL plan as REMOTE fallback and finds zone plans', async (t) => {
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

test('authorizeLogin returns machine, member, session, combo, plan, and balance decisions', async (t) => {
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

test('authorizeLogin rolls back when no plan is available and propagates database errors', async (t) => {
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
});

test('getActiveCombo selects a tier-compatible combo and returns null when none applies', async (t) => {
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

test('connected-machine matching returns null when no address or identifier matches', (t) => {
  t.mock.method(require('../../src/stores/machineStore'), 'getAll', () => ({
    stale: { machineId: 'stale-machine', localIp: '10.0.0.10', macAddress: 'AA:BB:CC:DD:EE:10' }
  }));
  assert.equal(billingService._findConnectedMachine(null), null);
  assert.equal(billingService._findConnectedMachine({
    computer_id: 12,
    computer_name: 'PC-12',
    ip_address: '10.0.0.12',
    mac_address: 'AA:BB:CC:DD:EE:12'
  }), null);
});

test('startSession creates a PAYG or combo session, while endSession updates it', async (t) => {
  t.mock.method(db.RentalSession, 'findOne', async () => null);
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

  const session = { async save(options) { this.options = options; } };
  await billingService.endSession(session, db.RentalSession.Status.LOGGED_OUT, startedAt);
  assert.equal(session.status, db.RentalSession.Status.LOGGED_OUT);
  assert.equal(session.ended_at, startedAt);
  assert.equal(session.options, undefined);
});

test('billSession consumes a combo minute without charging, then bills bonus before real balance', async (t) => {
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

test('billSession skips inactive sessions, ends on insufficient balance, and rolls back pricing errors', async (t) => {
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

test('billActiveSessions processes each active session and returns the count', async (t) => {
  const billed = [];
  t.mock.method(db.RentalSession, 'findAll', async () => [
    { rental_session_id: 1 },
    { rental_session_id: 2 }
  ]);
  t.mock.method(billingService, 'billSession', async (id) => { billed.push(id); });
  assert.equal(await billingService.billActiveSessions(), 2);
  assert.deepEqual(billed, [1, 2]);
});
