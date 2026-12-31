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
  computeOrderRefundMetrics,
  resolveTargetRefundMethod
} = require('./orderCalculationHelper');

const REFUND_METHOD_TEXT_MAP = Object.freeze({
  [PaymentMethodEnum.WALLET]: { action: 'Hoàn vào ví hội viên', label: 'Ví hội viên' },
  [PaymentMethodEnum.CASH]: { action: 'Xuất quỹ tiền mặt trả khách', label: 'Tiền mặt' }
});

// Kiểm tra món không thuộc Combo, có đơn giá dương và còn số lượng hoàn được
function assertItemRefundable(orderItem, refundQty) {
  const isComboItem = Boolean(Number(orderItem.is_combo_item || 0));
  const unitPrice = Number.parseFloat(orderItem.price || 0);
  if (isComboItem || Number.isNaN(unitPrice) || unitPrice <= 0) {
    throw new BusinessLogicError(
      `Món "${orderItem.item_name}" thuộc gói Combo hoặc có đơn giá 0đ nên không hỗ trợ hoàn tiền theo món`
    );
  }

  const alreadyRefundedQty = Number.parseInt(orderItem.refunded_quantity || 0, 10);
  const maxRefundableQty = orderItem.quantity - alreadyRefundedQty;
  if (refundQty > maxRefundableQty) {
    throw new BusinessLogicError(
      `Món "${orderItem.item_name}" chỉ còn tối đa ${maxRefundableQty} phần có thể hoàn tiền`
    );
  }

  return alreadyRefundedQty;
}

// Kiểm tra hợp lệ dữ liệu 1 món hoàn trả
function validateSingleItemRefund(reqItem, itemMap) {
  const itemId = Number(reqItem.service_item_id);
  const refundQty = Number.parseInt(reqItem.refund_quantity, 10);
  const restockQty = Number.parseInt(reqItem.restock_quantity || 0, 10);

  if (!Number.isSafeInteger(itemId) || !Number.isSafeInteger(refundQty) || refundQty <= 0) {
    throw new ValidationError('Dữ liệu món hoàn trả không hợp lệ (số lượng hoàn phải > 0)');
  }
  if (!Number.isSafeInteger(restockQty) || restockQty < 0 || restockQty > refundQty) {
    throw new ValidationError('Số lượng nhập lại kho không hợp lệ (không được âm hoặc vượt quá số lượng hoàn)');
  }

  const orderItem = itemMap.get(itemId);
  if (!orderItem) {
    throw new NotFoundError(`Món #${itemId} không thuộc đơn hàng này`);
  }

  const alreadyRefundedQty = assertItemRefundable(orderItem, refundQty);
  return { itemId, refundQty, restockQty, orderItem, alreadyRefundedQty };
}

// Đồng bộ tồn kho & tách rõ Nhập kho / Hủy bỏ (KHÔNG tự sửa is_available, CC = 8)
async function syncItemInventoryOnRefund(orderRepo, orderItem, itemId, refundQty, restockQty, transaction) {
  const findOptions = { transaction };
  if (restockQty > 0 && transaction?.LOCK) {
    findOptions.lock = transaction.LOCK.UPDATE;
  }

  const dbItem = await orderRepo.models.ServiceItem.findByPk(itemId, findOptions);
  const isTracked = Boolean(dbItem?.track_inventory);

  if (restockQty === 0) {
    return {
      restockLabel: '',
      discardLabel: isTracked ? `${refundQty}x ${orderItem.item_name}` : ''
    };
  }
  if (!isTracked) {
    throw new BusinessLogicError(
      `Món "${orderItem.item_name}" là món chế biến không quản lý tồn kho, không thể nhập lại kho`
    );
  }

  const alreadyRestockedQty = Number.parseInt(orderItem.restocked_quantity || 0, 10);
  if (alreadyRestockedQty + restockQty > orderItem.quantity) {
    throw new BusinessLogicError(
      `Số lượng nhập lại kho của "${orderItem.item_name}" vượt quá số lượng đã mua`
    );
  }

  dbItem.stock_quantity = (dbItem.stock_quantity || 0) + restockQty;
  await orderRepo.save(dbItem, transaction);
  orderItem.restocked_quantity = alreadyRestockedQty + restockQty;

  const discardedQty = refundQty - restockQty;
  return {
    restockLabel: `${restockQty}x ${orderItem.item_name}`,
    discardLabel: discardedQty > 0 ? `${discardedQty}x ${orderItem.item_name}` : ''
  };
}

