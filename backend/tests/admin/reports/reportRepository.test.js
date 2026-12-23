const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { ReportRepository } = require('../../../src/repositories/reportRepository');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentStatus,
  PaymentMethodEnum,
  OrderStatus
} = require('../../../src/constants/enums');

function createMockModels(overrides = {}) {
  const calls = {
    ftFindAll: [],
    ftFindAndCountAll: [],
    soiFindAll: [],
    srFindAll: [],
    srFindAndCountAll: [],
    rsFindAll: [],
    siFindAll: [],
    soFindAll: [],
    soFindAndCountAll: []
  };

  const models = {
    sequelize: {
      col: (name) => ({ __col: name }),
      fn: (fnName, arg) => ({ __fn: fnName, arg }),
      literal: (expr) => ({ __literal: expr })
    },
    Member: { name: 'Member' },
    User: { name: 'User' },
    Computer: { name: 'Computer' },
    RemotePairing: { name: 'RemotePairing' },
    ComboPackage: { name: 'ComboPackage' },
    ComboItem: { name: 'ComboItem' },
    ServiceOrder: {
      name: 'ServiceOrder',
      findAll: async (opts) => {
        calls.soFindAll.push(opts);
        return [{ order_id: 46, combo_id: 3, total_amount: '40000' }];
      },
      findAndCountAll: async (opts) => {
        calls.soFindAndCountAll.push(opts);
        return { count: 1, rows: [{ order_id: 45 }] };
      }
    },
    ServiceItem: {
      name: 'ServiceItem',
      findAll: async (opts) => {
        calls.siFindAll.push(opts);
        return [{ service_item_id: 2, name: 'Sting', stock_quantity: 3 }];
      }
    },
    ServiceCategory: { name: 'ServiceCategory' },
    RentalSession: {
      findAll: async (opts) => {
        calls.rsFindAll.push(opts);
        if (overrides.rsFindAll) return overrides.rsFindAll(opts);
        return [{ rental_session_id: 10, status: 'ENDED', total_amount: '25000' }];
      }
    },
    FinancialTransaction: {
      findAll: async (opts) => {
        calls.ftFindAll.push(opts);
        if (overrides.ftFindAll) return overrides.ftFindAll(opts);
        return [{ transaction_id: 1 }];
      },
      findAndCountAll: async (opts) => {
        calls.ftFindAndCountAll.push(opts);
        return { count: 1, rows: [{ transaction_id: 1 }] };
      }
    },
    ServiceOrderItem: {
      findAll: async (opts) => {
        calls.soiFindAll.push(opts);
        return [{ order_id: 10, item_name: 'Sting' }];
      }
    },
    SupportRequest: {
      findAll: async (opts) => {
        calls.srFindAll.push(opts);
        return [{ request_id: 1, type: 'FEEDBACK', status: 'RESOLVED', rating: 5 }];
      },
      findAndCountAll: async (opts) => {
        calls.srFindAndCountAll.push(opts);
        return { count: 1, rows: [{ request_id: 1 }] };
      }
    }
  };

  return { models, calls };
}

const START_DATE = new Date('2026-11-01T00:00:00.000Z');
const END_DATE = new Date('2026-11-30T23:59:59.999Z');

