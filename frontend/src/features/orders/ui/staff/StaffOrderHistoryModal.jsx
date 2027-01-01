import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  History,
  RefreshCw,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import orderService from '../../../../shared/api/order.service';
import StaffOrderCard from './StaffOrderCard';

const HISTORY_PAGE_SIZE = 10;
const VN_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

const STATUS_FILTER_OPTIONS = [
  { id: 'ALL', label: 'Tất cả', activeCls: 'bg-slate-900 text-white border-slate-900' },
  { id: 'COMPLETED', label: 'Đã giao', activeCls: 'bg-cyan-700 text-white border-cyan-700' },
  { id: 'CANCELLED', label: 'Đã hủy', activeCls: 'bg-slate-800 text-white border-slate-800' },
];

const TIME_PRESET_OPTIONS = [
  { id: 'TODAY', label: 'Hôm nay' },
  { id: 'YESTERDAY', label: 'Hôm qua' },
  { id: '7D', label: '7 ngày' },
  { id: '30D', label: '30 ngày' },
  { id: 'ALL', label: 'Tất cả' },
  { id: 'CUSTOM', label: 'Tùy chọn' },
];

function getTodayVNString(now = new Date()) {
  return VN_DATE_FORMATTER.format(now);
}

function shiftDateVNString(dateStr, deltaDays) {
  const noon = new Date(`${dateStr}T12:00:00.000+07:00`);
  const shifted = new Date(noon.getTime() + deltaDays * 24 * 60 * 60 * 1000);
  return VN_DATE_FORMATTER.format(shifted);
}

function resolveStatusQueryParam(statusFilter) {
  if (statusFilter === 'COMPLETED') return 'COMPLETED';
  if (statusFilter === 'CANCELLED') return 'CANCELLED';
  return 'COMPLETED,CANCELLED';
}

function resolveCustomDateParams(customStart, customEnd) {
  if (!customStart || !customEnd) {
    return { valid: false, error: '', startDate: null, endDate: null };
  }
  if (customStart > customEnd) {
    return {
      valid: false,
      error: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.',
      startDate: null,
      endDate: null,
    };
  }
  return { valid: true, error: '', startDate: customStart, endDate: customEnd };
}

function resolveHistoryDateParams(timePreset, customStart, customEnd) {
  if (timePreset === 'ALL') {
    return { valid: true, error: '', startDate: null, endDate: null };
  }
  if (timePreset === 'CUSTOM') {
    return resolveCustomDateParams(customStart, customEnd);
  }

  const todayVN = getTodayVNString();
  if (timePreset === 'TODAY') {
    return { valid: true, error: '', startDate: todayVN, endDate: todayVN };
  }
  if (timePreset === 'YESTERDAY') {
    const yesterdayVN = shiftDateVNString(todayVN, -1);
    return { valid: true, error: '', startDate: yesterdayVN, endDate: yesterdayVN };
  }
  const offsetDays = timePreset === '30D' ? -29 : -6;
  return {
    valid: true,
    error: '',
    startDate: shiftDateVNString(todayVN, offsetDays),
    endDate: todayVN,
  };
}

function buildHistoryRequestParams({ statusFilter, dateParams, debouncedSearch, page }) {
  const params = {
    status: resolveStatusQueryParam(statusFilter),
    limit: HISTORY_PAGE_SIZE,
    page,
  };
  if (dateParams.startDate) params.startDate = dateParams.startDate;
  if (dateParams.endDate) params.endDate = dateParams.endDate;
  if (debouncedSearch) params.search = debouncedSearch;
  return params;
}

function useEscapeHistoryModal(isOpen, isBlocked, onClose) {
  useEffect(() => {
    if (!isOpen || isBlocked) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBlocked, onClose]);
}

