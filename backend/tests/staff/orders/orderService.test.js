const test = require('node:test');
const assert = require('node:assert/strict');
const { OrderService } = require('../../../src/services/orderService');
const orderSocketService = require('../../../src/services/orderSocketService');
const computerSocketService = require('../../../src/services/computerSocketService');
const {
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory,
  UserRole,
  UserStatus,
  ComputerStatus
} = require('../../../src/constants/enums');

// Tắt socket emit khi chạy unit test cô lập
orderSocketService.notifyOrderUpdated = () => {};
orderSocketService.notifyOrderCreated = () => {};
computerSocketService.syncMemberSessionTime = async () => null;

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

test('[STAFF-ORDER-SERVICE-01] Phase 2.1 - Tách độc lập 100% trạng thái đơn & thanh toán: cho phép PENDING -> PREPARING -> COMPLETED khi UNPAID', async () => {
  const order = {
    order_id: 10,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [{ service_item_id: 1, item_name: 'Mì tôm', quantity: 1, price: 25000 }],
    transactions: []
  };
  const { service } = createOrderHarness(order);

  const prepRes = await service.updateOrderStatus(10, OrderStatus.PREPARING, 2);
  assert.strictEqual(prepRes.status, OrderStatus.PREPARING);
  assert.strictEqual(prepRes.payment_status, PaymentStatus.UNPAID);

  // Cho phép giao xong trước (COMPLETED) dù khách trả tiền mặt sau (UNPAID)
  const doneRes = await service.updateOrderStatus(10, OrderStatus.COMPLETED, 2);
  assert.strictEqual(doneRes.status, OrderStatus.COMPLETED);
  assert.strictEqual(doneRes.payment_status, PaymentStatus.UNPAID);
});

test('[STAFF-ORDER-SERVICE-02] Phase 2.2 - confirmCashPayment hoạt động ở cả PENDING và PREPARING, hỗ trợ completeOrder 1 bấm', async () => {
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

test('[STAFF-ORDER-SERVICE-03] Phase 2.3 - Hủy đơn: lưu cancel_reason, tách is_available khỏi tồn kho, chặn khách tự hủy PENDING + CASH + PAID', async () => {
  const cookedItem = { service_item_id: 1, name: 'Mì', track_inventory: false, stock_quantity: 0, is_available: true };
  const packagedItem = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 0, is_available: false };

  // 1. Staff hủy đơn: hoàn kho hàng đóng gói nhưng KHÔNG tự bật lại is_available (Admin đã tắt thủ công), lưu cancel_reason
  const staffOrder = {
    order_id: 20,
    used_by: 5,
    status: OrderStatus.PREPARING,
    payment_status: PaymentStatus.UNPAID,
    cancel_reason: null,
    orderItems: [
      { service_item_id: 1, item_name: 'Mì', quantity: 2, price: 25000 },
      { service_item_id: 2, item_name: 'Sting', quantity: 3, price: 15000 }
    ],
    transactions: []
  };
  const { service: svc1 } = createOrderHarness(staffOrder, {}, { 1: cookedItem, 2: packagedItem });
  await svc1.staffCancelOrder(20, 2, 'Khách đổi ý');
  assert.strictEqual(cookedItem.stock_quantity, 0);
  assert.strictEqual(packagedItem.stock_quantity, 3);
  assert.strictEqual(packagedItem.is_available, false, 'Hủy đơn không được tự bật lại is_available');
  assert.strictEqual(staffOrder.cancel_reason, 'Khách đổi ý');

  // 2. Khách tự hủy đơn PENDING + CASH + PAID -> BỊ CHẶN (phải liên hệ nhân viên quầy)
  const cashPaidOrder = {
    order_id: 21,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 1, item_name: 'Mì', quantity: 1, price: 25000 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 25000 }
    ]
  };
  const { service: svc2 } = createOrderHarness(cashPaidOrder, {}, { 1: cookedItem });
  await assert.rejects(
    () => svc2.customerCancelOrder(21, 5),
    (err) => err.statusCode === 400 && err.message.includes('đã thu tiền mặt')
  );

  // 3. Khách vẫn tự hủy được đơn PENDING + WALLET + PAID (hoàn ví tự động + lưu cancel_reason)
  const member = { member_id: 5, real_balance: 10000 };
  const walletOrder = {
    order_id: 22,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    cancel_reason: null,
    orderItems: [{ service_item_id: 1, item_name: 'Mì', quantity: 1, price: 25000 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.WALLET, amount: 25000 }
    ]
  };
  const { service: svc3, createdTxns } = createOrderHarness(walletOrder, { 5: member }, { 1: cookedItem });
  await svc3.customerCancelOrder(22, 5);
  assert.strictEqual(member.real_balance, 35000);
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.WALLET);
  assert.strictEqual(walletOrder.cancel_reason, 'Khách hàng chủ động hủy đơn khi đang chờ xử lý');
});

