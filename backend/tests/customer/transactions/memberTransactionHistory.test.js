const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const transactionRoutes = require('../../../src/routes/transactionRoutes');
const { authenticateToken } = require('../../../src/middleware/authMiddleware');
const {
  UserRole,
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  TransactionStatusEnum
} = require('../../../src/constants/enums');
const transactionController = require('../../../src/controllers/transactionController');
const transactionService = require('../../../src/services/transactionService');
const TransactionRepository = require('../../../src/repositories/transactionRepository');
const { ValidationError } = require('../../../src/utils/errors');

const { TransactionService } = transactionService;

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function runRoleGuard(middleware, role) {
  const res = createMockRes();
  let nextCalled = false;
  middleware({ user: { role } }, res, () => {
    nextCalled = true;
  });
  return { nextCalled, statusCode: res.statusCode };
}

describe('transactionRoutes - Vị trí & RBAC cho GET /my-transactions', () => {
  it('[CUSTOMER-TRANSACTIONS-01] đặt GET /my-transactions trước các route nội bộ/động và chỉ cho phép UserRole.MEMBER', () => {
    const routeLayers = transactionRoutes.stack.filter((layer) => layer.route);
    const myIdx = routeLayers.findIndex(
      (layer) => layer.route.path === '/my-transactions' && Boolean(layer.route.methods.get)
    );
    const adminListIdx = routeLayers.findIndex(
      (layer) => layer.route.path === '/' && Boolean(layer.route.methods.get)
    );
    const dynamicRefundIdx = routeLayers.findIndex(
      (layer) => layer.route.path === '/:id/refund' && Boolean(layer.route.methods.post)
    );

    assert.ok(myIdx >= 0, 'Route GET /my-transactions phải tồn tại');
    assert.ok(myIdx < adminListIdx, 'GET /my-transactions phải đứng trước GET /');
    assert.ok(myIdx < dynamicRefundIdx, 'GET /my-transactions phải đứng trước POST /:id/refund');

    const myLayer = routeLayers[myIdx];
    assert.strictEqual(myLayer.route.stack.length, 3);
    assert.strictEqual(myLayer.route.stack[0].handle, authenticateToken);
    assert.strictEqual(myLayer.route.stack[2].handle, transactionController.getMyTransactions);

    const roleGuard = myLayer.route.stack[1].handle;
    assert.strictEqual(runRoleGuard(roleGuard, UserRole.ADMIN).statusCode, 403);
    assert.strictEqual(runRoleGuard(roleGuard, UserRole.EMPLOYEE).statusCode, 403);
    assert.strictEqual(runRoleGuard(roleGuard, UserRole.MEMBER).nextCalled, true);
  });
});

