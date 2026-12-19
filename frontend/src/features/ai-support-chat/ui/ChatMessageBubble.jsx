import React from 'react';
import { MESSAGE_SENDER } from '../model/chat.types';
import BotAvatar from './BotAvatar';

/**
 * Renders an individual chat message bubble (Bot or User).
 * Bot messages include a top-aligned small BotAvatar and bottom-left timestamp.
 */
export default function ChatMessageBubble({ message }) {
  const isBot = message.sender === MESSAGE_SENDER.BOT;

  if (!isBot) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] bg-[#0E55E5] text-white rounded-2xl rounded-br-sm px-4 py-2.5 shadow-sm">
          <div className="text-[13.5px] leading-relaxed space-y-0.5">
            {message.lines.map((line, index) => (
              <p key={index}>{line}</p>
            ))}
          </div>
          <span className="block mt-1.5 text-[11px] text-blue-100/90 text-right">
            {message.timestamp}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5">
      <BotAvatar variant="message" className="mt-0.5" />
      <div className="max-w-[82%] bg-[#F2F4F8] text-[#1F2937] rounded-2xl rounded-tl-sm px-4 py-3">
        <div className="text-[14px] leading-[1.55] font-normal space-y-0.5">
          {message.lines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </div>
        <span className="block mt-2 text-[11.5px] text-[#6B7280] leading-none">
          {message.timestamp}
        </span>
      </div>
    </div>
  );
}
