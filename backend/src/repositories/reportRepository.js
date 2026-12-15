const db = require('../models');
const { Op } = require('sequelize');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentStatus,
  PaymentMethodEnum,
  OrderStatus
} = require('../constants/enums');

const PAID_ORDER_PAYMENT_STATUSES = [PaymentStatus.PAID, 'REFUNDED'];

const REVENUE_CATEGORIES = [
  TransactionCategory.MEMBER_TOPUP,
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE,
  TransactionCategory.MEMBER_WITHDRAW,
  TransactionCategory.REFUND,
  TransactionCategory.REFUND_REVERSAL
];

const BONUS_CATEGORIES = [
  TransactionCategory.BONUS_TOPUP,
  TransactionCategory.BONUS_WITHDRAW
];

const WALLET_ACTIVITY_CATEGORIES = [
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE,
  TransactionCategory.REFUND,
  TransactionCategory.REFUND_REVERSAL
];

class ReportRepository {
  constructor(models = db) {
    this.models = models;
    this.sequelize = models.sequelize;
  }

  _buildMemberInclude() {
    return {
      model: this.models.Member,
      as: 'memberInfo',
      required: false,
      include: [
        {
          model: this.models.User,
          as: 'userInfo',
          attributes: ['user_id', 'username', 'full_name'],
          required: false
        }
      ]
    };
  }

  _buildStaffInclude() {
    return {
      model: this.models.User,
      as: 'processedBy',
      attributes: ['user_id', 'username', 'full_name'],
      required: false
    };
  }

  _buildOrderInclude() {
    return {
      model: this.models.ServiceOrder,
      as: 'serviceOrder',
      attributes: ['order_id', 'status', 'payment_status', 'total_amount'],
      required: false
    };
  }

    _buildBonusKeywordConditions() {
    return [
      { description: { [Op.like]: '%bonus%' } },
      { description: { [Op.like]: '%miễn phí%' } },
      { description: { [Op.like]: '%khuyến mãi%' } },
      { notes: { [Op.like]: '%bonus%' } },
      { notes: { [Op.like]: '%miễn phí%' } },
      { notes: { [Op.like]: '%khuyến mãi%' } }
    ];
  }

  // Xây điều kiện lọc biến động số dư chính theo movementType (ALL/TOPUP/SPEND/REFUND/ADJUSTMENT)
  _buildRealWalletMovementCondition(movementType) {
    if (movementType === 'TOPUP') {
      return { category: TransactionCategory.MEMBER_TOPUP };
    }
    if (movementType === 'SPEND') {
      return {
        category: { [Op.in]: [TransactionCategory.SERVICE_SALE, TransactionCategory.COMBO_PURCHASE] },
        payment_method: PaymentMethodEnum.WALLET
      };
    }
    if (movementType === 'REFUND') {
      return {
        category: TransactionCategory.REFUND,
        payment_method: PaymentMethodEnum.WALLET
      };
    }
    if (movementType === 'ADJUSTMENT') {
      return {
        [Op.or]: [
          { category: TransactionCategory.MEMBER_WITHDRAW },
          { category: TransactionCategory.REFUND_REVERSAL, payment_method: PaymentMethodEnum.WALLET }
        ]
      };
    }
    return {
      [Op.or]: [
        {
          category: {
            [Op.in]: [TransactionCategory.MEMBER_TOPUP, TransactionCategory.MEMBER_WITHDRAW]
          }
        },
        {
          category: { [Op.in]: WALLET_ACTIVITY_CATEGORIES },
          payment_method: PaymentMethodEnum.WALLET
        }
      ]
    };
  }

