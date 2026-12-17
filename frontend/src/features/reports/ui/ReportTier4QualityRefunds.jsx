import { Loader2 } from 'lucide-react';
import ReportQualityComplaintsCard from './ReportQualityComplaintsCard';
import ReportRefundAuditCard from './ReportRefundAuditCard';

export default function ReportTier4QualityRefunds({
  operations,
  activated,
  loading,
  supportType,
  onChangeSupportType,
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

      <ReportQualityComplaintsCard
        summary={supportSummary}
        feedbacks={feedbacks}
        supportPage={supportPage}
        supportType={supportType}
        onFeedbackPageChange={onFeedbackPageChange}
        onChangeSupportType={onChangeSupportType}
        onSupportPageChange={onSupportPageChange}
      />

      <ReportRefundAuditCard
        refundSummary={refundSummary}
        supportSummary={supportSummary}
        refundPage={refundPage}
        onRefundPageChange={onRefundPageChange}
      />
    </section>
  );
}