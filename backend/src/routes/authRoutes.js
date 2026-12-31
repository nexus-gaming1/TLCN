const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const googleAuthController = require('../controllers/googleAuthController');
const { authenticateToken } = require('../middleware/authMiddleware');
const {
  registerRateLimiter,
  registerEmailOtpRateLimiter,
  forgotPasswordRateLimiter,
  resetPasswordRateLimiter,
} = require('../middleware/authRateLimiter');

// Tuyến đường Đăng Nhập & Tự Đăng Ký Hội Viên
router.post('/login', authController.login);
router.post('/register/request-email-otp', registerEmailOtpRateLimiter, authController.requestRegisterEmailOtp);
router.post('/register', registerRateLimiter, authController.register);

// Tuyến đường Quên Mật Khẩu & Đặt Lại Mật Khẩu (Stateless Signed JWT)
router.post('/forgot-password', forgotPasswordRateLimiter, authController.forgotPassword);
router.post('/reset-password', resetPasswordRateLimiter, authController.resetPassword);

// Tuyến đường Đăng Nhập Google (OAuth2 Redirect Flow & Hoàn tất đăng ký lần đầu)
router.get('/google', googleAuthController.googleLogin);
router.get('/google/callback', googleAuthController.googleCallback);
router.get('/google/pending-signup', googleAuthController.getPendingGoogleSignup);
router.post('/google/complete-registration', registerRateLimiter, googleAuthController.completeGoogleRegistration);

// Đăng nhập riêng cho ứng dụng Nexus Control (ADMIN/EMPLOYEE)
router.post('/control-login', authController.controlLogin);

// Tuyến đường Cấp mới Token qua Refresh Token (HttpOnly Cookie)
router.post('/refresh', authController.refresh);

// Tuyến đường Đăng Xuất (Xóa cookie & Thu hồi Token trong CSDL)
router.post('/logout', authController.logout);

// Tuyến đường Lấy Thông Tin Người Dùng Hiện Tại (Bảo vệ bằng Access Token)
router.get('/me', authenticateToken, authController.getMe);

// Tuyến đường Xác thực lại mật khẩu (Step-up Auth sau 30 phút không hoạt động)
router.post('/verify-stepup', authenticateToken, authController.verifyStepUp);

module.exports = router;