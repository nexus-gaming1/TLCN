import React from 'react';
import { Monitor, WifiOff } from 'lucide-react';
import { WIDGET_STATUS } from './useActiveRentalSession';

export default function RentalWidgetButton({
  isExpanded,
  widgetStatus,
  isSocketConnected,
  computerName,
  onClick,
}) {
  const isActive =
    widgetStatus === WIDGET_STATUS.ACTIVE || widgetStatus === WIDGET_STATUS.LOGGING_OUT;
  const isEnded = widgetStatus === WIDGET_STATUS.ENDED;
  const isError = widgetStatus === WIDGET_STATUS.ERROR;

  const indicatorColor = !isSocketConnected
    ? 'bg-amber-400'
    : isActive
      ? 'bg-emerald-400'
      : isError
        ? 'bg-rose-500'
        : 'bg-slate-400';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={isExpanded}
      aria-label={
        isActive
          ? `Mở bảng thông tin phiên thuê máy ${computerName || ''}`
          : 'Mở bảng thông tin phiên thuê máy'
      }
      title={
        isActive
          ? `Đang thuê: ${computerName || 'Máy trạm'}`
          : isEnded
            ? 'Phiên thuê đã kết thúc'
            : 'Trạng thái phiên thuê'
      }
      className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr from-cyan-600 to-sky-500 text-white shadow-lg shadow-cyan-600/30 hover:shadow-xl hover:shadow-cyan-500/40 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-400/50 border-2 border-white/80"
    >
      {!isSocketConnected ? (
        <WifiOff className="w-6 h-6 text-amber-100" />
      ) : (
        <Monitor className="w-6 h-6 transition-transform duration-200 group-hover:scale-105" />
      )}

      {/* Status Indicator Dot */}
      <span
        className={`absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${indicatorColor}`}
      >
        {isActive && isSocketConnected && (
          <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75" />
        )}
      </span>
    </button>
  );
}
