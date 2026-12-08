import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, X, Download, Loader2, CheckSquare } from 'lucide-react';
import { formatVnd, formatLocalInputDateTime } from './reportUiHelpers';

const EXCEL_SECTIONS = [
  {
    id: 'overview',
    title: 'Sheet 1 — Tổng Quan & Dòng Tiền Theo Ngày',
    desc: 'KPI 2 hệ quy chiếu kế toán, bảng dòng tiền theo ngày kèm công thức SUM'
  },
  {
    id: 'revenue',
    title: 'Sheet 2 — Chi Tiết Doanh Thu & Phương Thức TT',
    desc: 'Cơ cấu phương thức nạp tiền và danh sách giao dịch doanh thu'
  },
  {
    id: 'items',
    title: 'Sheet 3 — Hàng Hóa Đã Bán & Tồn Kho Hoàn',
    desc: 'SL bán gộp, kèm Combo, SL hoàn, Nhập kho, Hủy bỏ và Doanh thu ròng'
  },
  {
    id: 'wallets',
    title: 'Sheet 4 — Sổ Quỹ Ví Real & Ví Bonus',
    desc: 'Tách riêng sổ Ví Real và sổ Ví Bonus (KHÔNG tính vào doanh thu)'
  },
  {
    id: 'operations',
    title: 'Sheet 5 — Hỗ Trợ, Đánh Giá & Lịch Sử Hoàn Tiền',
    desc: 'Danh sách phiếu hỗ trợ/CSAT và đối chiếu giao dịch REFUND / REFUND_REVERSAL'
  }
];

function getSectionMetricLabel(sectionId, previewData) {
  if (!previewData) return 'Đang đồng bộ số liệu...';
  if (sectionId === 'overview') {
    const cash = previewData.overview?.summary?.cashInflow || 0;
    const days = previewData.overview?.chartData?.length || 0;
    return `Thực thu: ${formatVnd(cash)} ₫ • ${days} ngày`;
  }
  if (sectionId === 'revenue') {
    const total = previewData.revenue?.transactions?.total || 0;
    return `${total.toLocaleString('vi-VN')} giao dịch doanh thu`;
  }
  if (sectionId === 'items') {
    const count = previewData.revenue?.soldItems?.length || 0;
    return `${count.toLocaleString('vi-VN')} mặt hàng phát sinh bán`;
  }
  if (sectionId === 'wallets') {
    const realCount = previewData.wallets?.realWallet?.transactions?.total || 0;
    const bonusCount = previewData.wallets?.bonusWallet?.transactions?.total || 0;
    return `Ví Real: ${realCount} GD • Ví Bonus: ${bonusCount} GD`;
  }
  const supCount = previewData.operations?.support?.requests?.total || 0;
  const refCount = previewData.operations?.refunds?.transactions?.total || 0;
  return `Hỗ trợ: ${supCount} phiếu • Hoàn tiền: ${refCount} GD`;
}

function ExcelSectionRow({ section, checked, metricLabel, onToggle }) {
  const inputId = `excel-section-${section.id}`;
  const containerClass = checked
    ? 'bg-emerald-50/40 border-emerald-200'
    : 'bg-slate-50/60 border-slate-200/80 opacity-75';

  return (
    <div className={`p-3.5 rounded-2xl border transition-all flex items-start gap-3 ${containerClass}`}>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(section.id)}
        className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
      />
      <label htmlFor={inputId} className="flex-1 cursor-pointer space-y-0.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-900">{section.title}</span>
          <span className="text-[11px] font-mono font-bold text-emerald-700">{metricLabel}</span>
        </div>
        <p className="text-[11px] text-slate-500 font-medium">{section.desc}</p>
      </label>
    </div>
  );
}

export default function ExportExcelPreviewModal({
  isOpen,
  onClose,
  startDate,
  endDate,
  previewData,
  loadingPreview,
  isExporting,
  onConfirmExport
}) {
  const [selectedSections, setSelectedSections] = useState(() => EXCEL_SECTIONS.map((s) => s.id));

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const toggleSection = (sectionId) => {
    setSelectedSections((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId]
    );
  };

  const allSelected = selectedSections.length === EXCEL_SECTIONS.length;
  const handleToggleAll = () => {
    setSelectedSections(allSelected ? [] : EXCEL_SECTIONS.map((s) => s.id));
  };

  const handleCloseSafe = () => {
    if (!isExporting) onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-excel-modal-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại xem trước xuất Excel"
        onClick={handleCloseSafe}
        className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs cursor-default"
      />

      <div className="relative z-10 bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-excel-modal-title" className="text-base font-black text-slate-900">
                Xem Trước &amp; Chọn Nội Dung Xuất Excel
              </h3>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                {formatLocalInputDateTime(startDate)} ➔ {formatLocalInputDateTime(endDate)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseSafe}
            disabled={isExporting}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer disabled:opacity-40"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700">
              Chọn các Sheet đưa vào file (.xlsx) — đã chọn {selectedSections.length}/{EXCEL_SECTIONS.length}
            </span>
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>{allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</span>
            </button>
          </div>

          {loadingPreview && (
            <div className="px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Đang tải bản xem trước số lượng bản ghi của 5 sheet...</span>
            </div>
          )}

          <div className="space-y-2.5">
            {EXCEL_SECTIONS.map((sec) => (
              <ExcelSectionRow
                key={sec.id}
                section={sec}
                checked={selectedSections.includes(sec.id)}
                metricLabel={getSectionMetricLabel(sec.id, previewData)}
                onToggle={toggleSection}
              />
            ))}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 font-medium">
            Giới hạn an toàn: tối đa 2.000 dòng / bảng chi tiết
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseSafe}
              disabled={isExporting}
              className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isExporting || selectedSections.length === 0}
              onClick={() => {
                void onConfirmExport(selectedSections);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-300 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang xuất Excel...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Tải File Excel (.xlsx)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}