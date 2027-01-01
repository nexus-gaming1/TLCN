import { Link } from 'react-router-dom';
import { ExternalLink, Loader2 } from 'lucide-react';
import ReportSoldItemsTable from './ReportSoldItemsTable';
import ReportComboSalesTable from './ReportComboSalesTable';
import ReportLowStockCard from './ReportLowStockCard';
import { formatVnd, buildTransactionsFilterUrl } from './reportUiHelpers';

function computeInventoryOverviewStats(revenue, soldItems, soldCombos, lowStockItems) {
  const goodsOrderCount = Number(revenue?.serviceOrders?.total || 0);
  const comboOrderCount = Number(revenue?.comboOrders?.total || 0);
  const totalGoodsRevenue = soldItems.reduce((sum, item) => sum + Number(item.netRevenue || 0), 0);
  const totalComboRevenue = soldCombos.reduce(
    (sum, item) => sum + Number(item.totalRevenue || 0),
    0
  );
  const totalComboCount = soldCombos.reduce((sum, item) => sum + Number(item.soldCount || 0), 0);

  return {
    goodsOrderCount,
    comboOrderCount,
    totalOrders: goodsOrderCount + comboOrderCount,
    totalGoodsRevenue,
    totalComboRevenue,
    totalComboCount,
    lowStockCount: lowStockItems.length,
  };
}

function InventoryOverviewKpiStrip({
  revenue,
  soldItems = [],
  soldCombos = [],
  lowStockItems = [],
}) {
  const stats = computeInventoryOverviewStats(revenue, soldItems, soldCombos, lowStockItems);
  const hasLowStock = stats.lowStockCount > 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">
            Tổng Đơn Hàng Hóa &amp; Combo
          </span>
          <p className="text-lg font-black tabular-nums text-slate-900">
            {stats.totalOrders.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">đơn</span>
          </p>
          <span className="text-xs text-slate-600 block">
            {stats.goodsOrderCount.toLocaleString('vi-VN')} đơn lẻ •{' '}
            {stats.comboOrderCount.toLocaleString('vi-VN')} đơn Combo
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Doanh Thu Hàng Hóa Thực Tế</span>
          <p className="text-lg font-black tabular-nums text-slate-900">
            {formatVnd(stats.totalGoodsRevenue)} ₫
          </p>
          <span className="text-xs text-slate-600 block">
            Từ {soldItems.length.toLocaleString('vi-VN')} mặt hàng phát sinh bán
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Doanh Số Gói Combo</span>
          <p className="text-lg font-black tabular-nums text-slate-900">
            {formatVnd(stats.totalComboRevenue)} ₫
          </p>
          <span className="text-xs text-slate-600 block">
            {stats.totalComboCount.toLocaleString('vi-VN')} lượt bán (
            {soldCombos.length.toLocaleString('vi-VN')} gói)
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Cảnh Báo Tồn Kho Thấp</span>
          <p
            className={`text-lg font-black tabular-nums ${hasLowStock ? 'text-rose-700' : 'text-slate-900'}`}
          >
            {stats.lowStockCount.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">mặt hàng</span>
          </p>
          <span className="text-xs text-slate-600 block">
            {hasLowStock
              ? 'Hàng đóng gói tồn ≤ 10 cần nhập thêm'
              : 'Tồn kho ổn định (không có mặt hàng ≤ 10)'}
          </span>
        </div>
      </div>
    </div>
  );
}

function InventoryQuantityStrip({ soldItems = [] }) {
  const totals = soldItems.reduce(
    (acc, item) => ({
      gross: acc.gross + Number(item.grossQuantity || 0),
      net: acc.net + Number(item.netSoldQuantity || 0),
      refunded: acc.refunded + Number(item.refundedQuantity || 0),
      restocked: acc.restocked + (item.trackInventory ? Number(item.restockedQuantity || 0) : 0),
      discarded: acc.discarded + (item.trackInventory ? Number(item.discardedQuantity || 0) : 0),
    }),
    { gross: 0, net: 0, refunded: 0, restocked: 0, discarded: 0 }
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Số Lượng Thực Bán</span>
          <p className="text-lg font-black tabular-nums text-slate-900">
            {totals.net.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">
            Xuất bán: {totals.gross.toLocaleString('vi-VN')} • Khách hoàn:{' '}
            {totals.refunded.toLocaleString('vi-VN')}
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Số Lượng Khách Hoàn</span>
          <p className="text-lg font-black tabular-nums text-rose-700">
            {totals.refunded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">
            Chỉ áp dụng cho hàng hóa &amp; dịch vụ lẻ
          </span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Hoàn Lại Vào Kho</span>
          <p className="text-lg font-black tabular-nums text-sky-800">
            {totals.restocked.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Hàng đóng gói</span>
        </div>

        <div className="p-5 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Hủy Bỏ Hao Hụt</span>
          <p className="text-lg font-black tabular-nums text-rose-700">
            {totals.discarded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Món chế biến và hư hỏng</span>
        </div>
      </div>
    </div>
  );
}

export default function ReportTier3ServicesInventory({
  revenue,
  activated,
  loading,
  startDate,
  endDate,
}) {
  if (!activated || (loading && !revenue)) {
    return (
      <section className="bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs">
        <Loader2 className="w-5 h-5 text-cyan-600 animate-spin" />
        <span>Đang tải phân tích hàng hóa, dịch vụ và tồn kho...</span>
      </section>
    );
  }

  const soldItems = revenue?.soldItems || [];
  const soldCombos = revenue?.soldCombos || [];
  const lowStockItems = revenue?.lowStockItems || [];
  const serviceLedgerUrl = buildTransactionsFilterUrl('SERVICE_SALE', startDate, endDate);
  const comboLedgerUrl = buildTransactionsFilterUrl('COMBO_PURCHASE', startDate, endDate);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Phân Tích Sản Phẩm, Gói Combo Và Tồn Kho
        </h2>
        <span className="text-xs font-medium text-slate-600">
          Món chế biến tại quầy hiển thị dấu &quot;-&quot; ở cột hoàn kho và hủy bỏ
        </span>
      </div>

      <InventoryOverviewKpiStrip
        revenue={revenue}
        soldItems={soldItems}
        soldCombos={soldCombos}
        lowStockItems={lowStockItems}
      />
      <InventoryQuantityStrip soldItems={soldItems} />
      <ReportSoldItemsTable soldItems={soldItems} />
      <ReportComboSalesTable soldCombos={soldCombos} />
      <ReportLowStockCard lowStockItems={lowStockItems} />

      <div className="px-5 py-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-slate-500">
          Tra cứu chi tiết từng mã giao dịch bán hàng hóa và gói Combo trong kỳ tại Sổ cái giao
          dịch.
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={comboLedgerUrl}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Xem giao dịch gói Combo</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <Link
            to={serviceLedgerUrl}
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <span>Xem giao dịch bán hàng</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
