const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportService } = require('../src/services/reportService');
const { parseExcelSections, ALLOWED_SECTIONS } = require('../src/services/reportExcelBuilder');
const { ValidationError } = require('../src/utils/errors');
const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  SupportRequestType,
  SupportRequestStatus
} = require('../src/constants/enums');

function createMockRepo(overrides = {}) {
  return {
    getCompletedTransactionsForOverview: async () => [],
    getSoldOrderItemsRaw: async () => [],
    getTopVipMembers: async () => [],
    getRevenueTransactionsPaginated: async () => ({ count: 0, rows: [] }),
    getRealWalletTransactionsPaginated: async () => ({ count: 0, rows: [] }),
    getBonusWalletTransactionsPaginated: async () => ({ count: 0, rows: [] }),
    getSupportRequestsSummaryRaw: async () => [],
    getSupportRequestsPaginated: async () => ({ count: 0, rows: [] }),
    getRefundTransactionsPaginated: async () => ({ count: 0, rows: [] }),
    getExistingReversalCodes: async () => [],
    ...overrides
  };
}

describe('ReportService - resolveDateRange', () => {
  const service = new ReportService(createMockRepo(), { getStats: async () => ({ pendingRequests: 0 }) });

  it('hỗ trợ fallback theo days và chặn biên 1..365', () => {
    const def = service.resolveDateRange(undefined, null, null);
    assert.equal(def.parsedDays, 7);

    const clampedHigh = service.resolveDateRange(999, null, null);
    assert.equal(clampedHigh.parsedDays, 365);

    const clampedLow = service.resolveDateRange(-5, null, null);
    assert.equal(clampedLow.parsedDays, 1);
  });

  it('hỗ trợ cả 3 định dạng: YYYY-MM-DD, YYYY-MM-DDTHH:mm và YYYY-MM-DDTHH:mm:ss', () => {
    const rDate = service.resolveDateRange(7, '2026-12-01', '2026-12-02');
    assert.equal(rDate.parsedDays, 2);
    assert.equal(rDate.startDateTimeText, '2026-12-01 00:00:00');
    assert.equal(rDate.endDateTimeText, '2026-12-02 23:59:59');

    const rMin = service.resolveDateRange(7, '2026-12-01T08:30', '2026-12-01T14:45');
    assert.equal(rMin.startDateTimeText, '2026-12-01 08:30:00');
    assert.equal(rMin.endDateTimeText, '2026-12-01 14:45:59');

    const rSec = service.resolveDateRange(7, '2026-12-01 08:30:15', '2026-12-01 14:45:20');
    assert.equal(rSec.startDateTimeText, '2026-12-01 08:30:15');
    assert.equal(rSec.endDateTimeText, '2026-12-01 14:45:20');
  });

  it('báo ValidationError khi thiếu đầu/cuối, sai định dạng, ngày ảo, ngược ngày hoặc > 366 ngày', () => {
    assert.throws(() => service.resolveDateRange(7, '2026-12-01', ''), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '01/12/2026', '02/12/2026'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-02-31', '2026-03-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-12-05', '2026-12-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2025-01-01', '2026-06-01'), ValidationError);
  });
});

describe('ReportService - Kế toán 2 hệ quy chiếu, múi giờ VN & chống tính trùng', () => {
  it('tính chuẩn cashInflow, netCashFlow (không kẹp âm), netServiceRevenue, loại trừ Bonus và gom đúng ngày VN', async () => {
    const sampleTxns = [
      // Nạp ví 100k tiền mặt lúc 00:30 ngày 02/12 giờ VN (= 17:30 UTC ngày 01/12)
      {
        transaction_id: 1,
        created_at: '2026-12-01T17:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '100000'
      },
      // Mua F&B bằng Ví 30k (KHÔNG được cộng vào cashInflow để tránh tính trùng)
      {
        transaction_id: 2,
        created_at: '2026-12-02T03:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '30000'
      },
      // Mua F&B trả tiền mặt trực tiếp 50k
      {
        transaction_id: 3,
        created_at: '2026-12-02T04:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.CASH,
        amount: '50000'
      },
      // Mua Combo trả VietQR 40k và mua Combo bằng Ví 20k
      {
        transaction_id: 4,
        created_at: '2026-12-02T05:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.COMBO_PURCHASE,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '40000'
      },
      {
        transaction_id: 5,
        created_at: '2026-12-02T05:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.COMBO_PURCHASE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '20000'
      },
      // Hoàn tiền mặt 15k + Hoàn về Ví 10k + Hủy hoàn tiền mặt 5k + Hủy hoàn Ví 4k
      {
        transaction_id: 6,
        created_at: '2026-12-02T06:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.CASH,
        amount: '15000'
      },
      {
        transaction_id: 7,
        created_at: '2026-12-02T06:10:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '10000'
      },
      {
        transaction_id: 8,
        created_at: '2026-12-02T06:20:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        payment_method: PaymentMethodEnum.CASH,
        amount: '5000'
      },
      {
        transaction_id: 9,
        created_at: '2026-12-02T06:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '4000'
      },
      // Khách rút ví 200k (để kiểm chứng netCashFlow cho phép âm, không bị Math.max kẹp)
      {
        transaction_id: 10,
        created_at: '2026-12-02T07:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.CASH,
        amount: '200000'
      },
      // Giao dịch Bonus mới & dữ liệu OTHER cũ (phải loại tuyệt đối khỏi doanh thu)
      {
        transaction_id: 11,
        created_at: '2026-12-02T07:10:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.BONUS_TOPUP,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '50000'
      },
      {
        transaction_id: 12,
        created_at: '2026-12-02T07:20:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.OTHER,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '12000',
        description: 'Thu hồi tiền miễn phí (bonus) cũ'
      }
    ];

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => sampleTxns,
      getTopVipMembers: async () => [{ memberId: 5, name: 'Nguyễn Văn A', username: 'vana', totalTopup: '100000' }]
    });
    const service = new ReportService(repo, { getStats: async () => { throw new Error('ignore'); } });

    const res = await service.getRevenueReport(7, '2026-12-01', '2026-12-02');
    const { summary, chartData, analytics } = res;

    // Hệ Thực thu Két sắt / QR: 100k + 50k + 40k = 190k
    assert.equal(summary.cashInflow, 190000);
    assert.equal(summary.totalRevenue, 190000);
    // netCashFlow = 190k + 5k (cashReversal) - 15k (cashRefund) - 200k (withdraw) = -20k
    assert.equal(summary.netCashFlow, -20000);
    assert.equal(summary.netRevenue, -20000);

    // Hệ Doanh số Tiêu dùng Dịch vụ
    assert.equal(summary.totalServiceSales, 80000); // 50k + 30k
    assert.equal(summary.totalComboSales, 60000);   // 40k + 20k
    assert.equal(summary.netRefundAmount, 16000);   // (15k + 10k) - (5k + 4k)
    assert.equal(summary.netServiceRevenue, 64000); // 80k - 16k

    // Bonus tách biệt
    assert.equal(summary.bonusIssuedTotal, 50000);
    assert.equal(summary.bonusRevokedTotal, 12000);

    // Giao dịch 00:30 VN ngày 02/12 phải gom đúng vào ngày 2026-12-02 (không lệch sang 01/12)
    const day1 = chartData.find((d) => d.date === '2026-12-01');
    const day2 = chartData.find((d) => d.date === '2026-12-02');
    assert.equal(day1.topupRevenue, 0);
    assert.equal(day2.topupRevenue, 100000);
    assert.equal(day2.serviceRevenue, 50000);
    assert.equal(day2.comboRevenue, 40000);
    assert.equal(day2.totalRevenue, 190000);

    // Top members & payment methods
    assert.equal(analytics.paymentMethods[0].method, PaymentMethodEnum.CASH);
    assert.equal(analytics.paymentMethods[0].percentage, 100);
    assert.equal(analytics.topMembers[0].name, 'Nguyễn Văn A');
    assert.equal(summary.pendingSupportRequests, 0);
  });
});

