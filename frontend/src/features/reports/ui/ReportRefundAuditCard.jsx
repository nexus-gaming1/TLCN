import { RotateCcw } from 'lucide-react';
import { formatVnd, formatDateTimeVN, PAYMENT_METHOD_LABELS } from './reportUiHelpers';
import ReportPaginationBar from './ReportPaginationBar';

function RefundStatusBadge({ tx }) {
  if (tx.category !== 'REFUND') {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
        Giao dịch thu hồi hủy hoàn
      </span>
    );
  }
  if (tx.isReversed) {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200 text-slate-800 border border-slate-300">
        Đã bị hủy hoàn
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
      Đã hoàn tiền
    </span>
  );
}

function RefundSourceCell({ tx }) {
  const isFromComplaint = Boolean(tx.ticketId) || tx.refundSource === 'COMPLAINT';
  const badgeClass = isFromComplaint
    ? 'bg-amber-50 text-amber-900 border-amber-200'
    : 'bg-sky-50 text-sky-900 border-sky-200';
  const sourceLabel = isFromComplaint ? 'Khiếu nại từ khách' : 'Trực tiếp tại quầy';

  const refs = [];
  if (tx.ticketId) refs.push(`Phiếu #${tx.ticketId}`);
  if (tx.orderId) refs.push(`Đơn #${tx.orderId}`);
  const refText = refs.join(' • ') || '—';

  return (
    <div className="space-y-1 whitespace-nowrap">
      <span className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold border ${badgeClass}`}>
        {sourceLabel}
      </span>
      <div className="font-mono font-bold text-slate-800">{refText}</div>
    </div>
  );
}

function formatMoneyHandlingLabel(tx) {
  const methodText = PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod;
  if (tx.category === 'REFUND_REVERSAL') {
    return `Thu hồi lại (${methodText})`;
  }
  return `Hoàn qua ${methodText}`;
}

function RefundReconciliationTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-6">
        Chưa có giao dịch hoàn tiền hoặc hủy hoàn nào trong kỳ lọc.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã GD / Thời Gian</th>
            <th className="py-2.5 px-3">Nguồn Phát Sinh</th>
            <th className="py-2.5 px-3">Nhân Viên Xử Lý</th>
            <th className="py-2.5 px-3">Lý Do Hoàn Tiền</th>
            <th className="py-2.5 px-3">Cách Xử Lý Tiền Và Kho</th>
            <th className="py-2.5 px-3 text-right">Số Tiền Hoàn</th>
            <th className="py-2.5 px-3">Tình Trạng Giao Dịch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const isRefund = tx.category === 'REFUND';
            const amountColor = isRefund ? 'text-rose-700' : 'text-emerald-800';
            const signPrefix = isRefund ? '-' : '+';
            const displayReason = tx.cleanReason || tx.reason || tx.notes || tx.description || '—';
            const inventoryText = tx.inventoryHandling || 'Không biến động kho';

            return (
              <tr key={`refund-tx-${tx.transactionId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-900">{tx.txnCode}</div>
                  <div className="font-mono text-xs text-slate-600">{formatDateTimeVN(tx.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3">
                  <RefundSourceCell tx={tx} />
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                  {tx.staffName || 'Hệ thống'}
                </td>
                <td className="py-2.5 px-3 text-slate-800 max-w-[240px] break-words">
                  {displayReason}
                </td>
                <td className="py-2.5 px-3 max-w-[260px] space-y-0.5">
                  <div className="font-bold text-slate-900">{formatMoneyHandlingLabel(tx)}</div>
                  <div className="text-xs text-slate-600 break-words">{inventoryText}</div>
                </td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountColor}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <RefundStatusBadge tx={tx} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function ReportRefundAuditCard({
  refundSummary,
  supportSummary,
  refundPage,
  onRefundPageChange
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-rose-700 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            2. Đối Soát Giao Dịch Hoàn Tiền Và Hủy Hoàn
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="text-rose-700 font-bold">
            Tổng tiền đã hoàn: -{formatVnd(refundSummary.grossRefundAmount)} ₫ ({refundSummary.refundCount || 0})
          </span>
          <span className="text-emerald-800 font-bold">
            Thu hồi hủy hoàn: +{formatVnd(refundSummary.reversalAmount)} ₫ ({refundSummary.reversalCount || 0})
          </span>
          <span className="text-slate-900 font-black">
            Hoàn thực tế: -{formatVnd(refundSummary.netRefundAmount)} ₫
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 text-xs">
        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Từ Khiếu Nại Khách Hàng</span>
          <p className="font-mono text-base font-black text-amber-800">
            {refundSummary.complaintRefundCount ?? supportSummary.complaintRefundCount ?? 0} ca •{' '}
            {formatVnd(refundSummary.complaintRefundAmount)} ₫
          </p>
          <span className="text-slate-600 block">Gắn mã Phiếu khiếu nại từ khách</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Trực Tiếp Tại Quầy</span>
          <p className="font-mono text-base font-black text-sky-900">
            {refundSummary.counterRefundCount || 0} ca • {formatVnd(refundSummary.counterRefundAmount)} ₫
          </p>
          <span className="text-slate-600 block">Nhân viên xử lý trực tiếp theo mã Đơn</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Bằng Tiền Mặt Tại Quầy</span>
          <p className="font-mono text-base font-black text-rose-700">
            {formatVnd(refundSummary.cashRefundTotal)} ₫
          </p>
          <span className="text-slate-600 block">Trừ trực tiếp vào két tiền mặt</span>
        </div>

        <div className="p-4 space-y-1">
          <span className="font-bold text-slate-700 block">Hoàn Về Ví Hội Viên</span>
          <p className="font-mono text-base font-black text-sky-800">
            {formatVnd(refundSummary.walletRefundTotal)} ₫
          </p>
          <span className="text-slate-600 block">Cộng nội bộ, không trừ két tiền mặt</span>
        </div>
      </div>

      <div className="p-5 space-y-3">
        <p className="text-xs font-extrabold text-slate-800">
          Bảng Đối Soát Chi Tiết Giao Dịch Hoàn Tiền ({(refundPage.total || 0).toLocaleString('vi-VN')} giao dịch)
        </p>
        <RefundReconciliationTable rows={refundPage.rows} />
        <ReportPaginationBar
          page={refundPage.page}
          totalPages={refundPage.totalPages}
          total={refundPage.total}
          onPageChange={onRefundPageChange}
        />
      </div>
    </div>
  );
}