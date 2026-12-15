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
    getSoldCombosRaw: async () => [],
    getServiceOrdersPaginated: async () => ({ count: 0, rows: [] }),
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

describe('ReportService - resolveDateRange và chuẩn hóa ngày VN', () => {
  const service = new ReportService(createMockRepo());

  it('hỗ trợ fallback theo days và chặn biên 1..365', () => {
    assert.equal(service.resolveDateRange(undefined, null, null).parsedDays, 7);
    assert.equal(service.resolveDateRange(999, null, null).parsedDays, 365);
    assert.equal(service.resolveDateRange(-5, null, null).parsedDays, 1);
  });

  it('hỗ trợ đủ 3 định dạng ngày/giờ và format nửa đêm VN 00:00:00 + DD/MM/YYYY', () => {
    const rDate = service.resolveDateRange(7, '2026-12-01', '2026-12-02');
    assert.equal(rDate.parsedDays, 2);
    assert.equal(rDate.startDateTimeText, '2026-12-01 00:00:00');
    assert.equal(rDate.endDateTimeText, '2026-12-02 23:59:59');
    assert.equal(service.formatFullDateVN(rDate.startDate), '01/12/2026');
    assert.equal(service.formatDateTimeVN(new Date('2026-12-01T17:00:00.000Z')), '2026-12-02 00:00:00');

    const rMin = service.resolveDateRange(7, '2026-12-01T08:30', '2026-12-01T14:45');
    assert.equal(rMin.startDateTimeText, '2026-12-01 08:30:00');
    assert.equal(rMin.endDateTimeText, '2026-12-01 14:45:59');

    const rSec = service.resolveDateRange(7, '2026-12-01 08:30:15', '2026-12-01 14:45:20');
    assert.equal(rSec.startDateTimeText, '2026-12-01 08:30:15');
    assert.equal(rSec.endDateTimeText, '2026-12-01 14:45:20');
  });

  it('ném ValidationError khi thiếu đầu/cuối, sai định dạng, ngày ảo, ngược ngày hoặc > 366 ngày', () => {
    assert.throws(() => service.resolveDateRange(7, '2026-12-01', ''), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '01/12/2026', '02/12/2026'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-02-31', '2026-03-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-12-05', '2026-12-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2025-01-01', '2026-06-01'), ValidationError);
  });
});

describe('ReportService - Dòng tiền thực thu, đối soát tiền mặt/VietQR, so sánh kỳ trước và phiên LOCAL/REMOTE', () => {
  it('tính chuẩn dòng tiền thực thu, tách tiền mặt tại quầy vs VietQR, loại khuyến mãi và gom đúng ngày VN', async () => {
    const sampleTxns = [
      // Nạp tài khoản 100k tiền mặt lúc 00:30 ngày 02/12 giờ VN
      {
        transaction_id: 1,
        created_at: '2026-12-01T17:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '100000'
      },
      // Mua dịch vụ bằng số dư tài khoản 30k (không cộng trùng vào dòng tiền thực thu)
      {
        transaction_id: 2,
        created_at: '2026-12-02T03:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '30000'
      },
      // Mua dịch vụ trả tiền mặt trực tiếp 50k (2 Sting dâu + 1 Cơm chiên)
      {
        transaction_id: 3,
        created_at: '2026-12-02T04:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.CASH,
        amount: '50000'
      },
      // Mua gói Combo trả VietQR 40k và mua gói Combo bằng số dư tài khoản 20k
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
      // Hoàn tiền mặt 15k + Hoàn về tài khoản 10k + Hủy hoàn tiền mặt 5k + Hủy hoàn tài khoản 4k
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
      // Trừ tiền sửa sai bằng tiền mặt 200k (chênh lệch tiền mặt cho phép âm)
      {
        transaction_id: 10,
        created_at: '2026-12-02T07:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.CASH,
        amount: '200000'
      },
      // Tặng & thu hồi tiền khuyến mãi (tách biệt hoàn toàn khỏi doanh thu)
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
        category: TransactionCategory.BONUS_WITHDRAW,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '12000',
        notes: 'Thu hồi khuyến mãi nạp nhầm'
      },
      // Dòng số tiền 0 hoặc không hợp lệ bị bỏ qua an toàn
      {
        transaction_id: 13,
        created_at: '2026-12-02T07:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '0'
      }
    ];

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => sampleTxns,
      getTopVipMembers: async () => [
        { memberId: 5, name: 'Nguyễn Minh Quân', username: 'minhquan', totalTopup: '100000' }
      ]
    });
    const service = new ReportService(repo);
    const res = await service.getRevenueReport(7, '2026-12-01', '2026-12-02');
    const { summary, chartData, analytics } = res;

    assert.equal(summary.cashInflow, 190000);
    assert.equal(summary.netCashInDrawer, -60000);
    assert.equal(summary.netVietqrFlow, 40000);
    assert.equal(summary.netCashFlow, -20000);
    assert.equal(summary.netCashInDrawer + summary.netVietqrFlow, summary.netCashFlow);
    assert.equal(summary.totalServiceSales, 80000);
    assert.equal(summary.totalComboSales, 60000);
    assert.equal(summary.netRefundAmount, 16000);
    assert.equal(summary.netServiceRevenue, 64000);
    assert.equal(summary.bonusIssuedTotal, 50000);
    assert.equal(summary.bonusRevokedTotal, 12000);

    const day1 = chartData.find((d) => d.date === '2026-12-01');
    const day2 = chartData.find((d) => d.date === '2026-12-02');
    assert.equal(day1.topupRevenue, 0);
    assert.equal(day2.topupRevenue, 100000);
    assert.equal(day2.serviceRevenue, 50000);
    assert.equal(day2.comboRevenue, 40000);
    assert.equal(day2.totalRevenue, 190000);

    assert.equal(analytics.paymentMethods.length, 2);
    assert.equal(analytics.paymentMethods[0].method, PaymentMethodEnum.CASH);
    assert.equal(analytics.paymentMethods[0].percentage, 78.9);
    assert.equal(analytics.paymentMethods[1].method, PaymentMethodEnum.VIETQR);
    assert.equal(analytics.paymentMethods[1].percentage, 21.1);
  });

  it('trả previousStartDate/previousEndDate (DD/MM/YYYY), tính chuẩn VietQR và hiệu suất phiên LOCAL vs REMOTE', async () => {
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
        amount: '35000',
        notes: '[Phiếu #12] Khách báo cơm chiên bị nguội'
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

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async (start) =>
        start.toISOString().startsWith('2026-11-30') ? prevTxns : currentTxns,
      getRentalSessionsInRange: async () => [
        {
          rental_session_id: 1,
          status: 'ENDED',
          started_at: '2026-12-02T01:00:00.000Z',
          ended_at: '2026-12-02T03:00:00.000Z',
          total_amount: '30000',
          remotePairings: [],
          computer: { status: 'ONLINE' }
        },
        {
          rental_session_id: 2,
          status: 'ENDED',
          started_at: '2026-12-01T16:00:00.000Z',
          ended_at: '2026-12-01T19:00:00.000Z',
          total_amount: '50000',
          remotePairings: [{ id: 'rp-1', status: 'PAIRED' }],
          computer: { status: 'REMOTE' }
        },
        {
          rental_session_id: 3,
          status: 'ACTIVE',
          started_at: '2026-12-02T15:00:00.000Z',
          ended_at: null,
          last_billed_at: '2026-12-02T16:00:00.000Z',
          total_amount: '20000',
          remotePairings: [],
          computer: { status: 'IN_USE' }
        },
        {
          rental_session_id: 4,
          status: 'ENDED',
          started_at: '2026-12-02T08:00:00.000Z',
          ended_at: null,
          last_billed_at: '2026-12-02T09:00:00.000Z',
          total_amount: '10000',
          remotePairings: [],
          computer: { status: 'ONLINE' }
        }
      ]
    });
    const service = new ReportService(repo);
    const detailRes = await service.getDetailedReport({
      tab: 'overview',
      startDate: '2026-12-02',
      endDate: '2026-12-02'
    });
    const { summary, comparison, sessionBreakdown } = detailRes.overview;

    assert.equal(summary.netCashInDrawer, 0);
    assert.equal(summary.netVietqrFlow, 235000);
    assert.equal(comparison.previousStartDate, '01/12/2026');
    assert.equal(comparison.previousEndDate, '01/12/2026');
    assert.equal(comparison.previous.cashInflow, 200000);
    assert.equal(comparison.previous.netCashInDrawer, 0);
    assert.equal(comparison.changePercent.cashInflow, 50);
    assert.equal(comparison.changePercent.netCashInDrawer, null);

    assert.equal(sessionBreakdown.totalSessions, 4);
    assert.equal(sessionBreakdown.local.sessionCount, 3);
    assert.equal(sessionBreakdown.remote.sessionCount, 1);
    assert.equal(sessionBreakdown.remote.totalHours, 2);
  });
});