test('[STAFF-ORDER-SERVICE-04] Phase 2.4 - refundCompletedOrder theo từng món: hoàn kho tùy chọn chỉ cho track_inventory=true, chặn vượt SL & CASH->WALLET', async () => {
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

test('[STAFF-ORDER-SERVICE-05] Phase 2.5 - Chặn đơn WALLET hoàn bằng tiền mặt và hủy hoàn tiền REFUND_REVERSAL chống đảo 2 lần', async () => {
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
    () => service.reverseOrderRefund(40, 101, 2, 'Hủy hoàn lần 2'),
    (err) => err.statusCode === 400 && err.message.includes('đã được hủy hoàn trước đó')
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

test('[STAFF-ORDER-SERVICE-06] Phase 2.6 - Thu tiền mặt trên đơn đã COMPLETED (trả sau) & chặn hoàn tiền khi chưa thu tiền', async () => {
  const order = {
    order_id: 50,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.UNPAID,
    total_amount: 40000,
    orderItems: [{ service_item_id: 1, item_name: 'Cơm chiên', quantity: 1, price: 40000 }],
    transactions: []
  };
  const { service, createdTxns } = createOrderHarness(order);

  // 1. Chặn hoàn tiền khi đơn đã COMPLETED nhưng vẫn UNPAID
  await assert.rejects(
    () => service.refundCompletedOrder(50, 2, { amount: 20000, reason: 'Hoàn đơn chưa trả tiền' }),
    (err) => err.statusCode === 400 && err.message.includes('chưa thanh toán')
  );

  // 2. Thu tiền mặt thành công trên đơn đã COMPLETED -> chuyển PAID, giữ nguyên COMPLETED, ghi SERVICE_SALE/CASH
  const payRes = await service.confirmCashPayment(50, 2);
  assert.strictEqual(payRes.status, OrderStatus.COMPLETED);
  assert.strictEqual(payRes.payment_status, PaymentStatus.PAID);
  assert.strictEqual(createdTxns.length, 1);
  assert.strictEqual(createdTxns[0].category, TransactionCategory.SERVICE_SALE);
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.CASH);
});

test('[STAFF-ORDER-SERVICE-07] Phase 2.7 - getStaffPendingOrders hỗ trợ lọc paymentStatus=UNPAID (loại CANCELLED) và trả về counts', async () => {
  let capturedFilter = null;
  const mockRepo = {
    findOrders: async (filter) => {
      capturedFilter = filter;
      return {
        count: 1,
        rows: [{
          order_id: 60,
          used_by: 5,
          status: OrderStatus.COMPLETED,
          payment_status: PaymentStatus.UNPAID,
          created_at: new Date(),
          orderItems: [{ service_item_id: 1, item_name: 'Sting', quantity: 1, price: 15000, serviceItem: { track_inventory: true } }],
          transactions: []
        }]
      };
    },
    getStaffOrderCounts: async () => ({ pending: 2, preparing: 1, unpaid: 3 }),
    models: {
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findAll: async () => []
      }
    }
  };

  const svc = new OrderService(mockRepo);
  const res = await svc.getStaffPendingOrders({ paymentStatus: 'UNPAID' });

  assert.strictEqual(capturedFilter.paymentStatus, 'UNPAID');
  assert.strictEqual(capturedFilter.excludeStatus, OrderStatus.CANCELLED);
  assert.deepStrictEqual(res.counts, { pending: 2, preparing: 1, unpaid: 3 });
  assert.strictEqual(res.data.length, 1);
  assert.strictEqual(res.data[0].payment_method, null);
});

test('[STAFF-ORDER-SERVICE-08] Phase 2.8 - Ghi rõ Nhập kho & Hủy bỏ; Hủy hoàn tiền trừ kho đích danh từng món và log trung thực khi kho không đủ', async () => {
  const sting = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 1, is_available: true };
  const snack = { service_item_id: 3, name: 'Snack', track_inventory: true, stock_quantity: 5, is_available: true };
  const order = {
    order_id: 70,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 40000,
    orderItems: [
      { service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000, refunded_quantity: 0, restocked_quantity: 0 },
      { service_item_id: 3, item_name: 'Snack', quantity: 1, price: 10000, refunded_quantity: 1, restocked_quantity: 1 }
    ],
    transactions: [
      { transaction_id: 700, type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 40000 },
      { transaction_id: 701, type: TransactionType.EXPENSE, category: TransactionCategory.REFUND, payment_method: PaymentMethodEnum.CASH, amount: 10000 }
    ]
  };
  const { service, createdTxns } = createOrderHarness(order, {}, { 2: sting, 3: snack });

  // 1. Hoàn 2 lon Sting: 1 lon nguyên vẹn nhập lại kho, 1 lon hỏng hủy bỏ
  const refundRes = await service.refundCompletedOrder(70, 2, {
    items: [{ service_item_id: 2, refund_quantity: 2, restock_quantity: 1 }],
    reason: '1 lon bẹp hỏng, 1 lon nguyên seal'
  });
  assert.ok(refundRes.reason.includes('Nhập kho: 1x Sting'));
  assert.ok(refundRes.reason.includes('Hủy bỏ: 1x Sting'));
  assert.strictEqual(sting.stock_quantity, 2);
  assert.strictEqual(order.orderItems[0].restocked_quantity, 1);

  // 2. Giả lập Sting đã bán hết về 0; Hủy hoàn giao dịch Sting và CHỈ chọn trừ 1x Sting (KHÔNG trừ Snack của lần hoàn #701)
  sting.stock_quantity = 0;
  order.transactions.push(createdTxns[0]);
  const revRes = await service.reverseOrderRefund(
    70,
    createdTxns[0].transaction_id,
    2,
    'Hoàn nhầm đơn',
    { restock_deductions: [{ service_item_id: 2, quantity: 1 }] }
  );

  assert.strictEqual(sting.stock_quantity, 0, 'Kho Sting không được âm');
  assert.strictEqual(order.orderItems[0].restocked_quantity, 0, 'restocked_quantity của Sting giảm đúng 1');
  assert.strictEqual(snack.stock_quantity, 5, 'Kho Snack của lần hoàn khác KHÔNG bị trừ oan');
  assert.strictEqual(order.orderItems[1].restocked_quantity, 1, 'restocked_quantity của Snack giữ nguyên 1');
  assert.ok(
    createdTxns[1].notes.includes('[Trừ lại kho nhập nhầm: 0/1x Sting (kho không đủ)]'),
    'Audit log phải ghi trung thực số thực trừ 0/1x khi kho không đủ'
  );
  assert.strictEqual(revRes.deducted_restock, '0/1x Sting (kho không đủ)');
});

test('[STAFF-ORDER-SERVICE-09] Phase 2.9 - Chặn hoàn tiền ITEM ở cấp dòng món Combo (is_combo_item=1) hoặc giá 0đ kể cả khi đơn có món khác', async () => {
  const sting = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 5, is_available: true };
  const giftWater = { service_item_id: 9, name: 'Nước suối combo', track_inventory: true, stock_quantity: 5, is_available: true };
  const order = {
    order_id: 80,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 15000,
    orderItems: [
      { service_item_id: 2, item_name: 'Sting', quantity: 1, price: 15000, is_combo_item: 0, refunded_quantity: 0, restocked_quantity: 0 },
      { service_item_id: 9, item_name: 'Nước suối combo', quantity: 1, price: 0, is_combo_item: 1, refunded_quantity: 0, restocked_quantity: 0 }
    ],
    transactions: [
      { transaction_id: 800, type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 15000 }
    ]
  };
  const { service } = createOrderHarness(order, {}, { 2: sting, 9: giftWater });

  await assert.rejects(
    () => service.refundCompletedOrder(80, 2, {
      items: [
        { service_item_id: 2, refund_quantity: 1, restock_quantity: 0 },
        { service_item_id: 9, refund_quantity: 1, restock_quantity: 1 }
      ],
      reason: 'Thử hoàn kèm món combo 0đ'
    }),
    (err) => err.statusCode === 400 && err.message.includes('Combo hoặc có đơn giá 0đ')
  );
  assert.strictEqual(giftWater.stock_quantity, 5, 'Món combo 0đ không được nhập kho');
});

