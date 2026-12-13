import { useState } from 'react';
import {
  AlertTriangle,
  PackageCheck,
  ReceiptText,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  formatVnd,
  formatDateTimeVN,
  PAYMENT_METHOD_LABELS,
  ReportPaginationBar
} from './reportUiHelpers';

function InventorySummaryStrip({ soldItems = [] }) {
  const totals = soldItems.reduce(
    (acc, item) => ({
      gross: acc.gross + Number(item.grossQuantity || 0),
      net: acc.net + Number(item.netSoldQuantity || 0),
      refunded: acc.refunded + Number(item.refundedQuantity || 0),
      restocked: acc.restocked + (item.trackInventory ? Number(item.restockedQuantity || 0) : 0),
      discarded: acc.discarded + (item.trackInventory ? Number(item.discardedQuantity || 0) : 0)
    }),
    { gross: 0, net: 0, refunded: 0, restocked: 0, discarded: 0 }
  );

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Số Lượng Thực Bán</span>
          <p className="text-lg font-black font-mono text-emerald-800">
            {totals.net.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">
            Xuất bán: {totals.gross.toLocaleString('vi-VN')} • Khách hoàn: {totals.refunded.toLocaleString('vi-VN')}
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Số Lượng Khách Hoàn</span>
          <p className="text-lg font-black font-mono text-rose-700">
            {totals.refunded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Chỉ áp dụng cho món dịch vụ lẻ</span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Hoàn Lại Vào Kho</span>
          <p className="text-lg font-black font-mono text-sky-800">
            {totals.restocked.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Hàng đóng gói</span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Hủy Bỏ (Hao Hụt)</span>
          <p className="text-lg font-black font-mono text-amber-800">
            {totals.discarded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Món chế biến / hư hỏng</span>
        </div>
      </div>
    </section>
  );
}

function LowStockAlertSection({ lowStockItems = [] }) {
  if (lowStockItems.length === 0) return null;

  return (
    <section className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-rose-200 bg-rose-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          <h2 className="text-sm font-black text-rose-900">
            Cảnh Báo Hàng Tồn Kho Thấp ({lowStockItems.length} mặt hàng)
          </h2>
        </div>
        <span className="text-xs font-semibold text-rose-800">
          Áp dụng cho hàng đóng gói đang mở bán có tồn kho &le; 10
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead>
            <tr className="bg-slate-50 text-slate-700 font-extrabold border-b border-slate-200">
              <th className="py-2.5 px-4">Mặt Hàng</th>
              <th className="py-2.5 px-4">Danh Mục</th>
              <th className="py-2.5 px-4 text-right">Đơn Giá</th>
              <th className="py-2.5 px-4 text-center">Tồn Kho Hiện Tại</th>
              <th className="py-2.5 px-4 text-center">Trạng Thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lowStockItems.map((item) => {
              const isOut = item.severity === 'OUT_OF_STOCK';
              const badgeClass = isOut
                ? 'bg-rose-100 text-rose-900 border-rose-300'
                : 'bg-amber-100 text-amber-900 border-amber-300';
              return (
                <tr key={`low-${item.itemId}`} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-bold text-slate-900">{item.name}</td>
                  <td className="py-2.5 px-4 text-slate-700">{item.categoryName}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-800">{formatVnd(item.price)} ₫</td>
                  <td className="py-2.5 px-4 text-center font-mono font-black text-rose-700">
                    {item.stockQuantity}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${badgeClass}`}>
                      {isOut ? 'Hết hàng' : 'Sắp hết hàng'}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SoldItemsTable({ soldItems = [] }) {
  if (soldItems.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
        Chưa có mặt hàng nào được bán trong kỳ lọc.
      </p>
    );
  }

  const sums = soldItems.reduce(
    (acc, item) => ({
      gross: acc.gross + Number(item.grossQuantity || 0),
      combo: acc.combo + Number(item.comboIncludedQuantity || 0),
      refunded: acc.refunded + Number(item.refundedQuantity || 0),
      net: acc.net + Number(item.netSoldQuantity || 0),
      restocked: acc.restocked + (item.trackInventory ? Number(item.restockedQuantity || 0) : 0),
      discarded: acc.discarded + (item.trackInventory ? Number(item.discardedQuantity || 0) : 0),
      revenue: acc.revenue + Number(item.netRevenue || 0)
    }),
    { gross: 0, combo: 0, refunded: 0, net: 0, restocked: 0, discarded: 0, revenue: 0 }
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mặt Hàng</th>
            <th className="py-2.5 px-3">Danh Mục</th>
            <th className="py-2.5 px-3 text-center">Xuất Bán</th>
            <th className="py-2.5 px-3 text-center">Kèm Combo</th>
            <th className="py-2.5 px-3 text-center">Khách Hoàn</th>
            <th className="py-2.5 px-3 text-center">Tỷ Lệ Hoàn</th>
            <th className="py-2.5 px-3 text-center">Thực Bán</th>
            <th className="py-2.5 px-3 text-center">Hoàn Lại Kho</th>
            <th className="py-2.5 px-3 text-center">Hủy Bỏ</th>
            <th className="py-2.5 px-3 text-center">Tỷ Trọng DT</th>
            <th className="py-2.5 px-3 text-right">Doanh Thu Thực</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {soldItems.map((item) => {
            const rowKey = item.itemId ? `sold-${item.itemId}` : `sold-name-${item.name}`;
            const restockDisplay = item.trackInventory ? item.restockedQuantity : '-';
            const discardDisplay = item.trackInventory ? item.discardedQuantity : '-';
            return (
              <tr key={rowKey} className="hover:bg-slate-50">
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{item.name}</div>
                  <div className="text-xs text-slate-600">
                    {item.trackInventory ? 'Hàng đóng gói' : 'Món chế biến'}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-slate-700">{item.categoryName}</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-800">{item.grossQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono text-indigo-800">{item.comboIncludedQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono font-bold text-rose-700">{item.refundedQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-700">{item.refundRatePercent || 0}%</td>
                <td className="py-2.5 px-3 text-center font-mono font-black text-emerald-800">
                  {item.netSoldQuantity}
                </td>
                <td className="py-2.5 px-3 text-center font-mono text-sky-800">{restockDisplay}</td>
                <td className="py-2.5 px-3 text-center font-mono text-amber-800">{discardDisplay}</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-700">{item.revenueSharePercent || 0}%</td>
                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">
                  {formatVnd(item.netRevenue)} ₫
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
            <td className="py-3 px-3" colSpan={2}>TỔNG CỘNG</td>
            <td className="py-3 px-3 text-center font-mono">{sums.gross}</td>
            <td className="py-3 px-3 text-center font-mono">{sums.combo}</td>
            <td className="py-3 px-3 text-center font-mono text-rose-700">{sums.refunded}</td>
            <td className="py-3 px-3 text-center font-mono">-</td>
            <td className="py-3 px-3 text-center font-mono text-emerald-800">{sums.net}</td>
            <td className="py-3 px-3 text-center font-mono text-sky-800">{sums.restocked}</td>
            <td className="py-3 px-3 text-center font-mono text-amber-800">{sums.discarded}</td>
            <td className="py-3 px-3 text-center font-mono">100%</td>
            <td className="py-3 px-3 text-right font-mono">{formatVnd(sums.revenue)} ₫</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function extractOrderItemParts(order) {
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

function OrderItemsCell({ order }) {
  const parts = extractOrderItemParts(order);
  const fullText = order.itemsSummary || parts.join(' + ') || '—';

  if (parts.length < 3) {
    return (
      <div className="font-medium break-words" title={fullText}>
        {fullText}
      </div>
    );
  }

  const previewText = `${parts[0]} + ${parts[1]}`;
  const extraCount = parts.length - 2;
  return (
    <div className="flex flex-wrap items-center gap-1.5" title={fullText}>
      <span className="font-medium text-slate-800">{previewText}</span>
      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs whitespace-nowrap">
        +{extraCount} món khác
      </span>
    </div>
  );
}

function ServiceOrdersTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
        Chưa phát sinh đơn dịch vụ hoặc gói Combo nào trong kỳ lọc.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã Đơn</th>
            <th className="py-2.5 px-3">Thời Gian</th>
            <th className="py-2.5 px-3">Hội Viên / Máy</th>
            <th className="py-2.5 px-3">Danh Sách Món Đặt</th>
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
              <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                {formatDateTimeVN(order.createdAt)}
              </td>
              <td className="py-2.5 px-3">
                <div className="font-bold text-slate-900">{order.memberName}</div>
                <div className="text-xs text-slate-600">
                  {order.computerName ? `Máy ${order.computerName}` : 'Tại quầy'}
                </div>
              </td>
              <td className="py-2.5 px-3 text-slate-800 max-w-[340px]">
                <OrderItemsCell order={order} />
              </td>
              <td className="py-2.5 px-3 whitespace-nowrap">
                <div className="font-semibold text-slate-800">
                  {PAYMENT_METHOD_LABELS[order.paymentMethod] || order.paymentMethod}
                </div>
                {order.paymentStatus === 'UNPAID' && (
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    Chưa thu tiền
                  </span>
                )}
              </td>
              <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                {formatVnd(order.totalAmount)} ₫
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportRevenueItemsTab({ revenue, loading, onOrdersPageChange }) {
  const [showOrders, setShowOrders] = useState(false);

  if (loading && !revenue) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải dữ liệu dịch vụ, đơn hàng và tồn kho...</span>
      </div>
    );
  }

  const soldItems = revenue?.soldItems || [];
  const lowStockItems = revenue?.lowStockItems || [];
  const ordersPage = revenue?.serviceOrders || { rows: [], total: 0, page: 1, totalPages: 1 };
  const totalOrders = ordersPage.total || 0;

  return (
    <div className="space-y-6">
      <InventorySummaryStrip soldItems={soldItems} />

      <LowStockAlertSection lowStockItems={lowStockItems} />

      <section className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-amber-800" />
            <h2 className="text-sm font-black text-slate-900">
              Thống Kê Bán Hàng Và Hoàn Kho Theo Mặt Hàng ({soldItems.length} mặt hàng)
            </h2>
          </div>
          <span className="text-xs text-slate-600 font-medium">
            Món chế biến tại quầy hiển thị dấu &quot;-&quot; ở cột hoàn kho và hủy bỏ
          </span>
        </div>
        <SoldItemsTable soldItems={soldItems} />
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-sky-800" />
            <h2 className="text-sm font-black text-slate-900">
              Chi Tiết Đơn Dịch Vụ Và Combo Trong Kỳ ({totalOrders.toLocaleString('vi-VN')} đơn)
            </h2>
          </div>

          <button
            type="button"
            aria-expanded={showOrders}
            aria-label={showOrders ? 'Thu gọn danh sách đơn hàng' : 'Mở xem chi tiết đơn hàng trong kỳ'}
            onClick={() => setShowOrders((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>
              {showOrders
                ? 'Thu gọn danh sách đơn hàng'
                : `Xem chi tiết ${totalOrders.toLocaleString('vi-VN')} đơn hàng trong kỳ`}
            </span>
            {showOrders ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showOrders && (
          <div className="p-5 border-t border-slate-200 space-y-3">
            <p className="text-xs text-slate-600 font-medium">
              Danh sách chỉ gồm đơn hợp lệ (đã loại đơn bị hủy). Di chuột vào cột Danh Sách Món Đặt để xem trọn bộ món.
            </p>
            <ServiceOrdersTable rows={ordersPage.rows} />
            <ReportPaginationBar
              page={ordersPage.page}
              totalPages={ordersPage.totalPages}
              total={ordersPage.total}
              onPageChange={onOrdersPageChange}
            />
          </div>
        )}
      </section>
    </div>
  );
}