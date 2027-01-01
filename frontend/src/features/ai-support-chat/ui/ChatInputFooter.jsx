import React from 'react';
import { ShieldCheck } from 'lucide-react';

function formatRemainingWait(seconds) {
  const safeSeconds = Math.max(1, Number(seconds) || 1);
  if (safeSeconds >= 60) {
    return `${Math.ceil(safeSeconds / 60)} phút`;
  }
  return `${safeSeconds}s`;
}

/**
 * Bottom message composer with rounded input box, filled blue paper-plane send button,
 * remaining message quota badge, and security assurance footer note.
 */
export default function ChatInputFooter({
  value,
  onChange,
  onSend,
  disabled = false,
  quota = null,
}) {
  const handleSubmit = (event) => {
    event.preventDefault();
    onSend();
  };

  const isOutOfQuota = quota && quota.remaining <= 0;
  const isLowQuota = quota && quota.remaining > 0 && quota.remaining <= 5;
  const canSend = Boolean(value.trim()) && !disabled && !isOutOfQuota;

  const quotaColorClass = isOutOfQuota
    ? 'text-red-600 bg-red-50 border-red-200'
    : isLowQuota
      ? 'text-amber-700 bg-amber-50 border-amber-200'
      : 'text-[#0E55E5] bg-[#EFF6FF] border-[#DBEAFE]';

  return (
    <div className="bg-white px-5 sm:px-6 pb-4 pt-2 shrink-0">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={isOutOfQuota}
          placeholder={
            isOutOfQuota
              ? `Hết lượt, vui lòng chờ ${formatRemainingWait(quota.resetInSeconds)}...`
              : 'Nhập tin nhắn của bạn...'
          }
          aria-label="Nhập tin nhắn của bạn"
          className="w-full h-11 pl-4 pr-12 rounded-full bg-white border border-[#D1D5DB] text-[13.5px] text-[#1F2937] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#0E55E5] focus:ring-2 focus:ring-[#0E55E5]/15 disabled:bg-[#F8FAFC] disabled:cursor-not-allowed transition-all"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Gửi tin nhắn"
          className="absolute right-2 p-2 rounded-full text-[#0E55E5] hover:bg-[#EFF6FF] disabled:opacity-75 disabled:hover:bg-transparent transition-colors cursor-pointer"
        >
          {/* Filled paper-plane icon */}
          <svg viewBox="0 0 24 24" className="w-[19px] h-[19px]" fill="currentColor">
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
          </svg>
        </button>
      </form>

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[#6B7280]">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span className="text-[11.5px] leading-none truncate">
            Thông tin được bảo mật an toàn.
          </span>
        </div>

        {quota && typeof quota.remaining === 'number' && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 leading-tight ${quotaColorClass}`}
            title="Số lượt nhắn tin còn lại trong giờ"
          >
            {isOutOfQuota
              ? `Hết lượt (${formatRemainingWait(quota.resetInSeconds)})`
              : `Còn ${quota.remaining}/${quota.limit} lượt`}
          </span>
        )}
      </div>
    </div>
  );
}
