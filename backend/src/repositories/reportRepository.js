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

  _buildRealWalletWhere(startDate, endDate) {
    return {
      status: TransactionStatusEnum.COMPLETED,
      created_at: { [Op.gte]: startDate, [Op.lte]: endDate },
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

  _buildBonusWalletWhere(startDate, endDate) {
    return {
      status: TransactionStatusEnum.COMPLETED,
      created_at: { [Op.gte]: startDate, [Op.lte]: endDate },
      [Op.or]: [
        { category: { [Op.in]: BONUS_CATEGORIES } },
        {
          category: TransactionCategory.OTHER,
          [Op.or]: [
            { description: { [Op.like]: '%bonus%' } },
            { description: { [Op.like]: '%miễn phí%' } },
            { description: { [Op.like]: '%khuyến mãi%' } },
            { notes: { [Op.like]: '%bonus%' } },
            { notes: { [Op.like]: '%miễn phí%' } },
            { notes: { [Op.like]: '%khuyến mãi%' } }
          ]
        }
      ]
    };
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
          attributes: ['service_item_id', 'track_inventory', 'category_id'],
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

  // Tab 3A: Sổ quỹ Ví Real có phân trang
  async getRealWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20 } = options;
    return this.models.FinancialTransaction.findAndCountAll({
      where: this._buildRealWalletWhere(startDate, endDate),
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

  // Tab 3B: Sổ quỹ Ví Bonus (bao gồm dữ liệu cũ category OTHER) có phân trang
  async getBonusWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20 } = options;
    return this.models.FinancialTransaction.findAndCountAll({
      where: this._buildBonusWalletWhere(startDate, endDate),
      include: [this._buildMemberInclude(), this._buildStaffInclude()],
      order: [
        ['created_at', 'DESC'],
        ['transaction_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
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

    if (supportType && supportType !== 'ALL') {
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