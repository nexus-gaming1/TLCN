const test = require('node:test');
const assert = require('node:assert/strict');
const { TransactionService } = require('../../../src/services/transactionService');
const TransactionRepository = require('../../../src/repositories/transactionRepository');
const transactionController = require('../../../src/controllers/transactionController');
const transactionService = require('../../../src/services/transactionService');
const computerSocketService = require('../../../src/services/computerSocketService');
const db = require('../../../src/models');
const { TransactionCategory, TransactionStatusEnum } = require('../../../src/constants/enums');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
}

// ============================================================================
// 1. COUNTER TOPUP / WITHDRAW / REFUND EDGE-CASE VALIDATION (UNIT)
// ============================================================================

test('[TRANSACTION-UNIT-01] TransactionService Unit - createTopUpTransaction & createWithdrawTransaction edge validations', async () => {
  const svc = new TransactionService(
    {
      runInTransaction: async (cb) => cb({}),
      create: async (d) => ({ transaction_id: 201, ...d })
    },
    {
      findMemberWithLock: async () => ({ member_id: 1, real_balance: 50000, point: 10, userInfo: { full_name: 'Gamer', status: 'ACTIVE', is_deleted: false } }),
      findMemberByIdentifierWithLock: async () => ({ member_id: 1, real_balance: 50000, point: 10, userInfo: { full_name: 'Gamer', status: 'ACTIVE', is_deleted: false } }),
      saveMember: async () => {}
    }
  );

  // Reject non-object/array, Infinity, overflow > 100M, invalid payment_method, XSS description
  for (const badPayload of [
    null,
    [],
    { member_id: 1, amount: Infinity, processed_by: 1 },
    { member_id: 1, amount: 200_000_000, processed_by: 1 },
    { member_id: 1, amount: 50000, processed_by: 1, payment_method: 'CRYPTO' },
    { member_id: 1, amount: 50000, processed_by: 1, description: '<script>alert(1)</script>' }
  ]) {
    await assert.rejects(() => svc.createTopUpTransaction(badPayload), (err) => err.statusCode === 400);
  }

  // Kiểm tra mức tối thiểu 10.000đ cho nạp, 1.000đ cho rút và bắt buộc lý do khi rút
  await assert.rejects(() => svc.createTopUpTransaction({ member_id: 1, amount: 5000, processed_by: 1 }), (err) => err.statusCode === 400 && err.message.includes('tối thiểu'));
  await assert.rejects(() => svc.createWithdrawTransaction({ member_id: 1, amount: 500, notes: 'Rút nhỏ', processed_by: 1 }), (err) => err.statusCode === 400 && err.message.includes('tối thiểu'));
  await assert.rejects(() => svc.createWithdrawTransaction({ member_id: 1, amount: 10000, processed_by: 1 }), (err) => err.statusCode === 400 && err.message.includes('lý do'));

  // Withdraw validations: invalid amount, missing member, missing processed_by, insufficient balance
  await assert.rejects(() => svc.createWithdrawTransaction({ member_id: 1, amount: 0, notes: 'Test', processed_by: 1 }), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.createWithdrawTransaction({ amount: 10000, notes: 'Test', processed_by: 1 }), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.createWithdrawTransaction({ member_id: 1, amount: 10000, notes: 'Test' }), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.createWithdrawTransaction({ member_id: 1, amount: 90000, notes: 'Rút vượt số dư', processed_by: 1 }), (err) => err.statusCode === 400 && err.message.includes('không đủ'));

  // Chặn cứng rút/trừ tiền sửa sai bằng WALLET (chỉ chấp nhận CASH hoặc VIETQR)
  await assert.rejects(
    () =>
      svc.createWithdrawTransaction({
        member_id: 1,
        amount: 10000,
        payment_method: 'WALLET',
        notes: 'Thử rút bằng WALLET',
        processed_by: 1
      }),
    (err) => err.statusCode === 400 && err.message.includes('CASH hoặc VIETQR')
  );

  // Happy path withdraw (CASH & VIETQR) + customer_identifier topup
  const withdrawTxn = await svc.createWithdrawTransaction({ member_id: 1, amount: 20000, notes: 'Rút điều chỉnh sửa sai', processed_by: 2 });
  assert.strictEqual(withdrawTxn.amount, 20000);
  assert.strictEqual(withdrawTxn.payment_method, 'CASH');
  assert.strictEqual(withdrawTxn.category, TransactionCategory.MEMBER_WITHDRAW);

  const withdrawVietqrTxn = await svc.createWithdrawTransaction({
    member_id: 1,
    amount: 10000,
    payment_method: 'VIETQR',
    notes: 'Chuyển trả VietQR nạp nhầm',
    processed_by: 2
  });
  assert.strictEqual(withdrawVietqrTxn.payment_method, 'VIETQR');
  assert.strictEqual(withdrawVietqrTxn.category, TransactionCategory.MEMBER_WITHDRAW);

  const identifierTopUp = await svc.createTopUpTransaction({
    customer_identifier: '0912345678',
    amount: 30000,
    payment_method: 'vietqr',
    category: 'Nạp Giờ Chơi',
    processed_by: 2
  });
  assert.strictEqual(identifierTopUp.payment_method, 'VIETQR');
  assert.strictEqual(identifierTopUp.category, TransactionCategory.MEMBER_TOPUP);
});