  // Xây điều kiện lọc biến động tiền khuyến mãi theo movementType (ALL/TOPUP/ADJUSTMENT)
  _buildBonusWalletMovementCondition(movementType) {
    const keywordOr = this._buildBonusKeywordConditions();
    if (movementType === 'TOPUP') {
      return {
        [Op.or]: [
          { category: TransactionCategory.BONUS_TOPUP },
          { category: TransactionCategory.OTHER, type: TransactionType.INCOME, [Op.or]: keywordOr }
        ]
      };
    }
    if (movementType === 'ADJUSTMENT') {
      return {
        [Op.or]: [
          { category: TransactionCategory.BONUS_WITHDRAW },
          { category: TransactionCategory.OTHER, type: TransactionType.EXPENSE, [Op.or]: keywordOr }
        ]
      };
    }
    return {
      [Op.or]: [
        { category: { [Op.in]: BONUS_CATEGORIES } },
        { category: TransactionCategory.OTHER, [Op.or]: keywordOr }
      ]
    };
  }

  // Tìm kiếm theo tên/username hội viên, mã giao dịch, mã đơn hàng hoặc nội dung ghi chú
  _buildWalletSearchCondition(search) {
    const clean = String(search || '').trim();
    if (!clean) return null;

    const q = `%${clean}%`;
    const conditions = [
      { '$memberInfo.userInfo.full_name$': { [Op.like]: q } },
      { '$memberInfo.userInfo.username$': { [Op.like]: q } },
      { txn_code: { [Op.like]: q } },
      { description: { [Op.like]: q } },
      { notes: { [Op.like]: q } }
    ];

    const rawNum = clean.startsWith('#') ? clean.slice(1) : clean;
    const numericId = Number.parseInt(rawNum, 10);
    if (!Number.isNaN(numericId) && numericId > 0 && String(numericId) === rawNum) {
      conditions.push({ order_id: numericId }, { transaction_id: numericId });
    }
    return { [Op.or]: conditions };
  }