describe('ReportRepository - Tổng quan, hàng hóa, Top nạp tiền và Top chi tiêu thực tế', () => {
  it('[REPORT-REPOSITORY-01] getCompletedTransactionsForOverview và getSoldOrderItemsRaw truy vấn đúng điều kiện', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const txRows = await repo.getCompletedTransactionsForOverview(START_DATE, END_DATE);
    assert.strictEqual(txRows.length, 1);
    const txOpts = calls.ftFindAll[0];
    assert.strictEqual(txOpts.where.status, TransactionStatusEnum.COMPLETED);
    assert.strictEqual(txOpts.where.created_at[Op.gte], START_DATE);
    assert.strictEqual(txOpts.where.created_at[Op.lte], END_DATE);
    assert.deepStrictEqual(txOpts.order, [['created_at', 'ASC']]);

    const itemRows = await repo.getSoldOrderItemsRaw(START_DATE, END_DATE);
    assert.strictEqual(itemRows.length, 1);
    const itemOpts = calls.soiFindAll[0];
    assert.strictEqual(itemOpts.raw, true);
    assert.strictEqual(itemOpts.nest, true);
    assert.deepStrictEqual(itemOpts.include[0].where.payment_status[Op.in], [PaymentStatus.PAID, 'REFUNDED']);
    assert.strictEqual(itemOpts.include[0].where.status[Op.ne], OrderStatus.CANCELLED);
  });

  it('[REPORT-REPOSITORY-02] getTopVipMembers chuẩn hóa limit an toàn và group đúng các cột tránh ONLY_FULL_GROUP_BY', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    await repo.getTopVipMembers(START_DATE, END_DATE);
    await repo.getTopVipMembers(START_DATE, END_DATE, 10);
    await repo.getTopVipMembers(START_DATE, END_DATE, -5);
    await repo.getTopVipMembers(START_DATE, END_DATE, 'invalid');

    assert.strictEqual(calls.ftFindAll[0].limit, 50);
    assert.strictEqual(calls.ftFindAll[1].limit, 10);
    assert.strictEqual(calls.ftFindAll[2].limit, 1);
    assert.strictEqual(calls.ftFindAll[3].limit, 50);
    assert.strictEqual(calls.ftFindAll[0].where.used_by[Op.ne], null);
    assert.strictEqual(calls.ftFindAll[0].group.length, 4);
  });

  it('[REPORT-REPOSITORY-03] getTopSpendingMembers lọc mã hội viên khác null, đủ Member->User ở cả 2 truy vấn, tương thích ONLY_FULL_GROUP_BY và giữ đủ tên hội viên chỉ chơi giờ', async () => {
    const { models, calls } = createMockModels({
      ftFindAll: () => [
        {
          memberId: 5,
          name: 'Nguyễn Minh Quân',
          username: 'minhquan',
          type: TransactionType.INCOME,
          category: TransactionCategory.SERVICE_SALE,
          totalAmount: '60000'
        },
        {
          memberId: 5,
          name: 'Nguyễn Minh Quân',
          username: 'minhquan',
          type: TransactionType.INCOME,
          category: TransactionCategory.COMBO_PURCHASE,
          totalAmount: '50000'
        },
        {
          memberId: 5,
          name: 'Nguyễn Minh Quân',
          username: 'minhquan',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          totalAmount: '20000'
        },
        {
          memberId: 5,
          name: 'Nguyễn Minh Quân',
          username: 'minhquan',
          type: TransactionType.INCOME,
          category: TransactionCategory.REFUND_REVERSAL,
          totalAmount: '5000'
        },
        // Dòng số tiền 0 hoặc thiếu memberId bị bỏ qua an toàn
        { memberId: 0, name: 'Ghost', username: 'ghost', type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, totalAmount: '10000' },
        { memberId: 8, name: 'Zero', username: 'zero', type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, totalAmount: '0' }
      ],
      rsFindAll: () => [
        { memberId: 5, name: 'Nguyễn Minh Quân', username: 'minhquan', sessionSpend: '25000' },
        // Hội viên chỉ phát sinh tiền giờ chơi từ số dư nạp kỳ trước (không có dòng FinancialTransaction trong kỳ)
        { memberId: 9, name: 'Trần Văn Nam', username: 'vannam', sessionSpend: '140000' },
        { memberId: 0, name: 'Invalid', username: '', sessionSpend: '15000' },
        { memberId: 10, name: 'ZeroSession', username: 'zs', sessionSpend: '0' }
      ]
    });

    const repo = new ReportRepository(models);
    const ranked = await repo.getTopSpendingMembers(START_DATE, END_DATE, 10);

    // Kiểm tra điều kiện SQL của Truy vấn 1 (FinancialTransaction)
    const ftOpts = calls.ftFindAll[0];
    assert.strictEqual(ftOpts.where.used_by[Op.ne], null);
    assert.strictEqual(ftOpts.include[0].as, 'memberInfo');
    assert.strictEqual(ftOpts.include[0].required, true);
    assert.strictEqual(ftOpts.include[0].include[0].as, 'userInfo');
    assert.strictEqual(ftOpts.group.length, 6);
    assert.strictEqual(ftOpts.raw, true);
    assert.strictEqual(ftOpts.subQuery, false);

    // Kiểm tra điều kiện SQL của Truy vấn 2 (RentalSession)
    const rsOpts = calls.rsFindAll[0];
    assert.strictEqual(rsOpts.where.member_id[Op.ne], null);
    assert.strictEqual(rsOpts.where.total_amount[Op.gt], 0);
    assert.strictEqual(rsOpts.include[0].as, 'member');
    assert.strictEqual(rsOpts.include[0].required, true);
    assert.strictEqual(rsOpts.include[0].include[0].as, 'userInfo');
    assert.strictEqual(rsOpts.group.length, 4);
    assert.strictEqual(rsOpts.raw, true);
    assert.strictEqual(rsOpts.subQuery, false);

    // Kiểm tra kết quả gộp và sắp xếp giảm dần theo tổng chi tiêu thực
    assert.strictEqual(ranked.length, 2);
    assert.strictEqual(ranked[0].memberId, 9);
    assert.strictEqual(ranked[0].name, 'Trần Văn Nam');
    assert.strictEqual(ranked[0].username, 'vannam');
    assert.strictEqual(ranked[0].sessionSpend, 140000);
    assert.strictEqual(ranked[0].totalSpend, 140000);

    // Member #5: (60k + 50k - (20k - 5k)) + 25k = 120k
    assert.strictEqual(ranked[1].memberId, 5);
    assert.strictEqual(ranked[1].serviceSpend, 60000);
    assert.strictEqual(ranked[1].comboSpend, 50000);
    assert.strictEqual(ranked[1].netRefundDeducted, 15000);
    assert.strictEqual(ranked[1].sessionSpend, 25000);
    assert.strictEqual(ranked[1].totalSpend, 120000);
  });
});

