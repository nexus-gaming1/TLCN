const {
  OrderStatus,
  PaymentStatus,
  PaymentMethodEnum,
  TransactionType,
  TransactionCategory
} = require('../../constants/enums');
const { ValidationError, BusinessLogicError } = require('../../utils/errors');

// Tính tổng tiền của đơn hàng từ danh sách items (CC = 1)
function calculateTotal(orderItems = []) {
  return orderItems.reduce((sum, item) => {
    const price = Number.parseFloat(item.price || 0);
    const qty = Number.parseInt(item.quantity || 0, 10);
    return sum + (price * qty);
  }, 0);
}

// Tìm phương thức thanh toán gốc của đơn hàng (CC = 3)
function resolveOriginalPaymentMethod(txList = []) {
  const saleTxn = txList.find(
    (tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.SERVICE_SALE
  );
  return saleTxn ? saleTxn.payment_method : PaymentMethodEnum.WALLET;
}

const ORDER_PAYMENT_CATEGORIES = new Set([
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE
]);

// Trả về phương thức thanh toán thực tế theo giao dịch; trả null khi đơn UNPAID (CC = 4)
function resolveOrderDisplayPaymentMethod(order, txList = []) {
  if (order.payment_status === PaymentStatus.UNPAID) return null;
  const saleTxn = txList.find(
    (tx) => tx.type === TransactionType.INCOME && ORDER_PAYMENT_CATEGORIES.has(tx.category)
  );
  if (saleTxn?.payment_method) return saleTxn.payment_method;
  return txList[0]?.payment_method || null;
}

// Xác định phương thức hoàn tiền thực tế tại quầy (chỉ WALLET hoặc CASH; đơn VIETQR mặc định WALLET hoặc chọn CASH, CC = 6)
function resolveTargetRefundMethod(txList, requestedRefundMethod) {
  const originalMethod = resolveOriginalPaymentMethod(txList);
  if (!requestedRefundMethod) {
    return originalMethod === PaymentMethodEnum.CASH
      ? PaymentMethodEnum.CASH
      : PaymentMethodEnum.WALLET;
  }

  const requestedMethod = String(requestedRefundMethod).toUpperCase().trim();
  if (![PaymentMethodEnum.CASH, PaymentMethodEnum.WALLET].includes(requestedMethod)) {
    throw new ValidationError('Phương thức hoàn tiền không hợp lệ (Chỉ chấp nhận CASH hoặc WALLET)');
  }
  if (originalMethod === PaymentMethodEnum.WALLET && requestedMethod === PaymentMethodEnum.CASH) {
    throw new BusinessLogicError('Đơn hàng thanh toán bằng Ví hội viên chỉ được hoàn tiền về Ví, không được chi tiền mặt');
  }
  return requestedMethod;
}

// Tính toán số liệu hoàn tiền chuẩn (SUM(REFUND) - SUM(REFUND_REVERSAL)) và lịch sử hoàn (CC = 5)
function computeOrderRefundMetrics(txList = [], orderTotal = 0) {
  const revPattern = /^REV-(\d+)$/;
  const reversedOriginIds = new Set(
    txList
      .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
      .map((tx) => {
        const match = revPattern.exec(String(tx.txn_code || ''));
        return match ? Number(match[1]) : null;
      })
      .filter(Boolean)
  );

  const totalRefundedRaw = txList
    .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);

  const totalReversed = txList
    .filter((tx) => tx.type === TransactionType.INCOME && tx.category === TransactionCategory.REFUND_REVERSAL)
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);

  const alreadyRefunded = Math.max(0, totalRefundedRaw - totalReversed);
  const remainingRefundable = Math.max(0, orderTotal - alreadyRefunded);

  const refundTransactions = txList
    .filter((tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND)
    .map((tx) => ({
      transaction_id: tx.transaction_id,
      amount: Number.parseFloat(tx.amount || 0),
      payment_method: tx.payment_method,
      notes: tx.notes || tx.description || '',
      created_at: tx.created_at,
      is_reversed: reversedOriginIds.has(Number(tx.transaction_id))
    }));

  return { alreadyRefunded, remainingRefundable, refundTransactions };
}

