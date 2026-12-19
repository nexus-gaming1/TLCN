import React from 'react';
import { ArrowLeft, MessageSquare, Trash2 } from 'lucide-react';

function formatHistoryDate(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit'
  });
}

/**
 * Displays saved customer chat conversations inside the chat widget body.
 * Allows reviewing, resuming, deleting individual conversations, or clearing all history.
 */
export default function ChatHistoryView({
  sessions,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onClearAll,
  onBack
}) {
  return (
    <div className="flex-1 flex flex-col bg-white overflow-hidden">
      <div className="px-5 py-3 border-b border-[#E2E8F0] flex items-center justify-between shrink-0 bg-[#F8FAFC]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0E55E5] hover:text-[#1256DF] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại chat
        </button>

        {sessions.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-red-600 hover:text-red-700 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa tất cả
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {sessions.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
            <div className="w-11 h-11 rounded-full bg-[#EFF6FF] flex items-center justify-center text-[#0E55E5] mb-3">
              <MessageSquare className="w-5 h-5" />
            </div>
            <p className="text-[14px] font-semibold text-[#1F2937]">
              Chưa có lịch sử trò chuyện
            </p>
            <p className="text-[12.5px] text-[#6B7280] mt-1">
              Các cuộc trò chuyện của bạn sẽ tự động được lưu lại tại đây.
            </p>
          </div>
        ) : (
          sessions.map((session) => {
            const isCurrent = session.id === activeSessionId;
            const lastMsg = session.messages?.[session.messages.length - 1];
            const preview = session.preview || lastMsg?.lines?.join(' ') || '';

            return (
              <div
                key={session.id}
                onClick={() => onSelectSession(session.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSession(session.id);
                  }
                }}
                className={`group flex items-start justify-between gap-2.5 p-3 rounded-xl border transition-all cursor-pointer ${
                  isCurrent
                    ? 'bg-[#EFF6FF]/70 border-[#0E55E5]/40'
                    : 'bg-white border-[#E2E8F0] hover:border-[#0E55E5]/35 hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-[13.5px] font-semibold text-[#1F2937] truncate">
                      {session.title}
                    </p>
                    {isCurrent && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#0E55E5]/10 text-[#0E55E5] shrink-0">
                        Đang mở
                      </span>
                    )}
                  </div>
                  {preview && (
                    <p className="text-[12px] text-[#6B7280] truncate mt-0.5">
                      {preview}
                    </p>
                  )}
                  <span className="block text-[11px] text-[#9CA3AF] mt-1">
                    {formatHistoryDate(session.updatedAt)}
                  </span>
                </div>

                <button
                  type="button"
                  aria-label="Xóa cuộc trò chuyện"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteSession(session.id);
                  }}
                  className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
