import { Receipt, CheckCircle2, Clock, RotateCcw } from 'lucide-react';

/**
 * TransactionKpiCards
 * Hiển thị 4 thẻ trạng thái vận hành của Sổ cái giao dịch theo bộ lọc hiện tại
 */
const RANGE_SCOPE_MAP = {
  today: 'Phạm vi: Hôm nay',
  '7days': 'Phạm vi: 7 ngày qua',
  '30days': 'Phạm vi: Tháng này',
  all: 'Theo bộ lọc hiện tại'
};

const SKELETON_ITEMS = [1, 2, 3, 4];

function toSafeCount(value) {
  return Number(value) || 0;
}

function resolveScopeLabel(metrics, dateRange) {
  const activeRange = metrics?.dateRange || dateRange || 'all';
  return RANGE_SCOPE_MAP[activeRange] || RANGE_SCOPE_MAP.all;
}

function resolveSuccessRate(metrics, totalTxnCount) {
  if (totalTxnCount <= 0) return 0;
  return Number(metrics?.successRate ?? 0);
}

function buildOperationalCards(metrics, dateRange) {
  const totalTxnCount = toSafeCount(metrics?.totalTxnCount);
  const successCount = toSafeCount(metrics?.successCount);
  const pendingCount = toSafeCount(metrics?.pendingCount);
  const refundedCount = toSafeCount(metrics?.refundedCount);
  const failedCount = toSafeCount(metrics?.failedCount);
  const issueCount = refundedCount + failedCount;
  const successRate = resolveSuccessRate(metrics, totalTxnCount);
  const pendingNote = pendingCount > 0 ? 'Cần đối soát / xác nhận' : 'Không có giao dịch chờ soát';

  return [
    {
      id: 'total',
      label: 'Tổng giao dịch',
      value: totalTxnCount.toLocaleString('vi-VN'),
      unit: 'bút toán',
      icon: Receipt,
      iconWrap: 'bg-sky-50 text-sky-600 border-sky-100',
      subLabel: resolveScopeLabel(metrics, dateRange),
      subTextColor: 'text-slate-500',
      barPercent: null
    },
    {
      id: 'completed',
      label: 'Thành công',
      value: successCount.toLocaleString('vi-VN'),
      unit: 'giao dịch',
      icon: CheckCircle2,
      iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-100',
      subLabel: `${successRate}% tỷ lệ thành công`,
      subTextColor: 'text-emerald-700',
      barPercent: Math.min(Math.max(successRate, 0), 100)
    },
    {
      id: 'pending',
      label: 'Đang chờ xử lý',
      value: pendingCount.toLocaleString('vi-VN'),
      unit: 'giao dịch',
      icon: Clock,
      iconWrap: 'bg-amber-50 text-amber-600 border-amber-100',
      subLabel: pendingNote,
      subTextColor: pendingCount > 0 ? 'text-amber-700' : 'text-slate-500',
      barPercent: null
    },
    {
      id: 'issues',
      label: 'Hoàn tiền / Thất bại',
      value: issueCount.toLocaleString('vi-VN'),
      unit: 'giao dịch',
      icon: RotateCcw,
      iconWrap: 'bg-rose-50 text-rose-600 border-rose-100',
      subLabel: `${refundedCount} hoàn tiền • ${failedCount} thất bại`,
      subTextColor: issueCount > 0 ? 'text-rose-700' : 'text-slate-500',
      barPercent: null
    }
  ];
}

function KpiSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {SKELETON_ITEMS.map((idx) => (
        <div
          key={idx}
          className="bg-white p-4 rounded-xl shadow-xs border border-slate-200/90 animate-pulse space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="h-3 w-28 bg-slate-200 rounded" />
              <div className="h-6 w-24 bg-slate-200 rounded" />
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-between">
            <div className="h-3 w-28 bg-slate-200 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TransactionKpiCards({ metrics, loading = false, dateRange = 'all' }) {
  if (loading && !metrics) {
    return <KpiSkeletonGrid />;
  }

  const cards = buildOperationalCards(metrics, dateRange);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="bg-white p-4 rounded-xl shadow-xs border border-slate-200/90 flex flex-col justify-between relative overflow-hidden hover:shadow-md transition-all"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 truncate">
                  {card.label}
                </span>
                <span className="flex items-baseline gap-1.5 text-xl sm:text-2xl font-black text-slate-900 mt-1 font-mono truncate">
                  {card.value}
                  <span className="text-xs font-sans font-semibold text-slate-400">{card.unit}</span>
                </span>
              </div>
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconWrap}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className={`text-xs font-semibold truncate ${card.subTextColor}`}>
                {card.subLabel}
              </span>
              {card.barPercent !== null && (
                <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden shrink-0">
                  <div
                    className="h-full rounded-full transition-all duration-500 bg-emerald-500"
                    style={{ width: `${card.barPercent}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
