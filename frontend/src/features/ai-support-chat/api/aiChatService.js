import { apiClient, API_BASE_URL } from '../../../shared/api/client';
import { MESSAGE_SENDER } from '../model/chat.types';

/**
 * Formats a Date object into "hh:mm" for chat timestamps.
 * @param {Date} [date]
 * @returns {string}
 */
export function formatChatTimestamp(date = new Date()) {
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Sends a chat message to POST /api/ai/chat with SSE streaming support.
 * Automatically refreshes the access token once on 401.
 */
async function postChatStream({ message, history, sessionId, onChunk, signal }, isRetry = false) {
  const token = apiClient.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(`${API_BASE_URL}/ai/chat`, {
    method: 'POST',
    credentials: 'include',
    headers,
    signal,
    body: JSON.stringify({ message, history, sessionId, stream: true }),
  });

  if (response.status === 401 && !isRetry) {
    await apiClient.handleTokenRefresh();
    return postChatStream({ message, history, sessionId, onChunk, signal }, true);
  }

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    const err = new Error(errPayload.message || `Lỗi kết nối (${response.status})`);
    if (errPayload?.data?.quota) {
      err.quota = errPayload.data.quota;
    }
    throw err;
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    const json = await response.json();
    const reply = json?.data?.reply || '';
    if (reply && onChunk) onChunk(reply, reply);
    return {
      fullText: reply,
      sessionId: json?.data?.sessionId || sessionId || null,
      quota: json?.data?.quota || null,
    };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let resolvedSessionId = sessionId || null;
  let resolvedQuota = null;

  let reading = true;
  while (reading) {
    const { value, done } = await reader.read();
    if (done) {
      reading = false;
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || '';

    for (const rawEvent of events) {
      const dataLine = rawEvent.split(/\r?\n/).find((line) => line.startsWith('data:'));
      if (!dataLine) continue;

      const payloadStr = dataLine.slice(5).trim();
      if (!payloadStr) continue;

      const parsed = JSON.parse(payloadStr);
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.sessionId) {
        resolvedSessionId = parsed.sessionId;
      }
      if (parsed.quota) {
        resolvedQuota = parsed.quota;
      }
      if (parsed.chunk) {
        fullText += parsed.chunk;
        if (onChunk) onChunk(parsed.chunk, fullText);
      }
    }
  }

  return { fullText, sessionId: resolvedSessionId, quota: resolvedQuota };
}

export const aiChatService = {
  /**
   * Sends a user message and streams the bot response.
   * @param {{ text: string, history?: Array, sessionId?: string|null, onChunk?: Function, signal?: AbortSignal }} payload
   */
  async sendMessage({ text, history = [], sessionId = null, onChunk, signal }) {
    const {
      fullText,
      sessionId: resolvedSessionId,
      quota,
    } = await postChatStream({
      message: text,
      history,
      sessionId,
      onChunk,
      signal,
    });

    const lines = (fullText || 'Xin lỗi, mình chưa nhận được phản hồi. Bạn vui lòng thử lại nhé.')
      .split('\n')
      .filter((line, idx, arr) => line.trim() !== '' || (idx > 0 && idx < arr.length - 1));

    return {
      sessionId: resolvedSessionId,
      quota,
      message: {
        id: `bot-${Date.now()}`,
        sender: MESSAGE_SENDER.BOT,
        lines: lines.length > 0 ? lines : ['...'],
        timestamp: formatChatTimestamp(),
      },
    };
  },

  async getQuota() {
    const res = await apiClient.request('/ai/quota');
    return res?.data || null;
  },

  async listSessions() {
    const res = await apiClient.request('/ai/sessions');
    return Array.isArray(res?.data) ? res.data : [];
  },

  async getSessionMessages(sessionId) {
    const res = await apiClient.request(`/ai/sessions/${encodeURIComponent(sessionId)}/messages`);
    return res?.data || null;
  },

  async deleteSession(sessionId) {
    await apiClient.request(`/ai/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
  },

  async clearAllSessions() {
    await apiClient.request('/ai/sessions', {
      method: 'DELETE',
    });
  },
};