test('[STAFF-ORDER-SERVICE-10] Phase 2.10 - Chặn tạo đơn phiên REMOTE & tài khoản LOCKED, gán Tại quầy khi không ngồi máy và gọi syncMemberSessionTime khi trừ Ví', async () => {
  const { OrderController } = require('../../../src/controllers/orderController');

  // 1. OrderController chặn EMPLOYEE thiếu target_member_id
  const controller = new OrderController({ createOrder: async () => ({}) });
  let capturedErr = null;
  await controller.createOrder(
    { user: { user_id: 2, role: UserRole.EMPLOYEE }, body: { items: [{ service_item_id: 1, quantity: 1 }] } },
    {},
    (err) => { capturedErr = err; }
  );
  assert.ok(capturedErr);
  assert.strictEqual(capturedErr.statusCode, 400);
  assert.ok(capturedErr.message.includes('target_member_id'));

  // Helper dựng mockRepo nhanh cho các kịch bản createOrder
  const buildCreateRepo = ({ memberObj, itemObj, activeSession }) => ({
    runInTransaction: async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }),
    findMemberByIdWithLock: async () => memberObj,
    findItemsByIdsWithLock: async () => [itemObj],
    save: async (inst) => inst,
    createOrder: async (data) => ({ order_id: 90, created_at: new Date(), ...data }),
    bulkCreateOrderItems: async (rows) => rows,
    createFinancialTransaction: async (data) => ({ transaction_id: 900, ...data }),
    models: {
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findOne: async () => activeSession
      }
    }
  });

  // 2. Hội viên đang phiên REMOTE -> CHẶN CỨNG 400 kể cả khi nhân viên tạo đơn tại quầy
  const stingForRemote = { service_item_id: 2, name: 'Sting', price: 15000, track_inventory: true, stock_quantity: 5, is_available: true };
  const activeMember = {
    member_id: 5,
    real_balance: 50000,
    userInfo: { full_name: 'Hội Viên 5', username: 'hv5', status: UserStatus.ACTIVE, is_deleted: false }
  };
  const remoteSvc = new OrderService(
    buildCreateRepo({
      memberObj: activeMember,
      itemObj: stingForRemote,
      activeSession: { computer: { computer_name: 'CLD-01', status: ComputerStatus.REMOTE } }
    })
  );
  await assert.rejects(
    () =>
      remoteSvc.createOrder(
        5,
        { paymentMethod: PaymentMethodEnum.CASH, items: [{ service_item_id: 2, quantity: 1 }] },
        { user_id: 2, role: UserRole.EMPLOYEE }
      ),
    (err) => err.statusCode === 400 && err.message.includes('REMOTE')
  );

  // 3. Hội viên không có phiên chơi mua trực tiếp tại quầy bằng VÍ -> gán 'Tại quầy', kho chạm 0 giữ is_available=true và gọi syncMemberSessionTime
  const syncedMemberIds = [];
  const origSync = computerSocketService.syncMemberSessionTime;
  computerSocketService.syncMemberSessionTime = async (mId) => {
    syncedMemberIds.push(mId);
    return [];
  };
  try {
    const stingCounter = { service_item_id: 2, name: 'Sting', price: 15000, track_inventory: true, stock_quantity: 1, is_available: true };
    const counterSvc = new OrderService(
      buildCreateRepo({ memberObj: activeMember, itemObj: stingCounter, activeSession: null })
    );
    const created = await counterSvc.createOrder(
      5,
      { paymentMethod: PaymentMethodEnum.WALLET, items: [{ service_item_id: 2, quantity: 1 }] },
      { user_id: 2, role: UserRole.EMPLOYEE }
    );

    assert.strictEqual(created.computer_name, 'Tại quầy');
    assert.strictEqual(stingCounter.stock_quantity, 0);
    assert.strictEqual(stingCounter.is_available, true, 'Trừ tồn kho về 0 KHÔNG được tự tắt is_available');
    assert.deepStrictEqual(syncedMemberIds, [5], 'Đơn trừ Ví phải đồng bộ socket số dư & giờ chơi');
  } finally {
    computerSocketService.syncMemberSessionTime = origSync;
  }

  // 4. Hội viên đang bị LOCKED -> CHẶN 400 không cho tạo đơn
  const lockedMember = {
    member_id: 6,
    real_balance: 50000,
    userInfo: { full_name: 'Hội Viên Bị Khóa', username: 'hv6', status: UserStatus.LOCKED, is_deleted: false }
  };
  const lockedSvc = new OrderService(
    buildCreateRepo({ memberObj: lockedMember, itemObj: stingForRemote, activeSession: null })
  );
  await assert.rejects(
    () =>
      lockedSvc.createOrder(
        6,
        { paymentMethod: PaymentMethodEnum.CASH, items: [{ service_item_id: 2, quantity: 1 }] },
        { user_id: 2, role: UserRole.EMPLOYEE }
      ),
    (err) => err.statusCode === 400 && err.message.includes('LOCKED')
  );
});

