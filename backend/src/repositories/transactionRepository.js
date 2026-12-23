const db = require('../models');
const { Op } = require('sequelize');

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CUSTOMER_SAFE_ATTRIBUTES = [
  'transaction_id',
  'txn_code',
  'type',
  'category',
  'amount',
  'payment_method',
  'status',
  'description',
  'order_id',
  'created_at'
];

// Chỉ các danh mục doanh thu thực mới được cộng vào Tổng Doanh Thu (loại trừ BONUS_TOPUP / OTHER)
const REVENUE_AMOUNT_CASE_SQL = `
  CASE
    WHEN \`type\` = 'INCOME'
      AND \`category\` IN ('MEMBER_TOPUP', 'SERVICE_SALE', 'COMBO_PURCHASE')
      AND \`status\` = 'COMPLETED'
    THEN \`amount\`
    ELSE 0
  END
`;

function parseBoundaryDate(rawDate, isEndOfDay) {
  if (!rawDate) return null;
  if (rawDate instanceof Date) {
    return Number.isNaN(rawDate.getTime()) ? null : rawDate;
  }
  const text = String(rawDate).trim();
  if (!text) return null;
  const isoString = DATE_ONLY_PATTERN.test(text)
    ? `${text}${isEndOfDay ? 'T23:59:59.999+07:00' : 'T00:00:00.000+07:00'}`
    : text;
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function applyDateFilter(whereClause, { dateRange, startDate, endDate }) {
  const startBound = parseBoundaryDate(startDate, false);
  const endBound = parseBoundaryDate(endDate, true);

  if (startBound || endBound) {
    const createdAtFilter = {};
    if (startBound) createdAtFilter[Op.gte] = startBound;
    if (endBound) createdAtFilter[Op.lte] = endBound;
    whereClause.created_at = createdAtFilter;
    return;
  }

  if (!dateRange || dateRange === 'all') return;
  const now = new Date();
  const start = new Date();
  if (dateRange === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (dateRange === '7days') {
    start.setDate(now.getDate() - 7);
  } else if (dateRange === '30days') {
    start.setDate(now.getDate() - 30);
  }
  whereClause.created_at = { [Op.gte]: start };
}

function parseStrictPositiveInt(rawValue) {
  if (rawValue === undefined || rawValue === null) return null;
  const text = String(rawValue).trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function applySearchFilter(whereClause, search) {
  if (!search || !String(search).trim()) return;
  const trimmedSearch = String(search).trim();
  const q = `%${trimmedSearch}%`;
  const searchOr = [];

  // Phân tích mã giao dịch TXN-XXXXX hoặc số ID (tuyến tính, tránh backtracking S5852)
  const matchTxn = /txn-(\d+)/i.exec(trimmedSearch);
  if (matchTxn) {
    searchOr.push({ transaction_id: Number.parseInt(matchTxn[1], 10) });
  } else if (/^\d+$/.test(trimmedSearch)) {
    searchOr.push({ transaction_id: Number.parseInt(trimmedSearch, 10) });
  }

  searchOr.push({ txn_code: { [Op.like]: q } });
  searchOr.push({ '$memberInfo.phone$': { [Op.like]: q } });
  searchOr.push({ '$memberInfo.userInfo.full_name$': { [Op.like]: q } });

  whereClause[Op.or] = searchOr;
}

/**
 * TransactionRepository
 * Đóng gói toàn bộ thao tác truy vấn CSDL cho FinancialTransaction (Tuân thủ DIP & Repository Pattern)
 */
class TransactionRepository {
  constructor(models = db) {
    this.models = models;
    this.sequelize = models.sequelize;
  }

  /**
   * Xây dựng mệnh đề WHERE từ params nghiệp vụ (Ẩn giấu chi tiết Sequelize Op khỏi tầng Service)
   */
  buildSearchFilters(filters = {}) {
    const { memberId, usedBy, type, category, paymentMethod, status, dateRange, startDate, endDate, search } =
      filters;
    const whereClause = {};

    const parsedMemberId = parseStrictPositiveInt(memberId ?? usedBy);
    if (parsedMemberId !== null) {
      whereClause.used_by = parsedMemberId;
    }

    if (type && type !== 'all') whereClause.type = String(type).toUpperCase().trim();
    if (category && category !== 'all') whereClause.category = String(category).toUpperCase().trim();
    if (paymentMethod && paymentMethod !== 'all') {
      whereClause.payment_method = String(paymentMethod).toUpperCase().trim();
    }
    if (status && status !== 'all') whereClause.status = String(status).toUpperCase().trim();

    applyDateFilter(whereClause, { dateRange, startDate, endDate });
    applySearchFilter(whereClause, search);

    return whereClause;
  }

  /**
   * Truy vấn danh sách giao dịch có phân trang và quan hệ đầy đủ (Member, User, Rank)
   */
  async findAndCountAllWithAssociations(filters = {}, pagination = {}) {
    const whereClause = this.buildSearchFilters(filters);
    const safePage = Math.max(1, Number.parseInt(pagination.page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number.parseInt(pagination.limit, 10) || 10));
    const offset = (safePage - 1) * safeLimit;

    const includeQuery = [
      {
        model: this.models.Member,
        as: 'memberInfo',
        include: [
          {
            model: this.models.User,
            as: 'userInfo',
            attributes: ['user_id', 'username', 'full_name']
          },
          {
            model: this.models.MembershipRank,
            attributes: ['rank_id', 'name']
          }
        ]
      },
      {
        model: this.models.User,
        as: 'processedBy',
        attributes: ['user_id', 'username', 'full_name']
      }
    ];

    return await this.models.FinancialTransaction.findAndCountAll({
      where: whereClause,
      include: includeQuery,
      order: [['transaction_id', 'DESC']],
      limit: safeLimit,
      offset,
      subQuery: false
    });
  }

 /**
   * Truy vấn lịch sử giao dịch ví của riêng 1 hội viên (luôn khóa cứng used_by, chỉ chọn cột an toàn)
   */
  async findMemberTransactions(memberId, filters = {}, pagination = {}) {
    const safeMemberId = parseStrictPositiveInt(memberId);
    const whereClause = this.buildSearchFilters({ ...filters, search: undefined, memberId: safeMemberId });
    whereClause.used_by = safeMemberId;

    const safePage = Math.max(1, Number.parseInt(pagination.page, 10) || 1);
    const safeLimit = Math.min(50, Math.max(1, Number.parseInt(pagination.limit, 10) || 10));
    const offset = (safePage - 1) * safeLimit;

    return await this.models.FinancialTransaction.findAndCountAll({
      where: whereClause,
      attributes: CUSTOMER_SAFE_ATTRIBUTES,
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit: safeLimit,
      offset
    });
  }

  /**
   * Thống kê tổng hợp biến động ví của riêng 1 hội viên (luôn khóa cứng used_by = memberId)
   */
  async getMemberTransactionSummary(memberId, filters = {}) {
    const safeMemberId = parseStrictPositiveInt(memberId);
    const whereClause = this.buildSearchFilters({ ...filters, search: undefined, memberId: safeMemberId });
    whereClause.used_by = safeMemberId;

    return await this.models.FinancialTransaction.findOne({
      attributes: [
        [this.sequelize.fn('COUNT', this.sequelize.col('transaction_id')), 'totalCount'],
        [
          this.sequelize.fn(
            'SUM',
            this.sequelize.literal(
              "CASE WHEN `category` = 'MEMBER_TOPUP' AND `status` = 'COMPLETED' THEN `amount` ELSE 0 END"
            )
          ),
          'totalTopUp'
        ],
        [
          this.sequelize.fn(
            'SUM',
            this.sequelize.literal(
              "CASE WHEN `category` IN ('SERVICE_SALE', 'COMBO_PURCHASE') AND `payment_method` = 'WALLET' AND `status` = 'COMPLETED' THEN `amount` ELSE 0 END"
            )
          ),
          'totalWalletSpent'
        ],
        [
          this.sequelize.fn(
            'SUM',
            this.sequelize.literal(
              "CASE WHEN `category` IN ('SERVICE_SALE', 'COMBO_PURCHASE') AND COALESCE(`payment_method`, '') != 'WALLET' AND `status` = 'COMPLETED' THEN `amount` ELSE 0 END"
            )
          ),
          'totalDirectSpent'
        ],
        [
          this.sequelize.fn(
            'SUM',
            this.sequelize.literal(
              "CASE WHEN `category` = 'REFUND' AND `status` = 'COMPLETED' THEN `amount` WHEN `category` = 'REFUND_REVERSAL' AND `status` = 'COMPLETED' THEN -`amount` ELSE 0 END"
            )
          ),
          'totalRefunded'
        ]
      ],
      where: whereClause,
      raw: true
    });
  }

  /**
   * Truy vấn danh sách giao dịch có phân trang và quan hệ
   */
  async findAndCountAll(options) {
    return await this.models.FinancialTransaction.findAndCountAll(options);
  }

  /**
   * Tìm giao dịch theo Primary Key (ID)
   */
  async findById(transactionId, options = {}) {
    return await this.models.FinancialTransaction.findByPk(transactionId, options);
  }

  /**
   * Tìm giao dịch theo ID kèm Pessimistic Lock trong Transaction
   */
  async findByIdWithLock(transactionId, transaction = null) {
    const options = {};
    if (transaction) {
      options.transaction = transaction;
      options.lock = transaction.LOCK ? transaction.LOCK.UPDATE : true;
    }
    return await this.models.FinancialTransaction.findByPk(transactionId, options);
  }

  /**
   * Lưu thay đổi của entity Transaction
   */
  async save(txnInstance, transaction = null) {
    return await txnInstance.save(transaction ? { transaction } : undefined);
  }

  /**
   * Tìm giao dịch theo mã tham chiếu / mã ngân hàng (txn_code)
   */
  async findByTxnCode(txnCode, options = {}) {
    return await this.models.FinancialTransaction.findOne({
      where: { txn_code: txnCode },
      ...options
    });
  }

  /**
   * Tìm tập mã giao dịch thu hồi hoàn tiền (REV-<id>) tương ứng với danh sách transaction_id
   */
  async findReversedTxnCodes(transactionIds = []) {
    const revCodes = (transactionIds || [])
      .map((id) => parseStrictPositiveInt(id))
      .filter((id) => id !== null)
      .map((id) => `REV-${id}`);
    if (revCodes.length === 0) return new Set();

    const rows = await this.models.FinancialTransaction.findAll({
      attributes: ['txn_code'],
      where: {
        category: 'REFUND_REVERSAL',
        txn_code: { [Op.in]: revCodes }
      },
      raw: true
    });
    return new Set(rows.map((r) => r.txn_code).filter(Boolean));
  }

  /**
   * Tạo mới bản ghi giao dịch tài chính
   */
  async create(data, options = {}) {
    return await this.models.FinancialTransaction.create(data, options);
  }

  /**
   * Tính toán các chỉ số KPI tài chính bằng SQL Aggregation (hỗ trợ lọc theo khoảng thời gian/bộ lọc)
   */
  async getTodayKpiMetrics(whereOrDateStart) {
    const whereClause = whereOrDateStart instanceof Date
      ? { created_at: { [Op.gte]: whereOrDateStart } }
      : (whereOrDateStart && typeof whereOrDateStart === 'object' ? whereOrDateStart : {});

    return await this.models.FinancialTransaction.findOne({
      attributes: [
        [this.sequelize.fn('COUNT', this.sequelize.col('transaction_id')), 'totalTxnCount'],
        [this.sequelize.fn('SUM', this.sequelize.literal(REVENUE_AMOUNT_CASE_SQL)), 'totalRevenue'],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE 
              WHEN \`category\` = 'MEMBER_TOPUP' AND \`status\` = 'COMPLETED' THEN \`amount\` 
              WHEN \`category\` = 'COMBO_PURCHASE' AND \`status\` = 'COMPLETED' THEN \`amount\` * 0.65 
              ELSE 0 
            END
          `)),
          'pcTimeRevenue'
        ],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE 
              WHEN \`category\` = 'SERVICE_SALE' AND \`status\` = 'COMPLETED' THEN \`amount\` 
              WHEN \`category\` = 'COMBO_PURCHASE' AND \`status\` = 'COMPLETED' THEN \`amount\` * 0.35 
              ELSE 0 
            END
          `)),
          'foodServiceRevenue'
        ],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE WHEN \`status\` = 'COMPLETED' THEN 1 ELSE 0 END
          `)),
          'successCount'
        ],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE WHEN \`status\` = 'PENDING' THEN 1 ELSE 0 END
          `)),
          'pendingCount'
        ],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE WHEN \`status\` = 'REFUNDED' THEN 1 ELSE 0 END
          `)),
          'refundedCount'
        ],
        [
          this.sequelize.fn('SUM', this.sequelize.literal(`
            CASE WHEN \`status\` = 'FAILED' THEN 1 ELSE 0 END
          `)),
          'failedCount'
        ]
      ],
      where: whereClause,
      raw: true
    });
  }

  /**
   * Tính toán doanh thu ngày hôm qua để so sánh tăng trưởng
   */
  async getYesterdayRevenue(yesterdayStart, todayStart) {
    return await this.models.FinancialTransaction.findOne({
      attributes: [
        [this.sequelize.fn('SUM', this.sequelize.literal(REVENUE_AMOUNT_CASE_SQL)), 'yesterdayRevenue']
      ],
      where: {
        created_at: {
          [Op.gte]: yesterdayStart,
          [Op.lt]: todayStart
        }
      },
      raw: true
    });
  }

  /**
   * Mở Managed Transaction đảm bảo ACID
   */
  async runInTransaction(callback) {
    return await this.sequelize.transaction(callback);
  }
}

module.exports = TransactionRepository;
