const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  ComputerStatus
} = require('../../constants/enums');
const {
  HOURLY_SLOTS,
  formatDateVN,
  formatFullDateVN,
  buildEmptyHourlyMap,
  buildEmptyDateMap,
  resolveChartBucket
} = require('./reportDateHelper');

const REVENUE_CATEGORY_SET = new Set([
  TransactionCategory.MEMBER_TOPUP,
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE,
  TransactionCategory.MEMBER_WITHDRAW,
  TransactionCategory.REFUND,
  TransactionCategory.REFUND_REVERSAL
]);

const VALID_PAYMENT_METHODS = new Set([
  PaymentMethodEnum.CASH,
  PaymentMethodEnum.VIETQR,
  PaymentMethodEnum.WALLET
]);

function createInitialMetrics() {
  return {
    totalTopupRevenue: 0,
    cashTopupRevenue: 0,
    vietqrTopupRevenue: 0,
    cashInflowCash: 0,
    cashInflowVietqr: 0,
    directServiceRevenue: 0,
    cashServiceRevenue: 0,
    vietqrServiceRevenue: 0,
    walletServiceRevenue: 0,
    walletComboRevenue: 0,
    grossRefundAmount: 0,
    cashRefundAmount: 0,
    vietqrRefundAmount: 0,
    walletRefundAmount: 0,
    refundCount: 0,
    refundReversalAmount: 0,
    cashReversalAmount: 0,
    vietqrReversalAmount: 0,
    walletReversalAmount: 0,
    reversalCount: 0,
    complaintRefundGross: 0,
    complaintRefundReversal: 0,
    complaintRefundIds: new Set(),
    memberWithdrawAmount: 0,
    cashWithdrawAmount: 0,
    vietqrWithdrawAmount: 0,
    bonusIssuedTotal: 0,
    bonusRevokedTotal: 0,
    bonusIssuedCount: 0,
    bonusRevokedCount: 0
  };
}

function isBonusTransaction(row) {
  if (
    row.category === TransactionCategory.BONUS_TOPUP ||
    row.category === TransactionCategory.BONUS_WITHDRAW
  ) {
    return true;
  }
  if (row.category !== TransactionCategory.OTHER) {
    return false;
  }
  const text = `${row.description || ''} ${row.notes || ''}`.toLowerCase();
  return text.includes('bonus') || text.includes('miễn phí') || text.includes('khuyến mãi');
}

function isDirectPayment(method) {
  return method === PaymentMethodEnum.CASH || method === PaymentMethodEnum.VIETQR;
}

function recordDirectInflowMethod(metrics, pmMap, method, amount) {
  if (method === PaymentMethodEnum.CASH) {
    metrics.cashInflowCash += amount;
    pmMap.set(PaymentMethodEnum.CASH, (pmMap.get(PaymentMethodEnum.CASH) || 0) + amount);
    return;
  }
  if (method === PaymentMethodEnum.VIETQR) {
    metrics.cashInflowVietqr += amount;
    pmMap.set(PaymentMethodEnum.VIETQR, (pmMap.get(PaymentMethodEnum.VIETQR) || 0) + amount);
  }
}

function recordGoodsComboMethod(goodsComboPmMap, method, amount) {
  if (!VALID_PAYMENT_METHODS.has(method)) return;
  goodsComboPmMap.set(method, (goodsComboPmMap.get(method) || 0) + amount);
}

function accumulateServiceSale(metrics, dayBucket, pmMap, goodsComboPmMap, method, amount) {
  recordGoodsComboMethod(goodsComboPmMap, method, amount);
  if (isDirectPayment(method)) {
    metrics.directServiceRevenue += amount;
    addByPaymentMethod(metrics, method, amount, { cash: 'cashServiceRevenue', vietqr: 'vietqrServiceRevenue' });
    if (dayBucket) dayBucket.serviceRevenue += amount;
    recordDirectInflowMethod(metrics, pmMap, method, amount);
    return;
  }
  if (method === PaymentMethodEnum.WALLET) {
    metrics.walletServiceRevenue += amount;
    if (dayBucket) dayBucket.walletServiceRevenue += amount;
  }
}

