import React from 'react';
import {
  Monitor,
  Clock,
  Wallet,
  Calendar,
  Cloud,
  Laptop,
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  WifiOff
} from 'lucide-react';
import { formatCurrency } from '../../shared/utils/pricing';
import { WIDGET_STATUS } from './useActiveRentalSession';

function formatRemainingTime(minutes, hasActiveCombo) {
  if (minutes === null || minutes === undefined) {
    return hasActiveCombo ? 'Đang dùng Combo' : '--';
  }
  const mins = Math.max(0, Math.floor(Number(minutes)));
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours > 0) {
    return `${hours} giờ ${rem} phút`;
  }
  return `${rem} phút`;
}

function formatDateTime(isoString) {
  if (!isoString) return '--';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

export default function RentalWidgetContent({
  session,
  widgetStatus,
  errorMessage,
  logoutFeedback,
  isSocketConnected,
  onRetry,
  onDismissEnded
}) {
  if (widgetStatus === WIDGET_STATUS.LOADING && !session) {
    return (
      <div className="py-8 flex flex-col items-center justify-center text-slate-500 gap-2.5">
        <Loader2 className="w-6 h-6 text-cyan-600 animate-spin" />
        <p className="text-xs font-medium">Đang tải thông tin phiên thuê...</p>
      </div>
    );
  }

  if (widgetStatus === WIDGET_STATUS.ERROR && !session) {
    return (
      <div className="py-6 px-2 flex flex-col items-center text-center gap-3">
        <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold text-slate-800">Không thể tải phiên thuê</p>
          <p className="text-[11px] text-slate-500 leading-relaxed">{errorMessage}</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Thử lại
        </button>
      </div>
    );
  }

  if (widgetStatus === WIDGET_STATUS.ENDED || !session) {
    return (
      <div className="py-5 px-2 flex flex-col items-center text-center gap-3">
        <div
          className={`w-10 h-10 rounded-full border flex items-center justify-center ${
            logoutFeedback?.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-600'
              : 'bg-emerald-50 border-emerald-200 text-emerald-600'
          }`}
        >
          {logoutFeedback?.type === 'error' ? (
            <AlertCircle className="w-5 h-5" />
          ) : (
            <CheckCircle2 className="w-5 h-5" />
          )}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-extrabold text-slate-900">Phiên thuê đã kết thúc</p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            {logoutFeedback?.message || 'Máy trạm đã được đăng xuất và giải phóng.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismissEnded}
          className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white transition-colors cursor-pointer"
        >
          Đóng thông báo
        </button>
      </div>
    );
  }

  const isRemote = session.rental_type === 'REMOTE';
  const remainingMinutes = session.remaining_minutes;
  const isLowTime = remainingMinutes !== null && remainingMinutes !== undefined && remainingMinutes <= 10;

  return (
    <div className="space-y-3">
      {/* Realtime Disconnected Warning */}
      {!isSocketConnected && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          <span>Mất kết nối realtime. Dữ liệu sẽ tự đồng bộ khi có mạng lại.</span>
        </div>
      )}

      {/* Logout Error Feedback (if failed while still ACTIVE) */}
      {logoutFeedback?.type === 'error' && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
          <span>{logoutFeedback.message}</span>
        </div>
      )}

      {/* Machine Header Card */}
      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center shrink-0">
            <Monitor className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Máy đang thuê
            </p>
            <p className="text-sm font-black text-slate-900 truncate">
              {session.computer_name}
            </p>
            {session.zone_name && (
              <p className="text-[11px] text-slate-500 truncate">{session.zone_name}</p>
            )}
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Đang hoạt động
        </span>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Clock className="w-3 h-3 text-cyan-600" />
            <span>Thời gian còn lại</span>
          </div>
          <p
            className={`mt-1 text-xs font-extrabold ${
              isLowTime ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {formatRemainingTime(remainingMinutes, session.has_active_combo)}
          </p>
        </div>

        <div className="p-2.5 rounded-xl border border-slate-200/80 bg-white">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <Wallet className="w-3 h-3 text-emerald-600" />
            <span>Số dư còn lại</span>
          </div>
          <p className="mt-1 text-xs font-extrabold text-slate-900 tabular-nums">
            {formatCurrency(session.total_balance ?? 0)}
          </p>
        </div>
      </div>

      {/* Session Details List */}
      <div className="rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-100 text-xs">
        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-slate-500 font-medium">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            Bắt đầu thuê
          </span>
          <span className="tabular-nums font-bold text-slate-800 text-[11px]">
            {formatDateTime(session.started_at)}
          </span>
        </div>

        <div className="px-3 py-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-slate-500 font-medium">
            {isRemote ? (
              <Cloud className="w-3.5 h-3.5 text-sky-500" />
            ) : (
              <Laptop className="w-3.5 h-3.5 text-cyan-600" />
            )}
            Hình thức thuê
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
              isRemote
                ? 'bg-sky-50 text-sky-700 border border-sky-200'
                : 'bg-cyan-50 text-cyan-700 border border-cyan-200'
            }`}
          >
            {isRemote ? 'Thuê máy từ xa' : 'Thuê máy trực tiếp'}
          </span>
        </div>
      </div>
    </div>
  );
}