describe('ReportRepository - Phân trang Doanh thu, Ví hội viên/Khuyến mãi và Đơn hàng', () => {
  it('[REPORT-REPOSITORY-04] getRevenueTransactionsPaginated áp dụng mặc định 6 danh mục và chỉ nhận bộ lọc hợp lệ', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE);
    assert.strictEqual(calls.ftFindAndCountAll[0].where.category[Op.in].length, 6);

    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 15,
      category: TransactionCategory.SERVICE_SALE,
      paymentMethod: PaymentMethodEnum.WALLET
    });
    assert.strictEqual(calls.ftFindAndCountAll[1].where.category, TransactionCategory.SERVICE_SALE);
    assert.strictEqual(calls.ftFindAndCountAll[1].where.payment_method, PaymentMethodEnum.WALLET);
    assert.strictEqual(calls.ftFindAndCountAll[1].offset, 15);

    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE, {
      category: TransactionCategory.BONUS_TOPUP,
      paymentMethod: 'UNKNOWN_METHOD'
    });
    assert.strictEqual(Array.isArray(calls.ftFindAndCountAll[2].where.category[Op.in]), true);
    assert.strictEqual(calls.ftFindAndCountAll[2].where.payment_method, undefined);
  });

  it('[REPORT-REPOSITORY-05] getRealWalletTransactionsPaginated và getBonusWalletTransactionsPaginated hỗ trợ đủ movementType và search', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE);
    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 10,
      movementType: 'TOPUP',
      search: '#45'
    });
    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'SPEND', search: 'minhquan' });
    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'REFUND' });
    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'ADJUSTMENT' });

    assert.strictEqual(calls.ftFindAndCountAll[0].where[Op.and].length, 3);
    assert.strictEqual(calls.ftFindAndCountAll[1].where[Op.and].length, 4);
    assert.strictEqual(calls.ftFindAndCountAll[1].subQuery, false);
    assert.strictEqual(calls.ftFindAndCountAll[1].where[Op.and][3][Op.or].length, 7);
    assert.strictEqual(calls.ftFindAndCountAll[2].where[Op.and][2].payment_method, PaymentMethodEnum.WALLET);
    assert.strictEqual(calls.ftFindAndCountAll[3].where[Op.and][2].category, TransactionCategory.REFUND);
    assert.strictEqual(calls.ftFindAndCountAll[4].where[Op.and][2][Op.or].length, 2);

    await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE);
    await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 5,
      movementType: 'TOPUP',
      search: 'khuyenmai'
    });
    await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'ADJUSTMENT' });
    const emptySpend = await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'SPEND' });
    const emptyRefund = await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE, { movementType: 'REFUND' });

    assert.strictEqual(calls.ftFindAndCountAll[6].subQuery, false);
    assert.strictEqual(calls.ftFindAndCountAll[7].where[Op.and][2][Op.or][0].category, TransactionCategory.BONUS_WITHDRAW);
    assert.deepStrictEqual(emptySpend, { count: 0, rows: [] });
    assert.deepStrictEqual(emptyRefund, { count: 0, rows: [] });
  });

  it('[REPORT-REPOSITORY-06] getServiceOrdersPaginated và getSoldCombosRaw lọc PAID/REFUNDED, tách orderKind và include comboItems', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const res = await repo.getServiceOrdersPaginated(START_DATE, END_DATE, { page: 2, limit: 15 });
    assert.strictEqual(res.count, 1);
    const opts = calls.soFindAndCountAll[0];
    assert.strictEqual(opts.where.status[Op.ne], OrderStatus.CANCELLED);
    assert.deepStrictEqual(opts.where.payment_status[Op.in], [PaymentStatus.PAID, 'REFUNDED']);
    assert.strictEqual(opts.include.length, 5);

    await repo.getServiceOrdersPaginated(START_DATE, END_DATE, { orderKind: 'SERVICE' });
    await repo.getServiceOrdersPaginated(START_DATE, END_DATE, { orderKind: 'COMBO' });
    assert.strictEqual(calls.soFindAndCountAll[1].where.combo_id, null);
    assert.strictEqual(calls.soFindAndCountAll[2].where.combo_id[Op.ne], null);

    const combos = await repo.getSoldCombosRaw(START_DATE, END_DATE);
    assert.strictEqual(combos.length, 1);
    assert.strictEqual(calls.soFindAll[0].include[0].include[0].as, 'comboItems');
  });
});

