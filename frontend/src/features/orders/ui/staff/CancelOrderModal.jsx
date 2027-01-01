import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, X, XCircle } from 'lucide-react';

function CancelRefundMethodBlock({ order, refundMethod, onChange }) {
  if (order.payment_status !== 'PAID') return null;

  if (order.payment_method === 'WALLET') {
    return (
      <div className="px-3 py-2 rounded-xl bg-cyan-50 border border-cyan-200 text-xs font-bold text-cyan-900">
        Phương thức hoàn tiền: Ví hội viên (Đơn thanh toán bằng Ví sẽ tự động cộng lại vào Ví).
      </div>
    );
  }

  const walletCls =
    refundMethod === 'WALLET'
      ? 'bg-cyan-50 text-cyan-900 border-cyan-400'
      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100';
  const cashCls =
    refundMethod === 'CASH'
      ? 'bg-amber-50 text-amber-900 border-amber-400'
      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100';

  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-bold text-slate-700">
        Phương thức hoàn tiền thực tế tại quầy
      </span>
      <div className="grid grid-cols-2 gap-2 text-xs font-bold">
        <button
          type="button"
          onClick={() => onChange('WALLET')}
          className={`py-2 px-3 rounded-xl border transition cursor-pointer ${walletCls}`}
        >
          Hoàn vào Ví hội viên
        </button>
        <button
          type="button"
          onClick={() => onChange('CASH')}
          className={`py-2 px-3 rounded-xl border transition cursor-pointer ${cashCls}`}
        >
          Trả tiền mặt tại quầy
        </button>
      </div>
    </div>
  );
}

export default function CancelOrderModal({
  order,
  reason,
  onReasonChange,
  submitting,
  onSubmit,
  onClose,
}) {
  const [refundMethod, setRefundMethod] = useState('WALLET');

  useEffect(() => {
    if (!order) return;
    setRefundMethod(order.payment_method === 'CASH' ? 'CASH' : 'WALLET');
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

  const handleFormSubmit = (e) => {
    const selectedMethod = order.payment_status === 'PAID' ? refundMethod : null;
    onSubmit(e, selectedMethod);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại hủy đơn"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="text-sm font-extrabold text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-rose-600" />
            <span>Hủy Đơn Dịch Vụ #{order.order_id}</span>
          </h3>
          <button
            type="button"
            aria-label="Đóng hộp thoại"
            disabled={submitting}
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-700">
          Đơn dịch vụ tại{' '}
          <span className="font-bold text-slate-900">{order.computer_name || 'Tại quầy'}</span> sẽ
          bị hủy. Hàng tồn kho (nếu có) sẽ được{' '}
          <span className="font-bold text-emerald-700">cộng hoàn lại</span> và tiền đã thanh toán sẽ
          được <span className="font-bold text-emerald-700">hoàn trả theo phương thức đã chọn</span>
          .
        </p>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <CancelRefundMethodBlock
            order={order}
            refundMethod={refundMethod}
            onChange={setRefundMethod}
          />

          <div>
            <label
              htmlFor="staff-cancel-order-reason"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Lý do từ chối / hủy đơn <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="staff-cancel-order-reason"
              rows={3}
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Ví dụ: Hết nguyên liệu chế biến, khách yêu cầu đổi món..."
              className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              <span>{submitting ? 'Đang hủy...' : 'Xác nhận hủy đơn'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