describe('ReportService - Tab 2 (Đơn dịch vụ & Kho), Tab 3 (Lọc số dư) và Tab 4 (Khiếu nại & Hoàn tiền)', () => {
  it('tổng hợp đầy đủ 4 tab, phân biệt trackInventory true/false, truyền movementType/search, gắn ticketId và bỏ resolutionRate', async () => {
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
          amount: '65000'
        },
        {
          transaction_id: 103,
          created_at: '2026-12-02T03:00:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '35000',
          notes: '[Phiếu #12] Hoàn tiền Cơm chiên dương châu bị nguội'
        },
        {
          transaction_id: 104,
          txn_code: 'REV-103',
          created_at: '2026-12-02T04:00:00.000Z',
          type: TransactionType.INCOME,
          category: TransactionCategory.REFUND_REVERSAL,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '10000',
          notes: 'Điều chỉnh thu hồi phần hoàn dư'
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
          category: TransactionCategory.BONUS_TOPUP,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '25000',
          notes: 'Khuyến mãi nạp lần đầu'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        // Hàng đóng gói (track_inventory: 1) có hoàn kho & hủy bỏ
        {
          order_id: 45,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 4,
          price: '15000',
          is_combo_item: 0,
          refunded_quantity: 2,
          restocked_quantity: 1,
          serviceItem: { track_inventory: 1, ServiceCategory: { name: 'Nước uống đóng chai' } }
        },
        {
          order_id: 46,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 1,
          price: '0',
          is_combo_item: 1,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 1, ServiceCategory: { name: 'Nước uống đóng chai' } }
        },
        // Món chế biến tại quầy (track_inventory: 0) không tính hoàn kho / hủy bỏ
        {
          order_id: 45,
          service_item_id: 22,
          item_name: 'Cơm Chiên Dương Châu',
          quantity: 2,
          price: '35000',
          is_combo_item: 0,
          refunded_quantity: 1,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 0, ServiceCategory: { name: 'Món chế biến' } }
        }
      ],
      getLowStockServiceItems: async () => [
        {
          service_item_id: 10,
          name: 'Sting Dâu',
          price: '15000',
          stock_quantity: 0,
          ServiceCategory: { name: 'Nước uống đóng chai' }
        },
        {
          service_item_id: 11,
          name: 'Mì Ly Hảo Hảo',
          price: '12000',
          stock_quantity: 4,
          ServiceCategory: { name: 'Đồ ăn nhanh' }
        }
      ],
      getServiceOrdersPaginated: async (_s, _e, opts) => {
        if (opts.orderKind === 'COMBO') {
          capturedCalls.comboOrdersOpts = opts;
        } else {
          capturedCalls.ordersOpts = opts;
        }
        return {
          count: 2,
          rows: [
            {
              order_id: 45,
              created_at: '2026-12-02T02:00:00.000Z',
              status: 'COMPLETED',
              payment_status: 'PAID',
              total_amount: '65000',
              used_by: 5,
              member: {
                userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' },
                rentalSessions: [{ rental_session_id: 8, status: 'ACTIVE', computer: { computer_name: 'VIP-05' } }]
              },
              processedBy: null,
              comboPackage: null,
              orderItems: [
                { service_item_id: 10, item_name: 'Sting Dâu', quantity: 2, price: '15000', is_combo_item: 0, serviceItem: { track_inventory: 1 } },
                { service_item_id: 22, item_name: 'Cơm Chiên Dương Châu', quantity: 1, price: '35000', is_combo_item: 0, serviceItem: { track_inventory: 0 } }
              ],
              transactions: [
                { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.WALLET }
              ]
            },
            {
              order_id: 46,
              created_at: '2026-12-02T02:30:00.000Z',
              status: 'COMPLETED',
              payment_status: 'PAID',
              total_amount: '40000',
              used_by: 6,
              member: { userInfo: { full_name: 'Lê Hoàng Nam', username: 'hoangnam' }, rentalSessions: [] },
              processedBy: { full_name: 'Thu Ngân Lan' },
              comboPackage: { combo_id: 3, name: 'Combo Đêm VIP' },
              orderItems: [
                { service_item_id: 10, item_name: 'Sting Dâu', quantity: 1, price: '0', is_combo_item: 1, serviceItem: { track_inventory: 1 } }
              ],
              transactions: [
                { type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.VIETQR }
              ]
            }
          ]
        };
      },
      getRealWalletTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.realOpts = opts;
        return {
          count: 1,
          rows: [
            {
              transaction_id: 102,
              created_at: '2026-12-02T02:00:00.000Z',
              type: TransactionType.INCOME,
              category: TransactionCategory.SERVICE_SALE,
              payment_method: PaymentMethodEnum.WALLET,
              amount: '65000',
              used_by: 5,
              processed_by: null,
              order_id: 45,
              memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
              processedBy: null,
              description: 'Thanh toán đơn #45 (2 Sting Dâu + 1 Cơm Chiên Dương Châu)',
              notes: ''
            }
          ]
        };
      },
      getBonusWalletTransactionsPaginated: async (_s, _e, opts) => {
        capturedCalls.bonusOpts = opts;
        return { count: 0, rows: [] };
      },
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 11, type: SupportRequestType.MACHINE_SUPPORT, status: SupportRequestStatus.RESOLVED, rating: null },
        { request_id: 12, type: SupportRequestType.ORDER_DISPUTE, status: SupportRequestStatus.RESOLVED, rating: null },
        { request_id: 13, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 5 },
        { request_id: 14, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 4 }
      ],
      getSupportRequestsPaginated: async (_s, _e, opts) => {
        capturedCalls.supportOpts = opts;
        return {
          count: 1,
          rows: [
            {
              request_id: 12,
              type: SupportRequestType.ORDER_DISPUTE,
              status: SupportRequestStatus.RESOLVED,
              title: 'Khiếu nại đơn #45',
              description: 'Cơm chiên dương châu bị nguội',
              rating: null,
              resolution_note: '[ĐÃ HOÀN TIỀN 35.000đ | GD #103] Hoàn tiền về tài khoản',
              created_at: '2026-12-02T02:50:00.000Z',
              member_id: 5,
              order_id: 45,
              member: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
              resolver: { full_name: 'Thu Ngân Lan' }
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
              amount: '35000',
              used_by: 5,
              order_id: 45,
              processed_by: 2,
              processedBy: { full_name: 'Thu Ngân Lan' },
              notes: '[Phiếu #12] Hoàn tiền Cơm chiên dương châu bị nguội'
            }
          ]
        };
      },
      getExistingReversalCodes: async () => [{ txn_code: 'REV-103' }]
    });

    const service = new ReportService(repo);
    const result = await service.getDetailedReport({
      tab: 'all',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      ordersPage: '2',
      realPage: '1',
      movementType: 'SPEND',
      search: 'minhquan',
      supportPage: '1',
      refundPage: '1'
    });

    // Tab 2: Hàng bán, tồn kho & danh sách đơn dịch vụ
    const sting = result.revenue.soldItems.find((i) => i.itemId === 10);
    assert.equal(sting.trackInventory, true);
    assert.equal(sting.restockedQuantity, 1);
    assert.equal(sting.discardedQuantity, 1);
    assert.equal(sting.refundRatePercent, 40);

    const comChien = result.revenue.soldItems.find((i) => i.itemId === 22);
    assert.equal(comChien.trackInventory, false);
    assert.equal(comChien.discardedQuantity, 0);

    assert.equal(result.revenue.lowStockItems[0].severity, 'OUT_OF_STOCK');
    assert.equal(result.revenue.lowStockItems[1].severity, 'LOW_STOCK');
    assert.equal(capturedCalls.ordersOpts.page, 2);
    assert.equal(result.revenue.serviceOrders.rows[0].computerName, 'VIP-05');
    assert.equal(result.revenue.serviceOrders.rows[0].itemsSummary, '2 Sting Dâu + 1 Cơm Chiên Dương Châu');
    assert.equal(result.revenue.serviceOrders.rows[0].staffName, 'Hệ thống');
    assert.equal(result.revenue.serviceOrders.rows[1].itemsSummary, 'Combo Đêm VIP + 1 Sting Dâu');

    // Tab 3: Lọc movementType & search + chuẩn hóa staffName = 'Hệ thống'
    assert.equal(capturedCalls.realOpts.movementType, 'SPEND');
    assert.equal(capturedCalls.realOpts.search, 'minhquan');
    assert.equal(result.wallets.realWallet.transactions.rows[0].staffName, 'Hệ thống');

    // Tab 4: Gỡ resolutionRate, giữ CSAT + complaintRefundCount + ticketId
    assert.equal('resolutionRate' in result.operations.supportSummary, false);
    assert.equal(result.operations.supportSummary.averageRating, '4.5');
    assert.equal(result.operations.supportSummary.complaintRefundCount, 1);
    assert.equal(result.operations.supportSummary.complaintRefundAmount, 25000);
    assert.equal(result.operations.refunds.transactions.rows[0].ticketId, 12);
    assert.equal(result.operations.refunds.transactions.rows[0].orderId, 45);
    assert.equal(result.operations.refunds.transactions.rows[0].isReversed, true);
  });

  it('hỗ trợ fallback an toàn khi repository tối giản và lọc walletType = REAL / BONUS', async () => {
    let bonusCalled = false;
    const minimalRepo = {
      getCompletedTransactionsForOverview: async () => [],
      getSoldOrderItemsRaw: async () => [],
      getTopVipMembers: async () => [],
      getRevenueTransactionsPaginated: async () => ({ count: 0, rows: [] }),
      getRealWalletTransactionsPaginated: async () => ({ count: 0, rows: [] }),
      getBonusWalletTransactionsPaginated: async () => {
        bonusCalled = true;
        return { count: 0, rows: [] };
      }
    };
    const service = new ReportService(minimalRepo);
    const revRes = await service.getDetailedReport({ tab: 'revenue', startDate: '2026-12-02', endDate: '2026-12-02' });
    assert.deepEqual(revRes.revenue.serviceOrders.rows, []);
    assert.deepEqual(revRes.revenue.lowStockItems, []);

    const walletRes = await service.getDetailedReport({ tab: 'wallets', walletType: 'REAL' });
    assert.equal(bonusCalled, false);
    assert.equal(walletRes.wallets.walletType, 'REAL');
  });
});

