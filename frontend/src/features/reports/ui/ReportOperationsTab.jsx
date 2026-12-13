import { useState } from 'react';
import { Star, LifeBuoy, RotateCcw, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import {
  formatVnd,
  formatDateTimeVN,
  PAYMENT_METHOD_LABELS,
  SUPPORT_TYPE_LABELS,
  SUPPORT_STATUS_META,
  ReportPaginationBar
} from './reportUiHelpers';

const STAR_LEVELS = [5, 4, 3, 2, 1];

const SUPPORT_TYPE_OPTIONS = [
  { value: 'ALL', label: 'Mọi nhóm nguyên nhân' },
  { value: 'MACHINE_SUPPORT', label: 'Hỗ trợ máy trạm' },
  { value: 'ORDER_DISPUTE', label: 'Khiếu nại đơn dịch vụ' },
  { value: 'FEEDBACK', label: 'Đánh giá dịch vụ' }
];

const SUPPORT_STATUS_OPTIONS = [
  { value: 'ALL', label: 'Mọi trạng thái' },
  { value: 'PENDING', label: 'Chờ tiếp nhận' },
  { value: 'IN_PROGRESS', label: 'Đang xử lý' },
  { value: 'RESOLVED', label: 'Đã hoàn thành' },
  { value: 'REJECTED', label: 'Đã từ chối' }
];

function ComplaintAndCsatSummary({ summary }) {
  const totalReviews = summary.totalReviews || 0;
  const dist = summary.ratingDistribution || {};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
      <div className="p-5 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800">Điểm Hài Lòng (CSAT) Trong Kỳ</span>
          <Star className="w-5 h-5 fill-amber-500 text-amber-600" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-black font-mono text-amber-800">
            {summary.averageRating || '0.0'}
          </span>
          <span className="text-xs font-bold text-slate-700">/ 5.0 ({totalReviews} lượt đánh giá)</span>
        </div>
        <p className="text-xs text-slate-600 font-medium">
          Tổng số phiếu ghi nhận trong kỳ: <strong className="text-slate-900">{summary.totalRequests || 0}</strong>
        </p>
      </div>

      <div className="p-5 space-y-2">
        <span className="text-xs font-extrabold text-slate-800 block">Phân Bố Đánh Giá 1–5 Sao</span>
        {STAR_LEVELS.map((star) => {
          const count = dist[star] || 0;
          const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
          return (
            <div key={star} className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold text-slate-800 w-7">{star}★</span>
              <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
              </div>
              <span className="font-mono text-slate-700 w-16 text-right">
                {count} ({pct}%)
              </span>
            </div>
          );
        })}
      </div>

      <div className="p-5 space-y-2">
        <span className="text-xs font-extrabold text-slate-800 block">
          Phân Nhóm Nguyên Nhân Và Tác Động Hoàn Tiền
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
          <li className="text-rose-800 font-semibold">
            Ca khiếu nại dẫn đến hoàn tiền:{' '}
            <strong className="font-mono">{summary.complaintRefundCount || 0} ca</strong> (
            <strong className="font-mono">{formatVnd(summary.complaintRefundAmount)} ₫</strong>)
          </li>
        </ul>
      </div>
    </div>
  );
}

function SupportRequestsTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
        Không có phiếu khiếu nại hoặc đánh giá nào trong kỳ lọc.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
            <th className="py-2.5 px-3">Mã / Thời Gian</th>
            <th className="py-2.5 px-3">Nhóm Nguyên Nhân</th>
            <th className="py-2.5 px-3">Trạng Thái</th>
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Máy / Đơn</th>
            <th className="py-2.5 px-3">Nội Dung Phản Ánh</th>
            <th className="py-2.5 px-3">Kết Quả Xử Lý</th>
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
              <tr key={`support-${req.requestId}`} className="hover:bg-slate-50">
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
                <td className="py-2.5 px-3 max-w-[240px]">
                  {req.rating && <div className="text-amber-800 font-black text-xs">{req.rating} ★</div>}
                  <div className="font-medium text-slate-800 break-words">
                    {req.description || req.title || '—'}
                  </div>
                </td>
                <td className="py-2.5 px-3 max-w-[240px] text-slate-800 font-medium break-words">
                  {req.resolutionNote || '—'}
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

function RefundStatusBadge({ tx }) {
  if (tx.category !== 'REFUND') {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
        Hủy hoàn tiền
      </span>
    );
  }
  if (tx.isReversed) {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200 text-slate-800 border border-slate-300">
        Đã hủy hoàn
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-rose-50 text-rose-800 border border-rose-200">
      Đang hiệu lực
    </span>
  );
}

function formatOriginReference(tx) {
  const refs = [];
  if (tx.ticketId) refs.push(`Phiếu #${tx.ticketId}`);
  if (tx.orderId) refs.push(`Đơn #${tx.orderId}`);
  return refs.join(' • ') || '—';
}

function RefundHistoryTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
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
            <th className="py-2.5 px-3">Phiếu / Đơn Gốc</th>
            <th className="py-2.5 px-3">Hình Thức</th>
            <th className="py-2.5 px-3 text-right">Số Tiền</th>
            <th className="py-2.5 px-3">Lý Do Hoàn Tiền</th>
            <th className="py-2.5 px-3">Nhân Viên Duyệt</th>
            <th className="py-2.5 px-3">Trạng Thái</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((tx) => {
            const isRefund = tx.category === 'REFUND';
            const amountColor = isRefund ? 'text-rose-700' : 'text-emerald-800';
            const signPrefix = isRefund ? '-' : '+';
            return (
              <tr key={`refund-tx-${tx.transactionId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="font-mono font-bold text-slate-900">{tx.txnCode}</div>
                  <div className="font-mono text-xs text-slate-600">{formatDateTimeVN(tx.createdAt)}</div>
                </td>
                <td className="py-2.5 px-3 font-mono font-bold text-sky-900 whitespace-nowrap">
                  {formatOriginReference(tx)}
                </td>
                <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                  {PAYMENT_METHOD_LABELS[tx.paymentMethod] || tx.paymentMethod}
                </td>
                <td className={`py-2.5 px-3 text-right font-mono font-black whitespace-nowrap ${amountColor}`}>
                  {signPrefix}
                  {formatVnd(tx.amount)} ₫
                </td>
                <td className="py-2.5 px-3 text-slate-800 max-w-[300px]">
                  <div className="font-medium break-words">{tx.reason || tx.notes || tx.description || '—'}</div>
                </td>
                <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">{tx.staffName || 'Hệ thống'}</td>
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
  const [showSupportList, setShowSupportList] = useState(false);

  if (loading && !operations) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-slate-700 text-xs">
        <Loader2 className="w-5 h-5 text-emerald-700 animate-spin" />
        <span>Đang tải dữ liệu khiếu nại và đối soát hoàn tiền...</span>
      </div>
    );
  }

  const supportSummary = operations?.supportSummary || operations?.support?.summary || {};
  const supportPage = operations?.support?.requests || { rows: [], total: 0, page: 1, totalPages: 1 };
  const refundSummary = operations?.refunds?.summary || {};
  const refundPage = operations?.refunds?.transactions || { rows: [], total: 0, page: 1, totalPages: 1 };
  const totalSupport = supportPage.total || 0;

  const handleTypeChange = (val) => {
    onChangeSupportType(val);
    setShowSupportList(true);
  };

  const handleStatusChange = (val) => {
    onChangeSupportStatus(val);
    setShowSupportList(true);
  };

  return (
    <div className="space-y-6">
      {/* Khối 1: Tổng Hợp Khiếu Nại Và Mức Độ Hài Lòng (CSAT) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-sky-800" />
            <h2 className="text-sm font-black text-slate-900">
              1. Tổng Hợp Khiếu Nại Và Mức Độ Hài Lòng (CSAT)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="flex items-center gap-1.5">
              <label htmlFor="ops-support-type" className="font-bold text-slate-700">
                Nhóm:
              </label>
              <select
                id="ops-support-type"
                value={supportType}
                onChange={(e) => handleTypeChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
              >
                {SUPPORT_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="ops-support-status" className="font-bold text-slate-700">
                Trạng thái:
              </label>
              <select
                id="ops-support-status"
                value={supportStatus}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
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

        <ComplaintAndCsatSummary summary={supportSummary} />

        <div className="px-5 py-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-700">
            Chi tiết danh sách phiếu phản ánh &amp; đánh giá trong kỳ
          </span>
          <button
            type="button"
            aria-expanded={showSupportList}
            aria-label={showSupportList ? 'Thu gọn danh sách phiếu phản ánh' : 'Mở danh sách phiếu phản ánh trong kỳ'}
            onClick={() => setShowSupportList((prev) => !prev)}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>
              {showSupportList
                ? 'Thu gọn danh sách phiếu phản ánh'
                : `Xem danh sách ${totalSupport.toLocaleString('vi-VN')} phiếu phản ánh trong kỳ`}
            </span>
            {showSupportList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showSupportList && (
          <div className="p-5 border-t border-slate-200">
            <SupportRequestsTable rows={supportPage.rows} />
            <ReportPaginationBar
              page={supportPage.page}
              totalPages={supportPage.totalPages}
              total={supportPage.total}
              onPageChange={onSupportPageChange}
            />
          </div>
        )}
      </section>

      {/* Khối 2: Đối Soát Hoàn Tiền Và Hủy Hoàn Tiền (giữ mở mặc định) */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-700" />
            <h2 className="text-sm font-black text-slate-900">
              2. Đối Soát Hoàn Tiền Và Hủy Hoàn Tiền
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span className="text-rose-700 font-bold">
              Hoàn gộp: -{formatVnd(refundSummary.grossRefundAmount)} ₫ ({refundSummary.refundCount || 0})
            </span>
            <span className="text-emerald-800 font-bold">
              Đã hủy hoàn: +{formatVnd(refundSummary.reversalAmount)} ₫ ({refundSummary.reversalCount || 0})
            </span>
            <span className="text-slate-900 font-black">
              Hoàn thực tế: -{formatVnd(refundSummary.netRefundAmount)} ₫
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 text-xs">
          <div className="px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-slate-700">Tổng hoàn bằng tiền mặt tại quầy:</span>
            <strong className="font-mono text-rose-700">{formatVnd(refundSummary.cashRefundTotal)} ₫</strong>
          </div>
          <div className="px-5 py-3 flex items-center justify-between">
            <span className="font-bold text-slate-700">Tổng hoàn về số dư tài khoản hội viên:</span>
            <strong className="font-mono text-sky-800">{formatVnd(refundSummary.walletRefundTotal)} ₫</strong>
          </div>
        </div>

        <div className="p-5">
          <RefundHistoryTable rows={refundPage.rows} />
          <ReportPaginationBar
            page={refundPage.page}
            totalPages={refundPage.totalPages}
            total={refundPage.total}
            onPageChange={onRefundPageChange}
          />
        </div>
      </section>
    </div>
  );
}