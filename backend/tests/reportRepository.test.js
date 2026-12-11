const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');
const { ReportRepository } = require('../src/repositories/reportRepository');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentStatus,
  PaymentMethodEnum,
  OrderStatus
} = require('../src/constants/enums');

function createMockModels() {
  const calls = {
    ftFindAll: [],
    ftFindAndCountAll: [],
    soiFindAll: [],
        srFindAll: [],
    srFindAndCountAll: [],
    rsFindAll: [],
    siFindAll: []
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
    ServiceOrder: { name: 'ServiceOrder' },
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
        return [{ rental_session_id: 10, status: 'ENDED', total_amount: '25000' }];
      }
    },
    FinancialTransaction: {
      findAll: async (opts) => {
        calls.ftFindAll.push(opts);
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

describe('ReportRepository - Truy vấn tổng quan, hàng hóa và Top hội viên', () => {
  it('getCompletedTransactionsForOverview truy vấn giao dịch COMPLETED trong khoảng thời gian theo thứ tự tăng dần', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const rows = await repo.getCompletedTransactionsForOverview(START_DATE, END_DATE);

    assert.strictEqual(rows.length, 1);
    const opts = calls.ftFindAll[0];
    assert.strictEqual(opts.where.status, TransactionStatusEnum.COMPLETED);
    assert.strictEqual(opts.where.created_at[Op.gte], START_DATE);
    assert.strictEqual(opts.where.created_at[Op.lte], END_DATE);
    assert.deepStrictEqual(opts.order, [['created_at', 'ASC']]);
    assert.strictEqual(opts.raw, true);
  });

  it('getSoldOrderItemsRaw join ServiceOrder (loại CANCELLED) và ServiceItem/ServiceCategory ở dạng raw+nest', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const rows = await repo.getSoldOrderItemsRaw(START_DATE, END_DATE);

    assert.strictEqual(rows.length, 1);
    const opts = calls.soiFindAll[0];
    assert.strictEqual(opts.raw, true);
    assert.strictEqual(opts.nest, true);
    assert.strictEqual(opts.include.length, 2);

    const orderInclude = opts.include[0];
    assert.strictEqual(orderInclude.as, 'order');
    assert.strictEqual(orderInclude.required, true);
    assert.deepStrictEqual(orderInclude.where.payment_status[Op.in], [PaymentStatus.PAID, 'REFUNDED']);
    assert.strictEqual(orderInclude.where.status[Op.ne], OrderStatus.CANCELLED);

    const itemInclude = opts.include[1];
    assert.strictEqual(itemInclude.as, 'serviceItem');
    assert.strictEqual(itemInclude.required, false);
    assert.strictEqual(itemInclude.include[0].model, models.ServiceCategory);
  });

  it('getTopVipMembers chuẩn hóa limit an toàn (mặc định 50, tối thiểu 1) và group đúng các cột tránh ONLY_FULL_GROUP_BY', async () => {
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

    const firstOpts = calls.ftFindAll[0];
    assert.strictEqual(firstOpts.where.type, TransactionType.INCOME);
    assert.strictEqual(firstOpts.where.category, TransactionCategory.MEMBER_TOPUP);
    assert.strictEqual(firstOpts.where.status, TransactionStatusEnum.COMPLETED);
    assert.strictEqual(firstOpts.raw, true);
    assert.strictEqual(firstOpts.subQuery, false);
    assert.strictEqual(firstOpts.group.length, 4);
  });
});

