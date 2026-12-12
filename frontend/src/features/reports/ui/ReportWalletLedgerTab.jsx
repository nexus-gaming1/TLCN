import { Wallet, Gift, Search, Loader2, X } from 'lucide-react';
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

function WalletTableBody({ rows = [], emptyMessage }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-600 text-center py-8">{emptyMessage}</p>;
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
            <th className="py-2.5 px-3">Nội Dung / Lý Do Chi Tiết</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const meta = getCategoryMeta(tx.category);
            const isCredit = isWalletCredit(tx);
            const amountColor = isCredit ? 'text-emerald-800' : 'text-rose-700';
            const signPrefix = isCredit ? '+' : '-';
            const detailMain = tx.notes || tx.description || '—';
            const hasSubDesc = Boolean(tx.notes && tx.description && tx.notes !== tx.description);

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
                <td className="py-2.5 px-3 text-slate-800 max-w-[300px]">
                  <div className="font-medium break-words">
                    {tx.orderId ? `Đơn #${tx.orderId} • ` : ''}
                    {detailMain}
                  </div>
                  {hasSubDesc && (
                    <div className="text-xs text-slate-600 mt-0.5 break-words">{tx.description}</div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportWalletLedgerTab({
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
  if (loading && !wallets) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải biến động số dư hội viên và tiền khuyến mãi...</span>
      </div>
    );
  }

  const realSummary = wallets?.realWallet?.summary || {};
  const realTxns = wallets?.realWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const bonusSummary = wallets?.bonusWallet?.summary || {};
  const bonusTxns = wallets?.bonusWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };

  const showReal = walletType !== 'BONUS';
  const showBonus = walletType !== 'REAL';
  const netFlow = Number.parseFloat(realSummary.netWalletFlow || 0);
  const netFlowColor = netFlow < 0 ? 'text-rose-700' : 'text-emerald-800';
  const adjustTotal = (realSummary.totalWithdraw || 0) + (realSummary.totalWalletReversal || 0);

  return (
    <div className="space-y-6">
      {/* Thanh điều khiển chế độ xem & lọc nhanh */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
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

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor="wallet-movement-filter" className="font-bold text-slate-700">
              Loại biến động:
            </label>
            <select
              id="wallet-movement-filter"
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
            <label htmlFor="wallet-search-input" className="sr-only">
              Tìm theo hội viên hoặc mã đơn
            </label>
            <Search className="w-4 h-4 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              id="wallet-search-input"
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
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Khu vực tổng hợp Tiền Khuyến Mãi Trong Kỳ (chuyển từ Tab 1 sang) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-teal-800" />
            <h2 className="text-sm font-black text-slate-900">Tiền Khuyến Mãi Trong Kỳ</h2>
          </div>
          <span className="px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-900 border border-teal-200 text-xs font-bold">
            Không tính vào doanh thu tiền thật
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 space-y-1">
            <span className="text-xs font-bold text-slate-700 block">Khuyến Mãi Đã Tặng</span>
            <p className="font-mono text-base font-black text-teal-800">
              +{formatVnd(bonusSummary.totalBonusIssued)} ₫
            </p>
            <span className="text-xs text-slate-600">{bonusSummary.issuedCount || 0} lượt tặng</span>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-xs font-bold text-slate-700 block">Khuyến Mãi Đã Thu Hồi</span>
            <p className="font-mono text-base font-black text-rose-700">
              -{formatVnd(bonusSummary.totalBonusRevoked)} ₫
            </p>
            <span className="text-xs text-slate-600">{bonusSummary.revokedCount || 0} lượt thu hồi</span>
          </div>
          <div className="p-4 space-y-1">
            <span className="text-xs font-bold text-slate-700 block">Chênh Lệch Khuyến Mãi Kỳ Này</span>
            <p className="font-mono text-base font-black text-slate-900">
              {formatSignedVnd(bonusSummary.netBonusChange)} ₫
            </p>
            <span className="text-xs text-slate-600">Tặng thêm trừ đi thu hồi</span>
          </div>
        </div>
      </section>

      {/* Khối 1: Số Dư Hội Viên (Số dư tài khoản) */}
      {showReal && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-sky-800" />
              <h2 className="text-sm font-black text-slate-900">1. Số Dư Hội Viên (Số Dư Tài Khoản)</h2>
            </div>
            <span className="text-xs font-medium text-slate-600">
              Tính theo biến động số dư tài khoản chính của hội viên
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
            <div className="p-4 space-y-1">
              <span className="text-xs font-bold text-slate-700 block">Nạp Vào Tài Khoản</span>
              <strong className="font-mono text-sm font-black text-sky-800">
                +{formatVnd(realSummary.totalTopup)} ₫
              </strong>
            </div>
            <div className="p-4 space-y-1">
              <span className="text-xs font-bold text-slate-700 block">Hoàn Tiền Về Tài Khoản</span>
              <strong className="font-mono text-sm font-black text-emerald-800">
                +{formatVnd(realSummary.totalWalletRefund)} ₫
              </strong>
            </div>
            <div className="p-4 space-y-1">
              <span className="text-xs font-bold text-slate-700 block">Chi Tiêu Dịch Vụ &amp; Combo</span>
              <strong className="font-mono text-sm font-black text-amber-800">
                -{formatVnd(realSummary.totalWalletSpent)} ₫
              </strong>
            </div>
            <div className="p-4 space-y-1">
              <span className="text-xs font-bold text-slate-700 block">
                Điều Chỉnh Giảm Và Thu Hồi Hoàn Tiền
              </span>
              <strong className="font-mono text-sm font-black text-rose-700">
                -{formatVnd(adjustTotal)} ₫
              </strong>
              <span className="text-xs text-slate-600 block">
                Gồm trừ tiền sửa sai và thu hồi khi hủy hoàn tiền
              </span>
            </div>
            <div className="p-4 space-y-1 bg-slate-50">
              <span className="text-xs font-bold text-slate-700 block">Chênh Lệch Nạp - Chi Trong Kỳ</span>
              <strong className={`font-mono text-sm font-black ${netFlowColor}`}>
                {formatSignedVnd(netFlow)} ₫
              </strong>
            </div>
          </div>

          <div className="p-5">
            <WalletTableBody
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
        </section>
      )}

      {/* Khối 2: Chi Tiết Biến Động Tiền Khuyến Mãi */}
      {showBonus && (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-teal-800" />
              <h2 className="text-sm font-black text-slate-900">2. Chi Tiết Biến Động Tiền Khuyến Mãi</h2>
            </div>
          </div>

          <div className="p-5">
            <WalletTableBody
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
        </section>
      )}
    </div>
  );
}