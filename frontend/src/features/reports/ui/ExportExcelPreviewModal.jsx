import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileSpreadsheet, X, Download, Loader2, CheckSquare, Info } from 'lucide-react';
import { formatLocalInputDateTime, formatDateTimeVN } from './reportUiHelpers';
import ExcelSheetPreviewRenderer from './ExcelSheetPreviewRenderer';

const EXCEL_SECTIONS = [
  { id: 'overview', sheetTab: '1. Tổng Quan' },
  { id: 'revenue', sheetTab: '2. Đơn Hàng Hóa & Combo' },
  { id: 'items', sheetTab: '3. Hàng Hóa Đã Bán' },
  { id: 'wallets', sheetTab: '4. Ví Hội Viên & Khuyến Mãi' },
  { id: 'operations', sheetTab: '5. Khiếu Nại & Hoàn Tiền' },
];

const DEFAULT_SELECTED_SECTIONS = EXCEL_SECTIONS.map((section) => section.id);

function SheetSelectorChip({ section, checked, onToggle }) {
  const inputId = `excel-section-${section.id}`;
  const chipClass = checked
    ? 'bg-cyan-50 border-cyan-400 text-cyan-900'
    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50';

  return (
    <label
      htmlFor={inputId}
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${chipClass}`}
    >
      <input
        id={inputId}
        type="checkbox"
        checked={checked}
        onChange={() => onToggle(section.id)}
        className="rounded border-slate-400 text-cyan-600 focus:ring-cyan-600 cursor-pointer"
      />
      <span>{section.sheetTab}</span>
    </label>
  );
}

function ExcelPreviewBody({
  loadingPreview,
  selectedCount,
  activeSheet,
  previewData,
  periodText,
  exportedAtText,
}) {
  if (loadingPreview) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-slate-700">
        <Loader2 className="w-6 h-6 animate-spin text-cyan-600" />
        <p className="text-xs font-bold">
          Đang đồng bộ dữ liệu xem trước định dạng bảng tính Excel...
        </p>
      </div>
    );
  }
  if (selectedCount === 0 || !activeSheet) {
    return (
      <div className="py-16 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
        <p className="text-xs font-bold text-slate-800">
          Chưa chọn sheet nào. Hãy tick ít nhất 1 sheet ở thanh trên để xem trước bảng tính và tải
          file Excel.
        </p>
      </div>
    );
  }
  if (!previewData) {
    return (
      <div className="py-16 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
        <p className="text-xs font-bold text-slate-800">
          Chưa có dữ liệu xem trước cho kỳ báo cáo này. Bạn vẫn có thể bấm tải file Excel trực tiếp.
        </p>
      </div>
    );
  }
  return (
    <ExcelSheetPreviewRenderer
      activeSheet={activeSheet}
      previewData={previewData}
      periodText={periodText}
      exportedAtText={exportedAtText}
    />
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
  onConfirmExport,
}) {
  const [selectedSections, setSelectedSections] = useState(() => [...DEFAULT_SELECTED_SECTIONS]);
  const [activeSheet, setActiveSheet] = useState('overview');

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const toggleSection = (sectionId) => {
    setSelectedSections((prev) => {
      const exists = prev.includes(sectionId);
      const next = exists ? prev.filter((id) => id !== sectionId) : [...prev, sectionId];
      if (exists && activeSheet === sectionId) {
        setActiveSheet(next[0] || '');
      } else if (!exists && !activeSheet) {
        setActiveSheet(sectionId);
      }
      return next;
    });
  };

  const allSelected = selectedSections.length === EXCEL_SECTIONS.length;
  const handleToggleAll = () => {
    if (allSelected) {
      setSelectedSections([]);
      setActiveSheet('');
      return;
    }
    const fullIds = EXCEL_SECTIONS.map((s) => s.id);
    setSelectedSections(fullIds);
    setActiveSheet(fullIds[0]);
  };

  const handleCloseSafe = () => {
    if (!isExporting) onClose();
  };

  const visibleTabs = EXCEL_SECTIONS.filter((sec) => selectedSections.includes(sec.id));
  const resolvedSheet = selectedSections.includes(activeSheet)
    ? activeSheet
    : visibleTabs[0]?.id || '';
  const summaryStart = previewData?.overview?.summary?.startDateTime;
  const summaryEnd = previewData?.overview?.summary?.endDateTime;
  const periodText =
    summaryStart && summaryEnd
      ? `${summaryStart} đến ${summaryEnd}`
      : `${formatLocalInputDateTime(startDate)} đến ${formatLocalInputDateTime(endDate)}`;
  const exportedAtText = formatDateTimeVN(new Date());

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

      <div className="relative z-10 bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 id="export-excel-modal-title" className="text-base font-black text-slate-900">
                Xem Trước Định Dạng Bảng Tính Excel (.xlsx)
              </h3>
              <p className="text-xs tabular-nums text-slate-700 mt-0.5">{periodText}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseSafe}
            disabled={isExporting}
            className="p-1.5 rounded-xl text-slate-700 hover:text-slate-900 hover:bg-slate-200 transition cursor-pointer disabled:opacity-40"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 bg-white space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-slate-900">
              Phạm vi Sheet xuất vào file ({selectedSections.length}/{EXCEL_SECTIONS.length})
            </span>
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-xs font-bold text-cyan-700 hover:text-cyan-900 inline-flex items-center gap-1 cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              <span>{allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {EXCEL_SECTIONS.map((sec) => (
              <SheetSelectorChip
                key={sec.id}
                section={sec}
                checked={selectedSections.includes(sec.id)}
                onToggle={toggleSection}
              />
            ))}
          </div>
        </div>

        <div className="px-6 pt-3 pb-0 bg-slate-100 border-b border-slate-300 flex items-center justify-between gap-3 flex-wrap">
          <div
            className="flex items-end gap-1 overflow-x-auto"
            role="tablist"
            aria-label="Danh sách sheet xem trước"
          >
            {visibleTabs.map((sec) => {
              const isActive = sec.id === resolvedSheet;
              const tabClass = isActive
                ? 'bg-white text-cyan-700 border-slate-300 border-b-white -mb-px font-black'
                : 'bg-slate-200/80 text-slate-700 border-transparent hover:bg-slate-200 font-bold';
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveSheet(sec.id)}
                  className={`px-3.5 py-2 rounded-t-lg border text-xs whitespace-nowrap cursor-pointer transition-colors ${tabClass}`}
                >
                  {sec.sheetTab}
                </button>
              );
            })}
          </div>

          <div className="pb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Info className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            <span>Bản xem trước hiển thị tối đa 5 dòng mẫu/bảng</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 bg-slate-50">
          <ExcelPreviewBody
            loadingPreview={loadingPreview}
            selectedCount={selectedSections.length}
            activeSheet={resolvedSheet}
            previewData={previewData}
            periodText={periodText}
            exportedAtText={exportedAtText}
          />
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-700 font-medium">
            File .xlsx xuất đầy đủ dữ liệu theo kỳ đã lọc (giới hạn an toàn: tối đa 2.000 dòng mỗi
            bảng).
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
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-300 disabled:text-slate-600 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors"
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
