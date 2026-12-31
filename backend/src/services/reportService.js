const reportRepository = require('../repositories/reportRepository');
const supportService = require('./supportService');
const { buildRevenueWorkbook, parseExcelSections } = require('./reportExcelBuilder');
const { TransactionCategory, SupportRequestType } = require('../constants/enums');
const {
  formatDateVN,
  formatDateTimeVN,
  formatDisplayDateVN,
  formatFullDateVN,
  formatHourVN,
  parsePositiveInt,
  resolveDateRange,
  computePreviousRange
} = require('./reports/reportDateHelper');
const {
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
} = require('./reports/reportMetricsAggregator');
const {
  formatTransactionRow,
  formatPaginatedResult,
  buildSupportSummary,
  formatSupportRequestRow,
  buildRevenueTabSection,
  buildRefundSummary
} = require('./reports/reportFormatter');

const ALLOWED_TABS = new Set(['overview', 'revenue', 'wallets', 'operations', 'all']);
const EXCEL_EXPORT_ROW_LIMIT = 2000;

class ReportService {
  constructor(repository = reportRepository, supportSvc = supportService) {
    this.repository = repository;
    this.supportService = supportSvc;
  }

  // Wrapper tương thích ngược cho các hàm xử lý thời gian & nội dung gói Combo
  formatDateVN(date) {
    return formatDateVN(date);
  }

  formatDateTimeVN(date) {
    return formatDateTimeVN(date);
  }

  formatDisplayDateVN(date) {
    return formatDisplayDateVN(date);
  }

  formatFullDateVN(date) {
    return formatFullDateVN(date);
  }

  formatHourVN(date) {
    return formatHourVN(date);
  }

  resolveDateRange(days = 7, startDateStr = null, endDateStr = null) {
    return resolveDateRange(days, startDateStr, endDateStr);
  }

  _computePreviousRange(rangeInfo, rawPreset = null) {
    return computePreviousRange(rangeInfo, rawPreset);
  }

  _formatComboContents(comboPackage) {
    return formatComboContents(comboPackage);
  }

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

  _safeFetchTopSpendingMembers(startDate, endDate, limit = 50) {
    if (typeof this.repository.getTopSpendingMembers !== 'function') {
      return Promise.resolve([]);
    }
    return this.repository.getTopSpendingMembers(startDate, endDate, limit);
  }