test('[TRANSACTION-UNIT-02] TransactionService Unit - refundTransaction & getAllTransactions boundary/error handling', async () => {
  const svc = new TransactionService(
    {
      findAndCountAllWithAssociations: async () => { throw new Error('DB Connection Lost'); },
      getTodayKpiMetrics: async () => ({ totalRevenue: 100000, totalTxnCount: 2, successCount: 2 }),
      getYesterdayRevenue: async () => ({ yesterdayRevenue: 50000 }),
      runInTransaction: async (cb) => cb({})
    },
    {}
  );

  await assert.rejects(() => svc.refundTransaction('invalid', 'reason'), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.refundTransaction(0, 'reason'), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.refundTransaction(1, '<script>xss</script>'), (err) => err.statusCode === 400);
  await assert.rejects(() => svc.getAllTransactions({ page: 1, limit: 10 }), { message: 'DB Connection Lost' });

  // KPI growth calculation when yesterdayRevenue > 0
  const kpi = await svc.calculateFinancialKPIs();
  assert.strictEqual(kpi.vsYesterdayPercent, 100);
  assert.strictEqual(kpi.successRate, 100);
});

// ============================================================================
// 2. TRANSACTION REPOSITORY & MODEL UNIT TESTS
// ============================================================================

test('[TRANSACTION-UNIT-03] TransactionRepository Unit - filter normalization and pagination clamping', async () => {
  let capturedQuery = null;
  const repo = new TransactionRepository({
    FinancialTransaction: {
      findAndCountAll: async (q) => {
        capturedQuery = q;
        return { count: 0, rows: [] };
      }
    },
    Member: {},
    User: {},
    MembershipRank: {},
    sequelize: db.sequelize
  });

  await repo.findAndCountAllWithAssociations(
    { category: 'member_topup', paymentMethod: 'cash', status: 'completed', search: 'SEPAY123' },
    { page: 'invalid', limit: 999 }
  );

  assert.strictEqual(capturedQuery.where.category, 'MEMBER_TOPUP');
  assert.strictEqual(capturedQuery.where.payment_method, 'CASH');
  assert.strictEqual(capturedQuery.where.status, 'COMPLETED');
  assert.strictEqual(capturedQuery.limit, 100);
  assert.strictEqual(capturedQuery.offset, 0);
});

test('[TRANSACTION-UNIT-04] FinancialTransaction Model Unit - record() and cancel() persist helpers', async () => {
  const txn = db.FinancialTransaction.build({
    type: 'INCOME',
    category: TransactionCategory.MEMBER_TOPUP,
    amount: 50000,
    used_by: 1,
    status: TransactionStatusEnum.COMPLETED
  });
  let saveCalls = 0;
  txn.save = async function () {
    saveCalls += 1;
    return this;
  };

  await txn.record();
  assert.strictEqual(saveCalls, 1);

  await txn.cancel();
  assert.strictEqual(txn.category, TransactionCategory.REFUND);
  assert.strictEqual(saveCalls, 2);
});

// ============================================================================
// 3. TRANSACTION CONTROLLER FULL COVERAGE (INCLUDING WITHDRAW & NEXT(ERR))
// ============================================================================

