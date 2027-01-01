import { useState } from 'react';
import { Wallet, Gift, Search, X, ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import {
  formatVnd,
  formatSignedVnd,
  formatDateTimeVN,
  PAYMENT_METHOD_LABELS,
} from './reportUiHelpers';
import ReportPaginationBar from './ReportPaginationBar';

const WALLET_MOVEMENT_META = Object.freeze({
  MEMBER_TOPUP: { label: 'Nạp tiền vào ví', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  SERVICE_SALE: {
    label: 'Mua hàng hóa & dịch vụ',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  COMBO_PURCHASE: {
    label: 'Mua gói Combo',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  MEMBER_WITHDRAW: {
    label: 'Điều chỉnh giảm số dư',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  REFUND: {
    label: 'Hoàn tiền về ví',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REFUND_REVERSAL: {
    label: 'Thu hồi tiền hoàn',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  BONUS_TOPUP: {
    label: 'Nhận tiền khuyến mãi',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  BONUS_WITHDRAW: {
    label: 'Thu hồi khuyến mãi',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
});

const REAL_MOVEMENT_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại biến động' },
  { value: 'TOPUP', label: 'Nạp tiền vào ví' },
  { value: 'SPEND', label: 'Mua hàng hóa, dịch vụ và Combo' },
  { value: 'REFUND', label: 'Hoàn tiền về ví' },
  { value: 'ADJUSTMENT', label: 'Điều chỉnh giảm số dư và thu hồi' },
];

const BONUS_MOVEMENT_OPTIONS = [
  { value: 'ALL', label: 'Tất cả biến động khuyến mãi' },
  { value: 'TOPUP', label: 'Nhận tiền khuyến mãi' },
  { value: 'ADJUSTMENT', label: 'Thu hồi khuyến mãi' },
];

const WALLET_CREDIT_CATEGORIES = new Set(['MEMBER_TOPUP', 'REFUND', 'BONUS_TOPUP']);

function getWalletMovementMeta(category) {
  return (
    WALLET_MOVEMENT_META[category] || {
      label: category || 'Khác',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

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
            const meta = getWalletMovementMeta(tx.category);
            const isCredit = isWalletCredit(tx);
            const amountColor = isCredit ? 'text-emerald-800' : 'text-rose-700';
            const signPrefix = isCredit ? '+' : '-';
            const detailMain = tx.notes || tx.description || '—';
            return (
              <tr key={`wallet-tx-${tx.transactionId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-900">{tx.txnCode}</div>
                  <div className="tabular-nums text-xs text-slate-600">
                    {formatDateTimeVN(tx.createdAt)}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold border ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-800 font-semibold whitespace-nowrap">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{tx.memberName}</div>
                  {tx.username && (
                    <div className="tabular-nums text-xs text-slate-600">@{tx.username}</div>
                  )}
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-800">
                  {tx.staffName || 'Hệ thống'}
                </td>
                <td
                  className={`py-2.5 px-3 text-right tabular-nums font-black whitespace-nowrap ${amountColor}`}
                >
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

function LedgerFilterBar({
  idPrefix,
  movementType,
  options,
  searchKeyword,
  onChangeMovementType,
  onChangeSearch,
}) {
  const selectId = `${idPrefix}-movement`;
  const searchId = `${idPrefix}-search`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-1.5">
        <label htmlFor={selectId} className="font-bold text-slate-700">
          Loại biến động:
        </label>
        <select
          id={selectId}
          value={movementType}
          onChange={(e) => onChangeMovementType(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Tìm theo hội viên hoặc mã giao dịch
        </label>
        <Search className="w-4 h-4 text-slate-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          id={searchId}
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
  );
}

export default function ReportTier3WalletLookup({
  realWallet,
  bonusWallet,
  loading,
  realMovementType,
  realSearchKeyword,
  bonusMovementType,
  bonusSearchKeyword,
  onChangeRealMovementType,
  onChangeRealSearch,
  onChangeBonusMovementType,
  onChangeBonusSearch,
  onRealPageChange,
  onBonusPageChange,
}) {
  const [showReal, setShowReal] = useState(false);
  const [showBonus, setShowBonus] = useState(false);

  const realSummary = realWallet?.summary || {};
  const realTxns = realWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const bonusSummary = bonusWallet?.summary || {};
  const bonusTxns = bonusWallet?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2 min-w-0">
            <Wallet className="w-4 h-4 text-sky-800 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900">
                Tra Cứu Lịch Sử Nạp Và Chi Tiêu Ví Hội Viên (
                {(realTxns.total || 0).toLocaleString('vi-VN')} giao dịch)
              </h3>
              <p className="text-xs text-slate-600 font-medium mt-0.5">
                Gồm giao dịch nạp hoặc trừ ví qua Tiền mặt, VietQR và giao dịch chi tiêu hoặc hoàn
                tiền bằng Ví hội viên.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={showReal}
            aria-label={
              showReal ? 'Thu gọn lịch sử Ví hội viên' : 'Xem lịch sử nạp và chi tiêu Ví hội viên'
            }
            onClick={() => setShowReal((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
          >
            <span>
              {showReal ? 'Thu gọn lịch sử Ví hội viên' : 'Xem lịch sử nạp và chi tiêu Ví hội viên'}
            </span>
            {showReal ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showReal && (
          <div className="p-5 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="p-3.5">
                <span className="font-bold text-slate-700 block">Nạp tiền vào ví</span>
                <strong className="tabular-nums text-sm text-sky-800">
                  +{formatVnd(realSummary.totalTopup)} ₫
                </strong>
              </div>
              <div className="p-3.5">
                <span className="font-bold text-slate-700 block">Hoàn tiền về ví</span>
                <strong className="tabular-nums text-sm text-emerald-800">
                  +{formatVnd(realSummary.totalWalletRefund)} ₫
                </strong>
              </div>
              <div className="p-3.5">
                <span className="font-bold text-slate-700 block">
                  Chi tiêu hàng hóa, dịch vụ và Combo
                </span>
                <strong className="tabular-nums text-sm text-amber-800">
                  -{formatVnd(realSummary.totalWalletSpent)} ₫
                </strong>
              </div>
              <div className="p-3.5 bg-slate-50">
                <span className="font-bold text-slate-700 block">Chênh lệch nạp - chi</span>
                <strong className="tabular-nums text-sm text-slate-900">
                  {formatSignedVnd(realSummary.netWalletFlow)} ₫
                </strong>
              </div>
            </div>

            <LedgerFilterBar
              idPrefix="tier3-real"
              movementType={realMovementType}
              options={REAL_MOVEMENT_OPTIONS}
              searchKeyword={realSearchKeyword}
              onChangeMovementType={onChangeRealMovementType}
              onChangeSearch={onChangeRealSearch}
            />

            {loading && !realWallet ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 text-emerald-700 animate-spin" />
                <span>Đang tải lịch sử Ví hội viên...</span>
              </div>
            ) : (
              <>
                <WalletLedgerTable
                  rows={realTxns.rows}
                  emptyMessage="Không có giao dịch Ví hội viên nào khớp bộ lọc."
                />
                <ReportPaginationBar
                  page={realTxns.page}
                  totalPages={realTxns.totalPages}
                  total={realTxns.total}
                  onPageChange={onRealPageChange}
                />
              </>
            )}
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gift className="w-4 h-4 text-teal-800 shrink-0" />
            <h3 className="text-sm font-black text-slate-900">
              Tra Cứu Biến Động Tiền Khuyến Mãi ({(bonusTxns.total || 0).toLocaleString('vi-VN')}{' '}
              giao dịch)
            </h3>
          </div>

          <button
            type="button"
            aria-expanded={showBonus}
            aria-label={
              showBonus
                ? 'Thu gọn biến động tiền khuyến mãi'
                : 'Mở tra cứu biến động tiền khuyến mãi'
            }
            onClick={() => setShowBonus((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>{showBonus ? 'Thu gọn sổ khuyến mãi' : 'Xem biến động tiền khuyến mãi'}</span>
            {showBonus ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showBonus && (
          <div className="p-5 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl overflow-hidden text-xs">
              <div className="p-3.5">
                <span className="font-bold text-slate-700 block">Đã tặng khuyến mãi</span>
                <strong className="tabular-nums text-sm text-teal-800">
                  +{formatVnd(bonusSummary.totalBonusIssued)} ₫
                </strong>
              </div>
              <div className="p-3.5">
                <span className="font-bold text-slate-700 block">Thu hồi khuyến mãi tặng nhầm</span>
                <strong className="tabular-nums text-sm text-rose-700">
                  -{formatVnd(bonusSummary.totalBonusRevoked)} ₫
                </strong>
              </div>
              <div className="p-3.5 bg-slate-50">
                <span className="font-bold text-slate-700 block">Khuyến mãi thực tặng</span>
                <strong className="tabular-nums text-sm text-slate-900">
                  {formatSignedVnd(bonusSummary.netBonusChange)} ₫
                </strong>
              </div>
            </div>

            <LedgerFilterBar
              idPrefix="tier3-bonus"
              movementType={bonusMovementType}
              options={BONUS_MOVEMENT_OPTIONS}
              searchKeyword={bonusSearchKeyword}
              onChangeMovementType={onChangeBonusMovementType}
              onChangeSearch={onChangeBonusSearch}
            />

            {loading && !bonusWallet ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-600">
                <Loader2 className="w-4 h-4 text-emerald-700 animate-spin" />
                <span>Đang tải biến động tiền khuyến mãi...</span>
              </div>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
