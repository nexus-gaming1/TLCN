import {
  TrendingUp,
  Banknote,
  QrCode,
  Wallet,
  Utensils,
  Package,
  Monitor,
  RotateCcw,
  Loader2
} from 'lucide-react';
import RevenueChart from './RevenueChart';
import PaymentMethodChart from './PaymentMethodChart';
import TopMembersTable from './TopMembersTable';
import TopSellingItems from './TopSellingItems';
import {
  formatVnd,
  formatSignedVnd,
  formatShortDateVN,
  getComparisonBadge
} from './reportUiHelpers';

function KpiMetricCell({ title, valueText, badge, bullets = [], icon, iconClass, valueClass = 'text-slate-900' }) {
  return (
    <div className="p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">{title}</span>
          <span className={`text-xl font-black font-mono tracking-tight block ${valueClass}`}>
            {valueText}
          </span>
          {badge && (
            <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold border ${badge.className}`}>
              {badge.text}
            </span>
          )}
        </div>
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconClass}`}>
          {icon}
        </div>
      </div>

      {bullets.length > 0 && (
        <ul className="space-y-1 pt-2.5 border-t border-slate-100 text-xs text-slate-700 list-disc pl-4">
          {bullets.map((line) => (
            <li key={line.id} className="leading-relaxed">
              {line.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionModePanel({ sessionBreakdown }) {
  const local = sessionBreakdown?.local || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0, revenueSharePercent: 0 };
  const remote = sessionBreakdown?.remote || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0, revenueSharePercent: 0 };

  return (
    <div className="border-t border-slate-200">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900">
          Thống Kê Giờ Chơi Tại Quán Và Thuê Máy Từ Xa
        </h3>
        <span className="text-xs font-bold text-slate-700 font-mono">
          Tổng: {sessionBreakdown?.totalSessions || 0} phiên • {sessionBreakdown?.totalHours || 0} giờ
        </span>
      </div>

      {/* Lưới phẳng chia đường kẻ divide-x (không lồng card trong card) */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-sky-900">Chơi Trực Tiếp Tại Quán</span>
            <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold">
              {local.hoursSharePercent}% tổng giờ
            </span>
          </div>
          <p className="text-lg font-black font-mono text-slate-900">{formatVnd(local.revenue)} ₫</p>
          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
            <li>Số phiên chơi: <strong>{local.sessionCount}</strong> phiên</li>
            <li>Tổng thời lượng: <strong>{local.totalHours}</strong> giờ</li>
            <li>Tỷ trọng doanh thu giờ chơi: <strong>{local.revenueSharePercent}%</strong></li>
          </ul>
        </div>

        <div className="p-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-900">Thuê Máy Từ Xa</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {remote.hoursSharePercent}% tổng giờ
            </span>
          </div>
          <p className="text-lg font-black font-mono text-slate-900">{formatVnd(remote.revenue)} ₫</p>
          <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
            <li>Số phiên thuê từ xa: <strong>{remote.sessionCount}</strong> phiên</li>
            <li>Tổng thời lượng: <strong>{remote.totalHours}</strong> giờ</li>
            <li>Tỷ trọng doanh thu giờ chơi: <strong>{remote.revenueSharePercent}%</strong></li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function ChartLoadingBox() {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex items-center justify-center flex-1 min-h-[280px]">
      <Loader2 className="w-6 h-6 text-emerald-700 animate-spin" />
    </div>
  );
}

function formatPrevShortRange(comparison) {
  if (!comparison?.previousStartDate || !comparison?.previousEndDate) return 'Kỳ trước';
  const s = comparison.previousStartDate.slice(0, 5);
  const e = comparison.previousEndDate.slice(0, 5);
  return s === e ? `Kỳ trước ${s}` : `Kỳ trước ${s} - ${e}`;
}

export default function ReportOverviewTab({ overview, loading }) {
  const summary = overview?.summary || {};
  const comparison = overview?.comparison || {};
  const sessionBreakdown = overview?.sessionBreakdown || {};
  const chartData = overview?.chartData || [];
  const analytics = overview?.analytics || {
    paymentMethods: [],
    topItems: [],
    allItems: [],
    topMembers: [],
    allMembers: []
  };

  const prev = comparison.previous || {};
  const pct = comparison.changePercent || {};
  const prevLabel = formatPrevShortRange(comparison);

    const drawerValue = Number.parseFloat(summary.netCashInDrawer || 0);
  const drawerClass = drawerValue < 0 ? 'text-rose-700' : 'text-emerald-800';
  const vietqrValue = Number.parseFloat(summary.netVietqrFlow || 0);
  const vietqrClass = vietqrValue < 0 ? 'text-rose-700' : 'text-sky-800';
  const netCashFlowValue = Number.parseFloat(summary.netCashFlow || 0);
  const netCashFlowClass = netCashFlowValue < 0 ? 'text-rose-700' : 'text-slate-900';

  const chartRangeTitle = `${formatShortDateVN(summary.startDate)} - ${formatShortDateVN(summary.endDate)}`;

  return (
    <div className="space-y-6">
      {/* Phân khu 1: Tổng Hợp Dòng Tiền Thực Thu */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black text-slate-900">1. Tổng Hợp Dòng Tiền Thực Thu</h2>
          <span className="text-xs font-medium text-slate-700">
            Chỉ tính tiền thật thu trực tiếp, không cộng trùng khoản trừ từ số dư tài khoản
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <KpiMetricCell
            title="Tổng Thu Thực Tế"
            valueText={`${formatVnd(summary.cashInflow)} ₫`}
            badge={getComparisonBadge(summary.cashInflow, prev.cashInflow, pct.cashInflow)}
            icon={<TrendingUp className="w-5 h-5" />}
            iconClass="bg-emerald-50 text-emerald-700 border-emerald-200"
            bullets={[
              { id: 'topup', text: `Nạp tài khoản: ${formatVnd(summary.totalTopupRevenue)} ₫` },
              {
                id: 'direct',
                text: `Dịch vụ & Combo trực tiếp: ${formatVnd((summary.directServiceRevenue || 0) + (summary.directComboRevenue || 0))} ₫`
              },
              { id: 'prev', text: `${prevLabel}: ${formatVnd(prev.cashInflow)} ₫` }
            ]}
          />

          <KpiMetricCell
            title="Tiền Mặt Tại Quầy (Ròng)"
            valueText={`${formatSignedVnd(drawerValue)} ₫`}
            badge={getComparisonBadge(summary.netCashInDrawer, prev.netCashInDrawer, pct.netCashInDrawer)}
            valueClass={drawerClass}
            icon={<Banknote className="w-5 h-5" />}
            iconClass="bg-amber-50 text-amber-800 border-amber-200"
            bullets={[
              { id: 'c-in', text: `Thu tiền mặt: ${formatVnd(summary.cashCollected)} ₫` },
              { id: 'c-ref', text: `Hoàn tiền mặt: -${formatVnd(summary.cashRefundAmount)} ₫` },
              { id: 'c-wd', text: `Trừ tiền sửa sai (TM): -${formatVnd(summary.cashWithdrawAmount)} ₫` },
              { id: 'c-rev', text: `Thu hồi hoàn TM: +${formatVnd(summary.cashReversalAmount)} ₫` }
            ]}
          />

          <KpiMetricCell
            title="Chuyển Khoản VietQR Ròng"
            valueText={`${formatSignedVnd(vietqrValue)} ₫`}
            badge={getComparisonBadge(summary.netVietqrFlow, prev.netVietqrFlow, pct.netVietqrFlow)}
            valueClass={vietqrClass}
            icon={<QrCode className="w-5 h-5" />}
            iconClass="bg-sky-50 text-sky-800 border-sky-200"
            bullets={[
              { id: 'q-in', text: `Thu qua VietQR: ${formatVnd(summary.vietqrCollected)} ₫` },
              {
                id: 'q-out',
                text: `Hoàn & rút VietQR: -${formatVnd((summary.vietqrRefundAmount || 0) + (summary.vietqrWithdrawAmount || 0))} ₫`
              },
              { id: 'q-prev', text: `${prevLabel}: ${formatSignedVnd(prev.netVietqrFlow)} ₫` }
            ]}
          />

          <KpiMetricCell
            title="Thực Thu Ròng Toàn Kỳ"
            valueText={`${formatSignedVnd(netCashFlowValue)} ₫`}
            badge={getComparisonBadge(summary.netCashFlow, prev.netCashFlow, pct.netCashFlow)}
            valueClass={netCashFlowClass}
            icon={<Wallet className="w-5 h-5" />}
            iconClass="bg-slate-100 text-slate-800 border-slate-300"
            bullets={[
              {
                id: 'net-sum',
                text: `Tiền mặt ròng (${formatSignedVnd(drawerValue)} ₫) + VietQR ròng (${formatSignedVnd(vietqrValue)} ₫)`
              },
              { id: 'net-prev', text: `${prevLabel}: ${formatSignedVnd(prev.netCashFlow)} ₫` }
            ]}
          />
        </div>
      </section>

      {/* Phân khu 2: Doanh Thu Tiêu Dùng Và Giờ Chơi Phòng Máy */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-black text-slate-900">
            2. Doanh Thu Tiêu Dùng Và Giờ Chơi Phòng Máy
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <KpiMetricCell
            title="Doanh Thu Dịch Vụ Thực Tế"
            valueText={`${formatVnd(summary.netServiceRevenue)} ₫`}
            badge={getComparisonBadge(summary.netServiceRevenue, prev.netServiceRevenue, pct.netServiceRevenue)}
            valueClass="text-emerald-800"
            icon={<Utensils className="w-5 h-5" />}
            iconClass="bg-amber-50 text-amber-800 border-amber-200"
            bullets={[
              { id: 's-gross', text: `Doanh số bán gộp: ${formatVnd(summary.totalServiceSales)} ₫` },
              {
                id: 's-split',
                text: `Trực tiếp ${formatVnd(summary.directServiceRevenue)} ₫ • Tài khoản ${formatVnd(summary.walletServiceRevenue)} ₫`
              },
              { id: 's-prev', text: `${prevLabel}: ${formatVnd(prev.netServiceRevenue)} ₫` }
            ]}
          />

          <KpiMetricCell
            title="Tổng Doanh Số Gói Combo"
            valueText={`${formatVnd(summary.totalComboSales)} ₫`}
            badge={getComparisonBadge(summary.totalComboSales, prev.totalComboSales, pct.totalComboSales)}
            valueClass="text-indigo-800"
            icon={<Package className="w-5 h-5" />}
            iconClass="bg-indigo-50 text-indigo-800 border-indigo-200"
            bullets={[
              { id: 'cb-dir', text: `Thu trực tiếp: ${formatVnd(summary.directComboRevenue)} ₫` },
              { id: 'cb-wal', text: `Trừ số dư tài khoản: ${formatVnd(summary.walletComboRevenue)} ₫` },
              { id: 'cb-prev', text: `${prevLabel}: ${formatVnd(prev.totalComboSales)} ₫` }
            ]}
          />

          <KpiMetricCell
            title="Doanh Thu Giờ Chơi Phòng Máy"
            valueText={`${formatVnd(sessionBreakdown.totalRevenue)} ₫`}
            valueClass="text-sky-800"
            icon={<Monitor className="w-5 h-5" />}
            iconClass="bg-sky-50 text-sky-800 border-sky-200"
            bullets={[
              { id: 'ss-cnt', text: `Tổng số phiên: ${sessionBreakdown.totalSessions || 0} phiên` },
              { id: 'ss-hrs', text: `Tổng thời lượng: ${sessionBreakdown.totalHours || 0} giờ` }
            ]}
          />

          <KpiMetricCell
            title="Hoàn Tiền Thực Tế Toàn Kỳ"
            valueText={`-${formatVnd(summary.netRefundAmount)} ₫`}
            badge={getComparisonBadge(summary.netRefundAmount, prev.netRefundAmount, pct.netRefundAmount)}
            valueClass="text-rose-700"
            icon={<RotateCcw className="w-5 h-5" />}
            iconClass="bg-rose-50 text-rose-700 border-rose-200"
            bullets={[
              { id: 'rf-gross', text: `Hoàn gộp: ${formatVnd(summary.grossRefundAmount)} ₫ (${summary.refundCount || 0} lượt)` },
              { id: 'rf-rev', text: `Đã hủy hoàn: ${formatVnd(summary.refundReversalAmount)} ₫` },
              { id: 'rf-prev', text: `${prevLabel}: ${formatVnd(prev.netRefundAmount)} ₫` }
            ]}
          />
        </div>

        <SessionModePanel sessionBreakdown={sessionBreakdown} />
      </section>

      {/* Biểu đồ Doanh Thu Tiền Thật Theo Ngày */}
      <section className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-col">
        <div className="border-b border-slate-200 pb-3">
          <h2 className="text-sm font-black text-slate-900 tracking-tight">
            Doanh Thu Tiền Thật Theo Ngày ({chartRangeTitle})
          </h2>
        </div>

        {loading ? (
          <div className="w-full h-80 flex flex-col items-center justify-center gap-2 text-slate-600">
            <Loader2 className="w-8 h-8 text-emerald-700 animate-spin" />
            <span className="font-mono text-xs">Đang tổng hợp dữ liệu biểu đồ...</span>
          </div>
        ) : (
          <RevenueChart data={chartData} />
        )}
      </section>

      {/* 3 cột phân tích: Phương thức thanh toán | Top Hội Viên | Mặt Hàng Bán Chạy */}
      <section className="space-y-3">
        <h2 className="text-sm font-black text-slate-900">Phân Tích Cơ Cấu Và Xếp Hạng Trong Kỳ</h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          <div className="flex flex-col">
            {loading ? <ChartLoadingBox /> : <PaymentMethodChart data={analytics.paymentMethods} />}
          </div>
          <div className="flex flex-col">
            {loading ? (
              <ChartLoadingBox />
            ) : (
              <TopMembersTable
                data={analytics.topMembers}
                allMembers={analytics.allMembers || analytics.topMembers}
              />
            )}
          </div>
          <div className="flex flex-col">
            {loading ? (
              <ChartLoadingBox />
            ) : (
              <TopSellingItems
                data={analytics.topItems}
                allItems={analytics.allItems || analytics.topItems}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}