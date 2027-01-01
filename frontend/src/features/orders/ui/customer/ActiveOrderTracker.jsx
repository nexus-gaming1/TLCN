import { useState, useMemo } from 'react';
import { Clock, XCircle, RefreshCw, AlertTriangle, History } from 'lucide-react';
import {
  getCustomerOrderStatusMeta,
  getOrderStepIndex,
  getOrderPaymentMethodLabel,
  isCounterPaidPendingOrder,
} from '../../model/orderStatusMeta';
import OrderHistoryModal, { OrderItemsList } from './OrderHistoryModal';
import ConfirmCancelOrderModal from './ConfirmCancelOrderModal';

function OrderProgressStepper({ stepIndex }) {
  const steps = [
    { step: 1, label: 'Tiếp nhận' },
    { step: 2, label: 'Đang chuẩn bị' },
    { step: 3, label: 'Hoàn tất' },
  ];

  return (
    <div className="pt-1 pb-2">
      <div className="grid grid-cols-3 gap-2 relative text-center">
        {steps.map((s) => {
          const isDone = stepIndex >= s.step;
          const isCurrent = stepIndex === s.step;
          const circleCls = isDone ? 'bg-cyan-600 text-white' : 'bg-slate-200 text-slate-400';
          const ringCls = isCurrent ? 'ring-2 ring-cyan-300' : '';
          const labelCls = isDone ? 'text-cyan-800' : 'text-slate-400';

          return (
            <div key={s.step} className="flex flex-col items-center">
              <div
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold mb-1 transition-all ${circleCls} ${ringCls}`}
              >
                {s.step}
              </div>
              <span className={`text-[10px] font-bold ${labelCls}`}>{s.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatCustomerOrderTotal(order, isComboOrder) {
  if (isComboOrder) return 'Đã gồm trong gói Combo';
  return `${Number.parseFloat(order.total_amount || 0).toLocaleString('vi-VN')} đ`;
}

function ActiveOrderCard({ order, cancellingOrderId, onRequestCancel }) {
  const statusInfo = getCustomerOrderStatusMeta(order.status, order.payment_status);
  const StatusIcon = statusInfo.icon;
  const stepIndex = getOrderStepIndex(order.status);
  const isComboOrder = Boolean(order.combo_id);
  const isCounterPaidPending = isCounterPaidPendingOrder(order);
  const canCustomerCancel = order.status === 'PENDING' && !isCounterPaidPending && !isComboOrder;
  const showComboPendingNotice = isComboOrder && order.status === 'PENDING';
  const isCancelling = cancellingOrderId === order.order_id;
  const methodLabel = getOrderPaymentMethodLabel(order);
  const totalDisplay = formatCustomerOrderTotal(order, isComboOrder);

  return (
    <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white transition-all space-y-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="tabular-nums text-xs font-black text-slate-900 bg-slate-200 px-2 py-0.5 rounded">
            #{order.order_id}
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {new Date(order.created_at).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
          {isComboOrder && order.combo_name && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold">
              Gói: {order.combo_name}
            </span>
          )}
        </div>

        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border flex items-center gap-1 ${statusInfo.color}`}
        >
          <StatusIcon className="w-3 h-3 shrink-0" />
          <span>{statusInfo.label}</span>
        </span>
      </div>

      <OrderProgressStepper stepIndex={stepIndex} />

      <div className="space-y-1 text-xs border-t border-slate-100 pt-2">
        <OrderItemsList order={order} />
      </div>

      {isCounterPaidPending && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Đơn đã thu tiền tại quầy — vui lòng liên hệ nhân viên quầy để hủy và nhận lại tiền
          </span>
        </div>
      )}

      {showComboPendingNotice && (
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium">
          Đơn quà kèm gói Combo — liên hệ nhân viên quầy nếu cần hỗ trợ
        </div>
      )}

      <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2 flex-wrap">
        <div className="text-xs">
          <span className="text-slate-400">Tổng: </span>
          <strong
            className={
              isComboOrder ? 'text-slate-700 font-semibold' : 'tabular-nums text-slate-900'
            }
          >
            {totalDisplay}
          </strong>
          <span className="text-[10px] ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 tabular-nums text-slate-500">
            {methodLabel}
          </span>
        </div>

        {canCustomerCancel && (
          <button
            type="button"
            disabled={isCancelling}
            onClick={() => onRequestCancel(order.order_id)}
            className="px-2.5 py-1 rounded-lg border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-rose-600 font-bold text-[11px] transition flex items-center gap-1 shadow-2xs cursor-pointer"
          >
            <XCircle className="w-3 h-3" />
            <span>{isCancelling ? 'Đang hủy...' : 'Hủy đơn'}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function ActiveOrdersList({
  loading,
  totalOrdersCount,
  activeOrders,
  historyOrdersCount,
  cancellingOrderId,
  onOpenHistory,
  onRequestCancel,
}) {
  if (loading && totalOrdersCount === 0) {
    return (
      <div className="py-8 text-center text-slate-400 text-xs">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto text-cyan-600 mb-2" />
        Đang cập nhật trạng thái đơn dịch vụ...
      </div>
    );
  }

  if (activeOrders.length === 0) {
    return (
      <div className="py-7 text-center text-slate-400 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-1.5">
        <p className="font-medium">Không có đơn dịch vụ nào đang chờ xử lý.</p>
        {historyOrdersCount > 0 && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-cyan-700 hover:underline font-bold text-[11px] cursor-pointer"
          >
            Xem {historyOrdersCount} đơn trong Lịch sử đơn dịch vụ
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {activeOrders.map((order) => (
        <ActiveOrderCard
          key={order.order_id}
          order={order}
          cancellingOrderId={cancellingOrderId}
          onRequestCancel={onRequestCancel}
        />
      ))}
    </div>
  );
}

export default function ActiveOrderTracker({
  orders = [],
  loading = false,
  cancellingOrderId = null,
  onCancelOrder,
  onReportIssue,
  onRefresh,
}) {
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [confirmCancelOrderId, setConfirmCancelOrderId] = useState(null);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status === 'PENDING' || o.status === 'PREPARING'),
    [orders]
  );

  const historyOrders = useMemo(
    () => orders.filter((o) => o.status === 'COMPLETED' || o.status === 'CANCELLED'),
    [orders]
  );

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'COMPLETED') return historyOrders.filter((o) => o.status === 'COMPLETED');
    if (historyFilter === 'CANCELLED') return historyOrders.filter((o) => o.status === 'CANCELLED');
    return historyOrders;
  }, [historyOrders, historyFilter]);

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-5 h-5 text-cyan-600 shrink-0" />
            <h3 className="font-extrabold text-sm text-slate-800 truncate">
              Đơn Đang Thực Hiện ({activeOrders.length})
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setHistoryFilter('ALL');
                setIsHistoryOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition flex items-center gap-1 cursor-pointer"
              title="Xem lịch sử đơn dịch vụ đã giao và đã hủy"
            >
              <History className="w-3.5 h-3.5 text-cyan-600" />
              <span>Lịch sử ({historyOrders.length})</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition cursor-pointer"
              title="Làm mới"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-600' : ''}`} />
            </button>
          </div>
        </div>

        <ActiveOrdersList
          loading={loading}
          totalOrdersCount={orders.length}
          activeOrders={activeOrders}
          historyOrdersCount={historyOrders.length}
          cancellingOrderId={cancellingOrderId}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onRequestCancel={(orderId) => setConfirmCancelOrderId(orderId)}
        />
      </div>

      <OrderHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        historyOrders={historyOrders}
        filteredHistory={filteredHistory}
        historyFilter={historyFilter}
        onFilterChange={setHistoryFilter}
        onReportIssue={onReportIssue}
      />

      <ConfirmCancelOrderModal
        orderId={confirmCancelOrderId}
        onCancel={() => setConfirmCancelOrderId(null)}
        onConfirm={(targetId) => {
          setConfirmCancelOrderId(null);
          onCancelOrder(targetId);
        }}
      />
    </>
  );
}