function useOrderHistoryQuery({
  isOpen,
  statusFilter,
  dateParams,
  debouncedSearch,
  page,
  refreshKey,
  manualRefreshTick,
}) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');

  useEffect(() => {
    if (!isOpen || !dateParams.valid) return undefined;

    let isCancelled = false;
    setLoading(true);
    setFetchError('');

    const params = buildHistoryRequestParams({
      statusFilter,
      dateParams,
      debouncedSearch,
      page,
    });

    void orderService
      .getStaffPendingOrders(params)
      .then((res) => {
        if (isCancelled) return;
        setRows(Array.isArray(res?.orders) ? res.orders : []);
        setTotal(Number(res?.total ?? 0));
      })
      .catch((err) => {
        if (isCancelled) return;
        setFetchError(err.message || 'Không thể tải lịch sử đơn dịch vụ.');
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [
    isOpen,
    statusFilter,
    dateParams.valid,
    dateParams.startDate,
    dateParams.endDate,
    debouncedSearch,
    page,
    refreshKey,
    manualRefreshTick,
  ]);

  return { rows, total, loading, fetchError };
}

function CustomDateRangeInputs({ customStart, customEnd, onStartChange, onEndChange, dateError }) {
  return (
    <div className="space-y-1.5 pt-1">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor="order-history-start-date"
            className="text-xs font-semibold text-slate-600"
          >
            Từ ngày
          </label>
          <input
            id="order-history-start-date"
            type="date"
            value={customStart}
            onChange={(e) => onStartChange(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs tabular-nums text-slate-800 focus:outline-none focus:border-cyan-700"
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="order-history-end-date" className="text-xs font-semibold text-slate-600">
            Đến ngày
          </label>
          <input
            id="order-history-end-date"
            type="date"
            value={customEnd}
            onChange={(e) => onEndChange(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs tabular-nums text-slate-800 focus:outline-none focus:border-cyan-700"
          />
        </div>
      </div>
      {dateError && <p className="text-xs font-semibold text-rose-700">{dateError}</p>}
    </div>
  );
}

function HistoryFilterBar({
  statusFilter,
  onSelectStatus,
  timePreset,
  onSelectTimePreset,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  dateError,
  searchInput,
  onSearchChange,
  onSearchKeyDown,
  onClearSearch,
}) {
  return (
    <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 space-y-2.5 shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          className="flex items-center gap-1.5 flex-wrap"
          role="group"
          aria-label="Lọc trạng thái đơn"
        >
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const isActive = statusFilter === opt.id;
            const cls = isActive
              ? opt.activeCls
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100';
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectStatus(opt.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${cls}`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Tìm kiếm lịch sử đơn dịch vụ"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder="Tìm mã đơn (#123), tên hội viên..."
            className="w-full pl-8 pr-8 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-cyan-700"
          />
          {searchInput && (
            <button
              type="button"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={onClearSearch}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              title="Xóa từ khóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div
        className="flex items-center gap-1.5 flex-wrap"
        role="group"
        aria-label="Lọc khoảng thời gian"
      >
        {TIME_PRESET_OPTIONS.map((opt) => {
          const isActive = timePreset === opt.id;
          const cls = isActive
            ? 'bg-white text-cyan-700 border-cyan-700 shadow-2xs'
            : 'bg-transparent text-slate-600 border-transparent hover:bg-slate-200/60 hover:text-slate-900';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectTimePreset(opt.id)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition cursor-pointer ${cls}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {timePreset === 'CUSTOM' && (
        <CustomDateRangeInputs
          customStart={customStart}
          customEnd={customEnd}
          onStartChange={onCustomStartChange}
          onEndChange={onCustomEndChange}
          dateError={dateError}
        />
      )}
    </div>
  );
}

function HistoryResultsBody({
  loading,
  fetchError,
  rows,
  actionLoadingId,
  onConfirmCash,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  if (loading) {
    return (
      <div className="py-16 text-center text-xs text-slate-500 font-medium">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto text-cyan-700 mb-2" />
        Đang tải lịch sử đơn dịch vụ...
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>{fetchError}</span>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-slate-500 font-medium bg-slate-50 rounded-lg border border-dashed border-slate-200">
        Không tìm thấy đơn dịch vụ nào trong khoảng thời gian và bộ lọc đã chọn.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {rows.map((order) => (
        <StaffOrderCard
          key={order.order_id}
          order={order}
          actionLoadingId={actionLoadingId}
          onConfirmCash={onConfirmCash}
          onOpenRefundModal={onOpenRefundModal}
          onOpenIncidentModal={onOpenIncidentModal}
        />
      ))}
    </div>
  );
}

function HistoryPaginationFooter({ page, totalPages, total, loading, onPrevPage, onNextPage }) {
  return (
    <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between gap-2 text-xs shrink-0 bg-white rounded-b-xl">
      <span className="text-slate-600 font-medium">
        Trang <strong className="text-slate-900 tabular-nums">{page}</strong> / {totalPages} (
        <span className="tabular-nums">{total}</span> đơn)
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={onPrevPage}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trang trước</span>
        </button>
        <button
          type="button"
          disabled={page >= totalPages || loading}
          onClick={onNextPage}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 font-semibold text-xs flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          <span>Trang sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function StaffOrderHistoryModal({
  isOpen,
  isBlocked = false,
  refreshKey = 0,
  actionLoadingId = null,
  onClose,
  onConfirmCash,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [timePreset, setTimePreset] = useState('7D');
  const [customStart, setCustomStart] = useState(() => shiftDateVNString(getTodayVNString(), -6));
  const [customEnd, setCustomEnd] = useState(() => getTodayVNString());
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [manualRefreshTick, setManualRefreshTick] = useState(0);

  useEscapeHistoryModal(isOpen, isBlocked, onClose);

  useEffect(() => {
    const nextSearch = searchInput.trim();
    const timer = setTimeout(() => {
      setDebouncedSearch(nextSearch);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const dateParams = useMemo(
    () => resolveHistoryDateParams(timePreset, customStart, customEnd),
    [timePreset, customStart, customEnd]
  );

  const { rows, total, loading, fetchError } = useOrderHistoryQuery({
    isOpen,
    statusFilter,
    dateParams,
    debouncedSearch,
    page,
    refreshKey,
    manualRefreshTick,
  });

  if (!isOpen) return null;

  const totalPages = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));

  const handleSelectStatus = (nextStatus) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleSelectTimePreset = (nextPreset) => {
    setTimePreset(nextPreset);
    setPage(1);
  };

  const handleCustomStartChange = (val) => {
    setCustomStart(val);
    setPage(1);
  };

  const handleCustomEndChange = (val) => {
    setCustomEnd(val);
    setPage(1);
  };

  const handleSearchChange = (val) => {
    setSearchInput(val);
    setPage(1);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại lịch sử đơn dịch vụ"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-xl max-w-4xl w-full max-h-[88vh] shadow-2xl border border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 rounded-t-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-cyan-700 border border-slate-200 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Lịch sử đơn dịch vụ</h3>
              <p className="text-xs text-slate-500 truncate">
                Tra cứu đơn đã giao, đơn đã hủy và xử lý thu tiền / hoàn tiền / sự cố đơn cũ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Tải lại lịch sử đơn dịch vụ"
              disabled={loading || !dateParams.valid}
              onClick={() => setManualRefreshTick((n) => n + 1)}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-600 hover:text-slate-900 cursor-pointer"
              title="Tải lại lịch sử"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-700' : ''}`} />
            </button>
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              title="Đóng (Esc)"
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bộ lọc trạng thái, thời gian và tìm kiếm server-side */}
        <HistoryFilterBar
          statusFilter={statusFilter}
          onSelectStatus={handleSelectStatus}
          timePreset={timePreset}
          onSelectTimePreset={handleSelectTimePreset}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={handleCustomStartChange}
          onCustomEndChange={handleCustomEndChange}
          dateError={dateParams.error}
          searchInput={searchInput}
          onSearchChange={handleSearchChange}
          onSearchKeyDown={handleSearchKeyDown}
          onClearSearch={handleClearSearch}
        />

        {/* Danh sách kết quả cuộn độc lập */}
        <div className="flex-1 min-h-[240px] overflow-y-auto p-5">
          <HistoryResultsBody
            loading={loading}
            fetchError={fetchError}
            rows={rows}
            actionLoadingId={actionLoadingId}
            onConfirmCash={onConfirmCash}
            onOpenRefundModal={onOpenRefundModal}
            onOpenIncidentModal={onOpenIncidentModal}
          />
        </div>

        {/* Phân trang */}
        <HistoryPaginationFooter
          page={page}
          totalPages={totalPages}
          total={total}
          loading={loading}
          onPrevPage={() => setPage((p) => Math.max(1, p - 1))}
          onNextPage={() => setPage((p) => Math.min(totalPages, p + 1))}
        />
      </div>
    </div>,
    document.body
  );
}
