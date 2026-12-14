import { Monitor, Loader2 } from 'lucide-react';
import RevenueChart from './RevenueChart';
import PaymentMethodChart from './PaymentMethodChart';
import { formatVnd, formatShortDateVN } from './reportUiHelpers';

function SessionComparisonBlock({ sessionBreakdown }) {
  const local = sessionBreakdown?.local || {
    sessionCount: 0,
    totalHours: 0,
    hoursSharePercent: 0,
    revenue: 0,
    revenueSharePercent: 0
  };
  const remote = sessionBreakdown?.remote || {
    sessionCount: 0,
    totalHours: 0,
    hoursSharePercent: 0,
    revenue: 0,
    revenueSharePercent: 0
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4 text-sky-800 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            So Sánh Hoạt Động Phòng Máy (Tại Quán Và Thuê Máy Từ Xa)
          </h3>
        </div>
        <span className="text-xs font-bold text-slate-700 font-mono">
          Tổng: {sessionBreakdown?.totalSessions || 0} phiên • {sessionBreakdown?.totalHours || 0} giờ •{' '}
          {formatVnd(sessionBreakdown?.totalRevenue)} ₫
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-sky-900">Chơi Trực Tiếp Tại Quán (LOCAL)</span>
            <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold">
              {local.hoursSharePercent}% tổng giờ
            </span>
          </div>
          <p className="text-lg font-black font-mono text-slate-900">{formatVnd(local.revenue)} ₫</p>
          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
            <li>
              Số phiên chơi: <strong className="font-mono">{local.sessionCount}</strong> phiên
            </li>
            <li>
              Tổng giờ chơi: <strong className="font-mono">{local.totalHours}</strong> giờ
            </li>
            <li>
              Tỷ trọng doanh thu giờ chơi: <strong className="font-mono">{local.revenueSharePercent}%</strong>
            </li>
          </ul>
        </div>

        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-900">Thuê Máy Từ Xa (REMOTE)</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {remote.hoursSharePercent}% tổng giờ
            </span>
          </div>
          <p className="text-lg font-black font-mono text-slate-900">{formatVnd(remote.revenue)} ₫</p>
          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
            <li>
              Số phiên thuê từ xa: <strong className="font-mono">{remote.sessionCount}</strong> phiên
            </li>
            <li>
              Tổng giờ chơi: <strong className="font-mono">{remote.totalHours}</strong> giờ
            </li>
            <li>
              Tỷ trọng doanh thu giờ chơi: <strong className="font-mono">{remote.revenueSharePercent}%</strong>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default function ReportTier2Trends({ overview, loading }) {
  const summary = overview?.summary || {};
  const chartData = overview?.chartData || [];
  const chartGranularity = overview?.chartGranularity || 'daily';
  const paymentMethods = overview?.analytics?.paymentMethods || [];
  const sessionBreakdown = overview?.sessionBreakdown || {};

  const startShort = formatShortDateVN(summary.startDate);
  const endShort = formatShortDateVN(summary.endDate);
  const rangeLabel = startShort === endShort ? startShort : `${startShort} - ${endShort}`;
  const chartHeading =
    chartGranularity === 'hourly'
      ? `Xu Hướng Doanh Thu Theo Khung Giờ (${rangeLabel})`
      : `Xu Hướng Doanh Thu Theo Ngày (${rangeLabel})`;

  return (
    <section id="tier-2" className="scroll-mt-32 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 2 — Xu Hướng Và So Sánh Hoạt Động
        </h2>
        <span className="text-xs font-medium text-slate-600">
          {chartGranularity === 'hourly'
            ? 'Tự động chia 6 khung giờ Việt Nam khi lọc 1 ngày'
            : 'Hiển thị xu hướng tiền thật theo từng ngày trong kỳ'}
        </span>
      </div>

      {/* Khối trên: Trái ~65% (8/12) Biểu đồ Xu Hướng | Phải ~35% (4/12) Biểu đồ Kênh Thu */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col">
          <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900">{chartHeading}</h3>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
              {chartGranularity === 'hourly' ? '6 khung giờ' : `${chartData.length} ngày`}
            </span>
          </div>

          {loading && !overview ? (
            <div className="w-full h-80 flex flex-col items-center justify-center gap-2 text-slate-600">
              <Loader2 className="w-7 h-7 text-emerald-700 animate-spin" />
              <span className="font-mono text-xs">Đang tổng hợp biểu đồ xu hướng...</span>
            </div>
          ) : (
            <RevenueChart data={chartData} granularity={chartGranularity} />
          )}
        </div>

        <div className="xl:col-span-4 flex flex-col">
          {loading && !overview ? (
            <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-center flex-1 min-h-[280px]">
              <Loader2 className="w-6 h-6 text-emerald-700 animate-spin" />
            </div>
          ) : (
            <PaymentMethodChart data={paymentMethods} />
          )}
        </div>
      </div>

      {/* Khối dưới: So sánh phòng máy LOCAL vs REMOTE */}
      <SessionComparisonBlock sessionBreakdown={sessionBreakdown} />
    </section>
  );
}