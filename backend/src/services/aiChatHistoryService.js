const db = require('../models');

const MAX_SESSIONS_LIST = 30;

function buildTitleFromText(text = '') {
  const clean = String(text).trim().replace(/\s+/g, ' ');
  if (!clean) return 'Cuộc trò chuyện mới';
  return clean.length > 48 ? `${clean.slice(0, 48)}...` : clean;
}

/**
 * Lists the most recent AI chat sessions for the authenticated member.
 * Strictly scoped by memberId from JWT.
 */
async function listSessions(memberId) {
  const sessions = await db.AiChatSession.findAll({
    where: { member_id: memberId },
    include: [
      {
        model: db.AiChatMessage,
        as: 'messages',
        attributes: ['message_id', 'sender', 'content', 'created_at'],
        separate: true,
        limit: 1,
        order: [['created_at', 'DESC'], ['message_id', 'DESC']]
      }
    ],
    order: [['updated_at', 'DESC']],
    limit: MAX_SESSIONS_LIST
  });

  return sessions.map((s) => {
    const lastMsg = s.messages?.[0];
    return {
      id: String(s.session_id),
      title: s.title,
      updatedAt: s.updated_at ? new Date(s.updated_at).getTime() : Date.now(),
      preview: lastMsg?.content || ''
    };
  });
}

/**
 * Fetches all messages for a specific session owned by memberId.
 */
async function getSessionMessages(memberId, sessionId) {
  const session = await db.AiChatSession.findOne({
    where: { session_id: sessionId, member_id: memberId },
    include: [
      {
        model: db.AiChatMessage,
        as: 'messages',
        attributes: ['message_id', 'sender', 'content', 'created_at']
      }
    ],
    order: [[{ model: db.AiChatMessage, as: 'messages' }, 'created_at', 'ASC']]
  });

  if (!session) {
    const err = new Error('Không tìm thấy cuộc trò chuyện.');
    err.statusCode = 404;
    throw err;
  }

  return {
    id: String(session.session_id),
    title: session.title,
    updatedAt: session.updated_at ? new Date(session.updated_at).getTime() : Date.now(),
    messages: (session.messages || []).map((m) => ({
      id: `db-${m.message_id}`,
      sender: m.sender,
      lines: String(m.content || '').split('\n'),
      timestamp: new Date(m.created_at).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit'
      })
    }))
  };
}

/**
 * Persists a completed user + bot message turn into MySQL.
 * Creates a new session if sessionId is omitted or not owned by memberId.
 */
async function saveTurn({ memberId, sessionId, userText, botText }) {
  if (!memberId || !userText?.trim() || !botText?.trim()) {
    return null;
  }

  let session = null;
  if (sessionId) {
    session = await db.AiChatSession.findOne({
      where: { session_id: sessionId, member_id: memberId }
    });
  }

  if (!session) {
    session = await db.AiChatSession.create({
      member_id: memberId,
      title: buildTitleFromText(userText)
    });
  } else {
    session.changed('updated_at', true);
    await session.save();
  }

  await db.AiChatMessage.bulkCreate([
    {
      session_id: session.session_id,
      sender: 'user',
      content: userText.trim()
    },
    {
      session_id: session.session_id,
      sender: 'bot',
      content: botText.trim()
    }
  ]);

  return {
    sessionId: String(session.session_id),
    title: session.title
  };
}

/**
 * Deletes a single session owned by memberId.
 */
async function deleteSession(memberId, sessionId) {
  const deletedCount = await db.AiChatSession.destroy({
    where: { session_id: sessionId, member_id: memberId }
  });

  if (deletedCount === 0) {
    const err = new Error('Không tìm thấy cuộc trò chuyện để xóa.');
    err.statusCode = 404;
    throw err;
  }

  return true;
}

/**
 * Deletes all AI chat sessions owned by memberId.
 */
async function clearAllSessions(memberId) {
  await db.AiChatSession.destroy({
    where: { member_id: memberId }
  });
  return true;
}

module.exports = {
  listSessions,
  getSessionMessages,
  saveTurn,
  deleteSession,
  clearAllSessions,
  buildTitleFromText
};
