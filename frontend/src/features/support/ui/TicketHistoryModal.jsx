import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { RefreshCw, History, X, ChevronLeft, ChevronRight } from 'lucide-react';

function TicketHistoryList({ loading, rows }) {
  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 font-medium">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-600 mb-2" />
        Đang tải lịch sử phiếu đã xử lý...
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-slate-400 font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        Chưa có phiếu nào trong mục này.
      </div>
    );
  }

  return rows.map((item) => {
    const isResolved = item.status === 'RESOLVED';
    const badgeCls = isResolved
      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
      : 'bg-rose-100 text-rose-800 border border-rose-200';
    const statusLabel = isResolved ? 'Đã hoàn tất' : 'Đã từ chối';

    return (
      <div
        key={item.request_id}
        className="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/40 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-cyan-400 font-mono text-[11px] font-black">
              {item.computer?.computer_name || 'Tại quầy'}
            </span>
            <span className="tabular-nums text-xs font-bold text-slate-500">
              #{item.request_id}
            </span>
            {item.type === 'ORDER_DISPUTE' && item.order_id && (
              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black tabular-nums">
                Đơn #{item.order_id}
              </span>
            )}
            <span className="text-[11px] text-slate-500 tabular-nums">
              @{item.member?.userInfo?.username || 'hoivien'}
            </span>
          </div>

          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${badgeCls}`}>
            {statusLabel}
          </span>
        </div>

        <p className="text-xs font-extrabold text-slate-900">{item.title}</p>
        {item.description && (
          <p className="text-xs text-slate-600 italic">&ldquo;{item.description}&rdquo;</p>
        )}
        {item.resolution_note && (
          <p className="text-[11px] p-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-medium">
            <strong className="text-slate-900">Ghi chú xử lý:</strong> {item.resolution_note}
          </p>
        )}
        <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums pt-0.5">
          <span>Người xử lý: {item.resolver?.full_name || 'Nhân viên quầy'}</span>
          <span>{new Date(item.updated_at || item.created_at).toLocaleString('vi-VN')}</span>
        </div>
      </div>
    );
  });
}

export default function TicketHistoryModal({
  isOpen,
  onClose,
  filter,
  onSelectFilter,
  page,
  totalPages,
  totalCount,
  rows,
  loading,
  onRefresh,
  onPrevPage,
  onNextPage,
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

  const filterOptions = [
    { id: 'ALL', label: 'Tất cả', activeCls: 'bg-slate-900 text-white' },
    { id: 'RESOLVED', label: 'Đã hoàn tất', activeCls: 'bg-emerald-600 text-white' },
    { id: 'REJECTED', label: 'Đã từ chối', activeCls: 'bg-rose-600 text-white' },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-150">
      <button
        type="button"
        aria-label="Đóng hộp thoại lịch sử phiếu"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-cyan-50 text-cyan-600 border border-cyan-100">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Lịch Sử Yêu Cầu &amp; Khiếu Nại Đã Xử Lý
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                Lưu trữ đầy đủ các phiếu hỗ trợ máy trạm và khiếu nại dịch vụ đã đóng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            {filterOptions.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  filter === f.id
                    ? `${f.activeCls} shadow-xs`
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"
            title="Tải lại lịch sử"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-600' : ''}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[240px]">
          <TicketHistoryList loading={loading} rows={rows} />
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-500 font-medium">
            Trang <strong className="text-slate-900">{page}</strong> / {totalPages} ({totalCount}{' '}
            phiếu)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={onPrevPage}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Trang trước</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={onNextPage}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-bold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Trang sau</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