test('[TRANSACTION-UNIT-05] TransactionController Unit - createWithdraw, bonus handlers & error propagation to next()', async () => {
  const originals = {
    getAllTransactions: transactionService.getAllTransactions,
    createTopUpTransaction: transactionService.createTopUpTransaction,
    createWithdrawTransaction: transactionService.createWithdrawTransaction,
    createBonusTopUpTransaction: transactionService.createBonusTopUpTransaction,
    createBonusWithdrawTransaction: transactionService.createBonusWithdrawTransaction,
    refundTransaction: transactionService.refundTransaction
  };
  const origSyncSession = computerSocketService.syncMemberSessionTime;
  computerSocketService.syncMemberSessionTime = async () => null;
  try {
    transactionService.createWithdrawTransaction = async (payload) => {
      assert.strictEqual(payload.processed_by, 7);
      return { transaction_id: 88, amount: payload.amount };
    };
    const resWithdraw = createMockRes();
    await transactionController.createWithdraw(
      { body: { member_id: 1, amount: 25000 }, user: { user_id: 7 } },
      resWithdraw,
      () => {}
    );
    assert.strictEqual(resWithdraw.statusCode, 201);
    assert.strictEqual(resWithdraw.body.data.transaction_id, 88);

    transactionService.createBonusTopUpTransaction = async (payload) => {
      assert.strictEqual(payload.processed_by, 7);
      return { transaction_id: 89, used_by: 1, amount: payload.amount };
    };
    const resBonusTopUp = createMockRes();
    await transactionController.createBonusTopUp(
      { body: { member_id: 1, amount: 20000, notes: 'Thưởng sự kiện' }, user: { user_id: 7 } },
      resBonusTopUp,
      () => {}
    );
    assert.strictEqual(resBonusTopUp.statusCode, 201);
    assert.strictEqual(resBonusTopUp.body.data.transaction_id, 89);

    transactionService.createBonusWithdrawTransaction = async (payload) => {
      assert.strictEqual(payload.processed_by, 7);
      return { transaction_id: 90, used_by: 1, amount: payload.amount };
    };
    const resBonusWithdraw = createMockRes();
    await transactionController.createBonusWithdraw(
      { body: { member_id: 1, amount: 5000, notes: 'Thu hồi nhầm' }, user: { user_id: 7 } },
      resBonusWithdraw,
      () => {}
    );
    assert.strictEqual(resBonusWithdraw.statusCode, 201);
    assert.strictEqual(resBonusWithdraw.body.data.transaction_id, 90);

    // Error forwarding across all 6 controller methods
    for (const [ctrlMethod, svcMethod] of Object.entries({
      getTransactions: 'getAllTransactions',
      createTopUp: 'createTopUpTransaction',
      createWithdraw: 'createWithdrawTransaction',
      createBonusTopUp: 'createBonusTopUpTransaction',
      createBonusWithdraw: 'createBonusWithdrawTransaction',
      refundTransaction: 'refundTransaction'
    })) {
      transactionService[svcMethod] = async () => {
        const err = new Error(`Fail ${svcMethod}`);
        err.statusCode = 400;
        throw err;
      };
      let passedErr = null;
      await transactionController[ctrlMethod](
        { params: { id: '1' }, query: {} },
        createMockRes(),
        (e) => { passedErr = e; }
      );
      assert.ok(passedErr && passedErr.message === `Fail ${svcMethod}`);
    }
  } finally {
    Object.assign(transactionService, originals);
    computerSocketService.syncMemberSessionTime = origSyncSession;
  }
});


// ============================================================================
// 4. BONUS WALLET TRANSACTIONS & REVENUE EXCLUSION (PHASE 1)
// ============================================================================

