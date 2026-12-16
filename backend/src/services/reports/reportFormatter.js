const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  SupportRequestType,
  SupportRequestStatus
} = require('../../constants/enums');

const SUPPORT_TYPE_COUNT_FIELD = Object.freeze({
  [SupportRequestType.MACHINE_SUPPORT]: 'machineSupportCount',
  [SupportRequestType.ORDER_DISPUTE]: 'orderDisputeCount',
  [SupportRequestType.FEEDBACK]: 'feedbackCount'
});

const SUPPORT_STATUS_COUNT_FIELD = Object.freeze({
  [SupportRequestStatus.PENDING]: 'pendingCount',
  [SupportRequestStatus.IN_PROGRESS]: 'inProgressCount',
  [SupportRequestStatus.RESOLVED]: 'resolvedCount',
  [SupportRequestStatus.REJECTED]: 'rejectedCount'
});

function extractTicketId(row) {
  const text = `${row.notes || ''} ${row.description || ''}`;
  const match = /\[Phiếu #(\d+)\]/i.exec(text);
  return match ? Number.parseInt(match[1], 10) : null;
}

function extractRefundHandlingDetails(rawText) {
  const text = String(rawText || '').trim();
  const itemBracketMatch = /\[(Món:[^\]]+)\]/i.exec(text);
  if (!itemBracketMatch) {
    return { cleanReason: text, inventoryHandling: 'Không biến động kho' };
  }
  const cleanReason = text.replace(itemBracketMatch[0], '').replace(/\s{2,}/g, ' ').trim();
  return {
    cleanReason: cleanReason || text,
    inventoryHandling: itemBracketMatch[1].trim()
  };
}

function formatTransactionRow(tx, reversedCodeSet = null) {
  const userInfo = tx.memberInfo?.userInfo || null;
  const staffInfo = tx.processedBy || null;
  const isRefund = tx.category === TransactionCategory.REFUND;
  const isReversed = isRefund && reversedCodeSet
    ? reversedCodeSet.has(`REV-${tx.transaction_id}`)
    : false;
  const ticketId = extractTicketId(tx);
  const rawReason = tx.notes || tx.description || '';
  const { cleanReason, inventoryHandling } = extractRefundHandlingDetails(rawReason);

  return {
    transactionId: tx.transaction_id,
    txnCode: tx.txn_code || `TXN-${String(tx.transaction_id).padStart(5, '0')}`,
    createdAt: tx.created_at,
    type: tx.type,
    category: tx.category,
    paymentMethod: tx.payment_method,
    amount: Number.parseFloat(tx.amount || 0),
    memberId: tx.used_by,
    memberName: userInfo?.full_name || userInfo?.username || 'Hội viên',
    username: userInfo?.username || '',
    staffId: tx.processed_by || null,
    staffName: staffInfo?.full_name || 'Hệ thống',
    orderId: tx.order_id || tx.serviceOrder?.order_id || null,
    orderStatus: tx.serviceOrder?.status || null,
    ticketId,
    refundSource: ticketId ? 'COMPLAINT' : 'COUNTER',
    cleanReason,
    inventoryHandling,
    reason: rawReason,
    description: tx.description || '',
    notes: tx.notes || '',
    isReversed
  };
}

function formatPaginatedResult(result, page, limit, mapper) {
  const total = Number.parseInt(result?.count || 0, 10);
  const rows = (result?.rows || []).map(mapper);
  return {
    rows,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit))
  };
}

function accumulateSupportRow(summary, req) {
  const typeField = SUPPORT_TYPE_COUNT_FIELD[req.type];
  if (typeField) summary[typeField] += 1;

  const statusField = SUPPORT_STATUS_COUNT_FIELD[req.status];
  if (statusField) summary[statusField] += 1;

  const star = Number.parseInt(req.rating, 10);
  if (Number.isInteger(star) && star >= 1 && star <= 5) {
    summary.totalReviews += 1;
    summary.ratingDistribution[star] += 1;
    return star;
  }
  return 0;
}

function buildSupportSummary(rawRequests, metrics = null) {
  const complaintRefundAmount = metrics
    ? Math.max(0, (metrics.complaintRefundGross || 0) - (metrics.complaintRefundReversal || 0))
    : 0;
  const summary = {
    totalRequests: (rawRequests || []).length,
    machineSupportCount: 0,
    orderDisputeCount: 0,
    feedbackCount: 0,
    pendingCount: 0,
    inProgressCount: 0,
    resolvedCount: 0,
    rejectedCount: 0,
    complaintRefundCount: metrics?.complaintRefundIds?.size || 0,
    complaintRefundAmount,
    cashRefundTotal: metrics?.cashRefundAmount || 0,
    walletRefundTotal: metrics?.walletRefundAmount || 0,
    totalReviews: 0,
    averageRating: '0.0',
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  };

  let ratingSum = 0;
  for (const req of rawRequests || []) {
    ratingSum += accumulateSupportRow(summary, req);
  }

  if (summary.totalReviews > 0) {
    summary.averageRating = (ratingSum / summary.totalReviews).toFixed(1);
  }
  return summary;
}

