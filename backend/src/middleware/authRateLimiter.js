/**
 * In-memory sliding-window rate limiter theo địa chỉ IP cho các endpoint xác thực công khai.
 */
function formatWaitDuration(seconds) {
  const safeSeconds = Math.max(1, Number(seconds) || 1);
  if (safeSeconds >= 60) {
    return `${Math.ceil(safeSeconds / 60)} phút`;
  }
  return `${safeSeconds} giây`;
}

function resolveClientKey(req, scope) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const firstForwarded = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  const ip = firstForwarded || req.ip || req.socket?.remoteAddress || 'unknown';
  return `${scope}:${ip}`;
}

function createAuthRateLimiter({ maxRequests = 5, windowMs = 15 * 60 * 1000, scope = 'auth' } = {}) {
  const requestTimestamps = new Map();

  const middleware = (req, res, next) => {
    const key = resolveClientKey(req, scope);
    const now = Date.now();
    const windowStart = now - windowMs;
    const activeHistory = (requestTimestamps.get(key) || []).filter((ts) => ts > windowStart);

    if (activeHistory.length >= maxRequests) {
      const resetInSeconds = Math.max(1, Math.ceil((activeHistory[0] + windowMs - now) / 1000));
      return res.status(429).json({
        status: 'error',
        message: `Bạn thao tác quá nhiều lần. Vui lòng chờ ${formatWaitDuration(resetInSeconds)} rồi thử lại.`,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: resetInSeconds
        }
      });
    }

    activeHistory.push(now);
    requestTimestamps.set(key, activeHistory);
    return next();
  };

  middleware.reset = () => requestTimestamps.clear();
  return middleware;
}

module.exports = {
  createAuthRateLimiter,
  registerRateLimiter: createAuthRateLimiter({ maxRequests: 10, windowMs: 15 * 60 * 1000, scope: 'register' }),
  registerEmailOtpRateLimiter: createAuthRateLimiter({ maxRequests: 5, windowMs: 15 * 60 * 1000, scope: 'register_email_otp' }),
  forgotPasswordRateLimiter: createAuthRateLimiter({ maxRequests: 5, windowMs: 15 * 60 * 1000, scope: 'forgot' }),
  resetPasswordRateLimiter: createAuthRateLimiter({ maxRequests: 10, windowMs: 15 * 60 * 1000, scope: 'reset' }),
};