test('[TRANSACTION-UNIT-06] TransactionService Unit - createBonusTopUpTransaction & createBonusWithdrawTransaction', async () => {
  const createdRecords = [];
  const mockMember = {
    member_id: 15,
    real_balance: 50000,
    bonus_balance: 20000,
    userInfo: { full_name: 'Hội Viên Bonus', status: 'ACTIVE', is_deleted: false }
  };
  const lockedMember = {
    member_id: 16,
    real_balance: 50000,
    bonus_balance: 20000,
    userInfo: { full_name: 'Hội Viên Bị Khóa', status: 'LOCKED', is_deleted: false }
  };

  const svc = new TransactionService(
    {
      runInTransaction: async (cb) => cb({}),
      create: async (d) => {
        const record = { transaction_id: 300 + createdRecords.length, ...d };
        createdRecords.push(record);
        return record;
      }
    },
    {
      findMemberWithLock: async (id) => {
        if (id === 15) return mockMember;
        if (id === 16) return lockedMember;
        return null;
      },
      findMemberByIdentifierWithLock: async () => mockMember,
      saveMember: async () => {}
    }
  );

  // Ca âm: payload sai, số tiền <= 0, < 1000đ, vượt hạn mức, thiếu member, thiếu processed_by, thiếu notes, XSS notes
  for (const badPayload of [
    null,
    [],
    { member_id: 15, amount: 0, notes: 'Test', processed_by: 1 },
    { member_id: 15, amount: -5000, notes: 'Test', processed_by: 1 },
    { member_id: 15, amount: 500, notes: 'Test', processed_by: 1 },
    { member_id: 15, amount: 200_000_000, notes: 'Test', processed_by: 1 },
    { amount: 10000, notes: 'Test', processed_by: 1 },
    { member_id: 15, amount: 10000, notes: 'Test' },
    { member_id: 15, amount: 10000, processed_by: 1 },
    { member_id: 15, amount: 10000, processed_by: 1, notes: '<script>alert(1)</script>' }
  ]) {
    await assert.rejects(() => svc.createBonusTopUpTransaction(badPayload), (err) => err.statusCode === 400);
  }

  // Ca âm: Tài khoản không tồn tại (404) & Tài khoản bị khóa LOCKED (400)
  await assert.rejects(
    () => svc.createBonusTopUpTransaction({ member_id: 999, amount: 10000, notes: 'Thưởng test', processed_by: 1 }),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () => svc.createBonusTopUpTransaction({ member_id: 16, amount: 10000, notes: 'Thưởng test', processed_by: 1 }),
    (err) => err.statusCode === 400 && err.message.includes('LOCKED')
  );

  // Ca dương: Tặng 30,000đ Bonus -> bonus_balance = 50,000, ghi BONUS_TOPUP + lưu notes
  const topupRes = await svc.createBonusTopUpTransaction({
    member_id: 15,
    amount: 30000,
    notes: 'Khuyến mãi khai trương',
    processed_by: 2
  });
  assert.strictEqual(topupRes.category, TransactionCategory.BONUS_TOPUP);
  assert.strictEqual(topupRes.payment_method, 'WALLET');
  assert.strictEqual(topupRes.notes, 'Khuyến mãi khai trương');
  assert.strictEqual(mockMember.bonus_balance, 50000);

  // Ca âm: Rút Bonus vượt số dư hiện có
  await assert.rejects(
    () => svc.createBonusWithdrawTransaction({ member_id: 15, amount: 90000, notes: 'Thu hồi vượt số dư', processed_by: 2 }),
    (err) => err.statusCode === 400 && err.message.includes('không đủ')
  );

  // Ca dương: Thu hồi 15,000đ Bonus tặng nhầm -> bonus_balance = 35,000, ghi BONUS_WITHDRAW
  const withdrawRes = await svc.createBonusWithdrawTransaction({
    member_id: 15,
    amount: 15000,
    notes: 'Thu hồi do nhập nhầm số tiền tặng',
    processed_by: 2
  });
  assert.strictEqual(withdrawRes.category, TransactionCategory.BONUS_WITHDRAW);
  assert.strictEqual(withdrawRes.notes, 'Thu hồi do nhập nhầm số tiền tặng');
  assert.strictEqual(mockMember.bonus_balance, 35000);
});

test('[TRANSACTION-UNIT-07] TransactionRepository Unit - SQL KPI query strictly excludes BONUS_TOPUP from revenue', async () => {
  let capturedSql = '';
  const repo = new TransactionRepository({
    FinancialTransaction: {
      findOne: async (query) => {
        const totalRevAttr = query.attributes.find((a) => Array.isArray(a) && a[1] === 'totalRevenue');
        capturedSql = JSON.stringify(totalRevAttr);
        return { totalRevenue: 0, totalTxnCount: 0 };
      }
    },
    sequelize: db.sequelize
  });

  await repo.getTodayKpiMetrics({});
  assert.ok(capturedSql.includes("`type` = 'INCOME'"), 'SQL phải kiểm tra type = INCOME');
  assert.ok(capturedSql.includes("AND `category` IN ('MEMBER_TOPUP', 'SERVICE_SALE', 'COMBO_PURCHASE')"), 'SQL phải dùng AND category IN (...) để loại trừ BONUS_TOPUP');
});
