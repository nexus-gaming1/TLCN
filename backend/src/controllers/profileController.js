const ProfileService = require('../services/profileService');

/**
 * ProfileController
 * Express Controller for managing Customer Profile endpoints.
 * Includes IDOR Protection and Auth-based Identity Resolution.
 */
class ProfileController {
  /**
   * @param {ProfileService} profileService 
   */
  constructor(profileService = new ProfileService()) {
    this.profileService = profileService;
  }

  /**
   * Helper method to resolve target memberId and enforce strict IDOR security checks.
   * Server NEVER trusts client-supplied IDs without validating requester authorization.
   */
  resolveMemberIdAndAuthorize(req) {
    const requesterId = req.user?.member_id ?? req.user?.id ?? req.user?.user_id;
    if (!requesterId) {
      const err = new Error('Chưa xác thực người dùng hoặc thiếu mã thành viên.');
      err.statusCode = 401;
      throw err;
    }

    const requestedParamId = req.params.id && req.params.id !== 'me' ? Number(req.params.id) : null;

    if (requestedParamId !== null && (isNaN(requestedParamId) || requestedParamId <= 0)) {
      const err = new Error('Mã thành viên không hợp lệ. ID phải là một số nguyên dương.');
      err.statusCode = 400;
      throw err;
    }

    const targetMemberId = requestedParamId ?? requesterId;

    // IDOR Security Check: Non-staff users can ONLY access/update their own profile
    if (Number(targetMemberId) !== Number(requesterId)) {
      const role = req.user?.role;
      if (role !== 'ADMIN' && role !== 'EMPLOYEE' && role !== 'STAFF' && role !== 'MANAGER') {
        const err = new Error('Bạn không có quyền truy cập hoặc chỉnh sửa hồ sơ của người dùng khác.');
        err.statusCode = 403;
        throw err;
      }
    }

    return Number(targetMemberId);
  }

  /**
   * GET /api/profile/:id? or /api/profile/me
   */
  async getProfile(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const profile = await this.profileService.getProfile(memberId);
      if (!profile) {
        return res.status(404).json({
          status: 'error',
          message: 'Hồ sơ hội viên không tồn tại trên hệ thống.'
        });
      }
      return res.status(200).json({
        status: 'success',
        data: profile,
        message: 'Lấy thông tin hồ sơ cá nhân thành công'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * PUT /api/profile/:id?
   */
  async updateProfile(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const updatedProfile = await this.profileService.updateProfileInfo(memberId, req.body);
      return res.status(200).json({
        status: 'success',
        data: updatedProfile,
        message: 'Cập nhật thông tin hồ sơ cá nhân thành công'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * POST /api/profile/:id/avatar
   */
  async updateAvatar(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const { avatar_url } = req.body;
      if (!avatar_url) {
        return res.status(400).json({ status: 'error', message: 'Vui lòng cung cấp đường dẫn ảnh đại diện avatar_url' });
      }
      const updatedProfile = await this.profileService.updateAvatar(memberId, avatar_url);
      return res.status(200).json({
        status: 'success',
        data: updatedProfile,
        message: 'Cập nhật ảnh đại diện thành công'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * DELETE /api/profile/:id/avatar
   */
  async resetAvatar(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const updatedProfile = await this.profileService.resetAvatar(memberId);
      return res.status(200).json({
        status: 'success',
        data: updatedProfile,
        message: 'Đã khôi phục ảnh đại diện mặc định'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * PUT /api/profile/password or /api/profile/:id/password
   */
  async changePassword(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      await this.profileService.changePassword(memberId, req.body);
      return res.status(200).json({
        status: 'success',
        data: null,
        message: 'Đổi mật khẩu thành công'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * POST /api/profile/email/request-otp or /api/profile/:id/email/request-otp
   */
  async requestEmailOtp(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const data = await this.profileService.requestEmailChangeOtp(memberId, req.body?.email);
      return res.status(200).json({
        status: 'success',
        data,
        message: `Đã gửi mã OTP 6 chữ số đến ${data.email} (hiệu lực 10 phút).`
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

  /**
   * POST /api/profile/email/verify-otp or /api/profile/:id/email/verify-otp
   */
  async verifyEmailOtp(req, res, _next) {
    try {
      const memberId = this.resolveMemberIdAndAuthorize(req);
      const updatedProfile = await this.profileService.verifyEmailChangeOtp(memberId, req.body || {});
      return res.status(200).json({
        status: 'success',
        data: updatedProfile,
        message: 'Xác thực và cập nhật địa chỉ email thành công!'
      });
    } catch (error) {
      const statusCode = error.statusCode || 400;
      return res.status(statusCode).json({
        status: 'error',
        message: error.message
      });
    }
  }

}

module.exports = new ProfileController();

