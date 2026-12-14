import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, X, Download, Loader2, CheckSquare } from 'lucide-react';
import { formatVnd, formatLocalInputDateTime } from './reportUiHelpers';

const EXCEL_SECTIONS = [
  {
    id: 'overview',
    title: 'Sheet 1 — Tổng Quan Doanh Thu Và Giờ Chơi',
    desc: 'Tổng hợp dòng tiền thực thu, chênh lệch tiền mặt tại quầy, so sánh kỳ trước, giờ chơi Tại quán vs Từ xa và doanh thu theo ngày'
  },
  {
    id: 'revenue',
    title: 'Sheet 2 — Đơn Dịch Vụ, Combo Và Phương Thức Thanh Toán',
    desc: 'Tỷ lệ Tiền mặt/VietQR và danh sách chi tiết từng đơn dịch vụ/Combo kèm món đặt'
  },
  {
    id: 'items',
    title: 'Sheet 3 — Hàng Bán, Hoàn Kho Và Cảnh Báo Tồn Kho Thấp',
    desc: 'Xuất bán, kèm Combo, khách hoàn, hoàn lại kho, hủy bỏ, dòng TỔNG CỘNG và danh sách mặt hàng sắp hết'
  },
  {
    id: 'wallets',
    title: 'Sheet 4 — Số Dư Hội Viên Và Tiền Khuyến Mãi',
    desc: 'Chi tiết biến động số dư tài khoản chính và tiền khuyến mãi (tách biệt khỏi doanh thu)'
  },
  {
    id: 'operations',
    title: 'Sheet 5 — Khiếu Nại, Đánh Giá Hài Lòng Và Hoàn Tiền',
    desc: 'Điểm hài lòng (CSAT), phiếu khiếu nại kèm kết quả xử lý và bảng đối soát hoàn tiền theo mã phiếu/đơn gốc'
  }
];

function getSectionMetricLabel(sectionId, previewData) {
  if (!previewData) return 'Đang đồng bộ số liệu...';
  if (sectionId === 'overview') {
    const cash = previewData.overview?.summary?.cashInflow || 0;
    const buckets = previewData.overview?.chartData?.length || 0;
    const unitLabel = previewData.overview?.chartGranularity === 'hourly' ? 'khung giờ' : 'ngày';
    return `Thực thu: ${formatVnd(cash)} ₫ • ${buckets} ${unitLabel}`;
  }
  if (sectionId === 'revenue') {
    const total = previewData.revenue?.serviceOrders?.total || 0;
    return `${total.toLocaleString('vi-VN')} đơn dịch vụ & Combo`;
  }
  if (sectionId === 'items') {
    const count = previewData.revenue?.soldItems?.length || 0;
    return `${count.toLocaleString('vi-VN')} mặt hàng phát sinh bán`;
  }
  if (sectionId === 'wallets') {
    const realCount = previewData.wallets?.realWallet?.transactions?.total || 0;
    const bonusCount = previewData.wallets?.bonusWallet?.transactions?.total || 0;
    return `Tài khoản: ${realCount} GD • Khuyến mãi: ${bonusCount} GD`;
  }
  const supCount = previewData.operations?.support?.requests?.total || 0;
  const refCount = previewData.operations?.refunds?.transactions?.total || 0;
  return `Khiếu nại/CSAT: ${supCount} phiếu • Hoàn tiền: ${refCount} GD`;
}

function ExcelSectionRow({ section, checked, metricLabel, onToggle }) {
  const inputId = `excel-section-${section.id}`;
  const containerClass = checked
    ? 'bg-emerald-50/50 border-emerald-300'
    : 'bg-slate-50 border-slate-200';

  return (
    <div className={`p-3.5 rounded-2xl border transition-colors flex items-start gap-3 ${containerClass}`}>
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(section.id)}
        className="mt-0.5 rounded border-slate-400 text-emerald-700 focus:ring-emerald-700 cursor-pointer"
      />
      <label htmlFor={inputId} className="flex-1 cursor-pointer space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-900">{section.title}</span>
          <span className="text-xs font-mono font-bold text-emerald-800">{metricLabel}</span>
        </div>
        <p className="text-xs text-slate-700 font-medium">{section.desc}</p>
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
        className="fixed inset-0 bg-slate-900/55 cursor-default"
      />

      <div className="relative z-10 bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-excel-modal-title" className="text-base font-black text-slate-900">
                Xem Trước Và Chọn Nội Dung Xuất Excel
              </h3>
              <p className="text-xs font-mono text-slate-700 mt-0.5">
                {formatLocalInputDateTime(startDate)} → {formatLocalInputDateTime(endDate)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseSafe}
            disabled={isExporting}
            className="p-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition cursor-pointer disabled:opacity-40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800">
              Chọn các Sheet đưa vào file (.xlsx) — đã chọn {selectedSections.length}/{EXCEL_SECTIONS.length}
            </span>
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-xs font-bold text-emerald-800 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              <span>{allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</span>
            </button>
          </div>

          {loadingPreview && (
            <div className="px-3.5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold flex items-center gap-2">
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

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-700 font-medium">
            Giới hạn an toàn: tối đa 2.000 dòng mỗi bảng
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCloseSafe}
              disabled={isExporting}
              className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs cursor-pointer transition-colors disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isExporting || selectedSections.length === 0}
              onClick={() => {
                void onConfirmExport(selectedSections);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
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