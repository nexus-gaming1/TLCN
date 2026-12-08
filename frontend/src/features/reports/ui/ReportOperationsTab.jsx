import { Star, LifeBuoy, RotateCcw, Loader2 } from 'lucide-react';
import {
  formatVnd,
  formatDateTimeVN,
  getCategoryMeta,
  PAYMENT_METHOD_LABELS,
  SUPPORT_TYPE_LABELS,
  SUPPORT_STATUS_META,
  ReportPaginationBar
} from './reportUiHelpers';

const STAR_LEVELS = [5, 4, 3, 2, 1];

const SUPPORT_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Mọi loại phiếu' },
  { value: 'MACHINE_SUPPORT', label: 'Hỗ trợ máy' },
  { value: 'ORDER_DISPUTE', label: 'Khiếu nại đơn' },
  { value: 'FEEDBACK', label: 'Đánh giá CSAT' }
];

const SUPPORT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Mọi trạng thái' },
  { value: 'PENDING', label: 'Chờ tiếp nhận' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã hoàn thành' },
  { value: 'REJECTED', label: 'Đã từ chối' }
];

function CsatSummaryGrid({ summary }) {
  const totalReviews = summary.totalReviews || 0;
  const dist = summary.ratingDistribution || {};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/70 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase text-amber-800">Điểm Hài Lòng (CSAT) Trong Kỳ</span>
          <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-black font-mono text-amber-600">{summary.averageRating || '0.0'}</span>
          <span className="text-xs font-bold text-slate-500">/ 5.0 ({totalReviews} đánh giá)</span>
        </div>
        <div className="text-[11px] text-slate-600 font-medium">
          Hỗ trợ máy: <strong>{summary.machineSupportCount || 0}</strong> • Khiếu nại:{' '}
          <strong>{summary.orderDisputeCount || 0}</strong> • Đánh giá:{' '}
          <strong>{summary.feedbackCount || 0}</strong>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
        <span className="text-[11px] font-bold uppercase text-slate-500 block mb-1">Phân Bố Đánh Giá 1–5 Sao</span>
        {STAR_LEVELS.map((star) => {
          const count = dist[star] || 0;
          const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
          return (
            <div key={star} className="flex items-center gap-2 text-[11px]">
              <span className="font-mono font-bold text-slate-700 w-7">{star}★</span>
              <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
              </div>
              <span className="font-mono text-slate-600 w-12 text-right">{count} ({pct}%)</span>
            </div>
          );
        })}
      </div>

      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-2 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
          <span className="text-[10px] font-bold uppercase text-amber-600 block">Chờ xử lý</span>
          <strong className="font-mono text-base text-slate-900">{summary.pendingCount || 0}</strong>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
          <span className="text-[10px] font-bold uppercase text-sky-600 block">Đang xử lý</span>
          <strong className="font-mono text-base text-slate-900">{summary.inProgressCount || 0}</strong>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
          <span className="text-[10px] font-bold uppercase text-emerald-600 block">Hoàn thành</span>
          <strong className="font-mono text-base text-slate-900">{summary.resolvedCount || 0}</strong>
        </div>
        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
          <span className="text-[10px] font-bold uppercase text-rose-600 block">Từ chối</span>
          <strong className="font-mono text-base text-slate-900">{summary.rejectedCount || 0}</strong>
        </div>
      </div>
    </div>
  );
}

function SupportRequestsTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-400 text-center py-6">
        Không có phiếu hỗ trợ hoặc đánh giá nào trong kỳ lọc.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã / Thời Gian</th>
            <th className="py-2.5 px-3">Loại</th>
            <th className="py-2.5 px-3">Trạng Thái</th>
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Máy / Đơn</th>
            <th className="py-2.5 px-3">Nội Dung / Đánh Giá</th>
            <th className="py-2.5 px-3">Người Xử Lý</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((req) => {
            const statusMeta = SUPPORT_STATUS_META[req.status] || {
              label: req.status,
              badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
            };
            const targetLabel = req.computerName || (req.orderId ? `Đơn #${req.orderId}` : '—');
            return (
              <tr key={req.requestId} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-800">#{req.requestId}</div>
                  <div className="font-mono text-[10px] text-slate-400">{formatDateTimeVN(req.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3 font-bold text-slate-700">
                  {SUPPORT_TYPE_LABELS[req.type] || req.type}
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                    {statusMeta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-800">{req.memberName}</div>
                  {req.username && <div className="font-mono text-[10px] text-slate-400">@{req.username}</div>}
                </td>
                <td className="py-2.5 px-3 font-mono text-slate-700">{targetLabel}</td>
                <td className="py-2.5 px-3 max-w-[260px]">
                  {req.rating && <div className="text-amber-500 font-black text-[11px]">{req.rating} ★</div>}
                  <div className="font-semibold text-slate-800 truncate" title={req.description || req.title}>
                    {req.description || req.title || '—'}
                  </div>
                </td>
                <td className="py-2.5 px-3 text-slate-700">{req.resolverName || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SupportRequestsCard({
  supportSummary,
  supportPage,
  supportType,
  supportStatus,
  onChangeSupportType,
  onChangeSupportStatus,
  onSupportPageChange
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <LifeBuoy className="w-4 h-4 text-sky-600" />
          <h3 className="text-sm font-black text-slate-900">1. Hỗ Trợ, Khiếu Nại &amp; Đánh Giá Khách Hàng</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <label htmlFor="ops-support-type" className="font-bold text-slate-500">
              Loại:
            </label>
            <select
              id="ops-support-type"
              value={supportType}
              onChange={(e) => onChangeSupportType(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-bold text-xs outline-none cursor-pointer"
            >
              {SUPPORT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="ops-support-status" className="font-bold text-slate-500">
              Trạng thái:
            </label>
            <select
              id="ops-support-status"
              value={supportStatus}
              onChange={(e) => onChangeSupportStatus(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-bold text-xs outline-none cursor-pointer"
            >
              {SUPPORT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <CsatSummaryGrid summary={supportSummary} />
      <SupportRequestsTable rows={supportPage.rows} />

      <ReportPaginationBar
        page={supportPage.page}
        totalPages={supportPage.totalPages}
        total={supportPage.total}
        onPageChange={onSupportPageChange}
      />
    </div>
  );
}

function RefundStatusBadge({ tx }) {
  if (tx.category !== 'REFUND') {
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        Bút toán hủy hoàn
      </span>
    );
  }
  if (tx.isReversed) {
    return (
      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-200 text-slate-700 border border-slate-300">
        Đã hủy hoàn
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
      Đang hiệu lực
    </span>
  );
}

function RefundHistoryTable({ rows = [] }) {
  if (rows.length === 0) {
    return <p className="text-xs text-slate-400 text-center py-6">Chưa có giao dịch hoàn tiền nào trong kỳ lọc.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-500 uppercase text-[10px] font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã GD / Thời Gian</th>
            <th className="py-2.5 px-3">Loại</th>
            <th className="py-2.5 px-3">Trạng Thái Hủy</th>
            <th className="py-2.5 px-3">PTTT</th>
            <th className="py-2.5 px-3">Nhân Viên</th>
            <th className="py-2.5 px-3 text-right">Số Tiền</th>
            <th className="py-2.5 px-3">Ghi Chú (Tag Nhập kho / Hủy bỏ)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const meta = getCategoryMeta(tx.category);
            const isRefund = tx.category === 'REFUND';
            const amountColor = isRefund ? 'text-rose-600' : 'text-emerald-700';
            const signPrefix = isRefund ? '-' : '+';
            return (
              <tr key={tx.transactionId} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-800">{tx.txnCode}</div>
                  <div className="font-mono text-[10px] text-slate-400">{formatDateTimeVN(tx.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <RefundStatusBadge tx={tx} />
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-700">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className="py-2.5 px-3 text-slate-700">{tx.staffName}</td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountColor}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 text-slate-700 max-w-[300px]">
                  <div className="font-medium break-words">{tx.notes || tx.description || '—'}</div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RefundHistoryCard({ refundSummary, refundPage, onRefundPageChange }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <RotateCcw className="w-4 h-4 text-rose-600" />
          <h3 className="text-sm font-black text-slate-900">2. Lịch Sử Hoàn Tiền &amp; Hủy Hoàn Tiền</h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="text-rose-600 font-bold">
            Hoàn gộp: -{formatVnd(refundSummary.grossRefundAmount)} ₫ ({refundSummary.refundCount || 0})
          </span>
          <span className="text-emerald-700 font-bold">
            Hủy hoàn: +{formatVnd(refundSummary.reversalAmount)} ₫ ({refundSummary.reversalCount || 0})
          </span>
          <span className="text-slate-900 font-black">
            Hoàn ròng: -{formatVnd(refundSummary.netRefundAmount)} ₫
          </span>
        </div>
      </div>

      <RefundHistoryTable rows={refundPage.rows} />

      <ReportPaginationBar
        page={refundPage.page}
        totalPages={refundPage.totalPages}
        total={refundPage.total}
        onPageChange={onRefundPageChange}
      />
    </div>
  );
}

export default function ReportOperationsTab({
  operations,
  loading,
  supportType,
  supportStatus,
  onChangeSupportType,
  onChangeSupportStatus,
  onSupportPageChange,
  onRefundPageChange
}) {
  if (loading && !operations) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-500 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
        <span>Đang tải dữ liệu Hỗ trợ, Đánh giá &amp; Hoàn tiền...</span>
      </div>
    );
  }

  const supportSummary = operations?.support?.summary || {};
  const supportPage = operations?.support?.requests || { rows: [], total: 0, page: 1, totalPages: 1 };
  const refundSummary = operations?.refunds?.summary || {};
  const refundPage = operations?.refunds?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };

  return (
    <div className="space-y-6">
      <SupportRequestsCard
        supportSummary={supportSummary}
        supportPage={supportPage}
        supportType={supportType}
        supportStatus={supportStatus}
        onChangeSupportType={onChangeSupportType}
        onChangeSupportStatus={onChangeSupportStatus}
        onSupportPageChange={onSupportPageChange}
      />
      <RefundHistoryCard
        refundSummary={refundSummary}
        refundPage={refundPage}
        onRefundPageChange={onRefundPageChange}
      />
    </div>
  );
}