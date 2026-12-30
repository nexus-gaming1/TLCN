const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const db = require('../models');
const { ComputerStatus, RemotePairingStatus } = require('../constants/enums');

const KNOWLEDGE_BASE_PATH = path.resolve(__dirname, '../../../docs/CUSTOMER_AI_KNOWLEDGE_BASE.md');

let cachedKnowledgeBase = null;

function formatVnd(amount) {
  return `${Math.floor(Number(amount || 0)).toLocaleString('vi-VN')}đ`;
}

function formatDateTimeVi(dateValue) {
  if (!dateValue) return null;
  return new Date(dateValue).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

function normalizeLimit(rawLimit, defaultVal = 5, maxVal = 10) {
  const parsed = Number.parseInt(rawLimit, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return defaultVal;
  return Math.min(parsed, maxVal);
}

/**
 * Loads the customer AI knowledge base markdown once and caches it in memory.
 * @returns {string}
 */
function getKnowledgeBaseText() {
  if (cachedKnowledgeBase !== null) {
    return cachedKnowledgeBase;
  }
  try {
    cachedKnowledgeBase = fs.readFileSync(KNOWLEDGE_BASE_PATH, 'utf8');
  } catch (err) {
    console.warn('[AiChatContextService] Could not read CUSTOMER_AI_KNOWLEDGE:', err.message);
    cachedKnowledgeBase = '';
  }
  return cachedKnowledgeBase;
}

function clearKnowledgeBaseCache() {
  cachedKnowledgeBase = null;
}

/**
 * Read-only Tool 1: Wallet balance, reward points, and membership rank.
 * Strictly scoped by authenticated memberId from JWT.
 */
async function getMyWalletAndRank(memberId) {
  if (!memberId) {
    return { found: false, message: 'Không có thông tin hội viên.' };
  }

  const member = await db.Member.findByPk(memberId, {
    include: [
      { model: db.User, as: 'userInfo', attributes: ['username', 'full_name'] },
      { model: db.MembershipRank, attributes: ['name', 'discount_percent'] }
    ]
  });

  if (!member) {
    return { found: false, message: 'Không tìm thấy hồ sơ hội viên.' };
  }

  const realBalance = Number(member.real_balance || 0);
  const bonusBalance = Number(member.bonus_balance || 0);
  const totalPlayableBalance = realBalance + bonusBalance;

  return {
    found: true,
    displayName: member.userInfo?.full_name || member.userInfo?.username || 'Hội viên',
    memberId,
    balanceVnd: formatVnd(realBalance),
    bonusBalanceVnd: formatVnd(bonusBalance),
    totalPlayableBalanceVnd: formatVnd(totalPlayableBalance),
    points: Number(member.point || 0),
    rankName: member.MembershipRank?.name || 'Đồng',
    discountPercent: Number(member.MembershipRank?.discount_percent || 0)
  };
}

/**
 * Read-only Tool 2: Active rental session (local vs remote Moonlight, computer name, billing mode, elapsed time).
 * Strictly scoped by authenticated memberId from JWT.
 */
async function getMyActiveSession(memberId) {
  if (!memberId) {
    return { hasActiveSession: false };
  }

  const sessionIncludes = [
    { model: db.Computer, as: 'computer', attributes: ['computer_name', 'status'] }
  ];
  if (db.RemotePairing) {
    sessionIncludes.push({
      model: db.RemotePairing,
      as: 'remotePairings',
      where: {
        status: { [Op.in]: [RemotePairingStatus.PENDING, RemotePairingStatus.CONFIRMING, RemotePairingStatus.PAIRED] }
      },
      required: false
    });
  }

  const activeSession = await db.RentalSession.findOne({
    where: { member_id: memberId, status: 'ACTIVE' },
    include: sessionIncludes,
    order: [['started_at', 'DESC']]
  });

  if (!activeSession) {
    return { hasActiveSession: false, message: 'Hiện không có phiên chơi nào đang mở.' };
  }

  const activePairings = activeSession.remotePairings || [];
  const isRemote = activePairings.length > 0 || activeSession.computer?.status === ComputerStatus.REMOTE;
  const startedAtMs = activeSession.started_at ? new Date(activeSession.started_at).getTime() : null;
  const elapsedMinutes = startedAtMs ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 60000)) : null;

  return {
    hasActiveSession: true,
    computerName: activeSession.computer?.computer_name || 'Máy đang thuê',
    sessionType: isRemote ? 'phiên chơi từ xa (Moonlight)' : 'phiên chơi trực tiếp tại quán',
    billingMode:
      activeSession.billing_mode === 'COMBO'
        ? 'đang trừ bằng gói Combo'
        : 'đang tính cước mỗi phút từ số dư ví',
    startedAtFormatted: formatDateTimeVi(activeSession.started_at),
    elapsedMinutes,
    currentCostVnd: formatVnd(activeSession.total_amount)
  };
}