  // Truy vấn gọn toàn bộ giao dịch COMPLETED trong kỳ để tầng Service gom ngày chuẩn giờ VN
  async getCompletedTransactionsForOverview(startDate, endDate) {
    return this.models.FinancialTransaction.findAll({
      attributes: [
        'transaction_id',
        'txn_code',
        'created_at',
        'type',
        'category',
        'payment_method',
        'amount',
        'description',
        'notes'
      ],
      where: {
        status: TransactionStatusEnum.COMPLETED,
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      order: [['created_at', 'ASC']],
      raw: true
    });
  }

  // Truy vấn danh sách dòng hàng hóa đã bán kèm thông tin tồn kho & danh mục (tránh ONLY_FULL_GROUP_BY)
  async getSoldOrderItemsRaw(startDate, endDate) {
    return this.models.ServiceOrderItem.findAll({
      attributes: [
        'order_id',
        'service_item_id',
        'item_name',
        'quantity',
        'price',
        'is_combo_item',
        'refunded_quantity',
        'restocked_quantity'
      ],
      include: [
        {
          model: this.models.ServiceOrder,
          as: 'order',
          attributes: ['order_id', 'payment_status', 'status', 'created_at'],
          where: {
            payment_status: { [Op.in]: PAID_ORDER_PAYMENT_STATUSES },
            status: { [Op.ne]: OrderStatus.CANCELLED },
            created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
          },
          required: true
        },
        {
          model: this.models.ServiceItem,
          as: 'serviceItem',
          attributes: ['service_item_id', 'track_inventory', 'category_id', 'price'],
          required: false,
          include: [
            {
              model: this.models.ServiceCategory,
              attributes: ['category_id', 'name'],
              required: false
            }
          ]
        }
      ],
      raw: true,
      nest: true
    });
  }

  // Truy vấn Top hội viên nạp tiền nhiều nhất trong kỳ
  async getTopVipMembers(startDate, endDate, limit = 50) {
    const safeLimit = Math.max(1, Number.parseInt(limit, 10) || 50);
    return this.models.FinancialTransaction.findAll({
      attributes: [
        ['used_by', 'memberId'],
        [this.sequelize.col('memberInfo.userInfo.full_name'), 'name'],
        [this.sequelize.col('memberInfo.userInfo.username'), 'username'],
        [this.sequelize.fn('SUM', this.sequelize.col('amount')), 'totalTopup']
      ],
      include: [
        {
          model: this.models.Member,
          as: 'memberInfo',
          attributes: [],
          required: true,
          include: [
            {
              model: this.models.User,
              as: 'userInfo',
              attributes: [],
              required: true
            }
          ]
        }
      ],
      where: {
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        status: TransactionStatusEnum.COMPLETED,
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      group: [
        'FinancialTransaction.used_by',
        'memberInfo.userInfo.user_id',
        'memberInfo.userInfo.full_name',
        'memberInfo.userInfo.username'
      ],
      order: [[this.sequelize.literal('totalTopup'), 'DESC']],
      limit: safeLimit,
      raw: true,
      subQuery: false
    });
  }

  // Tab 2A: Danh sách chi tiết giao dịch doanh thu có phân trang & bộ lọc
  async getRevenueTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, category = null, paymentMethod = null } = options;
    const where = {
      status: TransactionStatusEnum.COMPLETED,
      category: { [Op.in]: REVENUE_CATEGORIES },
      created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
    };

    if (category && REVENUE_CATEGORIES.includes(category)) {
      where.category = category;
    }
    if (paymentMethod && Object.values(PaymentMethodEnum).includes(paymentMethod)) {
      where.payment_method = paymentMethod;
    }

    return this.models.FinancialTransaction.findAndCountAll({
      where,
      include: [
        this._buildMemberInclude(),
        this._buildStaffInclude(),
        this._buildOrderInclude()
      ],
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Tổng hợp các đơn mua gói Combo đã thanh toán trong kỳ (kèm thời lượng & món đi kèm của gói)
  async getSoldCombosRaw(startDate, endDate) {
    return this.models.ServiceOrder.findAll({
      attributes: ['order_id', 'combo_id', 'total_amount', 'created_at'],
      where: {
        combo_id: { [Op.ne]: null },
        payment_status: { [Op.in]: PAID_ORDER_PAYMENT_STATUSES },
        status: { [Op.ne]: OrderStatus.CANCELLED },
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      include: [
        {
          model: this.models.ComboPackage,
          as: 'comboPackage',
          attributes: ['combo_id', 'name', 'price', 'duration_minutes'],
          required: false,
          include: [
            {
              model: this.models.ComboItem,
              as: 'comboItems',
              attributes: ['service_item_id', 'quantity'],
              required: false,
              include: [
                {
                  model: this.models.ServiceItem,
                  as: 'serviceItem',
                  attributes: ['service_item_id', 'name'],
                  required: false
                }
              ]
            }
          ]
        },
        {
          model: this.models.FinancialTransaction,
          as: 'transactions',
          attributes: ['transaction_id', 'type', 'category', 'payment_method', 'amount'],
          required: false
        }
      ],
      order: [['created_at', 'DESC']]
    });
  }

  // Chi tiết đơn dịch vụ lẻ / đơn gói Combo đã hoàn tất thanh toán (hỗ trợ orderKind: ALL | SERVICE | COMBO)
  async getServiceOrdersPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, orderKind = 'ALL' } = options;
    const where = {
      payment_status: { [Op.in]: PAID_ORDER_PAYMENT_STATUSES },
      status: { [Op.ne]: OrderStatus.CANCELLED },
      created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
    };
    if (orderKind === 'SERVICE') {
      where.combo_id = null;
    } else if (orderKind === 'COMBO') {
      where.combo_id = { [Op.ne]: null };
    }

    return this.models.ServiceOrder.findAndCountAll({
      where,
      include: [
        {
          model: this.models.ServiceOrderItem,
          as: 'orderItems',
          attributes: ['order_id', 'service_item_id', 'item_name', 'quantity', 'price', 'is_combo_item'],
          required: false,
          include: [
            {
              model: this.models.ServiceItem,
              as: 'serviceItem',
              attributes: ['service_item_id', 'name', 'track_inventory'],
              required: false
            }
          ]
        },
        {
          model: this.models.Member,
          as: 'member',
          required: false,
          include: [
            {
              model: this.models.User,
              as: 'userInfo',
              attributes: ['user_id', 'username', 'full_name'],
              required: false
            },
            {
              model: this.models.RentalSession,
              as: 'rentalSessions',
              attributes: ['rental_session_id', 'status'],
              where: { status: 'ACTIVE' },
              required: false,
              include: [
                {
                  model: this.models.Computer,
                  as: 'computer',
                  attributes: ['computer_id', 'computer_name'],
                  required: false
                }
              ]
            }
          ]
        },
        {
          model: this.models.User,
          as: 'processedBy',
          attributes: ['user_id', 'username', 'full_name'],
          required: false
        },
        {
          model: this.models.ComboPackage,
          as: 'comboPackage',
          attributes: ['combo_id', 'name', 'price'],
          required: false
        },
        {
          model: this.models.FinancialTransaction,
          as: 'transactions',
          attributes: ['transaction_id', 'type', 'category', 'payment_method', 'amount', 'status'],
          required: false
        }
      ],
      order: [
        ['created_at', 'DESC'],
        ['order_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Tab 3A: Biến động số dư tài khoản chính có phân trang + lọc movementType & search
  async getRealWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, movementType = 'ALL', search = '' } = options;
    const andClauses = [
      { status: TransactionStatusEnum.COMPLETED },
      { created_at: { [Op.gte]: startDate, [Op.lte]: endDate } },
      this._buildRealWalletMovementCondition(movementType)
    ];
    const searchCond = this._buildWalletSearchCondition(search);
    if (searchCond) andClauses.push(searchCond);

    const queryOptions = {
      where: { [Op.and]: andClauses },
      include: [
        this._buildMemberInclude(),
        this._buildStaffInclude(),
        this._buildOrderInclude()
      ],
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    };
    if (searchCond) queryOptions.subQuery = false;
    return this.models.FinancialTransaction.findAndCountAll(queryOptions);
  }

  // Tab 3B: Biến động tiền khuyến mãi có phân trang + lọc movementType & search
  async getBonusWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, movementType = 'ALL', search = '' } = options;
    if (movementType === 'SPEND' || movementType === 'REFUND') {
      return { count: 0, rows: [] };
    }
    const andClauses = [
      { status: TransactionStatusEnum.COMPLETED },
      { created_at: { [Op.gte]: startDate, [Op.lte]: endDate } },
      this._buildBonusWalletMovementCondition(movementType)
    ];
    const searchCond = this._buildWalletSearchCondition(search);
    if (searchCond) andClauses.push(searchCond);

    const queryOptions = {
      where: { [Op.and]: andClauses },
      include: [this._buildMemberInclude(), this._buildStaffInclude()],
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    };
    if (searchCond) queryOptions.subQuery = false;
    return this.models.FinancialTransaction.findAndCountAll(queryOptions);
  }

  // Tab 4A (Tổng hợp): Lấy gọn phiếu hỗ trợ trong kỳ để tính CSAT & đếm theo loại/trạng thái
  async getSupportRequestsSummaryRaw(startDate, endDate) {
    return this.models.SupportRequest.findAll({
      attributes: ['request_id', 'type', 'status', 'rating'],
      where: {
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      raw: true
    });
  }

  // Tab 4A (Danh sách): Lấy danh sách phiếu hỗ trợ / khiếu nại / đánh giá trong kỳ có phân trang
  async getSupportRequestsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, supportType = null, supportStatus = null } = options;
    const where = {
      created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
    };

    if (supportType === 'INCIDENTS') {
      where.type = { [Op.in]: ['MACHINE_SUPPORT', 'ORDER_DISPUTE'] };
    } else if (supportType && supportType !== 'ALL') {
      where.type = supportType;
    }
    if (supportStatus && supportStatus !== 'ALL') {
      where.status = supportStatus;
    }

    return this.models.SupportRequest.findAndCountAll({
      where,
      include: [
        {
          model: this.models.Member,
          as: 'member',
          required: false,
          include: [
            {
              model: this.models.User,
              as: 'userInfo',
              attributes: ['user_id', 'username', 'full_name'],
              required: false
            }
          ]
        },
        {
          model: this.models.Computer,
          as: 'computer',
          attributes: ['computer_id', 'computer_name'],
          required: false
        },
        {
          model: this.models.ServiceOrder,
          as: 'order',
          attributes: ['order_id', 'status', 'total_amount', 'payment_status'],
          required: false
        },
        {
          model: this.models.User,
          as: 'resolver',
          attributes: ['user_id', 'username', 'full_name'],
          required: false
        }
      ],
      order: [['created_at', 'DESC']],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Tab 4B: Lịch sử Hoàn tiền & Hủy hoàn tiền trong kỳ có phân trang
  async getRefundTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20 } = options;
    return this.models.FinancialTransaction.findAndCountAll({
      where: {
        status: TransactionStatusEnum.COMPLETED,
        category: {
          [Op.in]: [TransactionCategory.REFUND, TransactionCategory.REFUND_REVERSAL]
        },
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      include: [
        this._buildMemberInclude(),
        this._buildStaffInclude(),
        this._buildOrderInclude()
      ],
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Kiểm tra danh sách mã REV-<id> không giới hạn ngày để gắn cờ isReversed chính xác qua mốc 00:00
  async getExistingReversalCodes(reversalCodes = []) {
    if (!Array.isArray(reversalCodes) || reversalCodes.length === 0) {
      return [];
    }
    return this.models.FinancialTransaction.findAll({
      attributes: ['txn_code'],
      where: {
        category: TransactionCategory.REFUND_REVERSAL,
        status: TransactionStatusEnum.COMPLETED,
        txn_code: { [Op.in]: reversalCodes }
      },
      raw: true
    });
  }

  // Lấy các phiên chơi giao với kỳ lọc (gồm cả phiên đang ACTIVE) kèm RemotePairing để tách LOCAL vs REMOTE
  async getRentalSessionsInRange(startDate, endDate) {
    return this.models.RentalSession.findAll({
      attributes: [
        'rental_session_id',
        'computer_id',
        'member_id',
        'billing_mode',
        'status',
        'started_at',
        'last_billed_at',
        'ended_at',
        'total_amount'
      ],
      where: {
        started_at: { [Op.lte]: endDate },
        [Op.or]: [
          { ended_at: { [Op.gte]: startDate } },
          { ended_at: null, status: 'ACTIVE' },
          { ended_at: null, last_billed_at: { [Op.gte]: startDate } }
        ]
      },
      include: [
        {
          model: this.models.RemotePairing,
          as: 'remotePairings',
          attributes: ['id', 'status'],
          required: false
        },
        {
          model: this.models.Computer,
          as: 'computer',
          attributes: ['computer_id', 'computer_name', 'status', 'is_remote_enabled'],
          required: false
        }
      ],
      order: [['started_at', 'ASC']]
    });
  }

  // Lấy danh sách hàng đóng gói đang mở bán nhưng tồn kho chạm ngưỡng thấp (<= threshold)
  async getLowStockServiceItems(threshold = 10) {
    const parsedThreshold = Number.parseInt(threshold, 10);
    const safeThreshold = Number.isNaN(parsedThreshold) ? 10 : Math.max(0, parsedThreshold);
    return this.models.ServiceItem.findAll({
      attributes: [
        'service_item_id',
        'name',
        'price',
        'stock_quantity',
        'track_inventory',
        'is_available',
        'category_id'
      ],
      where: {
        track_inventory: true,
        is_available: true,
        stock_quantity: { [Op.lte]: safeThreshold }
      },
      include: [
        {
          model: this.models.ServiceCategory,
          attributes: ['category_id', 'name'],
          required: false
        }
      ],
      order: [
        ['stock_quantity', 'ASC'],
        ['name', 'ASC']
      ],
      raw: true,
      nest: true
    });
  }
}

module.exports = new ReportRepository();
module.exports.ReportRepository = ReportRepository;