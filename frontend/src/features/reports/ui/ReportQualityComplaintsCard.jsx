import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Star, LifeBuoy, ExternalLink, X } from 'lucide-react';
import { formatDateTimeVN, SUPPORT_TYPE_LABELS } from './reportUiHelpers';
import ReportPaginationBar from './ReportPaginationBar';

const STAR_LEVELS = [5, 4, 3, 2, 1];

const INCIDENT_TYPE_OPTIONS = [
  { value: 'INCIDENTS', label: 'Tất cả sự cố và khiếu nại' },
  { value: 'MACHINE_SUPPORT', label: 'Hỗ trợ máy trạm' },
  { value: 'ORDER_DISPUTE', label: 'Khiếu nại đơn hàng' },
];

function IncidentTicketsTable({ rows = [] }) {
  if (rows.length === 0) {
    return (
      <p className="text-xs text-slate-600 text-center py-8">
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
            <th className="py-2.5 px-3">Hội Viên</th>
            <th className="py-2.5 px-3">Máy / Đơn</th>
            <th className="py-2.5 px-3">Nội Dung Và Kết Quả Xử Lý</th>
            <th className="py-2.5 px-3">Người Xử Lý</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((req) => {
            const targetLabel = req.computerName || (req.orderId ? `Đơn #${req.orderId}` : '—');
            return (
              <tr key={`inc-${req.requestId}`} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="tabular-nums font-bold text-slate-900">
                    Phiếu #{req.requestId}
                  </div>
                  <div className="tabular-nums text-xs text-slate-600">
                    {formatDateTimeVN(req.createdAt)}
                  </div>
                </td>
                <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                  {SUPPORT_TYPE_LABELS[req.type] || req.type}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-slate-900">{req.memberName}</div>
                  {req.username && (
                    <div className="tabular-nums text-xs text-slate-600">@{req.username}</div>
                  )}
                </td>
                <td className="py-2.5 px-3 tabular-nums text-slate-800 whitespace-nowrap">
                  {targetLabel}
                </td>
                <td className="py-2.5 px-3 max-w-[320px] space-y-1">
                  <div className="font-medium text-slate-800 break-words">
                    {req.description || req.title || '—'}
                  </div>
                  {req.resolutionNote && (
                    <div className="text-xs text-cyan-800 font-semibold break-words">
                      Xử lý: {req.resolutionNote}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap">
                  {req.resolverName || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function IncidentTicketsModal({
  isOpen,
  supportPage,
  supportType,
  onChangeSupportType,
  onSupportPageChange,
  onClose,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-tickets-modal-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng danh sách phiếu hỗ trợ và khiếu nại"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-cyan-700 shrink-0" />
            <div>
              <h3 id="incident-tickets-modal-title" className="text-base font-black text-slate-900">
                Danh Sách Phiếu Hỗ Trợ &amp; Khiếu Nại (
                {(supportPage.total || 0).toLocaleString('vi-VN')})
              </h3>
              <p className="text-xs text-slate-600 font-medium">
                Toàn bộ phiếu phát sinh trong kỳ báo cáo đang chọn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="tier4-modal-incident-type" className="text-xs font-bold text-slate-700">
              Nhóm:
            </label>
            <select
              id="tier4-modal-incident-type"
              value={supportType}
              onChange={(e) => onChangeSupportType(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 font-bold text-xs outline-none cursor-pointer"
            >
              {INCIDENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng hộp thoại"
              className="w-8 h-8 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200 flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          <IncidentTicketsTable rows={supportPage.rows} />
          <ReportPaginationBar
            page={supportPage.page}
            totalPages={supportPage.totalPages}
            total={supportPage.total}
            onPageChange={onSupportPageChange}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function ReportQualityComplaintsCard({
  summary,
  feedbacks,
  supportPage,
  supportType,
  onFeedbackPageChange,
  onChangeSupportType,
  onSupportPageChange,
}) {
  const [isTicketsModalOpen, setIsTicketsModalOpen] = useState(false);

  const totalReviews = summary.totalReviews || 0;
  const dist = summary.ratingDistribution || {};
  const feedbackRows = feedbacks?.rows || [];
  const totalComplaints = (summary.machineSupportCount || 0) + (summary.orderDisputeCount || 0);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Star className="w-4 h-4 fill-amber-500 text-amber-500 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            1. Chất Lượng Phục Vụ Và Khiếu Nại Khách Hàng
          </h3>
        </div>
        <span className="text-xs font-bold text-slate-700 tabular-nums">
          {totalReviews.toLocaleString('vi-VN')} đánh giá •{' '}
          {totalComplaints.toLocaleString('vi-VN')} phiếu hỗ trợ &amp; khiếu nại
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 border-b border-slate-200">
        <div className="lg:col-span-3 p-5 flex flex-col justify-center gap-2">
          <span className="text-xs font-extrabold text-slate-700">Điểm Hài Lòng (CSAT)</span>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-black tabular-nums text-slate-900">
              {summary.averageRating || '0.0'}
            </span>
            <span className="text-xs font-bold text-slate-700">/ 5.0 sao</span>
          </div>
          <p className="text-xs text-slate-600 font-medium">
            Tổng hợp từ {totalReviews} lượt chấm sao của khách trong kỳ.
          </p>
        </div>

        <div className="lg:col-span-5 p-5 space-y-2">
          <span className="text-xs font-extrabold text-slate-800 block">
            Phân Bố Đánh Giá Từ 1 Đến 5 Sao
          </span>
          {STAR_LEVELS.map((star) => {
            const count = dist[star] || 0;
            const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
            return (
              <div key={`star-${star}`} className="flex items-center gap-3 text-xs">
                <span className="tabular-nums font-bold text-slate-800 w-8">{star}★</span>
                <div className="flex-1 h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <span className="tabular-nums text-slate-700 w-20 text-right">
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
              Hỗ trợ máy trạm:{' '}
              <strong className="tabular-nums text-slate-900">
                {summary.machineSupportCount || 0}
              </strong>{' '}
              phiếu
            </li>
            <li>
              Khiếu nại đơn hàng:{' '}
              <strong className="tabular-nums text-slate-900">
                {summary.orderDisputeCount || 0}
              </strong>{' '}
              phiếu
            </li>
            <li>
              Đánh giá chất lượng:{' '}
              <strong className="tabular-nums text-slate-900">{summary.feedbackCount || 0}</strong>{' '}
              lượt
            </li>
            <li>
              Ca khiếu nại dẫn đến hoàn tiền:{' '}
              <strong className="tabular-nums text-rose-700">
                {summary.complaintRefundCount || 0}
              </strong>{' '}
              ca
            </li>
          </ul>
        </div>
      </div>

      <div className="p-5 pb-6 space-y-3.5">
        <div className="w-full sm:w-[96%] lg:w-[97%] mx-auto space-y-3">
          <p className="text-xs font-extrabold text-slate-800">
            Nhận Xét Đánh Giá Của Khách Hàng ({(feedbacks?.total || 0).toLocaleString('vi-VN')} nhận
            xét)
          </p>
          {feedbackRows.length === 0 ? (
            <p className="text-xs text-slate-600 text-center py-6">
              Chưa có nhận xét đánh giá nào của khách hàng trong kỳ lọc.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-200">
              {feedbackRows.map((fb) => (
                <div
                  key={`fb-${fb.requestId}`}
                  className="py-3 flex flex-wrap items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-900 tabular-nums font-black inline-flex items-center gap-1">
                        {fb.rating ? (
                          <>
                            <span>{fb.rating}</span>
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          </>
                        ) : (
                          'Đánh giá'
                        )}
                      </span>
                      <strong className="text-slate-900">{fb.memberName}</strong>
                      {fb.username && <span className="text-slate-600">@{fb.username}</span>}
                      {fb.computerName && (
                        <span className="text-slate-600 font-medium">• Máy {fb.computerName}</span>
                      )}
                    </div>
                    <p className="text-slate-800 font-medium break-words">
                      {fb.description || fb.title || 'Khách hàng chấm sao không kèm nhận xét.'}
                    </p>
                  </div>
                  <span className="tabular-nums text-slate-600 whitespace-nowrap">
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
      </div>

      <div className="px-5 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-extrabold text-slate-800">
            Phiếu Khiếu Nại Và Hỗ Trợ Trong Kỳ ({(supportPage.total || 0).toLocaleString('vi-VN')})
          </p>
          <p className="text-xs font-medium text-slate-500">
            Xem danh sách chi tiết trong kỳ hoặc chuyển sang quầy để xử lý.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/staff?tab=TICKETS"
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            <span>Mở xử lý tại quầy</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <button
            type="button"
            onClick={() => setIsTicketsModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            <span>Xem danh sách phiếu ({(supportPage.total || 0).toLocaleString('vi-VN')})</span>
          </button>
        </div>
      </div>

      <IncidentTicketsModal
        isOpen={isTicketsModalOpen}
        supportPage={supportPage}
        supportType={supportType}
        onChangeSupportType={onChangeSupportType}
        onSupportPageChange={onSupportPageChange}
        onClose={() => setIsTicketsModalOpen(false)}
      />
    </div>
  );
}