function formatSupportRequestRow(req) {
  const userInfo = req.member?.userInfo || null;
  return {
    requestId: req.request_id,
    type: req.type,
    status: req.status,
    title: req.title || '',
    description: req.description || '',
    rating: req.rating || null,
    resolutionNote: req.resolution_note || '',
    createdAt: req.created_at,
    memberId: req.member_id,
    memberName: userInfo?.full_name || userInfo?.username || 'Hội viên',
    username: userInfo?.username || '',
    computerName: req.computer?.computer_name || null,
    orderId: req.order_id || req.order?.order_id || null,
    resolverName: req.resolver?.full_name || null
  };
}

function resolveOrderPaymentMethod(order) {
  const txns = Array.isArray(order.transactions) ? order.transactions : [];
  const saleTx = txns.find(
    (tx) =>
      tx.type === TransactionType.INCOME &&
      (tx.category === TransactionCategory.SERVICE_SALE ||
        tx.category === TransactionCategory.COMBO_PURCHASE)
  );
  if (saleTx?.payment_method) return saleTx.payment_method;
  return order.payment_method || PaymentMethodEnum.CASH;
}

function formatServiceOrderRow(order) {
  const userInfo = order.member?.userInfo || null;
  const activeSession = Array.isArray(order.member?.rentalSessions)
    ? order.member.rentalSessions[0]
    : null;
  const items = (order.orderItems || []).map((item) => {
    const rawTrack = item.serviceItem?.track_inventory;
    const hasRaw = rawTrack !== undefined && rawTrack !== null;
    return {
      serviceItemId: item.service_item_id || null,
      itemName: item.item_name || item.serviceItem?.name || 'Món không tên',
      quantity: Number.parseInt(item.quantity || 0, 10),
      price: Number.parseFloat(item.price || 0),
      isComboItem: Boolean(Number(item.is_combo_item || 0)),
      trackInventory: hasRaw ? Boolean(Number(rawTrack)) : true
    };
  });

  const itemTexts = items.map((i) => `${i.quantity} ${i.itemName}`);
  const comboName = order.comboPackage?.name || null;
  const summaryParts = comboName ? [comboName, ...itemTexts] : itemTexts;

  return {
    orderId: order.order_id,
    orderCode: `#${order.order_id}`,
    createdAt: order.created_at,
    status: order.status,
    paymentStatus: order.payment_status,
    paymentMethod: resolveOrderPaymentMethod(order),
    totalAmount: Number.parseFloat(order.total_amount || 0),
    memberId: order.used_by || null,
    memberName: userInfo?.full_name || userInfo?.username || 'Hội viên',
    username: userInfo?.username || '',
    computerName: activeSession?.computer?.computer_name || null,
    staffName: order.processedBy?.full_name || 'Hệ thống',
    comboName,
    items,
    itemsSummary: summaryParts.join(' + ') || '—'
  };
}

function buildRevenueTabSection({
  categoryBreakdown,
  revenuePaginated,
  serviceOrdersPaginated,
  comboOrdersPaginated = null,
  page,
  ordersPage,
  comboOrdersPage = 1,
  limit,
  soldItems,
  soldCombos = [],
  lowStockItems = []
}) {
  const emptyPaginated = { rows: [], total: 0, page: 1, limit, totalPages: 1 };
  const transactions = revenuePaginated
    ? formatPaginatedResult(revenuePaginated, page, limit, (tx) => formatTransactionRow(tx))
    : emptyPaginated;
  const serviceOrders = serviceOrdersPaginated
    ? formatPaginatedResult(serviceOrdersPaginated, ordersPage, limit, formatServiceOrderRow)
    : emptyPaginated;
  const comboOrders = comboOrdersPaginated
    ? formatPaginatedResult(comboOrdersPaginated, comboOrdersPage, limit, formatServiceOrderRow)
    : emptyPaginated;

  return {
    breakdownByCategory: categoryBreakdown,
    transactions,
    serviceOrders,
    comboOrders,
    soldItems,
    soldCombos,
    lowStockItems
  };
}

function buildRefundSummary(metrics, supportSummary) {
  const complaintRefundCount = supportSummary.complaintRefundCount || 0;
  const complaintRefundAmount = supportSummary.complaintRefundAmount || 0;
  const netRefundAmount = Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount);
  const counterRefundCount = Math.max(0, (metrics.refundCount || 0) - complaintRefundCount);
  const counterRefundAmount = Math.max(0, netRefundAmount - complaintRefundAmount);

  return {
    grossRefundAmount: metrics.grossRefundAmount,
    refundCount: metrics.refundCount,
    cashRefundAmount: metrics.cashRefundAmount,
    vietqrRefundAmount: metrics.vietqrRefundAmount,
    walletRefundAmount: metrics.walletRefundAmount,
    cashRefundTotal: metrics.cashRefundAmount,
    walletRefundTotal: metrics.walletRefundAmount,
    complaintRefundCount,
    complaintRefundAmount,
    counterRefundCount,
    counterRefundAmount,
    reversalAmount: metrics.refundReversalAmount,
    reversalCount: metrics.reversalCount,
    netRefundAmount
  };
}

module.exports = {
  extractTicketId,
  extractRefundHandlingDetails,
  formatTransactionRow,
  formatPaginatedResult,
  buildSupportSummary,
  formatSupportRequestRow,
  resolveOrderPaymentMethod,
  formatServiceOrderRow,
  buildRevenueTabSection,
  buildRefundSummary
};