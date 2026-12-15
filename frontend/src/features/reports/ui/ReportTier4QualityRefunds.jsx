import { useState } from 'react';
import { Star, RotateCcw, LifeBuoy, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import {
  formatVnd,
  formatDateTimeVN,
  PAYMENT_METHOD_LABELS,
  SUPPORT_TYPE_LABELS,
  SUPPORT_STATUS_META,
  ReportPaginationBar
} from './reportUiHelpers';

const STAR_LEVELS = [5, 4, 3, 2, 1];

const INCIDENT_TYPE_OPTIONS = [
  { value: 'INCIDENTS', label: 'Tất cả sự cố và khiếu nại' },
  { value: 'MACHINE_SUPPORT', label: 'Hỗ trợ máy trạm' },
  { value: 'ORDER_DISPUTE', label: 'Khiếu nại đơn dịch vụ' }
];

const INCIDENT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Mọi trạng thái' },
  { value: 'PENDING', label: 'Chờ tiếp nhận' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã hoàn thành' },
  { value: 'REJECTED', label: 'Đã từ chối' }
];

function IncidentTicketsTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-6">
        Không có phiếu khiếu nại hay hỗ trợ nào khớp bộ lọc.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã / Thời Gian</th>
            <th className="py-2.5 px-3">Nhóm Yêu Cầu</th>
            <th className="py-2.5 px-3">Trạng Thái</th>
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Máy / Đơn</th>
            <th className="py-2.5 px-3">Nội Dung Và Kết Quả Xử Lý</th>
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
              <tr key={`inc-${req.requestId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-900">Phiếu #{req.requestId}</div>
                  <div className="font-mono text-xs text-slate-600">{formatDateTimeVN(req.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3 font-bold text-slate-800">
                  {SUPPORT_TYPE_LABELS[req.type] || req.type}
                </td>
                <td className="py-2.5 px-3">
                  <span className={`px-2 py-0.5 rounded-md text-xs font-bold border ${statusMeta.badgeClass}`}>
                    {statusMeta.label}
                  </span>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{req.memberName}</div>
                  {req.username && <div className="font-mono text-xs text-slate-600">@{req.username}</div>}
                </td>
                <td className="py-2.5 px-3 font-mono text-slate-800 whitespace-nowrap">{targetLabel}</td>
                <td className="py-2.5 px-3 max-w-[280px] space-y-1">
                  <div className="font-medium text-slate-800 break-words">{req.description || req.title || '—'}</div>
                  {req.resolutionNote && (
                    <div className="text-xs text-emerald-800 font-semibold break-words">
                      Xử lý: {req.resolutionNote}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">{req.resolverName || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function QualityAndComplaintsBlock({
  summary,
  feedbacks,
  supportPage,
  supportType,
  supportStatus,
  onFeedbackPageChange,
  onChangeSupportType,
  onChangeSupportStatus,
  onSupportPageChange
}) {
  const [showIncidents, setShowIncidents] = useState(false);

  const totalReviews = summary.totalReviews || 0;
  const dist = summary.ratingDistribution || {};
  const feedbackRows = feedbacks?.rows || [];
  const totalComplaints = (summary.machineSupportCount || 0) + (summary.orderDisputeCount || 0);

  const handleIncidentTypeChange = (val) => {
    onChangeSupportType(val);
    setShowIncidents(true);
  };

  const handleIncidentStatusChange = (val) => {
    onChangeSupportStatus(val);
    setShowIncidents(true);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="w-4 h-4 fill-amber-500 text-amber-600 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            1. Chất Lượng Phục Vụ Và Khiếu Nại Khách Hàng
          </h3>
        </div>
        <span className="text-xs font-bold text-slate-700 font-mono">
          {totalReviews.toLocaleString('vi-VN')} đánh giá • {totalComplaints.toLocaleString('vi-VN')} phiếu hỗ trợ &amp; khiếu nại
        </span>
      </div>

      {/* CSAT 1-5 sao + Thống kê phân nhóm khiếu nại & hỗ trợ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="lg:col-span-3 p-5 flex flex-col justify-center gap-2">
          <span className="text-xs font-extrabold text-slate-700">Điểm Hài Lòng (CSAT)</span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black font-mono text-amber-800">
              {summary.averageRating || '0.0'}
            </span>
            <span className="text-xs font-bold text-slate-700">/ 5.0 sao</span>
          </div>
          <p className="text-xs text-slate-600 font-medium">
            Tổng hợp từ {totalReviews} lượt chấm sao của khách trong kỳ.
          </p>
        </div>

        <div className="lg:col-span-5 p-5 space-y-2">
          <span className="text-xs font-extrabold text-slate-800 block">Phân Bố Đánh Giá Từ 1 Đến 5 Sao</span>
          {STAR_LEVELS.map((star) => {
            const count = dist[star] || 0;
            const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
            return (
              <div key={`star-${star}`} className="flex items-center gap-3 text-xs">
                <span className="font-mono font-bold text-slate-800 w-8">{star}★</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <span className="font-mono text-slate-700 w-20 text-right">
                  {count} ({pct}%)
                </span>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-4 p-5 space-y-2">
          <span className="text-xs font-extrabold text-slate-800 block">
            Phân Nhóm Phiếu Khiếu Nại Và Hỗ Trợ
          </span>
          <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
            <li>
              Hỗ trợ máy trạm: <strong className="font-mono text-slate-900">{summary.machineSupportCount || 0}</strong> phiếu
            </li>
            <li>
              Khiếu nại đơn dịch vụ: <strong className="font-mono text-slate-900">{summary.orderDisputeCount || 0}</strong> phiếu
            </li>
            <li>
              Đánh giá dịch vụ: <strong className="font-mono text-slate-900">{summary.feedbackCount || 0}</strong> lượt
            </li>
            <li>
              Đã hoàn thành xử lý: <strong className="font-mono text-emerald-800">{summary.resolvedCount || 0}</strong> phiếu
            </li>
          </ul>
        </div>
      </div>

      {/* Danh sách nhận xét của khách hàng (FEEDBACK) */}
      <div className="p-5 space-y-3">
        <p className="text-xs font-extrabold text-slate-800">
          Nhận Xét Đánh Giá Của Khách Hàng ({(feedbacks?.total || 0).toLocaleString('vi-VN')} nhận xét)
        </p>

        {feedbackRows.length === 0 ? (
          <p className="text-xs text-slate-600 text-center py-6">
            Chưa có nhận xét đánh giá nào của khách hàng trong kỳ lọc.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-200">
            {feedbackRows.map((fb) => (
              <div key={`fb-${fb.requestId}`} className="py-3 flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-mono font-black">
                      {fb.rating ? `${fb.rating} ★` : 'Đánh giá'}
                    </span>
                    <strong className="text-slate-900">{fb.memberName}</strong>
                    {fb.username && <span className="font-mono text-slate-600">@{fb.username}</span>}
                    {fb.computerName && (
                      <span className="text-slate-600 font-medium">• Máy {fb.computerName}</span>
                    )}
                  </div>
                  <p className="text-slate-800 font-medium break-words">
                    {fb.description || fb.title || 'Khách hàng chấm sao không kèm nhận xét.'}
                  </p>
                </div>
                <span className="font-mono text-slate-600 whitespace-nowrap">
                  {formatDateTimeVN(fb.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}

        <ReportPaginationBar
          page={feedbacks?.page || 1}
          totalPages={feedbacks?.totalPages || 1}
          total={feedbacks?.total || 0}
          onPageChange={onFeedbackPageChange}
        />
      </div>

      {/* Tra cứu chi tiết Phiếu khiếu nại và hỗ trợ (nằm gọn trong Khối 1) */}
      <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800">
            <LifeBuoy className="w-4 h-4 text-sky-800" />
            <span>Phiếu khiếu nại và hỗ trợ ({(supportPage.total || 0).toLocaleString('vi-VN')})</span>
          </span>

          <div className="flex items-center gap-1.5">
            <label htmlFor="tier4-incident-type" className="font-bold text-slate-700">
              Nhóm:
            </label>
            <select
              id="tier4-incident-type"
              value={supportType}
              onChange={(e) => handleIncidentTypeChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
            >
              {INCIDENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="tier4-incident-status" className="font-bold text-slate-700">
              Trạng thái:
            </label>
            <select
              id="tier4-incident-status"
              value={supportStatus}
              onChange={(e) => handleIncidentStatusChange(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
            >
              {INCIDENT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={showIncidents}
          aria-label={showIncidents ? 'Thu gọn danh sách phiếu khiếu nại và hỗ trợ' : 'Mở xem danh sách phiếu khiếu nại và hỗ trợ'}
          onClick={() => setShowIncidents((prev) => !prev)}
          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <span>
            {showIncidents ? 'Thu gọn phiếu khiếu nại và hỗ trợ' : 'Xem chi tiết phiếu khiếu nại và hỗ trợ'}
          </span>
          {showIncidents ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {showIncidents && (
        <div className="p-5 border-t border-slate-200">
          <IncidentTicketsTable rows={supportPage.rows} />
          <ReportPaginationBar
            page={supportPage.page}
            totalPages={supportPage.totalPages}
            total={supportPage.total}
            onPageChange={onSupportPageChange}
          />
        </div>
      )}
    </div>
  );
}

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

export default function ReportTier4QualityRefunds({
  operations,
  activated,
  loading,
  supportType,
  supportStatus,
  onChangeSupportType,
  onChangeSupportStatus,
  onSupportPageChange,
  onFeedbackPageChange,
  onRefundPageChange
}) {
  if (!activated || (loading && !operations)) {
    return (
      <section
        id="tier-4"
        className="scroll-mt-32 bg-white p-10 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs"
      >
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải dữ liệu chất lượng phục vụ và đối soát hoàn tiền...</span>
      </section>
    );
  }

  const supportSummary = operations?.supportSummary || operations?.support?.summary || {};
  const feedbacks = operations?.feedbacks || { rows: [], total: 0, page: 1, totalPages: 1 };
  const supportPage = operations?.support?.requests || { rows: [], total: 0, page: 1, totalPages: 1 };
  const refundSummary = operations?.refunds?.summary || {};
  const refundPage = operations?.refunds?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };

  return (
    <section id="tier-4" className="scroll-mt-32 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-black text-slate-900">
          Tầng 4 — Chất Lượng Phục Vụ Và Đối Soát Giao Dịch Hoàn Tiền
        </h2>
        <span className="text-xs font-medium text-slate-600">
          Tách bạch chăm sóc khách hàng (CSAT &amp; Khiếu nại) với đối soát tài chính hoàn tiền
        </span>
      </div>

      {/* Khối 1 độc lập: Chất Lượng Phục Vụ Và Khiếu Nại Khách Hàng */}
      <QualityAndComplaintsBlock
        summary={supportSummary}
        feedbacks={feedbacks}
        supportPage={supportPage}
        supportType={supportType}
        supportStatus={supportStatus}
        onFeedbackPageChange={onFeedbackPageChange}
        onChangeSupportType={onChangeSupportType}
        onChangeSupportStatus={onChangeSupportStatus}
        onSupportPageChange={onSupportPageChange}
      />

      {/* Khối 2 độc lập: Đối Soát Giao Dịch Hoàn Tiền Và Hủy Hoàn */}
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

        {/* 4 thẻ đối soát tài chính hoàn tiền */}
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

        {/* Bảng đối soát chi tiết giao dịch hoàn tiền */}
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
    </section>
  );
}