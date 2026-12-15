const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportService } = require('../../../src/services/reportService');
const { parseExcelSections, ALLOWED_SECTIONS } = require('../../../src/services/reportExcelBuilder');
const {
  translateLabel,
  formatChangeLabel,
  formatDateTimeLabelVN,
  formatSupportDetailText,
  formatRefundStatusLabel,
  formatRefundOriginRef,
  PAYMENT_METHOD_LABELS
} = require('../../../src/services/reports/reportExcelStyles');
const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  SupportRequestType,
  SupportRequestStatus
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

describe('reportExcelStyles & reportExcelBuilder - Xuất Excel 5 sheet chuẩn tiếng Việt', () => {
  it('parseExcelSections và các helper định dạng nhãn/ngày/trạng thái hoạt động đúng (giữ đúng 3 PTTT)', () => {
    assert.deepEqual(Object.keys(PAYMENT_METHOD_LABELS).sort(), ['CASH', 'VIETQR', 'WALLET']);
    assert.equal(PAYMENT_METHOD_LABELS.WALLET, 'Ví hội viên');

    assert.deepEqual(parseExcelSections(null), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('invalid,foo'), [...ALLOWED_SECTIONS]);
    assert.deepEqual(parseExcelSections('overview, items, overview'), ['overview', 'items']);

    assert.equal(translateLabel(PAYMENT_METHOD_LABELS, null), '—');
    assert.equal(translateLabel(PAYMENT_METHOD_LABELS, 'UNKNOWN'), 'UNKNOWN');
    assert.equal(formatChangeLabel(null), 'Mới phát sinh / —');
    assert.equal(formatChangeLabel(12.5), '+12.5%');
    assert.equal(formatChangeLabel(-4), '-4%');

    assert.equal(formatDateTimeLabelVN(null), '');
    assert.equal(formatDateTimeLabelVN('invalid-date'), '');
    assert.ok(formatDateTimeLabelVN(new Date('2026-12-02T03:00:00.000Z')).length > 0);

    assert.equal(formatSupportDetailText({ rating: 5, description: 'Rất tốt', resolutionNote: 'Đã cảm ơn' }), '5★ - Rất tốt | Xử lý: Đã cảm ơn');
    assert.equal(formatSupportDetailText({ title: 'Lỗi chuột' }), 'Lỗi chuột');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND', isReversed: false }), 'Đã hoàn tiền');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND', isReversed: true }), 'Đã bị hủy hoàn');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND_REVERSAL' }), 'Giao dịch thu hồi hủy hoàn');
    assert.equal(formatRefundOriginRef({ ticketId: 12, orderId: 45 }), 'Phiếu #12 • Đơn #45');
    assert.equal(formatRefundOriginRef({}), '—');
  });

  it('xuất đủ 5 sheet (cả daily lẫn hourly), chuẩn nhãn Hàng hóa & Dịch vụ và Ví hội viên', async () => {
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
      description: 'Nạp Ví hội viên tại quầy',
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
      notes: '[Phiếu #12] Hoàn Cơm chiên bị nguội'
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
          serviceItem: { track_inventory: 1, ServiceCategory: { name: 'Nước uống' } }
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
        count: 2,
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
          },
          {
            order_id: 46,
            created_at: '2026-12-02T03:45:00.000Z',
            status: 'PENDING',
            payment_status: 'UNPAID',
            payment_method: PaymentMethodEnum.CASH,
            total_amount: '15000',
            used_by: 6,
            member: { userInfo: { full_name: 'Lê Hoàng Nam', username: 'hoangnam' }, rentalSessions: [] },
            orderItems: [],
            transactions: []
          }
        ]
      }),
      getLowStockServiceItems: async () => [
        { service_item_id: 10, name: 'Sting Dâu', price: '15000', stock_quantity: 0, ServiceCategory: { name: 'Nước uống' } },
        { service_item_id: 11, name: 'Mì Ly', price: '12000', stock_quantity: 4, ServiceCategory: { name: 'Đồ ăn' } }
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
            resolution_note: 'Hoàn tiền về Ví hội viên',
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
    assert.equal(sheet1.getRow(13).getCell(2).value, 'Doanh thu hàng hóa và dịch vụ thực tế');

    const sheet2 = fullRes.workbook.worksheets[1];
    assert.equal(sheet2.name, '2. Đơn Hàng Hóa & Combo');
    assert.equal(sheet2.getRow(13).getCell(5).value, '2 Sting Dâu + 1 Cơm Chiên Dương Châu');
    assert.equal(sheet2.getRow(14).getCell(6).value, 'Tiền mặt tại quầy (Chưa thu tiền)');

    const sheet3 = fullRes.workbook.worksheets[2];
    assert.equal(sheet3.getRow(8).getCell(10).value, '-');
    assert.equal(sheet3.getRow(10).getCell(2).value, 'TỔNG CỘNG');

    const sheet4 = fullRes.workbook.worksheets[3];
    assert.equal(sheet4.name, '4. Ví Hội Viên & Khuyến Mãi');

    const sheet5 = fullRes.workbook.worksheets[4];
    assert.equal(sheet5.getRow(17).getCell(3).value, 'Phiếu #12 • Đơn #45');
    assert.equal(sheet5.getRow(17).getCell(6).value, 'Đã bị hủy hoàn');
    assert.equal(sheet5.getRow(18).getCell(6).value, 'Giao dịch thu hồi hủy hoàn');

    const partialRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'overview,items');
    assert.equal(partialRes.workbook.worksheets.length, 2);

    const hourlyRes = await service.exportRevenueExcel(1, '2026-12-02', '2026-12-02', 'overview');
    assert.equal(hourlyRes.workbook.worksheets[0].getRow(22).getCell(1).value, '3. DOANH THU TIỀN THẬT THEO KHUNG GIỜ');
  });
});