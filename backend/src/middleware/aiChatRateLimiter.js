/**
 * In-memory sliding-window rate limiter per authenticated account for AI chat.
 * Default: max 20 messages per 60 seconds per user_id.
 */
function createAiChatRateLimiter({ maxRequests = 20, windowMs = 60 * 1000 } = {}) {
  const requestTimestamps = new Map();

  const getQuotaStatus = (userKey) => {
    const key = String(userKey || 'anonymous');
    const now = Date.now();
    const windowStart = now - windowMs;
    const activeHistory = (requestTimestamps.get(key) || []).filter((ts) => ts > windowStart);

    if (activeHistory.length === 0) {
      requestTimestamps.delete(key);
    } else {
      requestTimestamps.set(key, activeHistory);
    }

    const remaining = Math.max(0, maxRequests - activeHistory.length);
    const oldestTs = activeHistory[0];
    const resetInSeconds = oldestTs
      ? Math.max(1, Math.ceil((oldestTs + windowMs - now) / 1000))
      : 0;

    return {
      limit: maxRequests,
      used: activeHistory.length,
      remaining,
      resetInSeconds,
      windowSeconds: Math.round(windowMs / 1000)
    };
  };

  const middleware = (req, res, next) => {
    const userKey = String(req.user?.user_id || req.ip || 'anonymous');
    const currentStatus = getQuotaStatus(userKey);

    if (currentStatus.remaining <= 0) {
      return res.status(429).json({
        status: 'error',
        message: `Bạn đã dùng hết lượt gửi trong phút này. Vui lòng chờ ${currentStatus.resetInSeconds} giây rồi thử lại nhé.`,
        data: { quota: currentStatus },
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          details: `Max ${maxRequests} requests per ${windowMs / 1000}s`
        }
      });
    }

    const history = requestTimestamps.get(userKey) || [];
    history.push(Date.now());
    requestTimestamps.set(userKey, history);

    req.aiQuota = getQuotaStatus(userKey);
    next();
  };

  middleware.getQuotaStatus = getQuotaStatus;
  middleware.reset = () => requestTimestamps.clear();
  return middleware;
}

module.exports = {
  createAiChatRateLimiter,
  aiChatRateLimiter: createAiChatRateLimiter()
};