describe('transactionController.getMyTransactions - Chống IDOR & whitelist query', () => {
  const originalGetMemberTransactions = transactionService.getMemberTransactions;

  afterEach(() => {
    transactionService.getMemberTransactions = originalGetMemberTransactions;
  });

  it('[CUSTOMER-TRANSACTIONS-02] lấy cứng req.user.member_id, bỏ qua memberId/used_by/search trong query và trả dữ liệu chuẩn', async () => {
    let capturedMemberId = null;
    let capturedQuery = null;

    transactionService.getMemberTransactions = async (memberId, query) => {
      capturedMemberId = memberId;
      capturedQuery = query;
      return {
        items: [{ transaction_id: 11, amount: 50000 }],
        pagination: { page: 2, limit: 20, totalItems: 1, totalPages: 1 },
        summary: {
          totalTopUp: 50000,
          totalWalletSpent: 0,
          totalDirectSpent: 0,
          totalRefunded: 0,
          totalCount: 1
        }
      };
    };

    const req = {
      user: { user_id: 99, member_id: 7, role: UserRole.MEMBER },
      query: {
        memberId: '2',
        member_id: '3',
        used_by: '4',
        search: 'admin-secret',
        page: '2',
        limit: '20',
        category: 'MEMBER_TOPUP',
        type: 'INCOME',
        paymentMethod: 'VIETQR',
        status: 'COMPLETED',
        startDate: '2026-12-01',
        endDate: '2026-12-20'
      }
    };
    const res = createMockRes();
    let forwardedError = null;

    await transactionController.getMyTransactions(req, res, (err) => {
      forwardedError = err;
    });

    assert.strictEqual(forwardedError, null);
    assert.strictEqual(capturedMemberId, 7);
    assert.strictEqual(Object.hasOwn(capturedQuery, 'memberId'), false);
    assert.strictEqual(Object.hasOwn(capturedQuery, 'member_id'), false);
    assert.strictEqual(Object.hasOwn(capturedQuery, 'used_by'), false);
    assert.strictEqual(Object.hasOwn(capturedQuery, 'search'), false);
    assert.strictEqual(capturedQuery.category, 'MEMBER_TOPUP');
    assert.strictEqual(capturedQuery.startDate, '2026-12-01');
    assert.strictEqual(res.body.status, 'success');
    assert.strictEqual(res.body.data.length, 1);
    assert.strictEqual(res.body.pagination.page, 2);
  });

  it('[CUSTOMER-TRANSACTIONS-03] trả 401 khi member_id thiếu/null/0/12abc (không fallback sang user_id) và chuyển lỗi service sang next()', async () => {
    let serviceCalled = false;
    transactionService.getMemberTransactions = async () => {
      serviceCalled = true;
      return { items: [], pagination: {}, summary: {} };
    };

    const invalidUsers = [
      { user_id: 10, role: UserRole.MEMBER },
      { user_id: 10, member_id: null, role: UserRole.MEMBER },
      { user_id: 10, member_id: '', role: UserRole.MEMBER },
      { user_id: 10, member_id: 0, role: UserRole.MEMBER },
      { user_id: 10, member_id: '12abc', role: UserRole.MEMBER }
    ];

    for (const user of invalidUsers) {
      let capturedErr = null;
      await transactionController.getMyTransactions({ user, query: {} }, createMockRes(), (err) => {
        capturedErr = err;
      });
      assert.ok(capturedErr instanceof Error);
      assert.strictEqual(capturedErr.statusCode, 401);
    }
    assert.strictEqual(serviceCalled, false);

    const boom = new Error('SERVICE_FAILURE');
    transactionService.getMemberTransactions = async () => {
      throw boom;
    };
    let forwarded = null;
    await transactionController.getMyTransactions(
      { user: { member_id: 7, role: UserRole.MEMBER }, query: {} },
      createMockRes(),
      (err) => {
        forwarded = err;
      }
    );
    assert.strictEqual(forwarded, boom);
  });
});

