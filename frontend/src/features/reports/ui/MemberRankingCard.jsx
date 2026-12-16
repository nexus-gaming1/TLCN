import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Trophy, AlertCircle, X, Search } from 'lucide-react';
import { formatVnd } from './reportUiHelpers';

function RankBadge({ rank }) {
  if (rank === 1) {
    return (
      <div className="w-7 h-7 rounded-xl bg-amber-200 text-amber-950 flex items-center justify-center font-black text-xs border border-amber-400 shrink-0">
        <Crown className="w-4 h-4 fill-amber-950" />
      </div>
    );
  }
  if (rank === 2) {
    return (
      <div className="w-7 h-7 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center font-black text-xs border border-slate-300 shrink-0">
        2
      </div>
    );
  }
  if (rank === 3) {
    return (
      <div className="w-7 h-7 rounded-xl bg-orange-100 text-orange-900 flex items-center justify-center font-black text-xs border border-orange-300 shrink-0">
        3
      </div>
    );
  }
  return (
    <div className="w-7 h-7 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-xs border border-slate-200 shrink-0">
      {rank}
    </div>
  );
}

function getMemberKey(member) {
  if (member.memberId) return `member-${member.memberId}`;
  return `member-${member.username || 'unknown'}-${member.name || 'noname'}`;
}

function getGoodsComboSpend(member) {
  const raw =
    Number(member.serviceSpend || 0) +
    Number(member.comboSpend || 0) -
    Number(member.netRefundDeducted || 0);
  return Math.max(0, raw);
}

