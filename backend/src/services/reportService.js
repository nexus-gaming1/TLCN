const reportRepository = require('../repositories/reportRepository');
const supportService = require('./supportService');
const { buildRevenueWorkbook, parseExcelSections } = require('./reportExcelBuilder');
const { ValidationError } = require('../utils/errors');
const {
  TransactionType,
  TransactionCategory,
  PaymentMethodEnum,
  SupportRequestType,
  SupportRequestStatus,
  ComputerStatus
} = require('../constants/enums');

const DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
const ALLOWED_TABS = new Set(['overview', 'revenue', 'wallets', 'operations', 'all']);
const ALLOWED_PRESETS = new Set(['today', 'yesterday', 'this_week', 'this_month', '7d', '30d', 'custom']);
const EXCEL_EXPORT_ROW_LIMIT = 2000;

const HOURLY_SLOTS = Object.freeze([
  { key: '00-04', label: '00h - 04h' },
  { key: '04-08', label: '04h - 08h' },
  { key: '08-12', label: '08h - 12h' },
  { key: '12-16', label: '12h - 16h' },
  { key: '16-20', label: '16h - 20h' },
  { key: '20-24', label: '20h - 24h' }
]);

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

  formatFullDateVN(date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }).formatToParts(date);
    const pick = (type) => parts.find((p) => p.type === type)?.value || '';
    return `${pick('day')}/${pick('month')}/${pick('year')}`;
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

    formatHourVN(date) {
    const rawHour = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      hourCycle: 'h23'
    }).format(date);
    const parsed = Number.parseInt(rawHour, 10);
    if (Number.isNaN(parsed)) return 0;
    return parsed % 24;
  }

  _buildEmptyHourlyMap(dateText) {
    const slotMap = {};
    for (const slot of HOURLY_SLOTS) {
      slotMap[slot.key] = {
        date: `${dateText} (${slot.label})`,
        bucketKey: slot.key,
        displayDate: slot.label,
        topupRevenue: 0,
        serviceRevenue: 0,
        comboRevenue: 0,
        walletServiceRevenue: 0,
        totalRevenue: 0
      };
    }
    return slotMap;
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

  _resolveChartBucket(bucketMap, createdAt, isHourly) {
    const txDate = new Date(createdAt);
    if (isHourly) {
      const hour = this.formatHourVN(txDate);
      const slotIndex = Math.min(HOURLY_SLOTS.length - 1, Math.floor(hour / 4));
      return bucketMap[HOURLY_SLOTS[slotIndex].key] || null;
    }
    const dateKey = this.formatDateVN(txDate);
    return bucketMap[dateKey] || null;
  }

    _createInitialMetrics() {
    return {
      totalTopupRevenue: 0,
      cashInflowCash: 0,
      cashInflowVietqr: 0,
      directServiceRevenue: 0,
      walletServiceRevenue: 0,
      directComboRevenue: 0,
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

  _recordDirectInflowMethod(metrics, pmMap, method, amount) {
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

  _accumulateServiceSale(metrics, dayBucket, pmMap, method, amount) {
    if (this._isDirectPayment(method)) {
      metrics.directServiceRevenue += amount;
      if (dayBucket) dayBucket.serviceRevenue += amount;
      this._recordDirectInflowMethod(metrics, pmMap, method, amount);
      return;
    }
    if (method === PaymentMethodEnum.WALLET) {
      metrics.walletServiceRevenue += amount;
      if (dayBucket) dayBucket.walletServiceRevenue += amount;
    }
  }

  _accumulateComboSale(metrics, dayBucket, pmMap, method, amount) {
    if (this._isDirectPayment(method)) {
      metrics.directComboRevenue += amount;
      if (dayBucket) dayBucket.comboRevenue += amount;
      this._recordDirectInflowMethod(metrics, pmMap, method, amount);
      return;
    }
    if (method === PaymentMethodEnum.WALLET) {
      metrics.walletComboRevenue += amount;
    }
  }

  _accumulateSalesAndTopup(metrics, dayBucket, pmMap, row, amount) {
    if (row.type !== TransactionType.INCOME) return;

    if (row.category === TransactionCategory.MEMBER_TOPUP) {
      metrics.totalTopupRevenue += amount;
      if (dayBucket) dayBucket.topupRevenue += amount;
      this._recordDirectInflowMethod(metrics, pmMap, row.payment_method, amount);
      return;
    }

    if (row.category === TransactionCategory.SERVICE_SALE) {
      this._accumulateServiceSale(metrics, dayBucket, pmMap, row.payment_method, amount);
      return;
    }

    if (row.category === TransactionCategory.COMBO_PURCHASE) {
      this._accumulateComboSale(metrics, dayBucket, pmMap, row.payment_method, amount);
    }
  }

  _addByPaymentMethod(metrics, method, amount, fields) {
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

  _hasComplaintTag(row) {
    const text = `${row.notes || ''} ${row.description || ''}`.toLowerCase();
    return text.includes('[phiếu #');
  }

  _extractReversedOriginId(txnCode) {
    const match = /^REV-(\d+)$/i.exec(String(txnCode || '').trim());
    return match ? Number.parseInt(match[1], 10) : null;
  }

  _accumulateRefundAndWithdraw(metrics, row, amount) {
    if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.REFUND) {
      metrics.grossRefundAmount += amount;
      metrics.refundCount += 1;
      this._addByPaymentMethod(metrics, row.payment_method, amount, {
        cash: 'cashRefundAmount',
        vietqr: 'vietqrRefundAmount',
        wallet: 'walletRefundAmount'
      });
      if (this._hasComplaintTag(row)) {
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
      this._addByPaymentMethod(metrics, row.payment_method, amount, {
        cash: 'cashReversalAmount',
        vietqr: 'vietqrReversalAmount',
        wallet: 'walletReversalAmount'
      });
      const originId = this._extractReversedOriginId(row.txn_code);
      if ((originId && metrics.complaintRefundIds.has(originId)) || this._hasComplaintTag(row)) {
        metrics.complaintRefundReversal += amount;
      }
      return;
    }

    if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.MEMBER_WITHDRAW) {
      metrics.memberWithdrawAmount += amount;
      this._addByPaymentMethod(metrics, row.payment_method, amount, {
        cash: 'cashWithdrawAmount',
        vietqr: 'vietqrWithdrawAmount'
      });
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
    const isHourly = parsedDays === 1;
    const dateText = this.formatDateVN(startDate);
    const bucketMap = isHourly
      ? this._buildEmptyHourlyMap(dateText)
      : this._buildEmptyDateMap(startDate, parsedDays);
    const metrics = this._createInitialMetrics();
    const pmMap = new Map();
    const categoryMap = new Map();

    for (const row of rawTxns || []) {
      const amount = Number.parseFloat(row.amount || 0);
      if (Number.isNaN(amount) || amount <= 0) continue;

      if (this._isBonusTransaction(row)) {
        this._accumulateBonusTransaction(metrics, row.type, amount);
        continue;
      }

      const bucket = this._resolveChartBucket(bucketMap, row.created_at, isHourly);
      this._accumulateSalesAndTopup(metrics, bucket, pmMap, row, amount);
      this._accumulateRefundAndWithdraw(metrics, row, amount);
      this._accumulateCategoryBreakdown(categoryMap, row, amount);
    }

    const chartData = Object.values(bucketMap).map((item) => ({
      ...item,
      totalRevenue: item.topupRevenue + item.serviceRevenue + item.comboRevenue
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
      categoryBreakdown
    };
  }

  _accumulateBonusTransaction(metrics, type, amount) {
    if (type === TransactionType.INCOME) {
      metrics.bonusIssuedTotal += amount;
      metrics.bonusIssuedCount += 1;
    } else if (type === TransactionType.EXPENSE) {
      metrics.bonusRevokedTotal += amount;
      metrics.bonusRevokedCount += 1;
    }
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

  _aggregateSoldItems(rawOrderItems) {
    const itemMap = new Map();
    for (const row of rawOrderItems || []) {
      this._mergeSoldOrderItemRow(itemMap, row);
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

  _formatLowStockItems(rawItems = []) {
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

  _formatComboDuration(rawMinutes) {
    const minutes = Number.parseInt(rawMinutes || 0, 10);
    if (Number.isNaN(minutes) || minutes <= 0) return '';
    if (minutes < 60) return `${minutes} phút chơi`;
    const hours = minutes % 60 === 0 ? minutes / 60 : Number((minutes / 60).toFixed(1));
    return `${hours} giờ chơi`;
  }

  _formatComboContents(comboPackage) {
    if (!comboPackage) return '—';
    const parts = [];
    const durationText = this._formatComboDuration(comboPackage.duration_minutes);
    if (durationText) parts.push(durationText);

    const items = Array.isArray(comboPackage.comboItems) ? comboPackage.comboItems : [];
    for (const item of items) {
      const qty = Number.parseInt(item.quantity || 1, 10) || 1;
      const itemName = item.serviceItem?.name || `Món #${item.service_item_id || ''}`;
      parts.push(`${qty} ${itemName.trim()}`);
    }
    return parts.join(' + ') || '—';
  }

  _aggregateSoldCombos(rawComboOrders = []) {
    const comboMap = new Map();

    for (const order of rawComboOrders || []) {
      const comboId = order.combo_id || order.comboPackage?.combo_id || null;
      const name = order.comboPackage?.name || `Gói Combo #${comboId || order.order_id}`;
      const key = comboId ? `combo-${comboId}` : `combo-name-${name}`;
      const amount = Number.parseFloat(order.total_amount || order.comboPackage?.price || 0);
      const unitPrice = Number.parseFloat(order.comboPackage?.price || amount || 0);
      const method = this._resolveOrderPaymentMethod(order);

      if (!comboMap.has(key)) {
        comboMap.set(key, {
          comboId,
          name,
          packageContents: this._formatComboContents(order.comboPackage),
          unitPrice,
          soldCount: 0,
          walletCount: 0,
          walletRevenue: 0,
          directCount: 0,
          directRevenue: 0,
          totalRevenue: 0
        });
      }

      const acc = comboMap.get(key);
      acc.soldCount += 1;
      acc.totalRevenue += amount;
      if (method === PaymentMethodEnum.WALLET) {
        acc.walletCount += 1;
        acc.walletRevenue += amount;
      } else {
        acc.directCount += 1;
        acc.directRevenue += amount;
      }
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

  _buildSummaryObject(metrics, rangeInfo, pendingSupportRequests = 0) {
    const cashInflow =
      metrics.totalTopupRevenue + metrics.directServiceRevenue + metrics.directComboRevenue;
    // Đối soát riêng 2 kênh: tuyệt đối không trừ hoàn về WALLET vào tiền mặt trong két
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
    // Tổng hoàn và chi thực tế bằng tiền thật (Tiền mặt + VietQR), đã trừ đi các khoản thu hồi hoàn tiền
    const rawCashOutflow =
      metrics.cashRefundAmount +
      metrics.vietqrRefundAmount +
      metrics.cashWithdrawAmount +
      metrics.vietqrWithdrawAmount -
      (metrics.cashReversalAmount + metrics.vietqrReversalAmount);
    const totalCashOutflow = Math.max(0, rawCashOutflow);

    const totalServiceSales = metrics.directServiceRevenue + metrics.walletServiceRevenue;
    const totalComboSales = metrics.directComboRevenue + metrics.walletComboRevenue;
    const netRefundAmount = Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount);
    const netServiceRevenue = Math.max(0, totalServiceSales - netRefundAmount);
    const netBonusChange = metrics.bonusIssuedTotal - metrics.bonusRevokedTotal;

    return {
      // Thực thu & Đối soát chốt ca (Tiền mặt + Chuyển khoản VietQR)
      cashInflow,
      totalRevenue: cashInflow,
      totalCashOutflow,
      cashCollected: metrics.cashInflowCash,
      cashInflowCash: metrics.cashInflowCash,
      vietqrCollected: metrics.cashInflowVietqr,
      cashInflowVietqr: metrics.cashInflowVietqr,
      totalTopupRevenue: metrics.totalTopupRevenue,
      directServiceRevenue: metrics.directServiceRevenue,
      directComboRevenue: metrics.directComboRevenue,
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

      // Doanh số dịch vụ & gói Combo (gồm cả thanh toán bằng tài khoản chính)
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

      // Tiền khuyến mãi tách biệt hoàn toàn khỏi doanh thu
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

  _normalizePreset(rawPreset) {
    const clean = String(rawPreset || '').trim().toLowerCase();
    return ALLOWED_PRESETS.has(clean) ? clean : 'custom';
  }

  _shiftVNDateText(dateText, deltaDays) {
    const noon = new Date(`${dateText}T12:00:00.000+07:00`);
    const shifted = new Date(noon.getTime() + deltaDays * 24 * 60 * 60 * 1000);
    return this.formatDateVN(shifted);
  }

  _buildFullDayRangeInfo(startText, endText, parsedDays, comparisonLabel) {
    const startDate = new Date(`${startText}T00:00:00.000+07:00`);
    const endDate = new Date(`${endText}T23:59:59.999+07:00`);
    return {
      startDate,
      endDate,
      parsedDays,
      startDateText: startText,
      endDateText: endText,
      startDateTimeText: this.formatDateTimeVN(startDate),
      endDateTimeText: this.formatDateTimeVN(endDate),
      comparisonLabel
    };
  }

  _computePreviousCalendarWeek(startDateText) {
    const noon = new Date(`${startDateText}T12:00:00.000+07:00`);
    const dow = noon.getUTCDay();
    const diffToMonday = dow === 0 ? 6 : dow - 1;
    const thisMondayText = this._shiftVNDateText(startDateText, -diffToMonday);
    const prevMondayText = this._shiftVNDateText(thisMondayText, -7);
    const prevSundayText = this._shiftVNDateText(thisMondayText, -1);
    return this._buildFullDayRangeInfo(prevMondayText, prevSundayText, 7, 'So với trọn Tuần trước');
  }

  _computePreviousCalendarMonth(startDateText) {
    const [rawYear, rawMonth] = String(startDateText).split('-');
    const year = Number.parseInt(rawYear, 10);
    const month = Number.parseInt(rawMonth, 10);
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const mm = String(prevMonth).padStart(2, '0');
    const dd = String(lastDay).padStart(2, '0');
    return this._buildFullDayRangeInfo(
      `${prevYear}-${mm}-01`,
      `${prevYear}-${mm}-${dd}`,
      lastDay,
      'So với trọn Tháng trước'
    );
  }

  _resolveAdjacentLabel(preset) {
    if (preset === '7d') return 'So với 7 ngày liền trước';
    if (preset === '30d') return 'So với 30 ngày liền trước';
    return 'So với kỳ liền trước';
  }

  _computePreviousRange(rangeInfo, rawPreset = null) {
    const preset = this._normalizePreset(rawPreset);
    if (preset === 'today') {
      const prevDay = this._shiftVNDateText(rangeInfo.startDateText, -1);
      return this._buildFullDayRangeInfo(prevDay, prevDay, 1, 'So với trọn Hôm qua');
    }
    if (preset === 'yesterday') {
      const prevDay = this._shiftVNDateText(rangeInfo.startDateText, -1);
      return this._buildFullDayRangeInfo(prevDay, prevDay, 1, 'So với trọn Hôm kia');
    }
    if (preset === 'this_week') {
      return this._computePreviousCalendarWeek(rangeInfo.startDateText);
    }
    if (preset === 'this_month') {
      return this._computePreviousCalendarMonth(rangeInfo.startDateText);
    }

    const durationMs = rangeInfo.endDate.getTime() - rangeInfo.startDate.getTime();
    const prevEnd = new Date(rangeInfo.startDate.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs);
    return {
      startDate: prevStart,
      endDate: prevEnd,
      parsedDays: rangeInfo.parsedDays,
      startDateText: this.formatDateVN(prevStart),
      endDateText: this.formatDateVN(prevEnd),
      startDateTimeText: this.formatDateTimeVN(prevStart),
      endDateTimeText: this.formatDateTimeVN(prevEnd),
      comparisonLabel: this._resolveAdjacentLabel(preset)
    };
  }

  _calculateChangePercent(currentValue, previousValue) {
    const prev = Number.parseFloat(previousValue || 0);
    const curr = Number.parseFloat(currentValue || 0);
    if (!Number.isFinite(prev) || prev === 0) {
      return null;
    }
    return Number((((curr - prev) / Math.abs(prev)) * 100).toFixed(1));
  }

  _buildPeriodComparison(currentSummary, prevRangeInfo, prevSummary) {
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
      changePercent[key] = this._calculateChangePercent(currentSummary[key], prevSummary[key]);
    }
    const previousStartDate = this.formatFullDateVN(prevRangeInfo.startDate);
    const previousEndDate = this.formatFullDateVN(prevRangeInfo.endDate);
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

  _isRemoteRentalSession(session) {
    if (Array.isArray(session.remotePairings) && session.remotePairings.length > 0) {
      return true;
    }
    return session.status === 'ACTIVE' && session.computer?.status === ComputerStatus.REMOTE;
  }

  _resolveSessionEndMs(session, endDateMs, nowMs) {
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

  _computeSessionDurationHours(session, startDateMs, endDateMs, nowMs) {
    if (!session.started_at) return 0;
    const startedMs = new Date(session.started_at).getTime();
    if (Number.isNaN(startedMs)) return 0;
    const clippedStart = Math.max(startedMs, startDateMs);
    const clippedEnd = this._resolveSessionEndMs(session, endDateMs, nowMs);
    if (clippedEnd <= clippedStart) return 0;
    return (clippedEnd - clippedStart) / (60 * 60 * 1000);
  }

  _aggregateSessionBreakdown(sessions = [], startDate, endDate, now = new Date()) {
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();
    const nowMs = now.getTime();
    const acc = {
      local: { sessionCount: 0, rawHours: 0, revenue: 0 },
      remote: { sessionCount: 0, rawHours: 0, revenue: 0 }
    };

    for (const session of sessions || []) {
      const bucket = this._isRemoteRentalSession(session) ? acc.remote : acc.local;
      bucket.sessionCount += 1;
      bucket.rawHours += this._computeSessionDurationHours(session, startMs, endMs, nowMs);
      bucket.revenue += Number.parseFloat(session.total_amount || 0);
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
      remote: formatBucket(acc.remote)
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

  _extractTicketId(row) {
    const text = `${row.notes || ''} ${row.description || ''}`;
    const match = /\[Phiếu #(\d+)\]/i.exec(text);
    return match ? Number.parseInt(match[1], 10) : null;
  }

  _extractRefundHandlingDetails(rawText) {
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

  _formatTransactionRow(tx, reversedCodeSet = null) {
    const userInfo = tx.memberInfo?.userInfo || null;
    const staffInfo = tx.processedBy || null;
    const isRefund = tx.category === TransactionCategory.REFUND;
    const isReversed = isRefund && reversedCodeSet
      ? reversedCodeSet.has(`REV-${tx.transaction_id}`)
      : false;
    const ticketId = this._extractTicketId(tx);
    const rawReason = tx.notes || tx.description || '';
    const { cleanReason, inventoryHandling } = this._extractRefundHandlingDetails(rawReason);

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

      _accumulateSupportRow(summary, req) {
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

  _buildSupportSummary(rawRequests, metrics = null) {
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
      ratingSum += this._accumulateSupportRow(summary, req);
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

    _safeFetchRentalSessions(startDate, endDate) {
    if (typeof this.repository.getRentalSessionsInRange !== 'function') {
      return Promise.resolve([]);
    }
    return this.repository.getRentalSessionsInRange(startDate, endDate);
  }

    _safeFetchLowStockItems(threshold = 10) {
    if (typeof this.repository.getLowStockServiceItems !== 'function') {
      return Promise.resolve([]);
    }
    return this.repository.getLowStockServiceItems(threshold);
  }

  _safeFetchSoldCombos(startDate, endDate) {
    if (typeof this.repository.getSoldCombosRaw !== 'function') {
      return Promise.resolve([]);
    }
    return this.repository.getSoldCombosRaw(startDate, endDate);
  }

  _safeFetchServiceOrders(startDate, endDate, options = {}) {
    if (typeof this.repository.getServiceOrdersPaginated !== 'function') {
      return Promise.resolve({ count: 0, rows: [] });
    }
    return this.repository.getServiceOrdersPaginated(startDate, endDate, options);
  }

  _resolveOrderPaymentMethod(order) {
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

  _formatServiceOrderRow(order) {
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
      paymentMethod: this._resolveOrderPaymentMethod(order),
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

  _buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, extras = {}) {
    const formattedMembers = (topMemberRows || []).map((row) => ({
      memberId: row.memberId,
      name: row.name || 'Hội viên',
      username: row.username || '',
      totalTopup: Number.parseFloat(row.totalTopup || 0)
    }));

    const summary = this._buildSummaryObject(overviewAgg.metrics, rangeInfo, 0);
    const prevRangeInfo = extras.prevRangeInfo || this._computePreviousRange(rangeInfo);
    const prevAgg = this._aggregateTransactions(
      extras.prevRawTxns || [],
      prevRangeInfo.startDate,
      prevRangeInfo.parsedDays
    );
    const prevSummary = this._buildSummaryObject(prevAgg.metrics, prevRangeInfo, 0);
    const comparison = this._buildPeriodComparison(summary, prevRangeInfo, prevSummary);
    const sessionBreakdown = this._aggregateSessionBreakdown(
      extras.rentalSessions || [],
      rangeInfo.startDate,
      rangeInfo.endDate
    );

        return {
      summary,
      comparison,
      sessionBreakdown,
      chartGranularity: overviewAgg.chartGranularity || 'daily',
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

  // API cũ GET /api/reports/revenue (đồng bộ chuẩn chốt ca với Tab 1)
  async getRevenueReport(days = 7, startDateParam = null, endDateParam = null) {
    const rangeInfo = this.resolveDateRange(days, startDateParam, endDateParam);
    const prevRangeInfo = this._computePreviousRange(rangeInfo);
    const [rawTxns, prevRawTxns, rawOrderItems, topMemberRows, rentalSessions] = await Promise.all([
      this.repository.getCompletedTransactionsForOverview(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getCompletedTransactionsForOverview(prevRangeInfo.startDate, prevRangeInfo.endDate),
      this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
      this._safeFetchRentalSessions(rangeInfo.startDate, rangeInfo.endDate)
    ]);

    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);
    const soldItems = this._aggregateSoldItems(rawOrderItems);
    return this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
      prevRangeInfo,
      prevRawTxns,
      rentalSessions
    });
  }

    async _loadWalletsTab(rangeInfo, metrics, query, basePage, limit) {
    const walletType = this._normalizeUpperFilter(query.walletType) || 'ALL';
    const movementType = this._normalizeUpperFilter(query.movementType) || 'ALL';
    const search = query.search ? String(query.search).trim() : '';
    const realPage = this._parsePositiveInt(query.realPage, basePage);
    const bonusPage = this._parsePositiveInt(query.bonusPage, basePage);
    const { realSummary, bonusSummary } = this._buildWalletSummaries(metrics);

    const emptyPage = { count: 0, rows: [] };
    const [realRes, bonusRes] = await Promise.all([
      walletType === 'BONUS'
        ? Promise.resolve(emptyPage)
        : this.repository.getRealWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: realPage,
            limit,
            movementType,
            search
          }),
      walletType === 'REAL'
        ? Promise.resolve(emptyPage)
        : this.repository.getBonusWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: bonusPage,
            limit,
            movementType,
            search
          })
    ]);

    return {
      walletType,
      movementType,
      search,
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
    const feedbackPage = this._parsePositiveInt(query.feedbackPage, 1);
    const feedbackLimit = Math.min(limit, 10);
    const refundPage = this._parsePositiveInt(query.refundPage, basePage);

    const [rawSupportList, supportPaginated, feedbackPaginated, refundPaginated] = await Promise.all([
      this.repository.getSupportRequestsSummaryRaw(rangeInfo.startDate, rangeInfo.endDate),
      this.repository.getSupportRequestsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
        page: supportPage,
        limit,
        supportType: query.supportType || null,
        supportStatus: query.supportStatus || null
      }),
      this.repository.getSupportRequestsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
        page: feedbackPage,
        limit: feedbackLimit,
        supportType: SupportRequestType.FEEDBACK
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

    const supportSummary = this._buildSupportSummary(rawSupportList, metrics);
    const complaintRefundCount = supportSummary.complaintRefundCount || 0;
    const complaintRefundAmount = supportSummary.complaintRefundAmount || 0;
    const netRefundAmount = Math.max(0, metrics.grossRefundAmount - metrics.refundReversalAmount);
    const counterRefundCount = Math.max(0, (metrics.refundCount || 0) - complaintRefundCount);
    const counterRefundAmount = Math.max(0, netRefundAmount - complaintRefundAmount);

    return {
      supportSummary,
      feedbacks: this._formatPaginatedResult(feedbackPaginated, feedbackPage, feedbackLimit, (req) =>
        this._formatSupportRequestRow(req)
      ),
      support: {
        summary: supportSummary,
        requests: this._formatPaginatedResult(supportPaginated, supportPage, limit, (req) =>
          this._formatSupportRequestRow(req)
        )
      },
      refunds: {
        summary: {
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

  _buildRevenueTabSection({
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
      ? this._formatPaginatedResult(revenuePaginated, page, limit, (tx) => this._formatTransactionRow(tx))
      : emptyPaginated;
    const serviceOrders = serviceOrdersPaginated
      ? this._formatPaginatedResult(serviceOrdersPaginated, ordersPage, limit, (order) =>
          this._formatServiceOrderRow(order)
        )
      : emptyPaginated;
    const comboOrders = comboOrdersPaginated
      ? this._formatPaginatedResult(comboOrdersPaginated, comboOrdersPage, limit, (order) =>
          this._formatServiceOrderRow(order)
        )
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

  // API GET /api/reports/details (tải theo tầng, tách riêng đơn dịch vụ lẻ và đơn mua gói Combo)
  async getDetailedReport(query = {}) {
    const rangeInfo = this.resolveDateRange(query.days, query.startDate, query.endDate);
    const prevRangeInfo = this._computePreviousRange(rangeInfo, query.preset);
    const flags = this._resolveTabFlags(query.tab);
    const basePage = this._parsePositiveInt(query.page, 1);
    const ordersPage = this._parsePositiveInt(query.ordersPage, basePage);
    const comboOrdersPage = this._parsePositiveInt(query.comboOrdersPage, 1);
    const orderKind = this._normalizeUpperFilter(query.orderKind) || 'ALL';
    const limit = this._parsePositiveInt(query.limit, 20, 100);
    const needItems = flags.needOverview || flags.needRevenue;

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [
      prevRawTxns,
      rentalSessions,
      rawOrderItems,
      rawComboOrders,
      lowStockRaw,
      topMemberRows,
      revenuePaginated,
      serviceOrdersPaginated,
      comboOrdersPaginated,
      wallets,
      operations
    ] = await Promise.all([
      this._fetchOptional(
        flags.needOverview,
        () => this.repository.getCompletedTransactionsForOverview(prevRangeInfo.startDate, prevRangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        flags.needOverview,
        () => this._safeFetchRentalSessions(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        needItems,
        () => this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        flags.needRevenue,
        () => this._safeFetchSoldCombos(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(flags.needRevenue, () => this._safeFetchLowStockItems(10), []),
      this._fetchOptional(
        flags.needOverview,
        () => this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        []
      ),
      this._fetchOptional(
        flags.needRevenue,
        () => this._loadRevenueTabPaginated(rangeInfo, query, basePage, limit),
        null
      ),
      this._fetchOptional(
        flags.needRevenue,
        () =>
          this._safeFetchServiceOrders(rangeInfo.startDate, rangeInfo.endDate, {
            page: ordersPage,
            limit,
            orderKind
          }),
        null
      ),
      this._fetchOptional(
        flags.needRevenue,
        () =>
          this._safeFetchServiceOrders(rangeInfo.startDate, rangeInfo.endDate, {
            page: comboOrdersPage,
            limit,
            orderKind: 'COMBO'
          }),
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
    const soldCombos = flags.needRevenue ? this._aggregateSoldCombos(rawComboOrders) : [];
    const lowStockItems = flags.needRevenue ? this._formatLowStockItems(lowStockRaw) : [];
    const overview = flags.needOverview
      ? this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
          prevRangeInfo,
          prevRawTxns,
          rentalSessions
        })
      : null;
    const revenue = flags.needRevenue
      ? this._buildRevenueTabSection({
          categoryBreakdown: overviewAgg.categoryBreakdown,
          revenuePaginated,
          serviceOrdersPaginated,
          comboOrdersPaginated,
          page: basePage,
          ordersPage,
          comboOrdersPage,
          limit,
          soldItems,
          soldCombos,
          lowStockItems
        })
      : null;

    return {
      tab: flags.tab,
      period: {
        days: rangeInfo.parsedDays,
        startDate: rangeInfo.startDateText,
        endDate: rangeInfo.endDateText,
        displayStartDate: this.formatFullDateVN(rangeInfo.startDate),
        displayEndDate: this.formatFullDateVN(rangeInfo.endDate),
        comparisonLabel: prevRangeInfo.comparisonLabel || 'So với kỳ liền trước',
        previousStartDate: this.formatFullDateVN(prevRangeInfo.startDate),
        previousEndDate: this.formatFullDateVN(prevRangeInfo.endDate),
        startDateTime: rangeInfo.startDateTimeText,
        endDateTime: rangeInfo.endDateTimeText
      },
      overview,
      revenue,
      wallets,
      operations
    };
  }

  // Xuất Excel đa sheet theo tham số sections tùy chọn (đồng bộ 100% số liệu & thuật ngữ với Web)
  async exportRevenueExcel(days = 7, startDateParam = null, endDateParam = null, sectionsParam = null) {
    const sections = parseExcelSections(sectionsParam);
    const rangeInfo = this.resolveDateRange(days, startDateParam, endDateParam);
    const prevRangeInfo = this._computePreviousRange(rangeInfo);
    const needOverview = sections.includes('overview');
    const needRevenue = sections.includes('revenue');
    const needItems = needOverview || sections.includes('items');
    const needRevenueSection = needRevenue || sections.includes('items');

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = this._aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [
      prevRawTxns,
      rentalSessions,
      rawOrderItems,
      lowStockRaw,
      topMemberRows,
      revenuePaginated,
      serviceOrdersPaginated,
      wallets,
      operations
    ] = await Promise.all([
      this._fetchOptional(
        needOverview,
        () => this.repository.getCompletedTransactionsForOverview(prevRangeInfo.startDate, prevRangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        needOverview,
        () => this._safeFetchRentalSessions(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        needItems,
        () => this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(sections.includes('items'), () => this._safeFetchLowStockItems(10), []),
      this._fetchOptional(
        needOverview,
        () => this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        []
      ),
      this._fetchOptional(
        needRevenue,
        () => this._loadRevenueTabPaginated(rangeInfo, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
        null
      ),
      this._fetchOptional(
        needRevenue,
        () => this._safeFetchServiceOrders(rangeInfo.startDate, rangeInfo.endDate, { page: 1, limit: EXCEL_EXPORT_ROW_LIMIT }),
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
    const lowStockItems = sections.includes('items') ? this._formatLowStockItems(lowStockRaw) : [];
    const overview = this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
      prevRangeInfo,
      prevRawTxns,
      rentalSessions
    });
    const revenue = needRevenueSection
      ? this._buildRevenueTabSection({
          categoryBreakdown: overviewAgg.categoryBreakdown,
          revenuePaginated,
          serviceOrdersPaginated,
          page: 1,
          ordersPage: 1,
          limit: EXCEL_EXPORT_ROW_LIMIT,
          soldItems,
          lowStockItems
        })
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