const db = require('../models');
const { Op } = require('sequelize');
const {
  TransactionType,
  TransactionCategory,
  TransactionStatusEnum,
  PaymentMethodEnum,
  OrderStatus
} = require('../constants/enums');
const {
  PAID_ORDER_PAYMENT_STATUSES,
  REVENUE_CATEGORIES,
  SPENDING_TXN_CATEGORIES,
  buildMemberInclude,
  buildRequiredMemberInclude,
  buildStaffInclude,
  buildOrderInclude,
  buildRealWalletMovementCondition,
  buildBonusWalletMovementCondition,
  buildWalletSearchCondition,
  buildSoldCombosInclude,
  buildServiceOrdersInclude,
  buildSupportInclude,
  buildSessionRangeWhere
} = require('./reportQueryBuilder');

function getOrCreateMemberSpend(memberMap, row) {
  const memberId = Number(row.memberId);
  if (!memberId) return null;
  if (!memberMap.has(memberId)) {
    memberMap.set(memberId, {
      memberId,
      name: row.name || 'Hội viên',
      username: row.username || '',
      serviceSpend: 0,
      comboSpend: 0,
      refundDeducted: 0,
      sessionSpend: 0
    });
  }
  return memberMap.get(memberId);
}

function accumulateOrderSpendRow(memberMap, row) {
  const amount = Number.parseFloat(row.totalAmount || 0);
  if (Number.isNaN(amount) || amount <= 0) return;

  const entry = getOrCreateMemberSpend(memberMap, row);
  if (!entry) return;

  if (row.type === TransactionType.INCOME && row.category === TransactionCategory.SERVICE_SALE) {
    entry.serviceSpend += amount;
  } else if (row.type === TransactionType.INCOME && row.category === TransactionCategory.COMBO_PURCHASE) {
    entry.comboSpend += amount;
  } else if (row.type === TransactionType.EXPENSE && row.category === TransactionCategory.REFUND) {
    entry.refundDeducted += amount;
  } else if (row.type === TransactionType.INCOME && row.category === TransactionCategory.REFUND_REVERSAL) {
    entry.refundDeducted -= amount;
  }
}

function accumulateSessionSpendRow(memberMap, row) {
  const sessionSpend = Number.parseFloat(row.sessionSpend || 0);
  if (Number.isNaN(sessionSpend) || sessionSpend <= 0) return;

  const entry = getOrCreateMemberSpend(memberMap, row);
  if (!entry) return;
  entry.sessionSpend += sessionSpend;
}

function mergeSpendingMemberRows(orderRows, sessionRows, safeLimit) {
  const memberMap = new Map();
  for (const row of orderRows || []) {
    accumulateOrderSpendRow(memberMap, row);
  }
  for (const row of sessionRows || []) {
    accumulateSessionSpendRow(memberMap, row);
  }

  return Array.from(memberMap.values())
    .map((item) => {
      const netRefundDeducted = Math.max(0, item.refundDeducted);
      const orderSpend = Math.max(0, item.serviceSpend + item.comboSpend - netRefundDeducted);
      const totalSpend = Math.round((orderSpend + item.sessionSpend) * 100) / 100;
      return {
        memberId: item.memberId,
        name: item.name,
        username: item.username,
        serviceSpend: item.serviceSpend,
        comboSpend: item.comboSpend,
        sessionSpend: Math.round(item.sessionSpend * 100) / 100,
        netRefundDeducted,
        totalSpend
      };
    })
    .filter((item) => item.totalSpend > 0)
    .sort((a, b) => b.totalSpend - a.totalSpend || b.sessionSpend - a.sessionSpend)
    .slice(0, safeLimit);
}

