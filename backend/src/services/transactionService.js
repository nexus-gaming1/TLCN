const TransactionRepository = require('../repositories/transactionRepository');
const MemberRepository = require('../repositories/memberRepository');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentMethodEnum,
  UserStatus
} = require('../constants/enums');
const { ValidationError, NotFoundError, BusinessLogicError } = require('../utils/errors');

const MAX_TRANSACTION_AMOUNT = 100_000_000;
const MIN_TOPUP_AMOUNT = 10_000;
const MIN_ADJUST_AMOUNT = 1_000;
const MAX_TEXT_LENGTH = 500;
const UNSAFE_CONTENT_REGEX = /<script|javascript:|data:\s*text\/html|\0/i;

const PAYMENT_METHOD_ALIAS = Object.freeze({
  CASH: PaymentMethodEnum.CASH,
  VIETQR: PaymentMethodEnum.VIETQR,
  WALLET: PaymentMethodEnum.WALLET,
  POS: PaymentMethodEnum.VIETQR
});

const CATEGORY_ALIAS = Object.freeze({
  MEMBER_TOPUP: TransactionCategory.MEMBER_TOPUP,
  SERVICE_SALE: TransactionCategory.SERVICE_SALE,
  COMBO_PURCHASE: TransactionCategory.COMBO_PURCHASE,
  MEMBER_WITHDRAW: TransactionCategory.MEMBER_WITHDRAW,
  REFUND: TransactionCategory.REFUND,
  BONUS_TOPUP: TransactionCategory.BONUS_TOPUP,
  BONUS_WITHDRAW: TransactionCategory.BONUS_WITHDRAW,
  REFUND_REVERSAL: TransactionCategory.REFUND_REVERSAL,
  OTHER: TransactionCategory.OTHER,
  'NẠP GIỜ CHƠI': TransactionCategory.MEMBER_TOPUP,
  'DỊCH VỤ F&B': TransactionCategory.SERVICE_SALE,
  'COMBO ĐÊM': TransactionCategory.COMBO_PURCHASE,
  'KHÁC': TransactionCategory.OTHER
});

/**
 * Cấu hình nghiệp vụ phân bổ doanh thu & điểm thưởng (Tuân thủ OCP)
 */
const DEFAULT_TRANSACTION_CONFIG = Object.freeze({
  REVENUE_CATEGORIES: [
    TransactionCategory.MEMBER_TOPUP,
    TransactionCategory.SERVICE_SALE,
    TransactionCategory.COMBO_PURCHASE
  ],
  BONUS_POINT_RATE: 1000 // 1,000 VNĐ nạp = 1 Điểm thưởng
});

function validateSafeText(val, fieldLabel) {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val !== 'string') {
    throw new ValidationError(`${fieldLabel} phải là chuỗi ký tự hợp lệ`);
  }
  const trimmed = val.trim();
  if (trimmed.length > MAX_TEXT_LENGTH) {
    throw new ValidationError(`${fieldLabel} không được vượt quá ${MAX_TEXT_LENGTH} ký tự`);
  }
  if (UNSAFE_CONTENT_REGEX.test(trimmed)) {
    throw new ValidationError(`${fieldLabel} chứa nội dung không an toàn`);
  }
  return trimmed;
}

function normalizePaymentMethod(raw) {
  if (!raw) return PaymentMethodEnum.CASH;
  const key = String(raw).trim().toUpperCase();
  if (!PAYMENT_METHOD_ALIAS[key]) {
    throw new ValidationError(`Phương thức thanh toán '${raw}' không hợp lệ`);
  }
  return PAYMENT_METHOD_ALIAS[key];
}