describe('ReportRepository - Phân trang Tab Doanh thu & Sổ quỹ Ví Real/Bonus', () => {
  it('getRevenueTransactionsPaginated áp dụng mặc định 6 danh mục và chỉ nhận bộ lọc hợp lệ', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    // Mặc định không truyền bộ lọc
    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE);
    const defaultOpts = calls.ftFindAndCountAll[0];
    assert.strictEqual(defaultOpts.limit, 20);
    assert.strictEqual(defaultOpts.offset, 0);
    assert.strictEqual(defaultOpts.distinct, true);
    assert.strictEqual(defaultOpts.where.category[Op.in].length, 6);
    assert.strictEqual(defaultOpts.where.payment_method, undefined);
    assert.strictEqual(defaultOpts.include.length, 3);

    // Bộ lọc hợp lệ
    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 15,
      category: TransactionCategory.SERVICE_SALE,
      paymentMethod: PaymentMethodEnum.WALLET
    });
    const filteredOpts = calls.ftFindAndCountAll[1];
    assert.strictEqual(filteredOpts.where.category, TransactionCategory.SERVICE_SALE);
    assert.strictEqual(filteredOpts.where.payment_method, PaymentMethodEnum.WALLET);
    assert.strictEqual(filteredOpts.offset, 15);

    // Bộ lọc không thuộc danh sách cho phép -> bỏ qua an toàn
    await repo.getRevenueTransactionsPaginated(START_DATE, END_DATE, {
      category: TransactionCategory.BONUS_TOPUP,
      paymentMethod: 'UNKNOWN_METHOD'
    });
    const ignoredOpts = calls.ftFindAndCountAll[2];
    assert.strictEqual(Array.isArray(ignoredOpts.where.category[Op.in]), true);
    assert.strictEqual(ignoredOpts.where.payment_method, undefined);
  });

  it('getRealWalletTransactionsPaginated và getBonusWalletTransactionsPaginated dựng đúng điều kiện Op.or & phân trang', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE);
    await repo.getRealWalletTransactionsPaginated(START_DATE, END_DATE, { page: 3, limit: 10 });
    await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE);
    await repo.getBonusWalletTransactionsPaginated(START_DATE, END_DATE, { page: 2, limit: 5 });

    const realDefault = calls.ftFindAndCountAll[0];
    assert.strictEqual(realDefault.limit, 20);
    assert.strictEqual(realDefault.offset, 0);
    assert.strictEqual(realDefault.include.length, 3);
    assert.strictEqual(realDefault.where[Op.or].length, 2);
    assert.strictEqual(realDefault.where[Op.or][1].payment_method, PaymentMethodEnum.WALLET);

    const realPage3 = calls.ftFindAndCountAll[1];
    assert.strictEqual(realPage3.offset, 20);

    const bonusDefault = calls.ftFindAndCountAll[2];
    assert.strictEqual(bonusDefault.include.length, 2);
    assert.strictEqual(bonusDefault.where[Op.or].length, 2);
    assert.strictEqual(bonusDefault.where[Op.or][1].category, TransactionCategory.OTHER);
    assert.strictEqual(bonusDefault.where[Op.or][1][Op.or].length, 6);

    const bonusPage2 = calls.ftFindAndCountAll[3];
    assert.strictEqual(bonusPage2.limit, 5);
    assert.strictEqual(bonusPage2.offset, 5);
  });
});

