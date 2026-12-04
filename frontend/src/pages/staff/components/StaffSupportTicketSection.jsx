import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import supportService from '../../../shared/api/support.service';
import {
  RefreshCw,
  RotateCcw,
  Clock,
  XCircle,
  AlertCircle,
  CheckCircle2,
  X,
  History,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const HISTORY_PAGE_SIZE = 10;

const TICKET_STATUS_META = {
  PENDING: {
    label: 'Chờ tiếp nhận',
    cardCls: 'bg-amber-50/50 border-amber-300 ring-1 ring-amber-200/60',
    badgeCls: 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse',
  },
  IN_PROGRESS: {
    label: 'Đang xử lý',
    cardCls: 'bg-cyan-50/30 border-cyan-300 ring-1 ring-cyan-200',
    badgeCls: 'bg-cyan-100 text-cyan-800 border-cyan-300',
  },
  RESOLVED: {
    label: 'Đã hoàn tất',
    cardCls: 'bg-emerald-50/20 border-emerald-200',
    badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  REJECTED: {
    label: 'Đã từ chối',
    cardCls: 'bg-white border-slate-200 opacity-90',
    badgeCls: 'bg-rose-100 text-rose-800 border-rose-300',
  },
};

function getTicketStatusMeta(status) {
  return TICKET_STATUS_META[status] || TICKET_STATUS_META.REJECTED;
}

function getOrderRefundInfo(ticket) {
  const orderTotal = Number.parseFloat(ticket?.order?.total_amount || 0);
  const txList = ticket?.order?.transactions || [];
  const totalRefunded = txList
    .filter((tx) => tx.category !== 'REFUND_REVERSAL')
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);
  const totalReversed = txList
    .filter((tx) => tx.category === 'REFUND_REVERSAL')
    .reduce((sum, tx) => sum + Number.parseFloat(tx.amount || 0), 0);
  const alreadyRefunded = Math.max(0, totalRefunded - totalReversed);
  const remainingRefundable = Math.max(0, orderTotal - alreadyRefunded);
  return { orderTotal, alreadyRefunded, remainingRefundable };
}

function TicketCard({ ticket, onProcessTicket, onOpenResolve, onOpenRefund, onOpenReject }) {
  const isPending = ticket.status === 'PENDING';
  const isInProgress = ticket.status === 'IN_PROGRESS';
  const isClosed = ticket.status === 'RESOLVED' || ticket.status === 'REJECTED';
  const statusMeta = getTicketStatusMeta(ticket.status);

  return (
    <div
      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between shadow-xs ${statusMeta.cardCls}`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-400 font-mono text-xs font-black tracking-wider shadow-xs">
              {ticket.computer?.computer_name || 'Tại quầy'}
            </span>
            <span className="font-mono text-xs font-bold text-slate-500">#{ticket.request_id}</span>
            {ticket.type === 'ORDER_DISPUTE' && ticket.order_id && (
              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black font-mono">
                Đơn #{ticket.order_id}
              </span>
            )}
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${statusMeta.badgeCls}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-sm font-extrabold text-slate-900 leading-snug">{ticket.title}</h4>
          {ticket.description && (
            <p className="text-xs text-slate-600 italic bg-white/70 p-2.5 rounded-xl border border-slate-200/60 font-medium">
              &ldquo;{ticket.description}&rdquo;
            </p>
          )}
          <div className="text-[11px] text-slate-400 font-mono flex items-center justify-between pt-1">
            <span>
              Hội viên: <strong className="text-slate-700">@{ticket.member?.userInfo?.username || 'hoivien'}</strong>
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {new Date(ticket.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          {ticket.resolution_note && (
            <div className="mt-2 text-[11px] p-2.5 rounded-xl bg-slate-100 text-slate-700 font-medium border border-slate-200">
              <strong className="text-slate-900">Ghi chú xử lý:</strong> {ticket.resolution_note}
            </div>
          )}
        </div>
      </div>

      {!isClosed && (
        <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-end gap-2 flex-wrap">
          {isPending && (
            <button
              type="button"
              onClick={() => onProcessTicket(ticket.request_id, 'IN_PROGRESS', null, '', ticket.type)}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs shadow-2xs transition cursor-pointer"
            >
              Tiếp nhận
            </button>
          )}

          {isInProgress && ticket.type === 'MACHINE_SUPPORT' && (
            <button
              type="button"
              onClick={() => onOpenResolve(ticket)}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-2xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Hoàn thành</span>
            </button>
          )}

          {isInProgress && ticket.type === 'ORDER_DISPUTE' && (
            <>
              <button
                type="button"
                onClick={() => onOpenRefund(ticket)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-2xs flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Duyệt hoàn tiền</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenResolve(ticket)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-2xs transition cursor-pointer"
              >
                Hoàn tất
              </button>
              <button
                type="button"
                onClick={() => onOpenReject(ticket)}
                className="px-3.5 py-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 font-extrabold text-xs shadow-2xs transition cursor-pointer"
              >
                Từ chối
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function RejectTicketModal({ ticket, reason, onReasonChange, onSubmit, onClose }) {
  useEffect(() => {
    if (!ticket) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
              <h3 className="text-sm font-black text-slate-900">Từ Chối Phiếu #{ticket.request_id}</h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {ticket.computer?.computer_name || 'Tại quầy'} • @{ticket.member?.userInfo?.username || 'hoivien'}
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
            <label htmlFor="ticket-reject-reason" className="block text-xs font-bold text-slate-700 mb-1">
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

function RefundTicketModal({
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
    if (!ticket) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
              <h3 className="text-sm font-black text-slate-900">Duyệt Hoàn Tiền Đơn #{ticket.order_id}</h3>
              <p className="text-[11px] text-slate-400 font-mono">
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
            <strong className="font-mono text-slate-900">
              {refundInfo.orderTotal.toLocaleString('vi-VN')}đ
            </strong>
          </div>
          {refundInfo.alreadyRefunded > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>Đã hoàn trước đó:</span>
              <strong className="font-mono">-{refundInfo.alreadyRefunded.toLocaleString('vi-VN')}đ</strong>
            </div>
          )}
          <div className="flex justify-between pt-1 border-t border-amber-200/80 font-bold text-amber-900">
            <span>Còn lại có thể hoàn:</span>
            <span className="font-mono">{refundInfo.remainingRefundable.toLocaleString('vi-VN')}đ</span>
          </div>
          <p className="text-[11px] text-amber-800/90 pt-1 italic">
            Tiền hoàn sẽ được ghi sổ cái và hoàn trả theo phương thức thanh toán gốc (Ví hội viên nếu trả bằng Ví, hoặc
            xuất quỹ Tiền mặt nếu trả tiền mặt).
          </p>
        </div>

        {refundInfo.remainingRefundable <= 0 ? (
          <>
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Đơn hàng này đã được hoàn đủ 100% trước đó (có thể đã hoàn tại mục Đơn hàng Dịch vụ). Vui lòng dùng nút
                Hoàn tất hoặc Từ chối để đóng phiếu.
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
              <label htmlFor="ticket-refund-amount" className="block text-xs font-bold text-slate-700 mb-1">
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
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold outline-hidden focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div>
              <label htmlFor="ticket-refund-note" className="block text-xs font-bold text-slate-700 mb-1">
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

function ResolveTicketModal({ ticket, note, onNoteChange, onSubmit, onClose }) {
  useEffect(() => {
    if (!ticket) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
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
                {isDispute ? `Hoàn Tất Khiếu Nại #${ticket.request_id}` : `Hoàn Thành Hỗ Trợ #${ticket.request_id}`}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {ticket.computer?.computer_name || 'Tại quầy'} • @{ticket.member?.userInfo?.username || 'hoivien'}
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
            <label htmlFor="ticket-resolve-note" className="block text-xs font-bold text-slate-700 mb-1">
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


function TicketHistoryList({ loading, rows }) {
  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 font-medium">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-600 mb-2" />
        Đang tải lịch sử phiếu đã xử lý...
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        Chưa có phiếu nào trong mục này.
      </div>
    );
  }

  return rows.map((item) => {
    const isResolved = item.status === 'RESOLVED';
    const badgeCls = isResolved
      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
      : 'bg-rose-100 text-rose-800 border border-rose-200';
    const statusLabel = isResolved ? 'Đã hoàn tất' : 'Đã từ chối';

    return (
      <div
        key={item.request_id}
        className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/40 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-cyan-400 font-mono text-[11px] font-black">
              {item.computer?.computer_name || 'Tại quầy'}
            </span>
            <span className="font-mono text-xs font-bold text-slate-500">#{item.request_id}</span>
            {item.type === 'ORDER_DISPUTE' && item.order_id && (
              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black font-mono">
                Đơn #{item.order_id}
              </span>
            )}
            <span className="text-[11px] text-slate-500 font-mono">
              @{item.member?.userInfo?.username || 'hoivien'}
            </span>
          </div>

          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${badgeCls}`}>
            {statusLabel}
          </span>
        </div>

        <p className="text-xs font-extrabold text-slate-900">{item.title}</p>
        {item.description && (
          <p className="text-xs text-slate-600 italic">&ldquo;{item.description}&rdquo;</p>
        )}
        {item.resolution_note && (
          <p className="text-[11px] p-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium">
            <strong className="text-slate-900">Ghi chú xử lý:</strong> {item.resolution_note}
          </p>
        )}
        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pt-0.5">
          <span>Người xử lý: {item.resolver?.full_name || 'Nhân viên quầy'}</span>
          <span>{new Date(item.updated_at || item.created_at).toLocaleString('vi-VN')}</span>
        </div>
      </div>
    );
  });
}

function ActiveTicketsGrid({ loading, tickets, onProcessTicket, onOpenResolve, onOpenRefund, onOpenReject }) {
  if (loading) {
    return (
      <div className="py-20 text-center text-slate-400 text-xs font-medium">
        <RefreshCw className="w-7 h-7 animate-spin mx-auto text-cyan-600 mb-3" />
        Đang đồng bộ danh sách yêu cầu hỗ trợ và khiếu nại...
      </div>
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="py-16 text-center text-slate-400 text-xs font-medium bg-slate-50/80 rounded-2xl border border-dashed border-slate-200">
        Không có yêu cầu hỗ trợ hoặc khiếu nại nào đang chờ xử lý.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {tickets.map((t) => (
        <TicketCard
          key={t.request_id}
          ticket={t}
          onProcessTicket={onProcessTicket}
          onOpenResolve={onOpenResolve}
          onOpenRefund={onOpenRefund}
          onOpenReject={onOpenReject}
        />
      ))}
    </div>
  );
}


function TicketHistoryModal({
  isOpen,
  onClose,
  filter,
  onSelectFilter,
  page,
  totalPages,
  totalCount,
  rows,
  loading,
  onRefresh,
  onPrevPage,
  onNextPage,
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const filterOptions = [
    { id: 'ALL', label: 'Tất cả', activeCls: 'bg-slate-900 text-white' },
    { id: 'RESOLVED', label: 'Đã hoàn tất', activeCls: 'bg-emerald-600 text-white' },
    { id: 'REJECTED', label: 'Đã từ chối', activeCls: 'bg-rose-600 text-white' },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại lịch sử phiếu"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Lịch Sử Yêu Cầu &amp; Khiếu Nại Đã Xử Lý
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                Lưu trữ đầy đủ các phiếu hỗ trợ máy trạm và khiếu nại dịch vụ đã đóng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {filterOptions.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filter === f.id ? `${f.activeCls} shadow-xs` : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"
            title="Tải lại lịch sử"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-600' : ''}`} />
          </button>
        </div>

         <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[240px]">
          <TicketHistoryList loading={loading} rows={rows} />
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">
            Trang <strong className="text-slate-900">{page}</strong> / {totalPages} ({totalCount} phiếu)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={onPrevPage}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trang trước</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={onNextPage}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Trang sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function StaffSupportTicketSection({
  tickets = [],
  loading = false,
  onProcessTicket,
  isHistoryOpen = false,
  onCloseHistory,
}) {
  const [rejectModalTicket, setRejectModalTicket] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const [refundModalTicket, setRefundModalTicket] = useState(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundNote, setRefundNote] = useState('');
  const [refundError, setRefundError] = useState('');

  const [resolveModalTicket, setResolveModalTicket] = useState(null);
  const [resolveNote, setResolveNote] = useState('');

  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistoryTickets = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const statusParam = historyFilter === 'ALL' ? 'RESOLVED,REJECTED' : historyFilter;
      const res = await supportService.getStaffRequests({
        type: 'MACHINE_SUPPORT,ORDER_DISPUTE',
        status: statusParam,
        limit: HISTORY_PAGE_SIZE,
        offset: (historyPage - 1) * HISTORY_PAGE_SIZE,
      });
      setHistoryRows(res.rows || []);
      setHistoryCount(res.count || 0);
    } catch (err) {
      console.error('Lỗi khi tải lịch sử phiếu đã xử lý:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [historyFilter, historyPage]);

  useEffect(() => {
    if (isHistoryOpen) {
      void fetchHistoryTickets();
    }
  }, [isHistoryOpen, fetchHistoryTickets]);

  const handleOpenRefundModal = (ticket) => {
    const { remainingRefundable } = getOrderRefundInfo(ticket);
    setRefundModalTicket(ticket);
    setRefundAmount(remainingRefundable > 0 ? String(remainingRefundable) : '');
    setRefundNote('Duyệt hoàn tiền sự cố đơn dịch vụ');
    setRefundError('');
  };

  const handleConfirmReject = (e) => {
    e.preventDefault();
    if (!rejectModalTicket || !rejectReason.trim()) return;
    onProcessTicket(rejectModalTicket.request_id, 'REJECT', null, rejectReason.trim(), rejectModalTicket.type);
    setRejectModalTicket(null);
    setRejectReason('');
  };

  const handleConfirmRefund = (e) => {
    e.preventDefault();
    if (!refundModalTicket) return;

    const { remainingRefundable } = getOrderRefundInfo(refundModalTicket);
    if (remainingRefundable <= 0) {
      setRefundError('Đơn hàng này đã được hoàn đủ 100% trước đó.');
      return;
    }

    const parsedAmount = Number.parseFloat(refundAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setRefundError('Số tiền hoàn trả phải là số lớn hơn 0đ.');
      return;
    }
    if (parsedAmount > remainingRefundable) {
      setRefundError(
        `Số tiền hoàn (${parsedAmount.toLocaleString('vi-VN')}đ) vượt quá mức còn lại có thể hoàn (${remainingRefundable.toLocaleString('vi-VN')}đ).`
      );
      return;
    }
    if (!refundNote.trim()) {
      setRefundError('Vui lòng nhập lý do hoàn tiền sự cố.');
      return;
    }

    onProcessTicket(
      refundModalTicket.request_id,
      'REFUND',
      parsedAmount,
      refundNote.trim(),
      refundModalTicket.type
    );
    setRefundModalTicket(null);
    setRefundAmount('');
    setRefundNote('');
    setRefundError('');
  };

  const handleConfirmResolve = (e) => {
    e.preventDefault();
    if (!resolveModalTicket) return;
    onProcessTicket(
      resolveModalTicket.request_id,
      'RESOLVE',
      null,
      resolveNote.trim(),
      resolveModalTicket.type
    );
    setResolveModalTicket(null);
    setResolveNote('');
  };

  const totalHistoryPages = Math.max(1, Math.ceil(historyCount / HISTORY_PAGE_SIZE));
  const refundInfo = refundModalTicket ? getOrderRefundInfo(refundModalTicket) : null;

  return (
    <>
      <ActiveTicketsGrid
        loading={loading}
        tickets={tickets}
        onProcessTicket={onProcessTicket}
        onOpenResolve={(ticket) => {
          setResolveModalTicket(ticket);
          setResolveNote('');
        }}
        onOpenRefund={handleOpenRefundModal}
        onOpenReject={(ticket) => {
          setRejectModalTicket(ticket);
          setRejectReason('');
        }}
      />

      <RejectTicketModal
        ticket={rejectModalTicket}
        reason={rejectReason}
        onReasonChange={setRejectReason}
        onSubmit={handleConfirmReject}
        onClose={() => setRejectModalTicket(null)}
      />

      <RefundTicketModal
        ticket={refundModalTicket}
        refundInfo={refundInfo}
        refundAmount={refundAmount}
        refundNote={refundNote}
        refundError={refundError}
        onAmountChange={(val) => {
          setRefundAmount(val);
          setRefundError('');
        }}
        onNoteChange={(val) => {
          setRefundNote(val);
          setRefundError('');
        }}
        onSubmit={handleConfirmRefund}
        onClose={() => setRefundModalTicket(null)}
      />

      <ResolveTicketModal
        ticket={resolveModalTicket}
        note={resolveNote}
        onNoteChange={setResolveNote}
        onSubmit={handleConfirmResolve}
        onClose={() => {
          setResolveModalTicket(null);
          setResolveNote('');
        }}
      />

      <TicketHistoryModal
        isOpen={isHistoryOpen}
        onClose={onCloseHistory}
        filter={historyFilter}
        onSelectFilter={(id) => {
          setHistoryFilter(id);
          setHistoryPage(1);
        }}
        page={historyPage}
        totalPages={totalHistoryPages}
        totalCount={historyCount}
        rows={historyRows}
        loading={loadingHistory}
        onRefresh={() => {
          void fetchHistoryTickets();
        }}
        onPrevPage={() => setHistoryPage((p) => Math.max(1, p - 1))}
        onNextPage={() => setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))}
      />
    </>
  );
}