describe('TransactionRepository - Bộ lọc mới, findMemberTransactions & getMemberTransactionSummary', () => {
  it('[CUSTOMER-TRANSACTIONS-04] buildSearchFilters lọc memberId/usedBy (chặn 12abc), type, startDate/endDate, dateRange và regex TXN tuyến tính', () => {
    const repo = new TransactionRepository({ sequelize: {} });

    const whereMain = repo.buildSearchFilters({
      memberId: '15',
      type: 'income',
      category: 'member_topup',
      paymentMethod: 'vietqr',
      status: 'completed',
      dateRange: 'today',
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      search: 'TXN-00012'
    });
    assert.strictEqual(whereMain.used_by, 15);
    assert.strictEqual(whereMain.type, 'INCOME');
    assert.strictEqual(whereMain.category, 'MEMBER_TOPUP');
    assert.strictEqual(whereMain.payment_method, 'VIETQR');
    assert.strictEqual(whereMain.status, 'COMPLETED');
    assert.strictEqual(
      whereMain.created_at[Op.gte].toISOString(),
      new Date('2026-12-01T00:00:00.000+07:00').toISOString()
    );
    assert.strictEqual(
      whereMain.created_at[Op.lte].toISOString(),
      new Date('2026-12-20T23:59:59.999+07:00').toISOString()
    );
    assert.deepStrictEqual(whereMain[Op.or][0], { transaction_id: 12 });

    const whereInvalidId = repo.buildSearchFilters({ usedBy: '12abc', search: '42', dateRange: '7days' });
    assert.strictEqual(Object.hasOwn(whereInvalidId, 'used_by'), false);
    assert.deepStrictEqual(whereInvalidId[Op.or][0], { transaction_id: 42 });
    assert.ok(whereInvalidId.created_at[Op.gte] instanceof Date);

    const whereToday = repo.buildSearchFilters({ dateRange: 'today' });
    const where30Days = repo.buildSearchFilters({ dateRange: '30days' });
    const whereDateObj = repo.buildSearchFilters({ startDate: new Date('2026-12-10T00:00:00Z') });
    const whereBadDate = repo.buildSearchFilters({ startDate: 'invalid-date', dateRange: 'all' });
    assert.ok(whereToday.created_at[Op.gte] instanceof Date);
    assert.ok(where30Days.created_at[Op.gte] instanceof Date);
    assert.ok(whereDateObj.created_at[Op.gte] instanceof Date);
    assert.strictEqual(whereBadDate.created_at, undefined);
  });

  it('[CUSTOMER-TRANSACTIONS-05] findMemberTransactions khóa cứng used_by, chỉ chọn cột an toàn và clamp limit tối đa 50', async () => {
    let capturedOptions = null;
    const mockModels = {
      sequelize: {},
      FinancialTransaction: {
        findAndCountAll: async (opts) => {
          capturedOptions = opts;
          return { count: 0, rows: [] };
        }
      }
    };
    const repo = new TransactionRepository(mockModels);

    await repo.findMemberTransactions(
      7,
      { memberId: 999, usedBy: 888, search: 'leaked', category: 'MEMBER_TOPUP' },
      { page: 2, limit: 120 }
    );

    assert.strictEqual(capturedOptions.where.used_by, 7);
    assert.strictEqual(capturedOptions.where[Op.or], undefined);
    assert.strictEqual(capturedOptions.limit, 50);
    assert.strictEqual(capturedOptions.offset, 50);
    assert.strictEqual(capturedOptions.attributes.includes('notes'), false);
    assert.strictEqual(capturedOptions.attributes.includes('processed_by'), false);
    assert.ok(capturedOptions.attributes.includes('description'));
    assert.ok(capturedOptions.attributes.includes('txn_code'));
  });

  it('[CUSTOMER-TRANSACTIONS-06] getMemberTransactionSummary khóa cứng used_by và truy vấn đủ 5 chỉ số kể cả trừ REFUND_REVERSAL', async () => {
    let capturedOptions = null;
    const mockModels = {
      sequelize: {
        fn: (name, arg) => ({ fn: name, arg }),
        col: (name) => ({ col: name }),
        literal: (sql) => ({ literal: sql })
      },
      FinancialTransaction: {
        findOne: async (opts) => {
          capturedOptions = opts;
          return {
            totalCount: 4,
            totalTopUp: 100000,
            totalWalletSpent: 30000,
            totalDirectSpent: 20000,
            totalRefunded: 15000
          };
        }
      }
    };
    const repo = new TransactionRepository(mockModels);

    const summary = await repo.getMemberTransactionSummary(7, { memberId: 999, search: 'ignored' });
    assert.strictEqual(summary.totalWalletSpent, 30000);
    assert.strictEqual(summary.totalDirectSpent, 20000);
    assert.strictEqual(capturedOptions.where.used_by, 7);
    assert.strictEqual(capturedOptions.where[Op.or], undefined);
    assert.strictEqual(capturedOptions.raw, true);

    const aliases = capturedOptions.attributes.map((attr) => attr[1]);
    assert.deepStrictEqual(aliases, [
      'totalCount',
      'totalTopUp',
      'totalWalletSpent',
      'totalDirectSpent',
      'totalRefunded'
    ]);
    const walletSpentSql = capturedOptions.attributes[2][0].arg.literal;
    const directSpentSql = capturedOptions.attributes[3][0].arg.literal;
    const refundSql = capturedOptions.attributes[4][0].arg.literal;
    assert.match(walletSpentSql, /`payment_method` = 'WALLET'/);
    assert.match(directSpentSql, /COALESCE\(`payment_method`, ''\) != 'WALLET'/);
    assert.match(refundSql, /REFUND_REVERSAL/);
  });
});

