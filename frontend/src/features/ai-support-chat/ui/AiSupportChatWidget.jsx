import React from 'react';
import { useAiSupportChat } from '../hooks/useAiSupportChat';
import ChatHeader from './ChatHeader';
import ChatMessageBubble from './ChatMessageBubble';
import QuickReplyGrid from './QuickReplyGrid';
import ChatInputFooter from './ChatInputFooter';
import ChatBubbleTrigger from './ChatBubbleTrigger';
import ChatHistoryView from './ChatHistoryView';
import BotAvatar from './BotAvatar';

/**
 * AiSupportChatWidget
 * Self-contained floating AI customer support chat widget.
 * Toggles smoothly between a circular floating bubble, active chat window, and saved history view.
 */
export default function AiSupportChatWidget({
  defaultOpen = false,
  positionClassName = 'bottom-5 right-5',
}) {
  const {
    isOpen,
    openChat,
    closeChat,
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
    quickReplies,
    messagesEndRef,
    handleSendMessage,
    handleQuickReply,
    resetConversation,
  } = useAiSupportChat({ defaultOpen });

  return (
    <div className={`fixed ${positionClassName} z-50 flex flex-col items-end font-sans`}>
      {isOpen ? (
        <section
          role="dialog"
          aria-label="Trợ lý AI NEXUS"
          className="w-[calc(100vw-2rem)] sm:w-[400px] max-h-[min(520px,calc(100vh-2.5rem))] bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28),0_4px_16px_rgba(15,23,42,0.08)] flex flex-col overflow-hidden transition-all duration-200"
        >
          <ChatHeader
            onCollapse={closeChat}
            onResetConversation={resetConversation}
            onOpenHistory={openHistoryView}
            onClearAllHistory={clearAllHistory}
            historyCount={sessions.length}
          />

          {viewMode === 'history' ? (
            <ChatHistoryView
              sessions={sessions}
              activeSessionId={activeSessionId}
              onSelectSession={selectSession}
              onDeleteSession={deleteHistorySession}
              onClearAll={clearAllHistory}
              onBack={closeHistoryView}
            />
          ) : (
            <>
              {/* Chat Body */}
              <div className="flex-1 overflow-y-auto bg-white px-5 py-5 sm:px-6 sm:py-6 space-y-4">
                {messages.map((msg) => (
                  <ChatMessageBubble key={msg.id} message={msg} />
                ))}

                {showQuickReplies && (
                  <QuickReplyGrid
                    items={quickReplies}
                    onSelect={handleQuickReply}
                    disabled={isTyping}
                  />
                )}

                {isTyping && (
                  <div className="flex items-start gap-2.5">
                    <BotAvatar variant="message" className="mt-0.5" />
                    <div className="bg-[#F2F4F8] rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6B7280] animate-bounce [animation-delay:-0.3s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6B7280] animate-bounce [animation-delay:-0.15s]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6B7280] animate-bounce" />
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <ChatInputFooter
                value={inputValue}
                onChange={setInputValue}
                onSend={handleSendMessage}
                disabled={isTyping}
                quota={quota}
              />
            </>
          )}
        </section>
      ) : (
        <ChatBubbleTrigger onClick={openChat} />
      )}
    </div>
  );
}
