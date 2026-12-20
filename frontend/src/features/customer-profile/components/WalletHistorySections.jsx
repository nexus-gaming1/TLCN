import {
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  Wallet,
  RefreshCw,
  Filter,
  AlertCircle,
  Receipt,
  X,
} from 'lucide-react';
import {
  WALLET_CATEGORY_OPTIONS,
  WALLET_PAYMENT_OPTIONS,
  WALLET_CATEGORY_META,
  WALLET_PAYMENT_LABELS,
  WALLET_STATUS_META,
  formatWalletCurrency,
  formatWalletDateTime,
} from './walletHistoryHelpers';

export function WalletSummaryCards({ summary }) {
  const cards = [
    {
      id: 'topup',
      label: 'Tổng đã nạp',
      value: formatWalletCurrency(summary?.totalTopUp),
      icon: ArrowDownLeft,
      iconCls: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      valueCls: 'text-emerald-700',
    },
    {
      id: 'spent',
      label: 'Tổng chi tiêu',
      value: formatWalletCurrency(summary?.totalSpent),
      icon: ArrowUpRight,
      iconCls: 'bg-sky-50 text-sky-600 border-sky-100',
      valueCls: 'text-slate-900',
    },
    {
      id: 'refunded',
      label: 'Hoàn tiền thực tế',
      value: formatWalletCurrency(summary?.totalRefunded),
      icon: RotateCcw,
      iconCls: 'bg-cyan-50 text-cyan-600 border-cyan-100',
      valueCls: 'text-cyan-700',
    },
    {
      id: 'withdrawn',
      label: 'Rút / Điều chỉnh',
      value: formatWalletCurrency(summary?.totalWithdrawn),
      icon: Wallet,
      iconCls: 'bg-amber-50 text-amber-600 border-amber-100',
      valueCls: 'text-slate-800',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex items-center gap-3.5"
          >
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconCls}`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {card.label}
              </p>
              <p className={`text-lg font-extrabold font-mono mt-0.5 truncate ${card.valueCls}`}>
                {card.value}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function WalletFilterBar({
  filters,
  dateError,
  loading,
  hasFilters,
  onFilterChange,
  onReset,
  onRefresh,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor="wallet-category-filter"
            className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
          >
            Danh mục giao dịch
          </label>
          <select
            id="wallet-category-filter"
            value={filters.category}
            onChange={(e) => onFilterChange('category', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-cyan-500/30 cursor-pointer"
          >
            {WALLET_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wallet-payment-filter"
            className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
          >
            Phương thức
          </label>
          <select
            id="wallet-payment-filter"
            value={filters.paymentMethod}
            onChange={(e) => onFilterChange('paymentMethod', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-cyan-500/30 cursor-pointer"
          >
            {WALLET_PAYMENT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="wallet-start-date"
            className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
          >
            Từ ngày
          </label>
          <input
            id="wallet-start-date"
            type="date"
            value={filters.startDate}
            onChange={(e) => onFilterChange('startDate', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-cyan-500/30"
          />
        </div>

        <div>
          <label
            htmlFor="wallet-end-date"
            className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1"
          >
            Đến ngày
          </label>
          <input
            id="wallet-end-date"
            type="date"
            value={filters.endDate}
            onChange={(e) => onFilterChange('endDate', e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-cyan-500/30"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Filter className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
          <span>Lọc nhanh lịch sử nạp tiền và giao dịch phát sinh của tài khoản</span>
        </div>

        <div className="flex items-center gap-2">
          {hasFilters && (
            <button
              type="button"
              onClick={onReset}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Xóa lọc</span>
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="px-3 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {dateError && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{dateError}</span>
        </div>
      )}
    </div>
  );
}

function WalletTransactionRow({ item }) {
  const categoryMeta = WALLET_CATEGORY_META[item.category] || {
    label: item.category || 'Không phân loại',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const statusMeta = WALLET_STATUS_META[item.status] || {
    label: item.status || '—',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const paymentLabel = WALLET_PAYMENT_LABELS[item.payment_method] || item.payment_method || '—';
  const isIncome = item.type === 'INCOME';
  const amountPrefix = isIncome ? '+' : '-';
  const amountCls = isIncome ? 'text-emerald-600' : 'text-rose-600';

  return (
    <tr className="hover:bg-slate-50/80 transition-colors">
      <td className="py-3.5 px-4 font-mono text-xs font-bold text-slate-800 whitespace-nowrap">
        {item.txn_code || `TXN-${String(item.transaction_id).padStart(5, '0')}`}
      </td>

      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
        {formatWalletDateTime(item.created_at)}
      </td>

      <td className="py-3.5 px-4">
        <div className="flex flex-col gap-1 min-w-[200px]">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${categoryMeta.cls}`}
            >
              {categoryMeta.label}
            </span>
            {item.order_id && (
              <span className="font-mono text-[11px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                Đơn #{item.order_id}
              </span>
            )}
          </div>
          {item.description && (
            <p className="text-xs text-slate-600 line-clamp-2">{item.description}</p>
          )}
        </div>
      </td>

      <td className="py-3.5 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
        {paymentLabel}
      </td>

      <td className={`py-3.5 px-4 text-right font-mono text-sm font-extrabold whitespace-nowrap ${amountCls}`}>
        {amountPrefix}
        {formatWalletCurrency(item.amount)}
      </td>

      <td className="py-3.5 px-4 text-center whitespace-nowrap">
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusMeta.cls}`}
        >
          {statusMeta.label}
        </span>
      </td>
    </tr>
  );
}

export function WalletTransactionsTable({
  items,
  loading,
  error,
  hasFilters,
  onRetry,
  onResetFilters,
}) {
  if (loading) {
    return (
      <div className="p-14 text-center text-slate-500 text-xs">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-600 mb-2" />
        <p className="font-semibold">Đang tải lịch sử giao dịch ví...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-10 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-slate-800">Không thể tải lịch sử giao dịch</p>
        <p className="text-xs text-rose-600 font-medium">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="p-14 text-center space-y-2.5">
        <Receipt className="w-9 h-9 text-slate-300 mx-auto" />
        <p className="text-sm font-bold text-slate-700">Chưa có giao dịch nào phù hợp</p>
        <p className="text-xs text-slate-500">
          {hasFilters
            ? 'Thử thay đổi hoặc xóa bộ lọc để xem toàn bộ lịch sử ví của bạn.'
            : 'Các giao dịch nạp tiền, mua dịch vụ, mua gói Combo và hoàn tiền sẽ hiển thị tại đây.'}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-2 px-3.5 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 text-xs font-bold transition cursor-pointer"
          >
            Xóa bộ lọc
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[760px]">
        <thead>
          <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
            <th className="py-3 px-4">Mã GD</th>
            <th className="py-3 px-4">Thời gian</th>
            <th className="py-3 px-4">Loại &amp; Mô tả</th>
            <th className="py-3 px-4">Phương thức</th>
            <th className="py-3 px-4 text-right">Số tiền</th>
            <th className="py-3 px-4 text-center">Trạng thái</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((item) => (
            <WalletTransactionRow key={item.transaction_id} item={item} />
          ))}
        </tbody>
      </table>
    </div>
  );
}