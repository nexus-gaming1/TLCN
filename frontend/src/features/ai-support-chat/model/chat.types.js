/**
 * @typedef {'bot' | 'user'} MessageSender
 */

/**
 * @typedef {Object} ChatMessage
 * @property {string} id
 * @property {MessageSender} sender
 * @property {string[]} lines - Text lines for clean multi-line rendering
 * @property {string} timestamp - Formatted display time (e.g. "11:30")
 */

/**
 * @typedef {'remote_rental' | 'wallet_topup' | 'combo_plans' | 'talk_to_agent'} QuickReplyActionId
 */

/**
 * @typedef {Object} QuickReplyItem
 * @property {QuickReplyActionId} id
 * @property {string} label
 * @property {string} iconName
 */

export const MESSAGE_SENDER = Object.freeze({
  BOT: 'bot',
  USER: 'user',
});

/** @type {ChatMessage} */
export const INITIAL_WELCOME_MESSAGE = {
  id: 'welcome-bot-msg',
  sender: MESSAGE_SENDER.BOT,
  lines: [
    'Xin chào! 👋',
    'Mình là trợ lý AI của NEXUS Cloud Gaming.',
    'Mình có thể hỗ trợ gì cho bạn hôm nay?',
  ],
  timestamp: new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }),
};

/** @type {QuickReplyItem[]} */
export const DEFAULT_QUICK_REPLIES = [
  {
    id: 'remote_rental',
    label: 'Thuê máy từ xa',
    iconName: 'Monitor',
  },
  {
    id: 'wallet_topup',
    label: 'Nạp tiền & Ví',
    iconName: 'CreditCard',
  },
  {
    id: 'combo_plans',
    label: 'Gói Combo Time',
    iconName: 'Package',
  },
  {
    id: 'talk_to_agent',
    label: 'Gặp nhân viên',
    iconName: 'User',
  },
];

export const CHAT_STORAGE_PREFIX = 'nexus_ai_support_chat_state_v1';

export function getChatStorageKey(userId) {
  return userId ? `${CHAT_STORAGE_PREFIX}:${userId}` : null;
}

export function clearAiChatSessionStorage(
  storage = typeof window !== 'undefined' ? window.sessionStorage : null
) {
  try {
    if (!storage) return;
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key === CHAT_STORAGE_PREFIX || key?.startsWith(`${CHAT_STORAGE_PREFIX}:`)) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => storage.removeItem(key));
  } catch {
    // Ignore storage access errors
  }
}

export function loadPersistedChatState(
  userId,
  defaultOpen = false,
  storage = typeof window !== 'undefined' ? window.sessionStorage : null
) {
  const storageKey = getChatStorageKey(userId);
  if (!storageKey || !storage) return null;
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || String(parsed.userId) !== String(userId)) {
      return null;
    }
    return {
      isOpen: typeof parsed.isOpen === 'boolean' ? parsed.isOpen : defaultOpen,
      viewMode: parsed.viewMode === 'history' ? 'history' : 'chat',
      activeSessionId: parsed.activeSessionId || null,
      messages:
        Array.isArray(parsed.messages) && parsed.messages.length > 0
          ? parsed.messages
          : [INITIAL_WELCOME_MESSAGE],
      inputValue: typeof parsed.inputValue === 'string' ? parsed.inputValue : '',
    };
  } catch {
    return null;
  }
}

export function persistChatState(
  userId,
  state,
  storage = typeof window !== 'undefined' ? window.sessionStorage : null
) {
  const storageKey = getChatStorageKey(userId);
  if (!storageKey || !storage) return false;
  try {
    storage.setItem(
      storageKey,
      JSON.stringify({
        userId,
        ...state,
      })
    );
    return true;
  } catch {
    return false;
  }
}
