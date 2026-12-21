import { Link } from 'react-router-dom';
import { Receipt, ArrowRight, Loader2 } from 'lucide-react';
import ReportSoldItemsTable from './ReportSoldItemsTable';
import ReportComboSalesTable from './ReportComboSalesTable';
import ReportLowStockCard from './ReportLowStockCard';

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
          <p className="text-lg font-black font-mono text-slate-900">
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
          <span className="text-xs text-slate-600 block">Chỉ áp dụng cho hàng hóa &amp; dịch vụ lẻ</span>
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
          <p className="text-lg font-black font-mono text-rose-700">
            {totals.discarded.toLocaleString('vi-VN')}{' '}
            <span className="text-xs font-sans font-bold text-slate-600">món</span>
          </p>
          <span className="text-xs text-slate-600 block">Món chế biến và hư hỏng</span>
        </div>
      </div>
    </div>
  );
}

export default function ReportTier3ServicesInventory({ revenue, activated, loading }) {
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

      <InventoryQuantityStrip soldItems={soldItems} />
      <ReportSoldItemsTable soldItems={soldItems} />
      <ReportComboSalesTable soldCombos={soldCombos} />
      <ReportLowStockCard lowStockItems={lowStockItems} />

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-700 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900">Tra cứu chi tiết</h3>
            <p className="text-xs text-slate-600 font-medium mt-0.5 leading-snug">
              Xem từng mã giao dịch nạp ví, mua sản phẩm, gói Combo và biến động khuyến mãi tại Sổ cái giao dịch.
            </p>
          </div>
        </div>

        <Link
          to="/admin/transactions"
          className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
        >
          <span>Mở Sổ cái giao dịch</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </section>
  );
}