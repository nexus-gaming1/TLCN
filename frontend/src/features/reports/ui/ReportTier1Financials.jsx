import { Loader2 } from 'lucide-react';
import { formatVnd, formatSignedVnd, getComparisonBadge } from './reportUiHelpers';

function KpiCell({ title, valueText, badge, bullets = [], valueClass = 'text-slate-900' }) {
  return (
    <div className="p-5 flex flex-col justify-between gap-3">
      <div className="min-w-0 space-y-1.5">
        <h3 className="text-xs font-extrabold text-slate-700">{title}</h3>
        <p className={`text-xl font-black font-mono tracking-tight ${valueClass}`}>{valueText}</p>
        {badge && (
          <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold border ${badge.className}`}>
            {badge.text}
          </span>
        )}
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

function buildOutflowBullets(summary, totalWithdraw, totalReversalReal) {
  const bullets = [
    { id: 'out-cash', text: `Chi hoàn tiền mặt cho khách: ${formatVnd(summary.cashRefundAmount)} ₫` }
  ];
  if (Number(summary.vietqrRefundAmount || 0) > 0) {
    bullets.push({
      id: 'out-qr',
      text: `Chi hoàn VietQR cho khách: ${formatVnd(summary.vietqrRefundAmount)} ₫`
    });
  }
  bullets.push(
    {
      id: 'out-wd',
      text: `Trừ ví do nạp nhầm (hoàn trả tiền mặt hoặc VietQR): ${formatVnd(totalWithdraw)} ₫`
    },
    { id: 'out-rev', text: `Thu hồi lại từ các giao dịch hủy hoàn: -${formatVnd(totalReversalReal)} ₫` }
  );
  return bullets;
}

function buildVietqrBullets(summary) {
  const bullets = [
    { id: 'vq-in', text: `Thu VietQR trong kỳ: +${formatVnd(summary.vietqrCollected)} ₫` },
    { id: 'vq-wd', text: `Chi trả VietQR do nạp nhầm ví: -${formatVnd(summary.vietqrWithdrawAmount)} ₫` }
  ];
  if (Number(summary.vietqrRefundAmount || 0) > 0) {
    bullets.push({
      id: 'vq-ref',
      text: `Chi hoàn VietQR cho khách: -${formatVnd(summary.vietqrRefundAmount)} ₫`
    });
  }
  if (Number(summary.vietqrReversalAmount || 0) > 0) {
    bullets.push({
      id: 'vq-rev',
      text: `Thu hồi VietQR do hủy hoàn: +${formatVnd(summary.vietqrReversalAmount)} ₫`
    });
  }
  return bullets;
}

export default function ReportTier1Financials({ overview, loading }) {
  if (loading && !overview) {
    return (
      <section className="bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs">
        <Loader2 className="w-5 h-5 text-cyan-600 animate-spin" />
        <span>Đang tổng hợp số liệu tài chính...</span>
      </section>
    );
  }

  const summary = overview?.summary || {};
  const comparison = overview?.comparison || {};
  const prev = comparison.previous || {};
  const pct = comparison.changePercent || {};
  const cmpLabel = comparison.comparisonLabel || 'So với kỳ liền trước';

  const drawerVal = Number.parseFloat(summary.netCashInDrawer || 0);
  const vietqrVal = Number.parseFloat(summary.netVietqrFlow || 0);
  const netCashVal = Number.parseFloat(summary.netCashFlow || 0);
  const bonusNetVal = Number.parseFloat(summary.netBonusChange || 0);

  const drawerClass = drawerVal < 0 ? 'text-rose-700' : 'text-slate-900';
  const vietqrClass = vietqrVal < 0 ? 'text-rose-700' : 'text-sky-800';
  const netCashClass = netCashVal < 0 ? 'text-rose-700' : 'text-slate-900';

  const totalWithdraw = (summary.cashWithdrawAmount || 0) + (summary.vietqrWithdrawAmount || 0);
  const totalReversalReal = (summary.cashReversalAmount || 0) + (summary.vietqrReversalAmount || 0);

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tổng Quát Và Chốt Số Liệu Tài Chính
        </h2>
        <span className="px-2.5 py-0.5 rounded-md bg-white border border-slate-300 text-xs font-bold text-slate-700">
          {cmpLabel}
        </span>
      </div>

      {/* Hàng 1: Dòng Tiền Thu Và Chi Thực Tế (3 cột cân đối) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <KpiCell
          title="Tổng Tiền Thu Vào"
          valueText={`${formatVnd(summary.cashInflow)} ₫`}
          badge={getComparisonBadge(summary.cashInflow, prev.cashInflow, pct.cashInflow)}
          bullets={[
            { id: 'in-topup', text: `Nạp Ví hội viên: ${formatVnd(summary.totalTopupRevenue)} ₫` },
            { id: 'in-service', text: `Thanh toán dịch vụ: ${formatVnd(summary.directServiceRevenue)} ₫` },
            { id: 'in-prev', text: `${cmpLabel}: ${formatVnd(prev.cashInflow)} ₫` }
          ]}
        />

        <KpiCell
          title="Tổng Tiền Hoàn Và Điều Chỉnh Giảm"
          valueText={`-${formatVnd(summary.totalCashOutflow)} ₫`}
          badge={getComparisonBadge(summary.totalCashOutflow, prev.totalCashOutflow, pct.totalCashOutflow, true)}
          valueClass="text-rose-700"
          bullets={buildOutflowBullets(summary, totalWithdraw, totalReversalReal)}
        />

        <KpiCell
          title="Thực Thu Ròng Toàn Kỳ"
          valueText={`${formatSignedVnd(netCashVal)} ₫`}
          badge={getComparisonBadge(summary.netCashFlow, prev.netCashFlow, pct.netCashFlow)}
          valueClass={netCashClass}
          bullets={[
            { id: 'net-in', text: `Tổng tiền thu vào: +${formatVnd(summary.cashInflow)} ₫` },
            { id: 'net-out', text: `Tổng tiền hoàn và điều chỉnh giảm: -${formatVnd(summary.totalCashOutflow)} ₫` },
            { id: 'net-prev', text: `${cmpLabel}: ${formatSignedVnd(prev.netCashFlow)} ₫` }
          ]}
        />
      </div>

      {/* Hàng 2: Đối Soát Kênh Giữ Tiền Và Quỹ Khuyến Mãi (3 cột cân đối) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-t border-slate-200 bg-slate-50/40">
        <KpiCell
          title="Tiền Mặt Tại Quầy (Ròng)"
          valueText={`${formatSignedVnd(drawerVal)} ₫`}
          badge={getComparisonBadge(summary.netCashInDrawer, prev.netCashInDrawer, pct.netCashInDrawer)}
          valueClass={drawerClass}
          bullets={[
            { id: 'dr-in', text: `Thu tiền mặt trong kỳ: +${formatVnd(summary.cashCollected)} ₫` },
            { id: 'dr-ref', text: `Chi hoàn tiền mặt cho khách: -${formatVnd(summary.cashRefundAmount)} ₫` },
            { id: 'dr-wd', text: `Chi trả tiền mặt do nạp nhầm ví: -${formatVnd(summary.cashWithdrawAmount)} ₫` },
            { id: 'dr-rev', text: `Thu hồi tiền mặt do hủy hoàn: +${formatVnd(summary.cashReversalAmount)} ₫` }
          ]}
        />

        <KpiCell
          title="Chuyển Khoản VietQR (Ròng)"
          valueText={`${formatSignedVnd(vietqrVal)} ₫`}
          badge={getComparisonBadge(summary.netVietqrFlow, prev.netVietqrFlow, pct.netVietqrFlow)}
          valueClass={vietqrClass}
          bullets={buildVietqrBullets(summary)}
        />

        <KpiCell
          title="Khuyến Mãi Thực Tặng Cho Khách"
          valueText={`${formatSignedVnd(bonusNetVal)} ₫`}
          valueClass="text-slate-900"
          bullets={[
            {
              id: 'bn-in',
              text: `Đã tặng khuyến mãi: +${formatVnd(summary.bonusIssuedTotal)} ₫ (${summary.bonusIssuedCount || 0} lượt)`
            },
            {
              id: 'bn-out',
              text: `Thu hồi khuyến mãi tặng nhầm: -${formatVnd(summary.bonusRevokedTotal)} ₫ (${summary.bonusRevokedCount || 0} lượt)`
            },
            { id: 'bn-note', text: 'Không tính vào doanh thu tiền thật' }
          ]}
        />
      </div>
    </section>
  );
}