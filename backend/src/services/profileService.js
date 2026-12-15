const bcrypt = require('bcryptjs');
const MemberRepository = require('../repositories/memberRepository');
const ProfileDto = require('../dtos/profileDto');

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
      if (member.userInfo.google_id && normalizedEmail !== currentEmail) {
        const err = new Error('Tài khoản liên kết Google không thể thay đổi địa chỉ email');
        err.statusCode = 403;
        throw err;
      }
      if (normalizedEmail && normalizedEmail !== currentEmail) {
        if (typeof this.memberRepository.findUserByEmail === 'function') {
          const existing = await this.memberRepository.findUserByEmail(normalizedEmail);
          if (existing && Number(existing.user_id) !== Number(member.userInfo.user_id)) {
            const err = new Error('Email này đã được sử dụng bởi tài khoản khác');
            err.statusCode = 409;
            throw err;
          }
        }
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
    return { updated: true };
  }
}

module.exports = ProfileService;
