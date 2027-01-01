import React, { useState, useRef, useEffect } from 'react';
import { MoreVertical, ChevronDown, RotateCcw, History, Trash2 } from 'lucide-react';
import BotAvatar from './BotAvatar';

/**
 * Top header bar for the AI Support Chat widget.
 * Features BotAvatar, assistant title, online indicator, 3-dot menu, and collapse button.
 */
export default function ChatHeader({
  onCollapse,
  onResetConversation,
  onOpenHistory,
  onClearAllHistory,
  historyCount = 0,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  return (
    <header className="bg-gradient-to-r from-[#0E55E5] to-[#1256DF] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <BotAvatar variant="header" />
        <div className="min-w-0">
          <h2 className="text-[17px] font-bold leading-tight tracking-[-0.01em] text-white truncate">
            Trợ lý AI NEXUS
          </h2>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0" aria-hidden="true" />
            <span className="text-[12.5px] font-normal text-blue-100 leading-none">
              Đang hoạt động
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0 relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Tùy chọn trò chuyện"
          aria-expanded={menuOpen}
          className="p-1.5 rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <MoreVertical className="w-5 h-5" strokeWidth={2} />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute right-8 top-10 w-52 bg-white text-[#1F2937] rounded-xl shadow-lg border border-[#E5E7EB] py-1 z-20"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onResetConversation();
              }}
              className="w-full px-3.5 py-2 text-left text-[13px] font-medium flex items-center gap-2 hover:bg-[#F3F5F9] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#0E55E5]" />
              Cuộc trò chuyện mới
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenHistory();
              }}
              className="w-full px-3.5 py-2 text-left text-[13px] font-medium flex items-center justify-between hover:bg-[#F3F5F9] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <History className="w-3.5 h-3.5 text-[#0E55E5]" />
                Lịch sử trò chuyện
              </span>
              {historyCount > 0 && (
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#0E55E5]">
                  {historyCount}
                </span>
              )}
            </button>
            {historyCount > 0 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onClearAllHistory();
                }}
                className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-red-600 flex items-center gap-2 hover:bg-red-50 transition-colors cursor-pointer border-t border-[#F1F5F9] mt-0.5 pt-2"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa tất cả lịch sử
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onCollapse}
          aria-label="Thu gọn khung chat"
          className="p-1.5 rounded-full text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" strokeWidth={2.2} />
        </button>
      </div>
    </header>
  );
}
