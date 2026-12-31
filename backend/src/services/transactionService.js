const TransactionRepository = require('../repositories/transactionRepository');
const MemberRepository = require('../repositories/memberRepository');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentMethodEnum
} = require('../constants/enums');
const { ValidationError, BusinessLogicError } = require('../utils/errors');
const { extractTicketId, extractRefundHandlingDetails } = require('./reports/reportFormatter');
const {
  DEFAULT_TRANSACTION_CONFIG,
  assertMemberAccountActive,
  parseStrictPositiveInt,
  normalizeCustomerTransactionQuery,
  validateCounterInput,
  validateBonusInput,
  validateRefundInput
} = require('./transactions/transactionValidator');
const { executeAutoTopUp } = require('./transactions/autoTopUpHelper');

function formatCustomerTransactionDTO(row) {
  const parsedAmount = Number.parseFloat(row.amount || 0);
  return {
    transaction_id: row.transaction_id,
    txn_code: row.txn_code || `TXN-${String(row.transaction_id).padStart(5, '0')}`,
    type: row.type || null,
    category: row.category || null,
    amount: Number.isNaN(parsedAmount) ? 0 : parsedAmount,
    payment_method: row.payment_method || null,
    status: row.status || null,
    description: row.description || '',
    order_id: row.order_id ?? null,
    created_at: row.created_at
  };
}

function parseSummaryAmount(rawValue) {
  const parsed = Number.parseFloat(rawValue || 0);
  return Number.isNaN(parsed) ? 0 : Math.round(parsed);
}

function formatMemberSummary(summaryRow) {
  return {
    totalTopUp: parseSummaryAmount(summaryRow?.totalTopUp),
    totalWalletSpent: parseSummaryAmount(summaryRow?.totalWalletSpent),
    totalDirectSpent: parseSummaryAmount(summaryRow?.totalDirectSpent),
    totalRefunded: Math.max(0, parseSummaryAmount(summaryRow?.totalRefunded)),
    totalCount: Number.parseInt(summaryRow?.totalCount || 0, 10) || 0
  };
}

/**
 * TransactionService
 * Quản lý nghiệp vụ Sổ Cái & Giao Dịch Tài Chính (SOLID & Clean Architecture)
 */
class TransactionService {
  constructor(
    transactionRepo = new TransactionRepository(),
    memberRepo = new MemberRepository(),
    config = DEFAULT_TRANSACTION_CONFIG
  ) {
    this.transactionRepo = transactionRepo;
    this.memberRepo = memberRepo;
    this.config = config;
  }

  buildSearchFilters(params = {}) {
    return this.transactionRepo.buildSearchFilters(params);
  }