test('[STAFF-ORDER-SERVICE-11] Phase 2.11 - refundCompletedOrder dùng chung transaction ngoài và không đổi is_available khi trừ kho hủy hoàn', async () => {
  const sting = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 1, is_available: true };
  const order = {
    order_id: 95,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 15000,
    orderItems: [
      { service_item_id: 2, item_name: 'Sting', quantity: 1, price: 15000, is_combo_item: 0, refunded_quantity: 1, restocked_quantity: 1 }
    ],
    transactions: [
      { transaction_id: 950, type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.CASH, amount: 15000 },
      { transaction_id: 951, type: TransactionType.EXPENSE, category: TransactionCategory.REFUND, payment_method: PaymentMethodEnum.CASH, amount: 15000 }
    ]
  };
  const { service } = createOrderHarness(order, {}, { 2: sting });

  // 1. Trừ kho hủy hoàn đưa stock về 0 -> giữ nguyên is_available = true
  await service.reverseOrderRefund(95, 951, 2, 'Hủy hoàn kiểm chứng is_available', {
    restock_deductions: [{ service_item_id: 2, quantity: 1 }]
  });
  assert.strictEqual(sting.stock_quantity, 0);
  assert.strictEqual(sting.is_available, true, 'Hủy hoàn trừ kho về 0 không được tự tắt is_available');

  // 2. refundCompletedOrder chạy trong externalTransaction -> không tự mở runInTransaction
  let ownTxCalled = false;
  const externalTx = { LOCK: { UPDATE: 'UPDATE' }, id: 'ext-tx' };
  const order2 = { ...order, transactions: [order.transactions[0]] };
  const { service: svcExt } = createOrderHarness(order2, {}, { 2: sting });
  svcExt.orderRepo.runInTransaction = async () => {
    ownTxCalled = true;
    throw new Error('Should not open nested transaction');
  };
  const res = await svcExt.refundCompletedOrder(95, 2, { amount: 15000, reason: 'Hoàn từ ticket' }, externalTx);
  assert.strictEqual(ownTxCalled, false);
  assert.strictEqual(res.refund_amount, 15000);
});


test('[STAFF-ORDER-SERVICE-12] Phase 2.12 - Tạo đơn tại quầy bằng VIETQR: nhân viên ghi PAID/COMPLETED ngay, khách tự đặt & tự hủy bị chặn', async () => {
  const { UserRole, UserStatus } = require('../../../src/constants/enums');
  const createdTxns = [];
  const createdOrders = [];
  const sting = { service_item_id: 2, name: 'Sting', price: 15000, track_inventory: true, stock_quantity: 5, is_available: true };
  const member = {
    member_id: 5,
    real_balance: 50000,
    userInfo: { full_name: 'Hội Viên 5', username: 'hv5', status: UserStatus.ACTIVE, is_deleted: false }
  };

  const mockRepo = {
    runInTransaction: async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }),
    findMemberByIdWithLock: async () => member,
    findItemsByIdsWithLock: async () => [sting],
    save: async (inst) => inst,
    createOrder: async (data) => {
      const ord = { order_id: 201 + createdOrders.length, created_at: new Date(), ...data };
      createdOrders.push(ord);
      return ord;
    },
    bulkCreateOrderItems: async (rows) => rows,
    createFinancialTransaction: async (data) => {
      const txn = { transaction_id: 701 + createdTxns.length, ...data };
      createdTxns.push(txn);
      return txn;
    },
    models: {
      RentalSession: { Status: { ACTIVE: 'ACTIVE' }, findOne: async () => null }
    }
  };

  const svc = new OrderService(mockRepo);

  // 1. Nhân viên tạo đơn tại quầy bằng VIETQR -> PAID + tạo giao dịch COMPLETED ngay, không trừ Ví hội viên
  const res = await svc.createOrder(
    5,
    { paymentMethod: PaymentMethodEnum.VIETQR, items: [{ service_item_id: 2, quantity: 2 }] },
    { user_id: 2, role: UserRole.EMPLOYEE }
  );
  assert.strictEqual(res.payment_status, PaymentStatus.PAID);
  assert.strictEqual(res.payment_method, PaymentMethodEnum.VIETQR);
  assert.strictEqual(res.total_amount, 30000);
  assert.strictEqual(member.real_balance, 50000);
  assert.strictEqual(createdTxns.length, 1);
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.VIETQR);
  assert.strictEqual(createdTxns[0].category, TransactionCategory.SERVICE_SALE);

  // 2. Khách hàng tự đặt đơn bằng VIETQR -> BỊ CHẶN 400
  await assert.rejects(
    () =>
      svc.createOrder(
        5,
        { paymentMethod: PaymentMethodEnum.VIETQR, items: [{ service_item_id: 2, quantity: 1 }] },
        { user_id: 5, role: UserRole.MEMBER }
      ),
    (err) => err.statusCode === 400 && err.message.includes('WALLET')
  );

  // 3. Khách hàng tự hủy đơn PENDING + VIETQR + PAID -> BỊ CHẶN 400
  const vietqrOrder = {
    order_id: 205,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.VIETQR, amount: 30000 }
    ]
  };
  const { service: cancelSvc } = createOrderHarness(vietqrOrder, {}, { 2: sting });
  await assert.rejects(
    () => cancelSvc.customerCancelOrder(205, 5),
    (err) => err.statusCode === 400 && err.message.includes('VietQR')
  );
});

