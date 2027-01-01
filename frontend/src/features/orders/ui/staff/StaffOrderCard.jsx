import { getStaffOrderStatusMeta } from '../../model/orderStatusMeta';
import StaffOrderActions from './StaffOrderActions';

function getCardThemeClass({ isPending, isUnpaid, isPreparing, isCompleted, isCancelled }) {
  if (isCancelled) return 'bg-slate-50/80 border-slate-200 opacity-90';
  if (isPending && isUnpaid) return 'bg-rose-50/30 border-rose-200 ring-1 ring-rose-200/60';
  if (isPreparing) return 'bg-cyan-50/30 border-cyan-300 ring-1 ring-cyan-200';
  if (isCompleted && isUnpaid) return 'bg-amber-50/30 border-amber-300 ring-1 ring-amber-200/60';
  if (isCompleted) return 'bg-slate-50/80 border-slate-200 opacity-95';
  return 'bg-white border-slate-200';
}

function StaffOrderItemsList({ orderId, items, isComboOrder }) {
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0 && isComboOrder) {
    return (
      <p className="text-xs italic text-slate-500 py-2">Gói Combo giờ chơi (không kèm hàng hóa)</p>
    );
  }

  return list.map((it) => {
    const isComboItem = Boolean(it.is_combo_item);
    const itemKey =
      it.order_item_id ?? `${orderId}-${it.service_item_id}-${isComboItem ? 'combo' : 'paid'}`;
    return (
      <div key={itemKey} className="flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-1.5 min-w-0 pr-1">
          <span className="font-bold tabular-nums text-cyan-700 bg-cyan-50 px-1.5 py-0.5 rounded text-[11px] shrink-0 border border-cyan-200/60">
            {it.quantity}x
          </span>
          <span className="text-slate-800 font-medium truncate" title={it.item_name}>
            {it.item_name}
          </span>
          {isComboItem && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold shrink-0">
              Kèm gói Combo
            </span>
          )}
        </div>
        <span className="tabular-nums font-semibold text-slate-700 shrink-0 text-xs">
          {(Number.parseFloat(it.price || 0) * it.quantity).toLocaleString('vi-VN')} đ
        </span>
      </div>
    );
  });
}

function getComboBadgeLabel(order) {
  return order.combo_name ? `Kèm gói: ${order.combo_name}` : 'Kèm gói Combo';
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
  const isComboOrder = Boolean(order.combo_id);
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

  const cardThemeClass = getCardThemeClass({
    isPending,
    isUnpaid,
    isPreparing,
    isCompleted,
    isCancelled,
  });
  const statusMeta = getStaffOrderStatusMeta(order.status, order.payment_status);
  const StatusIcon = statusMeta.icon;
  const comboBadgeLabel = isComboOrder ? getComboBadgeLabel(order) : '';

  return (
    <div
      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between shadow-xs ${cardThemeClass}`}
    >
      {/* 1. Header: Vị trí máy trạm + Nhãn trạng thái kết hợp */}
      <div>
        <div className="flex flex-col gap-2 pb-2.5 border-b border-slate-100">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-400 font-mono text-xs font-black tracking-wider shadow-xs">
                {order.computer_name || 'Tại quầy'}
              </span>
              <span className="tabular-nums text-xs font-bold text-slate-500">
                #{order.order_id}
              </span>
            </div>

            <span className="tabular-nums text-[11px] text-slate-400 shrink-0">
              {new Date(order.created_at).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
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

          {isComboOrder && (
            <div className="flex items-center">
              <span
                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold truncate max-w-full"
                title={comboBadgeLabel}
              >
                {comboBadgeLabel}
              </span>
            </div>
          )}
        </div>

        {/* 2. Danh sách món dịch vụ */}
        <div className="py-2.5 space-y-1.5 min-h-[56px] max-h-[140px] overflow-y-auto">
          <StaffOrderItemsList
            orderId={order.order_id}
            items={order.items}
            isComboOrder={isComboOrder}
          />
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
          <span className="text-[10px] tabular-nums font-bold uppercase text-slate-400">
            Tổng thanh toán
          </span>
          <span
            className={
              isComboOrder
                ? 'text-xs font-semibold text-slate-700'
                : 'text-sm font-black text-slate-900 tabular-nums'
            }
          >
            {isComboOrder ? 'Đã gồm trong gói Combo' : `${orderTotal.toLocaleString('vi-VN')} đ`}
          </span>
        </div>

        <StaffOrderActions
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