/**
 * Read-only Tool 3: Active Combo Time package and expiration time.
 * Strictly scoped by authenticated memberId from JWT via ServiceOrder.used_by.
 */
async function getMyActiveCombo(memberId) {
  if (!memberId) {
    return { hasActiveCombo: false };
  }

  const activeCombo = await db.ComboTime.findOne({
    where: { status: 'ACTIVE' },
    include: [
      {
        model: db.ServiceOrder,
        as: 'serviceOrder',
        where: { used_by: memberId },
        attributes: []
      }
    ],
    order: [['end_time', 'DESC']]
  });

  if (!activeCombo || !activeCombo.end_time) {
    return { hasActiveCombo: false, message: 'Hiện không có gói Combo nào đang kích hoạt.' };
  }

  const endTimeFormatted = new Date(activeCombo.end_time).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const remainingMinutes =
    typeof activeCombo.calculateRemainingMinutes === 'function'
      ? activeCombo.calculateRemainingMinutes()
      : 0;

  return {
    hasActiveCombo: true,
    remainingMinutes,
    endTimeFormatted
  };
}

/**
 * Read-only Tool 4: Active Combo Time packages currently available for purchase.
 */
async function getAvailableComboPackages() {
  const packages = await db.ComboPackage.findAll({
    where: { is_active: true },
    order: [['price', 'ASC']],
    limit: 20
  });

  if (!packages.length) {
    return { count: 0, packages: [], message: 'Hiện chưa có gói Combo Time nào đang mở bán.' };
  }

  return {
    count: packages.length,
    packages: packages.map((pkg) => ({
      name: pkg.name,
      priceVnd: `${Math.floor(Number(pkg.price || 0)).toLocaleString('vi-VN')}đ`,
      durationMinutes: Number(pkg.duration_minutes || 0),
      timeWindow:
        pkg.start_time_limit && pkg.end_time_limit
          ? `${String(pkg.start_time_limit).slice(0, 5)} - ${String(pkg.end_time_limit).slice(0, 5)}`
          : 'Mọi khung giờ',
      allowedTier: pkg.allowed_tier ? `Khu vực hạng ${pkg.allowed_tier} trở xuống` : 'Tất cả khu vực',
      description: pkg.description || ''
    }))
  };
}

/**
 * Read-only Tool 5: Computer zones and hardware specifications currently active in the cyber.
 */
async function getMachineSpecsAndZones() {
  const [zones, profiles] = await Promise.all([
    db.ComputerZone.findAll({
      where: { is_deleted: false },
      order: [['tier_level', 'ASC']],
      limit: 20
    }),
    db.HardwareProfile.findAll({
      where: { is_deleted: false, is_active: true },
      include: [{ model: db.ComputerZone, attributes: ['zone_name', 'tier_level'], required: false }],
      order: [['profile_id', 'ASC']],
      limit: 20
    })
  ]);

  return {
    zones: zones.map((z) => ({
      zoneName: z.zone_name,
      tierLevel: z.tier_level,
      description: z.description || ''
    })),
    hardwareProfiles: profiles.map((p) => ({
      profileName: p.profile_name,
      zoneName: p.ComputerZone?.zone_name || 'Chung',
      cpu: p.cpu_model || 'Chưa cập nhật',
      gpu: p.gpu_model || 'Chưa cập nhật',
      ram: p.ram_capacity || 'Chưa cập nhật',
      storage: p.storage_type || 'Chưa cập nhật',
      monitor: p.monitor || 'Chưa cập nhật',
      gear: p.gear || 'Chưa cập nhật'
    }))
  };
}