class ReportRepository {
  constructor(models = db) {
    this.models = models;
    this.sequelize = models.sequelize;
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

  // Truy vấn Top hội viên nạp Ví hội viên nhiều nhất trong kỳ
  async getTopVipMembers(startDate, endDate, limit = 50) {
    const safeLimit = Math.max(1, Number.parseInt(limit, 10) || 50);
    return this.models.FinancialTransaction.findAll({
      attributes: [
        ['used_by', 'memberId'],
        [this.sequelize.col('memberInfo.userInfo.full_name'), 'name'],
        [this.sequelize.col('memberInfo.userInfo.username'), 'username'],
        [this.sequelize.fn('SUM', this.sequelize.col('amount')), 'totalTopup']
      ],
      include: [buildRequiredMemberInclude(this.models, 'memberInfo')],
      where: {
        type: TransactionType.INCOME,
        category: TransactionCategory.MEMBER_TOPUP,
        status: TransactionStatusEnum.COMPLETED,
        used_by: { [Op.ne]: null },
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

  // Truy vấn Top hội viên chi tiêu thực tế (Hàng hóa & Dịch vụ + Combo - Hoàn ròng + Giờ chơi PAY_AS_YOU_GO)
  async getTopSpendingMembers(startDate, endDate, limit = 50) {
    const safeLimit = Math.max(1, Number.parseInt(limit, 10) || 50);
    const [orderSpendingRows, sessionSpendingRows] = await Promise.all([
      this.models.FinancialTransaction.findAll({
        attributes: [
          ['used_by', 'memberId'],
          [this.sequelize.col('memberInfo.userInfo.full_name'), 'name'],
          [this.sequelize.col('memberInfo.userInfo.username'), 'username'],
          'type',
          'category',
          [this.sequelize.fn('SUM', this.sequelize.col('amount')), 'totalAmount']
        ],
        include: [buildRequiredMemberInclude(this.models, 'memberInfo')],
        where: {
          status: TransactionStatusEnum.COMPLETED,
          used_by: { [Op.ne]: null },
          category: { [Op.in]: SPENDING_TXN_CATEGORIES },
          created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
        },
        group: [
          'FinancialTransaction.used_by',
          'memberInfo.userInfo.user_id',
          'memberInfo.userInfo.full_name',
          'memberInfo.userInfo.username',
          'FinancialTransaction.type',
          'FinancialTransaction.category'
        ],
        raw: true,
        subQuery: false
      }),
      this.models.RentalSession.findAll({
        attributes: [
          ['member_id', 'memberId'],
          [this.sequelize.col('member.userInfo.full_name'), 'name'],
          [this.sequelize.col('member.userInfo.username'), 'username'],
          [this.sequelize.fn('SUM', this.sequelize.col('RentalSession.total_amount')), 'sessionSpend']
        ],
        include: [buildRequiredMemberInclude(this.models, 'member')],
        where: {
          member_id: { [Op.ne]: null },
          total_amount: { [Op.gt]: 0 },
          ...buildSessionRangeWhere(startDate, endDate)
        },
        group: [
          'RentalSession.member_id',
          'member.userInfo.user_id',
          'member.userInfo.full_name',
          'member.userInfo.username'
        ],
        raw: true,
        subQuery: false
      })
    ]);

    return mergeSpendingMemberRows(orderSpendingRows, sessionSpendingRows, safeLimit);
  }

  // Danh sách chi tiết giao dịch doanh thu có phân trang & bộ lọc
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
        buildMemberInclude(this.models),
        buildStaffInclude(this.models),
        buildOrderInclude(this.models)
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
      include: buildSoldCombosInclude(this.models),
      order: [['created_at', 'DESC']]
    });
  }

  // Chi tiết đơn hàng hóa lẻ / đơn gói Combo đã hoàn tất thanh toán (hỗ trợ orderKind: ALL | SERVICE | COMBO)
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
      include: buildServiceOrdersInclude(this.models),
      order: [
        ['created_at', 'DESC'],
        ['order_id', 'DESC']
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Biến động Ví hội viên có phân trang + lọc movementType & search
  async getRealWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, movementType = 'ALL', search = '' } = options;
    const andClauses = [
      { status: TransactionStatusEnum.COMPLETED },
      { created_at: { [Op.gte]: startDate, [Op.lte]: endDate } },
      buildRealWalletMovementCondition(movementType)
    ];
    const searchCond = buildWalletSearchCondition(search);
    if (searchCond) andClauses.push(searchCond);

    const queryOptions = {
      where: { [Op.and]: andClauses },
      include: [
        buildMemberInclude(this.models),
        buildStaffInclude(this.models),
        buildOrderInclude(this.models)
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

  // Biến động tiền khuyến mãi có phân trang + lọc movementType & search
  async getBonusWalletTransactionsPaginated(startDate, endDate, options = {}) {
    const { page = 1, limit = 20, movementType = 'ALL', search = '' } = options;
    if (movementType === 'SPEND' || movementType === 'REFUND') {
      return { count: 0, rows: [] };
    }
    const andClauses = [
      { status: TransactionStatusEnum.COMPLETED },
      { created_at: { [Op.gte]: startDate, [Op.lte]: endDate } },
      buildBonusWalletMovementCondition(movementType)
    ];
    const searchCond = buildWalletSearchCondition(search);
    if (searchCond) andClauses.push(searchCond);

    const queryOptions = {
      where: { [Op.and]: andClauses },
      include: [buildMemberInclude(this.models), buildStaffInclude(this.models)],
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

  // Lấy gọn phiếu hỗ trợ trong kỳ để tính CSAT & đếm theo loại/trạng thái
  async getSupportRequestsSummaryRaw(startDate, endDate) {
    return this.models.SupportRequest.findAll({
      attributes: ['request_id', 'type', 'status', 'rating'],
      where: {
        created_at: { [Op.gte]: startDate, [Op.lte]: endDate }
      },
      raw: true
    });
  }

  // Danh sách phiếu hỗ trợ / khiếu nại / đánh giá trong kỳ có phân trang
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
      include: buildSupportInclude(this.models),
      order: [['created_at', 'DESC']],
      limit,
      offset: (page - 1) * limit,
      distinct: true
    });
  }

  // Lịch sử Hoàn tiền & Hủy hoàn tiền trong kỳ có phân trang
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
        buildMemberInclude(this.models),
        buildStaffInclude(this.models),
        buildOrderInclude(this.models)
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
      where: buildSessionRangeWhere(startDate, endDate),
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