  _loadRevenueTabPaginated(rangeInfo, query, page, limit) {
    return this.repository.getRevenueTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
      page,
      limit,
      category: this._normalizeUpperFilter(query.category),
      paymentMethod: this._normalizeUpperFilter(query.paymentMethod)
    });
  }

  _buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, extras = {}) {
    const formattedMembers = formatTopMembers(topMemberRows);
    const formattedSpendingMembers = formatTopSpendingMembers(extras.topSpendingRows || []);
    const summary = buildSummaryObject(overviewAgg.metrics, rangeInfo, 0);
    const prevRangeInfo = extras.prevRangeInfo || computePreviousRange(rangeInfo);
    const prevAgg = aggregateTransactions(
      extras.prevRawTxns || [],
      prevRangeInfo.startDate,
      prevRangeInfo.parsedDays
    );
    const prevSummary = buildSummaryObject(prevAgg.metrics, prevRangeInfo, 0);
    const comparison = buildPeriodComparison(summary, prevRangeInfo, prevSummary);
    const sessionBreakdown = aggregateSessionBreakdown(
      extras.rentalSessions || [],
      rangeInfo.startDate,
      rangeInfo.endDate
    );

    const chartGranularity = overviewAgg.chartGranularity || 'daily';
    const chartData = mergeSessionWalletRevenueIntoChart(
      overviewAgg.chartData,
      extras.rentalSessions || [],
      rangeInfo.startDate,
      rangeInfo.endDate,
      chartGranularity
    );

    return {
      summary,
      comparison,
      sessionBreakdown,
      chartGranularity,
      chartData,
      analytics: {
        paymentMethods: formatPaymentMethods(overviewAgg.pmMap),
        goodsComboPaymentMethods: formatPaymentMethods(overviewAgg.goodsComboPmMap),
        topItems: soldItems.slice(0, 5),
        allItems: soldItems,
        topMembers: formattedMembers.slice(0, 5),
        allMembers: formattedMembers,
        topSpendingMembers: formattedSpendingMembers.slice(0, 5),
        allSpendingMembers: formattedSpendingMembers
      }
    };
  }

  async _loadWalletsTab(rangeInfo, metrics, query, basePage, limit) {
    const walletType = this._normalizeUpperFilter(query.walletType) || 'ALL';
    const movementType = this._normalizeUpperFilter(query.movementType) || 'ALL';
    const search = query.search ? String(query.search).trim() : '';
    const realPage = parsePositiveInt(query.realPage, basePage);
    const bonusPage = parsePositiveInt(query.bonusPage, basePage);
    const { realSummary, bonusSummary } = buildWalletSummaries(metrics);

    const emptyPage = { count: 0, rows: [] };
    const [realRes, bonusRes] = await Promise.all([
      this._fetchOptional(
        walletType !== 'BONUS',
        () =>
          this.repository.getRealWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: realPage,
            limit,
            movementType,
            search
          }),
        emptyPage
      ),
      this._fetchOptional(
        walletType !== 'REAL',
        () =>
          this.repository.getBonusWalletTransactionsPaginated(rangeInfo.startDate, rangeInfo.endDate, {
            page: bonusPage,
            limit,
            movementType,
            search
          }),
        emptyPage
      )
    ]);

    return {
      walletType,
      movementType,
      search,
      realWallet: {
        summary: realSummary,
        transactions: formatPaginatedResult(realRes, realPage, limit, (tx) => formatTransactionRow(tx))
      },
      bonusWallet: {
        summary: bonusSummary,
        transactions: formatPaginatedResult(bonusRes, bonusPage, limit, (tx) => formatTransactionRow(tx))
      }
    };
  }

  async _loadOperationsTab(rangeInfo, metrics, query, basePage, limit) {
    const supportPage = parsePositiveInt(query.supportPage, basePage);
    const feedbackPage = parsePositiveInt(query.feedbackPage, 1);
    const feedbackLimit = Math.min(limit, 10);
    const refundPage = parsePositiveInt(query.refundPage, basePage);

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
    const supportSummary = buildSupportSummary(rawSupportList, metrics);

    return {
      supportSummary,
      feedbacks: formatPaginatedResult(feedbackPaginated, feedbackPage, feedbackLimit, formatSupportRequestRow),
      support: {
        summary: supportSummary,
        requests: formatPaginatedResult(supportPaginated, supportPage, limit, formatSupportRequestRow)
      },
      refunds: {
        summary: buildRefundSummary(metrics, supportSummary),
        transactions: formatPaginatedResult(refundPaginated, refundPage, limit, (tx) =>
          formatTransactionRow(tx, reversedCodeSet)
        )
      }
    };
  }

  _buildPeriodMetadata(rangeInfo, prevRangeInfo) {
    return {
      days: rangeInfo.parsedDays,
      startDate: rangeInfo.startDateText,
      endDate: rangeInfo.endDateText,
      displayStartDate: formatFullDateVN(rangeInfo.startDate),
      displayEndDate: formatFullDateVN(rangeInfo.endDate),
      comparisonLabel: prevRangeInfo.comparisonLabel || 'So với kỳ liền trước',
      previousStartDate: formatFullDateVN(prevRangeInfo.startDate),
      previousEndDate: formatFullDateVN(prevRangeInfo.endDate),
      startDateTime: rangeInfo.startDateTimeText,
      endDateTime: rangeInfo.endDateTimeText
    };
  }

  // API GET /api/reports/revenue
  async getRevenueReport(days = 7, startDateParam = null, endDateParam = null) {
    const rangeInfo = resolveDateRange(days, startDateParam, endDateParam);
    const prevRangeInfo = computePreviousRange(rangeInfo);
    const [rawTxns, prevRawTxns, rawOrderItems, topMemberRows, topSpendingRows, rentalSessions] =
      await Promise.all([
        this.repository.getCompletedTransactionsForOverview(rangeInfo.startDate, rangeInfo.endDate),
        this.repository.getCompletedTransactionsForOverview(prevRangeInfo.startDate, prevRangeInfo.endDate),
        this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
        this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        this._safeFetchTopSpendingMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        this._safeFetchRentalSessions(rangeInfo.startDate, rangeInfo.endDate)
      ]);

    const overviewAgg = aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);
    const soldItems = aggregateSoldItems(rawOrderItems);
    return this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
      prevRangeInfo,
      prevRawTxns,
      rentalSessions,
      topSpendingRows
    });
  }

  // API GET /api/reports/details
  async getDetailedReport(query = {}) {
    const rangeInfo = resolveDateRange(query.days, query.startDate, query.endDate);
    const prevRangeInfo = computePreviousRange(rangeInfo, query.preset);
    const flags = this._resolveTabFlags(query.tab);
    const basePage = parsePositiveInt(query.page, 1);
    const ordersPage = parsePositiveInt(query.ordersPage, basePage);
    const comboOrdersPage = parsePositiveInt(query.comboOrdersPage, 1);
    const orderKind = this._normalizeUpperFilter(query.orderKind) || 'ALL';
    const limit = parsePositiveInt(query.limit, 20, 100);
    const needItems = flags.needOverview || flags.needRevenue;

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [
      prevRawTxns,
      rentalSessions,
      rawOrderItems,
      rawComboOrders,
      lowStockRaw,
      topMemberRows,
      topSpendingRows,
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
        flags.needOverview,
        () => this._safeFetchTopSpendingMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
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

    const soldItems = needItems ? aggregateSoldItems(rawOrderItems) : [];
    const soldCombos = flags.needRevenue ? aggregateSoldCombos(rawComboOrders) : [];
    const lowStockItems = flags.needRevenue ? formatLowStockItems(lowStockRaw) : [];

    return {
      tab: flags.tab,
      period: this._buildPeriodMetadata(rangeInfo, prevRangeInfo),
      overview: flags.needOverview
        ? this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
            prevRangeInfo,
            prevRawTxns,
            rentalSessions,
            topSpendingRows
          })
        : null,
      revenue: flags.needRevenue
        ? buildRevenueTabSection({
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
        : null,
      wallets,
      operations
    };
  }

  // Xuất Excel đa sheet theo tham số sections tùy chọn
  async exportRevenueExcel(days = 7, startDateParam = null, endDateParam = null, sectionsParam = null, presetParam = null) {
    const sections = parseExcelSections(sectionsParam);
    const rangeInfo = resolveDateRange(days, startDateParam, endDateParam);
    const prevRangeInfo = computePreviousRange(rangeInfo, presetParam);
    const needOverview = sections.includes('overview');
    const needRevenue = sections.includes('revenue');
    const needItemsSection = sections.includes('items');
    const needWallets = sections.includes('wallets');
    const needItems = needOverview || needItemsSection;
    const needRevenueSection = needRevenue || needItemsSection;

    const rawTxns = await this.repository.getCompletedTransactionsForOverview(
      rangeInfo.startDate,
      rangeInfo.endDate
    );
    const overviewAgg = aggregateTransactions(rawTxns, rangeInfo.startDate, rangeInfo.parsedDays);

    const [
      prevRawTxns,
      rentalSessions,
      rawOrderItems,
      rawComboOrders,
      lowStockRaw,
      topMemberRows,
      topSpendingRows,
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
        needOverview || needWallets,
        () => this._safeFetchRentalSessions(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        needItems,
        () => this.repository.getSoldOrderItemsRaw(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(
        needRevenueSection,
        () => this._safeFetchSoldCombos(rangeInfo.startDate, rangeInfo.endDate),
        []
      ),
      this._fetchOptional(needItemsSection, () => this._safeFetchLowStockItems(10), []),
      this._fetchOptional(
        needOverview,
        () => this.repository.getTopVipMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        []
      ),
      this._fetchOptional(
        needOverview,
        () => this._safeFetchTopSpendingMembers(rangeInfo.startDate, rangeInfo.endDate, 50),
        []
      ),
      this._fetchOptional(
        needRevenue,
        () => this._loadRevenueTabPaginated(rangeInfo, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
        null
      ),
      this._fetchOptional(
        needRevenue,
        () =>
          this._safeFetchServiceOrders(rangeInfo.startDate, rangeInfo.endDate, {
            page: 1,
            limit: EXCEL_EXPORT_ROW_LIMIT
          }),
        null
      ),
      this._fetchOptional(
        needWallets,
        () => this._loadWalletsTab(rangeInfo, overviewAgg.metrics, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
        null
      ),
      this._fetchOptional(
        sections.includes('operations'),
        () => this._loadOperationsTab(rangeInfo, overviewAgg.metrics, {}, 1, EXCEL_EXPORT_ROW_LIMIT),
        null
      )
    ]);

    const soldItems = needItems ? aggregateSoldItems(rawOrderItems) : [];
    const soldCombos = needRevenueSection ? aggregateSoldCombos(rawComboOrders) : [];
    const lowStockItems = needItemsSection ? formatLowStockItems(lowStockRaw) : [];
    const overview = this._buildOverviewPayload(rangeInfo, overviewAgg, topMemberRows, soldItems, {
      prevRangeInfo,
      prevRawTxns,
      rentalSessions,
      topSpendingRows
    });
    const revenue = needRevenueSection
      ? buildRevenueTabSection({
          categoryBreakdown: overviewAgg.categoryBreakdown,
          revenuePaginated,
          serviceOrdersPaginated,
          page: 1,
          ordersPage: 1,
          limit: EXCEL_EXPORT_ROW_LIMIT,
          soldItems,
          soldCombos,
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