// Điều phối hoàn theo từng món (CC = 5)
async function applyItemLevelRefunds(orderRepo, orderItems, requestedItems, transaction) {
  const itemMap = new Map(orderItems.map((oi) => [Number(oi.service_item_id), oi]));
  let calculatedAmount = 0;
  const summaryParts = [];
  const restockedParts = [];
  const discardedParts = [];

  for (const reqItem of requestedItems) {
    const { itemId, refundQty, restockQty, orderItem, alreadyRefundedQty } =
      validateSingleItemRefund(reqItem, itemMap);

    orderItem.refunded_quantity = alreadyRefundedQty + refundQty;
    calculatedAmount += Number.parseFloat(orderItem.price || 0) * refundQty;
    summaryParts.push(`${refundQty}x ${orderItem.item_name}`);

    const { restockLabel, discardLabel } = await syncItemInventoryOnRefund(
      orderRepo,
      orderItem,
      itemId,
      refundQty,
      restockQty,
      transaction
    );
    if (restockLabel) restockedParts.push(restockLabel);
    if (discardLabel) discardedParts.push(discardLabel);

    await orderRepo.save(orderItem, transaction);
  }

  return {
    calculatedAmount: Math.round(calculatedAmount * 100) / 100,
    summaryText: summaryParts.join(', '),
    restockText: restockedParts.join(', '),
    discardText: discardedParts.join(', ')
  };
}

// Kiểm tra đầu vào payload hoàn tiền sự cố (CC = 8)
function validateRefundPayload(orderId, payload = {}) {
  const { amount, reason, refund_method, items } = payload;
  const parsedOrderId = Number.parseInt(orderId, 10);
  const hasItemRefund = Array.isArray(items) && items.length > 0;

  if (!parsedOrderId || Number.isNaN(parsedOrderId)) {
    throw new ValidationError('Mã đơn hàng không hợp lệ');
  }
  if (!reason || !String(reason).trim()) {
    throw new ValidationError('Vui lòng nhập lý do hoàn tiền sự cố');
  }
  if (hasItemRefund) {
    return { parsedOrderId, hasItemRefund, amount, cleanReason: reason.trim(), refundMethod: refund_method, items };
  }

  const manualAmount = Number.parseFloat(amount);
  if (Number.isNaN(manualAmount) || manualAmount <= 0) {
    throw new ValidationError('Số tiền hoàn trả phải là số dương hợp lệ');
  }
  return { parsedOrderId, hasItemRefund, amount: manualAmount, cleanReason: reason.trim(), refundMethod: refund_method, items };
}

// Xác nhận đơn hàng đủ điều kiện hoàn tiền (COMPLETED & PAID, không áp dụng đơn Combo, CC = 4)
function assertOrderRefundable(order, parsedOrderId) {
  if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
  if (order.combo_id) {
    throw new BusinessLogicError(
      'Đơn hàng thuộc gói Combo không hỗ trợ hoàn tiền trực tiếp qua luồng F&B. Vui lòng dùng chức năng Ghi nhận sự cố để đổi bù món.'
    );
  }
  if (order.status !== OrderStatus.COMPLETED) {
    throw new BusinessLogicError('Chỉ có thể hoàn tiền sự cố cho đơn hàng đã hoàn tất (COMPLETED)');
  }
  if (order.payment_status !== PaymentStatus.PAID) {
    throw new BusinessLogicError('Đơn hàng chưa thanh toán không thể thực hiện hoàn tiền');
  }
}

// Tính số tiền hoàn và hậu tố chi tiết món / nhập kho / hủy bỏ (CC = 3)
async function calculateRefundAmountAndSuffix(orderRepo, orderItems, { hasItemRefund, items, amount }, transaction) {
  if (!hasItemRefund) {
    return { refundAmount: Number.parseFloat(amount || 0), detailSuffix: '' };
  }
  const itemRes = await applyItemLevelRefunds(orderRepo, orderItems, items, transaction);
  const segments = [`Món: ${itemRes.summaryText}`];
  if (itemRes.restockText) segments.push(`Nhập kho: ${itemRes.restockText}`);
  if (itemRes.discardText) segments.push(`Hủy bỏ: ${itemRes.discardText}`);
  return {
    refundAmount: itemRes.calculatedAmount,
    detailSuffix: ` [${segments.join(' | ')}]`
  };
}

