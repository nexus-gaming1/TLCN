const { Op } = require('sequelize');
const db = require('../models');

// Các cột User cần lấy để kiểm tra danh tính, trạng thái khóa và xóa mềm
const USER_PROFILE_ATTRIBUTES = [
  'user_id',
  'username',
  'email',
  'google_id',
  'avatar_url',
  'full_name',
  'role',
  'status',
  'is_deleted'
];

/**
 * MemberRepository
 * Tầng truy vấn CSDL chuyên biệt cho hồ sơ Hội viên (Member) và Tài khoản (User).
 */
class MemberRepository {
  constructor(models = db) {
    this.models = models;
  }

  /**
   * Cấu hình JOIN bảng User bắt buộc chưa bị xóa mềm (is_deleted = false)
   */
  _buildActiveUserInclude() {
    return {
      model: this.models.User,
      as: 'userInfo',
      required: true,
      where: { is_deleted: false },
      attributes: USER_PROFILE_ATTRIBUTES
    };
  }

  /**
   * Tìm hội viên theo ID kèm thông tin User (chưa xóa mềm) và Hạng thành viên
   */
  findById(memberId) {
    return this.models.Member.findByPk(memberId, {
      include: [
        this._buildActiveUserInclude(),
        {
          model: this.models.MembershipRank,
          attributes: ['rank_id', 'name', 'required_point', 'rank_level', 'discount_percent']
        }
      ]
    });
  }

  /**
   * Tìm tài khoản User theo user_id
   */
  findUserById(userId) {
    return this.models.User.findByPk(userId);
  }

  /**
   * Tìm tài khoản User theo email
   */
  findUserByEmail(email) {
    return this.models.User.findOne({
      where: { email, is_deleted: false }
    });
  }

  /**
   * Lưu thay đổi của bản ghi User
   */
  saveUser(userInstance) {
    return userInstance.save();
  }

  /**
   * Thu hồi toàn bộ Refresh Token của tài khoản sau khi đổi mật khẩu
   */
  revokeUserRefreshTokens(userId) {
    if (!this.models.RefreshToken || typeof this.models.RefreshToken.update !== 'function') {
      return Promise.resolve([0]);
    }
    return this.models.RefreshToken.update(
      { is_revoked: true },
      { where: { user_id: userId } }
    );
  }

  /**
   * Tìm hội viên theo ID kèm Khóa bi quan (SELECT ... FOR UPDATE)
   * Lý do dùng khóa: Ngăn 2 giao dịch cùng lúc cộng/trừ ví gây sai lệch số dư (Race Condition).
   */
  findMemberWithLock(memberId, transaction = null) {
    const options = {
      include: [this._buildActiveUserInclude()]
    };
    if (transaction) {
      options.transaction = transaction;
      options.lock = transaction.LOCK ? transaction.LOCK.UPDATE : true;
    }
    return this.models.Member.findByPk(memberId, options);
  }

  /**
   * Tìm và khóa hội viên theo 1 trong 3 thông tin: member_id, số điện thoại, hoặc username.
   * Luôn loại trừ tài khoản đã xóa mềm (is_deleted = false).
   */
  async findMemberByIdentifierWithLock(identifier, transaction = null) {
    const trimmed = String(identifier || '').trim();
    if (!trimmed) return null;

    // Nếu chuỗi chỉ toàn chữ số, ưu tiên thử tìm theo mã member_id trước
    if (/^\d+$/.test(trimmed)) {
      const parsedId = Number.parseInt(trimmed, 10);
      if (Number.isSafeInteger(parsedId) && parsedId > 0) {
        const byId = await this.findMemberWithLock(parsedId, transaction);
        if (byId) return byId;
      }
    }

    // Nếu không khớp ID (ví dụ đó là SĐT hoặc username), tìm theo phone HOẶC username
    const options = {
      include: [this._buildActiveUserInclude()],
      where: {
        [Op.or]: [
          { phone: trimmed },
          { '$userInfo.username$': trimmed }
        ]
      }
    };
    if (transaction) {
      options.transaction = transaction;
      options.lock = transaction.LOCK ? transaction.LOCK.UPDATE : true;
    }
    return this.models.Member.findOne(options);
  }

  /**
   * Lưu thay đổi của bản ghi Member (có hỗ trợ chạy trong DB Transaction)
   */
  saveMember(memberInstance, transaction = null) {
    return memberInstance.save(transaction ? { transaction } : undefined);
  }

  /**
   * Lấy toàn bộ danh sách hội viên chưa bị xóa mềm
   */
  findAll() {
    return this.models.Member.findAll({
      include: [
        this._buildActiveUserInclude(),
        {
          model: this.models.MembershipRank
        }
      ],
      order: [['member_id', 'ASC']]
    });
  }

  /**
   * Lấy toàn bộ hạng hội viên sắp theo cấp bậc tăng dần
   */
  findAllRanks() {
    return this.models.MembershipRank.findAll({
      order: [['rank_level', 'ASC']]
    });
  }
}

module.exports = MemberRepository;