describe('ReportService & reportExcelBuilder - Xuất Excel thuần Việt đồng bộ 5 sheet', () => {
  it('parseExcelSections lọc danh sách hợp lệ và fallback đủ 5 sheet', () => {
    assert.deepEqual(parseExcelSections(null), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('invalid,foo'), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('overview, items, overview'), ['overview', 'items']);
  });

  it('xuất đủ 5 sheet khớp giao diện mới (gỡ resolutionRate, món chế biến hiển thị -, đơn dịch vụ có danh sách món)', async () => {
    const sampleTopup = {
      transaction_id: 1,
      created_at: '2026-12-02T03:00:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.MEMBER_TOPUP,
      payment_method: PaymentMethodEnum.CASH,
      amount: '50000',
      used_by: 5,
      processed_by: 2,
      memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
      processedBy: { full_name: 'Thu Ngân Lan' },
      description: 'Nạp tài khoản tại quầy',
      notes: 'Tiền mặt đủ'
    };
    const sampleRefund = {
      transaction_id: 2,
      created_at: '2026-12-02T04:00:00.000Z',
      type: TransactionType.EXPENSE,
      category: TransactionCategory.REFUND,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '35000',
      used_by: 5,
      order_id: 45,
      processed_by: 2,
      processedBy: { full_name: 'Thu Ngân Lan' },
      notes: '[Phiếu #12] Hoàn Cơm chiên dương châu bị nguội'
    };
    const sampleReversal = {
      transaction_id: 3,
      txn_code: 'REV-2',
      created_at: '2026-12-02T05:00:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.REFUND_REVERSAL,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '35000',
      used_by: 5,
      order_id: 45,
      processed_by: 2,
      processedBy: { full_name: 'Thu Ngân Lan' },
      notes: 'Thu hồi do duyệt nhầm'
    };

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [sampleTopup, sampleRefund, sampleReversal],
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
          order_id: 45,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 2,
          price: '15000',
          is_combo_item: 0,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 1, ServiceCategory: { name: 'Nước uống đóng chai' } }
        },
        {
          order_id: 45,
          service_item_id: 22,
          item_name: 'Cơm Chiên Dương Châu',
          quantity: 1,
          price: '35000',
          is_combo_item: 0,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 0, ServiceCategory: { name: 'Món chế biến' } }
        }
      ],
      getServiceOrdersPaginated: async () => ({
        count: 1,
        rows: [
          {
            order_id: 45,
            created_at: '2026-12-02T03:15:00.000Z',
            status: 'COMPLETED',
            payment_status: 'PAID',
            total_amount: '65000',
            used_by: 5,
            member: {
              userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' },
              rentalSessions: [{ status: 'ACTIVE', computer: { computer_name: 'VIP-05' } }]
            },
            processedBy: { full_name: 'Thu Ngân Lan' },
            orderItems: [
              { service_item_id: 10, item_name: 'Sting Dâu', quantity: 2, price: '15000', is_combo_item: 0 },
              { service_item_id: 22, item_name: 'Cơm Chiên Dương Châu', quantity: 1, price: '35000', is_combo_item: 0 }
            ],
            transactions: [
              { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH }
            ]
          }
        ]
      }),
      getLowStockServiceItems: async () => [
        { service_item_id: 10, name: 'Sting Dâu', price: '15000', stock_quantity: 0, ServiceCategory: { name: 'Nước uống đóng chai' } }
      ],
      getRealWalletTransactionsPaginated: async () => ({ count: 1, rows: [sampleTopup] }),
      getBonusWalletTransactionsPaginated: async () => ({ count: 0, rows: [] }),
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 12, type: SupportRequestType.ORDER_DISPUTE, status: SupportRequestStatus.RESOLVED, rating: null }
      ],
      getSupportRequestsPaginated: async () => ({
        count: 1,
        rows: [
          {
            request_id: 12,
            type: SupportRequestType.ORDER_DISPUTE,
            status: SupportRequestStatus.RESOLVED,
            title: 'Khiếu nại đơn #45',
            description: 'Cơm chiên bị nguội',
            rating: null,
            resolution_note: '[Tại quầy] Hoàn tiền về tài khoản',
            created_at: '2026-12-02T03:30:00.000Z',
            member_id: 5,
            order_id: 45,
            member: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
            resolver: { full_name: 'Thu Ngân Lan' }
          }
        ]
      }),
      getRefundTransactionsPaginated: async () => ({ count: 2, rows: [sampleRefund, sampleReversal] }),
      getExistingReversalCodes: async () => [{ txn_code: 'REV-2' }]
    });

    const service = new ReportService(repo);
    const fullRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', null);
    assert.equal(fullRes.workbook.worksheets.length, 5);

    const sheet1 = fullRes.workbook.worksheets[0];
    assert.equal(sheet1.getRow(8).getCell(2).value, 'Tổng tiền thu vào');
    assert.equal(sheet1.getRow(9).getCell(2).value, 'Tổng hoàn và chi thực tế');
    assert.equal(sheet1.getRow(10).getCell(2).value, 'Tiền mặt tại quầy ròng');
    assert.equal(sheet1.getRow(10).getCell(3).value, 50000);

    const sheet2 = fullRes.workbook.worksheets[1];
    assert.equal(sheet2.name, '2. Đơn Dịch Vụ & Combo');
    assert.equal(sheet2.getRow(13).getCell(5).value, '2 Sting Dâu + 1 Cơm Chiên Dương Châu');

    const sheet3 = fullRes.workbook.worksheets[2];
    // Dòng 8 (Cơm Chiên Dương Châu - doanh thu cao hơn 35k): món chế biến hiển thị '-'
    assert.equal(sheet3.getRow(8).getCell(10).value, '-');
    assert.equal(sheet3.getRow(8).getCell(11).value, '-');
    assert.equal(sheet3.getRow(10).getCell(2).value, 'TỔNG CỘNG');

    const sheet4 = fullRes.workbook.worksheets[3];
    assert.equal(sheet4.name, '4. Ví Hội Viên & Khuyến Mãi');

    const sheet5 = fullRes.workbook.worksheets[4];
    assert.equal(sheet5.name, '5. Khiếu Nại & Hoàn Tiền');
    assert.equal(sheet5.getRow(17).getCell(3).value, 'Phiếu #12 • Đơn #45');
    assert.equal(sheet5.getRow(17).getCell(6).value, 'Đã bị hủy hoàn');
    assert.equal(sheet5.getRow(18).getCell(6).value, 'Giao dịch thu hồi hủy hoàn');

    const partialRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'overview,items');
    assert.equal(partialRes.workbook.worksheets.length, 2);

    const hourlyRes = await service.exportRevenueExcel(1, '2026-12-02', '2026-12-02', 'overview');
    const hourlySheet = hourlyRes.workbook.worksheets[0];
    assert.equal(hourlySheet.getRow(22).getCell(1).value, '3. DOANH THU TIỀN THẬT THEO KHUNG GIỜ');
  });
});

