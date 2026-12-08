import {
  TrendingUp,
  Wallet,
  Utensils,
  RotateCcw,
  ShieldCheck,
  Gift,
  BellRing,
  Loader2,
  Gamepad2
} from 'lucide-react';
import RevenueChart from './RevenueChart';
import PaymentMethodChart from './PaymentMethodChart';
import TopMembersTable from './TopMembersTable';
import TopSellingItems from './TopSellingItems';
import { formatVnd, formatSignedVnd } from './reportUiHelpers';

function KpiCard({ title, valueText, subtitle, icon, accentClass, valueClass = 'text-slate-900' }) {
  return (
    <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200/90 flex flex-col justify-between gap-3 hover:shadow-md transition-all">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            {title}
          </span>
          <span className={`text-xl font-black mt-1 font-mono tracking-tight block ${valueClass}`}>
            {valueText}
          </span>
        </div>
        <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center shrink-0 ${accentClass}`}>
          {icon}
        </div>
      </div>
      <p className="text-[11px] text-slate-500 font-medium pt-2 border-t border-slate-100">
        {subtitle}
      </p>
    </div>
  );
}

function ChartLoadingBox({ heightClass = 'min-h-[280px]' }) {
  return (
    <div className={`bg-white p-6 rounded-2xl shadow-xs border border-slate-200/90 flex items-center justify-center flex-1 ${heightClass}`}>
      <Loader2 className="w-6 h-6 text-emerald-600 animate-spin" />
    </div>
  );
}

export default function ReportOverviewTab({ overview, loading, onNavigateTickets }) {
  const summary = overview?.summary || {};
  const chartData = overview?.chartData || [];
  const analytics = overview?.analytics || {
    paymentMethods: [],
    topItems: [],
    allItems: [],
    topMembers: [],
    allMembers: []
  };

  const netCashValue = Number.parseFloat(summary.netCashFlow || 0);
  const netCashClass = netCashValue < 0 ? 'text-rose-600' : 'text-emerald-700';

  return (
    <div className="space-y-6">
      {/* Khối 1: Hệ Thực thu Két sắt / VietQR (Chống tính trùng Ví) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Hệ 1 — Thực Thu Két Sắt &amp; VietQR (Chống tính trùng tiền Ví)</span>
          </h2>
          <span className="text-[11px] text-slate-500 font-medium">
            Nạp ví + F&amp;B/Combo trả trực tiếp (không cộng lại khoản khách trừ từ Ví)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title="Tổng Thực Thu (Cash Inflow)"
            valueText={`${formatVnd(summary.cashInflow)} ₫`}
            subtitle={`Nạp ví: ${formatVnd(summary.totalTopupRevenue)} ₫ • Trực tiếp F&B/Combo: ${formatVnd((summary.directServiceRevenue || 0) + (summary.directComboRevenue || 0))} ₫`}
            icon={<TrendingUp className="w-5 h-5" />}
            accentClass="bg-emerald-50 text-emerald-600 border-emerald-100"
          />
          <KpiCard
            title="Thực Tồn Dòng Tiền (Net Cash)"
            valueText={`${formatSignedVnd(netCashValue)} ₫`}
            subtitle={`Hoàn TM: -${formatVnd(summary.cashRefundAmount)} ₫ • Hủy hoàn TM: +${formatVnd(summary.cashReversalAmount)} ₫`}
            icon={<Wallet className="w-5 h-5" />}
            accentClass="bg-sky-50 text-sky-600 border-sky-100"
            valueClass={netCashClass}
          />
          <KpiCard
            title="Khách Rút Tiền Từ Ví"
            valueText={`-${formatVnd(summary.memberWithdrawAmount)} ₫`}
            subtitle="Tiền mặt chi trả khi hội viên rút số dư Ví Real"
            icon={<Gamepad2 className="w-5 h-5" />}
            accentClass="bg-orange-50 text-orange-600 border-orange-100"
            valueClass="text-orange-700"
          />
          <KpiCard
            title="Phiếu Hỗ Trợ Đang Mở"
            valueText={`${summary.pendingSupportRequests || 0} phiếu`}
            subtitle="Tổng hợp sự cố máy & khiếu nại F&B chờ nhân viên xử lý"
            icon={<BellRing className="w-5 h-5" />}
            accentClass="bg-amber-50 text-amber-600 border-amber-100"
            valueClass="text-amber-700"
          />
        </div>
      </section>

      {/* Khối 2: Hệ Doanh số Tiêu dùng Dịch vụ (Gồm cả thanh toán bằng Ví) */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-black uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
            <Utensils className="w-4 h-4" />
            <span>Hệ 2 — Doanh Số Tiêu Dùng Dịch Vụ (Bao gồm thanh toán qua Ví)</span>
          </h2>
          {onNavigateTickets && (
            <button
              type="button"
              onClick={onNavigateTickets}
              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 font-bold text-xs border border-amber-200 cursor-pointer transition-colors"
            >
              Mở xử lý phiếu hỗ trợ ➔
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            title="Tổng Doanh Số F&B"
            valueText={`${formatVnd(summary.totalServiceSales)} ₫`}
            subtitle={`Trực tiếp: ${formatVnd(summary.directServiceRevenue)} ₫ • Qua Ví: ${formatVnd(summary.walletServiceRevenue)} ₫`}
            icon={<Utensils className="w-5 h-5" />}
            accentClass="bg-amber-50 text-amber-600 border-amber-100"
            valueClass="text-amber-700"
          />
          <KpiCard
            title="Tổng Doanh Số Combo"
            valueText={`${formatVnd(summary.totalComboSales)} ₫`}
            subtitle={`Trực tiếp: ${formatVnd(summary.directComboRevenue)} ₫ • Qua Ví: ${formatVnd(summary.walletComboRevenue)} ₫`}
            icon={<Gamepad2 className="w-5 h-5" />}
            accentClass="bg-indigo-50 text-indigo-600 border-indigo-100"
            valueClass="text-indigo-700"
          />
          <KpiCard
            title="Hoàn Tiền Ròng Kỳ Này"
            valueText={`-${formatVnd(summary.netRefundAmount)} ₫`}
            subtitle={`Hoàn gộp: ${formatVnd(summary.grossRefundAmount)} ₫ (${summary.refundCount || 0} lượt) • Hủy hoàn: ${formatVnd(summary.refundReversalAmount)} ₫`}
            icon={<RotateCcw className="w-5 h-5" />}
            accentClass="bg-rose-50 text-rose-600 border-rose-100"
            valueClass="text-rose-600"
          />
          <KpiCard
            title="Doanh Thu F&B Sau Hoàn"
            valueText={`${formatVnd(summary.netServiceRevenue)} ₫`}
            subtitle="Bằng Tổng Doanh Số F&B trừ Hoàn Tiền Ròng trong kỳ"
            icon={<ShieldCheck className="w-5 h-5" />}
            accentClass="bg-emerald-50 text-emerald-600 border-emerald-100"
            valueClass="text-emerald-700"
          />
        </div>
      </section>

      {/* Ghi chú tham chiếu Ví Bonus (Loại trừ tuyệt đối khỏi doanh thu) */}
      <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-purple-800 font-bold">
          <Gift className="w-4 h-4 shrink-0 text-purple-600" />
          <span>Tham chiếu Ví Bonus (KHÔNG cộng vào Doanh Thu):</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
          <span className="text-purple-700 font-bold">
            Đã tặng: +{formatVnd(summary.bonusIssuedTotal)} ₫ ({summary.bonusIssuedCount || 0} lượt)
          </span>
          <span className="text-fuchsia-700 font-bold">
            Đã thu hồi: -{formatVnd(summary.bonusRevokedTotal)} ₫ ({summary.bonusRevokedCount || 0} lượt)
          </span>
        </div>
      </div>

      {/* Biểu đồ xu hướng doanh thu theo ngày */}
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200/90 flex flex-col">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-black text-slate-900 tracking-tight">
            Biểu Đồ Xu Hướng Thực Thu Theo Ngày ({summary.startDate || '—'} ➔ {summary.endDate || '—'})
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Gom nhóm theo múi giờ Việt Nam (Asia/Ho_Chi_Minh), tách rõ Nạp Giờ Chơi và Dịch Vụ F&amp;B thu trực tiếp
          </p>
        </div>
        {loading ? (
          <div className="w-full h-80 flex flex-col items-center justify-center gap-2 text-slate-400">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <span className="font-mono text-xs">Đang tổng hợp dữ liệu biểu đồ...</span>
          </div>
        ) : (
          <RevenueChart data={chartData} />
        )}
      </div>

      {/* 3 cột phân tích: Phương thức thanh toán | Top Hội Viên | Top Món F&B */}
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
    </div>
  );
}