// Cộng hoàn tiền vào ví hội viên trong transaction có khóa bi quan (CC = 1)
async function creditMemberWalletOnRefund(orderRepo, memberId, amount, transaction) {
  const member = await orderRepo.findMemberByIdWithLock(memberId, transaction);
  if (!member) return;
  member.real_balance = Number.parseFloat(member.real_balance || 0) + amount;
  await orderRepo.save(member, transaction);
}

// Thực thi toàn bộ nghiệp vụ hoàn tiền bên trong 1 transaction có sẵn (CC = 7)
async function executeRefundInTransaction(orderRepo, validatedPayload, staffId, transaction) {
  const { parsedOrderId, hasItemRefund, amount, cleanReason, refundMethod, items } = validatedPayload;

  const order = await orderRepo.findOrderByIdWithLock(parsedOrderId, transaction);
  assertOrderRefundable(order, parsedOrderId);

  const orderItems = order.orderItems || order.ServiceOrderItems || [];
  const orderTotal = calculateTotal(orderItems) || Number.parseFloat(order.total_amount || 0);
  const txList = order.transactions || order.financialTransactions || [];
  const { remainingRefundable } = computeOrderRefundMetrics(txList, orderTotal);

  const { refundAmount, detailSuffix } = await calculateRefundAmountAndSuffix(
    orderRepo,
    orderItems,
    { hasItemRefund, items, amount },
    transaction
  );

  if (refundAmount <= 0) {
    throw new ValidationError('Số tiền hoàn trả phải lớn hơn 0đ');
  }
  if (refundAmount > remainingRefundable) {
    throw new BusinessLogicError(
      `Số tiền yêu cầu hoàn (${refundAmount.toLocaleString('vi-VN')}đ) vượt quá số tiền có thể hoàn còn lại (${remainingRefundable.toLocaleString('vi-VN')}đ)`
    );
  }

  const targetMethod = resolveTargetRefundMethod(txList, refundMethod);
  if (targetMethod === PaymentMethodEnum.WALLET) {
    await creditMemberWalletOnRefund(orderRepo, order.used_by, refundAmount, transaction);
  }

  const methodMeta = REFUND_METHOD_TEXT_MAP[targetMethod] || REFUND_METHOD_TEXT_MAP[PaymentMethodEnum.CASH];
  const finalReason = `${cleanReason}${detailSuffix}`;
  const refundTxn = await orderRepo.createFinancialTransaction({
    type: TransactionType.EXPENSE,
    category: TransactionCategory.REFUND,
    amount: refundAmount,
    payment_method: targetMethod,
    status: TransactionStatusEnum.COMPLETED,
    order_id: order.order_id,
    used_by: order.used_by,
    processed_by: staffId,
    description: `[Hoàn tiền đơn #${order.order_id}] ${methodMeta.action} bởi NV #${staffId}`,
    notes: finalReason
  }, { transaction });

  return {
    order_id: order.order_id,
    status: order.status,
    refund_amount: refundAmount,
    remaining_refundable: Math.max(0, remainingRefundable - refundAmount),
    payment_method: targetMethod,
    transaction_id: refundTxn.transaction_id,
    reason: finalReason,
    used_by: order.used_by,
    message: `Đã hoàn tiền ${refundAmount.toLocaleString('vi-VN')}đ (${methodMeta.label}) thành công`
  };
}

// Kiểm tra tham số đầu vào Hủy hoàn tiền (CC = 4)
function validateReversalParams(orderId, transactionId, reason) {
  const parsedOrderId = Number.parseInt(orderId, 10);
  const parsedTxnId = Number.parseInt(transactionId, 10);
  if (!Number.isSafeInteger(parsedOrderId) || parsedOrderId <= 0 || !Number.isSafeInteger(parsedTxnId) || parsedTxnId <= 0) {
    throw new ValidationError('Mã đơn hàng hoặc mã giao dịch hoàn tiền không hợp lệ');
  }
  if (!reason || !String(reason).trim()) {
    throw new ValidationError('Vui lòng nhập lý do hủy hoàn tiền');
  }
  return { parsedOrderId, parsedTxnId, cleanReason: String(reason).trim() };
}

