const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportService } = require('../../../src/services/reportService');
const {
  parseExcelSections,
  ALLOWED_SECTIONS,
  buildRevenueWorkbook
} = require('../../../src/services/reportExcelBuilder');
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
  it('[REPORT-EXCEL-01] parseExcelSections và các helper định dạng nhãn/ngày/trạng thái hoạt động đúng (giữ đúng 3 PTTT)', () => {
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

    assert.equal(
      formatSupportDetailText({ rating: 5, description: 'Rất tốt', resolutionNote: 'Đã cảm ơn' }),
      '5★ - Rất tốt | Xử lý: Đã cảm ơn'
    );
    assert.equal(formatSupportDetailText({ title: 'Lỗi chuột' }), 'Lỗi chuột');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND', isReversed: false }), 'Đã hoàn tiền');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND', isReversed: true }), 'Đã bị thu hồi hoàn');
    assert.equal(formatRefundStatusLabel({ category: 'REFUND_REVERSAL' }), 'Thu hồi tiền hoàn');
    assert.equal(formatRefundOriginRef({ ticketId: 12, orderId: 45 }), 'Phiếu #12 • Đơn #45');
    assert.equal(formatRefundOriginRef({}), '—');
  });

  it('[REPORT-EXCEL-02] xuất đủ 5 sheet (cả daily lẫn hourly) kèm dòng TỔNG CỘNG, cơ cấu Hàng hóa & Combo và cột chuẩn', async () => {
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
    const sampleServiceSale = {
      transaction_id: 4,
      created_at: '2026-12-02T03:15:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.SERVICE_SALE,
      payment_method: PaymentMethodEnum.CASH,
      amount: '65000',
      used_by: 5,
      processed_by: 2,
      memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
      processedBy: { full_name: 'Thu Ngân Lan' },
      description: 'Thanh toán đơn dịch vụ #45'
    };
    const sampleComboSale = {
      transaction_id: 5,
      created_at: '2026-12-02T03:20:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.COMBO_PURCHASE,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '40000',
      used_by: 5,
      processed_by: 2,
      memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
      processedBy: { full_name: 'Thu Ngân Lan' },
      description: 'Mua gói Combo đêm'
    };
    const sampleBonus = {
      transaction_id: 6,
      created_at: '2026-12-02T03:25:00.000Z',
      type: TransactionType.INCOME,
      category: TransactionCategory.BONUS_TOPUP,
      payment_method: PaymentMethodEnum.WALLET,
      amount: '10000',
      used_by: 5,
      processed_by: 2,
      memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
      processedBy: { full_name: 'Thu Ngân Lan' },
      notes: 'Khuyến mãi nạp cuối tuần'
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
      getCompletedTransactionsForOverview: async () => [
        sampleTopup,
        sampleServiceSale,
        sampleComboSale,
        sampleBonus,
        sampleRefund,
        sampleReversal
      ],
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
      getSoldCombosRaw: async () => [
        {
          order_id: 47,
          combo_id: 3,
          total_amount: '40000',
          comboPackage: {
            combo_id: 3,
            name: 'Combo Đêm 3H',
            price: '40000',
            duration_minutes: 180,
            comboItems: [
              { service_item_id: 10, quantity: 1, serviceItem: { service_item_id: 10, name: 'Sting Dâu' } }
            ]
          }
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
      getBonusWalletTransactionsPaginated: async () => ({ count: 1, rows: [sampleBonus] }),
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

    // Sheet 1: KPI, TỔNG CỘNG bảng giờ chơi (dòng 21), ghi chú (dòng 22) và bảng 3 (dòng 24)
    const sheet1 = fullRes.workbook.worksheets[0];
    assert.equal(sheet1.getRow(9).getCell(2).value, 'Tổng hoàn và điều chỉnh giảm');
    assert.equal(sheet1.getRow(13).getCell(2).value, 'Doanh thu hàng hóa và dịch vụ thực tế');
    assert.equal(sheet1.getRow(21).getCell(2).value, 'TỔNG CỘNG');
    assert.deepEqual(sheet1.getRow(21).getCell(3).value, { formula: 'SUM(C19:C20)' });
    assert.equal(sheet1.getRow(21).getCell(4).value, '2 giờ');
    assert.equal(sheet1.getRow(21).getCell(5).value, '100%');
    assert.deepEqual(sheet1.getRow(21).getCell(6).value, { formula: 'SUM(F19:F20)' });
    assert.ok(String(sheet1.getRow(22).getCell(1).value).includes('Ví chính và Ví khuyến mãi'));
    assert.equal(sheet1.getRow(25).getCell(3).value, 'Tiền Nạp Tài Khoản (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(4).value, 'Đơn Hàng Thu Trực Tiếp (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(5).value, 'Tổng Dòng Tiền Thực Thu (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(6).value, 'Tiền Sử Dụng Máy Qua Ví (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(7).value, 'Tiền Mua Hàng Qua Ví (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(8).value, 'Tiền Mua Combo Qua Ví (VNĐ)');
    assert.equal(sheet1.getRow(25).getCell(9).value, 'Tổng Tiêu Thụ Qua Ví (VNĐ)');
    assert.equal(sheet1.getRow(27).getCell(6).value, 24000);
    assert.equal(sheet1.getRow(27).getCell(8).value, 40000);
    assert.equal(sheet1.getRow(27).getCell(9).value, 64000);
    assert.deepEqual(sheet1.getRow(28).getCell(5).value, { formula: 'SUM(E26:E27)' });
    assert.deepEqual(sheet1.getRow(28).getCell(9).value, { formula: 'SUM(I26:I27)' });

    // Sheet 2: KPI đầu sheet (dòng 6–9) + Cơ cấu thanh toán (dòng 11–15) + Đơn hàng (dòng 17–21)
    const sheet2 = fullRes.workbook.worksheets[1];
    assert.equal(sheet2.name, '2. Đơn Hàng Hóa & Combo');
    assert.equal(sheet2.getRow(6).getCell(3).value, '2 đơn');
    assert.equal(sheet2.getRow(7).getCell(3).value, 105000);
    assert.equal(sheet2.getRow(8).getCell(3).value, 65000);
    assert.equal(sheet2.getRow(9).getCell(3).value, 40000);
    assert.equal(sheet2.getCell('A11').value, '1. CƠ CẤU THANH TOÁN HÀNG HÓA VÀ COMBO');
    assert.equal(sheet2.getRow(13).getCell(2).value, 'Tiền mặt tại quầy');
    assert.equal(sheet2.getRow(14).getCell(2).value, 'Ví hội viên');
    assert.equal(sheet2.getRow(15).getCell(2).value, 'TỔNG CỘNG');
    assert.equal(sheet2.getRow(15).getCell(3).value, '100%');
    assert.deepEqual(sheet2.getRow(15).getCell(4).value, { formula: 'SUM(D13:D14)' });
    assert.equal(sheet2.getRow(19).getCell(5).value, '2 Sting Dâu + 1 Cơm Chiên Dương Châu');
    assert.equal(sheet2.getRow(20).getCell(6).value, 'Tiền mặt tại quầy (Chưa thu tiền)');
    assert.equal(sheet2.getRow(21).getCell(2).value, 'TỔNG CỘNG');
    assert.deepEqual(sheet2.getRow(21).getCell(7).value, { formula: 'SUM(G19:G20)' });

    // Sheet 3: KPI đầu sheet (dòng 6–9) + Hàng hóa (dòng 11–15) + Doanh số Combo (dòng 17–20) + Tồn kho thấp (dòng 22–25)
    const sheet3 = fullRes.workbook.worksheets[2];
    assert.equal(sheet3.getRow(6).getCell(3).value, '3 món');
    assert.equal(sheet3.getRow(7).getCell(3).value, 65000);
    assert.equal(sheet3.getRow(8).getCell(3).value, 40000);
    assert.equal(sheet3.getRow(9).getCell(3).value, '2 mặt hàng');
    assert.equal(sheet3.getRow(13).getCell(10).value, '-');
    assert.equal(sheet3.getRow(15).getCell(2).value, 'TỔNG CỘNG');
    assert.equal(sheet3.getCell('A17').value, '2. DOANH SỐ THEO TỪNG GÓI COMBO');
    assert.equal(sheet3.getRow(19).getCell(2).value, 'Combo Đêm 3H');
    assert.equal(sheet3.getRow(19).getCell(3).value, '3 giờ chơi + 1 Sting Dâu');
    assert.equal(sheet3.getRow(19).getCell(7).value, 40000);
    assert.equal(sheet3.getRow(20).getCell(2).value, 'TỔNG CỘNG');
    assert.deepEqual(sheet3.getRow(20).getCell(7).value, { formula: 'SUM(G19:G19)' });
    assert.equal(sheet3.getCell('A22').value, '3. CẢNH BÁO HÀNG TỒN KHO THẤP (CẦN NHẬP THÊM)');
    assert.equal(sheet3.getRow(23).getCell(5).value, 'Đơn Giá (VNĐ)');
    assert.equal(sheet3.getRow(23).getCell(6).value, null);
    assert.equal(sheet3.getRow(24).getCell(4).value, '0 (Hết hàng)');
    assert.equal(sheet3.getRow(25).getCell(4).value, '4');

    // Sheet 4: Tổng hợp Ví chính (dòng 7–14) + Ví khuyến mãi (dòng 17–19) + 2 bảng bản ghi SUMIF
    const sheet4 = fullRes.workbook.worksheets[3];
    assert.equal(sheet4.name, '4. Ví Hội Viên & Khuyến Mãi');
    assert.equal(sheet4.getRow(7).getCell(3).value, 50000);
    assert.equal(sheet4.getRow(8).getCell(3).value, 24000);
    assert.equal(sheet4.getRow(10).getCell(3).value, 40000);
    assert.equal(sheet4.getRow(17).getCell(3).value, 10000);
    assert.equal(sheet4.getRow(19).getCell(3).value, 10000);
    assert.equal(sheet4.getRow(24).getCell(2).value, 'CHÊNH LỆCH THU - CHI');
    assert.deepEqual(sheet4.getRow(24).getCell(6).value, {
      formula: 'SUMIF(C23:C23,"Nạp Ví hội viên",F23:F23)+SUMIF(C23:C23,"Hoàn tiền sự cố",F23:F23)-SUMIF(C23:C23,"Bán hàng hóa và dịch vụ",F23:F23)-SUMIF(C23:C23,"Mua gói Combo",F23:F23)-SUMIF(C23:C23,"Điều chỉnh giảm số dư",F23:F23)-SUMIF(C23:C23,"Thu hồi tiền hoàn",F23:F23)'
    });
    assert.equal(sheet4.getRow(29).getCell(2).value, 'CHÊNH LỆCH THU - CHI');
    assert.deepEqual(sheet4.getRow(29).getCell(6).value, {
      formula: 'SUMIF(D28:D28,"Thu",F28:F28)-SUMIF(D28:D28,"Chi",F28:F28)'
    });
    // Sheet 5: KPI đầu sheet (dòng 6–10) + Bảng 1 (dòng 12–14) + Bảng 2 TỔNG HOÀN THỰC TẾ bằng SUMIF (dòng 16–20)
    const sheet5 = fullRes.workbook.worksheets[4];
    assert.equal(sheet5.getRow(8).getCell(3).value, 0);
    assert.equal(sheet5.getRow(9).getCell(3).value, 35000);
    assert.equal(sheet5.getRow(13).getCell(4).value, 'Hội Viên');
    assert.equal(sheet5.getRow(13).getCell(8).value, null);
    assert.equal(sheet5.getRow(14).getCell(4).value, 'Nguyễn Minh Quân');
    assert.equal(sheet5.getCell('A16').value, '2. ĐỐI SOÁT HOÀN TIỀN VÀ THU HỒI TIỀN HOÀN');
    assert.equal(sheet5.getRow(18).getCell(3).value, 'Phiếu #12 • Đơn #45');
    assert.equal(sheet5.getRow(18).getCell(6).value, 'Đã bị thu hồi hoàn');
    assert.equal(sheet5.getRow(19).getCell(6).value, 'Thu hồi tiền hoàn');
    assert.equal(sheet5.getRow(20).getCell(2).value, 'TỔNG HOÀN THỰC TẾ');
    assert.deepEqual(sheet5.getRow(20).getCell(5).value, {
      formula: 'SUMIF(F18:F19,"<>Thu hồi tiền hoàn",E18:E19)-SUMIF(F18:F19,"Thu hồi tiền hoàn",E18:E19)'
    });

    // Kiểm chứng xuất riêng lẻ từng sheet: 'wallets' vẫn có đủ chi giờ chơi & chi Combo; 'items' vẫn có đủ bảng soldCombos
    const walletsOnlyRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'wallets');
    assert.equal(walletsOnlyRes.workbook.worksheets.length, 1);
    assert.equal(walletsOnlyRes.workbook.worksheets[0].getRow(8).getCell(3).value, 24000);
    assert.equal(walletsOnlyRes.workbook.worksheets[0].getRow(10).getCell(3).value, 40000);

    const itemsOnlyRes = await service.exportRevenueExcel(7, '2026-12-01', '2026-12-02', 'items');
    assert.equal(itemsOnlyRes.workbook.worksheets.length, 1);
    assert.equal(itemsOnlyRes.workbook.worksheets[0].getRow(19).getCell(2).value, 'Combo Đêm 3H');

    const hourlyRes = await service.exportRevenueExcel(1, '2026-12-02', '2026-12-02', 'overview');
    assert.equal(
      hourlyRes.workbook.worksheets[0].getRow(24).getCell(1).value,
      '3. DOANH THU TIỀN THẬT VÀ TIÊU THỤ QUA VÍ THEO KHUNG GIỜ'
    );
  });

  it('[REPORT-EXCEL-03] buildRevenueWorkbook xử lý an toàn khi toàn bộ bảng dữ liệu đều trống và thiếu comparison', () => {
    const emptyBundle = {
      overview: {
        summary: { startDateTime: '01/12/2026 00:00:00', endDateTime: '01/12/2026 23:59:59' },
        comparison: null,
        sessionBreakdown: null,
        chartGranularity: 'daily',
        chartData: [],
        analytics: { goodsComboPaymentMethods: [] }
      },
      revenue: { serviceOrders: { rows: [] }, soldItems: [], soldCombos: [], lowStockItems: [] },
      wallets: {
        realWallet: { summary: {}, transactions: { rows: [] } },
        bonusWallet: { summary: {}, transactions: { rows: [] } }
      },
      operations: {
        support: { summary: {}, requests: { rows: [] } },
        refunds: { summary: {}, transactions: { rows: [] } }
      }
    };

    const { workbook, sections } = buildRevenueWorkbook(emptyBundle, null);
    assert.equal(sections.length, 5);
    assert.equal(workbook.worksheets.length, 5);
    assert.equal(workbook.worksheets[0].getRow(7).getCell(4).value, 'Kỳ Trước (VNĐ)');
    assert.equal(workbook.worksheets[1].getCell('A15').value, '2. CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ VÀ COMBO TRONG KỲ');
    assert.equal(workbook.worksheets[2].getRow(13).getCell(2).value, null);
    assert.equal(workbook.worksheets[2].getCell('A15').value, '2. DOANH SỐ THEO TỪNG GÓI COMBO');
    assert.equal(workbook.worksheets[3].getCell('A25').value, '2. BIẾN ĐỘNG TIỀN KHUYẾN MÃI (Không tính vào doanh thu)');
    assert.equal(workbook.worksheets[4].getCell('A15').value, '2. ĐỐI SOÁT HOÀN TIỀN VÀ THU HỒI TIỀN HOÀN');
  });
});