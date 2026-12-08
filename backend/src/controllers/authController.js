const crypto = require('node:crypto');
const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const { UnauthorizedError } = require('../utils/errors');
const {
    getGoogleOAuthConfig,
    isGoogleOAuthConfigured,
    buildGoogleAuthUrl,
    exchangeCodeForUserProfile,
} = require('../utils/googleOAuth');

const REFRESH_COOKIE_NAME = 'nexus_refresh_token';
const OAUTH_STATE_COOKIE_NAME = 'nexus_oauth_state';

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
     * Xóa Cookie lưu state tạm của Google OAuth2
     */
    clearOAuthStateCookie = (res) => {
        const isProd = process.env.NODE_ENV === 'production';
        res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
            path: '/',
            httpOnly: true,
            secure: isProd,
            sameSite: 'lax',
        });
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
     * GET /api/auth/google
     * Khởi tạo luồng OAuth2 Redirect sang Google
     */
    googleLogin = async (_req, res) => {
        const { frontendUrl } = getGoogleOAuthConfig();

        if (!isGoogleOAuthConfigured()) {
            return res.redirect(`${frontendUrl}/login?oauth_error=google_not_configured`);
        }

        const state = crypto.randomBytes(24).toString('hex');
        const isProd = process.env.NODE_ENV === 'production';

        res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
            httpOnly: true,
            secure: isProd,
            sameSite: 'lax',
            maxAge: 10 * 60 * 1000, // 10 phút
            path: '/',
        });

        const googleAuthUrl = buildGoogleAuthUrl(state);
        return res.redirect(googleAuthUrl);
    };

    /**
     * GET /api/auth/google/callback
     * Nhận callback từ Google, xác thực state & code, cấp Dual-Token và chuyển hướng về Frontend
     */
    googleCallback = async (req, res) => {
        const { frontendUrl } = getGoogleOAuthConfig();

        try {
            const { code, state, error } = req.query;
            const savedState = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
            this.clearOAuthStateCookie(res);

            if (error) {
                return res.redirect(`${frontendUrl}/login?oauth_error=access_denied`);
            }

            if (!state || !savedState || state.length !== savedState.length) {
                return res.redirect(`${frontendUrl}/login?oauth_error=invalid_state`);
            }

            const stateValid = crypto.timingSafeEqual(
                Buffer.from(String(state)),
                Buffer.from(String(savedState))
            );
            if (!stateValid) {
                return res.redirect(`${frontendUrl}/login?oauth_error=invalid_state`);
            }

            if (!code) {
                return res.redirect(`${frontendUrl}/login?oauth_error=missing_code`);
            }

            const profile = await exchangeCodeForUserProfile(String(code));
            const result = await authService.loginWithGoogle(profile);

            this.setRefreshTokenCookie(res, result.refreshToken);
            return res.redirect(`${frontendUrl}/auth/google/callback`);
        } catch (err) {
            this.clearOAuthStateCookie(res);
            const errorCode = err?.code === 'ACCOUNT_LOCKED' ? 'account_locked' : 'google_auth_failed';
            return res.redirect(`${frontendUrl}/login?oauth_error=${errorCode}`);
        }
    };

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
}

module.exports = new AuthController();
module.exports.AuthController = AuthController;