// Tìm giao dịch REFUND gốc & chống hủy trùng 2 lần (CC = 4)
function findReversibleRefundTxn(txList, parsedTxnId, parsedOrderId) {
  const originalRefund = txList.find(
    (tx) =>
      Number(tx.transaction_id) === parsedTxnId &&
      tx.type === TransactionType.EXPENSE &&
      tx.category === TransactionCategory.REFUND
  );
  if (!originalRefund) {
    throw new NotFoundError(`Không tìm thấy giao dịch hoàn tiền #${parsedTxnId} thuộc đơn hàng #${parsedOrderId}`);
  }

  const reversalCode = `REV-${parsedTxnId}`;
  const alreadyReversed = txList.some(
    (tx) => tx.category === TransactionCategory.REFUND_REVERSAL && tx.txn_code === reversalCode
  );
  if (alreadyReversed) {
    throw new BusinessLogicError(`Giao dịch hoàn tiền #${parsedTxnId} đã được hủy hoàn trước đó`);
  }
  return { originalRefund, reversalCode };
}

// Thu hồi tiền ví khi giao dịch hoàn nhầm trước đó cộng vào WALLET (CC = 2)
async function reclaimWalletRefund(orderRepo, memberId, reversalAmount, transaction) {
  const member = await orderRepo.findMemberByIdWithLock(memberId, transaction);
  if (!member) {
    throw new NotFoundError('Không tìm thấy tài khoản hội viên để thu hồi tiền hoàn nhầm');
  }
  const currentBal = Number.parseFloat(member.real_balance || 0);
  if (currentBal < reversalAmount) {
    throw new BusinessLogicError(
      `Số dư ví hội viên (${currentBal.toLocaleString('vi-VN')}đ) không đủ để thu hồi khoản hoàn nhầm (${reversalAmount.toLocaleString('vi-VN')}đ)`
    );
  }
  member.real_balance = currentBal - reversalAmount;
  await orderRepo.save(member, transaction);
}

// Trừ lại kho nhập nhầm cho ĐÚNG 1 món chỉ định, ghi nhận số thực trừ trung thực (CC = 7)
async function deductSingleItemRestock(orderRepo, entry, itemMap, transaction) {
  const itemId = Number(entry.service_item_id);
  const deductQty = Number.parseInt(entry.quantity, 10);
  if (!Number.isSafeInteger(itemId) || !Number.isSafeInteger(deductQty) || deductQty <= 0) {
    throw new ValidationError('Dữ liệu món cần trừ lại kho không hợp lệ (số lượng phải > 0)');
  }

  const orderItem = itemMap.get(itemId);
  if (!orderItem) {
    throw new NotFoundError(`Món #${itemId} không thuộc đơn hàng này`);
  }

  const currentRestocked = Number.parseInt(orderItem.restocked_quantity || 0, 10);
  if (deductQty > currentRestocked) {
    throw new BusinessLogicError(
      `Món "${orderItem.item_name}" chỉ có ${currentRestocked} phần đã nhập lại kho, không thể trừ ${deductQty}`
    );
  }

  const findOptions = { transaction };
  if (transaction?.LOCK) {
    findOptions.lock = transaction.LOCK.UPDATE;
  }
  const dbItem = await orderRepo.models.ServiceItem.findByPk(itemId, findOptions);
  if (!dbItem?.track_inventory) {
    throw new BusinessLogicError(`Món "${orderItem.item_name}" không quản lý tồn kho`);
  }

  const beforeStock = Number.parseInt(dbItem.stock_quantity || 0, 10);
  const actualDeducted = Math.min(beforeStock, deductQty);
  dbItem.stock_quantity = beforeStock - actualDeducted;
  await orderRepo.save(dbItem, transaction);

  orderItem.restocked_quantity = currentRestocked - deductQty;
  await orderRepo.save(orderItem, transaction);

  return actualDeducted < deductQty
    ? `${actualDeducted}/${deductQty}x ${orderItem.item_name} (kho không đủ)`
    : `${actualDeducted}x ${orderItem.item_name}`;
}

// Điều phối trừ kho theo danh sách món đích danh (CC = 3)
async function revertRestockedItems(orderRepo, orderItems, restockDeductions, transaction) {
  if (!Array.isArray(restockDeductions) || restockDeductions.length === 0) {
    return '';
  }
  const itemMap = new Map(orderItems.map((oi) => [Number(oi.service_item_id), oi]));
  const labels = [];
  for (const entry of restockDeductions) {
    const label = await deductSingleItemRestock(orderRepo, entry, itemMap, transaction);
    labels.push(label);
  }
  return labels.join(', ');
}

