const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { ReportService } = require('../../../src/services/reportService');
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

describe('ReportService - Chi tiết Hàng hóa/Combo, Ví hội viên và Khiếu nại/Hoàn tiền', () => {
  it('[REPORT-DETAILS-01] tổng hợp đầy đủ 4 nhóm dữ liệu, phân biệt trackInventory, lọc movementType/search, gắn ticketId và nguồn hoàn tiền', async () => {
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
          notes: '[Phiếu #12] Hoàn tiền Cơm chiên bị nguội [Món: 1x Cơm chiên | Nhập kho: 0 | Hủy bỏ: 1x Cơm chiên]'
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
          category: TransactionCategory.REFUND,
          payment_method: PaymentMethodEnum.CASH,
          amount: '15000',
          notes: 'Đổi nhầm món tại quầy'
        }
      ],
      getSoldOrderItemsRaw: async () => [
        {
          order_id: 45,
          service_item_id: 10,
          item_name: 'Sting Dâu',
          quantity: 4,
          price: '15000',
          is_combo_item: 0,
          refunded_quantity: 2,
          restocked_quantity: 1,
          serviceItem: { track_inventory: 1, price: '15000', ServiceCategory: { name: 'Nước uống' } }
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
          serviceItem: { track_inventory: 1, price: '15000', ServiceCategory: { name: 'Nước uống' } }
        },
        {
          order_id: 45,
          service_item_id: 22,
          item_name: 'Cơm Chiên Dương Châu',
          quantity: 2,
          price: '35000',
          is_combo_item: 0,
          refunded_quantity: 1,
          restocked_quantity: 0,
          serviceItem: { track_inventory: 0, price: '35000', ServiceCategory: { name: 'Món chế biến' } }
        },
        // Dòng combo không có service_item_id để phủ nhánh fallback key & unitPrice
        {
          order_id: 47,
          service_item_id: null,
          item_name: 'Trà Đá',
          quantity: 1,
          price: '0',
          is_combo_item: 1,
          refunded_quantity: 0,
          restocked_quantity: 0,
          serviceItem: { price: '5000' }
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
            { type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.WALLET }
          ]
        },
        {
          order_id: 52,
          combo_id: 5,
          total_amount: '35000',
          comboPackage: { combo_id: 5, name: 'Combo Sáng', price: '35000', duration_minutes: 90, comboItems: [] },
          transactions: []
        }
      ],
      getLowStockServiceItems: async () => [
        { service_item_id: 10, name: 'Sting Dâu', price: '15000', stock_quantity: 0, ServiceCategory: { name: 'Nước uống' } },
        { service_item_id: 11, name: 'Mì Ly', price: '12000', stock_quantity: 4, ServiceCategory: { name: 'Đồ ăn nhanh' } }
      ],
      getServiceOrdersPaginated: async (_s, _e, opts) => {
        if (opts.orderKind === 'COMBO') capturedCalls.comboOrdersOpts = opts;
        else capturedCalls.ordersOpts = opts;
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
              total_amount: '50000',
              used_by: 6,
              member: { userInfo: { full_name: 'Lê Hoàng Nam', username: 'hoangnam' }, rentalSessions: [] },
              processedBy: { full_name: 'Thu Ngân Lan' },
              comboPackage: { combo_id: 3, name: 'Combo Đêm VIP' },
              orderItems: [{ service_item_id: 10, item_name: 'Sting Dâu', quantity: 1, price: '0', is_combo_item: 1 }],
              transactions: []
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
              order_id: 45,
              memberInfo: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
              description: 'Thanh toán đơn #45'
            }
          ]
        };
      },
      getSupportRequestsSummaryRaw: async () => [
        { request_id: 11, type: SupportRequestType.MACHINE_SUPPORT, status: SupportRequestStatus.PENDING, rating: null },
        { request_id: 12, type: SupportRequestType.ORDER_DISPUTE, status: SupportRequestStatus.RESOLVED, rating: null },
        { request_id: 13, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 5 },
        { request_id: 14, type: SupportRequestType.FEEDBACK, status: SupportRequestStatus.RESOLVED, rating: 4 }
      ],
      getSupportRequestsPaginated: async (_s, _e, opts) => {
        if (opts.supportType === SupportRequestType.FEEDBACK) {
          return {
            count: 1,
            rows: [
              {
                request_id: 13,
                type: SupportRequestType.FEEDBACK,
                status: SupportRequestStatus.RESOLVED,
                rating: 5,
                description: 'Phòng máy mát',
                created_at: '2026-12-02T04:00:00.000Z',
                member: { userInfo: { full_name: 'Trần Quốc Bảo', username: 'quocbao' } }
              }
            ]
          };
        }
        return {
          count: 1,
          rows: [
            {
              request_id: 12,
              type: SupportRequestType.ORDER_DISPUTE,
              status: SupportRequestStatus.RESOLVED,
              title: 'Khiếu nại đơn #45',
              description: 'Cơm chiên bị nguội',
              resolution_note: 'Hoàn tiền về Ví hội viên',
              created_at: '2026-12-02T02:50:00.000Z',
              member_id: 5,
              order_id: 45,
              member: { userInfo: { full_name: 'Nguyễn Minh Quân', username: 'minhquan' } },
              resolver: { full_name: 'Thu Ngân Lan' }
            }
          ]
        };
      },
      getRefundTransactionsPaginated: async () => ({
        count: 2,
        rows: [
          {
            transaction_id: 103,
            created_at: '2026-12-02T03:00:00.000Z',
            type: TransactionType.EXPENSE,
            category: TransactionCategory.REFUND,
            payment_method: PaymentMethodEnum.WALLET,
            amount: '35000',
            order_id: 45,
            notes: '[Phiếu #12] Hoàn tiền Cơm chiên bị nguội [Món: 1x Cơm chiên | Nhập kho: 0 | Hủy bỏ: 1x Cơm chiên]'
          },
          {
            transaction_id: 105,
            created_at: '2026-12-02T04:30:00.000Z',
            type: TransactionType.EXPENSE,
            category: TransactionCategory.REFUND,
            payment_method: PaymentMethodEnum.CASH,
            amount: '15000',
            order_id: 46,
            notes: 'Đổi nhầm món tại quầy'
          }
        ]
      }),
      getExistingReversalCodes: async () => [{ txn_code: 'REV-103' }]
    });

    const service = new ReportService(repo);
    const result = await service.getDetailedReport({
      tab: 'all',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      orderKind: 'SERVICE',
      ordersPage: '2',
      comboOrdersPage: '3',
      movementType: 'SPEND',
      search: 'minhquan'
    });

    const sting = result.revenue.soldItems.find((i) => i.itemId === 10);
    assert.equal(sting.trackInventory, true);
    assert.equal(sting.discardedQuantity, 1);
    assert.equal(sting.unitPrice, 15000);
    assert.equal(result.revenue.soldItems.find((i) => i.itemId === 22).discardedQuantity, 0);
    assert.equal(result.revenue.lowStockItems[0].severity, 'OUT_OF_STOCK');
    assert.equal(result.revenue.lowStockItems[1].severity, 'LOW_STOCK');

    assert.equal(result.revenue.soldCombos.length, 3);
    assert.equal(result.revenue.soldCombos[0].packageContents, '3 giờ chơi + 1 Sting Dâu');
    assert.equal(result.revenue.soldCombos[0].walletCount, 1);
    assert.equal(result.revenue.soldCombos[0].walletRevenue, 50000);
    assert.equal('directCount' in result.revenue.soldCombos[0], false);
    assert.equal('directRevenue' in result.revenue.soldCombos[0], false);
    assert.equal(result.revenue.soldCombos[1].packageContents, '1.5 giờ chơi');
    assert.equal(result.revenue.soldCombos[2].packageContents, '45 phút chơi');
    assert.equal(service._formatComboContents(null), '—');

    assert.equal(capturedCalls.ordersOpts.orderKind, 'SERVICE');
    assert.equal(capturedCalls.ordersOpts.page, 2);
    assert.equal(capturedCalls.comboOrdersOpts.orderKind, 'COMBO');
    assert.equal(capturedCalls.comboOrdersOpts.page, 3);
    assert.equal(result.revenue.serviceOrders.rows[0].computerName, 'VIP-05');
    assert.equal(result.revenue.serviceOrders.rows[1].paymentMethod, PaymentMethodEnum.CASH);

    assert.equal(capturedCalls.realOpts.movementType, 'SPEND');
    assert.equal(capturedCalls.realOpts.search, 'minhquan');
    assert.equal(result.wallets.realWallet.transactions.rows[0].staffName, 'Hệ thống');

    assert.equal(result.operations.supportSummary.averageRating, '4.5');
    assert.equal(result.operations.feedbacks.rows[0].memberName, 'Trần Quốc Bảo');
    assert.equal(result.operations.refunds.summary.complaintRefundCount, 1);
    assert.equal(result.operations.refunds.summary.counterRefundCount, 1);
    assert.equal(result.operations.refunds.transactions.rows[0].refundSource, 'COMPLAINT');
    assert.equal(result.operations.refunds.transactions.rows[0].isReversed, true);
    assert.equal(result.operations.refunds.transactions.rows[1].refundSource, 'COUNTER');
    assert.equal(result.operations.refunds.transactions.rows[1].inventoryHandling, 'Không biến động kho');
  });

  it('[REPORT-DETAILS-02] hỗ trợ fallback an toàn khi repository tối giản và lọc walletType = REAL / BONUS', async () => {
    let bonusCalled = false;
    let realCalled = false;
    const minimalRepo = {
      getCompletedTransactionsForOverview: async () => [],
      getSoldOrderItemsRaw: async () => [],
      getTopVipMembers: async () => [],
      getRevenueTransactionsPaginated: async () => ({ count: 0, rows: [] }),
      getRealWalletTransactionsPaginated: async () => {
        realCalled = true;
        return { count: 0, rows: [] };
      },
      getBonusWalletTransactionsPaginated: async () => {
        bonusCalled = true;
        return { count: 0, rows: [] };
      }
    };
    const service = new ReportService(minimalRepo);

    const revRes = await service.getDetailedReport({ tab: 'revenue', startDate: '2026-12-02', endDate: '2026-12-02' });
    assert.deepEqual(revRes.revenue.serviceOrders.rows, []);
    assert.deepEqual(revRes.revenue.soldCombos, []);
    assert.deepEqual(revRes.revenue.lowStockItems, []);

    const overviewRes = await service.getDetailedReport({ tab: 'overview', startDate: '2026-12-02', endDate: '2026-12-02' });
    assert.deepEqual(overviewRes.overview.analytics.topSpendingMembers, []);

    const realOnly = await service.getDetailedReport({ tab: 'wallets', walletType: 'REAL' });
    assert.equal(bonusCalled, false);
    assert.equal(realOnly.wallets.walletType, 'REAL');

    realCalled = false;
    const bonusOnly = await service.getDetailedReport({ tab: 'wallets', walletType: 'BONUS' });
    assert.equal(realCalled, false);
    assert.equal(bonusOnly.wallets.walletType, 'BONUS');
  });
});