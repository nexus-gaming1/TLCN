import { useState, useCallback, useEffect, useRef } from 'react';
import {
  INITIAL_WELCOME_MESSAGE,
  DEFAULT_QUICK_REPLIES,
  MESSAGE_SENDER,
  clearAiChatSessionStorage,
  loadPersistedChatState,
  persistChatState
} from '../model/chat.types';
import { aiChatService, formatChatTimestamp } from '../api/aiChatService';
import { useAuth } from '../../../shared/context/AuthContext';

export { clearAiChatSessionStorage };

const MAX_HISTORY_MESSAGES = 10; // 5 turns (user + bot)
const DEFAULT_QUOTA = { limit: 20, remaining: 20, resetInSeconds: 0 };

/**
 * Encapsulates all state and interaction logic for the AI Support Chat widget.
 * Syncs multi-session chat history with the backend MySQL database and preserves
 * open/conversation state across route navigation via user-scoped sessionStorage.
 */
export function useAiSupportChat({ defaultOpen = false } = {}) {
  const { currentUser } = useAuth() || {};
  const rawUserId = currentUser?.user_id ?? currentUser?.member_id ?? currentUser?.id ?? null;
  const currentUserId = rawUserId !== null && rawUserId !== undefined ? String(rawUserId) : null;

  const initialPersisted = useRef(loadPersistedChatState(currentUserId, defaultOpen)).current;

  const [isOpen, setIsOpen] = useState(initialPersisted ? initialPersisted.isOpen : defaultOpen);
  const [viewMode, setViewMode] = useState(initialPersisted ? initialPersisted.viewMode : 'chat'); // 'chat' | 'history'
  const [activeSessionId, setActiveSessionId] = useState(
    initialPersisted ? initialPersisted.activeSessionId : null
  );
  const [sessions, setSessions] = useState([]);
  const [messages, setMessages] = useState(
    initialPersisted ? initialPersisted.messages : [INITIAL_WELCOME_MESSAGE]
  );
  const [inputValue, setInputValue] = useState(initialPersisted ? initialPersisted.inputValue : '');
  const [isTyping, setIsTyping] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(true);
  const [quota, setQuota] = useState(DEFAULT_QUOTA);
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const prevUserIdRef = useRef(currentUserId);

  // Reset or reload chat state immediately when user logs out or switches account on the same tab
  useEffect(() => {
    if (prevUserIdRef.current === currentUserId) return;
    prevUserIdRef.current = currentUserId;
    abortControllerRef.current?.abort();

    const nextPersisted = loadPersistedChatState(currentUserId, defaultOpen);
    setIsOpen(nextPersisted ? nextPersisted.isOpen : defaultOpen);
    setViewMode(nextPersisted ? nextPersisted.viewMode : 'chat');
    setActiveSessionId(nextPersisted ? nextPersisted.activeSessionId : null);
    setMessages(nextPersisted ? nextPersisted.messages : [INITIAL_WELCOME_MESSAGE]);
    setInputValue(nextPersisted ? nextPersisted.inputValue : '');
    setSessions([]);
    setIsTyping(false);
    setShowQuickReplies(true);
    setQuota(DEFAULT_QUOTA);
  }, [currentUserId, defaultOpen]);

  // Persist widget open state and current conversation per user across page navigation
  useEffect(() => {
    persistChatState(currentUserId, {
      isOpen,
      viewMode,
      activeSessionId,
      messages,
      inputValue
    });
  }, [currentUserId, isOpen, viewMode, activeSessionId, messages, inputValue]);

  const refreshSessions = useCallback(async () => {
    try {
      const list = await aiChatService.listSessions();
      setSessions(list);
    } catch {
      // Ignore silent background fetch failures when unauthenticated or offline
    }
  }, []);

  const refreshQuota = useCallback(async () => {
    try {
      const nextQuota = await aiChatService.getQuota();
      if (nextQuota) {
        setQuota(nextQuota);
      }
    } catch {
      // Ignore silent quota fetch errors
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshSessions();
      refreshQuota();
    }
  }, [isOpen, refreshSessions, refreshQuota]);

  // Auto-refresh quota once the rate-limit window resets
  useEffect(() => {
    if (!isOpen || !quota || quota.remaining >= quota.limit || !quota.resetInSeconds) {
      return undefined;
    }
    const timer = setTimeout(() => {
      refreshQuota();
    }, quota.resetInSeconds * 1000 + 250);
    return () => clearTimeout(timer);
  }, [isOpen, quota, refreshQuota]);

  const openChat = useCallback(() => setIsOpen(true), []);
  const closeChat = useCallback(() => setIsOpen(false), []);
  const toggleChat = useCallback(() => setIsOpen((prev) => !prev), []);

  const openHistoryView = useCallback(() => {
    refreshSessions();
    setViewMode('history');
  }, [refreshSessions]);

  const closeHistoryView = useCallback(() => {
    setViewMode('chat');
  }, []);

  useEffect(() => {
    if (!isOpen || viewMode !== 'chat') return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, isOpen, viewMode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (viewMode === 'history') {
          setViewMode('chat');
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, viewMode]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const dispatchMessage = useCallback(
    async (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const userMessage = {
        id: `user-${Date.now()}`,
        sender: MESSAGE_SENDER.USER,
        lines: [trimmed],
        timestamp: formatChatTimestamp()
      };

      const historyPayload = messages
        .filter((msg) => msg.id !== INITIAL_WELCOME_MESSAGE.id)
        .slice(-MAX_HISTORY_MESSAGES)
        .map((msg) => ({
          sender: msg.sender,
          text: msg.lines.join('\n')
        }));

      const streamingBotId = `bot-${Date.now() + 1}`;
      let hasStartedStreaming = false;

      setViewMode('chat');
      setMessages((prev) => [...prev, userMessage]);
      setShowQuickReplies(false);
      setIsTyping(true);

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await aiChatService.sendMessage({
          text: trimmed,
          history: historyPayload,
          sessionId: activeSessionId,
          signal: controller.signal,
          onChunk: (_chunk, accumulatedText) => {
            const nextLines = accumulatedText.split('\n');
            if (!hasStartedStreaming) {
              hasStartedStreaming = true;
              setIsTyping(false);
              setMessages((prev) => [
                ...prev,
                {
                  id: streamingBotId,
                  sender: MESSAGE_SENDER.BOT,
                  lines: nextLines,
                  timestamp: formatChatTimestamp()
                }
              ]);
            } else {
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === streamingBotId ? { ...msg, lines: nextLines } : msg
                )
              );
            }
          }
        });

        if (!hasStartedStreaming && result?.message) {
          setMessages((prev) => [...prev, result.message]);
        }

        if (result?.sessionId) {
          setActiveSessionId(result.sessionId);
        }
        if (result?.quota) {
          setQuota(result.quota);
        } else {
          refreshQuota();
        }
        refreshSessions();
      } catch (err) {
        if (err?.name === 'AbortError') return;
        if (err?.quota) {
          setQuota(err.quota);
        }
        const errorText = err?.message || 'Xin lỗi, đã có sự cố kết nối. Bạn vui lòng thử lại nhé.';
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-err-${Date.now()}`,
            sender: MESSAGE_SENDER.BOT,
            lines: [errorText],
            timestamp: formatChatTimestamp()
          }
        ]);
      } finally {
        setIsTyping(false);
        setShowQuickReplies(true);
      }
    },
    [messages, activeSessionId, refreshSessions]
  );

  const handleSendMessage = useCallback(() => {
    if (!inputValue.trim() || isTyping) return;
    const textToSend = inputValue;
    setInputValue('');
    dispatchMessage(textToSend);
  }, [inputValue, isTyping, dispatchMessage]);

  const handleQuickReply = useCallback(
    (item) => {
      if (isTyping) return;
      dispatchMessage(item.label);
    },
    [isTyping, dispatchMessage]
  );

  const resetConversation = useCallback(() => {
    abortControllerRef.current?.abort();
    setActiveSessionId(null);
    setMessages([INITIAL_WELCOME_MESSAGE]);
    setShowQuickReplies(true);
    setInputValue('');
    setIsTyping(false);
    setViewMode('chat');
  }, []);

  const selectSession = useCallback(async (sessionId) => {
    try {
      abortControllerRef.current?.abort();
      const sessionData = await aiChatService.getSessionMessages(sessionId);
      if (!sessionData) return;
      setActiveSessionId(sessionData.id);
      setMessages(
        sessionData.messages?.length ? sessionData.messages : [INITIAL_WELCOME_MESSAGE]
      );
      setShowQuickReplies(true);
      setIsTyping(false);
      setViewMode('chat');
    } catch {
      // Keep current view if loading fails
    }
  }, []);

  const deleteHistorySession = useCallback(
    async (sessionId) => {
      try {
        await aiChatService.deleteSession(sessionId);
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        if (sessionId === activeSessionId) {
          setActiveSessionId(null);
          setMessages([INITIAL_WELCOME_MESSAGE]);
          setShowQuickReplies(true);
        }
      } catch {
        // Ignore delete errors
      }
    },
    [activeSessionId]
  );

  const clearAllHistory = useCallback(async () => {
    try {
      abortControllerRef.current?.abort();
      await aiChatService.clearAllSessions();
      setSessions([]);
      setActiveSessionId(null);
      setMessages([INITIAL_WELCOME_MESSAGE]);
      setShowQuickReplies(true);
      setIsTyping(false);
      setViewMode('chat');
    } catch {
      // Ignore clear errors
    }
  }, []);

  return {
    isOpen,
    openChat,
    closeChat,
    toggleChat,
    viewMode,
    openHistoryView,
    closeHistoryView,
    sessions,
    activeSessionId,
    selectSession,
    deleteHistorySession,
    clearAllHistory,
    messages,
    inputValue,
    setInputValue,
    isTyping,
    showQuickReplies,
    quota,
    quickReplies: DEFAULT_QUICK_REPLIES,
    messagesEndRef,
    handleSendMessage,
    handleQuickReply,
    resetConversation
  };
}
