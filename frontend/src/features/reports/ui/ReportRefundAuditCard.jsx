import { Link } from 'react-router-dom';
import { RotateCcw, ExternalLink } from 'lucide-react';
import { formatVnd, buildTransactionsFilterUrl } from './reportUiHelpers';

export default function ReportRefundAuditCard({
  refundSummary,
  supportSummary,
  startDate,
  endDate,
}) {
  const refundLedgerUrl = buildTransactionsFilterUrl('REFUND', startDate, endDate);
  const reversalLedgerUrl = buildTransactionsFilterUrl('REFUND_REVERSAL', startDate, endDate);
  const complaintCount =
    refundSummary.complaintRefundCount ?? supportSummary.complaintRefundCount ?? 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-rose-700 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            2. Đối Soát Giao Dịch Hoàn Tiền Và Thu Hồi Hoàn
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
          <span className="text-rose-700 font-bold">
            Tổng tiền đã hoàn: -{formatVnd(refundSummary.grossRefundAmount)} ₫ (
            {refundSummary.refundCount || 0})
          </span>
          <span className="text-cyan-800 font-bold">
            Thu hồi tiền hoàn: +{formatVnd(refundSummary.reversalAmount)} ₫ (
            {refundSummary.reversalCount || 0})
          </span>
          <span className="text-slate-900 font-black">
            Hoàn thực tế: -{formatVnd(refundSummary.netRefundAmount)} ₫
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 text-xs">
        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Từ Khiếu Nại Khách Hàng</span>
          <p className="tabular-nums text-base font-black text-slate-900">
            {complaintCount} ca • {formatVnd(refundSummary.complaintRefundAmount)} ₫
          </p>
          <span className="text-slate-600 block">Gắn mã Phiếu khiếu nại từ khách</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Trực Tiếp Tại Quầy</span>
          <p className="tabular-nums text-base font-black text-sky-800">
            {refundSummary.counterRefundCount || 0} ca •{' '}
            {formatVnd(refundSummary.counterRefundAmount)} ₫
          </p>
          <span className="text-slate-600 block">Nhân viên xử lý trực tiếp theo mã Đơn</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Bằng Tiền Mặt Tại Quầy</span>
          <p className="tabular-nums text-base font-black text-rose-700">
            {formatVnd(refundSummary.cashRefundTotal)} ₫
          </p>
          <span className="text-slate-600 block">Trừ trực tiếp vào két tiền mặt</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Về Ví Hội Viên</span>
          <p className="tabular-nums text-base font-black text-sky-800">
            {formatVnd(refundSummary.walletRefundTotal)} ₫
          </p>
          <span className="text-slate-600 block">Cộng nội bộ, không trừ két tiền mặt</span>
        </div>
      </div>

      <div className="px-5 py-4 bg-white flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-slate-500">
          Tra cứu chi tiết từng mã hoàn tiền, thu hồi hoàn, nguồn khiếu nại và xử lý tồn kho tại Sổ
          cái giao dịch.
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={reversalLedgerUrl}
            className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Xem giao dịch thu hồi hoàn</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <Link
            to={refundLedgerUrl}
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors shadow-2xs"
          >
            <span>Xem giao dịch hoàn tiền</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