  async calculateFinancialKPIs(filterParams = {}) {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const kpiFilterInput = {
      category: filterParams.category,
      paymentMethod: filterParams.paymentMethod,
      status: filterParams.status,
      dateRange: filterParams.dateRange || 'all',
      startDate: filterParams.startDate,
      endDate: filterParams.endDate
    };
    const kpiWhere = typeof this.transactionRepo.buildSearchFilters === 'function'
      ? this.transactionRepo.buildSearchFilters(kpiFilterInput)
      : todayStart;

    const [kpiRow, yesterdayKpiRow] = await Promise.all([
      this.transactionRepo.getTodayKpiMetrics(kpiWhere),
      this.transactionRepo.getYesterdayRevenue(yesterdayStart, todayStart)
    ]);

    const totalRevenueToday = Number.parseFloat(kpiRow?.totalRevenue || 0);
    const yesterdayRevenue = Number.parseFloat(yesterdayKpiRow?.yesterdayRevenue || 0);
    const pcTimeRevenue = Number.parseFloat(kpiRow?.pcTimeRevenue || 0);
    const foodServiceRevenue = Number.parseFloat(kpiRow?.foodServiceRevenue || 0);
    const rawSuccessCount = kpiRow?.successCount !== undefined && kpiRow?.successCount !== null
      ? kpiRow.successCount
      : (kpiRow?.totalTxnCount ?? 0);
    const successCount = Number.parseInt(rawSuccessCount, 10) || 0;
    const pendingCount = Number.parseInt(kpiRow?.pendingCount || 0, 10) || 0;
    const refundedCount = Number.parseInt(kpiRow?.refundedCount || 0, 10) || 0;
    const failedCount = Number.parseInt(kpiRow?.failedCount || 0, 10) || 0;
    const totalTxnCount = Number.parseInt(kpiRow?.totalTxnCount || 0, 10) || 0;

    let vsYesterdayPercent = 0;
    if (yesterdayRevenue > 0) {
      vsYesterdayPercent = Number((((totalRevenueToday - yesterdayRevenue) / yesterdayRevenue) * 100).toFixed(1));
    } else if (totalRevenueToday > 0) {
      vsYesterdayPercent = 100.0;
    }

    const successRate = totalTxnCount > 0 ? Number(((successCount / totalTxnCount) * 100).toFixed(1)) : 100.0;

    return {
      totalRevenueToday,
      yesterdayRevenue,
      vsYesterdayPercent,
      pcTimeRevenue: Math.round(pcTimeRevenue),
      pcTimePercent: totalRevenueToday > 0 ? Number(((pcTimeRevenue / totalRevenueToday) * 100).toFixed(1)) : 0,
      foodServiceRevenue: Math.round(foodServiceRevenue),
      foodServicePercent: totalRevenueToday > 0 ? Number(((foodServiceRevenue / totalRevenueToday) * 100).toFixed(1)) : 0,
      successRate,
      successCount,
      pendingCount,
      refundedCount,
      failedCount,
      totalTxnCount,
      dateRange: kpiFilterInput.dateRange
    };
  }

  _buildRefundMetadata(t, reversedCodeSet) {
    const isRefund = t.category === TransactionCategory.REFUND;
    const isReversal = t.category === TransactionCategory.REFUND_REVERSAL;
    if (!isRefund && !isReversal) {
      return {
        ticketId: null,
        refundSource: null,
        cleanReason: null,
        inventoryHandling: null,
        isReversed: false
      };
    }

    const ticketId = extractTicketId(t);
    const rawReason = t.notes || t.description || '';
    const { cleanReason, inventoryHandling } = extractRefundHandlingDetails(rawReason);
    const isReversed = isRefund && Boolean(reversedCodeSet?.has(`REV-${t.transaction_id}`));

    return {
      ticketId,
      refundSource: ticketId ? 'COMPLAINT' : 'COUNTER',
      cleanReason,
      inventoryHandling,
      isReversed
    };
  }

  formatTransactionDTO(rows, reversedCodeSet = null) {
    return rows.map((t) => {
      const userObj = t.memberInfo && t.memberInfo.userInfo ? t.memberInfo.userInfo : null;
      const rankObj = t.memberInfo && t.memberInfo.MembershipRank ? t.memberInfo.MembershipRank : null;
      const staffObj = t.processedBy;
      const refundMeta = this._buildRefundMetadata(t, reversedCodeSet);

      return {
        id: t.transaction_id,
        txnCode: t.txn_code || `TXN-${String(t.transaction_id).padStart(5, '0')}`,
        type: t.type || TransactionType.INCOME,
        category: t.category || TransactionCategory.MEMBER_TOPUP,
        amount: Number.parseFloat(t.amount || 0),
        paymentMethod: t.payment_method || PaymentMethodEnum.CASH,
        status: t.status || TransactionStatusEnum.COMPLETED,
        memberId: t.used_by,
        memberName: userObj ? userObj.full_name : 'Khách Vãng Lai',
        username: userObj ? userObj.username : 'guest',
        phone: t.memberInfo ? t.memberInfo.phone : '—',
        rankName: rankObj ? rankObj.name : 'Đồng',
        computerName: t.computer_name || '—',
        staffName: staffObj ? staffObj.full_name : (t.staff_name || 'Thu Ngân Quầy'),
        orderId: t.order_id ?? null,
        description: t.description || '',
        notes: t.notes || t.description || '',
        ...refundMeta,
        createdAt: t.created_at
      };
    });
  }

