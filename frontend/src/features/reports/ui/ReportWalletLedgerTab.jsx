import { Wallet, Gift, Loader2 } from 'lucide-react';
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
  { id: 'REAL', label: 'Chỉ Ví Real' },
  { id: 'BONUS', label: 'Chỉ Ví Bonus' }
];

const WALLET_CREDIT_CATEGORIES = new Set(['MEMBER_TOPUP', 'REFUND', 'BONUS_TOPUP']);

function isWalletCredit(tx) {
  if (WALLET_CREDIT_CATEGORIES.has(tx.category)) return true;
  return tx.category === 'OTHER' && tx.type === 'INCOME';
}

function WalletTableBody({ rows = [], emptyMessage }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-400 text-center py-6">{emptyMessage}</p>;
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
            <th className="py-2.5 px-3 text-right">Số Tiền (Ví HV)</th>
            <th className="py-2.5 px-3">Lý Do / Ghi Chú</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const meta = getCategoryMeta(tx.category);
            const isCredit = isWalletCredit(tx);
            const amountColor = isCredit ? 'text-emerald-700' : 'text-rose-600';
            const signPrefix = isCredit ? '+' : '-';
            return (
              <tr key={tx.transactionId} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-800">{tx.txnCode}</div>
                  <div className="font-mono text-[10px] text-slate-400">
                    {formatDateTimeVN(tx.createdAt)}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-700 font-semibold">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-800">{tx.memberName}</div>
                  {tx.username && (
                    <div className="font-mono text-[10px] text-slate-400">@{tx.username}</div>
                  )}
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-700">{tx.staffName}</td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountColor}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 text-slate-600 max-w-[280px]">
                  <div className="font-medium text-slate-800">{tx.notes || '—'}</div>
                  {tx.description && (
                    <div className="text-[10px] text-slate-400 truncate" title={tx.description}>
                      {tx.description}
                    </div>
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

function WalletTransactionsTable({ rows = [], emptyMessage, onPageChange, pageInfo }) {
  return (
    <>
      <WalletTableBody rows={rows} emptyMessage={emptyMessage} />
      <ReportPaginationBar
        page={pageInfo.page}
        totalPages={pageInfo.totalPages}
        total={pageInfo.total}
        onPageChange={onPageChange}
      />
    </>
  );
}

export default function ReportWalletLedgerTab({
  wallets,
  loading,
  walletType,
  onChangeWalletType,
  onRealPageChange,
  onBonusPageChange
}) {
  if (loading && !wallets) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-500 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tải sổ quỹ Ví Real &amp; Ví Bonus...</span>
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
  const netFlowColor = netFlow < 0 ? 'text-rose-600' : 'text-emerald-700';

  return (
    <div className="space-y-6">
      {/* Thanh chuyển đổi chế độ xem sổ ví */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-2xl border border-slate-200/90 shadow-2xs">
        <span className="text-xs font-extrabold text-slate-700">Chế độ hiển thị sổ quỹ:</span>
        <div className="flex items-center gap-1.5">
          {WALLET_VIEW_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeWalletType(mode.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                walletType === mode.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Khối 1: Sổ Ví Real */}
      {showReal && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Wallet className="w-4 h-4 text-sky-600" />
              <h3 className="text-sm font-black text-slate-900">1. Sổ Quỹ Ví Real (Số dư tiền thật hội viên)</h3>
            </div>
            <span className="text-[11px] font-medium text-slate-500">
              Biến động ròng tính theo góc nhìn số dư ví hội viên
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Nạp Vào Ví</span>
              <strong className="font-mono text-sm text-sky-700">+{formatVnd(realSummary.totalTopup)} ₫</strong>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Hoàn Về Ví</span>
              <strong className="font-mono text-sm text-emerald-700">+{formatVnd(realSummary.totalWalletRefund)} ₫</strong>
            </div>
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Chi Tiêu Từ Ví</span>
              <strong className="font-mono text-sm text-amber-700">-{formatVnd(realSummary.totalWalletSpent)} ₫</strong>
            </div>
            <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Rút &amp; Thu Hồi Ví</span>
              <strong className="font-mono text-sm text-rose-600">
                -{formatVnd((realSummary.totalWithdraw || 0) + (realSummary.totalWalletReversal || 0))} ₫
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 lg:col-span-1">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Biến Động Ròng Ví</span>
              <strong className={`font-mono text-sm ${netFlowColor}`}>
                {formatSignedVnd(netFlow)} ₫
              </strong>
            </div>
          </div>

          <WalletTransactionsTable
            rows={realTxns.rows}
            pageInfo={realTxns}
            emptyMessage="Không có biến động Ví Real nào trong kỳ lọc."
            onPageChange={onRealPageChange}
          />
        </div>
      )}

      {/* Khối 2: Sổ Ví Bonus */}
      {showBonus && (
        <div className="bg-white p-5 rounded-2xl border border-purple-200/90 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 pb-3">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-purple-600" />
              <h3 className="text-sm font-black text-slate-900">2. Sổ Quỹ Ví Bonus (Tiền khuyến mãi / miễn phí)</h3>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-extrabold border border-purple-200">
              KHÔNG tính vào doanh thu
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Tổng Bonus Đã Tặng</span>
              <strong className="font-mono text-sm text-purple-700">
                +{formatVnd(bonusSummary.totalBonusIssued)} ₫ ({bonusSummary.issuedCount || 0} lượt)
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-fuchsia-50/70 border border-fuchsia-100">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Tổng Bonus Thu Hồi</span>
              <strong className="font-mono text-sm text-fuchsia-700">
                -{formatVnd(bonusSummary.totalBonusRevoked)} ₫ ({bonusSummary.revokedCount || 0} lượt)
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Biến Động Ròng Bonus</span>
              <strong className="font-mono text-sm text-slate-900">
                {formatSignedVnd(bonusSummary.netBonusChange)} ₫
              </strong>
            </div>
          </div>

          <WalletTransactionsTable
            rows={bonusTxns.rows}
            pageInfo={bonusTxns}
            emptyMessage="Không có giao dịch Ví Bonus nào trong kỳ lọc."
            onPageChange={onBonusPageChange}
          />
        </div>
      )}
    </div>
  );
}