/**
 * Read-only Tool 6: Recent financial transactions of the authenticated member.
 */
async function getMyRecentTransactions(memberId, args = {}) {
  if (!memberId) {
    return { count: 0, transactions: [], message: 'Không có thông tin hội viên.' };
  }

  const limit = normalizeLimit(args.limit, 5, 10);
  const rows = await db.FinancialTransaction.findAll({
    where: { used_by: memberId },
    order: [['created_at', 'DESC']],
    limit
  });

  return {
    count: rows.length,
    transactions: rows.map((tx) => ({
      type: tx.type,
      category: tx.category,
      amountVnd: formatVnd(tx.amount),
      paymentMethod: tx.payment_method,
      status: tx.status,
      description: tx.description || '',
      createdAtFormatted: formatDateTimeVi(tx.created_at)
    }))
  };
}

/**
 * Read-only Tool 7: Recent rental sessions of the authenticated member.
 */
async function getMyRecentSessions(memberId, args = {}) {
  if (!memberId) {
    return { count: 0, sessions: [], message: 'Không có thông tin hội viên.' };
  }

  const limit = normalizeLimit(args.limit, 5, 10);
  const rows = await db.RentalSession.findAll({
    where: { member_id: memberId },
    include: [{ model: db.Computer, as: 'computer', attributes: ['computer_name'] }],
    order: [['started_at', 'DESC']],
    limit
  });

  return {
    count: rows.length,
    sessions: rows.map((s) => {
      const startMs = s.started_at ? new Date(s.started_at).getTime() : null;
      const endMs = s.ended_at ? new Date(s.ended_at).getTime() : Date.now();
      const durationMinutes = startMs ? Math.max(0, Math.floor((endMs - startMs) / 60000)) : null;
      return {
        computerName: s.computer?.computer_name || 'Máy trạm',
        billingMode: s.billing_mode,
        status: s.status,
        startedAtFormatted: formatDateTimeVi(s.started_at),
        endedAtFormatted: formatDateTimeVi(s.ended_at),
        durationMinutes,
        totalAmountVnd: formatVnd(s.total_amount)
      };
    })
  };
}

/**
 * Read-only Tool 8: Recent F&B and Combo orders of the authenticated member.
 */
async function getMyRecentOrders(memberId, args = {}) {
  if (!memberId) {
    return { count: 0, orders: [], message: 'Không có thông tin hội viên.' };
  }

  const limit = normalizeLimit(args.limit, 5, 10);
  const rows = await db.ServiceOrder.findAll({
    where: { used_by: memberId },
    include: [
      {
        model: db.ServiceOrderItem,
        as: 'orderItems',
        attributes: ['item_name', 'quantity', 'price', 'is_combo_item']
      },
      {
        model: db.ComboPackage,
        as: 'comboPackage',
        attributes: ['name']
      }
    ],
    order: [['created_at', 'DESC']],
    limit
  });

  return {
    count: rows.length,
    orders: rows.map((order) => ({
      orderId: order.order_id,
      status: order.status,
      paymentStatus: order.payment_status,
      totalAmountVnd: formatVnd(order.total_amount),
      comboPackageName: order.comboPackage?.name || null,
      items: (order.orderItems || []).map((item) => ({
        name: item.item_name,
        quantity: item.quantity,
        priceVnd: formatVnd(item.price),
        isComboItem: Boolean(item.is_combo_item)
      })),
      cancelReason: order.cancel_reason || null,
      createdAtFormatted: formatDateTimeVi(order.created_at)
    }))
  };
}

/**
 * Read-only Tool 9: Recent support requests / feedback submitted by the authenticated member.
 */
