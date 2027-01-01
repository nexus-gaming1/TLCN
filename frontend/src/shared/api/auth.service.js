import apiClient, { API_BASE_URL } from './client';

export const authService = {
  /**
   * Đăng nhập hệ thống & lưu Access Token vào Memory
   */
  async login(identity, password) {
    const res = await apiClient.post('/auth/login', { identity, password });
    if (res.data && (res.data.accessToken || res.data.token)) {
      const accessToken = res.data.accessToken || res.data.token;
      apiClient.setToken(accessToken);
      apiClient.setCurrentUser(res.data.user);
    }
    return res.data;
  },

  /**
   * Làm mới Access Token thông qua Refresh Token HttpOnly Cookie
   */
  async refreshToken() {
    try {
      await apiClient.handleTokenRefresh();
      return apiClient.getCurrentUser();
    } catch (err) {
      apiClient.clearAuth();
      throw err;
    }
  },

  /**
   * Lấy thông tin user hiện tại
   */
  async getMe() {
    const res = await apiClient.get('/auth/me');
    if (res.data && res.data.user) {
      apiClient.setCurrentUser(res.data.user);
    }
    return res.data?.user;
  },

  /**
   * Xác thực lại mật khẩu (Step-up Auth) khi session bị khóa sau 30 phút không hoạt động
   */
  async verifyStepUp(password) {
    const res = await apiClient.post('/auth/verify-stepup', { password });
    return res.data;
  },

  /**
   * Đăng xuất hệ thống, dọn dẹp cookie và giải phóng Memory
   */
  async logout() {
    try {
      await apiClient.post('/auth/logout', {});
    } catch (e) {
      console.warn('Logout notification:', e.message);
    } finally {
      apiClient.clearAuth();
    }
  },

  getToken() {
    return apiClient.getToken();
  },

  getCurrentUser() {
    return apiClient.getCurrentUser();
  },

  /**
   * Gửi mã OTP 6 số xác nhận email tùy chọn khi đăng ký tài khoản mới
   */
  async requestRegisterEmailOtp(email) {
    return apiClient.post('/auth/register/request-email-otp', { email });
  },

  /**
   * Tự đăng ký tài khoản hội viên mới (email tùy chọn; có kèm OTP nếu điền email)
   */
  async register({ username, full_name, password, phone, email, email_otp_token, email_otp }) {
    const res = await apiClient.post('/auth/register', {
      username,
      full_name,
      password,
      phone,
      email,
      email_otp_token,
      email_otp,
    });
    if (res.data && (res.data.accessToken || res.data.token)) {
      const accessToken = res.data.accessToken || res.data.token;
      apiClient.setToken(accessToken);
      apiClient.setCurrentUser(res.data.user);
    }
    return res.data;
  },

  /**
   * Lấy thông tin hồ sơ tạm sau khi xác thực Google lần đầu (đọc từ cookie HttpOnly)
   */
  async getPendingGoogleSignup() {
    const res = await apiClient.get('/auth/google/pending-signup');
    return res.data;
  },

  /**
   * Hoàn tất đăng ký lần đầu với Google (đặt username + password chơi tại máy trạm)
   */
  async completeGoogleRegistration({ username, password, full_name }) {
    const res = await apiClient.post('/auth/google/complete-registration', {
      username,
      password,
      full_name,
    });
    if (res.data && (res.data.accessToken || res.data.token)) {
      const accessToken = res.data.accessToken || res.data.token;
      apiClient.setToken(accessToken);
      apiClient.setCurrentUser(res.data.user);
    }
    return res.data;
  },

  /**
   * Gửi yêu cầu đặt lại mật khẩu qua email đã liên kết
   */
  async forgotPassword(identifier) {
    return apiClient.post('/auth/forgot-password', { identifier });
  },

  /**
   * Xác nhận đặt lại mật khẩu bằng token từ email
   */
  async resetPassword({ token, new_password }) {
    return apiClient.post('/auth/reset-password', { token, new_password });
  },

  /**
   * Lấy URL khởi tạo luồng Google OAuth2 Redirect trên Backend
   */
  getGoogleLoginUrl() {
    const cleanBase = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
    return `${cleanBase}/auth/google`;
  },
};

export default authService;
