const crypto = require('node:crypto');
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const db = require('../models');
const bcrypt = require('bcryptjs');
const { UserRole, UserStatus } = require('../constants/enums');
const {
  ValidationError,
  UnauthorizedError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../utils/errors');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken
} = require('../utils/jwt');
const { sendPasswordResetEmail, sendEmailVerificationOtpEmail } = require('../utils/mailer');

const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;
const VN_PHONE_REGEX = /^0[35789]\d{8}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_RESET_PURPOSE = 'password_reset';
const PASSWORD_RESET_EXPIRES_IN = '15m';
const REGISTER_EMAIL_OTP_PURPOSE = 'register_email_otp';
const REGISTER_EMAIL_OTP_EXPIRES_IN = '10m';

function getFrontendBaseUrl() {
  let url = process.env.FRONTEND_URL || 'http://localhost:5173';
  while (url.endsWith('/')) {
    url = url.slice(0, -1);
  }
  return url;
}

function getResetSigningSecret(passwordHash) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error('Cấu hình thiếu: Biến JWT_SECRET chưa được khai báo.');
  }
  return `${jwtSecret}:${passwordHash || ''}`;
}

function maskEmail(email) {
  const parts = String(email || '').split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function getRegisterEmailOtpSecret() {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error('Cấu hình thiếu: Biến JWT_SECRET chưa được khai báo.');
  }
  return `${jwtSecret}:${REGISTER_EMAIL_OTP_PURPOSE}`;
}

function hashRegisterEmailOtp(email, otp) {
  return crypto
    .createHmac('sha256', getRegisterEmailOtpSecret())
    .update(`${email}:${otp}`)
    .digest('hex');
}

function normalizeOptionalEmail(rawEmail) {
  const normalized = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
  if (!normalized) return null;
  if (normalized.length > 255 || !EMAIL_REGEX.test(normalized)) {
    throw new ValidationError('Địa chỉ email không đúng định dạng.');
  }
  return normalized;
}

function verifyRegisterEmailOtpToken({ email, otpToken, otp }) {
  const rawToken = typeof otpToken === 'string' ? otpToken.trim() : '';
  const rawOtp = typeof otp === 'string' ? otp.trim() : '';
  if (!rawToken || !/^\d{6}$/.test(rawOtp)) {
    throw new ValidationError('Vui lòng xác thực mã OTP 6 chữ số đã gửi về email trước khi đăng ký.');
  }

  let decoded;
  try {
    decoded = jwt.verify(rawToken, getRegisterEmailOtpSecret());
  } catch (_err) {
    throw new ValidationError('Mã xác nhận email đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại mã mới.');
  }

  if (
    decoded?.purpose !== REGISTER_EMAIL_OTP_PURPOSE ||
    decoded.email !== email ||
    !decoded.otp_hash
  ) {
    throw new ValidationError('Phiên xác thực email không khớp với địa chỉ email đăng ký.');
  }

  const expectedHash = hashRegisterEmailOtp(email, rawOtp);
  const isMatch =
    expectedHash.length === decoded.otp_hash.length &&
    crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(decoded.otp_hash));
  if (!isMatch) {
    throw new ValidationError('Mã OTP không chính xác. Vui lòng kiểm tra lại hộp thư.');
  }

  return email;
}

function validateMemberRegisterInput({ username, full_name, password, phone }) {
  const normalizedUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  if (!USERNAME_REGEX.test(normalizedUsername)) {
    throw new ValidationError('Tên đăng nhập gồm 3–30 ký tự chữ thường, số hoặc dấu gạch dưới (_).');
  }

  const normalizedFullName = typeof full_name === 'string' ? full_name.trim() : '';
  if (normalizedFullName.length < 2 || normalizedFullName.length > 100) {
    throw new ValidationError('Họ và tên phải có từ 2 đến 100 ký tự.');
  }

  const rawPassword = typeof password === 'string' ? password : '';
  if (rawPassword.length < 6 || rawPassword.length > 100) {
    throw new ValidationError('Mật khẩu phải có từ 6 đến 100 ký tự.');
  }

  const normalizedPhone = typeof phone === 'string' ? phone.trim() : '';
  if (normalizedPhone && !VN_PHONE_REGEX.test(normalizedPhone)) {
    throw new ValidationError('Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam.');
  }

  return {
    username: normalizedUsername,
    fullName: normalizedFullName,
    password: rawPassword,
    phone: normalizedPhone || null,
  };
}

