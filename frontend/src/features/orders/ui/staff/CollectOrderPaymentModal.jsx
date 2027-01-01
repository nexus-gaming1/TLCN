import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Banknote, QrCode, CheckCheck, DollarSign } from 'lucide-react';

const COLLECTION_METHODS = [
  {
    value: 'CASH',
    label: 'Tiền mặt tại quầy',
    hint: 'Ghi nhận thu vào két tiền mặt của ca làm việc',
    icon: Banknote,
    activeCls: 'bg-amber-50 text-amber-900 border-amber-400 ring-1 ring-amber-300',
  },
  {
    value: 'VIETQR',
    label: 'Chuyển khoản VietQR',
    hint: 'Ghi nhận dòng tiền chuyển khoản vào tài khoản quán',
    icon: QrCode,
    activeCls: 'bg-sky-50 text-sky-900 border-sky-400 ring-1 ring-sky-300',
  },
];

export default function CollectOrderPaymentModal({
  order,
  completeOrder = false,
  submitting = false,
  onConfirm,
  onClose,
}) {
  const [selectedMethod, setSelectedMethod] = useState('CASH');

  useEffect(() => {
    if (order) setSelectedMethod('CASH');
  }, [order]);

  useEffect(() => {
    if (!order) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, submitting, onClose]);

  if (!order) return null;

  const orderTotal = Number.parseFloat(order.total_amount || 0);
  const titleText = completeOrder ? 'Thu Tiền & Giao Xong Đơn' : 'Xác Nhận Thu Tiền Đơn Dịch Vụ';
  const confirmLabel = completeOrder ? 'Xác nhận thu & Giao xong' : 'Xác nhận đã thu tiền';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (submitting) return;
    onConfirm(selectedMethod);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại xác nhận thu tiền"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />

      <div className="relative z-10 bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              {completeOrder ? (
                <CheckCheck className="w-5 h-5" />
              ) : (
                <DollarSign className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{titleText}</h3>
              <p className="text-xs text-slate-600">
                Đơn <span className="tabular-nums font-bold text-slate-800">#{order.order_id}</span>
                {' · '}
                {order.customer_name || 'Khách tại quầy'}
                {order.computer_name ? ` (${order.computer_name})` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Đóng"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">Số tiền cần thu</span>
          <span className="text-lg font-black tabular-nums text-emerald-800">
            {orderTotal.toLocaleString('vi-VN')} đ
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700">
              Chọn phương thức khách đã thanh toán
            </span>
            <div className="space-y-2">
              {COLLECTION_METHODS.map((opt) => {
                const Icon = opt.icon;
                const isActive = selectedMethod === opt.value;
                const btnCls = isActive
                  ? opt.activeCls
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={submitting}
                    onClick={() => setSelectedMethod(opt.value)}
                    className={`w-full p-3 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer ${btnCls}`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold">{opt.label}</p>
                      <p className="text-xs text-slate-600">{opt.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition cursor-pointer"
            >
              {submitting ? 'Đang xác nhận...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
