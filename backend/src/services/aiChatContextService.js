const fs = require('fs');
const path = require('path');
const db = require('../models');

const KNOWLEDGE_BASE_PATH = path.resolve(__dirname, '../../../docs/CUSTOMER_AI_KNOWLEDGE_BASE.md');

let cachedKnowledgeBase = null;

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
    balanceVnd: `${Math.floor(realBalance).toLocaleString('vi-VN')}đ`,
    bonusBalanceVnd: `${Math.floor(bonusBalance).toLocaleString('vi-VN')}đ`,
    totalPlayableBalanceVnd: `${Math.floor(totalPlayableBalance).toLocaleString('vi-VN')}đ`,
    points: Number(member.point || 0),
    rankName: member.MembershipRank?.name || 'Đồng',
    discountPercent: Number(member.MembershipRank?.discount_percent || 0)
  };
}

/**
 * Read-only Tool 2: Active rental session (local vs remote Moonlight, computer name, billing mode).
 * Strictly scoped by authenticated memberId from JWT.
 */
async function getMyActiveSession(memberId) {
  if (!memberId) {
    return { hasActiveSession: false };
  }

  const activeSession = await db.RentalSession.findOne({
    where: { member_id: memberId, status: 'ACTIVE' },
    include: [{ model: db.Computer, as: 'computer', attributes: ['computer_name', 'status'] }],
    order: [['started_at', 'DESC']]
  });

  if (!activeSession) {
    return { hasActiveSession: false, message: 'Hiện không có phiên chơi nào đang mở.' };
  }

  const isRemote = activeSession.computer?.status === 'REMOTE';
  return {
    hasActiveSession: true,
    computerName: activeSession.computer?.computer_name || 'Máy đang thuê',
    sessionType: isRemote ? 'phiên chơi từ xa (Moonlight)' : 'phiên chơi trực tiếp tại quán',
    billingMode:
      activeSession.billing_mode === 'COMBO'
        ? 'đang trừ bằng gói Combo'
        : 'đang tính cước mỗi phút từ số dư ví'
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
  }
];

const TOOL_HANDLERS = {
  get_my_wallet_and_rank: getMyWalletAndRank,
  get_my_active_session: getMyActiveSession,
  get_my_active_combo: getMyActiveCombo,
  get_available_combo_packages: getAvailableComboPackages,
  get_machine_specs_and_zones: getMachineSpecsAndZones
};

/**
 * Executes a read-only tool requested by Gemini, strictly binding memberId from JWT.
 */
async function executeReadOnlyTool(toolName, memberId) {
  const handler = TOOL_HANDLERS[toolName];
  if (!handler) {
    return { error: `Unknown tool: ${toolName}` };
  }
  try {
    return await handler(memberId);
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
  GEMINI_TOOL_DECLARATIONS,
  executeReadOnlyTool
};