test('[STAFF-ORDER-SERVICE-13] Phase 2.13 - Chuẩn hóa hoàn tiền đơn VIETQR: chỉ hoàn WALLET hoặc CASH, không lưu REFUND bằng VIETQR', async () => {
  const sting = { service_item_id: 2, name: 'Sting', track_inventory: true, stock_quantity: 4, is_available: true };
  const member = { member_id: 5, real_balance: 20000 };

  // 1. Nhân viên hủy đơn VIETQR đã PAID và chọn trả tiền mặt (CASH) -> ghi REFUND CASH, không cộng ví
  const cancelCashOrder = {
    order_id: 210,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.VIETQR, amount: 30000 }
    ]
  };
  const { service: svc1, createdTxns: txns1 } = createOrderHarness(cancelCashOrder, { 5: member }, { 2: sting });
  await svc1.staffCancelOrder(210, 2, 'Hết hàng, trả tiền mặt cho khách', PaymentMethodEnum.CASH);
  assert.strictEqual(txns1[0].payment_method, PaymentMethodEnum.CASH);
  assert.strictEqual(member.real_balance, 20000);

  // 2. Nhân viên hủy đơn VIETQR đã PAID không truyền refundMethod -> mặc định hoàn về WALLET (không lưu VIETQR)
  const cancelDefaultOrder = {
    order_id: 211,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 1, price: 15000 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.VIETQR, amount: 15000 }
    ]
  };
  const { service: svc2, createdTxns: txns2 } = createOrderHarness(cancelDefaultOrder, { 5: member }, { 2: sting });
  await svc2.staffCancelOrder(211, 2, 'Khách đổi ý');
  assert.strictEqual(txns2[0].payment_method, PaymentMethodEnum.WALLET);
  assert.strictEqual(member.real_balance, 35000);

  // 3. Hoàn tiền sự cố đơn VIETQR: không truyền refund_method -> mặc định WALLET; chọn CASH -> hợp lệ; chọn VIETQR -> chặn 400
  const completedVietqrOrder = {
    order_id: 212,
    used_by: 5,
    status: OrderStatus.COMPLETED,
    payment_status: PaymentStatus.PAID,
    total_amount: 30000,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000, refunded_quantity: 0 }],
    transactions: [
      { type: TransactionType.INCOME, category: TransactionCategory.SERVICE_SALE, payment_method: PaymentMethodEnum.VIETQR, amount: 30000 }
    ]
  };
  const { service: svc3, createdTxns: txns3 } = createOrderHarness(completedVietqrOrder, { 5: member }, { 2: sting });
  const defaultRefund = await svc3.refundCompletedOrder(212, 2, { amount: 15000, reason: 'Hoàn từ phiếu khiếu nại' });
  assert.strictEqual(defaultRefund.payment_method, PaymentMethodEnum.WALLET);
  assert.strictEqual(txns3[0].payment_method, PaymentMethodEnum.WALLET);

  const cashRefund = await svc3.refundCompletedOrder(212, 2, {
    amount: 15000,
    reason: 'Trả tiền mặt tại quầy',
    refund_method: PaymentMethodEnum.CASH
  });
  assert.strictEqual(cashRefund.payment_method, PaymentMethodEnum.CASH);

  await assert.rejects(
    () =>
      svc3.refundCompletedOrder(212, 2, {
        amount: 5000,
        reason: 'Thử hoàn VIETQR',
        refund_method: PaymentMethodEnum.VIETQR
      }),
    (err) => err.statusCode === 400 && err.message.includes('CASH hoặc WALLET')
  );
});

