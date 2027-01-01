import React from 'react';
import { AlertTriangle, Loader2, LogOut } from 'lucide-react';

export default function RentalLogoutConfirm({
  isOpen,
  computerName,
  isRemote,
  isLoggingOut,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="rental-logout-title"
      className="absolute inset-0 z-20 bg-white/95 backdrop-blur-sm rounded-2xl p-5 flex flex-col justify-between animate-in fade-in duration-150"
    >
      <div className="space-y-3">
        <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
          <AlertTriangle className="w-5 h-5" />
        </div>

        <div>
          <h4 id="rental-logout-title" className="text-sm font-extrabold text-slate-900">
            Xác nhận kết thúc phiên thuê?
          </h4>
          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
            Thao tác này sẽ <strong className="text-slate-800">kết thúc phiên thuê hiện tại</strong>{' '}
            trên máy{' '}
            <span className="font-mono font-bold text-cyan-700">
              {computerName || 'đang sử dụng'}
            </span>{' '}
            và đăng xuất khỏi máy trạm
            {isRemote ? ' (bao gồm ngắt kết nối truyền phát từ xa).' : '.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 pt-4">
        <button
          type="button"
          onClick={onCancel}
          disabled={isLoggingOut}
          className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-300"
        >
          Hủy bỏ
        </button>

        <button
          type="button"
          onClick={onConfirm}
          disabled={isLoggingOut}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-bold text-white shadow-sm shadow-rose-600/20 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        >
          {isLoggingOut ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Đang xử lý...</span>
            </>
          ) : (
            <>
              <LogOut className="w-3.5 h-3.5" />
              <span>Xác nhận Logout</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
