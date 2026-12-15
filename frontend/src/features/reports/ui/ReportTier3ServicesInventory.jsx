import { ReceiptText, Layers, Loader2 } from 'lucide-react';
import ReportSoldItemsTable from './ReportSoldItemsTable';
import ReportComboSalesTable from './ReportComboSalesTable';
import ReportLowStockCard from './ReportLowStockCard';
import MemberRankingCard from './MemberRankingCard';
import ReportPaidOrdersLookup from './ReportPaidOrdersLookup';
import ReportTier3WalletLookup from './ReportTier3WalletLookup';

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

export default function ReportTier3ServicesInventory({
  overview,
  revenue,
  realWallet,
  bonusWallet,
  activated,
  loading,
  realMovementType,
  realSearchKeyword,
  bonusMovementType,
  bonusSearchKeyword,
  onOrdersPageChange,
  onComboOrdersPageChange,
  onChangeRealMovementType,
  onChangeRealSearch,
  onChangeBonusMovementType,
  onChangeBonusSearch,
  onRealPageChange,
  onBonusPageChange
}) {
  if (!activated || (loading && !revenue)) {
    return (
      <section
        id="tier-3"
        className="scroll-mt-32 bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs"
      >
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải phân tích hàng hóa, dịch vụ và tồn kho...</span>
      </section>
    );
  }

  const soldItems = revenue?.soldItems || [];
  const soldCombos = revenue?.soldCombos || [];
  const lowStockItems = revenue?.lowStockItems || [];
  const serviceOrdersPage = revenue?.serviceOrders || { rows: [], total: 0, page: 1, totalPages: 1 };
  const comboOrdersPage = revenue?.comboOrders || { rows: [], total: 0, page: 1, totalPages: 1 };
  const analytics = overview?.analytics || {};

  return (
    <section id="tier-3" className="scroll-mt-32 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 3 — Phân Tích Chi Tiết Hàng Hóa, Dịch Vụ Và Tồn Kho
        </h2>
        <span className="text-xs font-medium text-slate-600">
          Món chế biến tại quầy hiển thị dấu &quot;-&quot; ở cột hoàn kho và hủy bỏ
        </span>
      </div>

      <InventoryQuantityStrip soldItems={soldItems} />
      <ReportSoldItemsTable soldItems={soldItems} />
      <ReportComboSalesTable soldCombos={soldCombos} />

      {/* Hàng 2 cột cân đối 50/50: Cảnh báo tồn kho thấp + Xếp hạng hội viên */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        <ReportLowStockCard lowStockItems={lowStockItems} />
        <MemberRankingCard
          topMembers={analytics.topMembers || []}
          allMembers={analytics.allMembers || analytics.topMembers || []}
          topSpendingMembers={analytics.topSpendingMembers || []}
          allSpendingMembers={analytics.allSpendingMembers || analytics.topSpendingMembers || []}
        />
      </div>

      {/* Cụm 4 khối tra cứu chi tiết thu gọn liền mạch ở đáy Tầng 3 */}
      <div className="space-y-4">
        <ReportPaidOrdersLookup
          icon={<ReceiptText className="w-4 h-4 text-sky-800 shrink-0" />}
          title="Tra Cứu Chi Tiết Đơn Hàng Hóa Và Dịch Vụ Lẻ"
          closedButtonText="Xem chi tiết đơn hàng hóa & dịch vụ lẻ"
          openButtonText="Thu gọn đơn hàng hóa & dịch vụ lẻ"
          itemColHeader="Danh Sách Món Đặt"
          emptyMessage="Chưa phát sinh đơn hàng hóa và dịch vụ lẻ đã thanh toán nào trong kỳ lọc."
          ordersPage={serviceOrdersPage}
          onPageChange={onOrdersPageChange}
        />

        <ReportPaidOrdersLookup
          icon={<Layers className="w-4 h-4 text-indigo-800 shrink-0" />}
          title="Tra Cứu Chi Tiết Đơn Mua Gói Combo"
          closedButtonText="Xem chi tiết đơn mua gói Combo"
          openButtonText="Thu gọn đơn mua gói Combo"
          itemColHeader="Gói Combo Và Món Đi Kèm"
          emptyMessage="Chưa phát sinh đơn mua gói Combo đã thanh toán nào trong kỳ lọc."
          ordersPage={comboOrdersPage}
          onPageChange={onComboOrdersPageChange}
        />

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