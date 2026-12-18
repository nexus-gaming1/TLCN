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

/**
 * Clears the cached knowledge base (useful for tests or hot-reloading).
 */
function clearKnowledgeBaseCache() {
  cachedKnowledgeBase = null;
}

/**
 * Fetches read-only dynamic context for the authenticated member strictly by memberId (from JWT).
 * Never accepts memberId from untrusted user input.
 * @param {number|string} memberId
 * @returns {Promise<string>}
 */
async function getReadOnlyMemberContext(memberId) {
  if (!memberId) {
    return 'Khách hàng chưa có thông tin hội viên.';
  }

  try {
    const member = await db.Member.findByPk(memberId, {
      include: [
        { model: db.User, as: 'userInfo', attributes: ['username', 'full_name'] },
        { model: db.MembershipRank, attributes: ['name', 'discount_percent'] }
      ]
    });

    if (!member) {
      return 'Không tìm thấy thông tin hội viên.';
    }

    const [activeSession, activeCombo] = await Promise.all([
      db.RentalSession.findOne({
        where: { member_id: memberId, status: 'ACTIVE' },
        include: [{ model: db.Computer, as: 'computer', attributes: ['computer_name', 'status'] }],
        order: [['started_at', 'DESC']]
      }),
      db.ComboTime.findOne({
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
      })
    ]);

    const balanceVnd = Math.floor(Number(member.real_balance || 0)).toLocaleString('vi-VN');
    const points = Number(member.point || 0);
    const rankName = member.MembershipRank?.name || 'Đồng';
    const discount = Number(member.MembershipRank?.discount_percent || 0);
    const displayName = member.userInfo?.full_name || member.userInfo?.username || 'Hội viên';

    let sessionSummary = 'Không có phiên chơi nào đang mở.';
    if (activeSession) {
      const computerName = activeSession.computer?.computer_name || 'Máy đang thuê';
      const isRemote = activeSession.computer?.status === 'REMOTE';
      const sessionTypeText = isRemote ? 'phiên chơi từ xa (Moonlight)' : 'phiên chơi trực tiếp tại quán';
      const billingText = activeSession.billing_mode === 'COMBO' ? 'đang trừ bằng gói Combo' : 'đang tính cước mỗi phút từ số dư ví';
      sessionSummary = `Đang có ${sessionTypeText} trên máy "${computerName}" (${billingText}).`;
    }

    let comboSummary = 'Không có gói Combo đang kích hoạt.';
    if (activeCombo && activeCombo.end_time) {
      const endTimeFormatted = new Date(activeCombo.end_time).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
      const remainingMin = typeof activeCombo.calculateRemainingMinutes === 'function'
        ? activeCombo.calculateRemainingMinutes()
        : 0;
      comboSummary = `Đang có gói Combo còn hiệu lực (còn khoảng ${remainingMin} phút, hết hạn lúc ${endTimeFormatted}).`;
    }

    return [
      `- Tên khách hàng: ${displayName}`,
      `- Mã hội viên: ${memberId}`,
      `- Số dư ví hiện tại: ${balanceVnd}đ`,
      `- Điểm thưởng: ${points} điểm | Hạng thành viên: ${rankName} (giảm ${discount}% giá giờ tiêu chuẩn)`,
      `- Trạng thái phiên chơi: ${sessionSummary}`,
      `- Trạng thái gói Combo: ${comboSummary}`
    ].join('\n');
  } catch (err) {
    console.warn('[AiChatContextService] Failed to load member context:', err.message);
    return 'Tạm thời không lấy được thông tin tài khoản cá nhân.';
  }
}

module.exports = {
  getKnowledgeBaseText,
  clearKnowledgeBaseCache,
  getReadOnlyMemberContext
};
