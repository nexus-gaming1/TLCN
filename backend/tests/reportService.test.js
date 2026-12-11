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
    getRentalSessionsInRange: async () => [],
    getLowStockServiceItems: async () => [],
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

        // Đối soát chốt ca: Tiền mặt (150k + 5k - 15k - 200k = -60k) & VietQR (40k) -> tổng = -20k (khớp netCashFlow)
    assert.equal(summary.cashCollected, 150000);
    assert.equal(summary.cashRefunded, 15000);
    assert.equal(summary.cashWithdrawn, 200000);
    assert.equal(summary.vietqrCollected, 40000);
    assert.equal(summary.vietqrRefunded, 0);
    assert.equal(summary.netCashInDrawer, -60000);
    assert.equal(summary.netVietqrFlow, 40000);
    assert.equal(summary.netCashInDrawer + summary.netVietqrFlow, summary.netCashFlow);

    // Tỷ trọng phương thức tính đủ toàn bộ dòng tiền trực tiếp (CASH 150k/190k = 78.9%, VIETQR 40k/190k = 21.1%)
    assert.equal(analytics.paymentMethods.length, 2);
    assert.equal(analytics.paymentMethods[0].method, PaymentMethodEnum.CASH);
    assert.equal(analytics.paymentMethods[0].percentage, 78.9);
    assert.equal(analytics.paymentMethods[1].method, PaymentMethodEnum.VIETQR);
    assert.equal(analytics.paymentMethods[1].percentage, 21.1);
    assert.equal(analytics.topMembers[0].name, 'Nguyễn Văn A');
    assert.equal(summary.pendingSupportRequests, 0);
  });

  it('tính chuẩn đối soát VIETQR, so sánh kỳ trước (comparison) và hiệu suất phiên LOCAL vs REMOTE (sessionBreakdown)', async () => {
    const currentTxns = [
      {
        transaction_id: 1,
        created_at: '2026-12-02T01:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '300000'
      },
      {
        transaction_id: 2,
        created_at: '2026-12-02T02:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '50000'
      },
      {
        transaction_id: 3,
        created_at: '2026-12-02T03:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '20000'
      },
      {
        transaction_id: 4,
        created_at: '2026-12-02T04:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '5000'
      },
      {
        transaction_id: 5,
        created_at: '2026-12-02T05:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '80000',
        notes: '[Phiếu #77] Hoàn món lỗi qua ví'
      }
    ];
    const prevTxns = [
      {
        transaction_id: 99,
        created_at: '2026-12-01T02:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '200000'
      }
    ];

    let liveStatsCalled = false;
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async (start) => {
        // Kỳ trước bắt đầu ngày 2026-12-01 (giờ VN)
        return start.toISOString().startsWith('2026-11-30') ? prevTxns : currentTxns;
      },
      getRentalSessionsInRange: async () => [
        // Phiên LOCAL chạy 2 giờ trọn trong ngày 02/12
        {
          rental_session_id: 1,
          status: 'ENDED',
          started_at: '2026-12-02T01:00:00.000Z',
          ended_at: '2026-12-02T03:00:00.000Z',
          total_amount: '30000',
          remotePairings: [],
          computer: { status: 'ONLINE' }
        },
        // Phiên REMOTE bắt đầu từ trước 00:00 VN (16:00Z = 23:00 VN) tới 19:00Z (02:00 VN) -> kẹp còn 2 giờ trong ngày 02/12
        {
          rental_session_id: 2,
          status: 'ENDED',
          started_at: '2026-12-01T16:00:00.000Z',
          ended_at: '2026-12-01T19:00:00.000Z',
          total_amount: '50000',
          remotePairings: [{ id: 'rp-1', status: 'PAIRED' }],
          computer: { status: 'REMOTE' }
        },
        // Phiên ACTIVE đang chạy (không có ended_at) bắt đầu 15:00Z (22:00 VN) -> kẹp theo endDate (23:59:59 VN ~ 2 giờ)
        {
          rental_session_id: 3,
          status: 'ACTIVE',
          started_at: '2026-12-02T15:00:00.000Z',
          ended_at: null,
          last_billed_at: '2026-12-02T16:00:00.000Z',
          total_amount: '20000',
          remotePairings: [],
          computer: { status: 'IN_USE' }
        }
      ]
    });
    const service = new ReportService(repo, {
      getStats: async () => {
        liveStatsCalled = true;
        return { pendingRequests: 9 };
      }
    });

    const detailRes = await service.getDetailedReport({
      tab: 'overview',
      startDate: '2026-12-02',
      endDate: '2026-12-02'
    });
    const { summary, comparison, sessionBreakdown } = detailRes.overview;

    // Không gọi dữ liệu live supportService.getStats()
    assert.equal(liveStatsCalled, false);
    // Két tiền mặt = 0 (tuyệt đối không trừ hoàn WALLET 80k)
    assert.equal(summary.netCashInDrawer, 0);
    // VietQR ròng = 300k + 5k - 20k - 50k = 235k
    assert.equal(summary.netVietqrFlow, 235000);
    assert.equal(summary.netCashInDrawer + summary.netVietqrFlow, summary.netCashFlow);

    // So sánh kỳ trước: cashInflow 300k vs 200k => +50%; netCashInDrawer prev = 0 => null
    assert.equal(comparison.previousPeriod.startDate, '2026-12-01');
    assert.equal(comparison.previous.cashInflow, 200000);
    assert.equal(comparison.changePercent.cashInflow, 50);
    assert.equal(comparison.changePercent.netCashInDrawer, null);
    assert.equal(comparison.changePercent.netVietqrFlow, 17.5);

    // Hiệu suất phiên LOCAL vs REMOTE
    assert.equal(sessionBreakdown.totalSessions, 3);
    assert.equal(sessionBreakdown.local.sessionCount, 2);
    assert.equal(sessionBreakdown.local.totalHours, 4);
    assert.equal(sessionBreakdown.local.revenue, 50000);
    assert.equal(sessionBreakdown.remote.sessionCount, 1);
    assert.equal(sessionBreakdown.remote.totalHours, 2);
    assert.equal(sessionBreakdown.remote.revenue, 50000);
    assert.equal(sessionBreakdown.local.revenueSharePercent, 50);
    assert.equal(sessionBreakdown.remote.revenueSharePercent, 50);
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

        // Kiểm tra thêm tỷ trọng doanh thu & tỷ lệ hoàn hàng ở Tab 2
    assert.equal(sting.refundRatePercent, 40); // 2/5 = 40%
    assert.equal(sting.revenueSharePercent, 54.5); // 30k / (30k + 25k) = 54.5%
    assert.equal(result.revenue.breakdownByCategory[0].revenueSharePercent > 0, true);

    // Tab 4: Điểm hài lòng, tỷ lệ xử lý (1 RESOLVED / 2 phiếu cần xử lý = 50%, loại FEEDBACK) & tách hoàn TM/Ví
    assert.equal(result.operations.supportSummary.averageRating, '4.5');
    assert.equal(result.operations.supportSummary.totalReviews, 2);
    assert.equal(result.operations.supportSummary.resolutionRate, 50);
    assert.equal(result.operations.supportSummary.walletRefundTotal, 15000);
    assert.equal(result.operations.supportSummary.cashRefundTotal, 0);
    assert.deepEqual(capturedCalls.checkedCodes, ['REV-103']);
    assert.equal(result.operations.refunds.transactions.rows[0].isReversed, true);
    assert.equal(capturedCalls.supportOpts.page, 4);
    assert.equal(capturedCalls.refundOpts.page, 5);
  });

  it('trả lowStockItems (OUT_OF_STOCK / LOW_STOCK), complaintRefundAmount (trừ hủy hoàn) và resolutionRate = null khi 0 phiếu xử lý', async () => {
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [
        {
          transaction_id: 20,
          created_at: '2026-12-02T01:00:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.CASH,
          amount: '30000',
          notes: '[Phiếu #12] Đền bù món nguội'
        },
        {
          transaction_id: 21,
          txn_code: 'REV-20',
          created_at: '2026-12-02T02:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.REFUND_REVERSAL,
          payment_method: PaymentMethodEnum.CASH,
          amount: '10000',
          notes: 'Hủy một phần hoàn nhầm'
        }
      ],
      getLowStockServiceItems: async () => [
        {
          service_item_id: 1,
          name: 'Sting Dâu',
          price: '15000',
          stock_quantity: 0,
          ServiceCategory: { name: 'Nước uống' }
        },
        {
          service_item_id: 2,
          name: 'Snack Khoai Tây',
          price: '12000',
          stock_quantity: 4,
          ServiceCategory: { name: 'Đồ ăn vặt' }
        }
      ],
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 1, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 5 }
      ]
    });

    const service = new ReportService(repo);
    const revRes = await service.getDetailedReport({ tab: 'revenue', startDate: '2026-12-02', endDate: '2026-12-02' });
    assert.equal(revRes.revenue.lowStockItems.length, 2);
    assert.equal(revRes.revenue.lowStockItems[0].severity, 'OUT_OF_STOCK');
    assert.equal(revRes.revenue.lowStockItems[1].severity, 'LOW_STOCK');

    const opsRes = await service.getDetailedReport({ tab: 'operations', startDate: '2026-12-02', endDate: '2026-12-02' });
    assert.equal(opsRes.operations.supportSummary.resolutionRate, null);
    assert.equal(opsRes.operations.supportSummary.complaintRefundAmount, 20000); // 30k - 10k hủy hoàn
    assert.equal(opsRes.operations.supportSummary.cashRefundTotal, 30000);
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

    it('xuất đủ 5 sheet tiếng Việt hoàn chỉnh, có chốt ca, phiên LOCAL/REMOTE, TỔNG CỘNG & tồn kho thấp', async () => {
    const sampleTx = {
      transaction_id: 1,
      created_at: '2026-12-02T03:00:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.MEMBER_TOPUP,
      payment_method: PaymentMethodEnum.CASH,
      amount: '50000',
      used_by: 5,
      processed_by: 2,
      memberInfo: { userInfo: { full_name: 'Nguyễn Văn A', username: 'vana' } },
      processedBy: { full_name: 'Thu Ngân 1' },
      description: 'Nạp tiền tại quầy',
      notes: 'Tiền mặt'
    };
    const sampleRefundTx = {
      transaction_id: 2,
      created_at: '2026-12-02T04:00:00.000Z',
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '15000',
      used_by: 5,
      processed_by: 2,
      notes: '[Phiếu #10] Hoàn món lỗi'
    };
    const sampleReversalTx = {
      transaction_id: 3,
      txn_code: 'REV-2',
      created_at: '2026-12-02T05:00:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.REFUND_REVERSAL,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '15000',
      used_by: 5,
      processed_by: 2,
      notes: 'Hủy hoàn nhập nhầm'
    };
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [sampleTx, sampleRefundTx, sampleReversalTx],
      getRentalSessionsInRange: async () => [
        {
          rental_session_id: 1,
          status: 'ENDED',
          started_at: '2026-12-02T01:00:00.000Z',
          ended_at: '2026-12-02T03:00:00.000Z',
          total_amount: '24000',
          remotePairings: [],
          computer: { status: 'ONLINE' }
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
      ],
      getLowStockServiceItems: async () => [
        { service_item_id: 2, name: 'Sting', price: '15000', stock_quantity: 0, ServiceCategory: { name: 'Nước' } }
      ],
      getRevenueTransactionsPaginated: async () => ({ count: 1, rows: [sampleTx] }),
      getRealWalletTransactionsPaginated: async () => ({ count: 1, rows: [sampleTx] }),
      getBonusWalletTransactionsPaginated: async () => ({ count: 0, rows: [] }),
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 10, type: SupportRequestType.ORDER_DISPUTE, status: SupportRequestStatus.RESOLVED, rating: null }
      ],
      getSupportRequestsPaginated: async () => ({
        count: 1,
        rows: [
          {
            request_id: 10,
            type: SupportRequestType.ORDER_DISPUTE,
            status: SupportRequestStatus.RESOLVED,
            title: 'Khiếu nại đơn #1',
            description: 'Thiếu đá',
            rating: null,
            resolution_note: '[Tại quầy] Đổi bù món mới',
            created_at: '2026-12-02T03:30:00.000Z',
            member_id: 5,
            order_id: 1,
            member: { userInfo: { full_name: 'Nguyễn Văn A', username: 'vana' } },
            resolver: { full_name: 'Thu Ngân 1' }
          }
        ]
      }),
      getRefundTransactionsPaginated: async () => ({ count: 2, rows: [sampleRefundTx, sampleReversalTx] }),
      getExistingReversalCodes: async () => [{ txn_code: 'REV-2' }]
    });
    const service = new ReportService(repo);

    const fullRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', null);
    assert.equal(fullRes.workbook.worksheets.length, 5);

    // Sheet 1: KPI chốt ca + bảng hiệu suất phiên chơi
    const sheet1 = fullRes.workbook.worksheets[0];
    assert.equal(sheet1.getRow(9).getCell(2).value, 'Tiền mặt thực tồn trong két (đối soát giao ca)');
    assert.equal(sheet1.getRow(9).getCell(3).value, 50000);
    assert.equal(sheet1.getRow(17).getCell(2).value, 'Chơi trực tiếp tại quán');

    // Sheet 2: Phương thức & Danh mục dịch tiếng Việt
    const sheet2 = fullRes.workbook.worksheets[1];
    assert.equal(sheet2.getRow(8).getCell(2).value, 'Tiền mặt');
    assert.equal(sheet2.getRow(13).getCell(3).value, 'Nạp tài khoản');
    assert.equal(sheet2.getRow(13).getCell(4).value, 'Thu');

    // Sheet 3: Có dòng TỔNG CỘNG dùng công thức SUM & bảng cảnh báo tồn kho thấp
    const sheet3 = fullRes.workbook.worksheets[2];
    assert.equal(sheet3.getRow(9).getCell(2).value, 'TỔNG CỘNG');
    assert.deepEqual(sheet3.getRow(9).getCell(13).value, { formula: 'SUM(M8:M8)' });
    assert.equal(sheet3.getRow(13).getCell(6).value, 'Hết hàng');

    // Sheet 4: Sổ Quỹ Tài Khoản
    const sheet4 = fullRes.workbook.worksheets[3];
    assert.equal(sheet4.name, '4. Sổ Quỹ Tài Khoản');
    assert.equal(sheet4.getRow(12).getCell(3).value, 'Nạp tài khoản');

    // Sheet 5: Loại phiếu, Trạng thái & Hoàn tiền 100% tiếng Việt
    const sheet5 = fullRes.workbook.worksheets[4];
    assert.equal(sheet5.getRow(7).getCell(3).value, '100%');
    assert.equal(sheet5.getRow(13).getCell(3).value, 'Khiếu nại đơn dịch vụ');
    assert.equal(sheet5.getRow(13).getCell(4).value, 'Đã hoàn thành');
    assert.equal(sheet5.getRow(18).getCell(3).value, 'Hoàn tiền sự cố');
    assert.equal(sheet5.getRow(18).getCell(4).value, 'Tài khoản chính');
    assert.equal(sheet5.getRow(18).getCell(6).value, 'Đã hủy hoàn');
    assert.equal(sheet5.getRow(19).getCell(6).value, 'Giao dịch hủy hoàn');

    const partialRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'overview,items');
    assert.equal(partialRes.workbook.worksheets.length, 2);
    assert.equal(partialRes.workbook.worksheets[0].name, '1. Tổng Quan');
    assert.equal(partialRes.workbook.worksheets[1].name, '3. Hàng Hóa Đã Bán');
  });
});