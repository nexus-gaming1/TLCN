import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, XCircle, AlertCircle, CheckCircle2, X } from 'lucide-react';

export function RejectTicketModal({ ticket, reason, onReasonChange, onSubmit, onClose }) {
  useEffect(() => {
    if (!ticket) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [ticket, onClose]);

  if (!ticket) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại từ chối phiếu"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
              <XCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Từ Chối Phiếu #{ticket.request_id}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {ticket.computer?.computer_name || 'Tại quầy'} • @
                {ticket.member?.userInfo?.username || 'hoivien'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="ticket-reject-reason"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Lý do từ chối khiếu nại <span className="text-rose-500">*</span>:
            </label>
            <textarea
              id="ticket-reject-reason"
              rows={3}
              required
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder="Ví dụ: Món đã giao đúng định lượng, khiếu nại không hợp lệ..."
              className="w-full p-3 text-xs rounded-xl border border-slate-200 bg-white font-medium outline-hidden focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={!reason.trim()}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition cursor-pointer"
            >
              Xác nhận từ chối
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export function RefundTicketModal({
  ticket,
  refundInfo,
  refundAmount,
  refundNote,
  refundError,
  onAmountChange,
  onNoteChange,
  onSubmit,
  onClose,
}) {
  useEffect(() => {
    if (!ticket) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [ticket, onClose]);

  if (!ticket || !refundInfo) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại duyệt hoàn tiền"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Duyệt Hoàn Tiền Đơn #{ticket.order_id}
              </h3>
              <p className="text-[11px] text-slate-400 tabular-nums">
                Phiếu #{ticket.request_id} • @{ticket.member?.userInfo?.username || 'hoivien'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 text-xs text-slate-700 space-y-1">
          <div className="flex justify-between">
            <span>Giá trị gốc của đơn:</span>
            <strong className="tabular-nums text-slate-900">
              {refundInfo.orderTotal.toLocaleString('vi-VN')}đ
            </strong>
          </div>
          {refundInfo.alreadyRefunded > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>Đã hoàn trước đó:</span>
              <strong className="tabular-nums">
                -{refundInfo.alreadyRefunded.toLocaleString('vi-VN')}đ
              </strong>
            </div>
          )}
          <div className="flex justify-between pt-1 border-t border-amber-200/80 font-bold text-amber-900">
            <span>Còn lại có thể hoàn:</span>
            <span className="tabular-nums">
              {refundInfo.remainingRefundable.toLocaleString('vi-VN')}đ
            </span>
          </div>
          <p className="text-[11px] text-amber-800/90 pt-1 italic">
            Tiền hoàn sẽ được ghi sổ cái và hoàn trả theo phương thức thanh toán gốc (Ví hội viên
            nếu trả bằng Ví, hoặc xuất quỹ Tiền mặt nếu trả tiền mặt).
          </p>
        </div>

        {refundInfo.remainingRefundable <= 0 ? (
          <>
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Đơn hàng này đã được hoàn đủ 100% trước đó (có thể đã hoàn tại mục Đơn hàng Dịch
                vụ). Vui lòng dùng nút Hoàn tất hoặc Từ chối để đóng phiếu.
              </span>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3.5">
            {refundError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{refundError}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="ticket-refund-amount"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Số tiền hoàn (VNĐ) <span className="text-rose-500">*</span>
              </label>
              <input
                id="ticket-refund-amount"
                type="number"
                min={1}
                max={refundInfo.remainingRefundable}
                required
                value={refundAmount}
                onChange={(e) => onAmountChange(e.target.value)}
                placeholder="Nhập số tiền cần hoàn..."
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs tabular-nums font-bold outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-refund-note"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Lý do / Ghi chú hoàn tiền <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="ticket-refund-note"
                rows={2}
                required
                value={refundNote}
                onChange={(e) => onNoteChange(e.target.value)}
                placeholder="Ví dụ: Hoàn tiền 1 chai nước giao thiếu, món bị nguội..."
                className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xác nhận hoàn tiền</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}

export function ResolveTicketModal({ ticket, note, onNoteChange, onSubmit, onClose }) {
  useEffect(() => {
    if (!ticket) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [ticket, onClose]);

  if (!ticket) return null;

  const isDispute = ticket.type === 'ORDER_DISPUTE';

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại hoàn tất phiếu"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                {isDispute
                  ? `Hoàn Tất Khiếu Nại #${ticket.request_id}`
                  : `Hoàn Thành Hỗ Trợ #${ticket.request_id}`}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {ticket.computer?.computer_name || 'Tại quầy'} • @
                {ticket.member?.userInfo?.username || 'hoivien'}
                {ticket.order_id ? ` • Đơn #${ticket.order_id}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="ticket-resolve-note"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Ghi chú xử lý <span className="text-slate-400 font-normal">(Tùy chọn)</span>:
            </label>
            <textarea
              id="ticket-resolve-note"
              rows={3}
              value={note}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder={
                isDispute
                  ? 'VD: Đã đổi phần mới cho khách, đã bổ sung nước... (Để trống sẽ dùng ghi chú mặc định)'
                  : 'VD: Đã đổi chuột mới, khách bấm nhầm chuông... (Để trống sẽ dùng ghi chú mặc định)'
              }
              className="w-full p-3 text-xs rounded-xl border border-slate-200 bg-white font-medium outline-hidden focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-xs transition cursor-pointer"
            >
              {isDispute ? 'Xác nhận hoàn tất' : 'Xác nhận hoàn thành'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
