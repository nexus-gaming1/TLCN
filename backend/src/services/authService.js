const crypto = require('node:crypto');
const { Op } = require('sequelize');
const db = require('../models');
const bcrypt = require('bcryptjs');
const { UserRole, UserStatus } = require('../constants/enums');
const {
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
} = require('../utils/errors');
const { 
  generateAccessToken, 
  generateRefreshToken, 
  verifyRefreshToken, 
  hashToken 
} = require('../utils/jwt');

class AuthService {
  /**
   * Xử lý nghiệp vụ Đăng Nhập & Tạo Dual-Token (Access Token 15m + Refresh Token 2d)
   */
  async login({ username, password }) {
    if (!username || !password) {
      throw new ValidationError('Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.');
    }

    // Tìm user theo username
    const user = await db.User.findOne({
      where: { username },
      include: [{
        model: db.Member,
        as: 'memberProfile',
        include: [{ model: db.MembershipRank }]
      }]
    });

    if (!user) {
      throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    // Kiểm tra mật khẩu (hỗ trợ cả bcrypt hash và tự động nâng cấp nếu plain-text)
    let isPasswordValid = false;
    const currentHash = user.password_hash || '';
    if (currentHash.startsWith('$2a$') || currentHash.startsWith('$2b$')) {
      isPasswordValid = bcrypt.compareSync(password, currentHash);
    } else {
      isPasswordValid = (currentHash === password);
      if (isPasswordValid) {
        user.password_hash = bcrypt.hashSync(password, 10);
        await user.save();
      }
    }

    if (!isPasswordValid) {
      throw new UnauthorizedError('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (!user.isActive()) {
      throw new ForbiddenError('Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.', 'ACCOUNT_LOCKED');
    }

    return this.issueSessionTokens(user);
  }

  /**
   * Tạo cặp Dual-Token, lưu Refresh Token và cập nhật last_login cho user đã xác thực.
   */
  async issueSessionTokens(user) {
    const tokenPayload = {
      user_id: user.user_id,
      username: user.username,
      member_id: user.memberProfile?.member_id || null,
      role: user.role,
    };

    const accessToken = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken(tokenPayload);

    try {
      user.last_login = new Date();
      await user.save();
    } catch (_saveErr) {
      // Bỏ qua lỗi cập nhật last_login nếu không ảnh hưởng luồng chính
    }

    if (db.RefreshToken) {
      const expiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000); // 2 ngày
      await db.RefreshToken.create({
        user_id: user.user_id,
        token_hash: hashToken(refreshToken),
        expires_at: expiresAt,
        is_revoked: false
      });
    }

    const userData = {
      user_id: user.user_id,
      username: user.username,
      email: user.email || null,
      avatar_url: user.avatar_url || null,
      full_name: user.full_name,
      role: user.role,
      status: user.status,
      memberProfile: user.memberProfile || null
    };

    return {
      accessToken,
      refreshToken,
      token: accessToken, // Tương thích ngược với client cũ
      tokenType: 'Bearer',
      user: userData
    };
  }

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

      return this.issueSessionTokens(user);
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
    return this.issueSessionTokens(createdUser);
  }

  /**
   * Đăng nhập cho Nexus Control dựa trên luồng login hiện có.
   * Chỉ tài khoản quản trị và nhân viên được phép truy cập ứng dụng quản lý.
   */
  async controlLogin({ username, password }) {
    const result = await this.login({ username, password });
    const allowedRoles = ['ADMIN', 'EMPLOYEE'];

    if (!allowedRoles.includes(result.user.role)) {
      await this.logout({ refreshToken: result.refreshToken });
      throw new ForbiddenError('Tài khoản không có quyền truy cập ứng dụng quản lý.', 'ROLE_NOT_ALLOWED');
    }

    return result;
  }