describe('ReportService - Biểu đồ 6 khung giờ (hourly), so sánh kỳ lịch trọn vẹn và totalCashOutflow', () => {
  it('tự động chia 6 khung giờ Việt Nam khi lọc 1 ngày và tính chuẩn totalCashOutflow + netBonusChange', async () => {
    const singleDayTxns = [
      // 02:15 VN (19:15 UTC hôm trước) -> khung 00h - 04h
      {
        transaction_id: 1,
        created_at: '2026-12-13T19:15:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '150000'
      },
      // 09:30 VN -> khung 08h - 12h
      {
        transaction_id: 2,
        created_at: '2026-12-14T02:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.CASH,
        amount: '45000'
      },
      // 21:45 VN -> khung 20h - 24h
      {
        transaction_id: 3,
        created_at: '2026-12-14T14:45:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.COMBO_PURCHASE,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '60000'
      },
      // Hoàn tiền mặt 20k + Trừ tiền sửa sai TM 30k - Thu hồi hoàn TM 5k = 45k chi thực tế
      {
        transaction_id: 4,
        created_at: '2026-12-14T05:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.CASH,
        amount: '20000'
      },
      {
        transaction_id: 5,
        created_at: '2026-12-14T06:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.CASH,
        amount: '30000'
      },
      {
        transaction_id: 6,
        created_at: '2026-12-14T07:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        payment_method: PaymentMethodEnum.CASH,
        amount: '5000'
      },
      // Hoàn về WALLET 15k không được cộng vào totalCashOutflow tiền thật
      {
        transaction_id: 7,
        created_at: '2026-12-14T07:15:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '15000'
      },
      // Tặng khuyến mãi 30k, thu hồi 10k -> thực tặng +20k
      {
        transaction_id: 8,
        created_at: '2026-12-14T08:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.BONUS_TOPUP,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '30000'
      },
      {
        transaction_id: 9,
        created_at: '2026-12-14T08:30:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.BONUS_WITHDRAW,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '10000'
      }
    ];

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async (start) =>
        start.toISOString().startsWith('2026-12-12') ? [] : singleDayTxns
    });
    const service = new ReportService(repo);
    const res = await service.getDetailedReport({
      tab: 'overview',
      preset: 'today',
      startDate: '2026-12-14',
      endDate: '2026-12-14'
    });

    assert.equal(res.overview.chartGranularity, 'hourly');
    assert.equal(res.overview.chartData.length, 6);
    assert.equal(res.overview.chartData[0].displayDate, '00h - 04h');
    assert.equal(res.overview.chartData[0].topupRevenue, 150000);
    assert.equal(res.overview.chartData[2].displayDate, '08h - 12h');
    assert.equal(res.overview.chartData[2].serviceRevenue, 45000);
    assert.equal(res.overview.chartData[5].displayDate, '20h - 24h');
    assert.equal(res.overview.chartData[5].comboRevenue, 60000);
    assert.equal(res.overview.chartData[5].totalRevenue, 60000);

    assert.equal(res.overview.summary.cashInflow, 255000);
    assert.equal(res.overview.summary.totalCashOutflow, 45000);
    assert.equal(res.overview.summary.netCashFlow, 210000);
    assert.equal(res.overview.summary.netBonusChange, 20000);
    assert.equal(res.overview.comparison.comparisonLabel, 'So với trọn Hôm qua');
    assert.equal(res.overview.comparison.previousStartDate, '13/12/2026');
    assert.equal(res.overview.comparison.previousEndDate, '13/12/2026');
  });

  it('tính chính xác kỳ đối chiếu trọn vẹn cho yesterday, this_week, this_month (kể cả tháng 1), 7d và 30d', () => {
    const service = new ReportService(createMockRepo());

    const yestPrev = service._computePreviousRange(
      service.resolveDateRange(1, '2026-12-13', '2026-12-13'),
      'yesterday'
    );
    assert.equal(yestPrev.startDateText, '2026-12-12');
    assert.equal(yestPrev.endDateText, '2026-12-12');
    assert.equal(yestPrev.comparisonLabel, 'So với trọn Hôm kia');

    // Tuần hiện tại bắt đầu từ Chủ nhật 2026-12-13 (thuộc tuần 07/12..13/12 -> tuần trước 30/11..06/12)
    const weekSunPrev = service._computePreviousRange(
      service.resolveDateRange(1, '2026-12-13', '2026-12-13'),
      'this_week'
    );
    assert.equal(weekSunPrev.startDateText, '2026-11-30');
    assert.equal(weekSunPrev.endDateText, '2026-12-06');
    assert.equal(weekSunPrev.comparisonLabel, 'So với trọn Tuần trước');

    // Tháng 12/2026 -> trọn tháng 11/2026 (30 ngày)
    const decPrev = service._computePreviousRange(
      service.resolveDateRange(14, '2026-12-01', '2026-12-14'),
      'this_month'
    );
    assert.equal(decPrev.startDateText, '2026-11-01');
    assert.equal(decPrev.endDateText, '2026-11-30');
    assert.equal(decPrev.comparisonLabel, 'So với trọn Tháng trước');

    // Tháng 01/2026 -> trọn tháng 12/2025 (31 ngày)
    const janPrev = service._computePreviousRange(
      service.resolveDateRange(5, '2026-01-01', '2026-01-05'),
      'this_month'
    );
    assert.equal(janPrev.startDateText, '2025-12-01');
    assert.equal(janPrev.endDateText, '2025-12-31');

    const prev7d = service._computePreviousRange(
      service.resolveDateRange(7, '2026-12-08', '2026-12-14'),
      '7d'
    );
    assert.equal(prev7d.comparisonLabel, 'So với 7 ngày liền trước');

    const prev30d = service._computePreviousRange(
      service.resolveDateRange(30, '2026-11-15', '2026-12-14'),
      '30d'
    );
    assert.equal(prev30d.comparisonLabel, 'So với 30 ngày liền trước');
  });

  it('trả riêng danh sách nhận xét feedbacks (CSAT) song song với danh sách sự cố ở tab operations', async () => {
    const repo = createMockRepo({
      getSupportRequestsPaginated: async (_s, _e, opts) => {
        if (opts.supportType === SupportRequestType.FEEDBACK) {
          return {
            count: 1,
            rows: [
              {
                request_id: 90,
                type: SupportRequestType.FEEDBACK,
                status: SupportRequestStatus.RESOLVED,
                rating: 5,
                description: 'Phòng máy mát, phục vụ nhanh',
                created_at: '2026-12-14T04:00:00.000Z',
                member: { userInfo: { full_name: 'Trần Quốc Bảo', username: 'quocbao' } }
              }
            ]
          };
        }
        return { count: 0, rows: [] };
      }
    });
    const service = new ReportService(repo);
    const res = await service.getDetailedReport({
      tab: 'operations',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      supportType: 'INCIDENTS',
      feedbackPage: '1'
    });

    assert.equal(res.operations.feedbacks.total, 1);
    assert.equal(res.operations.feedbacks.rows[0].rating, 5);
    assert.equal(res.operations.feedbacks.rows[0].memberName, 'Trần Quốc Bảo');
  });

  it('tổng hợp bảng doanh số theo gói Combo (kèm nội dung gói), tách orderKind SERVICE/COMBO và nguồn hoàn tiền', async () => {
    const capturedOrderCalls = [];
    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async () => [
        {
          transaction_id: 201,
          created_at: '2026-12-14T03:00:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.CASH,
          amount: '30000',
          notes: '[Phiếu #8] Khách báo nước ấm [Món: 2x Sting | Nhập kho: 1x Sting | Hủy bỏ: 1x Sting]'
        },
        {
          transaction_id: 202,
          created_at: '2026-12-14T04:00:00.000Z',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.WALLET,
          amount: '20000',
          notes: 'Đổi nhầm món tại quầy'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        {
          order_id: 50,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 1,
          price: '0',
          is_combo_item: 1,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 1, price: '15000', ServiceCategory: { name: 'Nước uống' } }
        }
      ],
      getSoldCombosRaw: async () => [
        {
          order_id: 50,
          combo_id: 3,
          total_amount: '50000',
          comboPackage: {
            combo_id: 3,
            name: 'Combo Đêm VIP',
            price: '50000',
            duration_minutes: 180,
            comboItems: [{ service_item_id: 10, quantity: 1, serviceItem: { name: 'Sting Dâu' } }]
          },
          transactions: [
            { type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.WALLET }
          ]
        },
        {
          order_id: 51,
          combo_id: 4,
          total_amount: '25000',
          comboPackage: { combo_id: 4, name: 'Combo Nhanh', price: '25000', duration_minutes: 45, comboItems: [] },
          transactions: [
            { type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.VIETQR }
          ]
        },
        {
          order_id: 52,
          combo_id: 5,
          total_amount: '35000',
          comboPackage: { combo_id: 5, name: 'Combo Sáng', price: '35000', duration_minutes: 90, comboItems: [] },
          transactions: [
            { type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.CASH }
          ]
        }
      ],
      getServiceOrdersPaginated: async (_s, _e, opts) => {
        capturedOrderCalls.push(opts);
        return { count: 0, rows: [] };
      },
      getRefundTransactionsPaginated: async () => ({
        count: 2,
        rows: [
          {
            transaction_id: 201,
            created_at: '2026-12-14T03:00:00.000Z',
            type: TransactionType.EXPENSE,
            category: TransactionCategory.REFUND,
            payment_method: PaymentMethodEnum.CASH,
            amount: '30000',
            order_id: 60,
            notes: '[Phiếu #8] Khách báo nước ấm [Món: 2x Sting | Nhập kho: 1x Sting | Hủy bỏ: 1x Sting]'
          },
          {
            transaction_id: 202,
            created_at: '2026-12-14T04:00:00.000Z',
            type: TransactionType.EXPENSE,
            category: TransactionCategory.REFUND,
            payment_method: PaymentMethodEnum.WALLET,
            amount: '20000',
            order_id: 61,
            notes: 'Đổi nhầm món tại quầy'
          }
        ]
      })
    });

    const service = new ReportService(repo);
    const res = await service.getDetailedReport({
      tab: 'all',
      startDate: '2026-12-14',
      endDate: '2026-12-14',
      orderKind: 'SERVICE',
      ordersPage: '1',
      comboOrdersPage: '2'
    });

    assert.equal(capturedOrderCalls[0].orderKind, 'SERVICE');
    assert.equal(capturedOrderCalls[1].orderKind, 'COMBO');
    assert.equal(capturedOrderCalls[1].page, 2);
    assert.equal(res.revenue.soldItems[0].unitPrice, 15000);
    assert.equal(res.revenue.soldCombos.length, 3);
    assert.equal(res.revenue.soldCombos[0].packageContents, '3 giờ chơi + 1 Sting Dâu');
    assert.equal(res.revenue.soldCombos[1].packageContents, '1.5 giờ chơi');
    assert.equal(res.revenue.soldCombos[2].packageContents, '45 phút chơi');
    assert.equal(service._formatComboContents(null), '—');

    assert.equal(res.operations.refunds.summary.complaintRefundCount, 1);
    assert.equal(res.operations.refunds.summary.counterRefundCount, 1);
    assert.equal(res.operations.refunds.summary.counterRefundAmount, 20000);
    assert.equal(res.operations.refunds.transactions.rows[0].refundSource, 'COMPLAINT');
    assert.equal(
      res.operations.refunds.transactions.rows[0].inventoryHandling,
      'Món: 2x Sting | Nhập kho: 1x Sting | Hủy bỏ: 1x Sting'
    );
    assert.equal(res.operations.refunds.transactions.rows[1].refundSource, 'COUNTER');
    assert.equal(res.operations.refunds.transactions.rows[1].inventoryHandling, 'Không biến động kho');
  });
});