  async getAllTransactions(params = {}) {
    try {
      const safePage = Math.max(1, Number.parseInt(params.page, 10) || 1);
      const safeLimit = Math.min(100, Math.max(1, Number.parseInt(params.limit, 10) || 10));
      const filterParams = { ...params };
      delete filterParams.page;
      delete filterParams.limit;

      const [{ count, rows }, metrics] = await Promise.all([
        this.transactionRepo.findAndCountAllWithAssociations(filterParams, { page: safePage, limit: safeLimit }),
        this.calculateFinancialKPIs(filterParams)
      ]);

      const refundIds = (rows || [])
        .filter((item) => item.category === TransactionCategory.REFUND)
        .map((item) => item.transaction_id);
      const reversedCodeSet =
        refundIds.length > 0 && typeof this.transactionRepo.findReversedTxnCodes === 'function'
          ? await this.transactionRepo.findReversedTxnCodes(refundIds)
          : null;

      return {
        transactions: this.formatTransactionDTO(rows, reversedCodeSet),
        total: count,
        page: safePage,
        totalPages: Math.ceil(count / safeLimit),
        metrics
      };
    } catch (error) {
      console.error('[TransactionService] Lỗi khi tải sổ cái giao dịch:', error.message);
      throw error;
    }
  }

  /**
   * Lấy lịch sử nạp tiền & biến động ví của riêng 1 hội viên (DTO sạch, không lộ notes/processed_by)
   */
  async getMemberTransactions(memberId, query = {}) {
    const parsedMemberId = parseStrictPositiveInt(memberId);
    if (parsedMemberId === null) {
      throw new ValidationError('Mã hội viên không hợp lệ');
    }

    const { filters, page, limit } = normalizeCustomerTransactionQuery(query);
    const summaryPromise =
      typeof this.transactionRepo.getMemberTransactionSummary === 'function'
        ? this.transactionRepo.getMemberTransactionSummary(parsedMemberId, filters)
        : Promise.resolve(null);

    const [{ count, rows }, summaryRow] = await Promise.all([
      this.transactionRepo.findMemberTransactions(parsedMemberId, filters, { page, limit }),
      summaryPromise
    ]);

    const totalItems = Number.parseInt(count, 10) || 0;
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / limit) : 0;