// Đặt lại refunded_quantity khi tổng hoàn ròng trở về 0 (CC = 3)
async function resetOrderItemsRefundedQty(orderRepo, orderItems, transaction) {
  for (const oi of orderItems) {
    if (Number.parseInt(oi.refunded_quantity || 0, 10) > 0) {
      oi.refunded_quantity = 0;
      await orderRepo.save(oi, transaction);
    }
  }
}

// Thực thi hủy giao dịch hoàn tiền bên trong transaction (CC = 8)
async function executeReverseRefundInTransaction(orderRepo, reversalCtx, staffId, transaction) {
  const { parsedOrderId, parsedTxnId, cleanReason, restockDeductions } = reversalCtx;
  const order = await orderRepo.findOrderByIdWithLock(parsedOrderId, transaction);
  if (!order) throw new NotFoundError(`Không tìm thấy đơn hàng #${parsedOrderId}`);
  if (order.status !== OrderStatus.COMPLETED) {
    throw new BusinessLogicError('Chỉ có thể hủy giao dịch hoàn tiền cho đơn hàng đã hoàn thành (COMPLETED)');
  }

  const txList = order.transactions || order.financialTransactions || [];
  const { originalRefund, reversalCode } = findReversibleRefundTxn(txList, parsedTxnId, parsedOrderId);

  const reversalAmount = Number.parseFloat(originalRefund.amount || 0);
  if (originalRefund.payment_method === PaymentMethodEnum.WALLET) {
    await reclaimWalletRefund(orderRepo, order.used_by, reversalAmount, transaction);
  }

  const orderItems = order.orderItems || order.ServiceOrderItems || [];
  const deductedRestockText = await revertRestockedItems(orderRepo, orderItems, restockDeductions, transaction);
  const finalNotes = deductedRestockText
    ? `${cleanReason} [Trừ lại kho nhập nhầm: ${deductedRestockText}]`
    : cleanReason;

  const reversalTxn = await orderRepo.createFinancialTransaction({
    txn_code: reversalCode,
    type: TransactionType.INCOME,
    category: TransactionCategory.REFUND_REVERSAL,
    amount: reversalAmount,
    payment_method: originalRefund.payment_method,
    status: TransactionStatusEnum.COMPLETED,
    order_id: order.order_id,
    used_by: order.used_by,
    processed_by: staffId,
    description: `[Hủy hoàn tiền #${parsedTxnId} - Đơn #${order.order_id}] Thu hồi hoàn tiền nhập nhầm bởi NV #${staffId}`,
    notes: finalNotes
  }, { transaction });

  const orderTotal = calculateTotal(orderItems) || Number.parseFloat(order.total_amount || 0);
  const { alreadyRefunded: netAfter } = computeOrderRefundMetrics([...txList, reversalTxn], orderTotal);
  if (netAfter === 0) {
    await resetOrderItemsRefundedQty(orderRepo, orderItems, transaction);
  }

  return {
    order_id: order.order_id,
    reversed_transaction_id: parsedTxnId,
    reversal_transaction_id: reversalTxn.transaction_id,
    amount: reversalAmount,
    payment_method: originalRefund.payment_method,
    deducted_restock: deductedRestockText || null,
    remaining_refundable: Math.max(0, orderTotal - netAfter),
    used_by: order.used_by,
    message: `Đã hủy giao dịch hoàn tiền #${parsedTxnId} (${reversalAmount.toLocaleString('vi-VN')}đ) thành công`
  };
}

// Điều phối hủy giao dịch hoàn tiền nhập nhầm (CC = 1)
function executeReverseRefund(orderRepo, orderId, transactionId, staffId, reason, options = {}) {
  const { parsedOrderId, parsedTxnId, cleanReason } = validateReversalParams(orderId, transactionId, reason);
  const restockDeductions = options?.restock_deductions || [];
  return orderRepo.runInTransaction((t) =>
    executeReverseRefundInTransaction(
      orderRepo,
      { parsedOrderId, parsedTxnId, cleanReason, restockDeductions },
      staffId,
      t
    )
  );
}

module.exports = {
  validateSingleItemRefund,
  syncItemInventoryOnRefund,
  applyItemLevelRefunds,
  validateRefundPayload,
  assertOrderRefundable,
  calculateRefundAmountAndSuffix,
  executeRefundInTransaction,
  validateReversalParams,
  findReversibleRefundTxn,
  reclaimWalletRefund,
  deductSingleItemRestock,
  revertRestockedItems,
  resetOrderItemsRefundedQty,
  executeReverseRefund
};