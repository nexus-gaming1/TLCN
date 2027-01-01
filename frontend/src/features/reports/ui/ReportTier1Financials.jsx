import { Loader2 } from 'lucide-react';
import {
  formatVnd,
  formatSignedVnd,
  formatPositiveOrZeroVnd,
  formatNegativeOrZeroVnd,
  formatPreviousPeriodLabel,
  getComparisonBadge,
} from './reportUiHelpers';

const toNum = (value) => Number(value || 0);

function resolveServiceChannelAmount(summaryValue, goodsComboPaymentMethods, method) {
  if (summaryValue !== undefined && summaryValue !== null) {
    return toNum(summaryValue);
  }
  const found = (goodsComboPaymentMethods || []).find((item) => item.method === method);
  return toNum(found?.total);
}

function resolveTopupChannelAmount(summaryValue, collectedTotal, serviceChannelAmount) {
  if (summaryValue !== undefined && summaryValue !== null) {
    return toNum(summaryValue);
  }
  return Math.max(0, toNum(collectedTotal) - toNum(serviceChannelAmount));
}

function KpiCell({
  title,
  valueText,
  badge,
  bullets = [],
  footerNote = null,
  valueClass = 'text-slate-900',
}) {
  return (
    <div className="p-5 flex flex-col justify-between gap-3">
      <div className="min-w-0 space-y-1.5">
        <h3 className="text-xs font-extrabold text-slate-700">{title}</h3>
        <p className={`text-xl font-black tabular-nums tracking-tight ${valueClass}`}>
          {valueText}
        </p>
        {badge && (
          <span
            className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold border ${badge.className}`}
          >
            {badge.text}
          </span>
        )}
      </div>

      {(bullets.length > 0 || footerNote) && (
        <div className="pt-2.5 border-t border-slate-100 space-y-2">
          {bullets.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
              {bullets.map((line) => (
                <li key={line.id} className="leading-relaxed">
                  {line.text}
                </li>
              ))}
            </ul>
          )}
          {footerNote && (
            <p className="pt-2 border-t border-slate-100 text-xs font-medium text-slate-500">
              {footerNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function buildOutflowBullets(summary, totalWithdraw, totalReversalReal) {
  const bullets = [
    { id: 'out-cash', text: `Hoàn tiền mặt cho khách: ${formatVnd(summary.cashRefundAmount)} ₫` },
  ];
  if (toNum(summary.vietqrRefundAmount) > 0) {
    bullets.push({
      id: 'out-qr',
      text: `Hoàn tiền qua VietQR: ${formatVnd(summary.vietqrRefundAmount)} ₫`,
    });
  }
  bullets.push(
    {
      id: 'out-rev',
      text: `Thu hồi lại từ ca hoàn nhầm: ${formatNegativeOrZeroVnd(totalReversalReal)}`,
    },
    { id: 'out-wd', text: `Trừ ví (sửa nạp nhầm): ${formatVnd(totalWithdraw)} ₫` }
  );
  return bullets;
}

function buildCashDrawerBullets(summary, goodsComboPaymentMethods) {
  const cashService = resolveServiceChannelAmount(
    summary.cashServiceRevenue,
    goodsComboPaymentMethods,
    'CASH'
  );
  const cashTopup = resolveTopupChannelAmount(
    summary.cashTopupRevenue,
    summary.cashCollected,
    cashService
  );
  const bullets = [
    { id: 'dr-topup', text: `Nạp ví bằng tiền mặt: ${formatPositiveOrZeroVnd(cashTopup)}` },
    { id: 'dr-svc', text: `Mua hàng bằng tiền mặt: ${formatPositiveOrZeroVnd(cashService)}` },
  ];
  if (toNum(summary.cashRefundAmount) > 0) {
    bullets.push({
      id: 'dr-ref',
      text: `Hoàn tiền mặt cho khách: -${formatVnd(summary.cashRefundAmount)} ₫`,
    });
  }
  if (toNum(summary.cashWithdrawAmount) > 0) {
    bullets.push({
      id: 'dr-wd',
      text: `Trừ ví (sửa nạp nhầm — Tiền mặt): -${formatVnd(summary.cashWithdrawAmount)} ₫`,
    });
  }
  if (toNum(summary.cashReversalAmount) > 0) {
    bullets.push({
      id: 'dr-rev',
      text: `Thu hồi tiền mặt từ ca hoàn nhầm: +${formatVnd(summary.cashReversalAmount)} ₫`,
    });
  }
  return bullets;
}

function buildVietqrBullets(summary, goodsComboPaymentMethods) {
  const vietqrService = resolveServiceChannelAmount(
    summary.vietqrServiceRevenue,
    goodsComboPaymentMethods,
    'VIETQR'
  );
  const vietqrTopup = resolveTopupChannelAmount(
    summary.vietqrTopupRevenue,
    summary.vietqrCollected,
    vietqrService
  );
  const bullets = [
    { id: 'vq-topup', text: `Nạp ví qua VietQR: ${formatPositiveOrZeroVnd(vietqrTopup)}` },
    { id: 'vq-svc', text: `Mua hàng qua VietQR: ${formatPositiveOrZeroVnd(vietqrService)}` },
  ];
  if (toNum(summary.vietqrRefundAmount) > 0) {
    bullets.push({
      id: 'vq-ref',
      text: `Hoàn tiền qua VietQR: -${formatVnd(summary.vietqrRefundAmount)} ₫`,
    });
  }
  if (toNum(summary.vietqrWithdrawAmount) > 0) {
    bullets.push({
      id: 'vq-wd',
      text: `Trừ ví (sửa nạp nhầm — VietQR): -${formatVnd(summary.vietqrWithdrawAmount)} ₫`,
    });
  }
  if (toNum(summary.vietqrReversalAmount) > 0) {
    bullets.push({
      id: 'vq-rev',
      text: `Thu hồi VietQR từ ca hoàn nhầm: +${formatVnd(summary.vietqrReversalAmount)} ₫`,
    });
  }
  return bullets;
}

function CashFlowSection({ summary, comparison, goodsComboPaymentMethods }) {
  const prev = comparison.previous || {};
  const pct = comparison.changePercent || {};
  const cmpLabel = comparison.comparisonLabel || 'So với kỳ liền trước';
  const prevLabel = formatPreviousPeriodLabel(cmpLabel);

  const outflowVal = toNum(summary.totalCashOutflow);
  const drawerVal = toNum(summary.netCashInDrawer);
  const vietqrVal = toNum(summary.netVietqrFlow);
  const netCashVal = toNum(summary.netCashFlow);

  const outflowClass = outflowVal > 0 ? 'text-rose-700' : 'text-slate-900';
  const drawerClass = drawerVal < 0 ? 'text-rose-700' : 'text-slate-900';
  const vietqrClass = vietqrVal < 0 ? 'text-rose-700' : 'text-slate-900';
  const netCashClass = netCashVal < 0 ? 'text-rose-700' : 'text-slate-900';

  const totalWithdraw = toNum(summary.cashWithdrawAmount) + toNum(summary.vietqrWithdrawAmount);
  const totalReversalReal = toNum(summary.cashReversalAmount) + toNum(summary.vietqrReversalAmount);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">1. Dòng Tiền Thực Thu</h2>
        <span className="px-2.5 py-0.5 rounded-md bg-white border border-slate-300 text-xs font-bold text-slate-700">
          {cmpLabel}
        </span>
      </div>

      {/* Hàng 1: 3 thẻ dòng tiền tổng */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <KpiCell
          title="Tổng Tiền Thu Vào"
          valueText={`${formatVnd(summary.cashInflow)} ₫`}
          badge={getComparisonBadge(summary.cashInflow, prev.cashInflow, pct.cashInflow)}
          bullets={[
            {
              id: 'in-topup',
              text: `Nạp Ví hội viên (Tiền mặt & VietQR): ${formatVnd(summary.totalTopupRevenue)} ₫`,
            },
            {
              id: 'in-service',
              text: `Mua hàng trả trực tiếp (Tiền mặt & VietQR): ${formatVnd(summary.directServiceRevenue)} ₫`,
            },
          ]}
          footerNote={`Tổng thu ${prevLabel}: ${formatVnd(prev.cashInflow)} ₫`}
        />

        <KpiCell
          title="Tiền Hoàn & Giảm Trừ Ví"
          valueText={formatNegativeOrZeroVnd(outflowVal)}
          badge={getComparisonBadge(outflowVal, prev.totalCashOutflow, pct.totalCashOutflow, true)}
          valueClass={outflowClass}
          bullets={buildOutflowBullets(summary, totalWithdraw, totalReversalReal)}
        />

        <KpiCell
          title="Thực Thu Ròng"
          valueText={`${formatSignedVnd(netCashVal)} ₫`}
          badge={getComparisonBadge(summary.netCashFlow, prev.netCashFlow, pct.netCashFlow)}
          valueClass={netCashClass}
          bullets={[
            {
              id: 'net-in',
              text: `Tổng tiền thu vào: ${formatPositiveOrZeroVnd(summary.cashInflow)}`,
            },
            {
              id: 'net-out',
              text: `Tiền hoàn & giảm trừ ví: ${formatNegativeOrZeroVnd(outflowVal)}`,
            },
          ]}
          footerNote={`Thực thu ròng ${prevLabel}: ${formatSignedVnd(prev.netCashFlow)} ₫`}
        />
      </div>

      {/* Nhãn phân cách mảnh giữa 2 hàng */}
      <div className="px-5 py-2 border-t border-slate-200 bg-slate-50/80">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Phân bổ Thực thu ròng theo nơi giữ tiền
        </span>
      </div>

      {/* Hàng 2: 2 thẻ đối soát kênh giữ tiền 50/50 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-t border-slate-200 bg-slate-50/40">
        <KpiCell
          title="Tiền Mặt Tại Quầy (Ròng)"
          valueText={`${formatSignedVnd(drawerVal)} ₫`}
          badge={getComparisonBadge(
            summary.netCashInDrawer,
            prev.netCashInDrawer,
            pct.netCashInDrawer
          )}
          valueClass={drawerClass}
          bullets={buildCashDrawerBullets(summary, goodsComboPaymentMethods)}
        />

        <KpiCell
          title="Chuyển Khoản VietQR (Ròng)"
          valueText={`${formatSignedVnd(vietqrVal)} ₫`}
          badge={getComparisonBadge(summary.netVietqrFlow, prev.netVietqrFlow, pct.netVietqrFlow)}
          valueClass={vietqrClass}
          bullets={buildVietqrBullets(summary, goodsComboPaymentMethods)}
        />
      </div>
    </div>
  );
}

function BusinessRevenueSection({ summary, sessionBreakdown, goodsComboPaymentMethods }) {
  const roundedSessionRevenue = Math.round(toNum(sessionBreakdown?.totalRevenue));
  const cashServiceAmount = resolveServiceChannelAmount(
    summary.cashServiceRevenue,
    goodsComboPaymentMethods,
    'CASH'
  );
  const vietqrServiceAmount = resolveServiceChannelAmount(
    summary.vietqrServiceRevenue,
    goodsComboPaymentMethods,
    'VIETQR'
  );
  const walletServiceAmount = toNum(summary.walletServiceRevenue);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900">2. Doanh Thu Theo Mảng Kinh Doanh</h3>
        <span className="text-xs font-medium text-slate-600">
          Tính tổng giá trị tiêu dùng của khách (bao gồm thanh toán qua Ví hội viên, Tiền mặt và
          VietQR)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Bán Hàng Thực Tế</span>
          <span className="text-[11px] font-medium text-slate-500 block">
            Không gồm Combo — gồm cả Tiền mặt, VietQR &amp; Ví
          </span>
          <p className="text-lg font-black tabular-nums text-slate-900 pt-0.5">
            {formatVnd(summary.netServiceRevenue)} ₫
          </p>
          <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-1">
            <li>Trả bằng tiền mặt: {formatVnd(cashServiceAmount)} ₫</li>
            <li>Trả bằng VietQR: {formatVnd(vietqrServiceAmount)} ₫</li>
            <li>Trả bằng ví chính: {formatVnd(walletServiceAmount)} ₫</li>
            <li>Trừ hoàn tiền sự cố thực tế: {formatNegativeOrZeroVnd(summary.netRefundAmount)}</li>
          </ul>
        </div>

        <div className="p-4 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Gói Combo</span>
          <p className="text-lg font-black tabular-nums text-slate-900 pt-0.5">
            {formatVnd(summary.totalComboSales)} ₫
          </p>
          <p className="text-xs text-slate-600 pt-1">Chỉ thanh toán qua Ví chính</p>
        </div>

        <div className="p-4 space-y-1">
          <span className="text-xs font-bold text-slate-700 block">Giờ Chơi Phòng Máy</span>
          <p className="text-lg font-black tabular-nums text-slate-900 pt-0.5">
            {formatVnd(roundedSessionRevenue)} ₫
          </p>
          <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-1">
            <li>Tổng số phiên sử dụng: {sessionBreakdown?.totalSessions || 0} phiên</li>
            <li>Tổng thời lượng phòng máy: {sessionBreakdown?.totalHours || 0} giờ</li>
            <li>Gồm cả Ví chính và Ví khuyến mãi</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function WalletAndBonusSection({ summary }) {
  const totalTopup = toNum(summary.totalTopupRevenue);
  const walletService = toNum(summary.walletServiceRevenue);
  const walletCombo = toNum(summary.walletComboRevenue);
  const totalWalletSpent = walletService + walletCombo;
  const walletRefund = toNum(summary.walletRefundAmount);
  const walletReversal = toNum(summary.walletReversalAmount);
  const totalWithdraw = toNum(summary.memberWithdrawAmount);
  const bonusNetVal = toNum(summary.netBonusChange);
  const bonusNetClass = bonusNetVal < 0 ? 'text-rose-700' : 'text-slate-900';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-slate-900">3. Biến Động Ví Khách Hàng (Trong Kỳ)</h3>
        <span className="text-xs font-medium text-slate-600">
          Chưa gồm tiền giờ chơi lẻ (hệ thống đang gộp Ví chính &amp; Ví khuyến mãi — xem mục 2).
        </span>
      </div>

      {/* 1 hàng 4 thẻ cân đối */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4 space-y-1.5">
          <span className="text-xs font-bold text-slate-700 block">Tổng Nạp Vào Ví Chính</span>
          <p className="text-base font-black tabular-nums text-slate-900">
            {formatPositiveOrZeroVnd(totalTopup)}
          </p>
          <span className="text-xs text-slate-600 block">
            Tiền mặt tại quầy &amp; chuyển khoản VietQR
          </span>
        </div>

        <div className="p-4 space-y-1.5">
          <span className="text-xs font-bold text-slate-700 block">
            Mua Hàng &amp; Combo Qua Ví
          </span>
          <p className="text-base font-black tabular-nums text-slate-900">
            {formatVnd(totalWalletSpent)} ₫
          </p>
          <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4">
            <li>Mua hàng qua ví: {formatVnd(walletService)} ₫</li>
            <li>Mua gói Combo qua ví: {formatVnd(walletCombo)} ₫</li>
          </ul>
        </div>

        <div className="p-4 space-y-1.5">
          <span className="text-xs font-bold text-slate-700 block">Hoàn Tiền Về Ví</span>
          <p className="text-base font-black tabular-nums text-slate-900">
            {formatPositiveOrZeroVnd(walletRefund)}
          </p>
          <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4">
            <li>Thu hồi hoàn nhầm: {formatVnd(walletReversal)} ₫</li>
            <li>Trừ ví (sửa nạp nhầm): {formatVnd(totalWithdraw)} ₫</li>
          </ul>
        </div>

        <div className="p-4 space-y-1.5">
          <span className="text-xs font-bold text-slate-700 block">Khuyến Mãi Thực Tặng</span>
          <p className={`text-base font-black tabular-nums ${bonusNetClass}`}>
            {formatSignedVnd(bonusNetVal)} ₫
          </p>
          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600">
            Không tính vào doanh thu tiền thật
          </span>
          <ul className="space-y-0.5 text-xs text-slate-600 list-disc pl-4 pt-0.5">
            <li>
              Đã tặng: {formatPositiveOrZeroVnd(summary.bonusIssuedTotal)} (
              {summary.bonusIssuedCount || 0} lượt)
            </li>
            <li>
              Thu hồi: {formatNegativeOrZeroVnd(summary.bonusRevokedTotal)} (
              {summary.bonusRevokedCount || 0} lượt)
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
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
  const sessionBreakdown = overview?.sessionBreakdown || {};
  const goodsComboPaymentMethods = overview?.analytics?.goodsComboPaymentMethods || [];

  return (
    <section className="space-y-5">
      <CashFlowSection
        summary={summary}
        comparison={comparison}
        goodsComboPaymentMethods={goodsComboPaymentMethods}
      />
      <BusinessRevenueSection
        summary={summary}
        sessionBreakdown={sessionBreakdown}
        goodsComboPaymentMethods={goodsComboPaymentMethods}
      />
      <WalletAndBonusSection summary={summary} />
    </section>
  );
}
