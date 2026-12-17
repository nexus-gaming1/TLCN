import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Clock,
  ChefHat,
  CheckCircle2,
  XCircle,
  RefreshCw,
  AlertTriangle,
  History,
  X,
} from 'lucide-react';

const CUSTOMER_STATUS_META = {
  PENDING_UNPAID: {
    label: 'Chờ tiếp nhận – Chưa thanh toán',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: Clock,
  },
  PENDING_PAID: {
    label: 'Chờ tiếp nhận – Đã thanh toán',
    color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: Clock,
  },
  PREPARING_UNPAID: {
    label: 'Đang chuẩn bị – Chưa thanh toán',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: ChefHat,
  },
  PREPARING_PAID: {
    label: 'Đang chuẩn bị – Đã thanh toán',
    color: 'bg-sky-100 text-sky-800 border-sky-200',
    icon: ChefHat,
  },
  COMPLETED_UNPAID: {
    label: 'Đã giao – Chưa thu tiền',
    color: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: Clock,
  },
  COMPLETED_PAID: {
    label: 'Đã giao – Đã thanh toán',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: CheckCircle2,
  },
  CANCELLED_UNPAID: {
    label: 'Đã hủy',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: XCircle,
  },
  CANCELLED_PAID: {
    label: 'Đã hủy – Đã hoàn tiền',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: XCircle,
  },
};

function getCustomerStatusBadge(status, paymentStatus) {
  const key = `${status}_${paymentStatus}`;
  return (
    CUSTOMER_STATUS_META[key] || {
      label: status,
      color: 'bg-slate-100 text-slate-800 border-slate-200',
      icon: Clock,
    }
  );
}

function getStepActiveIndex(status) {
  if (status === 'PENDING') return 1;
  if (status === 'PREPARING') return 2;
  if (status === 'COMPLETED') return 3;
  return 0;
}

function getOrderPaymentMethodLabel(order) {
  if (order.payment_status === 'UNPAID' || !order.payment_method) {
    return order.status === 'CANCELLED'
      ? 'Chưa phát sinh thanh toán'
      : 'Chưa thanh toán (Trả tại quầy)';
  }
  if (order.payment_method === 'WALLET') return 'Ví hội viên';
  if (order.payment_method === 'VIETQR') return 'Chuyển khoản VietQR';
  return 'Tiền mặt';
}

function OrderItemsList({ order }) {
  if (!order.items || order.items.length === 0) {
    return <p className="text-slate-600 font-medium">{order.items_summary}</p>;
  }

  return order.items.map((it) => {
    const isComboItem = Boolean(it.is_combo_item);
    const itemKey =
      it.order_item_id ?? `${order.order_id}-${it.service_item_id}-${isComboItem ? 'combo' : 'paid'}`;
    return (
      <div key={itemKey} className="flex items-center justify-between text-slate-700 gap-2">
        <span className="truncate">
          <strong className="text-cyan-700 font-mono">{it.quantity}x</strong> {it.item_name}
          {isComboItem && (
            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold">
              Kèm gói Combo
            </span>
          )}
        </span>
        <span className="font-mono text-slate-500 shrink-0">
          {(Number.parseFloat(it.price || 0) * it.quantity).toLocaleString('vi-VN')} đ
        </span>
      </div>
    );
  });
}