describe('ReportRepository - Tab Hỗ trợ, Hoàn tiền & Kiểm tra đảo hoàn tiền', () => {
  it('getSupportRequestsSummaryRaw và getSupportRequestsPaginated lọc chính xác theo supportType/supportStatus', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const summary = await repo.getSupportRequestsSummaryRaw(START_DATE, END_DATE);
    assert.strictEqual(summary.length, 1);
    assert.deepStrictEqual(calls.srFindAll[0].attributes, ['request_id', 'type', 'status', 'rating']);
    assert.strictEqual(calls.srFindAll[0].raw, true);

    // Trường hợp ALL / mặc định không thêm filter type, status
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE);
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE, {
      supportType: 'ALL',
      supportStatus: 'ALL'
    });
    assert.strictEqual(calls.srFindAndCountAll[0].where.type, undefined);
    assert.strictEqual(calls.srFindAndCountAll[1].where.status, undefined);

    // Trường hợp lọc cụ thể
    await repo.getSupportRequestsPaginated(START_DATE, END_DATE, {
      page: 2,
      limit: 10,
      supportType: 'ORDER_DISPUTE',
      supportStatus: 'RESOLVED'
    });
    const specificOpts = calls.srFindAndCountAll[2];
    assert.strictEqual(specificOpts.where.type, 'ORDER_DISPUTE');
    assert.strictEqual(specificOpts.where.status, 'RESOLVED');
    assert.strictEqual(specificOpts.offset, 10);
    assert.strictEqual(specificOpts.include.length, 4);
  });

  it('getRefundTransactionsPaginated truy vấn REFUND + REFUND_REVERSAL và getExistingReversalCodes xử lý cả mảng rỗng lẫn có mã', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    await repo.getRefundTransactionsPaginated(START_DATE, END_DATE);
    await repo.getRefundTransactionsPaginated(START_DATE, END_DATE, { page: 2, limit: 12 });

    const refundOpts = calls.ftFindAndCountAll[1];
    assert.deepStrictEqual(refundOpts.where.category[Op.in], [
      TransactionCategory.REFUND,
      TransactionCategory.REFUND_REVERSAL
    ]);
    assert.strictEqual(refundOpts.limit, 12);
    assert.strictEqual(refundOpts.offset, 12);
    assert.strictEqual(refundOpts.include.length, 3);

    // Mảng rỗng hoặc không phải mảng -> trả [] ngay, không gọi DB
    assert.deepStrictEqual(await repo.getExistingReversalCodes(), []);
    assert.deepStrictEqual(await repo.getExistingReversalCodes([]), []);
    assert.deepStrictEqual(await repo.getExistingReversalCodes(null), []);
    assert.strictEqual(calls.ftFindAll.length, 0);

    // Mảng có mã -> gọi FinancialTransaction.findAll đúng điều kiện
    const found = await repo.getExistingReversalCodes(['REV-101', 'REV-102']);
    assert.strictEqual(found.length, 1);
    const revOpts = calls.ftFindAll[0];
    assert.deepStrictEqual(revOpts.attributes, ['txn_code']);
    assert.strictEqual(revOpts.where.category, TransactionCategory.REFUND_REVERSAL);
    assert.strictEqual(revOpts.where.status, TransactionStatusEnum.COMPLETED);
    assert.deepStrictEqual(revOpts.where.txn_code[Op.in], ['REV-101', 'REV-102']);
        assert.strictEqual(revOpts.raw, true);
  });
});

describe('ReportRepository - Phiên chơi LOCAL/REMOTE & Cảnh báo tồn kho thấp', () => {
  it('getRentalSessionsInRange truy vấn phiên giao với kỳ lọc kèm RemotePairing và Computer', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const rows = await repo.getRentalSessionsInRange(START_DATE, END_DATE);
    assert.strictEqual(rows.length, 1);

    const opts = calls.rsFindAll[0];
    assert.strictEqual(opts.where.started_at[Op.lte], END_DATE);
    assert.strictEqual(opts.where[Op.or].length, 3);
    assert.strictEqual(opts.include.length, 2);
    assert.strictEqual(opts.include[0].as, 'remotePairings');
    assert.strictEqual(opts.include[1].as, 'computer');
  });

  it('getLowStockServiceItems lọc hàng có theo dõi kho, đang mở bán, tồn <= threshold và chuẩn hóa threshold âm/NaN', async () => {
    const { models, calls } = createMockModels();
    const repo = new ReportRepository(models);

    const rows = await repo.getLowStockServiceItems();
    await repo.getLowStockServiceItems(5);
    await repo.getLowStockServiceItems(-3);
    await repo.getLowStockServiceItems('abc');

    assert.strictEqual(rows.length, 1);
    assert.strictEqual(calls.siFindAll[0].where.track_inventory, true);
    assert.strictEqual(calls.siFindAll[0].where.is_available, true);
    assert.strictEqual(calls.siFindAll[0].where.stock_quantity[Op.lte], 10);
    assert.strictEqual(calls.siFindAll[1].where.stock_quantity[Op.lte], 5);
    assert.strictEqual(calls.siFindAll[2].where.stock_quantity[Op.lte], 0);
    assert.strictEqual(calls.siFindAll[3].where.stock_quantity[Op.lte], 10);
    assert.strictEqual(calls.siFindAll[0].raw, true);
    assert.strictEqual(calls.siFindAll[0].nest, true);
  });
});