async function getMySupportRequests(memberId, args = {}) {
  if (!memberId) {
    return { count: 0, requests: [], message: 'Không có thông tin hội viên.' };
  }

  const limit = normalizeLimit(args.limit, 5, 10);
  const rows = await db.SupportRequest.findAll({
    where: { member_id: memberId },
    order: [['created_at', 'DESC']],
    limit
  });

  return {
    count: rows.length,
    requests: rows.map((req) => ({
      title: req.title,
      type: req.type,
      status: req.status,
      resolutionNote: req.resolution_note || null,
      createdAtFormatted: formatDateTimeVi(req.created_at)
    }))
  };
}

/**
 * Read-only Tool 10: Active hourly pricing plans across zones (local and remote).
 */
async function getHourlyPricingPlans() {
  const plans = await db.PricingPlan.findAll({
    where: { is_active: true, is_deleted: false },
    include: [
      {
        model: db.ComputerZone,
        attributes: ['zone_name', 'tier_level'],
        through: { attributes: [] },
        required: false
      }
    ],
    order: [['price_per_hour', 'ASC']],
    limit: 30
  });

  if (!plans.length) {
    return { count: 0, plans: [], message: 'Hiện chưa có bảng giá thuê theo giờ đang áp dụng.' };
  }

  const localPrices = plans
    .filter((p) => p.plan_type === 'LOCAL')
    .map((p) => Number(p.price_per_hour || 0));
  const remotePrices = plans
    .filter((p) => p.plan_type === 'REMOTE')
    .map((p) => Number(p.price_per_hour || 0));

  return {
    count: plans.length,
    cheapestLocalVnd: localPrices.length ? formatVnd(Math.min(...localPrices)) : null,
    cheapestRemoteVnd: remotePrices.length ? formatVnd(Math.min(...remotePrices)) : null,
    plans: plans.map((p) => ({
      name: p.name,
      pricePerHourVnd: formatVnd(p.price_per_hour),
      planType: p.plan_type === 'REMOTE' ? 'Thuê từ xa (Moonlight)' : 'Chơi tại quán',
      timeWindow:
        p.start_time && p.end_time
          ? `${String(p.start_time).slice(0, 5)} - ${String(p.end_time).slice(0, 5)}`
          : 'Mọi khung giờ',
      zones: (p.ComputerZones || []).map((z) => z.zone_name)
    }))
  };
}

/**
 * Read-only Tool 11: Search available games in the cyber by keyword.
 */
async function searchGames(_memberId, args = {}) {
  const rawKeyword = typeof args.keyword === 'string' ? args.keyword.trim() : '';
  const keyword = rawKeyword.slice(0, 80);

  const where = { is_deleted: false, is_available: true };
  if (keyword) {
    where.name = { [Op.like]: `%${keyword}%` };
  }

  const games = await db.Game.findAll({
    where,
    include: [
      { model: db.GameCategory, attributes: ['name'], required: false },
      { model: db.Computer, attributes: ['computer_id'], through: { attributes: [] }, required: false }
    ],
    order: [['name', 'ASC']],
    limit: 20
  });

  if (games.length === 0 && keyword) {
    const fallbackGames = await db.Game.findAll({
      where: { is_deleted: false, is_available: true },
      attributes: ['name'],
      order: [['name', 'ASC']],
      limit: 15
    });
    return {
      found: false,
      keyword,
      count: 0,
      games: [],
      availableGameSamples: fallbackGames.map((g) => g.name),
      message: `Không tìm thấy game khớp chính xác với "${keyword}".`
    };
  }

  return {
    found: games.length > 0,
    keyword: keyword || null,
    count: games.length,
    games: games.map((g) => ({
      name: g.name,
      category: g.GameCategory?.name || 'Khác',
      isRemoteSupported: Boolean(g.is_remote_supported),
      installedComputerCount: Array.isArray(g.Computers) ? g.Computers.length : 0
    }))
  };
}

/**
 * Read-only Tool 12: F&B menu items currently available for ordering at the cyber.
 */
