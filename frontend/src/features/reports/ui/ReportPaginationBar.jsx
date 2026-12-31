import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function ReportPaginationBar({ page = 1, totalPages = 1, total = 0, onPageChange }) {
  if (total <= 0) return null;
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeTotalPages = Math.max(1, Number.parseInt(totalPages, 10) || 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-200 text-xs">
      <span className="text-slate-600 font-medium">
        Tổng <strong className="text-slate-900">{total.toLocaleString('vi-VN')}</strong> bản ghi — Trang{' '}
        <strong className="tabular-nums text-slate-900">{safePage}</strong> / {safeTotalPages}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label="Trang trước"
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-800 font-bold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>
        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label="Trang sau"
          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed text-slate-800 font-bold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}