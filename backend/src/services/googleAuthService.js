const crypto = require('node:crypto');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');
const db = require('../models');
const authService = require('./authService');
const { UserRole, UserStatus } = require('../constants/enums');
const { ValidationError, ForbiddenError } = require('../utils/errors');

class GoogleAuthService {
  /**
   * Tạo username duy nhất từ tiền tố email khi đăng ký mới qua Google OAuth.
   */
  async generateUniqueUsername(email) {
    const rawPrefix = String(email || 'member').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
    const basePrefix = (rawPrefix || 'member').slice(0, 36);

    const existingBase = await db.User.findOne({ where: { username: basePrefix } });
    if (!existingBase) {
      return basePrefix;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = crypto.randomBytes(3).toString('hex');
      const candidate = `${basePrefix}_${suffix}`.slice(0, 50);
      const exists = await db.User.findOne({ where: { username: candidate } });
      if (!exists) {
        return candidate;
      }
    }

    return `gg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`.slice(0, 50);
  }

  /**
   * Đăng nhập hoặc tự động tạo hội viên mới (MEMBER) từ hồ sơ Google OAuth2.
   */
  async loginWithGoogle({ googleId, email, fullName, avatarUrl }) {
    if (!googleId || !email) {
      throw new ValidationError('Thông tin tài khoản Google không hợp lệ.');
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const includeMember = [{
      model: db.Member,
      as: 'memberProfile',
      include: [{ model: db.MembershipRank }]
    }];

    const user = await db.User.findOne({
      where: {
        [Op.or]: [
          { google_id: googleId },
          { email: normalizedEmail }
        ]
      },
      include: includeMember
    });

    if (user) {
      if (!user.isActive()) {
        throw new ForbiddenError('Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.', 'ACCOUNT_LOCKED');
      }

      let needsSave = false;
      if (!user.google_id) {
        user.google_id = googleId;
        needsSave = true;
      }
      if (!user.email) {
        user.email = normalizedEmail;
        needsSave = true;
      }
      if (!user.avatar_url && avatarUrl) {
        user.avatar_url = avatarUrl;
        needsSave = true;
      }
      if (needsSave) {
        await user.save();
      }

      return authService.issueSessionTokens(user);
    }

    // Tự động tạo tài khoản hội viên mới (role MEMBER + Member profile)
    const username = await this.generateUniqueUsername(normalizedEmail);
    const randomPasswordHash = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);

    const createdUserId = await db.sequelize.transaction(async (transaction) => {
      const newUser = await db.User.create({
        username,
        email: normalizedEmail,
        google_id: googleId,
        avatar_url: avatarUrl || null,
        password_hash: randomPasswordHash,
        full_name: (fullName || username).slice(0, 100),
        role: UserRole.MEMBER,
        status: UserStatus.ACTIVE,
      }, { transaction });

      const defaultRank = await db.MembershipRank.findOne({
        order: [['rank_level', 'ASC']],
        transaction,
      });

      await db.Member.create({
        member_id: newUser.user_id,
        phone: null,
        real_balance: 0,
        bonus_balance: 0,
        point: 0,
        rank_id: defaultRank ? defaultRank.rank_id : 1,
      }, { transaction });

      return newUser.user_id;
    });

    const createdUser = await db.User.findByPk(createdUserId, { include: includeMember });
    return authService.issueSessionTokens(createdUser);
  }
}

module.exports = new GoogleAuthService();
module.exports.GoogleAuthService = GoogleAuthService;
