import { Clock, CheckCheck, DollarSign, ChefHat, RotateCcw, XCircle, ClipboardList } from 'lucide-react';

const COMBINED_STATUS_META = {
  PENDING_UNPAID: {
    label: 'Chờ tiếp nhận – Chưa thanh toán',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
    icon: Clock,
  },
  PENDING_PAID: {
    label: 'Chờ tiếp nhận – Đã thanh toán',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCheck,
  },
  PREPARING_UNPAID: {
    label: 'Đang chuẩn bị – Chưa thanh toán',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
    icon: Clock,
  },
  PREPARING_PAID: {
    label: 'Đang chuẩn bị – Đã thanh toán',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: ChefHat,
  },
  COMPLETED_UNPAID: {
    label: 'Đã giao – Chưa thu tiền',
    cls: 'bg-rose-50 text-rose-800 border-rose-300',
    icon: Clock,
  },
  COMPLETED_PAID: {
    label: 'Đã giao – Đã thanh toán',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: CheckCheck,
  },
  CANCELLED_UNPAID: {
    label: 'Đã hủy',
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
    icon: XCircle,
  },
  CANCELLED_PAID: {
    label: 'Đã hủy – Đã hoàn tiền',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
};

function getCombinedStatusMeta(status, paymentStatus) {
  const key = `${status}_${paymentStatus}`;
  return (
    COMBINED_STATUS_META[key] || {
      label: `${status} – ${paymentStatus}`,
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: Clock,
    }
  );
}

function getCardThemeClass({ isPending, isUnpaid, isPreparing, isCompleted, isCancelled }) {
  if (isCancelled) return 'bg-slate-50/80 border-slate-200 opacity-90';
  if (isPending && isUnpaid) return 'bg-rose-50/30 border-rose-200 ring-1 ring-rose-200/60';
  if (isPreparing) return 'bg-cyan-50/30 border-cyan-300 ring-1 ring-cyan-200';
  if (isCompleted && isUnpaid) return 'bg-amber-50/30 border-amber-300 ring-1 ring-amber-200/60';
  if (isCompleted) return 'bg-slate-50/80 border-slate-200 opacity-95';
  return 'bg-white border-slate-200';
}

function getRefundButtonLabel({ isFullyRefunded, alreadyRefunded, remainingRefundable }) {
  if (isFullyRefunded) return 'Đã hoàn 100% (Xem / Hủy hoàn)';
  if (alreadyRefunded > 0) return `Hoàn tiếp (Còn ${remainingRefundable.toLocaleString('vi-VN')}đ)`;
  return 'Hoàn tiền sự cố';
}

function CompletedOrderActionButtons({
  order,
  isLoading,
  orderTotal,
  alreadyRefunded,
  remainingRefundable,
  isFullyRefunded,
  onConfirmCash,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  const isUnpaid = order.payment_status === 'UNPAID';
  const isPaid = order.payment_status === 'PAID';
  const showRefundBtn = isPaid && orderTotal > 0;
  const refundBtnClass = isFullyRefunded
    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300';

  return (
    <div className="flex flex-col gap-1.5">
      {isUnpaid && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onConfirmCash(order.order_id)}
          className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>{isLoading ? 'Đang thu tiền...' : 'Thu tiền mặt'}</span>
        </button>
      )}

      {showRefundBtn && (
        <button
          type="button"
          onClick={() => onOpenRefundModal(order)}
          className={`w-full py-1.5 px-3 rounded-xl font-extrabold text-xs border transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer ${refundBtnClass}`}
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
          <span>{getRefundButtonLabel({ isFullyRefunded, alreadyRefunded, remainingRefundable })}</span>
        </button>
      )}

      {onOpenIncidentModal && (
        <button
          type="button"
          onClick={() => onOpenIncidentModal(order)}
          className="w-full py-1.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ClipboardList className="w-3.5 h-3.5 text-cyan-600" />
          <span>Ghi nhận sự cố</span>
        </button>
      )}
    </div>
  );
}



function OrderActionButtons({
  order,
  isLoading,
  orderTotal,
  alreadyRefunded,
  remainingRefundable,
  isFullyRefunded,
  onConfirmCash,
  onStartCooking,
  onCompleteOrder,
  onOpenCancelModal,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  const isUnpaid = order.payment_status === 'UNPAID';
  const isPending = order.status === 'PENDING';
  const isPreparing = order.status === 'PREPARING';
  const isCompleted = order.status === 'COMPLETED';
  const isCancelled = order.status === 'CANCELLED';

  if (isCancelled) return null;

  if (isCompleted) {
    return (
      <CompletedOrderActionButtons
        order={order}
        isLoading={isLoading}
        orderTotal={orderTotal}
        alreadyRefunded={alreadyRefunded}
        remainingRefundable={remainingRefundable}
        isFullyRefunded={isFullyRefunded}
        onConfirmCash={onConfirmCash}
        onOpenRefundModal={onOpenRefundModal}
        onOpenIncidentModal={onOpenIncidentModal}
      />
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={isLoading}
        onClick={() => onOpenCancelModal(order)}
        className="px-2.5 py-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-rose-600 font-bold text-xs transition shrink-0 cursor-pointer"
        title="Hủy đơn dịch vụ"
      >
        Hủy
      </button>

      {isPending && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onStartCooking(order.order_id)}
          className="flex-1 py-1.5 px-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1 cursor-pointer"
        >
          <ChefHat className="w-3.5 h-3.5 shrink-0" />
          <span>{isLoading ? 'Đang nhận...' : 'Nhận & chuẩn bị'}</span>
        </button>
      )}

      {isPreparing && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onCompleteOrder(order.order_id)}
          className="flex-1 py-1.5 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1 cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{isLoading ? 'Đang cập nhật...' : 'Giao xong'}</span>
        </button>
      )}

      {isUnpaid && (isPending || isPreparing) && (
        <>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirmCash(order.order_id)}
            className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <DollarSign className="w-3.5 h-3.5 shrink-0" />
            <span>Thu tiền mặt</span>
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirmCash(order.order_id, { completeOrder: true })}
            className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{isLoading ? 'Đang cập nhật...' : 'Thu tiền & Giao xong'}</span>
          </button>
        </>
      )}
    </div>
  );
}

