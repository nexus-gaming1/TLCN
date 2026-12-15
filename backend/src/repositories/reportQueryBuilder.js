const { Op } = require('sequelize');
const {
  TransactionType,
  TransactionCategory,
  PaymentStatus,
  PaymentMethodEnum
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

const SPENDING_TXN_CATEGORIES = [
  TransactionCategory.SERVICE_SALE,
  TransactionCategory.COMBO_PURCHASE,
  TransactionCategory.REFUND,
  TransactionCategory.REFUND_REVERSAL
];

function buildMemberInclude(models) {
  return {
    model: models.Member,
    as: 'memberInfo',
    required: false,
    include: [
      {
        model: models.User,
        as: 'userInfo',
        attributes: ['user_id', 'username', 'full_name'],
        required: false
      }
    ]
  };
}

function buildRequiredMemberInclude(models, alias = 'memberInfo') {
  return {
    model: models.Member,
    as: alias,
    attributes: [],
    required: true,
    include: [
      {
        model: models.User,
        as: 'userInfo',
        attributes: [],
        required: true
      }
    ]
  };
}

function buildStaffInclude(models) {
  return {
    model: models.User,
    as: 'processedBy',
    attributes: ['user_id', 'username', 'full_name'],
    required: false
  };
}

function buildOrderInclude(models) {
  return {
    model: models.ServiceOrder,
    as: 'serviceOrder',
    attributes: ['order_id', 'status', 'payment_status', 'total_amount'],
    required: false
  };
}

function buildBonusKeywordConditions() {
  return [
    { description: { [Op.like]: '%bonus%' } },
    { description: { [Op.like]: '%miễn phí%' } },
    { description: { [Op.like]: '%khuyến mãi%' } },
    { notes: { [Op.like]: '%bonus%' } },
    { notes: { [Op.like]: '%miễn phí%' } },
    { notes: { [Op.like]: '%khuyến mãi%' } }
  ];
}

function buildRealWalletMovementCondition(movementType) {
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

function buildBonusWalletMovementCondition(movementType) {
  const keywordOr = buildBonusKeywordConditions();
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

function buildWalletSearchCondition(search) {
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

function buildSoldCombosInclude(models) {
  return [
    {
      model: models.ComboPackage,
      as: 'comboPackage',
      attributes: ['combo_id', 'name', 'price', 'duration_minutes'],
      required: false,
      include: [
        {
          model: models.ComboItem,
          as: 'comboItems',
          attributes: ['service_item_id', 'quantity'],
          required: false,
          include: [
            {
              model: models.ServiceItem,
              as: 'serviceItem',
              attributes: ['service_item_id', 'name'],
              required: false
            }
          ]
        }
      ]
    },
    {
      model: models.FinancialTransaction,
      as: 'transactions',
      attributes: ['transaction_id', 'type', 'category', 'payment_method', 'amount'],
      required: false
    }
  ];
}

function buildServiceOrdersInclude(models) {
  return [
    {
      model: models.ServiceOrderItem,
      as: 'orderItems',
      attributes: ['order_id', 'service_item_id', 'item_name', 'quantity', 'price', 'is_combo_item'],
      required: false,
      include: [
        {
          model: models.ServiceItem,
          as: 'serviceItem',
          attributes: ['service_item_id', 'name', 'track_inventory'],
          required: false
        }
      ]
    },
    {
      model: models.Member,
      as: 'member',
      required: false,
      include: [
        {
          model: models.User,
          as: 'userInfo',
          attributes: ['user_id', 'username', 'full_name'],
          required: false
        },
        {
          model: models.RentalSession,
          as: 'rentalSessions',
          attributes: ['rental_session_id', 'status'],
          where: { status: 'ACTIVE' },
          required: false,
          include: [
            {
              model: models.Computer,
              as: 'computer',
              attributes: ['computer_id', 'computer_name'],
              required: false
            }
          ]
        }
      ]
    },
    buildStaffInclude(models),
    {
      model: models.ComboPackage,
      as: 'comboPackage',
      attributes: ['combo_id', 'name', 'price'],
      required: false
    },
    {
      model: models.FinancialTransaction,
      as: 'transactions',
      attributes: ['transaction_id', 'type', 'category', 'payment_method', 'amount', 'status'],
      required: false
    }
  ];
}

function buildSupportInclude(models) {
  return [
    {
      model: models.Member,
      as: 'member',
      required: false,
      include: [
        {
          model: models.User,
          as: 'userInfo',
          attributes: ['user_id', 'username', 'full_name'],
          required: false
        }
      ]
    },
    {
      model: models.Computer,
      as: 'computer',
      attributes: ['computer_id', 'computer_name'],
      required: false
    },
    {
      model: models.ServiceOrder,
      as: 'order',
      attributes: ['order_id', 'status', 'total_amount', 'payment_status'],
      required: false
    },
    {
      model: models.User,
      as: 'resolver',
      attributes: ['user_id', 'username', 'full_name'],
      required: false
    }
  ];
}

function buildSessionRangeWhere(startDate, endDate) {
  return {
    started_at: { [Op.lte]: endDate },
    [Op.or]: [
      { ended_at: { [Op.gte]: startDate } },
      { ended_at: null, status: 'ACTIVE' },
      { ended_at: null, last_billed_at: { [Op.gte]: startDate } }
    ]
  };
}

module.exports = {
  PAID_ORDER_PAYMENT_STATUSES,
  REVENUE_CATEGORIES,
  BONUS_CATEGORIES,
  WALLET_ACTIVITY_CATEGORIES,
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
};