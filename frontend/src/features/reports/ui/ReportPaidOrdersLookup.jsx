import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatVnd, formatDateTimeVN, PAYMENT_METHOD_LABELS } from './reportUiHelpers';
import ReportPaginationBar from './ReportPaginationBar';

function extractOrderParts(order) {
  const parts = [];
  if (order.comboName) parts.push(order.comboName);
  if (Array.isArray(order.items) && order.items.length > 0) {
    for (const item of order.items) {
      parts.push(`${item.quantity} ${item.itemName}`);
    }
    return parts;
  }
  if (order.itemsSummary && order.itemsSummary !== '—') {
    return String(order.itemsSummary).split(' + ').filter(Boolean);
  }
  return [];
}

function OrderItemsPreview({ order }) {
  const parts = extractOrderParts(order);
  const fullText = order.itemsSummary || parts.join(' + ') || '—';

  if (parts.length < 3) {
    return (
      <div className="font-medium break-words" title={fullText}>
        {fullText}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5" title={fullText}>
      <span className="font-medium text-slate-800">{`${parts[0]} + ${parts[1]}`}</span>
      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs whitespace-nowrap">
        +{parts.length - 2} món khác
      </span>
    </div>
  );
}

function PaidOrdersTable({ rows = [], itemColHeader, emptyMessage }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-600 text-center py-6">{emptyMessage}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã Đơn</th>
            <th className="py-2.5 px-3">Thời Gian</th>
            <th className="py-2.5 px-3">Hội Viên / Máy</th>
            <th className="py-2.5 px-3">{itemColHeader}</th>
            <th className="py-2.5 px-3">Hình Thức Thanh Toán</th>
            <th className="py-2.5 px-3 text-right">Tổng Tiền</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((order) => (
            <tr key={`order-${order.orderId}`} className="hover:bg-slate-50">
              <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                {order.orderCode || `#${order.orderId}`}
              </td>
              <td className="py-2.5 px-3 tabular-nums text-slate-700 whitespace-nowrap">
                {formatDateTimeVN(order.createdAt)}
              </td>
              <td className="py-2.5 px-3">
                <div className="font-bold text-slate-900">{order.memberName}</div>
                <div className="text-xs text-slate-600">
                  {order.computerName ? `Máy ${order.computerName}` : 'Tại quầy'}
                </div>
              </td>
              <td className="py-2.5 px-3 text-slate-800 max-w-[340px]">
                <OrderItemsPreview order={order} />
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                <div>{PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}</div>
                {order.paymentStatus === 'UNPAID' && (
                  <span className="text-xs font-bold text-rose-700">Chưa thu tiền</span>
                )}
              </td>
              <td className="py-2.5 px-3 text-right tabular-nums font-black text-slate-900 whitespace-nowrap">
                {formatVnd(order.totalAmount)} ₫
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportPaidOrdersLookup({
  icon,
  title,
  closedButtonText,
  openButtonText,
  itemColHeader,
  emptyMessage,
  ordersPage,
  onPageChange,
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-sm font-black text-slate-900">
            {title} ({(ordersPage.total || 0).toLocaleString('vi-VN')} đơn)
          </h3>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? openButtonText : closedButtonText}
          onClick={() => setExpanded((prev) => !prev)}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>{expanded ? openButtonText : closedButtonText}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="p-5 border-t border-slate-200 space-y-3">
          <p className="text-xs text-slate-600 font-medium">
            Chỉ thống kê các đơn đã hoàn tất thanh toán để khớp tuyệt đối với doanh thu kỳ báo cáo.
          </p>
          <PaidOrdersTable
            rows={ordersPage.rows}
            itemColHeader={itemColHeader}
            emptyMessage={emptyMessage}
          />
          <ReportPaginationBar
            page={ordersPage.page}
            totalPages={ordersPage.totalPages}
            total={ordersPage.total}
            onPageChange={onPageChange}
          />
        </div>
      )}
    </div>
  );
}
