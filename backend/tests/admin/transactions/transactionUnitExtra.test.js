const test = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { TransactionService } = require('../../../src/services/transactionService');
const TransactionRepository = require('../../../src/repositories/transactionRepository');
const transactionController = require('../../../src/controllers/transactionController');
const transactionService = require('../../../src/services/transactionService');
const computerSocketService = require('../../../src/services/computerSocketService');
const db = require('../../../src/models');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentMethodEnum
} = require('../../../src/constants/enums');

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

test('TransactionService Unit - createTopUpTransaction & createWithdrawTransaction edge validations', async () => {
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

test('TransactionService Unit - refundTransaction & getAllTransactions boundary/error handling', async () => {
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

test('TransactionRepository Unit - filter normalization and pagination clamping', async () => {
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

test('FinancialTransaction Model Unit - record() and cancel() persist helpers', async () => {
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

test('TransactionController Unit - createWithdraw & error propagation to next()', async () => {
  const originals = {
    getAllTransactions: transactionService.getAllTransactions,
    createTopUpTransaction: transactionService.createTopUpTransaction,
    createWithdrawTransaction: transactionService.createWithdrawTransaction,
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

    // Error forwarding across all 4 controller methods
    for (const [ctrlMethod, svcMethod] of Object.entries({
      getTransactions: 'getAllTransactions',
      createTopUp: 'createTopUpTransaction',
      createWithdraw: 'createWithdrawTransaction',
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


test('TransactionRepository Unit - SQL KPI query strictly counts real revenue categories', async () => {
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
  assert.ok(capturedSql.includes("AND `category` IN ('MEMBER_TOPUP', 'SERVICE_SALE', 'COMBO_PURCHASE')"), 'SQL phải dùng AND category IN (...)');
});

test('TransactionRepository Unit - findReversedTxnCodes xử lý mảng rỗng/không hợp lệ và truy vấn Op.in chuẩn', async () => {
  let findAllCalls = 0;
  let capturedQuery = null;
  const repo = new TransactionRepository({
    FinancialTransaction: {
      findAll: async (query) => {
        findAllCalls += 1;
        capturedQuery = query;
        return [{ txn_code: 'REV-10' }, { txn_code: null }];
      }
    },
    sequelize: db.sequelize
  });

  const emptySet = await repo.findReversedTxnCodes([]);
  const invalidSet = await repo.findReversedTxnCodes(['abc', 0, -5, null]);
  assert.strictEqual(emptySet.size, 0);
  assert.strictEqual(invalidSet.size, 0);
  assert.strictEqual(findAllCalls, 0);

  const validSet = await repo.findReversedTxnCodes([10, '25', 'invalid', 0]);
  assert.strictEqual(findAllCalls, 1);
  assert.strictEqual(capturedQuery.where.category, 'REFUND_REVERSAL');
  assert.deepStrictEqual(capturedQuery.where.txn_code[Op.in], ['REV-10', 'REV-25']);
  assert.strictEqual(capturedQuery.raw, true);
  assert.strictEqual(validSet.has('REV-10'), true);
  assert.strictEqual(validSet.size, 1);
});

test('TransactionService Unit - getAllTransactions gắn đầy đủ metadata hoàn tiền, nguồn khiếu nại và trạng thái isReversed', async () => {
  let capturedRefundIds = null;
  const mockRows = [
    {
      transaction_id: 501,
      txn_code: 'REF-00501',
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      amount: '25000',
      payment_method: PaymentMethodEnum.WALLET,
      status: TransactionStatusEnum.COMPLETED,
      used_by: 7,
      order_id: 88,
      description: 'Hoàn đơn #88',
      notes: '[Phiếu #42] Khách đổi ý [Món: 1x Sting - Hoàn kho]',
      created_at: '2026-12-20T09:00:00.000Z'
    },
    {
      transaction_id: 502,
      txn_code: 'REF-00502',
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      amount: '15000',
      payment_method: PaymentMethodEnum.CASH,
      status: TransactionStatusEnum.COMPLETED,
      used_by: 7,
      order_id: 89,
      description: 'Nhân viên bấm nhầm',
      notes: null,
      created_at: '2026-12-20T09:10:00.000Z'
    },
    {
      transaction_id: 503,
      txn_code: 'REV-501',
      type: TransactionType.INCOME,
      category: TransactionCategory.REFUND_REVERSAL,
      amount: '25000',
      payment_method: PaymentMethodEnum.WALLET,
      status: TransactionStatusEnum.COMPLETED,
      used_by: 7,
      order_id: 88,
      description: 'Thu hồi hoàn đơn #88',
      notes: 'Hủy hoàn nhầm',
      created_at: '2026-12-20T09:20:00.000Z'
    },
    {
      transaction_id: 504,
      txn_code: 'TXN-00504',
      type: TransactionType.INCOME,
      category: TransactionCategory.MEMBER_TOPUP,
      amount: '100000',
      payment_method: PaymentMethodEnum.VIETQR,
      status: TransactionStatusEnum.COMPLETED,
      used_by: 7,
      order_id: null,
      description: 'Nạp ví VietQR',
      notes: '',
      created_at: '2026-12-20T09:30:00.000Z'
    }
  ];

  const svc = new TransactionService({
    buildSearchFilters: () => ({}),
    findAndCountAllWithAssociations: async () => ({ count: mockRows.length, rows: mockRows }),
    getTodayKpiMetrics: async () => ({ totalRevenue: 100000, totalTxnCount: 4 }),
    getYesterdayRevenue: async () => ({ yesterdayRevenue: 0 }),
    findReversedTxnCodes: async (ids) => {
      capturedRefundIds = ids;
      return new Set(['REV-501']);
    }
  });

  const result = await svc.getAllTransactions({ page: 1, limit: 10 });
  assert.deepStrictEqual(capturedRefundIds, [501, 502]);
  assert.strictEqual(result.transactions.length, 4);

  const [refundComplaint, refundCounter, reversal, topup] = result.transactions;
  assert.strictEqual(refundComplaint.orderId, 88);
  assert.strictEqual(refundComplaint.ticketId, 42);
  assert.strictEqual(refundComplaint.refundSource, 'COMPLAINT');
  assert.strictEqual(refundComplaint.cleanReason, '[Phiếu #42] Khách đổi ý');
  assert.strictEqual(refundComplaint.inventoryHandling, 'Món: 1x Sting - Hoàn kho');
  assert.strictEqual(refundComplaint.isReversed, true);

  assert.strictEqual(refundCounter.orderId, 89);
  assert.strictEqual(refundCounter.ticketId, null);
  assert.strictEqual(refundCounter.refundSource, 'COUNTER');
  assert.strictEqual(refundCounter.cleanReason, 'Nhân viên bấm nhầm');
  assert.strictEqual(refundCounter.inventoryHandling, 'Không biến động kho');
  assert.strictEqual(refundCounter.isReversed, false);

  assert.strictEqual(reversal.orderId, 88);
  assert.strictEqual(reversal.refundSource, 'COUNTER');
  assert.strictEqual(reversal.isReversed, false);

  assert.strictEqual(topup.orderId, null);
  assert.strictEqual(topup.ticketId, null);
  assert.strictEqual(topup.refundSource, null);
  assert.strictEqual(topup.cleanReason, null);
  assert.strictEqual(topup.inventoryHandling, null);
  assert.strictEqual(topup.isReversed, false);
});