// Trích xuất lý do hủy từ chuỗi mô tả giao dịch hoàn tiền (CC = 4)
function extractReasonFromDescription(description) {
  if (!description) return null;
  const desc = String(description);
  const marker = 'lý do:';
  const startIdx = desc.toLowerCase().indexOf(marker);
  if (startIdx === -1) return null;

  const afterMarker = desc.slice(startIdx + marker.length);
  const staffIdx = afterMarker.toLowerCase().indexOf('(xử lý bởi');
  const extracted = (staffIdx === -1 ? afterMarker : afterMarker.slice(0, staffIdx)).trim();
  return extracted || null;
}

// Đọc lý do hủy bền vững từ DB (CC = 6)
function extractCancelReason(order, txList = []) {
  if (order.status !== OrderStatus.CANCELLED) return null;
  if (order.cancel_reason && String(order.cancel_reason).trim()) {
    return String(order.cancel_reason).trim();
  }

  const cancelRefundTxn = txList.find(
    (tx) => tx.type === TransactionType.EXPENSE && tx.category === TransactionCategory.REFUND
  );
  if (cancelRefundTxn?.notes?.trim()) {
    return cancelRefundTxn.notes.trim();
  }

  const parsedFromDesc = extractReasonFromDescription(cancelRefundTxn?.description);
  if (parsedFromDesc) return parsedFromDesc;

  return order.processed_by ? null : 'Khách hàng chủ động hủy đơn';
}

// Dựng điều kiện lọc đơn hàng theo tab quầy nhân viên (CC = 6)
function buildStaffOrderFilter(query = {}) {
  const { status, paymentStatus } = query;
  const hasPayment = Boolean(paymentStatus && paymentStatus !== 'ALL');
  const hasStatus = Boolean(status && status !== 'ALL');

  if (hasPayment) {
    return hasStatus
      ? { paymentStatus, status }
      : { paymentStatus, excludeStatus: OrderStatus.CANCELLED };
  }
  return { status: hasStatus ? status : [OrderStatus.PENDING, OrderStatus.PREPARING] };
}

// Chuẩn hóa 1 dòng món trong DTO quầy nhân viên (CC = 5)
function formatStaffOrderItem(oi) {
  return {
    service_item_id: oi.service_item_id,
    item_name: oi.item_name,
    quantity: oi.quantity,
    is_combo_item: Boolean(Number(oi.is_combo_item || 0)),
    refunded_quantity: Number.parseInt(oi.refunded_quantity || 0, 10),
    restocked_quantity: Number.parseInt(oi.restocked_quantity || 0, 10),
    track_inventory: oi.serviceItem ? Boolean(oi.serviceItem.track_inventory) : true,
    price: Number.parseFloat(oi.price || 0)
  };
}

// Chuẩn hóa DTO 1 đơn hàng cho màn hình nhân viên (CC = 7)
function formatStaffOrderDTO(order, memberComputerMap) {
  const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
  const memberObj = order.member || order.Member;
  const txList = order.transactions || order.financialTransactions || [];
  const orderTotal = calculateTotal(orderItemsList);
  const { alreadyRefunded, remainingRefundable, refundTransactions } =
    computeOrderRefundMetrics(txList, orderTotal);
  const paymentMethod = resolveOrderDisplayPaymentMethod(order, txList);

  return {
    order_id: order.order_id,
    status: order.status,
    payment_status: order.payment_status,
    payment_method: paymentMethod,
    combo_id: order.combo_id || null,
    combo_name: order.comboPackage?.name || null,
    total_amount: orderTotal,
    already_refunded: alreadyRefunded,
    remaining_refundable: remainingRefundable,
    refund_transactions: refundTransactions,
    created_at: order.created_at,
    computer_name: memberComputerMap.get(order.used_by) || 'Tại quầy / Chưa ngồi máy',
    customer_name: memberObj?.userInfo?.full_name || memberObj?.userInfo?.username || `Khách #${order.used_by}`,
    items: orderItemsList.map(formatStaffOrderItem)
  };
}

