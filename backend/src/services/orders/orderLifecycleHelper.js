const {
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum
} = require('../../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError } = require('../../utils/errors');
const {
  calculateTotal,
  resolveOriginalPaymentMethod,
  resolveTargetRefundMethod
} = require('./orderCalculationHelper');

const ALLOWED_ORDER_TRANSITIONS = Object.freeze({
  [OrderStatus.PENDING]: [OrderStatus.PREPARING],
  [OrderStatus.PREPARING]: [OrderStatus.COMPLETED],
  [OrderStatus.COMPLETED]: [],
  [OrderStatus.CANCELLED]: []
});

// Kiểm tra điều kiện chuyển trạng thái đơn hàng (CC = 5)
function assertValidStatusTransition(order, newStatus, orderId) {
  if (!order) {
    throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
  }
  if (order.status === OrderStatus.COMPLETED) {
    throw new BusinessLogicError('Đơn hàng đã hoàn thành, không thể thay đổi trạng thái');
  }
  if (order.status === OrderStatus.CANCELLED) {
    throw new BusinessLogicError('Đơn hàng đã bị hủy trước đó, không thể chỉnh sửa');
  }
  if (newStatus === OrderStatus.CANCELLED) {
    throw new BusinessLogicError(
      'Để hủy đơn hàng, vui lòng sử dụng chức năng Hủy đơn và cung cấp lý do hủy'
    );
  }
  if (!ALLOWED_ORDER_TRANSITIONS[order.status]?.includes(newStatus)) {
    throw new BusinessLogicError(
      `Không thể chuyển trạng thái đơn hàng từ "${order.status}" sang "${newStatus}"`
    );
  }
}

// Cập nhật trạng thái phục vụ đơn hàng trong transaction (CC = 3)
async function executeUpdateOrderStatus(orderRepo, orderId, newStatus, staffId = null) {
  const validStatuses = Object.values(OrderStatus);
  if (!validStatuses.includes(newStatus)) {
    throw new ValidationError(`Trạng thái không hợp lệ: ${newStatus}`);
  }

  return orderRepo.runInTransaction(async (t) => {
    const order = await orderRepo.findOrderByIdWithLock(orderId, t);
    assertValidStatusTransition(order, newStatus, orderId);

    order.status = newStatus;
    if (staffId) order.processed_by = staffId;
    await orderRepo.save(order, t);

    return {
      order_id: order.order_id,
      status: order.status,
      payment_status: order.payment_status,
      processed_by: order.processed_by,
      used_by: order.used_by
    };
  });
}

// Chuẩn hóa và kiểm tra phương thức thu tiền tại quầy (chỉ chấp nhận CASH hoặc VIETQR, CC = 4)
function resolveCollectionPaymentMethod(options = {}) {
  const rawMethod = options?.paymentMethod || options?.payment_method || PaymentMethodEnum.CASH;
  const normalized = String(rawMethod).toUpperCase().trim();
  if (normalized !== PaymentMethodEnum.CASH && normalized !== PaymentMethodEnum.VIETQR) {
    throw new ValidationError(
      'Phương thức thu tiền tại quầy chỉ chấp nhận Tiền mặt (CASH) hoặc Chuyển khoản (VIETQR)'
    );
  }
  return normalized;
}

// Cập nhật trạng thái phục vụ tùy chọn khi xác nhận thu tiền (CC = 4)
function applyPaymentCollectionStatus(order, { completeOrder = false, startPreparing = false }) {
  const canTransitionToComplete =
    order.status === OrderStatus.PENDING || order.status === OrderStatus.PREPARING;
  if (completeOrder && canTransitionToComplete) {
    order.status = OrderStatus.COMPLETED;
    return;
  }
  if (startPreparing && order.status === OrderStatus.PENDING) {
    order.status = OrderStatus.PREPARING;
  }
}

// Kiểm tra đơn hàng đủ điều kiện thu tiền tại quầy (CC = 3)
function assertOrderCollectible(order, orderId) {
  if (!order) {
    throw new NotFoundError(`Không tìm thấy đơn hàng #${orderId}`);
  }
  if (order.payment_status === PaymentStatus.PAID) {
    throw new BusinessLogicError('Đơn hàng này đã được thanh toán rồi');
  }
  if (order.status === OrderStatus.CANCELLED) {
    throw new BusinessLogicError('Không thể thu tiền cho đơn hàng đã bị hủy');
  }
}

// Xác nhận thu tiền cho đơn UNPAID tại quầy (hỗ trợ CASH & VIETQR, mặc định CASH, CC = 4)
async function executeConfirmPayment(orderRepo, orderId, staffId, options = {}) {
  const { startPreparing = false, completeOrder = false } = options || {};
  const collectionMethod = resolveCollectionPaymentMethod(options);
  const methodText =
    collectionMethod === PaymentMethodEnum.VIETQR ? 'chuyển khoản VietQR' : 'tiền mặt';

  return orderRepo.runInTransaction(async (t) => {
    const order = await orderRepo.findOrderByIdWithLock(orderId, t);
    assertOrderCollectible(order, orderId);

    const orderItems = order.orderItems || order.ServiceOrderItems || [];
    const totalAmount = calculateTotal(orderItems);

    order.payment_status = PaymentStatus.PAID;
    applyPaymentCollectionStatus(order, { completeOrder, startPreparing });
    order.processed_by = staffId;
    await orderRepo.save(order, t);

    const txn = await orderRepo.createFinancialTransaction({
      type: TransactionType.INCOME,
      category: TransactionCategory.SERVICE_SALE,
      amount: totalAmount,
      payment_method: collectionMethod,
      status: TransactionStatusEnum.COMPLETED,
      order_id: order.order_id,
      used_by: order.used_by,
      processed_by: staffId,
      description: `[Đơn hàng #${order.order_id}] Thu ${methodText} tại quầy bởi nhân viên #${staffId}`
    }, { transaction: t });

    return {
      order_id: order.order_id,
      status: order.status,
      payment_status: order.payment_status,
      payment_method: collectionMethod,
      total_amount: totalAmount,
      transaction_id: txn.transaction_id,
      processed_by: staffId,
      used_by: order.used_by
    };
  });
}

// Hoàn lại tồn kho cho các món có track_inventory = true (KHÔNG tự sửa is_available, CC = 4)
async function restockCancelledOrderItems(orderRepo, orderItems, transaction) {
  const findOptions = { transaction };
  if (transaction?.LOCK) {
    findOptions.lock = transaction.LOCK.UPDATE;
  }
  for (const oi of orderItems) {
    const item = await orderRepo.models.ServiceItem.findByPk(oi.service_item_id, findOptions);
    if (item?.track_inventory) {
      item.stock_quantity = (item.stock_quantity || 0) + oi.quantity;
      await orderRepo.save(item, transaction);
    }
  }
}

// Cộng hoàn tiền vào ví hội viên trong transaction có khóa bi quan (CC = 2)
async function creditWalletBalance(orderRepo, memberId, amount, transaction) {
  const member = await orderRepo.findMemberByIdWithLock(memberId, transaction);
  if (!member) return;
  member.real_balance = Number.parseFloat(member.real_balance || 0) + amount;
  await orderRepo.save(member, transaction);
}

// Hoàn tiền theo phương thức thực tế (WALLET hoặc CASH) nếu đơn bị hủy đã thanh toán (CC = 3)
async function refundCancelledOrderIfPaid(
  orderRepo,
  order,
  orderItems,
  { processedBy, buildDescription, notes, refundMethod = null },
  transaction
) {
  if (order.payment_status !== PaymentStatus.PAID) return false;
  const refundAmount = calculateTotal(orderItems);
  const txList = order.transactions || order.financialTransactions || [];
  const targetMethod = resolveTargetRefundMethod(txList, refundMethod);
  const isWalletRefund = targetMethod === PaymentMethodEnum.WALLET;

  if (isWalletRefund) {
    await creditWalletBalance(orderRepo, order.used_by, refundAmount, transaction);
  }
  await orderRepo.createFinancialTransaction({
    type: TransactionType.EXPENSE,
    category: TransactionCategory.REFUND,
    amount: refundAmount,
    payment_method: targetMethod,
    status: TransactionStatusEnum.COMPLETED,
    order_id: order.order_id,
    used_by: order.used_by,
    processed_by: processedBy,
    description: buildDescription(targetMethod),
    notes
  }, { transaction });

  return isWalletRefund;
}

// Kiểm tra điều kiện khách hàng tự hủy đơn (CC = 8)
function assertCustomerOrderCancellable(order, parsedOrderId, parsedMemberId) {
  if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
  if (order.used_by !== parsedMemberId) {
    throw new BusinessLogicError('Bạn không có quyền hủy đơn hàng của người khác');
  }
  if (order.combo_id) {
    throw new BusinessLogicError(
      'Đơn hàng thuộc gói Combo không thể tự hủy. Vui lòng liên hệ nhân viên quầy nếu cần hỗ trợ món tặng kèm.'
    );
  }
  if (order.status !== OrderStatus.PENDING) {
    throw new BusinessLogicError(
      'Nhân viên đã tiếp nhận hoặc xử lý đơn hàng này, bạn không thể tự hủy. Vui lòng liên hệ nhân viên quầy.'
    );
  }

  const txList = order.transactions || order.financialTransactions || [];
  const originalMethod = resolveOriginalPaymentMethod(txList);
  if (
    order.payment_status === PaymentStatus.PAID &&
    (originalMethod === PaymentMethodEnum.CASH || originalMethod === PaymentMethodEnum.VIETQR)
  ) {
    throw new BusinessLogicError(
      'Đơn hàng đã thu tiền mặt hoặc chuyển khoản VietQR, vui lòng liên hệ nhân viên quầy để hủy và nhận lại tiền'
    );
  }
}

// Khách hàng tự hủy đơn (Chỉ khi PENDING; CHẶN đơn CASH/VIETQR đã PAID, CC = 2)
async function executeCustomerCancel(orderRepo, orderId, memberId) {
  const parsedOrderId = Number.parseInt(orderId, 10);
  const parsedMemberId = Number.parseInt(memberId, 10);
  const selfCancelReason = 'Khách hàng chủ động hủy đơn khi đang chờ xử lý';

  return orderRepo.runInTransaction(async (t) => {
    const order = await orderRepo.findOrderByIdWithLock(parsedOrderId, t);
    assertCustomerOrderCancellable(order, parsedOrderId, parsedMemberId);

    const orderItems = order.orderItems || order.ServiceOrderItems || [];
    await restockCancelledOrderItems(orderRepo, orderItems, t);
    const isWalletRefunded = await refundCancelledOrderIfPaid(
      orderRepo,
      order,
      orderItems,
      {
        processedBy: null,
        notes: selfCancelReason,
        buildDescription: () =>
          `[Khách tự hủy #${order.order_id}] Hoàn tiền ví tự động do khách hủy khi đơn đang chờ xử lý`
      },
      t
    );

    order.status = OrderStatus.CANCELLED;
    order.cancel_reason = selfCancelReason;
    await orderRepo.save(order, t);

    return {
      walletRefunded: isWalletRefunded,
      cancelResult: {
        order_id: order.order_id,
        status: order.status,
        reason: selfCancelReason,
        used_by: parsedMemberId,
        message: 'Đã tự hủy đơn hàng và hoàn tiền ví (nếu có) thành công'
      }
    };
  });
}

const STAFF_CANCEL_METHOD_LABELS = Object.freeze({
  [PaymentMethodEnum.WALLET]: 'Hoàn tiền ví',
  [PaymentMethodEnum.CASH]: 'Hoàn tiền mặt tại quầy'
});

// Kiểm tra điều kiện nhân viên hủy đơn trước khi giao (CC = 4)
function assertStaffOrderCancellable(order, parsedOrderId) {
  if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
  if (order.combo_id) {
    throw new BusinessLogicError(
      'Không thể hủy đơn hàng thuộc gói Combo. Nếu hết hoặc lỗi món tặng kèm, vui lòng dùng chức năng Ghi nhận sự cố.'
    );
  }
  if (order.status === OrderStatus.COMPLETED) {
    throw new BusinessLogicError(
      'Đơn hàng đã hoàn thành phục vụ, không thể hủy. Nếu có sự cố cần đền bù, vui lòng sử dụng chức năng Hoàn tiền'
    );
  }
  if (order.status === OrderStatus.CANCELLED) {
    throw new BusinessLogicError('Đơn hàng đã bị hủy trước đó');
  }
}

// Nhân viên hủy đơn trước khi giao (PENDING hoặc PREPARING, lưu order.cancel_reason, CC = 4)
async function executeStaffCancel(orderRepo, orderId, staffId, reason, refundMethod = null) {
  const parsedOrderId = Number.parseInt(orderId, 10);
  if (!reason || !String(reason).trim()) {
    throw new ValidationError('Vui lòng nhập lý do từ chối/hủy đơn hàng');
  }
  const cleanReason = reason.trim();

  return orderRepo.runInTransaction(async (t) => {
    const order = await orderRepo.findOrderByIdWithLock(parsedOrderId, t);
    assertStaffOrderCancellable(order, parsedOrderId);

    const orderItems = order.orderItems || order.ServiceOrderItems || [];
    await restockCancelledOrderItems(orderRepo, orderItems, t);
    const isWalletRefunded = await refundCancelledOrderIfPaid(
      orderRepo,
      order,
      orderItems,
      {
        processedBy: staffId,
        notes: cleanReason,
        refundMethod,
        buildDescription: (method) => {
          const methodDesc = STAFF_CANCEL_METHOD_LABELS[method] || 'Hoàn tiền mặt tại quầy';
          return `[Nhân viên hủy #${order.order_id}] (${methodDesc}) Lý do: ${cleanReason} (Xử lý bởi NV #${staffId})`;
        }
      },
      t
    );

    order.status = OrderStatus.CANCELLED;
    order.processed_by = staffId;
    order.cancel_reason = cleanReason;
    await orderRepo.save(order, t);

    return {
      walletRefunded: isWalletRefunded,
      cancelResult: {
        order_id: order.order_id,
        status: order.status,
        reason: cleanReason,
        processed_by: staffId,
        used_by: order.used_by,
        message: 'Đã hủy đơn hàng và hoàn tiền (nếu có) thành công'
      }
    };
  });
}

module.exports = {
  ALLOWED_ORDER_TRANSITIONS,
  executeUpdateOrderStatus,
  resolveCollectionPaymentMethod,
  applyPaymentCollectionStatus,
  executeConfirmPayment,
  restockCancelledOrderItems,
  creditWalletBalance,
  refundCancelledOrderIfPaid,
  executeCustomerCancel,
  executeStaffCancel
};