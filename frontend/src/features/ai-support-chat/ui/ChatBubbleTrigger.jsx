import React from 'react';
import BotAvatar from './BotAvatar';

/**
 * Floating circular bubble trigger displayed when the chat widget is collapsed.
 */
export default function ChatBubbleTrigger({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Mở Trợ lý AI NEXUS"
      className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-[#0E55E5] to-[#1256DF] shadow-[0_8px_24px_rgba(14,85,229,0.35)] hover:shadow-[0_10px_28px_rgba(14,85,229,0.48)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
    >
      <BotAvatar variant="bubble" className="w-11 h-11" />
      <span
        className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-[#22C55E] border-2 border-white"
        aria-hidden="true"
      />
    </button>
  );
}