  /**
   * Cấp mới cặp token (Token Rotation) từ chuỗi Refresh Token hợp lệ
   */
  async refreshToken(oldRefreshToken) {
    if (!oldRefreshToken) {
      throw new UnauthorizedError('Refresh token không được để trống.');
    }

    // 1. Giải mã và kiểm tra chữ ký JWT của Refresh Token
    let decoded;
    try {
      decoded = verifyRefreshToken(oldRefreshToken);
    } catch (_err) {
      throw new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
    }

    const hashedToken = hashToken(oldRefreshToken);

    // 2. Tra cứu trong CSDL để đảm bảo token chưa bị thu hồi (Revocation check)
    if (db.RefreshToken) {
      const storedToken = await db.RefreshToken.findOne({
        where: { token_hash: hashedToken }
      });

      if (!storedToken) {
        throw new UnauthorizedError('Refresh token không tồn tại trong hệ thống.');
      }

      if (storedToken.is_revoked) {
        // Cảnh báo tái sử dụng token đã thu hồi (Token Reuse Attack): thu hồi toàn bộ token của user
        await db.RefreshToken.update(
          { is_revoked: true },
          { where: { user_id: decoded.user_id } }
        );
        throw new UnauthorizedError('Phát hiện cảnh báo bảo mật. Phiên làm việc đã bị vô hiệu hóa.', 'TOKEN_REUSE_DETECTED');
      }

      if (new Date() > new Date(storedToken.expires_at)) {
        throw new UnauthorizedError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }

      // Vô hiệu hóa token cũ ngay lập tức (Refresh Token Rotation - RTR)
      storedToken.is_revoked = true;
      await storedToken.save();
    }

    // 3. Lấy thông tin tài khoản mới nhất
    const user = await db.User.findByPk(decoded.user_id, {
      attributes: { exclude: ['password_hash'] },
      include: [{
        model: db.Member,
        as: 'memberProfile',
        include: [{ model: db.MembershipRank }]
      }]
    });

    if (user?.status !== 'ACTIVE') {
      throw new ForbiddenError('Tài khoản không tồn tại hoặc đã bị khóa.', 'ACCOUNT_LOCKED');
    }

    const tokenPayload = {
      user_id: user.user_id,
      username: user.username,
      role: user.role,
    };

    // 4. Phát hành cặp token mới
    const newAccessToken = generateAccessToken(tokenPayload);
    const newRefreshToken = generateRefreshToken(tokenPayload);

    if (db.RefreshToken) {
      const expiresAt = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000); // 2 ngày
      await db.RefreshToken.create({
        user_id: user.user_id,
        token_hash: hashToken(newRefreshToken),
        expires_at: expiresAt,
        is_revoked: false
      });
    }

    const userData = {
      user_id: user.user_id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      status: user.status,
      memberProfile: user.memberProfile || null
    };

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      token: newAccessToken,
      tokenType: 'Bearer',
      user: userData
    };
  }

  /**
   * Thu hồi Refresh Token khi người dùng chủ động Đăng Xuất
   */
  async logout({ refreshToken, userId }) {
    if (refreshToken && db.RefreshToken) {
      const hashedToken = hashToken(refreshToken);
      await db.RefreshToken.update(
        { is_revoked: true },
        { where: { token_hash: hashedToken } }
      );
    } else if (userId && db.RefreshToken) {
      await db.RefreshToken.update(
        { is_revoked: true },
        { where: { user_id: userId } }
      );
    }
    return true;
  }

  /**
   * Xác thực lại mật khẩu (Step-up Authentication) khi quá 30 phút không hoạt động
   */
  async verifyStepUp({ userId, password }) {
    if (!userId || !password) {
      throw new ValidationError('Vui lòng nhập mật khẩu xác nhận.');
    }

    const user = await db.User.findByPk(userId);
    if (!user) {
      throw new NotFoundError('Người dùng không tồn tại.');
    }

    let isPasswordValid = false;
    const currentHash = user.password_hash || '';
    if (currentHash.startsWith('$2a$') || currentHash.startsWith('$2b$')) {
      isPasswordValid = bcrypt.compareSync(password, currentHash);
    } else {
      isPasswordValid = (currentHash === password);
    }

    if (!isPasswordValid) {
      throw new UnauthorizedError('Mật khẩu xác nhận không chính xác.');
    }

    return {
      success: true,
      verifiedAt: Date.now()
    };
  }

  /**
   * Lấy thông tin tài khoản hiện tại từ userId trong Token
   */
  async getUserProfile(userId) {
    const user = await db.User.findByPk(userId, {
      attributes: { exclude: ['password_hash'] },
      include: [{
        model: db.Member,
        as: 'memberProfile',
        include: [{ model: db.MembershipRank }]
      }]
    });

    if (!user) {
      throw new NotFoundError('Không tìm thấy thông tin người dùng.');
    }

    return user;
  }
}

module.exports = new AuthService();
module.exports.AuthService = AuthService;
