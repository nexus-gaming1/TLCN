import React from 'react';
import { Monitor, Package, CreditCard, HelpCircle, User } from 'lucide-react';

const ICON_MAP = {
  Monitor,
  Package,
  CreditCard,
  HelpCircle,
  User
};

/**
 * 2x2 grid of pill-shaped quick-reply action buttons.
 * Left-indented to align cleanly with the bot message bubble content without truncating labels.
 */
export default function QuickReplyGrid({ items, onSelect, disabled = false }) {
  return (
    <div className="pl-[46px] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {items.map((item) => {
        const IconComponent = ICON_MAP[item.iconName] || HelpCircle;
        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(item)}
            className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-full px-3.5 py-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-[0_3px_10px_rgba(14,85,229,0.14)] hover:border-[#0E55E5]/45 active:scale-[0.98] transition-all text-left disabled:opacity-50 cursor-pointer"
          >
            <IconComponent
              className="w-4 h-4 text-[#0E55E5] shrink-0"
              strokeWidth={1.9}
            />
            <span className="text-[13px] font-medium text-[#1F2937] leading-snug whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
