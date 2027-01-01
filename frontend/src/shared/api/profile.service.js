import { apiClient } from './client';

class ProfileService {
  /**
   * Fetch customer profile details
   */
  async getProfile(memberId) {
    try {
      const endpoint = memberId ? `/profile/${memberId}` : '/profile/me';
      const response = await apiClient.get(endpoint);
      if (response && response.status === 'success') {
        return response.data;
      }
      if (response && (response.member_id || response.user_id)) {
        return response;
      }
      throw new Error(response?.message || 'Lỗi khi tải dữ liệu hồ sơ từ hệ thống');
    } catch (error) {
      console.error('Lỗi khi gọi API profile:', error.response?.data?.message || error.message);
      const apiError = error.response?.data?.message || error.message || 'Lỗi kết nối máy chủ';
      throw new Error(apiError);
    }
  }

  /**
   * Update basic profile info (phone, etc.)
   */
  async updateProfile(memberId, profileData) {
    if (!memberId) throw new Error('Thiếu mã thành viên khi cập nhật hồ sơ cá nhân');
    try {
      const response = await apiClient.put(`/profile/${memberId}`, profileData);
      return response.data;
    } catch (error) {
      console.error('Lỗi khi cập nhật hồ sơ cá nhân:', error);
      const apiError = error.response?.data?.message || error.message || 'Lỗi khi cập nhật hồ sơ';
      throw new Error(apiError);
    }
  }

  /**
   * Update avatar image URL
   */
  async updateAvatar(memberId, avatarUrl) {
    if (!memberId) throw new Error('Thiếu mã thành viên khi cập nhật ảnh đại diện');
    try {
      const response = await apiClient.post(`/profile/${memberId}/avatar`, {
        avatar_url: avatarUrl,
      });
      return response;
    } catch (error) {
      console.error('Lỗi khi cập nhật ảnh đại diện:', error);
      const apiError =
        error.response?.data?.message || error.message || 'Lỗi khi cập nhật ảnh đại diện';
      throw new Error(apiError);
    }
  }

  /**
   * Reset avatar to default
   */
  async resetAvatar(memberId) {
    if (!memberId) throw new Error('Thiếu mã thành viên khi khôi phục ảnh đại diện');
    try {
      const response = await apiClient.delete(`/profile/${memberId}/avatar`);
      return response;
    } catch (error) {
      console.error('Lỗi khi khôi phục ảnh đại diện:', error);
      const apiError =
        error.response?.data?.message || error.message || 'Lỗi khi khôi phục ảnh đại diện';
      throw new Error(apiError);
    }
  }

  /**
   * Change customer account password
   */
  async changePassword(memberId, passwordPayload) {
    if (!memberId) throw new Error('Thiếu mã thành viên khi đổi mật khẩu');
    try {
      const response = await apiClient.put(`/profile/${memberId}/password`, passwordPayload);
      return response;
    } catch (error) {
      console.error('Lỗi khi đổi mật khẩu:', error);
      const apiError = error.response?.data?.message || error.message || 'Lỗi khi đổi mật khẩu';
      throw new Error(apiError);
    }
  }

  /**
   * Yêu cầu gửi mã OTP 6 số xác nhận email mới
   */
  async requestEmailOtp(memberId, email) {
    if (!memberId) throw new Error('Thiếu mã thành viên');
    return apiClient.post(`/profile/${memberId}/email/request-otp`, { email });
  }

  /**
   * Xác thực mã OTP 6 số và lưu email mới
   */
  async verifyEmailOtp(memberId, { otp_token, otp }) {
    if (!memberId) throw new Error('Thiếu mã thành viên');
    return apiClient.post(`/profile/${memberId}/email/verify-otp`, { otp_token, otp });
  }
}

export default new ProfileService();