test('[STAFF-ORDER-SERVICE-14] Phase 2.14 - Tạo đơn tại quầy (Thu ngay vs Thanh toán sau) và Thu tiền hỗ trợ CASH & VIETQR', async () => {
  const { UserStatus, ComputerStatus } = require('../../../src/constants/enums');
  const member = {
    member_id: 5,
    real_balance: 50000,
    userInfo: { status: UserStatus.ACTIVE, is_deleted: false, username: 'nam.nv' }
  };
  const sting = { service_item_id: 2, name: 'Sting', price: 15000, track_inventory: true, stock_quantity: 10, is_available: true };
  const createdTxns = [];
  let nextOrderId = 300;

  const mockRepo = {
    runInTransaction: async (cb) => cb({ LOCK: { UPDATE: 'UPDATE' } }),
    findMemberByIdWithLock: async () => member,
    findItemsByIdsWithLock: async () => [sting],
    save: async (entity) => entity,
    createOrder: async (data) => {
      nextOrderId += 1;
      return { order_id: nextOrderId, created_at: new Date(), ...data };
    },
    bulkCreateOrderItems: async (rows) => rows,
    createFinancialTransaction: async (data) => {
      const txn = { transaction_id: 801 + createdTxns.length, ...data };
      createdTxns.push(txn);
      return txn;
    },
    models: {
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findOne: async () => ({ computer: { computer_name: 'PC-01', status: ComputerStatus.IN_USE } })
      }
    }
  };

  const svc = new OrderService(mockRepo);

  // 1. Quầy tạo đơn Thanh toán sau (collectNow: false) -> UNPAID, payment_method: null, chưa tạo FinancialTransaction
  const payLaterRes = await svc.createOrder(
    5,
    { paymentMethod: PaymentMethodEnum.CASH, collectNow: false, items: [{ service_item_id: 2, quantity: 1 }] },
    { user_id: 2, role: UserRole.EMPLOYEE }
  );
  assert.strictEqual(payLaterRes.payment_status, PaymentStatus.UNPAID);
  assert.strictEqual(payLaterRes.payment_method, null);
  assert.strictEqual(payLaterRes.transaction_id, null);
  assert.strictEqual(createdTxns.length, 0);

  // 2. Quầy tạo đơn Đã thu tiền mặt ngay (collectNow: true) -> PAID + payment_method: CASH + tạo giao dịch ngay
  const payNowCashRes = await svc.createOrder(
    5,
    { paymentMethod: PaymentMethodEnum.CASH, collectNow: true, items: [{ service_item_id: 2, quantity: 2 }] },
    { user_id: 2, role: UserRole.EMPLOYEE }
  );
  assert.strictEqual(payNowCashRes.payment_status, PaymentStatus.PAID);
  assert.strictEqual(payNowCashRes.payment_method, PaymentMethodEnum.CASH);
  assert.strictEqual(createdTxns.length, 1);
  assert.strictEqual(createdTxns[0].payment_method, PaymentMethodEnum.CASH);
  assert.strictEqual(createdTxns[0].amount, 30000);

  // 3. Khách hàng tự đặt đơn cố gửi collectNow: true với CASH -> vẫn bị ép UNPAID, payment_method: null
  const customerCashRes = await svc.createOrder(
    5,
    { paymentMethod: PaymentMethodEnum.CASH, collectNow: true, items: [{ service_item_id: 2, quantity: 1 }] },
    { user_id: 5, role: UserRole.MEMBER }
  );
  assert.strictEqual(customerCashRes.payment_status, PaymentStatus.UNPAID);
  assert.strictEqual(customerCashRes.payment_method, null);
  assert.strictEqual(createdTxns.length, 1);

  // 4. Nhân viên thu tiền đơn UNPAID bằng VIETQR -> chuyển PAID, ghi giao dịch VIETQR
  const unpaidVietqrOrder = {
    order_id: 310,
    used_by: 5,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 2, price: 15000 }]
  };
  const { service: collectVietqrSvc, createdTxns: vietqrTxns } = createOrderHarness(unpaidVietqrOrder, { 5: member }, { 2: sting });
  const collectedVietqr = await collectVietqrSvc.confirmOrderPayment(310, 2, {
    paymentMethod: PaymentMethodEnum.VIETQR,
    completeOrder: false
  });
  assert.strictEqual(collectedVietqr.payment_status, PaymentStatus.PAID);
  assert.strictEqual(collectedVietqr.payment_method, PaymentMethodEnum.VIETQR);
  assert.strictEqual(collectedVietqr.status, OrderStatus.PENDING);
  assert.strictEqual(vietqrTxns[0].payment_method, PaymentMethodEnum.VIETQR);
  assert.strictEqual(vietqrTxns[0].category, TransactionCategory.SERVICE_SALE);

  // 5. Nhân viên thu tiền & giao xong đơn UNPAID bằng CASH -> chuyển PAID + COMPLETED, ghi giao dịch CASH
  const unpaidCashOrder = {
    order_id: 311,
    used_by: 5,
    status: OrderStatus.PREPARING,
    payment_status: PaymentStatus.UNPAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting', quantity: 1, price: 15000 }]
  };
  const { service: collectCashSvc, createdTxns: cashTxns } = createOrderHarness(unpaidCashOrder, { 5: member }, { 2: sting });
  const collectedCash = await collectCashSvc.confirmOrderPayment(311, 2, {
    paymentMethod: PaymentMethodEnum.CASH,
    completeOrder: true
  });
  assert.strictEqual(collectedCash.payment_status, PaymentStatus.PAID);
  assert.strictEqual(collectedCash.payment_method, PaymentMethodEnum.CASH);
  assert.strictEqual(collectedCash.status, OrderStatus.COMPLETED);
  assert.strictEqual(cashTxns[0].payment_method, PaymentMethodEnum.CASH);

  // 6. Chặn phương thức không hợp lệ (WALLET) trong API thu tiền tại quầy
  await assert.rejects(
    () => collectCashSvc.confirmOrderPayment(311, 2, { paymentMethod: PaymentMethodEnum.WALLET }),
    (err) => err.statusCode === 400 && err.message.includes('CASH') && err.message.includes('VIETQR')
  );
});

test('[STAFF-ORDER-SERVICE-15] Combo Guard - Chặn khách tự hủy, nhân viên hủy và hoàn tiền F&B đối với đơn thuộc gói Combo', async () => {
  const pendingComboOrder = {
    order_id: 401,
    used_by: 5,
    combo_id: 2,
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    orderItems: [{ service_item_id: 2, item_name: 'Sting Dâu Ướp Lạnh', quantity: 1, price: 0, is_combo_item: true }],
    transactions: [{ type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.WALLET }]
  };
  const { service: pendingSvc } = createOrderHarness(pendingComboOrder);

  await assert.rejects(
    () => pendingSvc.customerCancelOrder(401, 5),
    (err) => err.statusCode === 400 && err.message.includes('Đơn hàng thuộc gói Combo không thể tự hủy')
  );

  await assert.rejects(
    () => pendingSvc.staffCancelOrder(401, 2, 'Hết Sting'),
    (err) => err.statusCode === 400 && err.message.includes('Không thể hủy đơn hàng thuộc gói Combo')
  );

  const completedComboOrder = { ...pendingComboOrder, order_id: 402, status: OrderStatus.COMPLETED };
  const { service: completedSvc } = createOrderHarness(completedComboOrder);

  await assert.rejects(
    () => completedSvc.refundCompletedOrder(402, 2, { amount: 15000, reason: 'Món hỏng' }),
    (err) => err.statusCode === 400 && err.message.includes('Đơn hàng thuộc gói Combo không hỗ trợ hoàn tiền')
  );
});

