const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { UnauthorizedError } = require('../utils/errors');

const REFRESH_COOKIE_NAME = 'nexus_refresh_token';

class AuthController {
    /**
     * Cấu hình cookie dùng chung cho Refresh Token (set & clear phải khớp nhau)
     */
    getRefreshCookieOptions = () => {
        const isProd = process.env.NODE_ENV === 'production';
        return {
            httpOnly: true,
            secure: isProd,
            sameSite: isProd ? 'none' : 'lax', // Production bắt buộc 'none' kèm secure: true để hỗ trợ Cross-site Cookie
            path: '/',
        };
    };

    /**
     * Thiết lập HttpOnly Cookie an toàn cho Refresh Token
     */
    setRefreshTokenCookie = (res, refreshToken) => {
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
            ...this.getRefreshCookieOptions(),
            maxAge: 2 * 24 * 60 * 60 * 1000, // 2 ngày (mili-giây)
        });
    };

    /**
     * Xóa HttpOnly Cookie của Refresh Token
     */
    clearRefreshTokenCookie = (res) => {
        res.clearCookie(REFRESH_COOKIE_NAME, this.getRefreshCookieOptions());
    };

    /**
     * Format response chuẩn sau khi xác thực thành công
     */
    sendAuthSuccess = (res, result, message) => {
        this.setRefreshTokenCookie(res, result.refreshToken);
        return res.status(200).json({
            status: 'success',
            data: {
                accessToken: result.accessToken,
                token: result.accessToken, // Tương thích ngược
                tokenType: 'Bearer',
                user: result.user,
            },
            message,
        });
    };

    /**
     * POST /api/auth/login
     */
    login = asyncHandler(async (req, res) => {
        const { identity, username, password } = req.body;
        const targetUsername = username || identity;

        const result = await authService.login({ username: targetUsername, password });
        return this.sendAuthSuccess(res, result, 'Đăng nhập thành công!');
    });

    /**
     * POST /api/auth/control-login
     * Đăng nhập dành riêng cho ứng dụng quản lý Nexus Control (chặn tài khoản MEMBER).
     */
    controlLogin = asyncHandler(async (req, res) => {
        const { identity, username, password } = req.body;
        const targetUsername = username || identity;

        const result = await authService.controlLogin({ username: targetUsername, password });
        return this.sendAuthSuccess(res, result, 'Đăng nhập ứng dụng quản lý thành công!');
    });

    /**
     * POST /api/auth/refresh
     * Cấp mới Access Token (15m) và Refresh Token mới (RTR) qua HttpOnly Cookie
     */
    refresh = async (req, res, next) => {
        try {
            const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
            if (!refreshToken) {
                throw new UnauthorizedError('Không tìm thấy Refresh Token. Vui lòng đăng nhập lại.');
            }

            const result = await authService.refreshToken(refreshToken);
            return this.sendAuthSuccess(res, result, 'Làm mới phiên làm việc thành công.');
        } catch (error) {
            // Xóa cookie cũ nếu refresh token không còn hợp lệ rồi chuyển tiếp cho Global Error Handler
            this.clearRefreshTokenCookie(res);
            return next(error);
        }
    };

    /**
     * POST /api/auth/logout
     * Thu hồi token trong CSDL và dọn dẹp Cookie
     */
    logout = async (req, res) => {
        try {
            const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
            const userId = req.user?.user_id;

            await authService.logout({ refreshToken, userId });
        } catch (error) {
            console.warn('Logout token revocation warning:', error?.message || error);
        } finally {
            this.clearRefreshTokenCookie(res);
        }

        return res.status(200).json({
            status: 'success',
            data: null,
            message: 'Đăng xuất thành công!',
        });
    };

    /**
     * POST /api/auth/verify-stepup
     * Xác thực lại mật khẩu (Step-up Auth) khi quá 30 phút không hoạt động
     */
    verifyStepUp = asyncHandler(async (req, res) => {
        const userId = req.user?.user_id;
        const { password } = req.body;

        const result = await authService.verifyStepUp({ userId, password });

        return res.status(200).json({
            status: 'success',
            data: result,
            message: 'Xác nhận danh tính thành công.',
        });
    });

    /**
     * GET /api/auth/me
     */
    getMe = asyncHandler(async (req, res) => {
        const userId = req.user.user_id;
        const userProfile = await authService.getUserProfile(userId);

        return res.status(200).json({
            status: 'success',
            data: { user: userProfile },
            message: 'Lấy thông tin người dùng thành công.',
        });
    });

    /**
     * POST /api/auth/register/request-email-otp
     */
    requestRegisterEmailOtp = asyncHandler(async (req, res) => {
        const { email } = req.body || {};
        const data = await authService.requestRegisterEmailOtp({ email });

        return res.status(200).json({
            status: 'success',
            data,
            message: `Đã gửi mã OTP 6 chữ số đến ${data.email} (hiệu lực 10 phút).`,
        });
    });

    /**
     * POST /api/auth/register
     */
    register = asyncHandler(async (req, res) => {
        const { username, full_name, password, phone, email, email_otp_token, email_otp } = req.body || {};
        const result = await authService.register({
            username,
            full_name,
            password,
            phone,
            email,
            email_otp_token,
            email_otp,
        });
        this.setRefreshTokenCookie(res, result.refreshToken);

        return res.status(201).json({
            status: 'success',
            data: {
                accessToken: result.accessToken,
                token: result.accessToken,
                tokenType: 'Bearer',
                user: result.user,
            },
            message: 'Đăng ký tài khoản hội viên thành công!',
        });
    });

    /**
     * POST /api/auth/forgot-password
     */
    forgotPassword = asyncHandler(async (req, res) => {
        const { identifier, email, username } = req.body || {};
        const result = await authService.forgotPassword({
            identifier: identifier || email || username
        });

        return res.status(200).json({
            status: 'success',
            data: { sent: result.sent, maskedEmail: result.maskedEmail || null },
            message: result.message,
        });
    });

    /**
     * POST /api/auth/reset-password
     */
    resetPassword = asyncHandler(async (req, res) => {
        const { token, new_password } = req.body || {};
        await authService.resetPassword({ token, new_password });

        return res.status(200).json({
            status: 'success',
            data: null,
            message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.',
        });
    });
}

module.exports = new AuthController();
module.exports.AuthController = AuthController;