describe('ReportService - getDetailedReport (4 Tabs, phân trang riêng & isReversed qua mốc 00:00)', () => {
  it('tổng hợp chuẩn Tab 2 (soldItems), Tab 3 (Ví Real/Bonus + phân trang riêng) và Tab 4 (CSAT + isReversed)', async () => {
    const capturedCalls = {};
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [
        {
          transaction_id: 101,
          created_at: '2026-12-02T01:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.MEMBER_TOPUP,
          payment_method: PaymentMethodEnum.CASH,
          amount: '100000'
        },
        {
          transaction_id: 102,
          created_at: '2026-12-02T02:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.SERVICE_SALE,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '30000'
        },
        {
          transaction_id: 103,
          created_at: '2026-12-02T03:00:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '15000'
        },
        {
          transaction_id: 104,
          created_at: '2026-12-02T04:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.REFUND_REVERSAL,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '5000'
        },
        {
          transaction_id: 105,
          created_at: '2026-12-02T04:30:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.MEMBER_WITHDRAW,
          payment_method: PaymentMethodEnum.CASH,
          amount: '20000'
        },
        {
          transaction_id: 106,
          created_at: '2026-12-02T05:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.OTHER,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '25000',
          description: 'Khuyến mãi nạp lần đầu'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        {
          order_id: 1,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 4,
          price: '15000',
          is_combo_item: false,
          refunded_quantity: 2,
          restocked_quantity: 1,
          serviceItem: { track_inventory: true, ServiceCategory: { name: 'Nước uống' } }
        },
        {
          order_id: 2,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 1,
          price: '0',
          is_combo_item: true,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: true, ServiceCategory: { name: 'Nước uống' } }
        },
        {
          order_id: 3,
          service_item_id: null,
          item_name: 'Mì Trứng (đã xóa)',
          quantity: 2,
          price: '25000',
          is_combo_item: false,
          refunded_quantity: 1,
          restocked_quantity: 0,
          serviceItem: { track_inventory: false, ServiceCategory: null }
        }
      ],
      getRevenueTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.revenueOpts = opts;
        return {
          count: 1,
          rows: [
            {
              transaction_id: 101,
              created_at: '2026-12-02T01:00:00.000Z',
              type: TransactionType.INCOME,
              category: TransactionCategory.MEMBER_TOPUP,
              payment_method: PaymentMethodEnum.CASH,
              amount: '100000',
              used_by: 5,
              processed_by: 2,
              memberInfo: { userInfo: { full_name: 'Khách A', username: 'khacha' } },
              processedBy: { full_name: 'Thu Ngân B' },
              description: 'Nạp quầy',
              notes: 'Tiền mặt đủ'
            }
          ]
        };
      },
      getRealWalletTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.realOpts = opts;
        return { count: 1, rows: [] };
      },
      getBonusWalletTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.bonusOpts = opts;
        return { count: 1, rows: [] };
      },
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 1, type: SupportRequestType.MACHINE_SUPPORT, status: SupportRequestStatus.PENDING, rating: null },
        { request_id: 2, type: SupportRequestType.ORDER_DISPUTE, status: SupportRequestStatus.RESOLVED, rating: null },
        { request_id: 3, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 5 },
        { request_id: 4, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.REJECTED, rating: 4 }
      ],
      getSupportRequestsPaginated: async (_s, _e, opts) => {
        capturedCalls.supportOpts = opts;
        return {
          count: 1,
          rows: [
            {
              request_id: 3,
              type: SupportRequestType.FEEDBACK,
              status: SupportRequestStatus.RESOLVED,
              title: 'Rất tốt',
              description: 'Phục vụ nhanh',
              rating: 5,
              created_at: '2026-12-02T02:00:00.000Z',
              member_id: 5,
              member: { userInfo: { full_name: 'Khách A', username: 'khacha' } },
              computer: { computer_name: 'VIP-01' },
              resolver: { full_name: 'NV Hỗ Trợ' }
            }
          ]
        };
      },
      getRefundTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.refundOpts = opts;
        return {
          count: 1,
          rows: [
            {
              transaction_id: 103,
              created_at: '2026-12-02T03:00:00.000Z',
              type: TransactionType.EXPENSE,
              category: TransactionCategory.REFUND,
              payment_method: PaymentMethodEnum.WALLET,
              amount: '15000',
              used_by: 5,
              processed_by: 2,
              notes: 'Hoàn 1x Sting [Nhập kho: 1x Sting]'
            }
          ]
        };
      },
      // Giả lập REV-103 phát sinh sau 00:00 hôm sau vẫn tìm thấy qua truy vấn không giới hạn ngày
      getExistingReversalCodes: async (codes) => {
        capturedCalls.checkedCodes = codes;
        return [{ txn_code: 'REV-103' }];
      }
    });

    const service = new ReportService(repo, { getStats: async () => ({ pendingRequests: 2 }) });
    const result = await service.getDetailedReport({
      tab: 'all',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      page: '1',
      limit: '10',
      realPage: '2',
      bonusPage: '3',
      supportPage: '4',
      refundPage: '5'
    });

    // Tab 2B: soldItems
    const sting = result.revenue.soldItems.find((i) => i.itemId === 10);
    assert.equal(sting.grossQuantity, 5);
    assert.equal(sting.comboIncludedQuantity, 1);
    assert.equal(sting.netSoldQuantity, 3);
    assert.equal(sting.restockedQuantity, 1);
    assert.equal(sting.discardedQuantity, 1);
    assert.equal(sting.netRevenue, 30000); // 4*15k - 2*15k

    const mi = result.revenue.soldItems.find((i) => i.itemId === null);
    assert.equal(mi.trackInventory, false);
    assert.equal(mi.discardedQuantity, 0);

    // Tab 3: netWalletFlow theo góc nhìn số dư hội viên = (100k + 15k) - (20k + 30k + 5k) = 60k
    assert.equal(result.wallets.realWallet.summary.netWalletFlow, 60000);
    assert.equal(result.wallets.bonusWallet.summary.totalBonusIssued, 25000);
    assert.equal(capturedCalls.realOpts.page, 2);
    assert.equal(capturedCalls.bonusOpts.page, 3);

    // Tab 4: CSAT & cờ isReversed qua mốc 00:00 + phân trang riêng
    assert.equal(result.operations.support.summary.averageRating, '4.5');
    assert.equal(result.operations.support.summary.totalReviews, 2);
    assert.deepEqual(capturedCalls.checkedCodes, ['REV-103']);
    assert.equal(result.operations.refunds.transactions.rows[0].isReversed, true);
    assert.equal(capturedCalls.supportOpts.page, 4);
    assert.equal(capturedCalls.refundOpts.page, 5);
  });

  it('lọc walletType = REAL chỉ tải Ví Real và bỏ qua truy vấn Ví Bonus', async () => {
    let bonusCalled = false;
    const repo = createMockRepo({
      getBonusWalletTransactionsPaginated: async () => {
        bonusCalled = true;
        return { count: 0, rows: [] };
      }
    });
    const service = new ReportService(repo, { getStats: async () => ({ pendingRequests: 0 }) });
    const res = await service.getDetailedReport({ tab: 'wallets', walletType: 'REAL' });
    assert.equal(bonusCalled, false);
    assert.equal(res.overview, null);
    assert.equal(res.wallets.walletType, 'REAL');
  });

    it('xử lý chính xác TINYINT(1) (0/1) từ MySQL raw: true, lọc breakdownByCategory đúng 6 danh mục và format 00:00:00 lúc nửa đêm', async () => {
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [
        {
          transaction_id: 201,
          created_at: '2026-12-01T17:00:00.000Z', // Đúng 00:00:00 
          type: TransactionType.INCOME,
          category: TransactionCategory.SERVICE_SALE,
          payment_method: PaymentMethodEnum.CASH,
          amount: '30000'
        },
        {
          transaction_id: 202,
          created_at: '2026-12-02T01:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.OTHER,
          payment_method: PaymentMethodEnum.CASH,
          amount: '99999',
          description: 'Giao dịch OTHER không thuộc nhóm doanh thu'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        {
          order_id: 10,
          service_item_id: 20,
          item_name: 'Mì Xào Bò (bếp nấu)',
          quantity: 3,
          price: '35000',
          is_combo_item: 0, // TINYINT(1) thật từ MySQL raw: true
          refunded_quantity: 1,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 0, ServiceCategory: { name: 'Đồ ăn' } }
        },
        {
          order_id: 11,
          service_item_id: 21,
          item_name: 'Nước Suối (tặng combo)',
          quantity: 2,
          price: '10000',
          is_combo_item: 1, // TINYINT(1) thật từ MySQL raw: true -> phải hiểu là combo, không cộng doanh thu lẻ
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 1, ServiceCategory: { name: 'Nước uống' } }
        }
      ]
    });
    const service = new ReportService(repo, { getStats: async () => ({ pendingRequests: 0 }) });
    // Xác minh nửa đêm giờ VN phải là 00:00:00 (không bị thành 24:00:00)
    assert.equal(service.formatDateTimeVN(new Date('2026-12-01T17:00:00.000Z')), '2026-12-02 00:00:00');
    const res = await service.getDetailedReport({
      tab: 'revenue',
      startDate: '2026-12-02',
      endDate: '2026-12-02'
    });
    // breakdownByCategory chỉ chứa đúng 6 danh mục REVENUE_CATEGORIES (loại OTHER)
    assert.equal(res.revenue.breakdownByCategory.length, 1);
    assert.equal(res.revenue.breakdownByCategory[0].category, TransactionCategory.SERVICE_SALE);
    // track_inventory: 0 phải thành false -> discardedQuantity = 0
    const miXao = res.revenue.soldItems.find((i) => i.itemId === 20);
    assert.equal(miXao.trackInventory, false);
    assert.equal(miXao.discardedQuantity, 0);
    assert.equal(miXao.netRevenue, 70000);
    // is_combo_item: 1 phải được nhận là hàng kèm combo -> grossRevenue = 0
    const nuocSuoi = res.revenue.soldItems.find((i) => i.itemId === 21);
    assert.equal(nuocSuoi.trackInventory, true);
    assert.equal(nuocSuoi.comboIncludedQuantity, 2);
    assert.equal(nuocSuoi.grossRevenue, 0);
    assert.equal(nuocSuoi.netRevenue, 0);
  });
});

