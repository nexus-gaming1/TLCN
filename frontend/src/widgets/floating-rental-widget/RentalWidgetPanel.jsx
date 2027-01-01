import React from 'react';
import { RefreshCw, Minimize2, LogOut, Monitor } from 'lucide-react';
import RentalWidgetContent from './RentalWidgetContent';
import RentalLogoutConfirm from './RentalLogoutConfirm';
import { WIDGET_STATUS } from './useActiveRentalSession';

export default function RentalWidgetPanel({
  session,
  widgetStatus,
  errorMessage,
  logoutFeedback,
  isRefreshing,
  isSocketConnected,
  showLogoutConfirm,
  onRefresh,
  onCollapse,
  onRequestLogout,
  onConfirmLogout,
  onCancelLogout,
  onDismissEnded,
}) {
  const isActive =
    widgetStatus === WIDGET_STATUS.ACTIVE || widgetStatus === WIDGET_STATUS.LOGGING_OUT;
  const isLoggingOut = widgetStatus === WIDGET_STATUS.LOGGING_OUT;

  return (
    <section
      aria-label="Thông tin phiên thuê máy hiện tại"
      className="relative w-[calc(100vw-2rem)] sm:w-[360px] bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 shadow-2xl shadow-slate-900/15 overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Monitor className="w-4 h-4 text-cyan-400 shrink-0" />
          <h3 className="text-xs font-extrabold tracking-wide uppercase truncate">
            Phiên thuê máy
          </h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing || isLoggingOut}
            title="Làm mới dữ liệu phiên thuê"
            aria-label="Làm mới dữ liệu phiên thuê"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onCollapse}
            title="Thu gọn"
            aria-label="Thu gọn bảng thông tin phiên thuê"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4">
        <RentalWidgetContent
          session={session}
          widgetStatus={widgetStatus}
          errorMessage={errorMessage}
          logoutFeedback={logoutFeedback}
          isSocketConnected={isSocketConnected}
          onRetry={onRefresh}
          onDismissEnded={onDismissEnded}
        />
      </div>

      {/* Footer Logout Action (only when session is active) */}
      {isActive && session && (
        <div className="px-4 pb-4 pt-1">
          <button
            type="button"
            onClick={onRequestLogout}
            disabled={isLoggingOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{isLoggingOut ? 'Đang đăng xuất...' : 'Kết thúc phiên thuê (Logout)'}</span>
          </button>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      <RentalLogoutConfirm
        isOpen={showLogoutConfirm}
        computerName={session?.computer_name}
        isRemote={session?.rental_type === 'REMOTE'}
        isLoggingOut={isLoggingOut}
        onConfirm={onConfirmLogout}
        onCancel={onCancelLogout}
      />
    </section>
  );
}