    return {
      items: (rows || []).map(formatCustomerTransactionDTO),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages
      },
      summary: formatMemberSummary(summaryRow)
    };
  }

  // Helper dùng chung: Tìm và khóa bi quan (FOR UPDATE) bản ghi hội viên trong transaction
  _findLockedMember(memberId, identifier, transaction) {
    if (memberId) {
      return this.memberRepo.findMemberWithLock(memberId, transaction);
    }
    if (typeof this.memberRepo.findMemberByIdentifierWithLock === 'function') {
      return this.memberRepo.findMemberByIdentifierWithLock(identifier, transaction);
    }
    return this.memberRepo.findMemberWithLock(identifier, transaction);
  }

  _validateCounterInput(data, isTopUp) {
    return validateCounterInput(data, isTopUp);
  }

  async _syncMemberRankByPoints(member, transaction = null) {
    if (!member || typeof this.memberRepo?.findAllRanks !== 'function') return;
    const ranks = await this.memberRepo.findAllRanks(transaction ? { transaction } : undefined);
    if (!Array.isArray(ranks) || ranks.length === 0) return;

    const currentPoints = Number(member.point || 0);
    const eligibleRanks = ranks
      .filter((r) => currentPoints >= Number(r.required_point || 0))
      .sort((a, b) => Number(b.required_point || 0) - Number(a.required_point || 0));

    if (eligibleRanks.length > 0 && eligibleRanks[0].rank_id !== member.rank_id) {
      member.rank_id = eligibleRanks[0].rank_id;
    }
  }

  // Giao dịch thu/chi tại quầy cho số dư tài khoản (Nạp tiền và Trừ tiền sửa sai)
  async _executeCounterTransaction(data, isTopUp) {
    const validated = this._validateCounterInput(data, isTopUp);

    try {
      return await this.transactionRepo.runInTransaction(async (t) => {
        const member = await this._findLockedMember(validated.member_id, validated.identifier, t);
        assertMemberAccountActive(member);

        const currentBalance = Number.parseFloat(member.real_balance || 0);
        const pointsDelta = Math.floor(validated.parsedAmount / this.config.BONUS_POINT_RATE);
        if (isTopUp) {
          member.real_balance = currentBalance + validated.parsedAmount;
          member.point = (member.point || 0) + pointsDelta;
        } else {
          if (currentBalance < validated.parsedAmount) {
            throw new BusinessLogicError('Số dư tài khoản không đủ để rút tiền');
          }
          member.real_balance = currentBalance - validated.parsedAmount;
          member.point = Math.max(0, (member.point || 0) - pointsDelta);
        }

        await this._syncMemberRankByPoints(member, t);
        await this.memberRepo.saveMember(member, t);

        const memberName = member.userInfo ? member.userInfo.full_name : 'hội viên';
        const defaultDesc = `${isTopUp ? 'Nạp tiền' : 'Rút tiền'} tại quầy cho ${memberName}`;

        const newTxn = await this.transactionRepo.create({
          type: isTopUp ? TransactionType.INCOME : TransactionType.EXPENSE,
          category: validated.resolvedCategory,
          amount: validated.parsedAmount,
          payment_method: validated.resolvedPaymentMethod,
          status: TransactionStatusEnum.COMPLETED,
          description: validated.safeDescription || defaultDesc,
          notes: validated.safeNotes || '',
          used_by: member.member_id,
          processed_by: validated.processed_by,
          created_at: new Date()
        }, { transaction: t });

        console.info(
          `[Transaction] ${isTopUp ? 'TOPUP' : 'WITHDRAW'} #${newTxn.transaction_id} | member=${member.member_id} | amount=${validated.parsedAmount} | points=${member.point} | rank=${member.rank_id} | method=${validated.resolvedPaymentMethod} | staff=${validated.processed_by}`
        );

        return newTxn;
      });
    } catch (error) {
      console.error(`[Transaction] ${isTopUp ? 'TOPUP' : 'WITHDRAW'} failed:`, error.message);
      throw error;
    }
  }

  createTopUpTransaction(data) {
    return this._executeCounterTransaction(data, true);
  }

  createWithdrawTransaction(data) {
    return this._executeCounterTransaction(data, false);
  }

  createBonusTopUpTransaction(data) {
    return this.createBonusBalanceTransaction(data, true);
  }

  createBonusWithdrawTransaction(data) {
    return this.createBonusBalanceTransaction(data, false);
  }

  _validateBonusInput(data) {
    return validateBonusInput(data);
  }

  // Giao dịch Tặng / Thu hồi tiền khuyến mãi (Không chặn hội viên đang chơi phiên REMOTE)
  async createBonusBalanceTransaction(data, isTopUp) {
    const validated = this._validateBonusInput(data);
    const actionMeta = isTopUp
      ? {
          label: 'Tặng',
          type: TransactionType.INCOME,
          category: TransactionCategory.BONUS_TOPUP,
          deltaSign: 1
        }
      : {
          label: 'Thu hồi',
          type: TransactionType.EXPENSE,
          category: TransactionCategory.BONUS_WITHDRAW,
          deltaSign: -1
        };

    return this.transactionRepo.runInTransaction(async (t) => {
      const member = await this._findLockedMember(validated.member_id, validated.identifier, t);
      assertMemberAccountActive(member);

      const currentBonusBalance = Number.parseFloat(member.bonus_balance || 0);
      if (!isTopUp && currentBonusBalance < validated.bonusAmount) {
        throw new BusinessLogicError('Số dư miễn phí không đủ để trừ');
      }

      member.bonus_balance =
        Math.round((currentBonusBalance + (validated.bonusAmount * actionMeta.deltaSign)) * 100) / 100;
      await this.memberRepo.saveMember(member, t);

      const memberName = member.userInfo?.full_name || 'hội viên';

      return this.transactionRepo.create({
        type: actionMeta.type,
        category: actionMeta.category,
        amount: validated.bonusAmount,
        payment_method: PaymentMethodEnum.WALLET,
        status: TransactionStatusEnum.COMPLETED,
        description: validated.safeDescription || `${actionMeta.label} tiền khuyến mãi cho ${memberName}`,
        notes: validated.safeNotes,
        used_by: member.member_id,
        processed_by: validated.processed_by,
        created_at: new Date()
      }, { transaction: t });
    });
  }

  processAutoTopUp(payload = {}) {
    return executeAutoTopUp(
      {
        transactionRepo: this.transactionRepo,
        memberRepo: this.memberRepo,
        config: this.config,
        syncMemberRankByPoints: (member, t) => this._syncMemberRankByPoints(member, t)
      },
      payload
    );
  }

  async refundTransaction(transactionId, reason) {
    const safeReason = validateRefundInput(transactionId, reason);

    try {
      return await this.transactionRepo.runInTransaction(async (t) => {
        const txn = await this.transactionRepo.findByIdWithLock(transactionId, t);

        if (!txn) {
          return null;
        }

        if (txn.status === TransactionStatusEnum.REFUNDED) {
          throw new BusinessLogicError('Giao dịch này đã được hoàn tiền trước đó');
        }

        if (
          txn.status !== TransactionStatusEnum.COMPLETED ||
          txn.type !== TransactionType.INCOME ||
          txn.category !== TransactionCategory.MEMBER_TOPUP
        ) {
          throw new BusinessLogicError('Chỉ hỗ trợ hoàn tiền cho giao dịch nạp ví đã hoàn thành');
        }

        if (txn.used_by) {
          const member = await this.memberRepo.findMemberWithLock(txn.used_by, t);

          if (member) {
            const currentBal = Number.parseFloat(member.real_balance || 0);
            const refundAmt = Number.parseFloat(txn.amount || 0);

            if (currentBal < refundAmt) {
              throw new BusinessLogicError(
                `Số dư tài khoản hội viên không đủ để hoàn tiền (Số dư hiện tại: ${currentBal.toLocaleString()}đ, Số tiền cần hoàn: ${refundAmt.toLocaleString()}đ)`
              );
            }

            member.real_balance = currentBal - refundAmt;
            const pointsEarned = Math.floor(refundAmt / this.config.BONUS_POINT_RATE);
            member.point = Math.max(0, (member.point || 0) - pointsEarned);
            await this._syncMemberRankByPoints(member, t);
            await this.memberRepo.saveMember(member, t);
          }
        }

        txn.status = TransactionStatusEnum.REFUNDED;
        txn.notes = txn.notes ? `${txn.notes} | Lý do hoàn: ${safeReason}` : `Lý do hoàn: ${safeReason}`;
        await this.transactionRepo.save(txn, t);

        console.info(`[Transaction] REFUND #${txn.transaction_id} | amount=${txn.amount} | reason=${safeReason}`);
        return txn;
      });
    } catch (error) {
      console.error(`[Transaction] REFUND failed for #${transactionId}:`, error.message);
      throw error;
    }
  }
}

module.exports = new TransactionService();
module.exports.TransactionService = TransactionService;