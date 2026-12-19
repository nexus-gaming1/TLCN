const { generateAiReply } = require('../services/aiChatService');
const aiChatHistoryService = require('../services/aiChatHistoryService');
const { aiChatRateLimiter } = require('../middleware/aiChatRateLimiter');

/**
 * POST /api/ai/chat
 * Handles customer AI chat requests with optional SSE streaming and DB persistence.
 * Uses req.user.user_id strictly from verified JWT.
 */
exports.chat = async (req, res, next) => {
  const { message, history = [], sessionId = null, stream = true } = req.body || {};

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({
      status: 'error',
      message: 'Vui lòng nhập nội dung tin nhắn.',
      data: null
    });
  }

  const memberId = req.user?.user_id;

  if (!stream) {
    try {
      const reply = await generateAiReply({ memberId, message, history, stream: false });
      const saved = await aiChatHistoryService
        .saveTurn({ memberId, sessionId, userText: message, botText: reply })
        .catch(() => null);

      return res.status(200).json({
        status: 'success',
        message: 'Phản hồi thành công',
        data: {
          reply,
          sessionId: saved?.sessionId || sessionId || null,
          quota: req.aiQuota || null
        }
      });
    } catch (err) {
      return next(err);
    }
  }

  // Streaming SSE mode
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  try {
    const fullText = await generateAiReply({
      memberId,
      message,
      history,
      stream: true,
      onChunk: (chunk) => {
        if (!clientClosed) {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }
      }
    });

    const saved = await aiChatHistoryService
      .saveTurn({ memberId, sessionId, userText: message, botText: fullText })
      .catch(() => null);

    if (!clientClosed) {
      res.write(
        `data: ${JSON.stringify({
          done: true,
          sessionId: saved?.sessionId || sessionId || null,
          quota: req.aiQuota || null
        })}\n\n`
      );
      res.end();
    }
  } catch (err) {
    if (!clientClosed) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'Lỗi kết nối trợ lý AI' })}\n\n`);
      res.end();
    }
  }
};

exports.listSessions = async (req, res, next) => {
  try {
    const sessions = await aiChatHistoryService.listSessions(req.user.user_id);
    return res.status(200).json({
      status: 'success',
      message: 'Lấy danh sách lịch sử trò chuyện thành công',
      data: sessions
    });
  } catch (err) {
    return next(err);
  }
};

exports.getSessionMessages = async (req, res, next) => {
  try {
    const session = await aiChatHistoryService.getSessionMessages(
      req.user.user_id,
      req.params.sessionId
    );
    return res.status(200).json({
      status: 'success',
      message: 'Lấy nội dung cuộc trò chuyện thành công',
      data: session
    });
  } catch (err) {
    return next(err);
  }
};

exports.deleteSession = async (req, res, next) => {
  try {
    await aiChatHistoryService.deleteSession(req.user.user_id, req.params.sessionId);
    return res.status(200).json({
      status: 'success',
      message: 'Đã xóa cuộc trò chuyện',
      data: null
    });
  } catch (err) {
    return next(err);
  }
};

exports.clearAllSessions = async (req, res, next) => {
  try {
    await aiChatHistoryService.clearAllSessions(req.user.user_id);
    return res.status(200).json({
      status: 'success',
      message: 'Đã xóa toàn bộ lịch sử trò chuyện',
      data: null
    });
  } catch (err) {
    return next(err);
  }
};

exports.getQuota = (req, res) => {
  const quota = aiChatRateLimiter.getQuotaStatus(req.user?.user_id);
  return res.status(200).json({
    status: 'success',
    message: 'Lấy thông tin lượt sử dụng thành công',
    data: quota
  });
};