test('[STAFF-ORDER-SERVICE-16] Combo DTO - Chuẩn hóa combo_id, combo_name, COMBO_PURCHASE payment_method và fallback vị trí máy', async () => {
  const comboOrder = {
    order_id: 403,
    used_by: 5,
    combo_id: 2,
    comboPackage: { combo_id: 2, name: 'Combo Chiến Game 3H + Nước' },
    status: OrderStatus.PENDING,
    payment_status: PaymentStatus.PAID,
    created_at: new Date('2026-12-19T00:00:00Z'),
    member: { userInfo: { full_name: 'Nguyễn Văn Nam', username: 'nam.nv' } },
    orderItems: [{ service_item_id: 2, item_name: 'Sting Dâu Ướp Lạnh', quantity: 1, price: 0, is_combo_item: true }],
    transactions: [{ type: TransactionType.INCOME, category: TransactionCategory.COMBO_PURCHASE, payment_method: PaymentMethodEnum.WALLET }]
  };

  const mockRepo = {
    findOrders: async () => ({ count: 1, rows: [comboOrder] })
  };
  const svc = new OrderService(mockRepo);

  const staffDto = svc.formatStaffOrderDTO(comboOrder, new Map());
  assert.strictEqual(staffDto.combo_id, 2);
  assert.strictEqual(staffDto.combo_name, 'Combo Chiến Game 3H + Nước');
  assert.strictEqual(staffDto.total_amount, 0);
  assert.strictEqual(staffDto.payment_method, PaymentMethodEnum.WALLET);
  assert.strictEqual(staffDto.computer_name, 'Tại quầy / Chưa ngồi máy');

  const history = await svc.getOrderHistory({ memberId: 5 }, { limit: 10, offset: 0 });
  assert.strictEqual(history.data[0].combo_id, 2);
  assert.strictEqual(history.data[0].combo_name, 'Combo Chiến Game 3H + Nước');
  assert.strictEqual(history.data[0].total_amount, 0);
  assert.strictEqual(history.data[0].payment_method, PaymentMethodEnum.WALLET);
});

test('[STAFF-ORDER-SERVICE-17] Staff History Filter - Hỗ trợ status phân cách dấu phẩy, search #123, lọc ngày VN +07:00, phân trang & cancel_reason', async () => {
  let capturedFilter = null;
  let capturedPagination = null;

  const cancelledOrder = {
    order_id: 123,
    used_by: 5,
    status: OrderStatus.CANCELLED,
    payment_status: PaymentStatus.UNPAID,
    cancel_reason: 'Hết mì trứng tại quầy',
    created_at: new Date('2026-12-19T02:00:00.000Z'),
    member: { userInfo: { full_name: 'Nguyễn Văn Nam', username: 'nam.nv' } },
    orderItems: [{ service_item_id: 1, item_name: 'Mì Trứng', quantity: 1, price: 35000 }],
    transactions: []
  };

  const mockRepo = {
    findOrders: async (filter, pagination) => {
      capturedFilter = filter;
      capturedPagination = pagination;
      return { count: 25, rows: [cancelledOrder] };
    },
    getStaffOrderCounts: async () => ({ pending: 3, preparing: 2, unpaid: 4 }),
    models: {
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findAll: async () => []
      }
    }
  };

  const svc = new OrderService(mockRepo);
  const res = await svc.getStaffPendingOrders({
    status: 'COMPLETED,CANCELLED,INVALID_STATUS',
    search: ' #123 ',
    startDate: '2026-12-19',
    endDate: '2026-12-19',
    limit: '10',
    page: '2'
  });

  assert.deepStrictEqual(capturedFilter.status, [OrderStatus.COMPLETED, OrderStatus.CANCELLED]);
  assert.strictEqual(capturedFilter.search, '#123');
  assert.strictEqual(
    capturedFilter.startDate.toISOString(),
    new Date('2026-12-19T00:00:00.000+07:00').toISOString()
  );
  assert.strictEqual(
    capturedFilter.endDate.toISOString(),
    new Date('2026-12-19T23:59:59.999+07:00').toISOString()
  );
  assert.deepStrictEqual(capturedPagination, { limit: 10, offset: 10 });
  assert.deepStrictEqual(res.counts, { pending: 3, preparing: 2, unpaid: 4 });
  assert.strictEqual(res.total, 25);
  assert.strictEqual(res.data[0].cancel_reason, 'Hết mì trứng tại quầy');

  // Kiểm tra nhánh ISO timestamp đơn lẻ (tab Đã giao 24h gần nhất) & mặc định limit=50
  const isoStart = '2026-12-18T10:00:00.000Z';
  await svc.getStaffPendingOrders({ status: 'COMPLETED', startDate: isoStart });
  assert.strictEqual(capturedFilter.status, OrderStatus.COMPLETED);
  assert.strictEqual(capturedFilter.startDate.toISOString(), isoStart);
  assert.strictEqual(capturedFilter.endDate, undefined);
  assert.deepStrictEqual(capturedPagination, { limit: 50, offset: 0 });
});

test('[STAFF-ORDER-SERVICE-18] OrderRepository.findOrders - Tìm #123 khớp order_id = 123 và lọc khoảng Date +07:00 đúng Op.gte/Op.lte', async () => {
  const { Op } = require('sequelize');
  const { OrderRepository } = require('../../../src/repositories/orderRepository');

  let capturedQuery = null;
  const repo = new OrderRepository({
    ServiceOrder: {
      findAndCountAll: async (query) => {
        capturedQuery = query;
        return { count: 0, rows: [] };
      }
    },
    ServiceOrderItem: {},
    ServiceItem: {},
    Member: {},
    User: {},
    FinancialTransaction: {},
    ComboPackage: {}
  });

  const startDate = new Date('2026-12-19T00:00:00.000+07:00');
  const endDate = new Date('2026-12-19T23:59:59.999+07:00');
  await repo.findOrders({ search: '#123', startDate, endDate }, { limit: 10, offset: 0 });

  assert.strictEqual(capturedQuery.where[Op.or][0].order_id, 123);
  assert.strictEqual(capturedQuery.where.created_at[Op.gte], startDate);
  assert.strictEqual(capturedQuery.where.created_at[Op.lte], endDate);
});


