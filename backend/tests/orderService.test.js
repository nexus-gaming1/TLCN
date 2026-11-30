const test = require('node:test');
const assert = require('node:assert/strict');
const { OrderService } = require('../src/services/orderService');
const orderSocketService = require('../src/services/orderSocketService');
const {
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory
} = require('../src/constants/enums');

// Tắt socket emit khi chạy unit test cô lập
orderSocketService.notifyOrderUpdated = () => {};
orderSocketService.notifyNewOrder = () => {};

function createOrderHarness(orderFixture, membersMap = {}, itemsMap = {}) {
  const createdTxns = [];
  const savedInstances = [];

  const mockRepo = {
    runInTransaction: async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }),
    findOrderByIdWithLock: async (id) => (Number(id) === orderFixture?.order_id ? orderFixture : null),
    findMemberByIdWithLock: async (id) => membersMap[id] || null,
    save: async (inst) => {
      savedInstances.push(inst);
      return inst;
    },
    createFinancialTransaction: async (data) => {
      const txn = { transaction_id: 500 + createdTxns.length, ...data };
      createdTxns.push(txn);
      return txn;
    },
    models: {
      ServiceItem: {
        findByPk: async (id) => itemsMap[id] || null
      }
    }
  };

  return { service: new OrderService(mockRepo), createdTxns, savedInstances };
}

test('Phase 2.1 - Tách trạng thái đơn & thanh toán: cho phép PENDING -> PREPARING khi UNPAID, chặn COMPLETED khi UNPAID', async () => {
  const order = {
    order_id: 10,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [{ service_item_id: 1, item_name: 'Mì tôm', quantity: 1, price: 25000 }],
    transactions: []
  };
  const { service } = createOrderHarness(order);

  // 1. Cho phép nhận chuẩn bị dù chưa thu tiền mặt
  const prepRes = await service.updateOrderStatus(10, OrderStatus.PREPARING, 2);
  assert.strictEqual(prepRes.status, OrderStatus.PREPARING);
  assert.strictEqual(prepRes.payment_status, PaymentStatus.UNPAID);

  // 2. Chặn chốt COMPLETED khi vẫn UNPAID
  await assert.rejects(
    () => service.updateOrderStatus(10, OrderStatus.COMPLETED, 2),
    (err) => err.statusCode === 400 && err.message.includes('chưa được thanh toán')
  );
});

test('Phase 2.2 - confirmCashPayment hoạt động ở cả PENDING và PREPARING, hỗ trợ completeOrder 1 bấm', async () => {
  const order = {
    order_id: 11,
    used_by: 5,
    status: OrderStatus.PREPARING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000 }],
    transactions: []
  };
  const { service, createdTxns } = createOrderHarness(order);

  const res = await service.confirmCashPayment(11, 3, { completeOrder: true });
  assert.strictEqual(res.payment_status, PaymentStatus.PAID);
  assert.strictEqual(res.status, OrderStatus.COMPLETED);
  assert.strictEqual(res.total_amount, 30000);
  assert.strictEqual(createdTxns.length, 1);
  assert.strictEqual(createdTxns[0].category, TransactionCategory.SERVICE_SALE);
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.CASH);
});

test('Phase 2.3 - Vá bug cancel: staffCancelOrder không hoàn kho món chế biến; customerCancelOrder hoàn đúng CASH', async () => {
  const cookedItem = { service_item_id: 1, name: 'Mì', track_inventory: false, stock_quantity: 0, is_available: true };
  const packagedItem = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 5, is_available: true };

  // 1. Staff hủy đơn gồm 1 món chế biến + 1 món đóng gói
  const staffOrder = {
    order_id: 20,
    used_by: 5,
    status: OrderStatus.PREPARING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [
      { service_item_id: 1, item_name: 'Mì', quantity: 2, price: 25000 },
      { service_item_id: 2, item_name: 'Sting', quantity: 3, price: 15000 }
    ],
    transactions: []
  };
  const { service: svc1 } = createOrderHarness(staffOrder, {}, { 1: cookedItem, 2: packagedItem });
  await svc1.staffCancelOrder(20, 2, 'Khách đổi ý');
  assert.strictEqual(cookedItem.stock_quantity, 0, 'Món chế biến không được cộng tồn kho');
  assert.strictEqual(packagedItem.stock_quantity, 8, 'Hàng đóng gói phải hoàn kho đúng +3');

  // 2. Khách tự hủy đơn PENDING đã trả bằng TIỀN MẶT -> không cộng nhầm vào ví
  const member = { member_id: 5, real_balance: 10000 };
  const cashOrder = {
    order_id: 21,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 1, item_name: 'Mì', quantity: 1, price: 25000 }],
    transactions: [{ type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 25000 }]
  };
  const { service: svc2, createdTxns } = createOrderHarness(cashOrder, { 5: member }, { 1: cookedItem });
  await svc2.customerCancelOrder(21, 5);
  assert.strictEqual(member.real_balance, 10000, 'Đơn CASH không được cộng nhầm vào ví hội viên');
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.CASH);
});

