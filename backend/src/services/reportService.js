const reportRepository = require('../repositories/reportRepository');
const supportService = require('./supportService');
const { buildRevenueWorkbook, parseExcelSections } = require('./reportExcelBuilder');
const { ValidationError } = require('../utils/errors');
const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  SupportRequestType,
  SupportRequestStatus
} = require('../constants/enums');

const DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
const ALLOWED_TABS = new Set(['overview', 'revenue', 'wallets', 'operations', 'all']);
const EXCEL_EXPORT_ROW_LIMIT = 2000;

const REVENUE_CATEGORY_SET = new Set([
  TransactionCategory.MEMBER_TOPUP,
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE,
  TransactionCategory.MEMBER_WITHDRAW,
  TransactionCategory.REFUND,
  TransactionCategory.REFUND_REVERSAL
]);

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

class ReportService {
  constructor(repository = reportRepository, supportSvc = supportService) {
    this.repository = repository;
    this.supportService = supportSvc;
  }

  formatDateVN(date) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
  }

  formatDateTimeVN(date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(date);

    const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
    return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
  }

  formatDisplayDateVN(date) {
    const parts = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit'
    }).formatToParts(date);
    const day = parts.find((p) => p.type === 'day')?.value || '';
    const month = parts.find((p) => p.type === 'month')?.value || '';
    return `${day}/${month}`;
  }

  _parsePositiveInt(rawValue, fallback, maxVal = 10000) {
    const parsed = Number.parseInt(rawValue, 10);
    if (Number.isNaN(parsed) || parsed <= 0) return fallback;
    return Math.min(parsed, maxVal);
  }

  _parseSingleDateTimeVN(rawText, isEnd) {
    const clean = String(rawText).trim();
    if (!DATE_INPUT_REGEX.test(clean)) {
      throw new ValidationError(
        'Định dạng thời gian không hợp lệ. Vui lòng dùng YYYY-MM-DD hoặc YYYY-MM-DDTHH:mm:ss.'
      );
    }

    const datePart = clean.slice(0, 10);
    const timePart = clean.length > 10 ? clean.slice(11) : '';
    let normalizedTime = isEnd ? '23:59:59.999' : '00:00:00.000';

    if (timePart.length === 5) {
      normalizedTime = isEnd ? `${timePart}:59.999` : `${timePart}:00.000`;
    } else if (timePart.length === 8) {
      normalizedTime = isEnd ? `${timePart}.999` : `${timePart}.000`;
    }

    const parsed = new Date(`${datePart}T${normalizedTime}+07:00`);
    if (Number.isNaN(parsed.getTime()) || this.formatDateVN(parsed) !== datePart) {
      throw new ValidationError('Ngày hoặc giờ bắt đầu/kết thúc không tồn tại trên lịch.');
    }
    return parsed;
  }

  resolveDateRange(days = 7, startDateStr = null, endDateStr = null) {
    const hasStart = Boolean(startDateStr && String(startDateStr).trim());
    const hasEnd = Boolean(endDateStr && String(endDateStr).trim());

    if (hasStart || hasEnd) {
      if (!hasStart || !hasEnd) {
        throw new ValidationError(
          'Vui lòng chọn đầy đủ cả thời điểm bắt đầu (startDate) và kết thúc (endDate).'
        );
      }

      const startDate = this._parseSingleDateTimeVN(startDateStr, false);
      const endDate = this._parseSingleDateTimeVN(endDateStr, true);

      if (startDate > endDate) {
        throw new ValidationError('Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.');
      }

      const startNoon = new Date(`${this.formatDateVN(startDate)}T12:00:00.000+07:00`);
      const endNoon = new Date(`${this.formatDateVN(endDate)}T12:00:00.000+07:00`);
      const parsedDays = Math.round((endNoon - startNoon) / (24 * 60 * 60 * 1000)) + 1;

      if (parsedDays > 366) {
        throw new ValidationError('Khoảng thời gian thống kê tối đa là 366 ngày.');
      }

      return {
        startDate,
        endDate,
        parsedDays,
        startDateText: this.formatDateVN(startDate),
        endDateText: this.formatDateVN(endDate),
        startDateTimeText: this.formatDateTimeVN(startDate),
        endDateTimeText: this.formatDateTimeVN(endDate)
      };
    }

    const parsedDays = Math.min(Math.max(1, Number.parseInt(days, 10) || 7), 365);
    const todayVN = this.formatDateVN(new Date());
    const endDate = new Date(`${todayVN}T23:59:59.999+07:00`);
    const startNoon = new Date(`${todayVN}T12:00:00.000+07:00`);
    startNoon.setDate(startNoon.getDate() - (parsedDays - 1));
    const startText = this.formatDateVN(startNoon);
    const startDate = new Date(`${startText}T00:00:00.000+07:00`);

    return {
      startDate,
      endDate,
      parsedDays,
      startDateText: startText,
      endDateText: todayVN,
      startDateTimeText: this.formatDateTimeVN(startDate),
      endDateTimeText: this.formatDateTimeVN(endDate)
    };
  }

  _buildEmptyDateMap(startDate, parsedDays) {
    const dateMap = {};
    const startNoon = new Date(`${this.formatDateVN(startDate)}T12:00:00.000+07:00`);
    for (let i = 0; i < parsedDays; i += 1) {
      const d = new Date(startNoon.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = this.formatDateVN(d);
      dateMap[dateKey] = {
        date: dateKey,
        displayDate: this.formatDisplayDateVN(d),
        topupRevenue: 0,
        serviceRevenue: 0,
        comboRevenue: 0,
        walletServiceRevenue: 0,
        totalRevenue: 0
      };
    }
    return dateMap;
  }

  _createInitialMetrics() {
    return {
      totalTopupRevenue: 0,
      directServiceRevenue: 0,
      walletServiceRevenue: 0,
      directComboRevenue: 0,
      walletComboRevenue: 0,
      grossRefundAmount: 0,
      cashRefundAmount: 0,
      walletRefundAmount: 0,
      refundCount: 0,
      refundReversalAmount: 0,
      cashReversalAmount: 0,
      walletReversalAmount: 0,
      reversalCount: 0,
      memberWithdrawAmount: 0,
      bonusIssuedTotal: 0,
      bonusRevokedTotal: 0,
      bonusIssuedCount: 0,
      bonusRevokedCount: 0
    };
  }

  _isBonusTransaction(row) {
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

  _isDirectPayment(method) {
    return method === PaymentMethodEnum.CASH || method === PaymentMethodEnum.VIETQR;
  }

  _accumulateSalesAndTopup(metrics, dayBucket, pmMap, row, amount) {
    if (row.type !== TransactionType.INCOME) return;

    if (row.category === TransactionCategory.MEMBER_TOPUP) {
      metrics.totalTopupRevenue += amount;
      if (dayBucket) dayBucket.topupRevenue += amount;
      const methodKey = row.payment_method || 'OTHER';
      pmMap.set(methodKey, (pmMap.get(methodKey) || 0) + amount);
      return;
    }

    if (row.category === TransactionCategory.SERVICE_SALE) {
      if (this._isDirectPayment(row.payment_method)) {
        metrics.directServiceRevenue += amount;
        if (dayBucket) dayBucket.serviceRevenue += amount;
      } else if (row.payment_method === PaymentMethodEnum.WALLET) {
        metrics.walletServiceRevenue += amount;
        if (dayBucket) dayBucket.walletServiceRevenue += amount;
      }
      return;
    }

    if (row.category === TransactionCategory.COMBO_PURCHASE) {
      if (this._isDirectPayment(row.payment_method)) {
        metrics.directComboRevenue += amount;
        if (dayBucket) dayBucket.comboRevenue += amount;
      } else if (row.payment_method === PaymentMethodEnum.WALLET) {
        metrics.walletComboRevenue += amount;
      }
    }
  }

  _accumulateRefundAndWithdraw(metrics, row, amount) {
    if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.REFUND) {
      metrics.grossRefundAmount += amount;
      metrics.refundCount += 1;
      if (row.payment_method === PaymentMethodEnum.WALLET) {
        metrics.walletRefundAmount += amount;
      } else {
        metrics.cashRefundAmount += amount;
      }
      return;
    }

    if (row.type === TransactionType.INCOME && row.category === TransactionCategory.REFUND_REVERSAL) {
      metrics.refundReversalAmount += amount;
      metrics.reversalCount += 1;
      if (row.payment_method === PaymentMethodEnum.WALLET) {
        metrics.walletReversalAmount += amount;
      } else {
        metrics.cashReversalAmount += amount;
      }
      return;
    }

    if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.MEMBER_WITHDRAW) {
      metrics.memberWithdrawAmount += amount;
    }
  }

  _accumulateCategoryBreakdown(categoryMap, row, amount) {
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

  _aggregateTransactions(rawTxns, startDate, parsedDays) {
    const dateMap = this._buildEmptyDateMap(startDate, parsedDays);
    const metrics = this._createInitialMetrics();
    const pmMap = new Map();
    const categoryMap = new Map();

    for (const row of rawTxns || []) {
      const amount = Number.parseFloat(row.amount || 0);
      if (Number.isNaN(amount) || amount <= 0) continue;

      if (this._isBonusTransaction(row)) {
        if (row.type === TransactionType.INCOME) {
          metrics.bonusIssuedTotal += amount;
          metrics.bonusIssuedCount += 1;
        } else if (row.type === TransactionType.EXPENSE) {
          metrics.bonusRevokedTotal += amount;
          metrics.bonusRevokedCount += 1;
        }
        continue;
      }

      const dateKey = this.formatDateVN(new Date(row.created_at));
      const dayBucket = dateMap[dateKey] || null;

      this._accumulateSalesAndTopup(metrics, dayBucket, pmMap, row, amount);
      this._accumulateRefundAndWithdraw(metrics, row, amount);
      this._accumulateCategoryBreakdown(categoryMap, row, amount);
    }

    const chartData = Object.values(dateMap).map((item) => ({
      ...item,
      totalRevenue: item.topupRevenue + item.serviceRevenue + item.comboRevenue
    }));

    return { metrics, chartData, pmMap, categoryBreakdown: Array.from(categoryMap.values()) };
  }

   _mergeSoldOrderItemRow(itemMap, row) {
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

    if (!itemMap.has(key)) {
      itemMap.set(key, {
        itemId: row.service_item_id || null,
        name: row.item_name || 'Món không tên',
        categoryName,
        trackInventory,
        grossQuantity: 0,
        comboIncludedQuantity: 0,
        refundedQuantity: 0,
        restockedQuantity: 0,
        grossRevenue: 0,
        estimatedRefundValue: 0
      });
    }

    const acc = itemMap.get(key);
    acc.grossQuantity += qty;
    if (isCombo) acc.comboIncludedQuantity += qty;
    acc.refundedQuantity += refundedQty;
    acc.restockedQuantity += restockedQty;
    if (!isCombo) {
      acc.grossRevenue += qty * unitPrice;
      acc.estimatedRefundValue += refundedQty * unitPrice;
    }
  }

  _aggregateSoldItems(rawOrderItems) {
    const itemMap = new Map();
    for (const row of rawOrderItems || []) {
      this._mergeSoldOrderItemRow(itemMap, row);
    }

    return Array.from(itemMap.values())
      .map((item) => {
        const netSoldQuantity = Math.max(0, item.grossQuantity - item.refundedQuantity);
        const discardedQuantity = item.trackInventory
          ? Math.max(0, item.refundedQuantity - item.restockedQuantity)
          : 0;
        const netRevenue = Math.max(0, item.grossRevenue - item.estimatedRefundValue);

        return {
          ...item,
          netSoldQuantity,
          discardedQuantity,
          netRevenue,
          totalSold: netSoldQuantity,
          revenue: netRevenue
        };
      })
      .sort((a, b) => b.netRevenue - a.netRevenue || b.netSoldQuantity - a.netSoldQuantity);
  }

  _buildSummaryObject(metrics, rangeInfo, pendingSupportRequests) {
    const cashInflow =
      metrics.totalTopupRevenue + metrics.directServiceRevenue + metrics.directComboRevenue;
    const netCashFlow =
      cashInflow + metrics.cashReversalAmount - metrics.cashRefundAmount - metrics.memberWithdrawAmount;

    const totalServiceSales = metrics.directServiceRevenue + metrics.walletServiceRevenue;
    const totalComboSales = metrics.directComboRevenue + metrics.walletComboRevenue;
    const netRefundAmount = Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount);
    const netServiceRevenue = Math.max(0, totalServiceSales - netRefundAmount);

    return {
      // Hệ Thực thu Két sắt / QR (chống tính trùng)
      cashInflow,
      totalRevenue: cashInflow,
      totalTopupRevenue: metrics.totalTopupRevenue,
      directServiceRevenue: metrics.directServiceRevenue,
      directComboRevenue: metrics.directComboRevenue,
      totalServiceRevenue: metrics.directServiceRevenue,
      cashRefundAmount: metrics.cashRefundAmount,
      cashReversalAmount: metrics.cashReversalAmount,
      memberWithdrawAmount: metrics.memberWithdrawAmount,
      netCashFlow,
      netRevenue: netCashFlow,

      // Hệ Doanh số Tiêu dùng Dịch vụ (gồm cả thanh toán qua Ví)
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

      // Chỉ số Bonus (tách biệt khỏi doanh thu)
      bonusIssuedTotal: metrics.bonusIssuedTotal,
      bonusRevokedTotal: metrics.bonusRevokedTotal,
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

  _formatPaymentMethods(pmMap) {
    const entries = Array.from(pmMap.entries())
      .map(([method, total]) => ({ method, total }))
      .sort((a, b) => b.total - a.total);

    const grandTotal = entries.reduce((sum, item) => sum + item.total, 0);
    return entries.map((item) => ({
      method: item.method,
      total: item.total,
      percentage: grandTotal > 0 ? Number(((item.total / grandTotal) * 100).toFixed(1)) : 0
    }));
  }

  _formatTransactionRow(tx, reversedCodeSet = null) {
    const userInfo = tx.memberInfo?.userInfo || null;
    const staffInfo = tx.processedBy || null;
    const isRefund = tx.category === TransactionCategory.REFUND;
    const isReversed = isRefund && reversedCodeSet
      ? reversedCodeSet.has(`REV-${tx.transaction_id}`)
      : false;

    return {
      transactionId: tx.transaction_id,
      txnCode: tx.txn_code || `TXN-${String(tx.transaction_id).padStart(5, '0')}`,
      createdAt: tx.created_at,
      type: tx.type,
      category: tx.category,
      paymentMethod: tx.payment_method,
      amount: Number.parseFloat(tx.amount || 0),
      memberId: tx.used_by,
      memberName: userInfo?.full_name || userInfo?.username || 'Khách vãng lai',
      username: userInfo?.username || '',
      staffId: tx.processed_by || null,
      staffName: staffInfo?.full_name || 'Hệ thống / Tự động',
      orderId: tx.order_id || tx.serviceOrder?.order_id || null,
      orderStatus: tx.serviceOrder?.status || null,
      description: tx.description || '',
      notes: tx.notes || '',
      isReversed
    };
  }

  _formatPaginatedResult(result, page, limit, mapper) {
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

  _buildWalletSummaries(metrics) {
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

  _buildSupportSummary(rawRequests) {
    const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const summary = {
      totalRequests: (rawRequests || []).length,
      machineSupportCount: 0,
      orderDisputeCount: 0,
      feedbackCount: 0,
      pendingCount: 0,
      inProgressCount: 0,
      resolvedCount: 0,
      rejectedCount: 0,
      totalReviews: 0,
      averageRating: '0.0',
      ratingDistribution
    };

    let ratingSum = 0;
    for (const req of rawRequests || []) {
      const typeField = SUPPORT_TYPE_COUNT_FIELD[req.type];
      if (typeField) summary[typeField] += 1;

      const statusField = SUPPORT_STATUS_COUNT_FIELD[req.status];
      if (statusField) summary[statusField] += 1;

      const star = Number.parseInt(req.rating, 10);
      if (Number.isInteger(star) && star >= 1 && star <= 5) {
        summary.totalReviews += 1;
        ratingSum += star;
        ratingDistribution[star] += 1;
      }
    }

    if (summary.totalReviews > 0) {
      summary.averageRating = (ratingSum / summary.totalReviews).toFixed(1);
    }
    return summary;
  }

  _formatSupportRequestRow(req) {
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

  async _buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, supportStats) {
    const formattedMembers = (topMemberRows || []).map((row) => ({
      memberId: row.memberId,
      name: row.name || 'Khách vãng lai',
      username: row.username || '',
      totalTopup: Number.parseFloat(row.totalTopup || 0)
    }));

    const pendingSupportRequests = Number.parseInt(supportStats?.pendingRequests || 0, 10);
    const summary = this._buildSummaryObject(overviewAgg.metrics, rangeInfo, pendingSupportRequests);

    return {
      summary,
      chartData: overviewAgg.chartData,
      analytics: {
        paymentMethods: this._formatPaymentMethods(overviewAgg.pmMap),
        topItems: soldItems.slice(0, 5),
        allItems: soldItems,
        topMembers: formattedMembers.slice(0, 5),
        allMembers: formattedMembers
      }
    };
  }

  // API cũ GET /api/reports/revenue (tương thích ngược 100%, đồng bộ chuẩn kế toán với Tab 1)
  async getRevenueReport(days = 7, startDateParam = null, endDateParam = null) {
    const rangeInfo = this.resolveDateRange(days, startDateParam, endDateParam);
    const [rawTxns, rawOrderItems, topMemberRows, supportStats] = await Promise.all([
      this.repository.getCompletedTransactionsForOverview(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
      this.supportService.getStats().catch(() => ({ pendingRequests: 0 }))
    ]);

    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);
    const soldItems = this._aggregateSoldItems(rawOrderItems);
    return this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, supportStats);
  }

  async _loadWalletsTab(rangeInfo, metrics, query, basePage, limit) {
    const walletType = String(query.walletType || 'ALL').trim().toUpperCase();
    const realPage = this._parsePositiveInt(query.realPage, basePage);
    const bonusPage = this._parsePositiveInt(query.bonusPage, basePage);
    const { realSummary, bonusSummary } = this._buildWalletSummaries(metrics);

    const emptyPage = { count: 0, rows: [] };
    const [realRes, bonusRes] = await Promise.all([
      walletType === 'BONUS'
        ? Promise.resolve(emptyPage)
        : this.repository.getRealWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: realPage,
            limit
          }),
      walletType === 'REAL'
        ? Promise.resolve(emptyPage)
        : this.repository.getBonusWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: bonusPage,
            limit
          })
    ]);

    return {
      walletType,
      realWallet: {
        summary: realSummary,
        transactions: this._formatPaginatedResult(realRes, realPage, limit, (tx) =>
          this._formatTransactionRow(tx)
        )
      },
      bonusWallet: {
        summary: bonusSummary,
        transactions: this._formatPaginatedResult(bonusRes, bonusPage, limit, (tx) =>
          this._formatTransactionRow(tx)
        )
      }
    };
  }

  async _loadOperationsTab(rangeInfo, metrics, query, basePage, limit) {
    const supportPage = this._parsePositiveInt(query.supportPage, basePage);
    const refundPage = this._parsePositiveInt(query.refundPage, basePage);

    const [rawSupportList, supportPaginated, refundPaginated] = await Promise.all([
      this.repository.getSupportRequestsSummaryRaw(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getSupportRequestsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
        page: supportPage,
        limit,
        supportType: query.supportType || null,
        supportStatus: query.supportStatus || null
      }),
      this.repository.getRefundTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
        page: refundPage,
        limit
      })
    ]);

    const refundCodesToCheck = (refundPaginated.rows || [])
      .filter((tx) => tx.category === TransactionCategory.REFUND)
      .map((tx) => `REV-${tx.transaction_id}`);

    const existingReversals = await this.repository.getExistingReversalCodes(refundCodesToCheck);
    const reversedCodeSet = new Set((existingReversals || []).map((row) => row.txn_code));

    return {
      support: {
        summary: this._buildSupportSummary(rawSupportList),
        requests: this._formatPaginatedResult(supportPaginated, supportPage, limit, (req) =>
          this._formatSupportRequestRow(req)
        )
      },
      refunds: {
        summary: {
          grossRefundAmount: metrics.grossRefundAmount,
          refundCount: metrics.refundCount,
          reversalAmount: metrics.refundReversalAmount,
          reversalCount: metrics.reversalCount,
          netRefundAmount: Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount)
        },
        transactions: this._formatPaginatedResult(refundPaginated, refundPage, limit, (tx) =>
          this._formatTransactionRow(tx, reversedCodeSet)
        )
      }
    };
  }

  
  //Các helper
  _normalizeUpperFilter(rawValue) {
    return rawValue ? String(rawValue).trim().toUpperCase() : null;
  }

  _resolveTabFlags(requestedTab) {
    const normalized = String(requestedTab || 'all').trim().toLowerCase();
    const tab = ALLOWED_TABS.has(normalized) ? normalized : 'all';
    const isAll = tab === 'all';
    return {
      tab,
      needOverview: isAll || tab === 'overview',
      needRevenue: isAll || tab === 'revenue',
      needWallets: isAll || tab === 'wallets',
      needOperations: isAll || tab === 'operations'
    };
  }

  _fetchOptional(condition, fetcher, fallbackValue) {
    return condition ? fetcher() : Promise.resolve(fallbackValue);
  }

  _loadRevenueTabPaginated(rangeInfo, query, page, limit) {
    return this.repository.getRevenueTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
      page,
      limit,
      category: this._normalizeUpperFilter(query.category),
      paymentMethod: this._normalizeUpperFilter(query.paymentMethod)
    });
  }

  _buildRevenueTabSection(categoryBreakdown, revenuePaginated, page, limit, soldItems) {
    const transactions = revenuePaginated
      ? this._formatPaginatedResult(revenuePaginated, page, limit, (tx) => this._formatTransactionRow(tx))
      : { rows: [] };
    return {
      breakdownByCategory: categoryBreakdown,
      transactions,
      soldItems
    };
  }

  // API mới GET /api/reports/details (hỗ trợ 4 Tab & phân trang độc lập)
  async getDetailedReport(query = {}) {
    const rangeInfo = this.resolveDateRange(query.days, query.startDate, query.endDate);
    const flags = this._resolveTabFlags(query.tab);
    const basePage = this._parsePositiveInt(query.page, 1);
    const limit = this._parsePositiveInt(query.limit, 20, 100);
    const needItems = flags.needOverview || flags.needRevenue;

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [rawOrderItems, topMemberRows, supportStats, revenuePaginated, wallets, operations] =
      await Promise.all([
        this._fetchOptional(
          needItems,
          () => this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
          []
        ),
        this._fetchOptional(
          flags.needOverview,
          () => this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
          []
        ),
        this._fetchOptional(
          flags.needOverview,
          () => this.supportService.getStats().catch(() => ({ pendingRequests: 0 })),
          { pendingRequests: 0 }
        ),
        this._fetchOptional(
          flags.needRevenue,
          () => this._loadRevenueTabPaginated(rangeInfo, query, basePage, limit),
          null
        ),
        this._fetchOptional(
          flags.needWallets,
          () => this._loadWalletsTab(rangeInfo, overviewAgg.metrics, query, basePage, limit),
          null
        ),
        this._fetchOptional(
          flags.needOperations,
          () => this._loadOperationsTab(rangeInfo, overviewAgg.metrics, query, basePage, limit),
          null
        )
      ]);

    const soldItems = needItems ? this._aggregateSoldItems(rawOrderItems) : [];
    const overview = flags.needOverview
      ? await this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, supportStats)
      : null;
    const revenue = flags.needRevenue
      ? this._buildRevenueTabSection(overviewAgg.categoryBreakdown, revenuePaginated, basePage, limit, soldItems)
      : null;

    return {
      tab: flags.tab,
      period: {
        days: rangeInfo.parsedDays,
        startDate: rangeInfo.startDateText,
        endDate: rangeInfo.endDateText,
        startDateTime: rangeInfo.startDateTimeText,
        endDateTime: rangeInfo.endDateTimeText
      },
      overview,
      revenue,
      wallets,
      operations
    };
  }

  // Xuất Excel đa sheet theo tham số sections tùy chọn
  async exportRevenueExcel(days = 7, startDateParam = null, endDateParam = null, sectionsParam = null) {
    const sections = parseExcelSections(sectionsParam);
    const rangeInfo = this.resolveDateRange(days, startDateParam, endDateParam);
    const needOverview = sections.includes('overview');
    const needRevenue = sections.includes('revenue');
    const needItems = needOverview || sections.includes('items');
    const needRevenueSection = needRevenue || sections.includes('items');

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [rawOrderItems, topMemberRows, supportStats, revenuePaginated, wallets, operations] =
      await Promise.all([
        this._fetchOptional(
          needItems,
          () => this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
          []
        ),
        this._fetchOptional(
          needOverview,
          () => this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
          []
        ),
        this.supportService.getStats().catch(() => ({ pendingRequests: 0 })),
        this._fetchOptional(
          needRevenue,
          () => this._loadRevenueTabPaginated(rangeInfo, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
          null
        ),
        this._fetchOptional(
          sections.includes('wallets'),
          () => this._loadWalletsTab(rangeInfo, overviewAgg.metrics, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
          null
        ),
        this._fetchOptional(
          sections.includes('operations'),
          () => this._loadOperationsTab(rangeInfo, overviewAgg.metrics, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
          null
        )
      ]);

    const soldItems = needItems ? this._aggregateSoldItems(rawOrderItems) : [];
    const overview = await this._buildOverviewPayload(
      rangeInfo,
      overviewAgg,
      topMemberRows,
      soldItems,
      supportStats
    );
    const revenue = needRevenueSection
      ? this._buildRevenueTabSection(
          overviewAgg.categoryBreakdown,
          revenuePaginated,
          1,
          EXCEL_EXPORT_ROW_LIMIT,
          soldItems
        )
      : null;

    const { workbook } = buildRevenueWorkbook(
      { overview, revenue, wallets, operations },
      sections.join(',')
    );

    return { workbook, summary: overview.summary, sections };
  }
}

module.exports = new ReportService();
module.exports.ReportService = ReportService;