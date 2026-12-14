import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageCheck,
  Package,
  ReceiptText,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import ReportTier3WalletLookup from './ReportTier3WalletLookup';
import {
  formatVnd,
  formatDateTimeVN,
  PAYMENT_METHOD_LABELS,
  ReportPaginationBar
} from './reportUiHelpers';

const ORDER_PAYMENT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Tất cả đơn chưa hủy' },
  { value: 'PAID', label: 'Đã thu tiền' },
  { value: 'UNPAID', label: 'Chưa thu tiền' }
];

function InventoryQuantityStrip({ soldItems = [] }) {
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
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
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
          <span className="text-xs font-bold text-slate-700 block">Hủy Bỏ Hao Hụt</span>
          <p className="text-lg font-black font-mono text-amber-800">
            {totals.discarded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Món chế biến và hư hỏng</span>
        </div>
      </div>
    </div>
  );
}

function SoldItemsAnalyticsTable({ soldItems = [] }) {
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
            <th className="py-2.5 px-3 text-right">Đơn Giá</th>
            <th className="py-2.5 px-2.5 text-center">Xuất Bán</th>
            <th className="py-2.5 px-2.5 text-center">Kèm Combo</th>
            <th className="py-2.5 px-2.5 text-center">Khách Hoàn</th>
            <th className="py-2.5 px-2.5 text-center">Thực Bán</th>
            <th className="py-2.5 px-2.5 text-center">Hoàn Kho</th>
            <th className="py-2.5 px-2.5 text-center">Hủy Bỏ</th>
            <th className="py-2.5 px-2.5 text-center">Tỷ Trọng</th>
            <th className="py-2.5 px-3 text-right">Doanh Thu Thực</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {soldItems.map((item) => {
            const rowKey = item.itemId ? `sold-${item.itemId}` : `sold-name-${item.name}`;
            return (
              <tr key={rowKey} className="hover:bg-slate-50">
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{item.name}</div>
                  <div className="text-xs text-slate-600">
                    {item.categoryName} • {item.trackInventory ? 'Hàng đóng gói' : 'Món chế biến'}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                  {formatVnd(item.unitPrice)} ₫
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono text-slate-800">{item.grossQuantity}</td>
                <td className="py-2.5 px-2.5 text-center font-mono text-indigo-800">{item.comboIncludedQuantity}</td>
                <td className="py-2.5 px-2.5 text-center font-mono font-bold text-rose-700">{item.refundedQuantity}</td>
                <td className="py-2.5 px-2.5 text-center font-mono font-black text-emerald-800">
                  {item.netSoldQuantity}
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono text-sky-800">
                  {item.trackInventory ? item.restockedQuantity : '-'}
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono text-amber-800">
                  {item.trackInventory ? item.discardedQuantity : '-'}
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono text-slate-700">
                  {item.revenueSharePercent || 0}%
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                  {formatVnd(item.netRevenue)} ₫
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
            <td className="py-3 px-3" colSpan={2}>TỔNG CỘNG</td>
            <td className="py-3 px-2.5 text-center font-mono">{sums.gross}</td>
            <td className="py-3 px-2.5 text-center font-mono">{sums.combo}</td>
            <td className="py-3 px-2.5 text-center font-mono text-rose-700">{sums.refunded}</td>
            <td className="py-3 px-2.5 text-center font-mono text-emerald-800">{sums.net}</td>
            <td className="py-3 px-2.5 text-center font-mono text-sky-800">{sums.restocked}</td>
            <td className="py-3 px-2.5 text-center font-mono text-amber-800">{sums.discarded}</td>
            <td className="py-3 px-2.5 text-center font-mono">100%</td>
            <td className="py-3 px-3 text-right font-mono whitespace-nowrap">{formatVnd(sums.revenue)} ₫</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ComboSalesSummaryTable({ soldCombos = [] }) {
  if (soldCombos.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
        Chưa phát sinh giao dịch mua gói Combo nào trong kỳ lọc.
      </p>
    );
  }

  const sums = soldCombos.reduce(
    (acc, combo) => ({
      soldCount: acc.soldCount + Number(combo.soldCount || 0),
      walletRevenue: acc.walletRevenue + Number(combo.walletRevenue || 0),
      directRevenue: acc.directRevenue + Number(combo.directRevenue || 0),
      totalRevenue: acc.totalRevenue + Number(combo.totalRevenue || 0)
    }),
    { soldCount: 0, walletRevenue: 0, directRevenue: 0, totalRevenue: 0 }
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Tên Gói Combo</th>
            <th className="py-2.5 px-3 text-right">Đơn Giá</th>
            <th className="py-2.5 px-2.5 text-center">Số Lượt Bán</th>
            <th className="py-2.5 px-3 text-right">Trả Qua Tài Khoản</th>
            <th className="py-2.5 px-3 text-right">Trả Tiền Mặt / VietQR</th>
            <th className="py-2.5 px-2.5 text-center">Tỷ Trọng</th>
            <th className="py-2.5 px-3 text-right">Tổng Doanh Thu</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {soldCombos.map((combo) => {
            const rowKey = combo.comboId ? `combo-${combo.comboId}` : `combo-name-${combo.name}`;
            return (
              <tr key={rowKey} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-bold text-slate-900">{combo.name}</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                  {formatVnd(combo.unitPrice)} ₫
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono font-bold text-indigo-800">
                  {combo.soldCount}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-800 whitespace-nowrap">
                  {formatVnd(combo.walletRevenue)} ₫
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-emerald-800 whitespace-nowrap">
                  {formatVnd(combo.directRevenue)} ₫
                </td>
                <td className="py-2.5 px-2.5 text-center font-mono text-slate-700">
                  {combo.revenueSharePercent || 0}%
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 whitespace-nowrap">
                  {formatVnd(combo.totalRevenue)} ₫
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
            <td className="py-3 px-3" colSpan={2}>TỔNG CỘNG</td>
            <td className="py-3 px-2.5 text-center font-mono text-indigo-800">{sums.soldCount}</td>
            <td className="py-3 px-3 text-right font-mono whitespace-nowrap">{formatVnd(sums.walletRevenue)} ₫</td>
            <td className="py-3 px-3 text-right font-mono text-emerald-800 whitespace-nowrap">
              {formatVnd(sums.directRevenue)} ₫
            </td>
            <td className="py-3 px-2.5 text-center font-mono">100%</td>
            <td className="py-3 px-3 text-right font-mono whitespace-nowrap">{formatVnd(sums.totalRevenue)} ₫</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function LowStockCompactList({ lowStockItems = [] }) {
  if (lowStockItems.length === 0) {
    return (
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-start gap-3">
        <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-black text-slate-900">Cảnh Báo Hàng Tồn Kho Thấp</h3>
          <p className="text-xs text-slate-600 font-medium mt-1">
            Tồn kho ổn định. Không có mặt hàng đóng gói đang mở bán nào có tồn &le; 10.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-rose-200 bg-rose-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          <h3 className="text-sm font-black text-rose-900 truncate">
            Cảnh Báo Hàng Tồn Kho Thấp ({lowStockItems.length})
          </h3>
        </div>
        <span className="text-xs font-bold text-rose-800 whitespace-nowrap">Tồn &le; 10</span>
      </div>

      <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
        {lowStockItems.map((item) => {
          const isOut = item.severity === 'OUT_OF_STOCK';
          const badgeClass = isOut
            ? 'bg-rose-100 text-rose-900 border-rose-300'
            : 'bg-amber-100 text-amber-900 border-amber-300';
          return (
            <div key={`low-${item.itemId}`} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">{item.name}</p>
                <p className="text-slate-600 truncate">
                  {item.categoryName} • {formatVnd(item.price)} ₫
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono font-black text-rose-700">Còn {item.stockQuantity}</span>
                <span className={`px-2 py-0.5 rounded-md font-bold border ${badgeClass}`}>
                  {isOut ? 'Hết hàng' : 'Sắp hết'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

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

function ServiceOrdersLookupTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-6">
        Không có đơn dịch vụ hoặc gói Combo nào khớp bộ lọc trong kỳ này.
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
                <OrderItemsPreview order={order} />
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

export default function ReportTier3ServicesInventory({
  revenue,
  realWallet,
  bonusWallet,
  activated,
  loading,
  ordersPaymentStatus,
  realMovementType,
  realSearchKeyword,
  bonusMovementType,
  bonusSearchKeyword,
  onChangeOrdersPaymentStatus,
  onOrdersPageChange,
  onChangeRealMovementType,
  onChangeRealSearch,
  onChangeBonusMovementType,
  onChangeBonusSearch,
  onRealPageChange,
  onBonusPageChange
}) {
  const [showOrders, setShowOrders] = useState(false);

  if (!activated || (loading && !revenue)) {
    return (
      <section
        id="tier-3"
        className="scroll-mt-32 bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs"
      >
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải phân tích dịch vụ, hàng bán và tồn kho...</span>
      </section>
    );
  }

  const soldItems = revenue?.soldItems || [];
  const soldCombos = revenue?.soldCombos || [];
  const lowStockItems = revenue?.lowStockItems || [];
  const ordersPage = revenue?.serviceOrders || { rows: [], total: 0, page: 1, totalPages: 1 };
  const totalOrders = ordersPage.total || 0;

  return (
    <section id="tier-3" className="scroll-mt-32 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 3 — Phân Tích Chi Tiết Dịch Vụ, Hàng Bán Và Tồn Kho
        </h2>
        <span className="text-xs font-medium text-slate-600">
          Món chế biến tại quầy hiển thị dấu &quot;-&quot; ở cột hoàn kho và hủy bỏ
        </span>
      </div>

      {/* Dải chốt số lượng dịch vụ 4 cột */}
      <InventoryQuantityStrip soldItems={soldItems} />

      {/* Bảng 1: Thống kê bán hàng & hoàn kho theo mặt hàng (có cột Đơn Giá) */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-amber-800 shrink-0" />
            <h3 className="text-sm font-black text-slate-900">
              Thống Kê Bán Hàng Và Hoàn Kho Theo Mặt Hàng ({soldItems.length} mặt hàng)
            </h3>
          </div>
          <span className="text-xs text-slate-600 font-medium">
            Món kèm trong gói Combo được đếm xuất kho nhưng không cộng trùng tiền bán lẻ
          </span>
        </div>
        <SoldItemsAnalyticsTable soldItems={soldItems} />
      </div>

      {/* Bảng 2: Doanh số theo gói Combo (8/12) + Cảnh báo tồn kho thấp (4/12) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-indigo-800 shrink-0" />
              <h3 className="text-sm font-black text-slate-900">
                Thống Kê Doanh Số Theo Gói Combo ({soldCombos.length} gói)
              </h3>
            </div>
            <span className="text-xs text-slate-600 font-medium">
              Tách rõ doanh thu trừ số dư tài khoản và thanh toán tiền mặt hoặc VietQR
            </span>
          </div>
          <ComboSalesSummaryTable soldCombos={soldCombos} />
        </div>

        <div className="xl:col-span-4">
          <LowStockCompactList lowStockItems={lowStockItems} />
        </div>
      </div>

      {/* Khu vực tra cứu chi tiết thu gọn mặc định (3 nút mở rộng độc lập) */}
      <div className="space-y-4">
        {/* Khối 1: Tra cứu chi tiết đơn dịch vụ & Combo (có lọc Trạng thái thanh toán) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-sky-800 shrink-0" />
              <h3 className="text-sm font-black text-slate-900">
                Tra Cứu Chi Tiết Đơn Dịch Vụ Và Combo ({totalOrders.toLocaleString('vi-VN')} đơn)
              </h3>
            </div>

            <button
              type="button"
              aria-expanded={showOrders}
              aria-label={showOrders ? 'Thu gọn danh sách đơn dịch vụ và Combo' : 'Mở tra cứu chi tiết đơn dịch vụ và Combo'}
              onClick={() => setShowOrders((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <span>{showOrders ? 'Thu gọn danh sách đơn hàng' : 'Xem chi tiết đơn dịch vụ và Combo'}</span>
              {showOrders ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showOrders && (
            <div className="p-5 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <p className="text-slate-600 font-medium">
                  Doanh thu Tầng 1 chỉ cộng các đơn Đã thu tiền. Chọn bộ lọc để tách riêng đơn Chưa thu tiền.
                </p>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="tier3-order-pay-status" className="font-bold text-slate-700">
                    Trạng thái thanh toán:
                  </label>
                  <select
                    id="tier3-order-pay-status"
                    value={ordersPaymentStatus}
                    onChange={(e) => onChangeOrdersPaymentStatus(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
                  >
                    {ORDER_PAYMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ServiceOrdersLookupTable rows={ordersPage.rows} />
              <ReportPaginationBar
                page={ordersPage.page}
                totalPages={ordersPage.totalPages}
                total={ordersPage.total}
                onPageChange={onOrdersPageChange}
              />
            </div>
          )}
        </div>

        {/* Khối 2 & 3 độc lập: Biến động số dư tài khoản + Biến động tiền khuyến mãi */}
        <ReportTier3WalletLookup
          realWallet={realWallet}
          bonusWallet={bonusWallet}
          loading={loading}
          realMovementType={realMovementType}
          realSearchKeyword={realSearchKeyword}
          bonusMovementType={bonusMovementType}
          bonusSearchKeyword={bonusSearchKeyword}
          onChangeRealMovementType={onChangeRealMovementType}
          onChangeRealSearch={onChangeRealSearch}
          onChangeBonusMovementType={onChangeBonusMovementType}
          onChangeBonusSearch={onChangeBonusSearch}
          onRealPageChange={onRealPageChange}
          onBonusPageChange={onBonusPageChange}
        />
      </div>
    </section>
  );
}