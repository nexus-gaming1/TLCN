const crypto = require('node:crypto');
const authController = require('./authController');
const googleAuthService = require('../services/googleAuthService');
const {
    getGoogleOAuthConfig,
    isGoogleOAuthConfigured,
    buildGoogleAuthUrl,
    exchangeCodeForUserProfile,
} = require('../utils/googleOAuth');

const OAUTH_STATE_COOKIE_NAME = 'nexus_oauth_state';

class GoogleAuthController {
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
            const result = await googleAuthService.loginWithGoogle(profile);

            authController.setRefreshTokenCookie(res, result.refreshToken);
            return res.redirect(`${frontendUrl}/auth/google/callback`);
        } catch (err) {
            this.clearOAuthStateCookie(res);
            const errorCode = err?.code === 'ACCOUNT_LOCKED' ? 'account_locked' : 'google_auth_failed';
            return res.redirect(`${frontendUrl}/login?oauth_error=${errorCode}`);
        }
    };
}

module.exports = new GoogleAuthController();
module.exports.GoogleAuthController = GoogleAuthController;
