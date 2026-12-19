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
  USER: 'user'
});

/** @type {ChatMessage} */
export const INITIAL_WELCOME_MESSAGE = {
  id: 'welcome-bot-msg',
  sender: MESSAGE_SENDER.BOT,
  lines: [
    'Xin chào! 👋',
    'Mình là trợ lý AI của NEXUS Cloud Gaming.',
    'Mình có thể hỗ trợ gì cho bạn hôm nay?'
  ],
  timestamp: new Date().toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit'
  })
};

/** @type {QuickReplyItem[]} */
export const DEFAULT_QUICK_REPLIES = [
  {
    id: 'remote_rental',
    label: 'Thuê máy từ xa',
    iconName: 'Monitor'
  },
  {
    id: 'wallet_topup',
    label: 'Nạp tiền & Ví',
    iconName: 'CreditCard'
  },
  {
    id: 'combo_plans',
    label: 'Gói Combo Time',
    iconName: 'Package'
  },
  {
    id: 'talk_to_agent',
    label: 'Gặp nhân viên',
    iconName: 'User'
  }
];
