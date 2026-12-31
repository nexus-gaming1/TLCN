const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const MemberRepository = require('../repositories/memberRepository');
const ProfileDto = require('../dtos/profileDto');
const { sendEmailVerificationOtpEmail } = require('../utils/mailer');

const EMAIL_OTP_PURPOSE = 'email_verify_otp';
const EMAIL_OTP_EXPIRES_IN = '10m';
const LOCKED_EMAIL_ERROR_MSG = 'Email đã được liên kết cố định với tài khoản và không thể thay đổi.';

function getEmailOtpSecret(currentEmail) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error('Cấu hình thiếu: Biến JWT_SECRET chưa được khai báo.');
  }
  return `${jwtSecret}:${String(currentEmail || '').trim().toLowerCase()}`;
}

function hashEmailOtp(userId, email, otp) {
  return crypto
    .createHmac('sha256', process.env.JWT_SECRET || '')
    .update(`${userId}:${email}:${otp}`)
    .digest('hex');
}

function createHttpError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * ProfileService - Application / Domain Use Cases for Customer Profile Management
 * Follows Single Responsibility Principle and uses Dependency Injection for repository access.
 */
class ProfileService {
  /**
   * @param {MemberRepository} memberRepository 
   */
  constructor(memberRepository = new MemberRepository()) {
    this.memberRepository = memberRepository;
  }

  /**
   * Fetch customer profile DTO by member ID
   */
  async getProfile(memberId) {
    const member = await this.memberRepository.findById(memberId);
    if (!member) {
      throw new Error(`Không tìm thấy hồ sơ hội viên với ID ${memberId}`);
    }
    const allRanks = await this.memberRepository.findAllRanks();
    return ProfileDto.toResponse(member, allRanks);
  }

  /**
   * Update customer basic profile details (Phone, Full Name, etc.)
   */
  async updateProfileInfo(memberId, updatePayload) {
    const validation = ProfileDto.validateUpdate(updatePayload);
    if (!validation.isValid) {
      throw new Error(validation.errors.join(', '));
    }

    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      throw new Error('Hội viên không tồn tại hoặc tài khoản người dùng liên kết không hợp lệ');
    }

    if (updatePayload.avatar_url !== undefined) {
      member.userInfo.avatar_url = updatePayload.avatar_url || null;
    }
    if (updatePayload.full_name !== undefined) {
      member.userInfo.full_name = updatePayload.full_name.trim();
    }
    if (updatePayload.email !== undefined) {
      const normalizedEmail = updatePayload.email ? updatePayload.email.trim().toLowerCase() : null;
      const currentEmail = (member.userInfo.email || '').toLowerCase() || null;
      if ((member.userInfo.google_id || currentEmail) && normalizedEmail !== currentEmail) {
        throw createHttpError(LOCKED_EMAIL_ERROR_MSG, 403);
      }
      if (normalizedEmail && normalizedEmail !== currentEmail) {
        throw createHttpError('Vui lòng xác thực mã OTP gửi về email mới trước khi cập nhật địa chỉ email.', 400);
      }
      member.userInfo.email = normalizedEmail;
    }

    await this.memberRepository.saveUser(member.userInfo);

    // Update member profile instance fields
    if (updatePayload.phone !== undefined) {
      await member.updateProfile({
        phone: updatePayload.phone
      });
    }

