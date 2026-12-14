import { useState } from 'react';
import { Wallet, Search, X, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import {
  formatVnd,
  formatSignedVnd,
  formatDateTimeVN,
  getCategoryMeta,
  PAYMENT_METHOD_LABELS,
  ReportPaginationBar
} from './reportUiHelpers';

const WALLET_VIEW_MODES = [
  { id: 'ALL', label: 'Xem cả 2 sổ' },
  { id: 'REAL', label: 'Số dư tài khoản' },
  { id: 'BONUS', label: 'Tiền khuyến mãi' }
];

const MOVEMENT_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại biến động' },
  { value: 'TOPUP', label: 'Nạp tiền / Tặng khuyến mãi' },
  { value: 'SPEND', label: 'Chi tiêu dịch vụ & Combo' },
  { value: 'REFUND', label: 'Hoàn tiền về tài khoản' },
  { value: 'ADJUSTMENT', label: 'Điều chỉnh giảm & Thu hồi' }
];

const WALLET_CREDIT_CATEGORIES = new Set(['MEMBER_TOPUP', 'REFUND', 'BONUS_TOPUP']);

function isWalletCredit(tx) {
  if (WALLET_CREDIT_CATEGORIES.has(tx.category)) return true;
  return tx.category === 'OTHER' && tx.type === 'INCOME';
}

function WalletLedgerTable({ rows = [], emptyMessage }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-600 text-center py-6">{emptyMessage}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã GD / Thời Gian</th>
            <th className="py-2.5 px-3">Loại Biến Động</th>
            <th className="py-2.5 px-3">Hình Thức</th>
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Người Thực Hiện</th>
            <th className="py-2.5 px-3 text-right">Biến Động Số Dư</th>
            <th className="py-2.5 px-3">Nội Dung / Lý Do</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const meta = getCategoryMeta(tx.category);
            const isCredit = isWalletCredit(tx);
            const amountColor = isCredit ? 'text-emerald-800' : 'text-rose-700';
            const signPrefix = isCredit ? '+' : '-';
            const detailMain = tx.notes || tx.description || '—';
            return (
              <tr key={`wallet-tx-${tx.transactionId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-900">{tx.txnCode}</div>
                  <div className="font-mono text-xs text-slate-600">{formatDateTimeVN(tx.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-800 font-semibold whitespace-nowrap">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{tx.memberName}</div>
                  {tx.username && <div className="font-mono text-xs text-slate-600">@{tx.username}</div>}
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-800">{tx.staffName || 'Hệ thống'}</td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountColor}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 text-slate-800 max-w-[280px] break-words">
                  {tx.orderId ? `Đơn #${tx.orderId} • ` : ''}
                  {detailMain}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportTier3WalletLookup({
  wallets,
  loading,
  walletType,
  movementType,
  searchKeyword,
  onChangeWalletType,
  onChangeMovementType,
  onChangeSearch,
  onRealPageChange,
  onBonusPageChange
}) {
  const [expanded, setExpanded] = useState(false);

  const realSummary = wallets?.realWallet?.summary || {};
  const realTxns = wallets?.realWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const bonusTxns = wallets?.bonusWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const totalWalletRows = (realTxns.total || 0) + (bonusTxns.total || 0);
  const showReal = walletType !== 'BONUS';
  const showBonus = walletType !== 'REAL';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-sky-800 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            Biến Động Số Dư Hội Viên Và Tiền Khuyến Mãi ({totalWalletRows.toLocaleString('vi-VN')} giao dịch)
          </h3>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'Thu gọn biến động số dư hội viên' : 'Xem chi tiết biến động số dư hội viên và tiền khuyến mãi'}
          onClick={() => setExpanded((prev) => !prev)}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>
            {expanded
              ? 'Thu gọn danh sách biến động số dư'
              : 'Xem chi tiết biến động số dư hội viên và tiền khuyến mãi'}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {expanded && (
        <div className="p-5 border-t border-slate-200 space-y-4">
          {/* Dải tóm tắt nhanh số dư tài khoản */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl overflow-hidden text-xs">
            <div className="p-3.5">
              <span className="font-bold text-slate-700 block">Nạp vào tài khoản</span>
              <strong className="font-mono text-sm text-sky-800">+{formatVnd(realSummary.totalTopup)} ₫</strong>
            </div>
            <div className="p-3.5">
              <span className="font-bold text-slate-700 block">Hoàn tiền về tài khoản</span>
              <strong className="font-mono text-sm text-emerald-800">+{formatVnd(realSummary.totalWalletRefund)} ₫</strong>
            </div>
            <div className="p-3.5">
              <span className="font-bold text-slate-700 block">Chi tiêu dịch vụ &amp; Combo</span>
              <strong className="font-mono text-sm text-amber-800">-{formatVnd(realSummary.totalWalletSpent)} ₫</strong>
            </div>
            <div className="p-3.5 bg-slate-50">
              <span className="font-bold text-slate-700 block">Chênh lệch nạp - chi</span>
              <strong className="font-mono text-sm text-slate-900">{formatSignedVnd(realSummary.netWalletFlow)} ₫</strong>
            </div>
          </div>

          {/* Bộ lọc sổ, loại biến động & tìm kiếm */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {WALLET_VIEW_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChangeWalletType(mode.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    walletType === mode.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <label htmlFor="tier3-wallet-movement" className="font-bold text-slate-700">
                  Loại:
                </label>
                <select
                  id="tier3-wallet-movement"
                  value={movementType}
                  onChange={(e) => onChangeMovementType(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
                >
                  {MOVEMENT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <label htmlFor="tier3-wallet-search" className="sr-only">
                  Tìm theo hội viên hoặc mã đơn
                </label>
                <Search className="w-4 h-4 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  id="tier3-wallet-search"
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder="Tìm hội viên, @user hoặc #mã đơn..."
                  className="pl-8 pr-7 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 placeholder:text-slate-500 w-60 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
                />
                {searchKeyword && (
                  <button
                    type="button"
                    onClick={() => onChangeSearch('')}
                    aria-label="Xóa từ khóa tìm kiếm biến động số dư"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {loading && !wallets ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-600">
              <Loader2 className="w-4 h-4 text-emerald-700 animate-spin" />
              <span>Đang tải biến động số dư hội viên...</span>
            </div>
          ) : (
            <div className="space-y-5">
              {showReal && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-slate-800">
                    Sổ Số Dư Tài Khoản Chính ({(realTxns.total || 0).toLocaleString('vi-VN')} giao dịch)
                  </p>
                  <WalletLedgerTable
                    rows={realTxns.rows}
                    emptyMessage="Không có biến động số dư tài khoản nào khớp bộ lọc."
                  />
                  <ReportPaginationBar
                    page={realTxns.page}
                    totalPages={realTxns.totalPages}
                    total={realTxns.total}
                    onPageChange={onRealPageChange}
                  />
                </div>
              )}

              {showBonus && (
                <div className="space-y-2 pt-3 border-t border-slate-200">
                  <p className="text-xs font-extrabold text-teal-900">
                    Sổ Tiền Khuyến Mãi ({(bonusTxns.total || 0).toLocaleString('vi-VN')} giao dịch — Không tính vào doanh thu)
                  </p>
                  <WalletLedgerTable
                    rows={bonusTxns.rows}
                    emptyMessage="Không có giao dịch tiền khuyến mãi nào khớp bộ lọc."
                  />
                  <ReportPaginationBar
                    page={bonusTxns.page}
                    totalPages={bonusTxns.totalPages}
                    total={bonusTxns.total}
                    onPageChange={onBonusPageChange}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}