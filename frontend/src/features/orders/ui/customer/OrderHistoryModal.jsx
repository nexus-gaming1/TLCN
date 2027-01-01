import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { XCircle, AlertTriangle, History, X } from 'lucide-react';
import {
  getCustomerOrderStatusMeta,
  getOrderPaymentMethodLabel,
} from '../../model/orderStatusMeta';

function OrderItemLine({ item }) {
  const isComboItem = Boolean(item.is_combo_item);
  return (
    <div className="flex items-center justify-between text-slate-700 gap-2">
      <span className="truncate">
        <strong className="text-cyan-700 tabular-nums">{item.quantity}x</strong> {item.item_name}
        {isComboItem && (
          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold">
            Kèm gói Combo
          </span>
        )}
      </span>
      <span className="tabular-nums text-slate-500 shrink-0">
        {(Number.parseFloat(item.price || 0) * item.quantity).toLocaleString('vi-VN')} đ
      </span>
    </div>
  );
}

export function OrderItemsList({ order }) {
  if (!order.items || order.items.length === 0) {
    if (order.combo_id) {
      return (
        <p className="text-slate-500 italic font-medium">Gói Combo giờ chơi (không kèm hàng hóa)</p>
      );
    }
    return <p className="text-slate-600 font-medium">{order.items_summary}</p>;
  }

  return order.items.map((it) => {
    const suffix = it.is_combo_item ? 'combo' : 'paid';
    const itemKey = it.order_item_id ?? `${order.order_id}-${it.service_item_id}-${suffix}`;
    return <OrderItemLine key={itemKey} item={it} />;
  });
}

function OrderHistoryCard({ order, onClose, onReportIssue }) {
  const statusInfo = getCustomerOrderStatusMeta(order.status, order.payment_status);
  const StatusIcon = statusInfo.icon;
  const methodLabel = getOrderPaymentMethodLabel(order);
  const isComboOrder = Boolean(order.combo_id);
  const canReportIssue = order.status === 'COMPLETED' && !isComboOrder && Boolean(onReportIssue);
  const totalDisplay = isComboOrder
    ? 'Đã gồm trong gói Combo'
    : `${Number.parseFloat(order.total_amount || 0).toLocaleString('vi-VN')} đ`;

  return (
    <div className="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/40 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="tabular-nums text-xs font-black text-slate-900 bg-slate-200 px-2 py-0.5 rounded">
            #{order.order_id}
          </span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {new Date(order.created_at).toLocaleString('vi-VN')}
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

        {canReportIssue && (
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
}

function OrderHistoryList({ filteredHistory, onClose, onReportIssue }) {
  if (filteredHistory.length === 0) {
    return (
      <div className="py-14 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        Chưa có đơn hàng nào trong mục này.
      </div>
    );
  }

  return filteredHistory.map((order) => (
    <OrderHistoryCard
      key={order.order_id}
      order={order}
      onClose={onClose}
      onReportIssue={onReportIssue}
    />
  ));
}

export default function OrderHistoryModal({
  isOpen,
  onClose,
  historyOrders,
  filteredHistory,
  historyFilter,
  onFilterChange,
  onReportIssue,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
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
    {
      id: 'COMPLETED',
      label: `Đã giao (${completedCount})`,
      activeCls: 'bg-emerald-600 text-white',
    },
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
                historyFilter === f.id
                  ? `${f.activeCls} shadow-xs`
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