// Gói Combo chỉ thanh toán bằng Ví hội viên (WALLET)
function accumulateComboSale(metrics, dayBucket, goodsComboPmMap, amount) {
  recordGoodsComboMethod(goodsComboPmMap, PaymentMethodEnum.WALLET, amount);
  metrics.walletComboRevenue += amount;
  if (dayBucket) dayBucket.walletComboRevenue += amount;
}

function accumulateSalesAndTopup(metrics, dayBucket, pmMap, goodsComboPmMap, row, amount) {
  if (row.type !== TransactionType.INCOME) return;

  if (row.category === TransactionCategory.MEMBER_TOPUP) {
    metrics.totalTopupRevenue += amount;
    addByPaymentMethod(metrics, row.payment_method, amount, { cash: 'cashTopupRevenue', vietqr: 'vietqrTopupRevenue' });
    if (dayBucket) dayBucket.topupRevenue += amount;
    recordDirectInflowMethod(metrics, pmMap, row.payment_method, amount);
    return;
  }

  if (row.category === TransactionCategory.SERVICE_SALE) {
    accumulateServiceSale(metrics, dayBucket, pmMap, goodsComboPmMap, row.payment_method, amount);
    return;
  }

  if (row.category === TransactionCategory.COMBO_PURCHASE) {
    accumulateComboSale(metrics, dayBucket, goodsComboPmMap, amount);
  }
}

function addByPaymentMethod(metrics, method, amount, fields) {
  if (method === PaymentMethodEnum.CASH && fields.cash) {
    metrics[fields.cash] += amount;
    return;
  }
  if (method === PaymentMethodEnum.VIETQR && fields.vietqr) {
    metrics[fields.vietqr] += amount;
    return;
  }
  if (method === PaymentMethodEnum.WALLET && fields.wallet) {
    metrics[fields.wallet] += amount;
  }
}

function hasComplaintTag(row) {
  const text = `${row.notes || ''} ${row.description || ''}`.toLowerCase();
  return text.includes('[phiếu #');
}

function extractReversedOriginId(txnCode) {
  const match = /^REV-(\d+)$/i.exec(String(txnCode || '').trim());
  return match ? Number.parseInt(match[1], 10) : null;
}

function accumulateRefundAndWithdraw(metrics, row, amount) {
  if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.REFUND) {
    metrics.grossRefundAmount += amount;
    metrics.refundCount += 1;
    addByPaymentMethod(metrics, row.payment_method, amount, {
      cash: 'cashRefundAmount',
      vietqr: 'vietqrRefundAmount',
      wallet: 'walletRefundAmount'
    });
    if (hasComplaintTag(row)) {
      metrics.complaintRefundGross += amount;
      if (row.transaction_id) {
        metrics.complaintRefundIds.add(Number(row.transaction_id));
      }
    }
    return;
  }

  if (row.type === TransactionType.INCOME && row.category === TransactionCategory.REFUND_REVERSAL) {
    metrics.refundReversalAmount += amount;
    metrics.reversalCount += 1;
    addByPaymentMethod(metrics, row.payment_method, amount, {
      cash: 'cashReversalAmount',
      vietqr: 'vietqrReversalAmount',
      wallet: 'walletReversalAmount'
    });
    const originId = extractReversedOriginId(row.txn_code);
    if ((originId && metrics.complaintRefundIds.has(originId)) || hasComplaintTag(row)) {
      metrics.complaintRefundReversal += amount;
    }
    return;
  }

  if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.MEMBER_WITHDRAW) {
    metrics.memberWithdrawAmount += amount;
    addByPaymentMethod(metrics, row.payment_method, amount, {
      cash: 'cashWithdrawAmount',
      vietqr: 'vietqrWithdrawAmount'
    });
  }
}

function accumulateCategoryBreakdown(categoryMap, row, amount) {
  if (!REVENUE_CATEGORY_SET.has(row.category)) return;

  const key = row.category;
  if (!categoryMap.has(key)) {
    categoryMap.set(key, {
      category: key,
      count: 0,
      cashAmount: 0,
      vietqrAmount: 0,
      walletAmount: 0,
      totalAmount: 0
    });
  }
  const entry = categoryMap.get(key);
  entry.count += 1;
  entry.totalAmount += amount;
  if (row.payment_method === PaymentMethodEnum.CASH) entry.cashAmount += amount;
  else if (row.payment_method === PaymentMethodEnum.VIETQR) entry.vietqrAmount += amount;
  else if (row.payment_method === PaymentMethodEnum.WALLET) entry.walletAmount += amount;
}

