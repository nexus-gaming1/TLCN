import { CheckCheck, DollarSign, ChefHat, RotateCcw, ClipboardList } from 'lucide-react';

function getRefundButtonLabel({ isFullyRefunded, alreadyRefunded, remainingRefundable }) {
  if (isFullyRefunded) return 'Đã hoàn 100% (Xem / Hủy hoàn)';
  if (alreadyRefunded > 0) return `Hoàn tiếp (Còn ${remainingRefundable.toLocaleString('vi-VN')}đ)`;
  return 'Hoàn tiền sự cố';
}

function getLoadingActionLabel(isLoading, loadingText, idleText) {
  return isLoading ? loadingText : idleText;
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
  const isComboOrder = Boolean(order.combo_id);
  const isUnpaid = order.payment_status === 'UNPAID';
  const isPaid = order.payment_status === 'PAID';
  const showRefundBtn = isPaid && orderTotal > 0 && !isComboOrder;
  const refundBtnClass = isFullyRefunded
    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300';

  return (
    <div className="flex flex-col gap-1.5">
      {isUnpaid && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onConfirmCash(order)}
          className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <DollarSign className="w-3.5 h-3.5" />
          <span>{isLoading ? 'Đang thu tiền...' : 'Thu tiền'}</span>
        </button>
      )}

      {showRefundBtn && (
        <button
          type="button"
          onClick={() => onOpenRefundModal(order)}
          className={`w-full py-1.5 px-3 rounded-xl font-extrabold text-xs border transition flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer ${refundBtnClass}`}
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
          <span>
            {getRefundButtonLabel({ isFullyRefunded, alreadyRefunded, remainingRefundable })}
          </span>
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

export default function StaffOrderActions({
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
  const isComboOrder = Boolean(order.combo_id);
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
      {!isComboOrder && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onOpenCancelModal(order)}
          className="px-2.5 py-1.5 rounded-xl border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-rose-600 font-bold text-xs transition shrink-0 cursor-pointer"
          title="Hủy đơn dịch vụ"
        >
          Hủy
        </button>
      )}

      {isPending && (
        <button
          type="button"
          disabled={isLoading}
          onClick={() => onStartCooking(order.order_id)}
          className="flex-1 py-1.5 px-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1 cursor-pointer"
        >
          <ChefHat className="w-3.5 h-3.5 shrink-0" />
          <span>{getLoadingActionLabel(isLoading, 'Đang nhận...', 'Nhận & chuẩn bị')}</span>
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
          <span>{getLoadingActionLabel(isLoading, 'Đang cập nhật...', 'Giao xong')}</span>
        </button>
      )}

      {isUnpaid && (isPending || isPreparing) && (
        <>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirmCash(order)}
            className="flex-1 py-1.5 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <DollarSign className="w-3.5 h-3.5 shrink-0" />
            <span>Thu tiền</span>
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirmCash(order, { completeOrder: true })}
            className="w-full py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
            <span>
              {getLoadingActionLabel(isLoading, 'Đang cập nhật...', 'Thu tiền & Giao xong')}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
