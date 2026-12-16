import { Monitor, Utensils, Package, Loader2 } from 'lucide-react';
import RevenueChart from './RevenueChart';
import PaymentMethodChart from './PaymentMethodChart';
import GoodsComboPaymentChart from './GoodsComboPaymentChart';
import SessionHourlyChart from './SessionHourlyChart';
import { formatVnd, formatShortDateVN } from './reportUiHelpers';

function BusinessRevenueStrip({ summary, sessionBreakdown }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900">
          Tổng Hợp Doanh Thu Theo Mảng Kinh Doanh
        </h3>
        <span className="text-xs font-medium text-slate-600">
          Tính tổng giá trị tiêu dùng của khách (bao gồm thanh toán qua Ví hội viên, Tiền mặt và VietQR)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-bold text-slate-700 block">
              Doanh Thu Hàng Hóa Và Dịch Vụ Thực Tế
            </span>
            <p className="text-lg font-black font-mono text-emerald-800">
              {formatVnd(summary.netServiceRevenue)} ₫
            </p>
            <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-1">
              <li>Tổng giá trị hàng hóa &amp; dịch vụ bán ra: {formatVnd(summary.totalServiceSales)} ₫</li>
              <li>Trừ hoàn tiền sự cố thực tế: -{formatVnd(summary.netRefundAmount)} ₫</li>
            </ul>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
            <Utensils className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-bold text-slate-700 block">Doanh Số Gói Combo</span>
            <p className="text-lg font-black font-mono text-indigo-800">
              {formatVnd(summary.totalComboSales)} ₫
            </p>
            <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-1">
              <li>Thanh toán bằng Ví hội viên: {formatVnd(summary.walletComboRevenue)} ₫</li>
              <li>Thanh toán Tiền mặt hoặc VietQR: {formatVnd(summary.directComboRevenue)} ₫</li>
            </ul>
          </div>
          <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </div>
        </div>

        <div className="p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="text-xs font-bold text-slate-700 block">Doanh Thu Giờ Chơi Phòng Máy</span>
            <p className="text-lg font-black font-mono text-sky-800">
              {formatVnd(sessionBreakdown.totalRevenue)} ₫
            </p>
            <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-1">
              <li>Tổng số phiên sử dụng: {sessionBreakdown.totalSessions || 0} phiên</li>
              <li>Tổng thời lượng phòng máy: {sessionBreakdown.totalHours || 0} giờ</li>
            </ul>
          </div>
          <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
            <Monitor className="w-4 h-4" />
          </div>
        </div>
      </div>
    </div>
  );
}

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
            <li>Số phiên chơi: <strong className="font-mono">{local.sessionCount}</strong> phiên</li>
            <li>Tổng giờ chơi: <strong className="font-mono">{local.totalHours}</strong> giờ</li>
            <li>Tỷ trọng doanh thu giờ chơi: <strong className="font-mono">{local.revenueSharePercent}%</strong></li>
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
            <li>Số phiên thuê từ xa: <strong className="font-mono">{remote.sessionCount}</strong> phiên</li>
            <li>Tổng giờ chơi: <strong className="font-mono">{remote.totalHours}</strong> giờ</li>
            <li>Tỷ trọng doanh thu giờ chơi: <strong className="font-mono">{remote.revenueSharePercent}%</strong></li>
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
  const goodsComboPaymentMethods = overview?.analytics?.goodsComboPaymentMethods || [];
  const sessionBreakdown = overview?.sessionBreakdown || {};

  const startShort = formatShortDateVN(summary.startDate);
  const endShort = formatShortDateVN(summary.endDate);
  const rangeLabel = startShort === endShort ? startShort : `${startShort} - ${endShort}`;
  const chartHeading =
    chartGranularity === 'hourly'
      ? `Xu Hướng Dòng Tiền Thực Thu Theo Khung Giờ (${rangeLabel})`
      : `Xu Hướng Dòng Tiền Thực Thu Theo Ngày (${rangeLabel})`;
  const isInitialLoading = loading && !overview;

  return (
    <section id="tier-2" className="scroll-mt-32 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 2 — Xu Hướng Và Cơ Cấu Hoạt Động
        </h2>
        <span className="text-xs font-medium text-slate-600">
          {chartGranularity === 'hourly'
            ? 'Tự động chia 6 khung giờ Việt Nam khi lọc 1 ngày'
            : 'Hiển thị xu hướng tiền thật theo từng ngày trong kỳ'}
        </span>
      </div>

      <BusinessRevenueStrip summary={summary} sessionBreakdown={sessionBreakdown} />

      {/* Biểu đồ xu hướng trải rộng toàn chiều ngang */}
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col">
        <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900">{chartHeading}</h3>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
            {chartGranularity === 'hourly' ? '6 khung giờ' : `${chartData.length} ngày`}
          </span>
        </div>

        {isInitialLoading ? (
          <div className="w-full h-72 flex flex-col items-center justify-center gap-2 text-slate-600">
            <Loader2 className="w-7 h-7 text-emerald-700 animate-spin" />
            <span className="font-mono text-xs">Đang tổng hợp biểu đồ xu hướng...</span>
          </div>
        ) : (
          <RevenueChart data={chartData} granularity={chartGranularity} />
        )}
      </div>

      {/* 2 biểu đồ Donut đối xứng 50/50 */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        {isInitialLoading ? (
          <>
            <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-center min-h-[260px]">
              <Loader2 className="w-6 h-6 text-emerald-700 animate-spin" />
            </div>
            <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-center min-h-[260px]">
              <Loader2 className="w-6 h-6 text-indigo-700 animate-spin" />
            </div>
          </>
        ) : (
          <>
            <PaymentMethodChart data={paymentMethods} />
            <GoodsComboPaymentChart data={goodsComboPaymentMethods} />
          </>
        )}
      </div>

      <SessionComparisonBlock sessionBreakdown={sessionBreakdown} />
      <SessionHourlyChart data={sessionBreakdown?.hourlyBreakdown} loading={isInitialLoading} />
    </section>
  );
}