function accumulateBonusTransaction(metrics, type, amount) {
  if (type === TransactionType.INCOME) {
    metrics.bonusIssuedTotal += amount;
    metrics.bonusIssuedCount += 1;
  } else if (type === TransactionType.EXPENSE) {
    metrics.bonusRevokedTotal += amount;
    metrics.bonusRevokedCount += 1;
  }
}

function aggregateTransactions(rawTxns, startDate, parsedDays) {
  const isHourly = parsedDays === 1;
  const dateText = formatDateVN(startDate);
  const bucketMap = isHourly
    ? buildEmptyHourlyMap(dateText)
    : buildEmptyDateMap(startDate, parsedDays);
  const metrics = createInitialMetrics();
  const pmMap = new Map();
  const goodsComboPmMap = new Map();
  const categoryMap = new Map();

  for (const row of rawTxns || []) {
    const amount = Number.parseFloat(row.amount || 0);
    if (Number.isNaN(amount) || amount <= 0) continue;

    if (isBonusTransaction(row)) {
      accumulateBonusTransaction(metrics, row.type, amount);
      continue;
    }

    const bucket = resolveChartBucket(bucketMap, row.created_at, isHourly);
    accumulateSalesAndTopup(metrics, bucket, pmMap, goodsComboPmMap, row, amount);
    accumulateRefundAndWithdraw(metrics, row, amount);
    accumulateCategoryBreakdown(categoryMap, row, amount);
  }

  const chartData = Object.values(bucketMap).map((item) => ({
    ...item,
    totalRevenue: item.topupRevenue + item.serviceRevenue,
    totalWalletConsumption:
      item.sessionWalletRevenue + item.walletServiceRevenue + item.walletComboRevenue
  }));

  const rawCategories = Array.from(categoryMap.values());
  const totalCategoryAmount = rawCategories.reduce((sum, item) => sum + item.totalAmount, 0);
  const categoryBreakdown = rawCategories.map((item) => ({
    ...item,
    revenueSharePercent:
      totalCategoryAmount > 0 ? Number(((item.totalAmount / totalCategoryAmount) * 100).toFixed(1)) : 0
  }));

  return {
    metrics,
    chartData,
    chartGranularity: isHourly ? 'hourly' : 'daily',
    pmMap,
    goodsComboPmMap,
    categoryBreakdown
  };
}

function mergeSoldOrderItemRow(itemMap, row) {
  const key = row.service_item_id ? `id:${row.service_item_id}` : `name:${row.item_name || 'unknown'}`;
  const qty = Number.parseInt(row.quantity || 0, 10);
  const refundedQty = Number.parseInt(row.refunded_quantity || 0, 10);
  const restockedQty = Number.parseInt(row.restocked_quantity || 0, 10);
  const unitPrice = Number.parseFloat(row.price || 0);
  const isCombo = Boolean(Number(row.is_combo_item || 0));
  const rawTrack = row.serviceItem?.track_inventory;
  const hasRawTrack = rawTrack !== undefined && rawTrack !== null;
  const trackInventory = hasRawTrack ? Boolean(Number(rawTrack)) : true;
  const categoryName = row.serviceItem?.ServiceCategory?.name || 'Chưa phân loại';

  const catalogPrice = Number.parseFloat(row.serviceItem?.price || 0);
  const resolvedUnitPrice = !isCombo && unitPrice > 0 ? unitPrice : catalogPrice;

  if (!itemMap.has(key)) {
    itemMap.set(key, {
      itemId: row.service_item_id || null,
      name: row.item_name || 'Món không tên',
      categoryName,
      trackInventory,
      unitPrice: resolvedUnitPrice,
      grossQuantity: 0,
      comboIncludedQuantity: 0,
      refundedQuantity: 0,
      restockedQuantity: 0,
      grossRevenue: 0,
      estimatedRefundValue: 0
    });
  }

  const acc = itemMap.get(key);
  if (acc.unitPrice <= 0 && resolvedUnitPrice > 0) {
    acc.unitPrice = resolvedUnitPrice;
  }
  acc.grossQuantity += qty;
  if (isCombo) acc.comboIncludedQuantity += qty;
  acc.refundedQuantity += refundedQty;
  acc.restockedQuantity += restockedQty;
  if (!isCombo) {
    acc.grossRevenue += qty * unitPrice;
    acc.estimatedRefundValue += refundedQty * unitPrice;
  }
}

