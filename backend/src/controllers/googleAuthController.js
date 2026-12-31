const crypto = require('node:crypto');
const authController = require('./authController');
const googleAuthService = require('../services/googleAuthService');
const asyncHandler = require('../utils/asyncHandler');
const {
    getGoogleOAuthConfig,
    isGoogleOAuthConfigured,
    buildGoogleAuthUrl,
    exchangeCodeForUserProfile,
} = require('../utils/googleOAuth');

const OAUTH_STATE_COOKIE_NAME = 'nexus_oauth_state';
const GOOGLE_SIGNUP_COOKIE_NAME = 'nexus_google_signup_token';

class GoogleAuthController {
    clearOAuthStateCookie = (res) => {
        const isProd = process.env.NODE_ENV === 'production';
        res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
            path: '/',
            httpOnly: true,
            secure: isProd,
            sameSite: 'lax',
        });
    };

    setGoogleSignupCookie = (res, tempToken) => {
        res.cookie(GOOGLE_SIGNUP_COOKIE_NAME, tempToken, {
            ...authController.getRefreshCookieOptions(),
            maxAge: 10 * 60 * 1000, // 10 phút
        });
    };

    clearGoogleSignupCookie = (res) => {
        res.clearCookie(GOOGLE_SIGNUP_COOKIE_NAME, authController.getRefreshCookieOptions());
    };

    /**
     * GET /api/auth/google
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
            maxAge: 10 * 60 * 1000,
            path: '/',
        });

        const googleAuthUrl = buildGoogleAuthUrl(state);
        return res.redirect(googleAuthUrl);
    };

    /**
     * GET /api/auth/google/callback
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

            if (result.needsRegistration) {
                this.setGoogleSignupCookie(res, result.tempToken);
                return res.redirect(`${frontendUrl}/login?google_setup=1`);
            }

            this.clearGoogleSignupCookie(res);
            authController.setRefreshTokenCookie(res, result.refreshToken);
            return res.redirect(`${frontendUrl}/auth/google/callback`);
        } catch (err) {
            this.clearOAuthStateCookie(res);
            const errorCode = err?.code === 'ACCOUNT_LOCKED' ? 'account_locked' : 'google_auth_failed';
            return res.redirect(`${frontendUrl}/login?oauth_error=${errorCode}`);
        }
    };

    /**
     * GET /api/auth/google/pending-signup
     * Trả thông tin gợi ý an toàn (email, full_name, suggested_username) từ cookie HttpOnly tempToken.
     */
    getPendingGoogleSignup = asyncHandler(async (req, res) => {
        const tempToken = req.cookies?.[GOOGLE_SIGNUP_COOKIE_NAME];
        const profile = googleAuthService.verifyGoogleSignupToken(tempToken);

        return res.status(200).json({
            status: 'success',
            data: {
                email: profile.email,
                full_name: profile.full_name,
                suggested_username: profile.suggested_username,
            },
            message: 'Lấy thông tin đăng ký Google thành công.',
        });
    });

    /**
     * POST /api/auth/google/complete-registration
     */
    completeGoogleRegistration = asyncHandler(async (req, res) => {
        const tempToken = req.cookies?.[GOOGLE_SIGNUP_COOKIE_NAME];
        const { username, password, full_name } = req.body || {};

        const result = await googleAuthService.completeGoogleRegistration({
            tempToken,
            username,
            password,
            full_name,
        });

        this.clearGoogleSignupCookie(res);
        authController.setRefreshTokenCookie(res, result.refreshToken);

        return res.status(201).json({
            status: 'success',
            data: {
                accessToken: result.accessToken,
                token: result.accessToken,
                tokenType: 'Bearer',
                user: result.user,
            },
            message: 'Hoàn tất đăng ký tài khoản hội viên thành công!',
        });
    });
}

module.exports = new GoogleAuthController();
module.exports.GoogleAuthController = GoogleAuthController;