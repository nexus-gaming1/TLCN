import { Clock, RotateCcw, CheckCircle2 } from 'lucide-react';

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

export default function TicketCard({
  ticket,
  onProcessTicket,
  onOpenResolve,
  onOpenRefund,
  onOpenReject,
}) {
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
            <span className="tabular-nums text-xs font-bold text-slate-500">
              #{ticket.request_id}
            </span>
            {ticket.type === 'ORDER_DISPUTE' && ticket.order_id && (
              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black tabular-nums">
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
          <div className="text-[11px] text-slate-400 tabular-nums flex items-center justify-between pt-1">
            <span>
              Hội viên:{' '}
              <strong className="text-slate-700">
                @{ticket.member?.userInfo?.username || 'hoivien'}
              </strong>
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-slate-400" />
              {new Date(ticket.created_at).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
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
              onClick={() =>
                onProcessTicket(ticket.request_id, 'IN_PROGRESS', null, '', ticket.type)
              }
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