function MemberMetricColumn({ member, mode }) {
  if (mode === 'SPEND') {
    const goodsCombo = getGoodsComboSpend(member);
    const session = Number(member.sessionSpend || 0);
    return (
      <div className="flex flex-col items-end shrink-0 pl-3 text-right">
        <span className="font-mono font-black text-xs text-indigo-800">
          {formatVnd(member.totalSpend)} ₫
        </span>
        <span className="text-xs text-slate-600 font-medium">
          Hàng hóa &amp; Combo: {formatVnd(goodsCombo)} ₫ • Giờ chơi: {formatVnd(session)} ₫
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end shrink-0 pl-3 text-right">
      <span className="font-mono font-black text-xs text-emerald-800">
        {formatVnd(member.totalTopup)} ₫
      </span>
      <span className="text-xs text-slate-600 font-medium">Tổng nạp Ví hội viên</span>
    </div>
  );
}

function MemberRankingModal({ isOpen, mode, fullList, onClose }) {
  const [searchKeyword, setSearchKeyword] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    setSearchKeyword('');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredMembers = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    if (!q) return fullList;
    return fullList.filter(
      (m) =>
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.username || '').toLowerCase().includes(q)
    );
  }, [fullList, searchKeyword]);

  const grandTotal = useMemo(
    () =>
      fullList.reduce(
        (sum, m) => sum + Number(mode === 'SPEND' ? m.totalSpend || 0 : m.totalTopup || 0),
        0
      ),
    [fullList, mode]
  );

  if (!isOpen) return null;

  const isSpend = mode === 'SPEND';
  const modalTitle = isSpend
    ? 'Bảng Xếp Hạng Hội Viên Chi Tiêu Thực Tế'
    : 'Bảng Xếp Hạng Hội Viên Nạp Tiền';
  const summaryLabel = isSpend ? 'Tổng chi tiêu:' : 'Tổng nạp:';

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-ranking-modal-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng bảng xếp hạng hội viên"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h3 id="member-ranking-modal-title" className="text-base font-black text-slate-900">
                {modalTitle}
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                {fullList.length} hội viên — {summaryLabel}{' '}
                <span className="font-mono font-extrabold text-emerald-800">
                  {formatVnd(grandTotal)} ₫
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50">
          <label htmlFor="member-ranking-search" className="sr-only">
            Tìm kiếm hội viên theo họ tên hoặc tên đăng nhập
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="member-ranking-search"
              type="text"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="Tìm theo họ tên hoặc @username hội viên..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-600/30 focus:border-amber-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-slate-100">
          {filteredMembers.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-600 font-medium">
              Không tìm thấy hội viên nào khớp từ khóa &quot;{searchKeyword}&quot;.
            </div>
          ) : (
            filteredMembers.map((m) => {
              const originalRank = fullList.findIndex((item) => getMemberKey(item) === getMemberKey(m)) + 1;
              return (
                <div key={getMemberKey(m)} className="flex items-center justify-between py-3 gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <RankBadge rank={originalRank || 1} />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {m.name || 'Hội viên không tên'}
                      </span>
                      <span className="font-mono text-xs text-slate-600 truncate">
                        @{m.username || `id-${m.memberId}`}
                      </span>
                    </div>
                  </div>
                  <MemberMetricColumn member={m} mode={mode} />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function MemberRankingCard({
  topMembers = [],
  allMembers = [],
  topSpendingMembers = [],
  allSpendingMembers = []
}) {
  const [mode, setMode] = useState('TOPUP');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const isSpend = mode === 'SPEND';
  const activeTopList = isSpend ? topSpendingMembers : topMembers;
  const activeFullList = useMemo(() => {
    const candidate = isSpend ? allSpendingMembers : allMembers;
    if (Array.isArray(candidate) && candidate.length > 0) return candidate;
    return Array.isArray(activeTopList) ? activeTopList : [];
  }, [isSpend, allSpendingMembers, allMembers, activeTopList]);

  const emptyText = isSpend
    ? 'Chưa phát sinh chi tiêu Hàng hóa, Combo hoặc Giờ chơi trong kỳ thống kê này.'
    : 'Không phát sinh giao dịch nạp Ví hội viên trong kỳ thống kê này.';

  return (
    <>
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col h-full">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
              <Trophy className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 leading-tight truncate">
                Xếp Hạng Hội Viên
              </h3>
              <p className="text-xs text-slate-600 font-medium truncate">
                {isSpend ? 'Chi tiêu Hàng hóa, Combo và Giờ chơi' : 'Khách nạp Ví hội viên nhiều nhất kỳ'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200 text-xs">
              <button
                type="button"
                aria-pressed={!isSpend}
                onClick={() => setMode('TOPUP')}
                className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                  !isSpend ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Top Nạp Tiền
              </button>
              <button
                type="button"
                aria-pressed={isSpend}
                onClick={() => setMode('SPEND')}
                className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                  isSpend ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                Top Chi Tiêu
              </button>
            </div>

            {activeFullList.length > 0 && (
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                aria-label="Mở bảng xếp hạng đầy đủ hội viên"
                className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs border border-amber-300 transition-colors cursor-pointer shrink-0"
              >
                Xem tất cả ({activeFullList.length})
              </button>
            )}
          </div>
        </div>

        {activeTopList.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-8 text-center gap-2">
            <AlertCircle className="w-7 h-7 text-slate-600" />
            <p className="text-xs font-bold text-slate-800">Chưa có dữ liệu hội viên</p>
            <p className="text-xs text-slate-600">{emptyText}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activeTopList.map((m, idx) => (
              <div
                key={getMemberKey(m)}
                className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0 gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <RankBadge rank={idx + 1} />
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-extrabold text-slate-900 truncate">
                      {m.name || 'Hội viên không tên'}
                    </span>
                    <span className="font-mono text-xs text-slate-600 truncate">
                      @{m.username || `id-${m.memberId}`}
                    </span>
                  </div>
                </div>
                <MemberMetricColumn member={m} mode={mode} />
              </div>
            ))}
          </div>
        )}
      </div>

      <MemberRankingModal
        isOpen={isModalOpen}
        mode={mode}
        fullList={activeFullList}
        onClose={() => setIsModalOpen(false)}
      />
    </>
  );
}