test('[STAFF-ORDER-SERVICE-19] checkCustomerSession - Kiểm tra đầy đủ INVALID_MEMBER, NO_ACTIVE_SESSION, REMOTE (RemotePairing & status) và LOCAL', async () => {
  let activeSessionResult = null;
  let capturedQuery = null;

  const mockRepo = {
    models: {
      Computer: { name: 'Computer' },
      RemotePairing: { name: 'RemotePairing' },
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findOne: async (query) => {
          capturedQuery = query;
          return activeSessionResult;
        }
      }
    }
  };

  const svc = new OrderService(mockRepo);

  // 1. memberId không hợp lệ -> INVALID_MEMBER
  const invalidRes = await svc.checkCustomerSession('abc');
  assert.strictEqual(invalidRes.can_order, false);
  assert.strictEqual(invalidRes.reason, 'INVALID_MEMBER');

  const zeroRes = await svc.checkCustomerSession(0);
  assert.strictEqual(zeroRes.can_order, false);
  assert.strictEqual(zeroRes.reason, 'INVALID_MEMBER');

  // 2. Không có phiên ACTIVE -> NO_ACTIVE_SESSION (và include có RemotePairing)
  activeSessionResult = null;
  const noSessionRes = await svc.checkCustomerSession(7);
  assert.strictEqual(noSessionRes.can_order, false);
  assert.strictEqual(noSessionRes.reason, 'NO_ACTIVE_SESSION');
  assert.strictEqual(noSessionRes.is_remote, false);
  assert.ok(capturedQuery.include.some((inc) => inc.as === 'remotePairings'));

  // 3. Phiên đang ghép nối RemotePairing (máy đang IN_USE) -> REMOTE_SESSION
  activeSessionResult = {
    computer: { computer_name: 'CLOUD-01', status: ComputerStatus.IN_USE },
    remotePairings: [{ id: 'rp-1', status: 'PAIRED' }]
  };
  const pairingRemoteRes = await svc.checkCustomerSession(7);
  assert.strictEqual(pairingRemoteRes.can_order, false);
  assert.strictEqual(pairingRemoteRes.reason, 'REMOTE_SESSION');
  assert.strictEqual(pairingRemoteRes.is_remote, true);
  assert.strictEqual(pairingRemoteRes.computer_name, 'CLOUD-01');

  // 4. Fallback Computer.status === REMOTE -> REMOTE_SESSION
  activeSessionResult = {
    computer: { computer_name: 'CLOUD-02', status: ComputerStatus.REMOTE },
    remotePairings: []
  };
  const statusRemoteRes = await svc.checkCustomerSession(7);
  assert.strictEqual(statusRemoteRes.can_order, false);
  assert.strictEqual(statusRemoteRes.reason, 'REMOTE_SESSION');
  assert.strictEqual(statusRemoteRes.is_remote, true);

  // 5. Phiên LOCAL hợp lệ -> can_order = true
  activeSessionResult = {
    computer: { computer_name: 'VIP-03', status: ComputerStatus.IN_USE },
    remotePairings: []
  };
  const localRes = await svc.checkCustomerSession(7);
  assert.strictEqual(localRes.can_order, true);
  assert.strictEqual(localRes.reason, null);
  assert.strictEqual(localRes.computer_name, 'VIP-03');
  assert.strictEqual(localRes.is_remote, false);
});

test('[STAFF-ORDER-SERVICE-20] resolveOrderComputerName (createOrder) - Chặn phiên RemotePairing, chặn khách chưa có phiên và gán tên máy LOCAL', async () => {
  let activeSessionResult = null;
  let capturedQuery = null;
  const createdOrders = [];

  const { UserRole, UserStatus } = require('../../../src/constants/enums');
  const mockRepo = {
    runInTransaction: async (fn) => fn('tx-20'),
    findMemberByIdWithLock: async () => ({
      member_id: 9,
      real_balance: 100000,
      userInfo: { status: UserStatus.ACTIVE, is_deleted: false, full_name: 'Khách Local' }
    }),
    findItemsByIdsWithLock: async () => ([{
      service_item_id: 1,
      name: 'Nước suối',
      price: 10000,
      is_available: true,
      track_inventory: false,
      stock_quantity: 0
    }]),
    save: async (inst) => inst,
    createOrder: async (data) => {
      const ord = { order_id: 901 + createdOrders.length, created_at: new Date(), ...data };
      createdOrders.push(ord);
      return ord;
    },
    bulkCreateOrderItems: async (rows) => rows,
    createFinancialTransaction: async (data) => ({ transaction_id: 9901, ...data }),
    models: {
      Computer: { name: 'Computer' },
      RemotePairing: { name: 'RemotePairing' },
      RentalSession: {
        Status: { ACTIVE: 'ACTIVE' },
        findOne: async (query) => {
          capturedQuery = query;
          return activeSessionResult;
        }
      }
    }
  };

  const svc = new OrderService(mockRepo);

  // 1. Có RemotePairing -> bị chặn kể cả khi computer.status === IN_USE
  activeSessionResult = {
    computer: { computer_name: 'CLOUD-09', status: ComputerStatus.IN_USE },
    remotePairings: [{ id: 'rp-9', status: 'CONFIRMING' }]
  };
  await assert.rejects(
    () => svc.createOrder(9, { paymentMethod: PaymentMethodEnum.CASH, items: [{ service_item_id: 1, quantity: 1 }] }, { user_id: 9, role: UserRole.MEMBER }),
    (err) => err.statusCode === 400 && err.message.includes('REMOTE')
  );
  assert.ok(capturedQuery.include.some((inc) => inc.as === 'remotePairings'));

  // 2. Khách hàng không có phiên ACTIVE -> bị chặn 400
  activeSessionResult = null;
  await assert.rejects(
    () => svc.createOrder(9, { paymentMethod: PaymentMethodEnum.CASH, items: [{ service_item_id: 1, quantity: 1 }] }, { user_id: 9, role: UserRole.MEMBER }),
    (err) => err.statusCode === 400 && err.message.includes('phiên chơi')
  );

  // 3. Khách hàng có phiên LOCAL -> gán đúng computer_name
  activeSessionResult = {
    computer: { computer_name: 'ESP-09', status: ComputerStatus.IN_USE },
    remotePairings: []
  };
  const okOrder = await svc.createOrder(
    9,
    { paymentMethod: PaymentMethodEnum.CASH, items: [{ service_item_id: 1, quantity: 1 }] },
    { user_id: 9, role: UserRole.MEMBER }
  );
  assert.strictEqual(okOrder.computer_name, 'ESP-09');
});