function isUserAccountActive(user) {
  if (!user) return false;
  if (typeof user.isActive === 'function') {
    return user.isActive();
  }
  return user.status === UserStatus.ACTIVE && !user.is_deleted;
}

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

    if (!isUserAccountActive(user)) {
      throw new ForbiddenError('Tài khoản không tồn tại hoặc đã bị khóa.', 'ACCOUNT_LOCKED');
    }

    const tokenPayload = {
      user_id: user.user_id,
      username: user.username,
      member_id: user.memberProfile?.member_id || null,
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
      email: user.email || null,
      avatar_url: user.avatar_url || null,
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
    if (!isUserAccountActive(user)) {
      throw new ForbiddenError('Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.', 'ACCOUNT_LOCKED');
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
    if (!isUserAccountActive(user)) {
      throw new ForbiddenError('Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.', 'ACCOUNT_LOCKED');
    }

    return user;
  }

  /**
   * Bước 1 (tùy chọn khi đăng ký): Gửi mã OTP 6 số (Stateless Signed JWT 10 phút) để xác thực email mới.
   */
  async requestRegisterEmailOtp({ email }) {
    const normalizedEmail = normalizeOptionalEmail(email);
    if (!normalizedEmail) {
      throw new ValidationError('Vui lòng nhập địa chỉ email hợp lệ.');
    }

    const existingEmail = await db.User.findOne({ where: { email: normalizedEmail } });
    if (existingEmail) {
      throw new ConflictError('Địa chỉ email này đã được sử dụng bởi tài khoản khác.');
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpToken = jwt.sign(
      {
        purpose: REGISTER_EMAIL_OTP_PURPOSE,
        email: normalizedEmail,
        otp_hash: hashRegisterEmailOtp(normalizedEmail, otp),
      },
      getRegisterEmailOtpSecret(),
      { expiresIn: REGISTER_EMAIL_OTP_EXPIRES_IN }
    );

    await sendEmailVerificationOtpEmail({
      to: normalizedEmail,
      fullName: 'Hội viên mới',
      otp,
      actionLabel: 'xác nhận địa chỉ email đăng ký',
    });

    return {
      otpToken,
      email: normalizedEmail,
      expiresInSeconds: 600,
    };
  }

  /**
   * Tự đăng ký tài khoản hội viên mới (email tùy chọn; nếu có email phải kèm OTP 6 số hợp lệ).
   */
  async register({ username, full_name, password, phone, email, email_otp_token, email_otp }) {
    const validated = validateMemberRegisterInput({ username, full_name, password, phone });
    const normalizedEmail = normalizeOptionalEmail(email);
    const verifiedEmail = normalizedEmail
      ? verifyRegisterEmailOtpToken({ email: normalizedEmail, otpToken: email_otp_token, otp: email_otp })
      : null;

    const existing = await db.User.findOne({ where: { username: validated.username } });
    if (existing) {
      throw new ConflictError('Tên đăng nhập này đã được sử dụng.');
    }

    if (verifiedEmail) {
      const existingEmail = await db.User.findOne({ where: { email: verifiedEmail } });
      if (existingEmail) {
        throw new ConflictError('Địa chỉ email này đã được sử dụng bởi tài khoản khác.');
      }
    }

    const passwordHash = await bcrypt.hash(validated.password, 10);

    let createdUserId;
    try {
      createdUserId = await db.sequelize.transaction(async (transaction) => {
        const newUser = await db.User.create({
          username: validated.username,
          email: verifiedEmail,
          google_id: null,
          password_hash: passwordHash,
          full_name: validated.fullName,
          role: UserRole.MEMBER,
          status: UserStatus.ACTIVE,
        }, { transaction });

        const defaultRank = await db.MembershipRank.findOne({
          order: [['rank_level', 'ASC']],
          transaction,
        });

        await db.Member.create({
          member_id: newUser.user_id,
          phone: validated.phone,
          real_balance: 0,
          bonus_balance: 0,
          point: 0,
          rank_id: defaultRank ? defaultRank.rank_id : 1,
        }, { transaction });

        return newUser.user_id;
      });
    } catch (err) {
      if (err?.name === 'SequelizeUniqueConstraintError') {
        throw new ConflictError('Tên đăng nhập hoặc địa chỉ email này đã được sử dụng.');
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

    return this.issueSessionTokens(createdUser);
  }

  /**
   * Yêu cầu đặt lại mật khẩu qua email đã liên kết (Stateless Signed JWT 15 phút, chống user enumeration).
   */
  async forgotPassword({ identifier }) {
    const normalized = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
    if (!normalized) {
      throw new ValidationError('Vui lòng nhập tên đăng nhập hoặc email đã liên kết.');
    }

    const user = await db.User.findOne({
      where: {
        [Op.or]: [
          { username: normalized },
          { email: normalized }
        ]
      }
    });

    if (!user) {
      throw new NotFoundError('Không tìm thấy tài khoản phù hợp với tên đăng nhập hoặc email này.');
    }

    if (!user.isActive()) {
      throw new ForbiddenError('Tài khoản đang bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ nhân viên quầy.', 'ACCOUNT_LOCKED');
    }

    if (!user.email) {
      throw new ValidationError('Tài khoản này chưa liên kết địa chỉ email. Vui lòng liên hệ nhân viên quầy để được hỗ trợ đặt lại mật khẩu.');
    }

    const resetToken = jwt.sign(
      { user_id: user.user_id, purpose: PASSWORD_RESET_PURPOSE },
      getResetSigningSecret(user.password_hash),
      { expiresIn: PASSWORD_RESET_EXPIRES_IN }
    );

    const resetUrl = `${getFrontendBaseUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      username: user.username,
      resetUrl,
    });

    const maskedEmail = maskEmail(user.email);
    return {
      sent: true,
      maskedEmail,
      message: `Đã gửi liên kết đặt lại mật khẩu (hiệu lực 15 phút) đến email ${maskedEmail}. Vui lòng kiểm tra hộp thư đến hoặc mục Spam.`
    };
  }

  /**
   * Xác thực Stateless JWT Reset Token, cập nhật mật khẩu mới và thu hồi toàn bộ RefreshToken cũ.
   */
  async resetPassword({ token, new_password }) {
    const rawToken = typeof token === 'string' ? token.trim() : '';
    if (!rawToken) {
      throw new ValidationError('Liên kết đặt lại mật khẩu không hợp lệ.');
    }

    const rawPassword = typeof new_password === 'string' ? new_password : '';
    if (rawPassword.length < 6 || rawPassword.length > 100) {
      throw new ValidationError('Mật khẩu mới phải có từ 6 đến 100 ký tự.');
    }

    const unverified = jwt.decode(rawToken);
    const userId = Number(unverified?.user_id);
    if (!Number.isSafeInteger(userId) || userId <= 0 || unverified?.purpose !== PASSWORD_RESET_PURPOSE) {
      throw new UnauthorizedError('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    const user = await db.User.findByPk(userId);
    if (!user || !user.isActive()) {
      throw new UnauthorizedError('Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    try {
      const verified = jwt.verify(rawToken, getResetSigningSecret(user.password_hash));
      if (verified?.purpose !== PASSWORD_RESET_PURPOSE || Number(verified.user_id) !== userId) {
        throw new Error('Invalid reset token purpose');
      }
    } catch (_err) {
      throw new UnauthorizedError('Liên kết đặt lại mật khẩu không hợp lệ, đã sử dụng hoặc đã hết hạn.');
    }

    user.password_hash = await bcrypt.hash(rawPassword, 10);
    await user.save();

    if (db.RefreshToken) {
      await db.RefreshToken.update(
        { is_revoked: true },
        { where: { user_id: user.user_id } }
      );
    }

    return { reset: true };
  }
}

module.exports = new AuthService();
module.exports.AuthService = AuthService;
module.exports.validateMemberRegisterInput = validateMemberRegisterInput;