function aggregateSoldItems(rawOrderItems) {
  const itemMap = new Map();
  for (const row of rawOrderItems || []) {
    mergeSoldOrderItemRow(itemMap, row);
  }

  const mapped = Array.from(itemMap.values()).map((item) => {
    const netSoldQuantity = Math.max(0, item.grossQuantity - item.refundedQuantity);
    const discardedQuantity = item.trackInventory
      ? Math.max(0, item.refundedQuantity - item.restockedQuantity)
      : 0;
    const netRevenue = Math.max(0, item.grossRevenue - item.estimatedRefundValue);
    const refundRatePercent =
      item.grossQuantity > 0
        ? Number(((item.refundedQuantity / item.grossQuantity) * 100).toFixed(1))
        : 0;

    return {
      ...item,
      netSoldQuantity,
      discardedQuantity,
      netRevenue,
      refundRatePercent,
      totalSold: netSoldQuantity,
      revenue: netRevenue
    };
  });

  const totalNetRevenue = mapped.reduce((sum, item) => sum + item.netRevenue, 0);
  return mapped
    .map((item) => ({
      ...item,
      revenueSharePercent:
        totalNetRevenue > 0 ? Number(((item.netRevenue / totalNetRevenue) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.netRevenue - a.netRevenue || b.netSoldQuantity - a.netSoldQuantity);
}

function formatLowStockItems(rawItems = []) {
  return (rawItems || []).map((item) => {
    const stockQuantity = Number.parseInt(item.stock_quantity || 0, 10);
    return {
      itemId: item.service_item_id,
      name: item.name || 'Món không tên',
      categoryName: item.ServiceCategory?.name || 'Chưa phân loại',
      price: Number.parseFloat(item.price || 0),
      stockQuantity,
      severity: stockQuantity <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'
    };
  });
}

function formatComboDuration(rawMinutes) {
  const minutes = Number.parseInt(rawMinutes || 0, 10);
  if (Number.isNaN(minutes) || minutes <= 0) return '';
  if (minutes < 60) return `${minutes} phút chơi`;
  const hours = minutes % 60 === 0 ? minutes / 60 : Number((minutes / 60).toFixed(1));
  return `${hours} giờ chơi`;
}

function formatComboContents(comboPackage) {
  if (!comboPackage) return '—';
  const parts = [];
  const durationText = formatComboDuration(comboPackage.duration_minutes);
  if (durationText) parts.push(durationText);

  const items = Array.isArray(comboPackage.comboItems) ? comboPackage.comboItems : [];
  for (const item of items) {
    const qty = Number.parseInt(item.quantity || 1, 10) || 1;
    const itemName = item.serviceItem?.name || `Món #${item.service_item_id || ''}`;
    parts.push(`${qty} ${itemName.trim()}`);
  }
  return parts.join(' + ') || '—';
}

function aggregateSoldCombos(rawComboOrders = []) {
  const comboMap = new Map();

  for (const order of rawComboOrders || []) {
    const comboId = order.combo_id || order.comboPackage?.combo_id || null;
    const name = order.comboPackage?.name || `Gói Combo #${comboId || order.order_id}`;
    const key = comboId ? `combo-${comboId}` : `combo-name-${name}`;
    const amount = Number.parseFloat(order.total_amount || order.comboPackage?.price || 0);
    const unitPrice = Number.parseFloat(order.comboPackage?.price || amount || 0);

    if (!comboMap.has(key)) {
      comboMap.set(key, {
        comboId,
        name,
        packageContents: formatComboContents(order.comboPackage),
        unitPrice,
        soldCount: 0,
        walletCount: 0,
        walletRevenue: 0,
        totalRevenue: 0
      });
    }

    const acc = comboMap.get(key);
    acc.soldCount += 1;
    acc.walletCount += 1;
    acc.walletRevenue += amount;
    acc.totalRevenue += amount;
  }

  const list = Array.from(comboMap.values());
  const grandTotal = list.reduce((sum, item) => sum + item.totalRevenue, 0);
  return list
    .map((item) => ({
      ...item,
      revenueSharePercent:
        grandTotal > 0 ? Number(((item.totalRevenue / grandTotal) * 100).toFixed(1)) : 0
    }))
    .sort((a, b) => b.totalRevenue - a.totalRevenue || b.soldCount - a.soldCount);
}

function buildSummaryObject(metrics, rangeInfo, pendingSupportRequests = 0) {
  const cashInflow = metrics.totalTopupRevenue + metrics.directServiceRevenue;
  const netCashInDrawer =
    metrics.cashInflowCash +
    metrics.cashReversalAmount -
    metrics.cashRefundAmount -
    metrics.cashWithdrawAmount;
  const netVietqrFlow =
    metrics.cashInflowVietqr +
    metrics.vietqrReversalAmount -
    metrics.vietqrRefundAmount -
    metrics.vietqrWithdrawAmount;
  const netCashFlow = netCashInDrawer + netVietqrFlow;
  const rawCashOutflow =
    metrics.cashRefundAmount +
    metrics.vietqrRefundAmount +
    metrics.cashWithdrawAmount +
    metrics.vietqrWithdrawAmount -
    (metrics.cashReversalAmount + metrics.vietqrReversalAmount);
  const totalCashOutflow = Math.max(0, rawCashOutflow);

  const totalServiceSales = metrics.directServiceRevenue + metrics.walletServiceRevenue;
  const totalComboSales = metrics.walletComboRevenue;
  const netRefundAmount = Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount);
  const netServiceRevenue = Math.max(0, totalServiceSales - netRefundAmount);
  const netBonusChange = metrics.bonusIssuedTotal - metrics.bonusRevokedTotal;

  return {
    cashInflow,
    totalRevenue: cashInflow,
    totalCashOutflow,
    cashCollected: metrics.cashInflowCash,
    cashInflowCash: metrics.cashInflowCash,
    vietqrCollected: metrics.cashInflowVietqr,
    cashInflowVietqr: metrics.cashInflowVietqr,
    totalTopupRevenue: metrics.totalTopupRevenue,
    cashTopupRevenue: metrics.cashTopupRevenue,
    vietqrTopupRevenue: metrics.vietqrTopupRevenue,
    directServiceRevenue: metrics.directServiceRevenue,
    cashServiceRevenue: metrics.cashServiceRevenue,
    vietqrServiceRevenue: metrics.vietqrServiceRevenue,
    totalServiceRevenue: metrics.directServiceRevenue,
    cashRefunded: metrics.cashRefundAmount,
    cashRefundAmount: metrics.cashRefundAmount,
    vietqrRefunded: metrics.vietqrRefundAmount,
    vietqrRefundAmount: metrics.vietqrRefundAmount,
    cashReversalAmount: metrics.cashReversalAmount,
    vietqrReversalAmount: metrics.vietqrReversalAmount,
    cashWithdrawn: metrics.cashWithdrawAmount,
    cashWithdrawAmount: metrics.cashWithdrawAmount,
    vietqrWithdrawn: metrics.vietqrWithdrawAmount,
    vietqrWithdrawAmount: metrics.vietqrWithdrawAmount,
    memberWithdrawAmount: metrics.memberWithdrawAmount,
    netCashInDrawer,
    netVietqrFlow,
    netCashFlow,
    netRevenue: netCashFlow,
    walletServiceRevenue: metrics.walletServiceRevenue,
    walletComboRevenue: metrics.walletComboRevenue,
    totalServiceSales,
    totalComboSales,
    grossRefundAmount: metrics.grossRefundAmount,
    walletRefundAmount: metrics.walletRefundAmount,
    refundReversalAmount: metrics.refundReversalAmount,
    walletReversalAmount: metrics.walletReversalAmount,
    netRefundAmount,
    totalRefundAmount: netRefundAmount,
    refundCount: metrics.refundCount,
    reversalCount: metrics.reversalCount,
    netServiceRevenue,
    bonusIssuedTotal: metrics.bonusIssuedTotal,
    bonusRevokedTotal: metrics.bonusRevokedTotal,
    netBonusChange,
    bonusIssuedCount: metrics.bonusIssuedCount,
    bonusRevokedCount: metrics.bonusRevokedCount,
    pendingSupportRequests,
    days: rangeInfo.parsedDays,
    startDate: rangeInfo.startDateText,
    endDate: rangeInfo.endDateText,
    startDateTime: rangeInfo.startDateTimeText,
    endDateTime: rangeInfo.endDateTimeText
  };
}

function calculateChangePercent(currentValue, previousValue) {
  const prev = Number.parseFloat(previousValue || 0);
  const curr = Number.parseFloat(currentValue || 0);
  if (!Number.isFinite(prev) || prev === 0) {
    return null;
  }
  return Number((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
}

function buildPeriodComparison(currentSummary, prevRangeInfo, prevSummary) {
  const keys = [
    'cashInflow',
    'totalCashOutflow',
    'netCashInDrawer',
    'netVietqrFlow',
    'netCashFlow',
    'netServiceRevenue',
    'totalComboSales',
    'netRefundAmount',
    'netBonusChange'
  ];
  const previous = {};
  const changePercent = {};
  for (const key of keys) {
    previous[key] = prevSummary[key] || 0;
    changePercent[key] = calculateChangePercent(currentSummary[key], prevSummary[key]);
  }
  const previousStartDate = formatFullDateVN(prevRangeInfo.startDate);
  const previousEndDate = formatFullDateVN(prevRangeInfo.endDate);
  return {
    comparisonLabel: prevRangeInfo.comparisonLabel || 'So với kỳ liền trước',
    previousStartDate,
    previousEndDate,
    previousPeriod: {
      startDate: prevRangeInfo.startDateText,
      endDate: prevRangeInfo.endDateText,
      displayStartDate: previousStartDate,
      displayEndDate: previousEndDate,
      startDateTime: prevRangeInfo.startDateTimeText,
      endDateTime: prevRangeInfo.endDateTimeText
    },
    previous,
    changePercent
  };
}

function isRemoteRentalSession(session) {
  if (Array.isArray(session.remotePairings) && session.remotePairings.length > 0) {
    return true;
  }
  return session.status === 'ACTIVE' && session.computer?.status === ComputerStatus.REMOTE;
}

function resolveSessionEndMs(session, endDateMs, nowMs) {
  if (session.ended_at) {
    const ended = new Date(session.ended_at).getTime();
    if (!Number.isNaN(ended)) return Math.min(ended, endDateMs);
  }
  if (session.status === 'ACTIVE') {
    return Math.min(nowMs, endDateMs);
  }
  if (session.last_billed_at) {
    const billed = new Date(session.last_billed_at).getTime();
    if (!Number.isNaN(billed)) return Math.min(billed, endDateMs);
  }
  return Math.min(nowMs, endDateMs);
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const FOUR_HOURS_MS = 4 * ONE_HOUR_MS;

function createEmptyHourlySessionBuckets() {
  return HOURLY_SLOTS.map((slot) => ({
    slotKey: slot.key,
    label: slot.label,
    rawLocalHours: 0,
    rawRemoteHours: 0,
    localSessions: 0,
    remoteSessions: 0
  }));
}

function resolveClippedSessionBounds(session, startDateMs, endDateMs, nowMs) {
  if (!session.started_at) return null;
  const startedMs = new Date(session.started_at).getTime();
  if (Number.isNaN(startedMs)) return null;
  const clippedStart = Math.max(startedMs, startDateMs);
  const clippedEnd = resolveSessionEndMs(session, endDateMs, nowMs);
  if (clippedEnd <= clippedStart) return null;
  return {
    clippedStart,
    clippedEnd,
    durationHours: (clippedEnd - clippedStart) / ONE_HOUR_MS
  };
}

function distributeSessionAcrossHourlySlots(hourlyBuckets, clippedStart, clippedEnd, isRemote) {
  const vnStart = clippedStart + VN_OFFSET_MS;
  const vnEnd = clippedEnd + VN_OFFSET_MS;
  const startBlock = Math.floor(vnStart / FOUR_HOURS_MS);
  const startSlotIdx = ((startBlock % 6) + 6) % 6;

  if (isRemote) {
    hourlyBuckets[startSlotIdx].remoteSessions += 1;
  } else {
    hourlyBuckets[startSlotIdx].localSessions += 1;
  }

  let cursor = vnStart;
  while (cursor < vnEnd) {
    const blockIdx = Math.floor(cursor / FOUR_HOURS_MS);
    const slotIdx = ((blockIdx % 6) + 6) % 6;
    const nextBoundary = (blockIdx + 1) * FOUR_HOURS_MS;
    const segmentEnd = Math.min(vnEnd, nextBoundary);
    const segmentHours = (segmentEnd - cursor) / ONE_HOUR_MS;

    if (isRemote) {
      hourlyBuckets[slotIdx].rawRemoteHours += segmentHours;
    } else {
      hourlyBuckets[slotIdx].rawLocalHours += segmentHours;
    }
    cursor = segmentEnd;
  }
}

function formatHourlySessionBuckets(hourlyBuckets) {
  return hourlyBuckets.map((slot) => ({
    slotKey: slot.slotKey,
    label: slot.label,
    localHours: Number(slot.rawLocalHours.toFixed(1)),
    remoteHours: Number(slot.rawRemoteHours.toFixed(1)),
    totalHours: Number((slot.rawLocalHours + slot.rawRemoteHours).toFixed(1)),
    localSessions: slot.localSessions,
    remoteSessions: slot.remoteSessions
  }));
}

function resolveSessionTimestampMs(session) {
  const rawTs = session.ended_at || session.last_billed_at || session.started_at;
  if (!rawTs) return null;
  const ms = new Date(rawTs).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function accumulateSessionToBucket(bucketMap, session, startMs, endMs, isHourly) {
  const amount = Number.parseFloat(session.total_amount || 0);
  if (Number.isNaN(amount) || amount <= 0) return;

  const tsMs = resolveSessionTimestampMs(session);
  if (tsMs === null || tsMs < startMs || tsMs > endMs) return;

  const bucket = resolveChartBucket(bucketMap, tsMs, isHourly);
  if (bucket) {
    bucket.sessionWalletRevenue = Math.round((bucket.sessionWalletRevenue + amount) * 100) / 100;
  }
}

// Gộp tiền sử dụng máy (RentalSession.total_amount) vào chartData theo ngày hoặc 6 khung giờ VN
function mergeSessionWalletRevenueIntoChart(
  chartData = [],
  sessions = [],
  startDate,
  endDate,
  chartGranularity = 'daily'
) {
  const isHourly = chartGranularity === 'hourly';
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const bucketMap = {};
  const cloned = (chartData || []).map((item) => {
    const copy = { ...item };
    bucketMap[isHourly ? copy.bucketKey : copy.date] = copy;
    return copy;
  });

  for (const session of sessions || []) {
    accumulateSessionToBucket(bucketMap, session, startMs, endMs, isHourly);
  }

  return cloned.map((item) => ({
    ...item,
    totalWalletConsumption:
      Math.round((item.sessionWalletRevenue + item.walletServiceRevenue + item.walletComboRevenue) * 100) / 100
  }));
}

function aggregateSessionBreakdown(sessions = [], startDate, endDate, now = new Date()) {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();
  const nowMs = now.getTime();
  const acc = {
    local: { sessionCount: 0, rawHours: 0, revenue: 0 },
    remote: { sessionCount: 0, rawHours: 0, revenue: 0 }
  };
  const hourlyBuckets = createEmptyHourlySessionBuckets();

  for (const session of sessions || []) {
    const isRemote = isRemoteRentalSession(session);
    const bucket = isRemote ? acc.remote : acc.local;
    bucket.sessionCount += 1;
    bucket.revenue += Number.parseFloat(session.total_amount || 0);

    const bounds = resolveClippedSessionBounds(session, startMs, endMs, nowMs);
    if (bounds) {
      bucket.rawHours += bounds.durationHours;
      distributeSessionAcrossHourlySlots(hourlyBuckets, bounds.clippedStart, bounds.clippedEnd, isRemote);
    }
  }

  const totalRawHours = acc.local.rawHours + acc.remote.rawHours;
  const totalRevenue = acc.local.revenue + acc.remote.revenue;
  const formatBucket = (bucket) => ({
    sessionCount: bucket.sessionCount,
    totalHours: Number(bucket.rawHours.toFixed(1)),
    hoursSharePercent:
      totalRawHours > 0 ? Number(((bucket.rawHours / totalRawHours) * 100).toFixed(1)) : 0,
    revenue: Math.round(bucket.revenue * 100) / 100,
    revenueSharePercent:
      totalRevenue > 0 ? Number(((bucket.revenue / totalRevenue) * 100).toFixed(1)) : 0
  });

  return {
    totalSessions: acc.local.sessionCount + acc.remote.sessionCount,
    totalHours: Number(totalRawHours.toFixed(1)),
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    local: formatBucket(acc.local),
    remote: formatBucket(acc.remote),
    hourlyBreakdown: formatHourlySessionBuckets(hourlyBuckets)
  };
}

function formatPaymentMethods(pmMap) {
  const entries = Array.from((pmMap || new Map()).entries())
    .map(([method, total]) => ({ method, total }))
    .sort((a, b) => b.total - a.total);

  const grandTotal = entries.reduce((sum, item) => sum + item.total, 0);
  return entries.map((item) => ({
    method: item.method,
    total: item.total,
    percentage: grandTotal > 0 ? Number(((item.total / grandTotal) * 100).toFixed(1)) : 0
  }));
}

function buildWalletSummaries(metrics) {
  const totalWalletSpent = metrics.walletServiceRevenue + metrics.walletComboRevenue;
  const netWalletFlow =
    metrics.totalTopupRevenue +
    metrics.walletRefundAmount -
    (metrics.memberWithdrawAmount + totalWalletSpent + metrics.walletReversalAmount);

  return {
    realSummary: {
      totalTopup: metrics.totalTopupRevenue,
      totalWithdraw: metrics.memberWithdrawAmount,
      totalWalletSpent,
      totalWalletRefund: metrics.walletRefundAmount,
      totalWalletReversal: metrics.walletReversalAmount,
      netWalletFlow
    },
    bonusSummary: {
      totalBonusIssued: metrics.bonusIssuedTotal,
      totalBonusRevoked: metrics.bonusRevokedTotal,
      netBonusChange: metrics.bonusIssuedTotal - metrics.bonusRevokedTotal,
      issuedCount: metrics.bonusIssuedCount,
      revokedCount: metrics.bonusRevokedCount
    }
  };
}

function formatTopMembers(topMemberRows = []) {
  return (topMemberRows || []).map((row) => ({
    memberId: row.memberId,
    name: row.name || 'Hội viên',
    username: row.username || '',
    totalTopup: Number.parseFloat(row.totalTopup || 0)
  }));
}

function formatTopSpendingMembers(topSpendingRows = []) {
  return (topSpendingRows || []).map((row) => ({
    memberId: row.memberId,
    name: row.name || 'Hội viên',
    username: row.username || '',
    serviceSpend: Number.parseFloat(row.serviceSpend || 0),
    comboSpend: Number.parseFloat(row.comboSpend || 0),
    sessionSpend: Number.parseFloat(row.sessionSpend || 0),
    netRefundDeducted: Number.parseFloat(row.netRefundDeducted || 0),
    totalSpend: Number.parseFloat(row.totalSpend || 0)
  }));
}

module.exports = {
  REVENUE_CATEGORY_SET,
  aggregateTransactions,
  aggregateSoldItems,
  formatLowStockItems,
  formatComboContents,
  aggregateSoldCombos,
  buildSummaryObject,
  buildPeriodComparison,
  mergeSessionWalletRevenueIntoChart,
  aggregateSessionBreakdown,
  formatPaymentMethods,
  buildWalletSummaries,
  formatTopMembers,
  formatTopSpendingMembers
};