describe('ReportRepository - Hỗ trợ, Hoàn tiền, Phiên chơi và Tồn kho thấp', () => {
  it('[REPORT-REPOSITORY-07] getSupportRequestsSummaryRaw, getSupportRequestsPaginated, getRefundTransactionsPaginated và getExistingReversalCodes hoạt động chính xác', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const summary = await repo.getSupportRequestsSummaryRaw(START_DATE, END_DATE);
    assert.strictEqual(summary.length, 1);

    await repo.getSupportRequestsPaginated(START_DATE, END_DATE);
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE, { supportType: 'ALL', supportStatus: 'ALL' });
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 10,
      supportType: 'ORDER_DISPUTE',
      supportStatus: 'RESOLVED'
    });
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE, { supportType: 'INCIDENTS' });

    assert.strictEqual(calls.srFindAndCountAll[2].where.type, 'ORDER_DISPUTE');
    assert.strictEqual(calls.srFindAndCountAll[2].where.status, 'RESOLVED');
    assert.deepStrictEqual(calls.srFindAndCountAll[3].where.type[Op.in], ['MACHINE_SUPPORT', 'ORDER_DISPUTE']);

    await repo.getRefundTransactionsPaginated(START_DATE, END_DATE);
    await repo.getRefundTransactionsPaginated(START_DATE, END_DATE, { page: 2, limit: 12 });
    assert.strictEqual(calls.ftFindAndCountAll[1].offset, 12);

    assert.deepStrictEqual(await repo.getExistingReversalCodes(), []);
    assert.deepStrictEqual(await repo.getExistingReversalCodes([]), []);
    assert.deepStrictEqual(await repo.getExistingReversalCodes(null), []);
    const found = await repo.getExistingReversalCodes(['REV-101']);
    assert.strictEqual(found.length, 1);
    assert.deepStrictEqual(calls.ftFindAll[0].where.txn_code[Op.in], ['REV-101']);
  });

  it('[REPORT-REPOSITORY-08] getRentalSessionsInRange và getLowStockServiceItems lọc và chuẩn hóa tham số an toàn', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const sessions = await repo.getRentalSessionsInRange(START_DATE, END_DATE);
    assert.strictEqual(sessions.length, 1);
    assert.strictEqual(calls.rsFindAll[0].include.length, 2);

    const lowStock = await repo.getLowStockServiceItems();
    await repo.getLowStockServiceItems(5);
    await repo.getLowStockServiceItems(-3);
    await repo.getLowStockServiceItems('abc');

    assert.strictEqual(lowStock.length, 1);
    assert.strictEqual(calls.siFindAll[0].where.stock_quantity[Op.lte], 10);
    assert.strictEqual(calls.siFindAll[1].where.stock_quantity[Op.lte], 5);
    assert.strictEqual(calls.siFindAll[2].where.stock_quantity[Op.lte], 0);
    assert.strictEqual(calls.siFindAll[3].where.stock_quantity[Op.lte], 10);
  });
});