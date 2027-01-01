import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { XCircle } from 'lucide-react';

export default function ConfirmCancelOrderModal({ orderId, onCancel, onConfirm }) {
  useEffect(() => {
    if (!orderId) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [orderId, onCancel]);

  if (!orderId) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại xác nhận hủy đơn"
        onClick={onCancel}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
            <XCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">Xác Nhận Hủy Đơn #{orderId}</h3>
            <p className="text-[11px] text-slate-400">
              Tiền thanh toán bằng Ví (nếu có) sẽ tự động hoàn lại ngay.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Giữ đơn
          </button>
          <button
            type="button"
            onClick={() => onConfirm(orderId)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-xs cursor-pointer"
          >
            Xác nhận hủy
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