test('Phase 2.4 - refundCompletedOrder theo từng món: hoàn kho tùy chọn chỉ cho track_inventory=true, chặn vượt SL & CASH->WALLET', async () => {
  const cookedItem = { service_item_id: 1, name: 'Mì', track_inventory: false, stock_quantity: 0, is_available: true };
  const packagedItem = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 4, is_available: true };
  const member = { member_id: 5, real_balance: 20000 };

  const order = {
    order_id: 30,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 55000,
    orderItems: [
      { service_item_id: 1, item_name: 'Mì', quantity: 1, price: 25000, refunded_quantity: 0, restocked_quantity: 0 },
      { service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000, refunded_quantity: 0, restocked_quantity: 0 }
    ],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 55000 }
    ]
  };

  const { service, createdTxns } = createOrderHarness(order, { 5: member }, { 1: cookedItem, 2: packagedItem });

  // Chặn nhập kho món chế biến
  await assert.rejects(
    () => service.refundCompletedOrder(30, 2, {
      items: [{ service_item_id: 1, refund_quantity: 1, restock_quantity: 1 }],
      reason: 'Thử nhập kho món nấu'
    }),
    (err) => err.statusCode === 400 && err.message.includes('không quản lý tồn kho')
  );

  // Hoàn 1 lon Sting (nguyên vẹn -> nhập lại 1 vào kho), chọn hoàn vào VÍ từ đơn gốc CASH
  const res = await service.refundCompletedOrder(30, 2, {
    items: [{ service_item_id: 2, refund_quantity: 1, restock_quantity: 1 }],
    refund_method: PaymentMethodEnum.WALLET,
    reason: 'Khách đổi ý trả 1 lon nguyên seal'
  });

  assert.strictEqual(res.refund_amount, 15000);
  assert.strictEqual(res.payment_method, PaymentMethodEnum.WALLET);
  assert.strictEqual(packagedItem.stock_quantity, 5);
  assert.strictEqual(member.real_balance, 35000);
  assert.strictEqual(order.orderItems[1].refunded_quantity, 1);
  assert.strictEqual(order.orderItems[1].restocked_quantity, 1);
  assert.strictEqual(createdTxns[0].category, TransactionCategory.REFUND);

  // Chặn hoàn vượt số lượng còn lại (đã hoàn 1/2 lon Sting, đòi hoàn tiếp 2 lon -> lỗi)
  await assert.rejects(
    () => service.refundCompletedOrder(30, 2, {
      items: [{ service_item_id: 2, refund_quantity: 2, restock_quantity: 0 }],
      reason: 'Hoàn vượt số lượng'
    }),
    (err) => err.statusCode === 400 && err.message.includes('tối đa 1 phần')
  );
});

test('Phase 2.5 - Chặn đơn WALLET hoàn bằng tiền mặt & Đảo bút toán REFUND_REVERSAL chống đảo 2 lần', async () => {
  const member = { member_id: 5, real_balance: 50000 };
  const order = {
    order_id: 40,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 30000,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000, refunded_quantity: 2, restocked_quantity: 0 }],
    transactions: [
      { transaction_id: 100, type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.WALLET, amount: 30000 },
      { transaction_id: 101, type: TransactionType.EXPENSE, category: TransactionCategory.REFUND, payment_method: PaymentMethodEnum.WALLET, amount: 30000 }
    ]
  };
  const { service, createdTxns } = createOrderHarness(order, { 5: member });

  // 1. Đảo bút toán (trừ lại 30k ví hội viên, tạo INCOME/REFUND_REVERSAL, reset refunded_quantity về 0)
  const revRes = await service.reverseOrderRefund(40, 101, 1, 'Nhân viên bấm hoàn nhầm đơn');
  assert.strictEqual(revRes.amount, 30000);
  assert.strictEqual(revRes.remaining_refundable, 30000);
  assert.strictEqual(member.real_balance, 20000);
  assert.strictEqual(order.orderItems[0].refunded_quantity, 0);
  assert.strictEqual(createdTxns[0].category, TransactionCategory.REFUND_REVERSAL);
  assert.strictEqual(createdTxns[0].txn_code, 'REV-101');

  // 2. Chống đảo trùng lần 2 trên cùng giao dịch #101
  order.transactions.push(createdTxns[0]);
  await assert.rejects(
    () => service.reverseOrderRefund(40, 101, 1, 'Đảo lại lần 2'),
    (err) => err.statusCode === 400 && err.message.includes('đã được đảo bút toán trước đó')
  );

  // 3. Chặn hoàn tiền mặt cho đơn gốc thanh toán bằng WALLET
  await assert.rejects(
    () => service.refundCompletedOrder(40, 2, {
      amount: 10000,
      refund_method: PaymentMethodEnum.CASH,
      reason: 'Đòi hoàn tiền mặt từ đơn ví'
    }),
    (err) => err.statusCode === 400 && err.message.includes('chỉ được hoàn tiền về Ví')
  );
});