// Khóa chặt giao dịch rút/trừ tiền sửa sai chỉ chấp nhận CASH hoặc VIETQR (khớp UI CreateTopUpModal)
function resolveCounterPaymentMethod(raw, isTopUp) {
  const resolved = normalizePaymentMethod(raw);
  if (!isTopUp && ![PaymentMethodEnum.CASH, PaymentMethodEnum.VIETQR].includes(resolved)) {
    throw new ValidationError(
      'Phương thức giao dịch rút/trừ tiền sửa sai không hợp lệ (Chỉ chấp nhận CASH hoặc VIETQR)'
    );
  }
  return resolved;
}

function normalizeCategory(raw, defaultCategory) {
  if (!raw) return defaultCategory;
  const key = String(raw).trim().toUpperCase();
  return CATEGORY_ALIAS[key] || defaultCategory;
}


/**
 * Kiểm tra số tiền giao dịch tại quầy: phải là số hữu hạn > 0, đạt mức tối thiểu và không vượt trần 100 triệu
 */
function validateTransactionAmount(rawAmount, { minAmount, zeroMsg, minLabel, maxLabel }) {
  const parsedAmount = Number(rawAmount);
  if (
    rawAmount === undefined ||
    rawAmount === null ||
    rawAmount === '' ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount <= 0
  ) {
    throw new ValidationError(zeroMsg);
  }
  if (parsedAmount < minAmount) {
    throw new ValidationError(
      `Số tiền ${minLabel} tối thiểu là ${minAmount.toLocaleString('vi-VN')}đ`
    );
  }
  if (parsedAmount > MAX_TRANSACTION_AMOUNT) {
    throw new ValidationError(
      `Số tiền ${maxLabel} vượt quá hạn mức tối đa (${MAX_TRANSACTION_AMOUNT.toLocaleString('vi-VN')}đ)`
    );
  }
  return parsedAmount;
}

/**
 * Xác nhận hội viên tồn tại, chưa bị xóa mềm và đang ở trạng thái ACTIVE trước khi cho phép giao dịch ví
 */
function assertMemberAccountActive(member) {
  if (!member) {
    throw new NotFoundError('Không tìm thấy tài khoản hội viên');
  }
  const userInfo = member.userInfo;
  if (!userInfo || userInfo.is_deleted) {
    throw new BusinessLogicError('Tài khoản hội viên không tồn tại hoặc đã bị xóa, không thể thực hiện giao dịch');
  }
  if (userInfo.status !== UserStatus.ACTIVE) {
    throw new BusinessLogicError(
      `Tài khoản hội viên đang ở trạng thái ${userInfo.status}, không thể thực hiện giao dịch`
    );
  }
}

/**
 * Chuẩn hóa thông tin định danh hội viên (customer_identifier)
 */
