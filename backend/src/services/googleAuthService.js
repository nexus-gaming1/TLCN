const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');
const db = require('../models');
const authService = require('./authService');
const { UserRole, UserStatus } = require('../constants/enums');
const {
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
} = require('../utils/errors');

const GOOGLE_SIGNUP_PURPOSE = 'google_signup';
const GOOGLE_SIGNUP_EXPIRES_IN = '10m';
const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;

function getSignupTokenSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Cấu hình thiếu: Biến JWT_SECRET chưa được khai báo.');
  }
  return secret;
}

class GoogleAuthService {
  /**
   * Tạo username gợi ý duy nhất từ tiền tố email khi đăng ký mới qua Google OAuth.
   */
  async generateUniqueUsername(email) {
    const rawPrefix = String(email || 'member').split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '');
    const basePrefix = (rawPrefix.length >= 3 ? rawPrefix : `mb_${rawPrefix || 'user'}`).slice(0, 24);

    const existingBase = await db.User.findOne({ where: { username: basePrefix } });
    if (!existingBase) {
      return basePrefix;
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const suffix = crypto.randomBytes(2).toString('hex');
      const candidate = `${basePrefix}_${suffix}`.slice(0, 30);
      const exists = await db.User.findOne({ where: { username: candidate } });
      if (!exists) {
        return candidate;
      }
    }

    return `gg_${Date.now().toString(36).slice(-6)}_${crypto.randomBytes(2).toString('hex')}`.slice(0, 30);
  }

  /**
   * Ký tempToken ngắn hạn (10m) mang hồ sơ Google tạm chờ đặt username + password.
   */
  signGoogleSignupToken(signupProfile) {
    return jwt.sign(
      {
        purpose: GOOGLE_SIGNUP_PURPOSE,
        google_id: signupProfile.google_id,
        email: signupProfile.email,
        full_name: signupProfile.full_name,
        avatar_url: signupProfile.avatar_url || null,
        suggested_username: signupProfile.suggested_username,
      },
      getSignupTokenSecret(),
      { expiresIn: GOOGLE_SIGNUP_EXPIRES_IN }
    );
  }

  /**
   * Xác thực tempToken và kiểm tra đúng purpose = 'google_signup'.
   */
  verifyGoogleSignupToken(tempToken) {
    if (!tempToken || typeof tempToken !== 'string') {
      throw new UnauthorizedError('Phiên đăng ký Google đã hết hạn. Vui lòng thử đăng nhập Google lại.');
    }

    try {
      const decoded = jwt.verify(tempToken, getSignupTokenSecret());
      if (decoded?.purpose !== GOOGLE_SIGNUP_PURPOSE || !decoded.google_id || !decoded.email) {
        throw new Error('Invalid google signup token');
      }
      return decoded;
    } catch (_err) {
      throw new UnauthorizedError('Phiên đăng ký Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.');
    }
  }

  /**
   * Đăng nhập nếu đã có tài khoản; nếu là lần đầu dùng Google thì CHƯA tạo DB mà trả tempToken.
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

      const session = await authService.issueSessionTokens(user);
      return { needsRegistration: false, ...session };
    }

    const suggestedUsername = await this.generateUniqueUsername(normalizedEmail);
    const signupProfile = {
      google_id: String(googleId),
      email: normalizedEmail,
      full_name: (fullName || suggestedUsername).slice(0, 100),
      avatar_url: avatarUrl || null,
      suggested_username: suggestedUsername,
    };

    const tempToken = this.signGoogleSignupToken(signupProfile);
    return {
      needsRegistration: true,
      tempToken,
      signupProfile,
    };
  }

  /**
   * Hoàn tất tạo tài khoản hội viên sau khi người dùng đặt username & password lần đầu với Google.
   */
  async completeGoogleRegistration({ tempToken, username, password, full_name }) {
    const profile = this.verifyGoogleSignupToken(tempToken);
    const normalizedUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
    if (!USERNAME_REGEX.test(normalizedUsername)) {
      throw new ValidationError('Tên đăng nhập gồm 3–30 ký tự chữ thường, số hoặc dấu gạch dưới (_).');
    }

    const rawPassword = typeof password === 'string' ? password : '';
    if (rawPassword.length < 6 || rawPassword.length > 100) {
      throw new ValidationError('Mật khẩu phải có từ 6 đến 100 ký tự.');
    }

    const resolvedFullName = (typeof full_name === 'string' && full_name.trim())
      ? full_name.trim().slice(0, 100)
      : (profile.full_name || normalizedUsername).slice(0, 100);

    const passwordHash = await bcrypt.hash(rawPassword, 10);

    let createdUserId;
    try {
      createdUserId = await db.sequelize.transaction(async (transaction) => {
        const duplicate = await db.User.findOne({
          where: {
            [Op.or]: [
              { username: normalizedUsername },
              { email: profile.email },
              { google_id: profile.google_id }
            ]
          },
          transaction,
        });

        if (duplicate) {
          if (duplicate.username === normalizedUsername) {
            throw new ConflictError('Tên đăng nhập này đã tồn tại. Vui lòng chọn tên khác.');
          }
          throw new ConflictError('Tài khoản Google hoặc email này đã được đăng ký trước đó.');
        }

        const newUser = await db.User.create({
          username: normalizedUsername,
          email: profile.email,
          google_id: profile.google_id,
          avatar_url: profile.avatar_url || null,
          password_hash: passwordHash,
          full_name: resolvedFullName,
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
    } catch (err) {
      if (err?.name === 'SequelizeUniqueConstraintError') {
        throw new ConflictError('Tên đăng nhập hoặc email đã được sử dụng.');
      }
      throw err;
    }

    const createdUser = await db.User.findByPk(createdUserId, {
      include: [{
        model: db.Member,
        as: 'memberProfile',
        include: [{ model: db.MembershipRank }]
      }]
    });

    return authService.issueSessionTokens(createdUser);
  }
}

module.exports = new GoogleAuthService();
module.exports.GoogleAuthService = GoogleAuthService;