// Chuẩn hóa DTO chi tiết đơn hàng (CC = 5)
function formatOrderDetailDTO(order) {
  const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
  const totalAmount = calculateTotal(orderItemsList);
  const memberObj = order.member || order.Member;
  const staffObj = order.processedBy || order.User;
  const txList = order.transactions || order.financialTransactions || [];

  return {
    order_id: order.order_id,
    status: order.status,
    payment_status: order.payment_status,
    created_at: order.created_at,
    total_amount: totalAmount,
    member: memberObj ? {
      member_id: memberObj.member_id,
      username: memberObj.userInfo?.username || '',
      full_name: memberObj.userInfo?.full_name || '',
      phone: memberObj.phone || ''
    } : null,
    processedBy: staffObj ? {
      user_id: staffObj.user_id,
      username: staffObj.username,
      full_name: staffObj.full_name
    } : null,
    items: orderItemsList.map((oi) => ({
      service_item_id: oi.service_item_id,
      item_name: oi.item_name,
      price: Number.parseFloat(oi.price || 0),
      quantity: oi.quantity,
      subtotal: Number.parseFloat(oi.price || 0) * oi.quantity
    })),
    transactions: txList.map((tx) => ({
      transaction_id: tx.transaction_id,
      type: tx.type,
      category: tx.category,
      amount: Number.parseFloat(tx.amount || 0),
      payment_method: tx.payment_method,
      status: tx.status,
      notes: tx.notes || null,
      description: tx.description,
      created_at: tx.created_at
    }))
  };
}

// Chuẩn hóa 1 dòng món trong DTO lịch sử đơn hàng (CC = 2)
function formatHistoryOrderItem(oi) {
  return {
    service_item_id: oi.service_item_id,
    item_name: oi.item_name,
    quantity: oi.quantity,
    is_combo_item: Boolean(Number(oi.is_combo_item || 0)),
    price: Number.parseFloat(oi.price || 0)
  };
}

// Chuẩn hóa DTO 1 dòng trong lịch sử đơn hàng (CC = 7)
function formatOrderHistoryItemDTO(order) {
  const orderItemsList = order.orderItems || order.ServiceOrderItems || [];
  const totalAmount = calculateTotal(orderItemsList);
  const txList = order.transactions || order.financialTransactions || [];
  const paymentMethod = resolveOrderDisplayPaymentMethod(order, txList);
  const memberObj = order.member || order.Member;
  const staffObj = order.processedBy || order.User;

  return {
    order_id: order.order_id,
    status: order.status,
    payment_status: order.payment_status,
    payment_method: paymentMethod,
    combo_id: order.combo_id || null,
    combo_name: order.comboPackage?.name || null,
    total_amount: totalAmount,
    created_at: order.created_at,
    customer_name: memberObj?.userInfo?.full_name || memberObj?.userInfo?.username || `Hội viên #${order.used_by}`,
    staff_name: staffObj?.full_name || null,
    cancel_reason: extractCancelReason(order, txList),
    items: orderItemsList.map(formatHistoryOrderItem),
    items_summary: orderItemsList.map((i) => `${i.quantity}x ${i.item_name}`).join(', '),
    item_count: orderItemsList.reduce((acc, curr) => acc + curr.quantity, 0)
  };
}

module.exports = {
  calculateTotal,
  resolveOriginalPaymentMethod,
  resolveOrderDisplayPaymentMethod,
  resolveTargetRefundMethod,
  computeOrderRefundMetrics,
  extractCancelReason,
  buildStaffOrderFilter,
  formatStaffOrderDTO,
  formatOrderDetailDTO,
  formatOrderHistoryItemDTO
};