function OrderHistoryList({ filteredHistory, onClose, onReportIssue }) {
  if (filteredHistory.length === 0) {
    return (
      <div className="py-14 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        Chưa có đơn hàng nào trong mục này.
      </div>
    );
  }

  return filteredHistory.map((order) => {
    const statusInfo = getCustomerStatusBadge(order.status, order.payment_status);
    const StatusIcon = statusInfo.icon;
    const methodLabel = getOrderPaymentMethodLabel(order);

    return (
      <div
        key={order.order_id}
        className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-black text-slate-900 bg-slate-200 px-2 py-0.5 rounded">
              #{order.order_id}
            </span>
            <span className="text-[11px] text-slate-500 font-mono">
              {new Date(order.created_at).toLocaleString('vi-VN')}
            </span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border flex items-center gap-1 ${statusInfo.color}`}
          >
            <StatusIcon className="w-3 h-3 shrink-0" />
            <span>{statusInfo.label}</span>
          </span>
        </div>

        <div className="space-y-1 text-xs border-t border-slate-100 pt-2">
          <OrderItemsList order={order} />
        </div>

        {order.status === 'CANCELLED' && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium flex items-start gap-2">
            <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
            <div>
              <strong className="font-extrabold">Lý do hủy: </strong>
              <span>{order.cancel_reason || 'Đơn đã bị hủy'}</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div className="text-xs">
            <span className="text-slate-400">Tổng: </span>
            <strong className="font-mono text-slate-900">
              {Number.parseFloat(order.total_amount || 0).toLocaleString('vi-VN')} đ
            </strong>
            <span className="text-[10px] ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 font-mono text-slate-500">
              {methodLabel}
            </span>
          </div>

          {order.status === 'COMPLETED' && onReportIssue && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReportIssue(order);
              }}
              className="px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-100 text-amber-800 font-bold text-[11px] transition flex items-center gap-1 shadow-2xs cursor-pointer"
              title="Khiếu nại sự cố đơn dịch vụ để được hỗ trợ"
            >
              <AlertTriangle className="w-3 h-3 text-amber-600" />
              <span>Báo sự cố</span>
            </button>
          )}
        </div>
      </div>
    );
  });
}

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
      {activeOrders.map((order) => {
        const statusInfo = getCustomerStatusBadge(order.status, order.payment_status);
        const StatusIcon = statusInfo.icon;
        const stepIndex = getStepActiveIndex(order.status);
        const isPending = order.status === 'PENDING';
        const isCounterPaidPending =
          isPending &&
          order.payment_status === 'PAID' &&
          (order.payment_method === 'CASH' || order.payment_method === 'VIETQR');
        const canCustomerCancel = isPending && !isCounterPaidPending;
        const isCancelling = cancellingOrderId === order.order_id;
        const methodLabel = getOrderPaymentMethodLabel(order);

        return (
          <div
            key={order.order_id}
            className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white transition-all space-y-3 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-black text-slate-900 bg-slate-200 px-2 py-0.5 rounded">
                  #{order.order_id}
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  {new Date(order.created_at).toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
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

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="text-xs">
                <span className="text-slate-400">Tổng: </span>
                <strong className="font-mono text-slate-900">
                  {Number.parseFloat(order.total_amount || 0).toLocaleString('vi-VN')} đ
                </strong>
                <span className="text-[10px] ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 font-mono text-slate-500">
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
      })}
    </div>
  );
}

function OrderHistoryModal({
  isOpen,
  onClose,
  historyOrders,
  filteredHistory,
  historyFilter,
  onFilterChange,
  onReportIssue,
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

  const completedCount = historyOrders.filter((o) => o.status === 'COMPLETED').length;
  const cancelledCount = historyOrders.filter((o) => o.status === 'CANCELLED').length;
  const filters = [
    { id: 'ALL', label: `Tất cả (${historyOrders.length})`, activeCls: 'bg-slate-900 text-white' },
    { id: 'COMPLETED', label: `Đã giao (${completedCount})`, activeCls: 'bg-emerald-600 text-white' },
    { id: 'CANCELLED', label: `Đã hủy (${cancelledCount})`, activeCls: 'bg-rose-600 text-white' },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại lịch sử đơn dịch vụ"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">Lịch Sử Đơn Dịch Vụ</h3>
              <p className="text-[11px] text-slate-400 font-medium">
                Theo dõi các đơn đã giao và lý do hủy đơn (nếu có)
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

        <div className="flex items-center gap-2 flex-wrap">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                historyFilter === f.id ? `${f.activeCls} shadow-xs` : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-[220px]">
          <OrderHistoryList
            filteredHistory={filteredHistory}
            onClose={onClose}
            onReportIssue={onReportIssue}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

function ConfirmCancelOrderModal({ orderId, onCancel, onConfirm }) {
  useEffect(() => {
    if (!orderId) return;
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