function extractMemberIdentifier(memberId, customerIdentifier, missingMsg) {
  const identifier = memberId || (
    customerIdentifier ? validateSafeText(String(customerIdentifier), 'Mã khách hàng') : ''
  );
  if (!identifier) {
    throw new ValidationError(missingMsg);
  }
  return identifier;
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
      dateRange: filterParams.dateRange || 'all'
    };
    const kpiWhere = typeof this.transactionRepo.buildSearchFilters === 'function'
      ? this.transactionRepo.buildSearchFilters(kpiFilterInput)
      : todayStart;

    const [kpiRow, yesterdayKpiRow] = await Promise.all([
      this.transactionRepo.getTodayKpiMetrics(kpiWhere),
      this.transactionRepo.getYesterdayRevenue(yesterdayStart, todayStart)
    ]);

    const totalRevenueToday = parseFloat(kpiRow?.totalRevenue || 0);
    const yesterdayRevenue = parseFloat(yesterdayKpiRow?.yesterdayRevenue || 0);
    const pcTimeRevenue = parseFloat(kpiRow?.pcTimeRevenue || 0);
    const foodServiceRevenue = parseFloat(kpiRow?.foodServiceRevenue || 0);
    const rawSuccessCount = kpiRow?.successCount !== undefined && kpiRow?.successCount !== null
      ? kpiRow.successCount
      : (kpiRow?.totalTxnCount ?? 0);
    const successCount = parseInt(rawSuccessCount, 10) || 0;
    const pendingCount = parseInt(kpiRow?.pendingCount || 0, 10) || 0;
    const refundedCount = parseInt(kpiRow?.refundedCount || 0, 10) || 0;
    const failedCount = parseInt(kpiRow?.failedCount || 0, 10) || 0;
    const totalTxnCount = parseInt(kpiRow?.totalTxnCount || 0, 10) || 0;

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

  formatTransactionDTO(rows) {
    return rows.map((t) => {
      const userObj = t.memberInfo && t.memberInfo.userInfo ? t.memberInfo.userInfo : null;
      const rankObj = t.memberInfo && t.memberInfo.MembershipRank ? t.memberInfo.MembershipRank : null;
      const staffObj = t.processedBy;

      return {
        id: t.transaction_id,
        txnCode: t.txn_code || `TXN-${String(t.transaction_id).padStart(5, '0')}`,
        type: t.type || TransactionType.INCOME,
        category: t.category || TransactionCategory.MEMBER_TOPUP,
        amount: parseFloat(t.amount || 0),
        paymentMethod: t.payment_method || PaymentMethodEnum.CASH,
        status: t.status || TransactionStatusEnum.COMPLETED,
        memberId: t.used_by,
        memberName: userObj ? userObj.full_name : 'Khách Vãng Lai',
        username: userObj ? userObj.username : 'guest',
        phone: t.memberInfo ? t.memberInfo.phone : '—',
        rankName: rankObj ? rankObj.name : 'Đồng',
        computerName: t.computer_name || '—',
        staffName: staffObj ? staffObj.full_name : (t.staff_name || 'Thu Ngân Quầy'),
        notes: t.notes || t.description || '',
        createdAt: t.created_at
      };
    });
  }

  async getAllTransactions(params = {}) {
    try {
      const safePage = Math.max(1, parseInt(params.page, 10) || 1);
      const safeLimit = Math.min(100, Math.max(1, parseInt(params.limit, 10) || 10));
      const filterParams = { ...params };
      delete filterParams.page;
      delete filterParams.limit;

      const [{ count, rows }, metrics] = await Promise.all([
        this.transactionRepo.findAndCountAllWithAssociations(filterParams, { page: safePage, limit: safeLimit }),
        this.calculateFinancialKPIs(filterParams)
      ]);

      return {
        transactions: this.formatTransactionDTO(rows),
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

  
  //Helper dùng chung: Tìm và khóa bi quan (FOR UPDATE) bản ghi hội viên trong transaction
  _findLockedMember(memberId, identifier, transaction) {
    if (memberId) {
      return this.memberRepo.findMemberWithLock(memberId, transaction);
    }
    if (typeof this.memberRepo.findMemberByIdentifierWithLock === 'function') {
      return this.memberRepo.findMemberByIdentifierWithLock(identifier, transaction);
    }
    return this.memberRepo.findMemberWithLock(identifier, transaction);
  }

  
   //Helper kiểm tra hợp lệ đầu vào cho giao dịch Nạp / Rút số dư tài khoản tại quầy (CC = 7)
  _validateCounterInput(data, isTopUp) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ValidationError('Dữ liệu giao dịch không hợp lệ');
    }
    const {
      member_id,
      customer_identifier,
      amount,
      description,
      notes,
      category,
      payment_method,
      processed_by
    } = data;

    const actionNoun = isTopUp ? 'nạp' : 'rút';
    const parsedAmount = validateTransactionAmount(amount, {
      minAmount: isTopUp ? MIN_TOPUP_AMOUNT : MIN_ADJUST_AMOUNT,
      zeroMsg: `Số tiền ${actionNoun} không hợp lệ (phải lớn hơn 0)`,
      minLabel: actionNoun,
      maxLabel: actionNoun
    });

    const identifier = extractMemberIdentifier(
      member_id,
      customer_identifier,
      isTopUp ? 'Thiếu thông tin mã hội viên cần nạp' : 'Thiếu thông tin mã hội viên cần rút tiền'
    );

    if (!processed_by) {
      throw new ValidationError(
        isTopUp
          ? 'Thiếu thông tin nhân viên thu ngân thực hiện nạp tiền (processed_by)'
          : 'Thiếu thông tin nhân viên thu ngân thực hiện rút tiền (processed_by)'
      );
    }

    const safeDescription = validateSafeText(description, 'Mô tả giao dịch');
    const safeNotes = validateSafeText(notes, 'Ghi chú giao dịch');
    // Bắt buộc nhập lý do rõ ràng khi rút/trừ tiền tài khoản để dễ đối soát
    if (!isTopUp && !safeNotes) {
      throw new ValidationError('Vui lòng nhập lý do rõ ràng khi rút tiền tài khoản');
    }

    const resolvedPaymentMethod = resolveCounterPaymentMethod(payment_method, isTopUp);
    const defaultCat = isTopUp ? TransactionCategory.MEMBER_TOPUP : TransactionCategory.MEMBER_WITHDRAW;
    const resolvedCategory = normalizeCategory(category, defaultCat);

    return {
      member_id,
      identifier,
      parsedAmount,
      processed_by,
      safeDescription,
      safeNotes,
      resolvedPaymentMethod,
      resolvedCategory
    };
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

  // Giao dịch thu/chi tại quầy cho số dư tài khoản (Nạp tiền và Trừ tiền sửa sai) (CC = 6)
  async _executeCounterTransaction(data, isTopUp) {
    const validated = this._validateCounterInput(data, isTopUp);

    try {
      return await this.transactionRepo.runInTransaction(async (t) => {
        const member = await this._findLockedMember(validated.member_id, validated.identifier, t);
        assertMemberAccountActive(member);

        const currentBalance = Number.parseFloat(member.real_balance || 0);
        if (isTopUp) {
          member.real_balance = currentBalance + validated.parsedAmount;
          member.point = (member.point || 0) + Math.floor(validated.parsedAmount / this.config.BONUS_POINT_RATE);
          await this._syncMemberRankByPoints(member, t);
        } else {
          if (currentBalance < validated.parsedAmount) {
            throw new BusinessLogicError('Số dư tài khoản không đủ để rút tiền');
          }
          member.real_balance = currentBalance - validated.parsedAmount;
        }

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
          `[Transaction] ${isTopUp ? 'TOPUP' : 'WITHDRAW'} #${newTxn.transaction_id} | member=${member.member_id} | amount=${validated.parsedAmount} | method=${validated.resolvedPaymentMethod} | staff=${validated.processed_by}`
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

  
  //Helper kiểm tra hợp lệ đầu vào cho giao dịch tiền khuyến mãi (Tặng và Thu hồi) (CC = 5)
  _validateBonusInput(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ValidationError('Dữ liệu giao dịch tiền khuyến mãi không hợp lệ');
    }

    const { member_id, customer_identifier, amount, description, notes, processed_by } = data;
    const bonusAmount = validateTransactionAmount(amount, {
      minAmount: MIN_ADJUST_AMOUNT,
      zeroMsg: 'Số tiền miễn phí không hợp lệ (phải lớn hơn 0)',
      minLabel: 'khuyến mãi',
      maxLabel: 'miễn phí'
    });

    const identifier = extractMemberIdentifier(
      member_id,
      customer_identifier,
      'Thiếu thông tin mã hội viên cần cập nhật tiền miễn phí'
    );

    if (!processed_by) {
      throw new ValidationError('Thiếu thông tin nhân viên thực hiện giao dịch tiền miễn phí (processed_by)');
    }

    const safeDescription = validateSafeText(description, 'Mô tả giao dịch');
    const safeNotes = validateSafeText(notes, 'Lý do giao dịch');
    // Bắt buộc có lý do rõ ràng cho cả Tặng lẫn Thu hồi tiền khuyến mãi
    if (!safeNotes) {
      throw new ValidationError('Vui lòng nhập lý do rõ ràng khi điều chỉnh tiền khuyến mãi');
    }

    return { member_id, identifier, bonusAmount, processed_by, safeDescription, safeNotes };
  }

  
  //Giao dịch Tặng / Thu hồi tiền khuyến mãi (Không chặn hội viên đang chơi phiên REMOTE) (CC = 6)
  async createBonusBalanceTransaction(data, isTopUp) {
    const validated = this._validateBonusInput(data);
    
    return this.transactionRepo.runInTransaction(async (t) => {
      const member = await this._findLockedMember(validated.member_id, validated.identifier, t);
      assertMemberAccountActive(member);

      const currentBonusBalance = Number.parseFloat(member.bonus_balance || 0);
      if (!isTopUp && currentBonusBalance < validated.bonusAmount) {
        throw new BusinessLogicError('Số dư miễn phí không đủ để trừ');
      }

      member.bonus_balance = isTopUp
        ? currentBonusBalance + validated.bonusAmount
        : currentBonusBalance - validated.bonusAmount;

      await this.memberRepo.saveMember(member, t);

      const actionLabel = isTopUp ? 'Tặng' : 'Thu hồi';
      const memberName = member.userInfo ? member.userInfo.full_name : 'hội viên';

      return this.transactionRepo.create({
        type: isTopUp ? TransactionType.INCOME : TransactionType.EXPENSE,
        category: isTopUp ? TransactionCategory.BONUS_TOPUP : TransactionCategory.BONUS_WITHDRAW,
        amount: validated.bonusAmount,
        payment_method: PaymentMethodEnum.WALLET,
        status: TransactionStatusEnum.COMPLETED,
        description: validated.safeDescription || `${actionLabel} tiền khuyến mãi cho ${memberName}`,
        notes: validated.safeNotes,
        used_by: member.member_id,
        processed_by: validated.processed_by,
        created_at: new Date()
      }, { transaction: t });
    });
  }

  /**
   * Bước 1: Xử lý Nạp Tiền Tự Động dùng chung cho mọi nguồn thanh toán (Internal Standard DTO).
   *
   * @param {Object} payload
   * @param {number} payload.memberId - ID của hội viên cần nạp
   * @param {number} payload.amount - Số tiền nạp thực tế
   * @param {string} [payload.paymentMethod='VIETQR'] - Phương thức thanh toán chuẩn
   * @param {string} payload.referenceCode - Mã tham chiếu/Mã giao dịch ngân hàng duy nhất (Idempotency Key)
   * @param {string} [payload.description] - Mô tả giao dịch
   * @param {string} [payload.notes] - Ghi chú chi tiết
   */

  async processAutoTopUp(payload = {}) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new ValidationError('Dữ liệu nạp tự động không hợp lệ');
    }

    const {
      memberId,
      amount,
      paymentMethod = PaymentMethodEnum.VIETQR,
      referenceCode,
      description,
      notes
    } = payload;

    const parsedMemberId = parseInt(memberId, 10);
    if (!memberId || isNaN(parsedMemberId) || parsedMemberId <= 0) {
      throw new ValidationError('Mã hội viên nạp tiền không hợp lệ');
    }

    const parsedAmount = Number(amount);
    if (amount === undefined || amount === null || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      throw new ValidationError('Số tiền nạp tự động không hợp lệ (phải lớn hơn 0)');
    }
    if (parsedAmount > MAX_TRANSACTION_AMOUNT) {
      throw new ValidationError('Số tiền nạp tự động vượt quá hạn mức tối đa cho phép');
    }

    if (!referenceCode || !String(referenceCode).trim()) {
      throw new ValidationError('Thiếu mã tham chiếu giao dịch (referenceCode/Idempotency Key)');
    }

    const trimmedRef = validateSafeText(String(referenceCode), 'Mã tham chiếu giao dịch');
    const safeDesc = validateSafeText(description, 'Mô tả giao dịch');
    const safeNotes = validateSafeText(notes, 'Ghi chú giao dịch');
    const resolvedMethod = normalizePaymentMethod(paymentMethod);

    try {
      const existingTxn = await this.transactionRepo.findByTxnCode(trimmedRef);
      if (existingTxn) {
        console.warn(`[AutoTopUp] Giao dịch ${trimmedRef} đã được xử lý trước đó. Bỏ qua.`);
        return {
          message: 'Giao dịch đã được xử lý trước đó',
          transaction_id: existingTxn.transaction_id,
          amount_added: 0,
          status: 'ignored'
        };
      }

      return await this.transactionRepo.runInTransaction(async (t) => {
        const member = await this.memberRepo.findMemberWithLock(parsedMemberId, t);

        if (!member) {
          throw new NotFoundError(`Hội viên #${parsedMemberId} không tồn tại trong hệ thống`);
        }

        const pointsAdded = Math.floor(parsedAmount / this.config.BONUS_POINT_RATE);
        member.real_balance = parseFloat(member.real_balance || 0) + parsedAmount;
        member.point = (member.point || 0) + pointsAdded;
        await this._syncMemberRankByPoints(member, t);
        await this.memberRepo.saveMember(member, t);

        const newTxn = await this.transactionRepo.create({
          type: TransactionType.INCOME,
          category: TransactionCategory.MEMBER_TOPUP,
          amount: parsedAmount,
          payment_method: resolvedMethod,
          status: TransactionStatusEnum.COMPLETED,
          txn_code: trimmedRef,
          description: safeDesc || `[Tự động nạp tiền] Nạp ${parsedAmount.toLocaleString('vi-VN')}đ cho hội viên #${parsedMemberId} (${member.userInfo ? member.userInfo.full_name : ''})`,
          notes: safeNotes,
          used_by: parsedMemberId,
          processed_by: null,
          created_at: new Date()
        }, { transaction: t });

        console.info(`[AutoTopUp] Success #${newTxn.transaction_id} | ref=${trimmedRef} | member=${parsedMemberId} | amount=${parsedAmount}`);
        return {
          transaction_id: newTxn.transaction_id,
          member_id: member.member_id,
          username: member.userInfo ? member.userInfo.username : '',
          full_name: member.userInfo ? member.userInfo.full_name : '',
          amount_added: parsedAmount,
          new_real_balance: parseFloat(member.real_balance),
          points_added: pointsAdded
        };
      });
    } catch (error) {
      console.error(`[AutoTopUp] Failed for ref=${trimmedRef}:`, error.message);
      throw error;
    }
  }

  async refundTransaction(transactionId, reason) {
    if (transactionId === undefined || transactionId === null || String(transactionId).trim() === '' || isNaN(Number(transactionId)) || Number(transactionId) <= 0) {
      throw new ValidationError('Mã giao dịch hoàn tiền không hợp lệ');
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      throw new ValidationError('Lý do hoàn tiền không được để trống');
    }
    const safeReason = validateSafeText(reason, 'Lý do hoàn tiền');

    try {
      return await this.transactionRepo.runInTransaction(async (t) => {
        const txn = await this.transactionRepo.findByIdWithLock(transactionId, t);

        if (!txn) {
          return null;
        }

        if (txn.status === TransactionStatusEnum.REFUNDED) {
          throw new BusinessLogicError('Giao dịch này đã được hoàn tiền trước đó');
        }

        if (txn.category === TransactionCategory.MEMBER_TOPUP && txn.used_by) {
          const member = await this.memberRepo.findMemberWithLock(txn.used_by, t);

          if (member) {
            const currentBal = parseFloat(member.real_balance || 0);
            const refundAmt = parseFloat(txn.amount || 0);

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
