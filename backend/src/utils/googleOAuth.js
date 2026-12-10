const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';

/**
 * Đọc cấu hình Google OAuth2 từ biến môi trường.
 */
function getGoogleOAuthConfig() {
  const port = process.env.PORT || 3001;
  return {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    redirectUri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${port}/api/auth/google/callback`,
    frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  };
}

/**
 * Kiểm tra đã cấu hình đầy đủ thông tin Google OAuth2 hay chưa.
 */
function isGoogleOAuthConfigured() {
  const { clientId, clientSecret } = getGoogleOAuthConfig();
  return Boolean(clientId && clientSecret);
}

/**
 * Tạo URL chuyển hướng người dùng sang trang đăng nhập Google.
 */
function buildGoogleAuthUrl(state) {
  const { clientId, redirectUri } = getGoogleOAuthConfig();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  return `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;
}

/**
 * Đổi authorization code lấy access_token từ Google và truy vấn thông tin user.
 */
async function exchangeCodeForUserProfile(code) {
  if (!code) {
    throw new Error('Thiếu mã xác thực (code) từ Google.');
  }

  const { clientId, clientSecret, redirectUri } = getGoogleOAuthConfig();
  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(tokenData.error_description || 'Không thể trao đổi mã xác thực với Google.');
  }

  const profileRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok || !profile.sub || !profile.email) {
    throw new Error('Không thể lấy thông tin hồ sơ từ Google.');
  }

  if (profile.email_verified === false) {
    throw new Error('Email Google chưa được xác minh.');
  }

  return {
    googleId: String(profile.sub),
    email: String(profile.email).trim().toLowerCase(),
    fullName: profile.name ? String(profile.name).trim() : String(profile.email).split('@')[0],
    avatarUrl: profile.picture ? String(profile.picture) : null,
  };
}

module.exports = {
  getGoogleOAuthConfig,
  isGoogleOAuthConfigured,
  buildGoogleAuthUrl,
  exchangeCodeForUserProfile,
};