async function getFnbMenu(_memberId, args = {}) {
  const rawKeyword = typeof args.keyword === 'string' ? args.keyword.trim() : '';
  const keyword = rawKeyword.slice(0, 80);
  const rawCategory = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';

  const where = { is_available: true };
  if (keyword) {
    where.name = { [Op.like]: `%${keyword}%` };
  }

  const rows = await db.ServiceItem.findAll({
    where,
    include: [{ model: db.ServiceCategory, attributes: ['name'], required: false }],
    order: [['price', 'ASC']],
    limit: 40
  });

  const inStockRows = rows.filter((item) => {
    const tracksStock = item.track_inventory !== false;
    const hasStock = !tracksStock || Number(item.stock_quantity || 0) > 0;
    if (!hasStock) return false;
    if (!rawCategory) return true;
    return (item.ServiceCategory?.name || '').toLowerCase().includes(rawCategory);
  });

  if (inStockRows.length === 0 && keyword) {
    const fallbackRows = await db.ServiceItem.findAll({
      where: { is_available: true },
      attributes: ['name', 'price', 'track_inventory', 'stock_quantity'],
      order: [['price', 'ASC']],
      limit: 15
    });
    const availableSamples = fallbackRows
      .filter((item) => item.track_inventory === false || Number(item.stock_quantity || 0) > 0)
      .map((item) => `${item.name} (${formatVnd(item.price)})`);

    return {
      found: false,
      keyword,
      count: 0,
      items: [],
      availableSamples,
      message: `Hiện chưa tìm thấy món nào khớp với "${keyword}".`
    };
  }

  const prices = inStockRows.map((item) => Number(item.price || 0));
  return {
    found: inStockRows.length > 0,
    keyword: keyword || null,
    count: inStockRows.length,
    cheapestItemVnd: prices.length ? formatVnd(Math.min(...prices)) : null,
    items: inStockRows.map((item) => ({
      name: item.name,
      category: item.ServiceCategory?.name || 'Khác',
      priceVnd: formatVnd(item.price),
      inStock: true
    }))
  };
}

/**
 * Gemini Function Declarations (read-only tools, no member_id parameter exposed to the LLM).
 */
const GEMINI_TOOL_DECLARATIONS = [
  {
    name: 'get_my_wallet_and_rank',
    description:
      'Lấy số dư ví chính, số dư ví khuyến mãi, tổng số dư dùng cho giờ chơi lẻ, điểm thưởng, hạng thành viên và phần trăm giảm giá của khách hàng đang đăng nhập.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'get_my_active_session',
    description:
      'Kiểm tra khách hàng có đang mở phiên chơi nào không (chơi tại quán hay chơi từ xa Moonlight), tên máy và cách tính tiền.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'get_my_active_combo',
    description:
      'Kiểm tra gói Combo Time đang kích hoạt của khách hàng, số phút còn lại và thời điểm hết hạn.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'get_available_combo_packages',
    description:
      'Lấy danh sách các gói Combo Time đang mở bán (tên gói, giá tiền, số phút, khung giờ áp dụng, hạng khu vực).',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'get_machine_specs_and_zones',
    description:
      'Lấy danh sách các khu vực máy và cấu hình phần cứng hiện có (CPU, GPU/VGA, RAM, ổ cứng, màn hình, gear).',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'get_my_recent_transactions',
    description:
      'Lấy lịch sử giao dịch nạp tiền, trừ tiền giờ chơi, mua combo hoặc đặt đồ ăn gần đây của khách hàng đang đăng nhập.',
    parameters: {
      type: 'OBJECT',
      properties: {
        limit: {
          type: 'INTEGER',
          description: 'Số lượng giao dịch gần nhất cần xem (mặc định 5, tối đa 10).'
        }
      }
    }
  },
  {
    name: 'get_my_recent_sessions',
    description:
      'Lấy lịch sử các phiên thuê máy gần đây của khách hàng đang đăng nhập (tên máy, thời lượng, tổng tiền).',
    parameters: {
      type: 'OBJECT',
      properties: {
        limit: {
          type: 'INTEGER',
          description: 'Số lượng phiên chơi gần nhất cần xem (mặc định 5, tối đa 10).'
        }
      }
    }
  },
  {
    name: 'get_my_recent_orders',
    description:
      'Lấy lịch sử đơn đặt đồ ăn/thức uống (F&B) và đơn mua gói Combo gần đây của khách hàng đang đăng nhập, kèm trạng thái và lý do hủy nếu có.',
    parameters: {
      type: 'OBJECT',
      properties: {
        limit: {
          type: 'INTEGER',
          description: 'Số lượng đơn hàng gần nhất cần xem (mặc định 5, tối đa 10).'
        }
      }
    }
  },
  {
    name: 'get_my_support_requests',
    description:
      'Lấy danh sách các phiếu hỗ trợ, báo lỗi hoặc phản hồi gần đây của khách hàng đang đăng nhập và trạng thái xử lý.',
    parameters: {
      type: 'OBJECT',
      properties: {
        limit: {
          type: 'INTEGER',
          description: 'Số lượng phiếu hỗ trợ gần nhất cần xem (mặc định 5, tối đa 10).'
        }
      }
    }
  },
  {
    name: 'get_hourly_pricing_plans',
    description:
      'Lấy bảng giá thuê máy theo giờ đang áp dụng (chơi tại quán và thuê từ xa Moonlight), mức giá rẻ nhất, khung giờ và khu vực áp dụng.',
    parameters: {
      type: 'OBJECT',
      properties: {}
    }
  },
  {
    name: 'search_games',
    description:
      'Tìm kiếm các game hiện có tại quán theo tên (hoặc liệt kê game nếu bỏ trống từ khóa), kèm thể loại và khả năng chơi từ xa.',
    parameters: {
      type: 'OBJECT',
      properties: {
        keyword: {
          type: 'STRING',
          description: 'Tên game cần tìm (ví dụ: Valorant, League of Legends, CS2). Chuẩn hóa chính tả trước khi tìm.'
        }
      }
    }
  },
  {
    name: 'get_fnb_menu',
    description:
      'Lấy thực đơn đồ ăn/thức uống (F&B) hiện đang bán và còn hàng tại quán, có thể lọc theo tên món hoặc danh mục.',
    parameters: {
      type: 'OBJECT',
      properties: {
        keyword: {
          type: 'STRING',
          description: 'Từ khóa tên món ăn/đồ uống cần tìm (bỏ trống để xem toàn bộ menu).'
        },
        category: {
          type: 'STRING',
          description: 'Tên danh mục món (ví dụ: Đồ ăn, Nước uống) nếu muốn lọc.'
        }
      }
    }
  }
];

