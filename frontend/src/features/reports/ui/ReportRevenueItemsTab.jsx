import { Layers, ReceiptText, PackageCheck, Loader2 } from 'lucide-react';
import {
  formatVnd,
  formatDateTimeVN,
  getCategoryMeta,
  PAYMENT_METHOD_LABELS,
  ReportPaginationBar
} from './reportUiHelpers';

const CATEGORY_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả 6 danh mục' },
  { value: 'MEMBER_TOPUP', label: 'Nạp Ví Hội Viên' },
  { value: 'SERVICE_SALE', label: 'Bán Dịch Vụ F&B' },
  { value: 'COMBO_PURCHASE', label: 'Mua Gói Combo' },
  { value: 'MEMBER_WITHDRAW', label: 'Rút Tiền Từ Ví' },
  { value: 'REFUND', label: 'Hoàn Tiền Sự Cố' },
  { value: 'REFUND_REVERSAL', label: 'Hủy Hoàn Tiền' }
];

const PAYMENT_FILTER_OPTIONS = [
  { value: '', label: 'Mọi phương thức' },
  { value: 'CASH', label: 'Tiền mặt' },
  { value: 'VIETQR', label: 'VietQR' },
  { value: 'WALLET', label: 'Ví hội viên' }
];

function CategoryBreakdownTable({ breakdown = [] }) {
  if (breakdown.length === 0) {
    return <p className="text-xs text-slate-400 text-center py-6">Chưa phát sinh giao dịch trong kỳ lọc.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Danh Mục</th>
            <th className="py-2.5 px-3 text-center">Số Lượt</th>
            <th className="py-2.5 px-3 text-right">Tiền Mặt</th>
            <th className="py-2.5 px-3 text-right">VietQR</th>
            <th className="py-2.5 px-3 text-right">Ví Hội Viên</th>
            <th className="py-2.5 px-3 text-right">Tổng Cộng</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {breakdown.map((row) => {
            const meta = getCategoryMeta(row.category);
            return (
              <tr key={row.category} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700">{row.count}</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatVnd(row.cashAmount)} ₫</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatVnd(row.vietqrAmount)} ₫</td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatVnd(row.walletAmount)} ₫</td>
                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">
                  {formatVnd(row.totalAmount)} ₫
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CategoryBreakdownCard({ breakdown = [] }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Layers className="w-4 h-4 text-emerald-600" />
        <h3 className="text-sm font-black text-slate-900">1. Cơ Cấu Theo 6 Danh Mục Giao Dịch</h3>
      </div>
      <CategoryBreakdownTable breakdown={breakdown} />
    </div>
  );
}

function RevenueTransactionsTable({ rows = [] }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-400 text-center py-6">Không có giao dịch nào khớp bộ lọc.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã GD / Thời Gian</th>
            <th className="py-2.5 px-3">Danh Mục</th>
            <th className="py-2.5 px-3">PTTT</th>
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Nhân Viên</th>
            <th className="py-2.5 px-3 text-right">Số Tiền</th>
            <th className="py-2.5 px-3">Ghi Chú</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const meta = getCategoryMeta(tx.category);
            const isExpense = tx.type === 'EXPENSE';
            const amountClass = isExpense ? 'text-rose-600' : 'text-emerald-700';
            const signPrefix = isExpense ? '-' : '+';
            return (
              <tr key={tx.transactionId} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-800">{tx.txnCode}</div>
                  <div className="font-mono text-[10px] text-slate-400">{formatDateTimeVN(tx.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-700">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-800">{tx.memberName}</div>
                  {tx.username && <div className="font-mono text-[10px] text-slate-400">@{tx.username}</div>}
                </td>
                <td className="py-2.5 px-3 text-slate-700">{tx.staffName}</td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountClass}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 text-slate-600 max-w-[260px]">
                  <div className="truncate" title={tx.notes || tx.description}>
                    {tx.notes || tx.description || '—'}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RevenueTransactionsCard({
  txPage,
  categoryFilter,
  paymentMethodFilter,
  onChangeCategory,
  onChangePaymentMethod,
  onPageChange
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <ReceiptText className="w-4 h-4 text-sky-600" />
          <h3 className="text-sm font-black text-slate-900">2. Chi Tiết Giao Dịch Doanh Thu</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor="revenue-category-filter" className="font-bold text-slate-500">
              Danh mục:
            </label>
            <select
              id="revenue-category-filter"
              value={categoryFilter}
              onChange={(e) => onChangeCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-bold text-xs outline-none cursor-pointer"
            >
              {CATEGORY_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value || 'ALL'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="revenue-method-filter" className="font-bold text-slate-500">
              PTTT:
            </label>
            <select
              id="revenue-method-filter"
              value={paymentMethodFilter}
              onChange={(e) => onChangePaymentMethod(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-bold text-xs outline-none cursor-pointer"
            >
              {PAYMENT_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value || 'ALL'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <RevenueTransactionsTable rows={txPage.rows} />

      <ReportPaginationBar
        page={txPage.page}
        totalPages={txPage.totalPages}
        total={txPage.total}
        onPageChange={onPageChange}
      />
    </div>
  );
}

function DiscardStockCell({ item }) {
  if (!item.trackInventory) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold">
        Không theo dõi kho
      </span>
    );
  }
  return <span className="font-mono font-bold text-amber-700">{item.discardedQuantity}</span>;
}

function SoldItemsTable({ soldItems = [] }) {
  if (soldItems.length === 0) {
    return <p className="text-xs text-slate-400 text-center py-6">Chưa có mặt hàng nào được bán trong kỳ lọc.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mặt Hàng</th>
            <th className="py-2.5 px-3">Danh Mục</th>
            <th className="py-2.5 px-3 text-center">Bán Gộp</th>
            <th className="py-2.5 px-3 text-center">Kèm Combo</th>
            <th className="py-2.5 px-3 text-center">Đã Hoàn</th>
            <th className="py-2.5 px-3 text-center">Bán Ròng</th>
            <th className="py-2.5 px-3 text-center">Nhập Kho</th>
            <th className="py-2.5 px-3 text-center">Hủy Bỏ / Kho</th>
            <th className="py-2.5 px-3 text-right">Doanh Thu Ròng</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {soldItems.map((item) => {
            const rowKey = item.itemId ? `item-${item.itemId}` : `name-${item.name}`;
            const restockDisplay = item.trackInventory ? item.restockedQuantity : '—';
            return (
              <tr key={rowKey} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3 font-bold text-slate-900">{item.name}</td>
                <td className="py-2.5 px-3 text-slate-600">{item.categoryName}</td>
                <td className="py-2.5 px-3 text-center font-mono text-slate-700">{item.grossQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono text-indigo-600">{item.comboIncludedQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono font-bold text-rose-600">{item.refundedQuantity}</td>
                <td className="py-2.5 px-3 text-center font-mono font-black text-emerald-700">
                  {item.netSoldQuantity}
                </td>
                <td className="py-2.5 px-3 text-center font-mono text-sky-700">{restockDisplay}</td>
                <td className="py-2.5 px-3 text-center">
                  <DiscardStockCell item={item} />
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900">
                  {formatVnd(item.netRevenue)} ₫
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SoldItemsTableCard({ soldItems = [] }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-amber-600" />
          <h3 className="text-sm font-black text-slate-900">
            3. Danh Sách Hàng Hóa Đã Bán &amp; Kiểm Soát Hoàn Kho ({soldItems.length} mặt hàng)
          </h3>
        </div>
        <span className="text-[11px] text-slate-500 font-medium">
          Món kèm gói Combo được tách riêng, không cộng trùng giá bán lẻ
        </span>
      </div>
      <SoldItemsTable soldItems={soldItems} />
    </div>
  );
}

export default function ReportRevenueItemsTab({
  revenue,
  loading,
  categoryFilter,
  paymentMethodFilter,
  onChangeCategory,
  onChangePaymentMethod,
  onPageChange
}) {
  if (loading && !revenue) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-500 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tải chi tiết doanh thu &amp; hàng hóa đã bán...</span>
      </div>
    );
  }

  const breakdown = revenue?.breakdownByCategory || [];
  const txPage = revenue?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const soldItems = revenue?.soldItems || [];

  return (
    <div className="space-y-6">
      <CategoryBreakdownCard breakdown={breakdown} />
      <RevenueTransactionsCard
        txPage={txPage}
        categoryFilter={categoryFilter}
        paymentMethodFilter={paymentMethodFilter}
        onChangeCategory={onChangeCategory}
        onChangePaymentMethod={onChangePaymentMethod}
        onPageChange={onPageChange}
      />
      <SoldItemsTableCard soldItems={soldItems} />
    </div>
  );
}