const {
  DEFAULT_AVATAR_URL,
  DEFAULT_RANK_NAME,
  SYSTEM_UID_PREFIX
} = require('../constants/profileDefaults');

const MAX_AVATAR_URL_LENGTH = 2048;
const MAX_AVATAR_DATA_URL_LENGTH = 65000; // Fits safely within MySQL TEXT (65,535 bytes)
const DATA_URL_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

/**
 * Profile Data Transfer Object & Response Formatter
 * Formats DB models into UI DTO responses and validates incoming update requests.
 */
class ProfileDto {
  /**
   * Dynamically generate UID based on member_id
   */
  static generateUid(memberId) {
    const validMemberId = memberId ?? 0;
    const paddedId = String(validMemberId).padStart(4, '0');
    return `${SYSTEM_UID_PREFIX}-${paddedId}`;
  }


  /**
   * Format DB model into UI Profile Response DTO object
   */
  static toResponse(member, allRanks = []) {
    if (!member) return null;
    const user = member.userInfo || {};
    const rank = member.MembershipRank || {};

    const rankLevel = Number(rank.rank_level || 1);
    const requiredPoint = Number(rank.required_point || 0);

    // Find next rank in tier hierarchy
    const nextRank = allRanks.find((r) => Number(r.rank_level) === rankLevel + 1) || null;

    const dynamicUid = ProfileDto.generateUid(member.member_id);

    return {
      member_id: member.member_id,
      uid: dynamicUid,
      username: user.username || '',
      avatar_url: user.avatar_url || DEFAULT_AVATAR_URL,
      full_name: user.full_name || '',
      phone: member.phone || '',
      status: user.status || 'ACTIVE',
      rank: {
        rank_id: Number(member.rank_id || 1),
        name: rank.name || DEFAULT_RANK_NAME,
        rank_level: rankLevel,
        required_point: requiredPoint,
        discount_percent: parseFloat(rank.discount_percent || 0),
        next_rank: nextRank ? {
          rank_id: Number(nextRank.rank_id),
          name: nextRank.name,
          rank_level: Number(nextRank.rank_level),
          required_point: Number(nextRank.required_point),
          discount_percent: parseFloat(nextRank.discount_percent || 0)
        } : null
      },
      balances: {
        real_balance: parseFloat(member.real_balance || 0),
        bonus_balance: parseFloat(member.bonus_balance || 0),
        points: Number(member.point || 0)
      }
    };
  }

  /**
   * Validate avatar URL or base64 Data URL against allowed formats and size limits
   */
  static validateAvatarUrl(avatarUrl) {
    if (typeof avatarUrl !== 'string' || !avatarUrl.trim()) {
      return { isValid: false, error: 'Đường dẫn ảnh đại diện không hợp lệ' };
    }

    const trimmed = avatarUrl.trim();

    if (trimmed.startsWith('data:')) {
      if (!DATA_URL_IMAGE_REGEX.test(trimmed)) {
        return {
          isValid: false,
          error: 'Ảnh đại diện chỉ hỗ trợ định dạng PNG, JPG, WEBP hoặc GIF'
        };
      }
      if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) {
        return {
          isValid: false,
          error: 'Kích thước ảnh đại diện quá lớn (tối đa ~48KB sau mã hóa)'
        };
      }
      return { isValid: true, value: trimmed };
    }

    if (trimmed.length > MAX_AVATAR_URL_LENGTH) {
      return { isValid: false, error: 'Đường dẫn ảnh đại diện quá dài (tối đa 2048 ký tự)' };
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return { isValid: false, error: 'Đường dẫn ảnh đại diện phải sử dụng giao thức HTTP hoặc HTTPS' };
      }
      return { isValid: true, value: trimmed };
    } catch {
      return { isValid: false, error: 'Đường dẫn ảnh đại diện không đúng định dạng URL' };
    }
  }

  /**
   * Comprehensive validation for profile update payload
   */
  static validateUpdate(data = {}) {
    const errors = [];

    // 1. Phone validation
    if (data.phone !== undefined && data.phone !== null && data.phone !== '') {
      if (!/^\+?[0-9\s-]{9,15}$/.test(data.phone)) {
        errors.push('Số điện thoại không đúng định dạng (9-15 chữ số)');
      }
    }

    // 2. Avatar validation if included in update payload
    if (data.avatar_url !== undefined && data.avatar_url !== null && data.avatar_url !== '') {
      const avatarCheck = ProfileDto.validateAvatarUrl(data.avatar_url);
      if (!avatarCheck.isValid) {
        errors.push(avatarCheck.error);
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }
}

module.exports = ProfileDto;