const TOOL_HANDLERS = {
  get_my_wallet_and_rank: getMyWalletAndRank,
  get_my_active_session: getMyActiveSession,
  get_my_active_combo: getMyActiveCombo,
  get_available_combo_packages: getAvailableComboPackages,
  get_machine_specs_and_zones: getMachineSpecsAndZones,
  get_my_recent_transactions: getMyRecentTransactions,
  get_my_recent_sessions: getMyRecentSessions,
  get_my_recent_orders: getMyRecentOrders,
  get_my_support_requests: getMySupportRequests,
  get_hourly_pricing_plans: getHourlyPricingPlans,
  search_games: searchGames,
  get_fnb_menu: getFnbMenu
};

/**
 * Executes a read-only tool requested by Gemini, strictly binding memberId from JWT.
 */
async function executeReadOnlyTool(toolName, memberId, args = {}) {
  const handler = TOOL_HANDLERS[toolName];
  if (!handler) {
    return { error: `Unknown tool: ${toolName}` };
  }
  try {
    return await handler(memberId, args && typeof args === 'object' ? args : {});
  } catch (err) {
    console.warn(`[AiChatContextService] Tool "${toolName}" failed:`, err.message);
    return { error: 'Tạm thời không truy xuất được dữ liệu tài khoản.' };
  }
}

module.exports = {
  getKnowledgeBaseText,
  clearKnowledgeBaseCache,
  getMyWalletAndRank,
  getMyActiveSession,
  getMyActiveCombo,
  getAvailableComboPackages,
  getMachineSpecsAndZones,
  getMyRecentTransactions,
  getMyRecentSessions,
  getMyRecentOrders,
  getMySupportRequests,
  getHourlyPricingPlans,
  searchGames,
  getFnbMenu,
  GEMINI_TOOL_DECLARATIONS,
  executeReadOnlyTool
};
