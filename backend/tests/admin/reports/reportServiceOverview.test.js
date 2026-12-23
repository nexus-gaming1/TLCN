const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportService } = require('../../../src/services/reportService');
const { ValidationError } = require('../../../src/utils/errors');
const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  ComputerStatus
} = require('../../../src/constants/enums');

function createMockRepo(overrides = {}) {
  return {
    getCompletedTransactionsForOverview: async () => [],
    getSoldOrderItemsRaw: async () => [],
    getTopVipMembers: async () => [],
    getTopSpendingMembers: async () => [],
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

describe('ReportService & reportDateHelper - Chuẩn hóa ngày VN và kỳ đối chiếu trọn vẹn', () => {
  const service = new ReportService(createMockRepo());

  it('[REPORT-OVERVIEW-01] hỗ trợ fallback theo days, 3 định dạng ngày/giờ và wrapper format VN', () => {
    assert.equal(service.resolveDateRange(undefined, null, null).parsedDays, 7);
    assert.equal(service.resolveDateRange(999, null, null).parsedDays, 365);
    assert.equal(service.resolveDateRange(-5, null, null).parsedDays, 1);

    const rDate = service.resolveDateRange(7, '2026-12-01', '2026-12-02');
    assert.equal(rDate.parsedDays, 2);
    assert.equal(service.formatDateVN(rDate.startDate), '2026-12-01');
    assert.equal(service.formatDisplayDateVN(rDate.startDate), '01/12');
    assert.equal(service.formatFullDateVN(rDate.startDate), '01/12/2026');
    assert.equal(service.formatHourVN(new Date('2026-12-01T17:00:00.000Z')), 0);
    assert.equal(service.formatDateTimeVN(new Date('2026-12-01T17:00:00.000Z')), '2026-12-02 00:00:00');

    const rMin = service.resolveDateRange(7, '2026-12-01T08:30', '2026-12-01T14:45');
    assert.equal(rMin.startDateTimeText, '2026-12-01 08:30:00');
    assert.equal(rMin.endDateTimeText, '2026-12-01 14:45:59');

    const rSec = service.resolveDateRange(7, '2026-12-01 08:30:15', '2026-12-01 14:45:20');
    assert.equal(rSec.startDateTimeText, '2026-12-01 08:30:15');
    assert.equal(rSec.endDateTimeText, '2026-12-01 14:45:20');
  });

  it('[REPORT-OVERVIEW-02] ném ValidationError khi thiếu đầu/cuối, sai định dạng, ngày ảo, ngược ngày hoặc > 366 ngày', () => {
    assert.throws(() => service.resolveDateRange(7, '2026-12-01', ''), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '01/12/2026', '02/12/2026'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-02-31', '2026-03-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2026-12-05', '2026-12-01'), ValidationError);
    assert.throws(() => service.resolveDateRange(7, '2025-01-01', '2026-06-01'), ValidationError);
  });

  it('[REPORT-OVERVIEW-03] tính chính xác kỳ đối chiếu trọn vẹn cho yesterday, this_week, this_month (kể cả tháng 1), 7d và 30d', () => {
    const yestPrev = service._computePreviousRange(
      service.resolveDateRange(1, '2026-12-13', '2026-12-13'),
      'yesterday'
    );
    assert.equal(yestPrev.startDateText, '2026-12-12');
    assert.equal(yestPrev.comparisonLabel, 'So với trọn Hôm kia');

    const weekSunPrev = service._computePreviousRange(
      service.resolveDateRange(1, '2026-12-13', '2026-12-13'),
      'this_week'
    );
    assert.equal(weekSunPrev.startDateText, '2026-11-30');
    assert.equal(weekSunPrev.endDateText, '2026-12-06');

    const decPrev = service._computePreviousRange(
      service.resolveDateRange(14, '2026-12-01', '2026-12-14'),
      'this_month'
    );
    assert.equal(decPrev.startDateText, '2026-11-01');
    assert.equal(decPrev.endDateText, '2026-11-30');

    const janPrev = service._computePreviousRange(
      service.resolveDateRange(5, '2026-01-01', '2026-01-05'),
      'this_month'
    );
    assert.equal(janPrev.startDateText, '2025-12-01');
    assert.equal(janPrev.endDateText, '2025-12-31');

    assert.equal(
      service._computePreviousRange(service.resolveDateRange(7, '2026-12-08', '2026-12-14'), '7d').comparisonLabel,
      'So với 7 ngày liền trước'
    );
    assert.equal(
      service._computePreviousRange(service.resolveDateRange(30, '2026-11-15', '2026-12-14'), '30d').comparisonLabel,
      'So với 30 ngày liền trước'
    );
  });
});

describe('ReportService - Dòng tiền thực thu, cơ cấu kênh Hàng hóa & Combo, Top chi tiêu và phiên LOCAL/REMOTE', () => {
  it('[REPORT-OVERVIEW-04] tính chuẩn dòng tiền thực thu, tách goodsComboPaymentMethods (đủ 3 kênh, loại TOPUP) và topSpendingMembers', async () => {
    const sampleTxns = [
      {
        transaction_id: 1,
        created_at: '2026-12-01T17:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '100000'
      },
      {
        transaction_id: 2,
        created_at: '2026-12-02T03:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '30000'
      },
      {
        transaction_id: 3,
        created_at: '2026-12-02T04:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.CASH,
        amount: '50000'
      },
      {
        transaction_id: 4,
        created_at: '2026-12-02T05:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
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
      {
        transaction_id: 10,
        created_at: '2026-12-02T07:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.CASH,
        amount: '200000'
      },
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
        amount: '12000'
      },
      // Dữ liệu cũ OTHER có từ khóa khuyến mãi & không có từ khóa
      {
        transaction_id: 13,
        created_at: '2026-12-02T07:25:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.OTHER,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '5000',
        description: 'Tặng khuyến mãi cũ'
      },
      {
        transaction_id: 14,
        created_at: '2026-12-02T07:26:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.OTHER,
        payment_method: PaymentMethodEnum.CASH,
        amount: '1000',
        description: 'Ghi chú nội bộ'
      },
      {
        transaction_id: 15,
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
      ],
      getTopSpendingMembers: async () => [
        {
          memberId: 5,
          name: 'Nguyễn Minh Quân',
          username: 'minhquan',
          serviceSpend: 80000,
          comboSpend: 60000,
          sessionSpend: 30000,
          netRefundDeducted: 16000,
          totalSpend: 154000
        }
      ],
      getRentalSessionsInRange: async () => [
        {
          rental_session_id: 90,
          status: 'ENDED',
          started_at: '2026-12-02T03:00:00.000Z',
          ended_at: '2026-12-02T05:00:00.000Z',
          total_amount: '30000',
          remotePairings: []
        },
        // Phiên ngoài biên thời gian và phiên không có timestamp bị bỏ qua an toàn
        {
          rental_session_id: 91,
          status: 'ENDED',
          started_at: '2026-11-29T03:00:00.000Z',
          ended_at: '2026-11-29T05:00:00.000Z',
          total_amount: '15000',
          remotePairings: []
        },
        {
          rental_session_id: 92,
          status: 'ENDED',
          started_at: null,
          ended_at: null,
          total_amount: '10000',
          remotePairings: []
        }
      ]
    });
    const service = new ReportService(repo);
    const res = await service.getRevenueReport(7, '2026-12-01', '2026-12-02');
    const { summary, chartData, analytics } = res;

    assert.equal(summary.cashInflow, 190000);
    assert.equal(summary.netCashInDrawer, -60000);
    assert.equal(summary.netVietqrFlow, 40000);
    assert.equal(summary.netCashFlow, -20000);
    assert.equal(summary.totalServiceSales, 120000);
    assert.equal(summary.totalComboSales, 20000);
    assert.equal('directComboRevenue' in summary, false);
    assert.equal(summary.walletComboRevenue, 20000);
    assert.equal(summary.netRefundAmount, 16000);
    assert.equal(summary.netServiceRevenue, 104000);
    assert.equal(summary.bonusIssuedTotal, 55000);
    assert.equal(summary.bonusRevokedTotal, 12000);

    const day2 = chartData.find((d) => d.date === '2026-12-02');
    assert.equal(day2.topupRevenue, 100000);
    assert.equal(day2.serviceRevenue, 90000);
    assert.equal(day2.totalRevenue, 190000);
    assert.equal(day2.sessionWalletRevenue, 30000);
    assert.equal(day2.walletServiceRevenue, 30000);
    assert.equal(day2.walletComboRevenue, 20000);
    assert.equal(day2.totalWalletConsumption, 80000);
    assert.equal('comboRevenue' in day2, false);

    // Biểu đồ 1: Kênh thực thu tiền thật (CASH 150k, VIETQR 40k)
    assert.equal(analytics.paymentMethods.length, 2);
    assert.equal(analytics.paymentMethods[0].method, PaymentMethodEnum.CASH);
    assert.equal(analytics.paymentMethods[0].percentage, 78.9);

    // Biểu đồ 2: Cơ cấu thanh toán Hàng hóa & Combo (WALLET 50k, CASH 50k, VIETQR 40k - không tính TOPUP 100k)
    assert.equal(analytics.goodsComboPaymentMethods.length, 3);
    const gcTotal = analytics.goodsComboPaymentMethods.reduce((s, item) => s + item.total, 0);
    assert.equal(gcTotal, 140000);

    // Top chi tiêu thực tế
    assert.equal(analytics.topSpendingMembers.length, 1);
    assert.equal(analytics.topSpendingMembers[0].totalSpend, 154000);
    assert.equal(analytics.allSpendingMembers[0].sessionSpend, 30000);
  });

  it('[REPORT-OVERVIEW-05] tự động chia 6 khung giờ VN khi lọc 1 ngày, tính chuẩn VietQR, totalCashOutflow và phiên LOCAL/REMOTE', async () => {
    const currentTxns = [
      {
        transaction_id: 1,
        created_at: '2026-12-13T19:15:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '150000'
      },
      {
        transaction_id: 2,
        created_at: '2026-12-14T02:30:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.CASH,
        amount: '45000'
      },
      {
        transaction_id: 3,
        created_at: '2026-12-14T14:45:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '60000'
      },
      {
        transaction_id: 4,
        created_at: '2026-12-14T05:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '20000'
      },
      {
        transaction_id: 5,
        created_at: '2026-12-14T06:00:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEMBER_WITHDRAW,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '30000'
      },
      {
        transaction_id: 6,
        created_at: '2026-12-14T07:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.REFUND_REVERSAL,
        payment_method: PaymentMethodEnum.VIETQR,
        amount: '5000'
      },
      {
        transaction_id: 7,
        created_at: '2026-12-14T07:15:00.000Z',
        type: TransactionType.EXPENSE,
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '15000'
      },
      {
        transaction_id: 8,
        created_at: '2026-12-14T03:15:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.SERVICE_SALE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '25000'
      },
      {
        transaction_id: 9,
        created_at: '2026-12-14T03:20:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.COMBO_PURCHASE,
        payment_method: PaymentMethodEnum.WALLET,
        amount: '40000'
      }
    ];
    const prevTxns = [
      {
        transaction_id: 99,
        created_at: '2026-12-13T02:00:00.000Z',
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        payment_method: PaymentMethodEnum.CASH,
        amount: '200000'
      }
    ];

    const repo = createMockRepo({
      getCompletedTransactionsForOverview: async (start) =>
        start.toISOString().startsWith('2026-12-12') ? prevTxns : currentTxns,
      getRentalSessionsInRange: async () => [
        {
          rental_session_id: 1,
          status: 'ENDED',
          started_at: '2026-12-14T01:00:00.000Z',
          ended_at: '2026-12-14T03:00:00.000Z',
          total_amount: '30000',
          remotePairings: [],
          computer: { status: ComputerStatus.ONLINE }
        },
        {
          rental_session_id: 2,
          status: 'ENDED',
          started_at: '2026-12-13T16:00:00.000Z',
          ended_at: '2026-12-13T19:00:00.000Z',
          total_amount: '50000',
          remotePairings: [{ id: 'rp-1', status: 'PAIRED' }],
          computer: { status: ComputerStatus.REMOTE }
        },
        {
          rental_session_id: 3,
          status: 'ACTIVE',
          started_at: '2026-12-14T10:00:00.000Z',
          ended_at: null,
          last_billed_at: '2026-12-14T11:00:00.000Z',
          total_amount: '20000',
          remotePairings: [],
          computer: { status: ComputerStatus.REMOTE }
        },
        {
          rental_session_id: 4,
          status: 'ENDED',
          started_at: '2026-12-14T08:00:00.000Z',
          ended_at: null,
          last_billed_at: '2026-12-14T09:00:00.000Z',
          total_amount: '10000',
          remotePairings: [],
          computer: { status: ComputerStatus.ONLINE }
        },
        // Phiên lỗi/thiếu thời gian bị xử lý an toàn 0 giờ
        {
          rental_session_id: 5,
          status: 'ENDED',
          started_at: null,
          ended_at: null,
          total_amount: '0',
          remotePairings: []
        },
        {
          rental_session_id: 6,
          status: 'ENDED',
          started_at: 'invalid-date',
          ended_at: null,
          total_amount: '0',
          remotePairings: []
        },
        {
          rental_session_id: 7,
          status: 'ENDED',
          started_at: '2026-12-14T12:00:00.000Z',
          ended_at: '2026-12-14T11:00:00.000Z',
          total_amount: '0',
          remotePairings: []
        }
      ]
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
    assert.equal(res.overview.chartData[0].topupRevenue, 150000);
    assert.equal(res.overview.chartData[0].sessionWalletRevenue, 50000);
    assert.equal(res.overview.chartData[2].serviceRevenue, 45000);
    assert.equal(res.overview.chartData[2].sessionWalletRevenue, 30000);
    assert.equal(res.overview.chartData[2].walletServiceRevenue, 25000);
    assert.equal(res.overview.chartData[2].walletComboRevenue, 40000);
    assert.equal(res.overview.chartData[2].totalWalletConsumption, 95000);
    assert.equal(res.overview.chartData[4].sessionWalletRevenue, 30000);
    assert.equal(res.overview.chartData[5].serviceRevenue, 60000);
    assert.equal('comboRevenue' in res.overview.chartData[5], false);
    assert.equal(res.overview.summary.totalCashOutflow, 45000);
    assert.equal(res.overview.summary.netVietqrFlow, 15000);
    assert.equal(res.overview.comparison.comparisonLabel, 'So với trọn Hôm qua');
    assert.equal(res.overview.comparison.previousStartDate, '13/12/2026');
    assert.equal(res.overview.comparison.changePercent.cashInflow, 27.5);
    assert.equal(res.overview.comparison.changePercent.netVietqrFlow, null);
    assert.equal(res.overview.sessionBreakdown.remote.sessionCount, 2);
    assert.equal(res.overview.sessionBreakdown.local.sessionCount, 5);
  });

  it('[REPORT-OVERVIEW-06] phân bổ chính xác hourlyBreakdown 6 khung giờ VN cho phiên LOCAL và REMOTE vắt qua ranh giới khung giờ', async () => {
    const repo = createMockRepo({
      getRentalSessionsInRange: async () => [
        // LOCAL: 10:00 VN -> 14:30 VN (2.0h ở khung 08h-12h + 2.5h ở khung 12h-16h; cộng 1 phiên ở 08h-12h)
        {
          rental_session_id: 21,
          status: 'ENDED',
          started_at: '2026-12-14T03:00:00.000Z',
          ended_at: '2026-12-14T07:30:00.000Z',
          total_amount: '45000',
          remotePairings: [],
          computer: { status: ComputerStatus.ONLINE }
        },
        // REMOTE: 18:30 VN -> 21:30 VN (1.5h ở khung 16h-20h + 1.5h ở khung 20h-24h; cộng 1 phiên ở 16h-20h)
        {
          rental_session_id: 22,
          status: 'ENDED',
          started_at: '2026-12-14T11:30:00.000Z',
          ended_at: '2026-12-14T14:30:00.000Z',
          total_amount: '60000',
          remotePairings: [{ id: 'rp-22', status: 'PAIRED' }],
          computer: { status: ComputerStatus.REMOTE }
        },
        // Phiên lỗi thiếu started_at không làm sai lệch bất kỳ khung giờ nào
        {
          rental_session_id: 23,
          status: 'ENDED',
          started_at: null,
          ended_at: null,
          total_amount: '0',
          remotePairings: []
        }
      ]
    });

    const service = new ReportService(repo);
    const res = await service.getDetailedReport({
      tab: 'overview',
      preset: 'today',
      startDate: '2026-12-14',
      endDate: '2026-12-14'
    });

    const hourly = res.overview.sessionBreakdown.hourlyBreakdown;
    assert.equal(hourly.length, 6);
    assert.deepEqual(
      hourly.map((s) => s.slotKey),
      ['00-04', '04-08', '08-12', '12-16', '16-20', '20-24']
    );

    // Kiểm tra phiên LOCAL vắt qua mốc 12:00 VN
    assert.equal(hourly[2].label, '08h - 12h');
    assert.equal(hourly[2].localHours, 2);
    assert.equal(hourly[2].remoteHours, 0);
    assert.equal(hourly[2].totalHours, 2);
    assert.equal(hourly[2].localSessions, 1);

    assert.equal(hourly[3].label, '12h - 16h');
    assert.equal(hourly[3].localHours, 2.5);
    assert.equal(hourly[3].totalHours, 2.5);
    assert.equal(hourly[3].localSessions, 0);

    // Kiểm tra phiên REMOTE vắt qua mốc 20:00 VN
    assert.equal(hourly[4].label, '16h - 20h');
    assert.equal(hourly[4].remoteHours, 1.5);
    assert.equal(hourly[4].totalHours, 1.5);
    assert.equal(hourly[4].remoteSessions, 1);

    assert.equal(hourly[5].label, '20h - 24h');
    assert.equal(hourly[5].remoteHours, 1.5);
    assert.equal(hourly[5].totalHours, 1.5);
    assert.equal(hourly[5].remoteSessions, 0);
  });
});