describe('ReportService & reportExcelBuilder - Xuất Excel đa sheet', () => {
  it('parseExcelSections lọc đúng danh sách hợp lệ và fallback đủ 5 sheet khi rỗng/sai', () => {
    assert.deepEqual(parseExcelSections(null), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('invalid,foo'), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('overview, items, overview'), ['overview', 'items']);
  });

  it('xuất đủ 5 sheet mặc định và xuất chọn lọc theo sections', async () => {
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [
        {
          transaction_id: 1,
          created_at: '2026-12-02T03:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.MEMBER_TOPUP,
          payment_method: PaymentMethodEnum.CASH,
          amount: '50000'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        {
          order_id: 1,
          service_item_id: 2,
          item_name: 'Sting',
          quantity: 2,
          price: '15000',
          is_combo_item: false,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: true, ServiceCategory: { name: 'Nước' } }
        }
      ]
    });
    const service = new ReportService(repo, { getStats: async () => ({ pendingRequests: 0 }) });

    const fullRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', null);
    assert.equal(fullRes.workbook.worksheets.length, 5);

    const partialRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'overview,items');
    assert.equal(partialRes.workbook.worksheets.length, 2);
    assert.equal(partialRes.workbook.worksheets[0].name, '1. Tổng Quan');
    assert.equal(partialRes.workbook.worksheets[1].name, '3. Hàng Hóa Đã Bán');
  });
});