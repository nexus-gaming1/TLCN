import {
  TrendingUp,
  ArrowDownCircle,
  Banknote,
  Wallet,
  QrCode,
  Utensils,
  Gift,
  Loader2
} from 'lucide-react';
import { formatVnd, formatSignedVnd, getComparisonBadge } from './reportUiHelpers';

function KpiCell({ title, valueText, badge, bullets = [], icon, iconClass, valueClass = 'text-slate-900' }) {
  return (
    <div className="p-5 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-xs font-extrabold text-slate-700">{title}</h3>
          <p className={`text-xl font-black font-mono tracking-tight ${valueClass}`}>{valueText}</p>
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

export default function ReportTier1Financials({ overview, loading }) {
  if (loading && !overview) {
    return (
      <section
        id="tier-1"
        className="scroll-mt-32 bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs"
      >
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tổng hợp số liệu tài chính...</span>
      </section>
    );
  }

  const summary = overview?.summary || {};
  const comparison = overview?.comparison || {};
  const sessionBreakdown = overview?.sessionBreakdown || {};
  const prev = comparison.previous || {};
  const pct = comparison.changePercent || {};
  const cmpLabel = comparison.comparisonLabel || 'So với kỳ liền trước';

  const drawerVal = Number.parseFloat(summary.netCashInDrawer || 0);
  const vietqrVal = Number.parseFloat(summary.netVietqrFlow || 0);
  const netCashVal = Number.parseFloat(summary.netCashFlow || 0);
  const bonusNetVal = Number.parseFloat(summary.netBonusChange || 0);

  const drawerClass = drawerVal < 0 ? 'text-rose-700' : 'text-emerald-800';
  const netCashClass = netCashVal < 0 ? 'text-rose-700' : 'text-slate-900';
  const vietqrClass = vietqrVal < 0 ? 'text-rose-700' : 'text-sky-800';

  const directServiceAndCombo = (summary.directServiceRevenue || 0) + (summary.directComboRevenue || 0);
  const totalWithdraw = (summary.cashWithdrawAmount || 0) + (summary.vietqrWithdrawAmount || 0);
  const totalReversalReal = (summary.cashReversalAmount || 0) + (summary.vietqrReversalAmount || 0);
  const vietqrOut = (summary.vietqrRefundAmount || 0) + (summary.vietqrWithdrawAmount || 0);
  const totalConsumption =
    (summary.netServiceRevenue || 0) +
    (summary.totalComboSales || 0) +
    (sessionBreakdown.totalRevenue || 0);

  return (
    <section id="tier-1" className="scroll-mt-32 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 1 — Tổng Quát Và Chốt Số Liệu Tài Chính
        </h2>
        <span className="px-2.5 py-0.5 rounded-md bg-white border border-slate-300 text-xs font-bold text-slate-700">
          {cmpLabel}
        </span>
      </div>

      {/* Hàng 1: 4 thẻ KPI chính */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <KpiCell
          title="Tổng Tiền Thu Vào"
          valueText={`${formatVnd(summary.cashInflow)} ₫`}
          badge={getComparisonBadge(summary.cashInflow, prev.cashInflow, pct.cashInflow)}
          icon={<TrendingUp className="w-5 h-5" />}
          iconClass="bg-emerald-50 text-emerald-700 border-emerald-200"
          bullets={[
            { id: 'in-topup', text: `Nạp tài khoản: ${formatVnd(summary.totalTopupRevenue)} ₫` },
            { id: 'in-direct', text: `Dịch vụ & Combo trực tiếp: ${formatVnd(directServiceAndCombo)} ₫` },
            { id: 'in-prev', text: `${cmpLabel}: ${formatVnd(prev.cashInflow)} ₫` }
          ]}
        />

        <KpiCell
          title="Tổng Hoàn Và Chi Thực Tế"
          valueText={`-${formatVnd(summary.totalCashOutflow)} ₫`}
          badge={getComparisonBadge(summary.totalCashOutflow, prev.totalCashOutflow, pct.totalCashOutflow, true)}
          valueClass="text-rose-700"
          icon={<ArrowDownCircle className="w-5 h-5" />}
          iconClass="bg-rose-50 text-rose-700 border-rose-200"
          bullets={[
            {
              id: 'out-ref',
              text: `Hoàn tiền mặt ${formatVnd(summary.cashRefundAmount)} ₫ • Hoàn VietQR ${formatVnd(summary.vietqrRefundAmount)} ₫`
            },
            { id: 'out-wd', text: `Trừ tiền sửa sai (TM/QR): ${formatVnd(totalWithdraw)} ₫` },
            { id: 'out-rev', text: `Đã thu hồi hoàn (TM/QR): -${formatVnd(totalReversalReal)} ₫` }
          ]}
        />

        <KpiCell
          title="Tiền Mặt Tại Quầy Ròng"
          valueText={`${formatSignedVnd(drawerVal)} ₫`}
          badge={getComparisonBadge(summary.netCashInDrawer, prev.netCashInDrawer, pct.netCashInDrawer)}
          valueClass={drawerClass}
          icon={<Banknote className="w-5 h-5" />}
          iconClass="bg-amber-50 text-amber-800 border-amber-200"
          bullets={[
            { id: 'dr-in', text: `Thu tiền mặt: ${formatVnd(summary.cashCollected)} ₫` },
            {
              id: 'dr-out',
              text: `Hoàn TM -${formatVnd(summary.cashRefundAmount)} ₫ • Sửa sai -${formatVnd(summary.cashWithdrawAmount)} ₫`
            },
            { id: 'dr-rev', text: `Thu hồi hoàn TM: +${formatVnd(summary.cashReversalAmount)} ₫` }
          ]}
        />

        <KpiCell
          title="Thực Thu Ròng Toàn Kỳ"
          valueText={`${formatSignedVnd(netCashVal)} ₫`}
          badge={getComparisonBadge(summary.netCashFlow, prev.netCashFlow, pct.netCashFlow)}
          valueClass={netCashClass}
          icon={<Wallet className="w-5 h-5" />}
          iconClass="bg-slate-100 text-slate-800 border-slate-300"
          bullets={[
            {
              id: 'net-split',
              text: `Tiền mặt ròng (${formatSignedVnd(drawerVal)} ₫) + VietQR ròng (${formatSignedVnd(vietqrVal)} ₫)`
            },
            { id: 'net-prev', text: `${cmpLabel}: ${formatSignedVnd(prev.netCashFlow)} ₫` }
          ]}
        />
      </div>

      {/* Hàng 2: 3 thẻ tóm tắt cơ cấu nguồn tiền và quỹ khuyến mãi */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-t border-slate-200 bg-slate-50/40">
        <KpiCell
          title="Nạp Tài Khoản Và VietQR Ròng"
          valueText={`${formatSignedVnd(vietqrVal)} ₫`}
          badge={getComparisonBadge(summary.netVietqrFlow, prev.netVietqrFlow, pct.netVietqrFlow)}
          valueClass={vietqrClass}
          icon={<QrCode className="w-5 h-5" />}
          iconClass="bg-sky-50 text-sky-800 border-sky-200"
          bullets={[
            { id: 'vq-topup', text: `Tổng nạp tài khoản (TM + QR): ${formatVnd(summary.totalTopupRevenue)} ₫` },
            { id: 'vq-in', text: `Thu qua VietQR: ${formatVnd(summary.vietqrCollected)} ₫` },
            { id: 'vq-out', text: `Hoàn & rút VietQR: -${formatVnd(vietqrOut)} ₫ • Thu hồi +${formatVnd(summary.vietqrReversalAmount)} ₫` }
          ]}
        />

        <KpiCell
          title="Doanh Thu Tiêu Dùng"
          valueText={`${formatVnd(totalConsumption)} ₫`}
          valueClass="text-indigo-800"
          icon={<Utensils className="w-5 h-5" />}
          iconClass="bg-indigo-50 text-indigo-800 border-indigo-200"
          bullets={[
            { id: 'cs-srv', text: `Dịch vụ thực tế: ${formatVnd(summary.netServiceRevenue)} ₫` },
            { id: 'cs-cmb', text: `Doanh số gói Combo: ${formatVnd(summary.totalComboSales)} ₫` },
            {
              id: 'cs-ses',
              text: `Giờ chơi phòng máy: ${formatVnd(sessionBreakdown.totalRevenue)} ₫ (${sessionBreakdown.totalHours || 0} giờ)`
            }
          ]}
        />

        <KpiCell
          title="Khuyến Mãi Thực Tặng Trong Kỳ"
          valueText={`${formatSignedVnd(bonusNetVal)} ₫`}
          valueClass="text-teal-800"
          icon={<Gift className="w-5 h-5" />}
          iconClass="bg-teal-50 text-teal-800 border-teal-200"
          bullets={[
            {
              id: 'bn-in',
              text: `Đã tặng: +${formatVnd(summary.bonusIssuedTotal)} ₫ (${summary.bonusIssuedCount || 0} lượt)`
            },
            {
              id: 'bn-out',
              text: `Đã thu hồi: -${formatVnd(summary.bonusRevokedTotal)} ₫ (${summary.bonusRevokedCount || 0} lượt)`
            },
            { id: 'bn-note', text: 'Không tính vào doanh thu tiền thật' }
          ]}
        />
      </div>
    </section>
  );
}