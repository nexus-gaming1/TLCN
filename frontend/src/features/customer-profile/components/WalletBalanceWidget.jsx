import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, PlusCircle, Receipt } from 'lucide-react';
import TopUpModal from './TopUpModal';
/**
 * WalletBalanceWidget Component
 * Renders Customer Wallet Balance, Bonus Balance, Rewards Points, and Quick Action Buttons
 */
export default function WalletBalanceWidget({ balances, memberId  }) {
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState(false);  //state quản lý Modal

  const formatVnd = (amount) => {
    const val = amount !== undefined && amount !== null && !Number.isNaN(Number(amount)) ? Math.round(Number(amount)) : 0;
    return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(val) + ' đ';
  };

  const realBalanceStr = formatVnd(balances?.real_balance);
  const points = balances?.points !== undefined && balances?.points !== null && !Number.isNaN(Number(balances.points)) ? Number(balances.points) : 0;
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-900">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center text-cyan-600 bg-cyan-50 border border-cyan-100 shadow-xs">
            <Wallet className="w-4.5 h-4.5" />
          </div>
          <span className="text-sm font-extrabold uppercase tracking-tight font-sans text-slate-900">
            Ví Điện Tử &amp; Số Dư
          </span>
        </div>
      </div>

      {/* Main Available Balance Box */}
      <div className="p-4 bg-gradient-to-br from-cyan-50/80 via-slate-50 to-blue-50/40 rounded-xl border border-cyan-200/60 flex flex-col gap-1">
        <span className="text-[11px] text-slate-500 uppercase tracking-wider font-bold">Số Dư Khả Dụng</span>
        <div className="flex items-baseline gap-1.5">
          <span className="text-3xl text-slate-900 font-extrabold tracking-tight font-mono">
            {realBalanceStr}
          </span>
        </div>
      </div>

      {/* Reward Points Box */}
      <div className="p-3.5 bg-amber-50/80 rounded-xl border border-amber-200/70 flex items-center justify-between">
        <span className="text-[11px] text-amber-700 font-bold uppercase tracking-wider">Điểm Thưởng</span>
        <span className="text-base font-extrabold text-amber-600 font-mono">
          {points.toLocaleString('vi-VN')} Pts
        </span>
      </div>

      {/* Bottom Action Buttons */}
      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={() => setIsTopUpModalOpen(true)}
          className="w-full h-10 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>+ Nạp Giờ Chơi</span>
        </button>

        <Link
          to="/customer/wallet-history"
          className="w-full h-9 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
        >
          <Receipt className="w-3.5 h-3.5 text-cyan-600" />
          <span>Xem lịch sử ví</span>
        </Link>
      </div>

      {/* TopUp Modal */}
      <TopUpModal
        isOpen={isTopUpModalOpen}
        onClose={() => setIsTopUpModalOpen(false)}
        memberId={memberId}
      />
    </div>
  );
}