export default function StaffOrderCard({
  order,
  actionLoadingId,
  onConfirmCash,
  onStartCooking,
  onCompleteOrder,
  onOpenCancelModal,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  const isUnpaid = order.payment_status === 'UNPAID';
  const isPending = order.status === 'PENDING';
  const isPreparing = order.status === 'PREPARING';
  const isCompleted = order.status === 'COMPLETED';
  const isCancelled = order.status === 'CANCELLED';
  const isLoading = actionLoadingId === order.order_id;

  const orderTotal = Number.parseFloat(order.total_amount || 0);
  const remainingRefundable =
    order.remaining_refundable === undefined
      ? orderTotal
      : Number.parseFloat(order.remaining_refundable);
  const alreadyRefunded = Number.parseFloat(order.already_refunded || 0);
  const isFullyRefunded = isCompleted && orderTotal > 0 && remainingRefundable <= 0;

  const cardThemeClass = getCardThemeClass({ isPending, isUnpaid, isPreparing, isCompleted, isCancelled });
  const statusMeta = getCombinedStatusMeta(order.status, order.payment_status);
  const StatusIcon = statusMeta.icon;

  return (
    <div className={`p-4 rounded-2xl border transition-all flex flex-col justify-between shadow-xs ${cardThemeClass}`}>
      {/* 1. Header: Vị trí máy trạm + Nhãn trạng thái kết hợp */}
      <div>
        <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-400 font-mono text-xs font-black tracking-wider shadow-xs">
                {order.computer_name || 'Tại quầy'}
              </span>
              <span className="font-mono text-xs font-bold text-slate-500">#{order.order_id}</span>
            </div>

            <span className="font-mono text-[11px] text-slate-400 shrink-0">
              {new Date(order.created_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[140px]">
              {order.customer_name}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold inline-flex items-center gap-1 ${statusMeta.cls}`}
            >
              <StatusIcon className="w-3 h-3 shrink-0" />
              <span>{statusMeta.label}</span>
            </span>
          </div>
        </div>

        {/* 2. Danh sách món dịch vụ */}
        <div className="py-2.5 space-y-1.5 min-h-[56px] max-h-[140px] overflow-y-auto">
          {order.items?.map((it) => {
            const isComboItem = Boolean(it.is_combo_item);
            const itemKey =
              it.order_item_id ?? `${order.order_id}-${it.service_item_id}-${isComboItem ? 'combo' : 'paid'}`;
            return (
              <div key={itemKey} className="flex items-center justify-between text-xs gap-2">
                <div className="flex items-center gap-1.5 min-w-0 pr-1">
                  <span className="font-bold font-mono text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded text-[11px] shrink-0 border border-cyan-200/60">
                    {it.quantity}x
                  </span>
                  <span className="text-slate-800 font-medium truncate" title={it.item_name}>
                    {it.item_name}
                  </span>
                  {isComboItem && (
                    <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold shrink-0">
                      Kèm gói Combo
                    </span>
                  )}
                </div>
                <span className="font-mono font-semibold text-slate-700 shrink-0 text-xs">
                  {(Number.parseFloat(it.price || 0) * it.quantity).toLocaleString('vi-VN')} đ
                </span>
              </div>
            );
          })}
        </div>

        {isCancelled && order.cancel_reason && (
          <div className="mb-2 p-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 font-medium">
            <strong className="font-extrabold">Lý do hủy: </strong>
            <span>{order.cancel_reason}</span>
          </div>
        )}
      </div>

      {/* 3. Footer: Tổng tiền + Nút thao tác */}
      <div className="pt-2.5 border-t border-slate-100 mt-2">
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-[10px] font-mono font-bold uppercase text-slate-400">Tổng thanh toán</span>
          <span className="text-sm font-black text-slate-900 font-mono">
            {orderTotal.toLocaleString('vi-VN')} đ
          </span>
        </div>

        <OrderActionButtons
          order={order}
          isLoading={isLoading}
          orderTotal={orderTotal}
          alreadyRefunded={alreadyRefunded}
          remainingRefundable={remainingRefundable}
          isFullyRefunded={isFullyRefunded}
          onConfirmCash={onConfirmCash}
          onStartCooking={onStartCooking}
          onCompleteOrder={onCompleteOrder}
          onOpenCancelModal={onOpenCancelModal}
          onOpenRefundModal={onOpenRefundModal}
          onOpenIncidentModal={onOpenIncidentModal}
        />
      </div>
    </div>
  );
}