    // Re-fetch updated record with associations
    const updatedMember = await this.memberRepository.findById(memberId);
    const allRanks = await this.memberRepository.findAllRanks();
    return ProfileDto.toResponse(updatedMember, allRanks);
  }

  /**
   * Update customer avatar image
   */
  async updateAvatar(memberId, avatarUrl) {
    const avatarCheck = ProfileDto.validateAvatarUrl(avatarUrl);
    if (!avatarCheck.isValid) {
      const err = new Error(avatarCheck.error);
      err.statusCode = 400;
      throw err;
    }

    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      throw new Error('Hội viên không tồn tại');
    }

    member.userInfo.avatar_url = avatarCheck.value;
    await this.memberRepository.saveUser(member.userInfo);

    const updatedMember = await this.memberRepository.findById(memberId);
    const allRanks = await this.memberRepository.findAllRanks();
    return ProfileDto.toResponse(updatedMember, allRanks);
  }

  /**
   * Reset customer avatar to default (null)
   */
  async resetAvatar(memberId) {
    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      throw new Error('Hội viên không tồn tại');
    }

    member.userInfo.avatar_url = null;
    await this.memberRepository.saveUser(member.userInfo);

    const updatedMember = await this.memberRepository.findById(memberId);
    const allRanks = await this.memberRepository.findAllRanks();
    return ProfileDto.toResponse(updatedMember, allRanks);
  }

  /**
   * Change customer account password
   */
  async changePassword(memberId, passwordPayload) {
    const validation = ProfileDto.validatePasswordChange(passwordPayload);
    if (!validation.isValid) {
      const err = new Error(validation.errors.join(', '));
      err.statusCode = 400;
      throw err;
    }

    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      const err = new Error('Hội viên không tồn tại');
      err.statusCode = 404;
      throw err;
    }

    const user = await this.memberRepository.findUserById(member.userInfo.user_id);
    if (!user || !user.password_hash) {
      const err = new Error('Không tìm thấy thông tin bảo mật của tài khoản');
      err.statusCode = 404;
      throw err;
    }

    const isMatch = await bcrypt.compare(passwordPayload.current_password, user.password_hash);
    if (!isMatch) {
      const err = new Error('Mật khẩu hiện tại không chính xác');
      err.statusCode = 400;
      throw err;
    }

    user.password_hash = await bcrypt.hash(passwordPayload.new_password, 10);
    await this.memberRepository.saveUser(user);
    if (typeof this.memberRepository.revokeUserRefreshTokens === 'function') {
      await this.memberRepository.revokeUserRefreshTokens(user.user_id);
    }
    return { updated: true };
  }

  /**
   * Bước 1: Kiểm tra email mới & gửi mã OTP 6 số (Stateless Signed JWT 10 phút, 0 cột DB mới).
   */
  async requestEmailChangeOtp(memberId, rawEmail) {
    const normalizedEmail = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    const validation = ProfileDto.validateUpdate({ email: normalizedEmail });
    if (!normalizedEmail || !validation.isValid) {
      throw createHttpError('Địa chỉ email không đúng định dạng.', 400);
    }

    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      throw createHttpError('Hội viên không tồn tại.', 404);
    }
    const currentEmail = (member.userInfo.email || '').toLowerCase() || null;
    if (member.userInfo.google_id || currentEmail) {
      throw createHttpError(LOCKED_EMAIL_ERROR_MSG, 403);
    }

    if (typeof this.memberRepository.findUserByEmail === 'function') {
      const existing = await this.memberRepository.findUserByEmail(normalizedEmail);
      if (existing && Number(existing.user_id) !== Number(member.userInfo.user_id)) {
        throw createHttpError('Email này đã được sử dụng bởi tài khoản khác.', 409);
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpToken = jwt.sign(
      {
        purpose: EMAIL_OTP_PURPOSE,
        user_id: Number(member.userInfo.user_id),
        email: normalizedEmail,
        otp_hash: hashEmailOtp(member.userInfo.user_id, normalizedEmail, otp),
      },
      getEmailOtpSecret(currentEmail),
      { expiresIn: EMAIL_OTP_EXPIRES_IN }
    );

    await sendEmailVerificationOtpEmail({
      to: normalizedEmail,
      fullName: member.userInfo.full_name,
      otp,
    });

    return {
      otpToken,
      email: normalizedEmail,
      expiresInSeconds: 600,
    };
  }

  /**
   * Bước 2: Xác thực OTP 6 số từ Stateless Signed JWT và lưu email mới vào users.email.
   */
  async verifyEmailChangeOtp(memberId, { otp_token, otp }) {
    const rawToken = typeof otp_token === 'string' ? otp_token.trim() : '';
    const rawOtp = typeof otp === 'string' ? otp.trim() : '';
    if (!rawToken || !/^\d{6}$/.test(rawOtp)) {
      throw createHttpError('Vui lòng nhập đầy đủ mã xác nhận gồm 6 chữ số.', 400);
    }

    const member = await this.memberRepository.findById(memberId);
    if (!member || !member.userInfo) {
      throw createHttpError('Hội viên không tồn tại.', 404);
    }
    const currentEmail = (member.userInfo.email || '').toLowerCase() || null;
    if (member.userInfo.google_id || currentEmail) {
      throw createHttpError(LOCKED_EMAIL_ERROR_MSG, 403);
    }
    let decoded;
    try {
      decoded = jwt.verify(rawToken, getEmailOtpSecret(currentEmail));
    } catch (_err) {
      throw createHttpError('Mã xác nhận đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại mã mới.', 400);
    }

    if (
      decoded?.purpose !== EMAIL_OTP_PURPOSE ||
      Number(decoded.user_id) !== Number(member.userInfo.user_id) ||
      !decoded.email ||
      !decoded.otp_hash
    ) {
      throw createHttpError('Phiên xác thực email không hợp lệ.', 400);
    }

    const expectedHash = hashEmailOtp(member.userInfo.user_id, decoded.email, rawOtp);
    const isMatch =
      expectedHash.length === decoded.otp_hash.length &&
      crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(decoded.otp_hash));
    if (!isMatch) {
      throw createHttpError('Mã OTP không chính xác. Vui lòng kiểm tra lại hộp thư.', 400);
    }

    if (typeof this.memberRepository.findUserByEmail === 'function') {
      const existing = await this.memberRepository.findUserByEmail(decoded.email);
      if (existing && Number(existing.user_id) !== Number(member.userInfo.user_id)) {
        throw createHttpError('Email này đã được sử dụng bởi tài khoản khác.', 409);
      }
    }

    member.userInfo.email = decoded.email;
    await this.memberRepository.saveUser(member.userInfo);

    const updatedMember = await this.memberRepository.findById(memberId);
    const allRanks = await this.memberRepository.findAllRanks();
    return ProfileDto.toResponse(updatedMember, allRanks);
  }
}

module.exports = ProfileService;