describe('TransactionService.getMemberTransactions - Validate, DTO sạch & Summary', () => {
  it('[CUSTOMER-TRANSACTIONS-07] từ chối memberId, enum và khoảng ngày sai định dạng hoặc startDate > endDate bằng ValidationError (400)', async () => {
    const service = new TransactionService({
      findMemberTransactions: async () => ({ count: 0, rows: [] })
    });

    for (const badId of [null, '', 0, -5, '12abc']) {
      await assert.rejects(
        () => service.getMemberTransactions(badId, {}),
        (err) => err instanceof ValidationError && err.statusCode === 400
      );
    }

    const badQueries = [
      { category: 'INVALID_CAT' },
      { type: 'WRONG_TYPE' },
      { paymentMethod: 'CRYPTO' },
      { status: 'UNKNOWN' },
      { startDate: 'not-a-date' },
      { endDate: 'bad-end' },
      { startDate: '2026-12-25', endDate: '2026-12-01' }
    ];

    for (const query of badQueries) {
      await assert.rejects(
        () => service.getMemberTransactions(7, query),
        (err) => err instanceof ValidationError && err.statusCode === 400
      );
    }
  });

  it('[CUSTOMER-TRANSACTIONS-08] clamp limit <= 50, sanitize DTO (không lộ notes/processed_by, category rỗng -> null) và summary chuẩn', async () => {
    let capturedPagination = null;
    const mockRepo = {
      findMemberTransactions: async (_memberId, _filters, pagination) => {
        capturedPagination = pagination;
        return {
          count: 2,
          rows: [
            {
              transaction_id: 5,
              txn_code: null,
              type: TransactionType.INCOME,
              category: TransactionCategory.MEMBER_TOPUP,
              amount: '100000.00',
              payment_method: PaymentMethodEnum.VIETQR,
              status: TransactionStatusEnum.COMPLETED,
              description: 'Nạp tiền VietQR',
              notes: 'Ghi chú nội bộ chỉ admin thấy',
              processed_by: 1,
              order_id: null,
              created_at: '2026-12-20T10:00:00.000Z'
            },
            {
              transaction_id: 6,
              txn_code: 'ORD-00006',
              type: null,
              category: '',
              amount: 'invalid-amount',
              payment_method: null,
              status: null,
              description: '',
              notes: 'internal',
              processed_by: 2,
              order_id: 99,
              created_at: '2026-12-20T11:00:00.000Z'
            }
          ]
        };
      },
      getMemberTransactionSummary: async () => ({
        totalTopUp: '100000.4',
        totalWalletSpent: '30000',
        totalDirectSpent: '15000.6',
        totalRefunded: '-5000',
        totalCount: '2'
      })
    };

    const service = new TransactionService(mockRepo);
    const result = await service.getMemberTransactions('7', {
      page: '1',
      limit: '999',
      category: 'all',
      startDate: '2026-12-01',
      endDate: '2026-12-20'
    });

    assert.strictEqual(capturedPagination.limit, 50);
    assert.strictEqual(result.pagination.totalItems, 2);
    assert.strictEqual(result.pagination.totalPages, 1);

    const [first, second] = result.items;
    assert.strictEqual(first.txn_code, 'TXN-00005');
    assert.strictEqual(first.amount, 100000);
    assert.strictEqual(Object.hasOwn(first, 'notes'), false);
    assert.strictEqual(Object.hasOwn(first, 'processed_by'), false);
    assert.strictEqual(Object.hasOwn(first, 'memberInfo'), false);

    assert.strictEqual(second.category, null);
    assert.strictEqual(second.type, null);
    assert.strictEqual(second.amount, 0);
    assert.strictEqual(second.order_id, 99);

    assert.deepStrictEqual(result.summary, {
      totalTopUp: 100000,
      totalWalletSpent: 30000,
      totalDirectSpent: 15001,
      totalRefunded: 0,
      totalCount: 2
    });
  });

  it('[CUSTOMER-TRANSACTIONS-09] fallback an toàn về summary 0 khi repository không định nghĩa getMemberTransactionSummary', async () => {
    const service = new TransactionService({
      findMemberTransactions: async () => ({ count: 0, rows: [] })
    });

    const result = await service.getMemberTransactions(7, {});
    assert.deepStrictEqual(result.items, []);
    assert.strictEqual(result.pagination.totalPages, 0);
    assert.deepStrictEqual(result.summary, {
      totalTopUp: 0,
      totalWalletSpent: 0,
      totalDirectSpent: 0,
      totalRefunded: 0,
      totalCount: 0
    });
  });
});