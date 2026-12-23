import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import FloatingToast from '../../shared/ui/FloatingToast';
import TransactionKpiCards from '../../features/transactions/ui/TransactionKpiCards';
import TransactionFilterBar from '../../features/transactions/ui/TransactionFilterBar';
import TransactionTable from '../../features/transactions/ui/TransactionTable';
import CreateTopUpModal from '../../features/transactions/ui/CreateTopUpModal';
import RefundConfirmModal from '../../features/transactions/ui/RefundConfirmModal';
import TransactionDetailDrawer from '../../features/transactions/ui/TransactionDetailDrawer';
import TransactionService from '../../shared/api/transaction.service';
import { AlertCircle, WifiOff, RefreshCw, Calendar, X, Receipt } from 'lucide-react';

const VALID_TXN_CATEGORIES = new Set([
  'MEMBER_TOPUP',
  'MEMBER_WITHDRAW',
  'SERVICE_SALE',
  'COMBO_PURCHASE',
  'BONUS_TOPUP',
  'BONUS_WITHDRAW',
  'REFUND',
  'REFUND_REVERSAL'
]);
const ISO_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const INITIAL_FILTERS = {
  search: '',
  dateRange: 'all',
  category: 'all',
  paymentMethod: 'all',
  status: 'all',
  startDate: '',
  endDate: ''
};

function parseSafeIsoDay(rawValue) {
  if (typeof rawValue !== 'string') return '';
  const trimmed = rawValue.trim();
  if (!ISO_DAY_PATTERN.test(trimmed)) return '';
  const [y, m, d] = trimmed.split('-').map((n) => Number.parseInt(n, 10));
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d
    ? trimmed
    : '';
}

function formatIsoDayVN(isoDay) {
  if (!isoDay) return '';
  const [y, m, d] = isoDay.split('-');
  return `${d}/${m}/${y}`;
}

function buildInitialFiltersFromSearchParams(searchParams) {
  const rawCategory = String(searchParams.get('category') || '').trim().toUpperCase();
  const category = VALID_TXN_CATEGORIES.has(rawCategory) ? rawCategory : 'all';
  const startDate = parseSafeIsoDay(searchParams.get('startDate'));
  const endDate = parseSafeIsoDay(searchParams.get('endDate'));
  const hasInvalidOrder = Boolean(startDate && endDate && startDate > endDate);

  return {
    ...INITIAL_FILTERS,
    category,
    dateRange: 'all',
    startDate: hasInvalidOrder ? '' : startDate,
    endDate: hasInvalidOrder ? '' : endDate
  };
}

export default function TransactionManagementPage({ user, onLogout }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [transactions, setTransactions] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false);
  const [toast, setToast] = useState(null);

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [refundTxn, setRefundTxn] = useState(null);
  const [filters, setFilters] = useState(() => buildInitialFiltersFromSearchParams(searchParams));
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const showToast = useCallback((payload, type = 'success') => {
    if (typeof payload === 'string') {
      setToast({
        type,
        title: type === 'warning' ? 'Cảnh báo' : type === 'error' ? 'Lỗi' : 'Thành công',
        message: payload
      });
    } else {
      setToast(payload);
    }
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Debounce search query 300ms to prevent redundant API calls
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  // Global Cmd+K / Ctrl+K focus shortcut
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder*="⌘K"]');
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const fetchTransactionsData = useCallback(async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      setLoading(false);
      setError('Thiết bị đang mất kết nối mạng. Vui lòng kiểm tra Wi-Fi / LAN và thử lại.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const hasCustomDateRange = Boolean(filters.startDate || filters.endDate);
      const queryParams = {
        page: currentPage,
        limit: pageSize,
        search: debouncedSearch || undefined,
        dateRange: !hasCustomDateRange && filters.dateRange !== 'all' ? filters.dateRange : undefined,
        startDate: filters.startDate || undefined,
        endDate: filters.endDate || undefined,
        category: filters.category !== 'all' ? filters.category : undefined,
        paymentMethod: filters.paymentMethod !== 'all' ? filters.paymentMethod : undefined,
        status: filters.status !== 'all' ? filters.status : undefined
      };
      const data = await TransactionService.getTransactions(queryParams);
      setTransactions(data.transactions || []);
      setTotalItems(data.total || 0);
      setMetrics(data.metrics || null);
    } catch (err) {
      console.error('Lỗi khi tải giao dịch:', err);
      const errMsg = err?.message || 'Không thể kết nối máy chủ backend. Vui lòng kiểm tra lại dịch vụ.';
      setError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setLoading(false);
    }
  }, [
    currentPage,
    pageSize,
    debouncedSearch,
    filters.dateRange,
    filters.startDate,
    filters.endDate,
    filters.category,
    filters.paymentMethod,
    filters.status,
    showToast
  ]);

  useEffect(() => {
    void fetchTransactionsData();
  }, [fetchTransactionsData]);

  // Online/Offline listener
  useEffect(() => {
    const handleOffline = () => {
      setIsOffline(true);
      showToast({ type: 'error', title: 'Mất kết nối mạng', message: 'Không thể đồng bộ dữ liệu sổ cái khi ngoại tuyến.' });
    };
    const handleOnline = () => {
      setIsOffline(false);
      showToast({ type: 'success', title: 'Đã khôi phục kết nối', message: 'Đang tải lại sổ cái giao dịch...' });
      void fetchTransactionsData();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [fetchTransactionsData, showToast]);

  const clearDateSearchParams = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('startDate');
    nextParams.delete('endDate');
    setSearchParams(nextParams, { replace: true });
  };

  const handleFilterChange = (key, value) => {
    if (key === 'dateRange') {
      setFilters((prev) => ({ ...prev, dateRange: value, startDate: '', endDate: '' }));
      clearDateSearchParams();
      setCurrentPage(1);
      return;
    }
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const handleClearCustomDateRange = () => {
    setFilters((prev) => ({ ...prev, startDate: '', endDate: '' }));
    clearDateSearchParams();
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setDebouncedSearch('');
    setSearchParams({}, { replace: true });
    setCurrentPage(1);
  };

  const handleCreateTopUpSubmit = async (formData) => {
    const { actionType = 'TOPUP', ...payload } = formData;
    const actionMap = {
      TOPUP: { fn: () => TransactionService.createTopUp(payload), msg: 'Nạp tiền tài khoản (Real) tại quầy thành công!' },
      WITHDRAW: { fn: () => TransactionService.createWithdraw(payload), msg: 'Rút điều chỉnh tiền tài khoản (Real) thành công!' },
      BONUS_ADD: { fn: () => TransactionService.createBonusTopUp(payload), msg: 'Tặng tiền Bonus cho hội viên thành công!' },
      BONUS_DEDUCT: { fn: () => TransactionService.createBonusWithdraw(payload), msg: 'Thu hồi tiền Bonus của hội viên thành công!' },
    };
    const handler = actionMap[actionType] || actionMap.TOPUP;
    await handler.fn();
    showToast(handler.msg, 'success');
    await fetchTransactionsData();
  };

  const handleConfirmRefund = async (transaction, reason) => {
    const txnId = transaction.transaction_id || transaction.id;
    await TransactionService.refundTransaction(txnId, reason);
    showToast({
      type: 'success',
      title: 'Hoàn tiền thành công',
      message: `Giao dịch ${transaction.txnCode || `#${txnId}`} đã được hoàn tiền.`
    });
    if (selectedReceipt && (selectedReceipt.transaction_id || selectedReceipt.id) === txnId) {
      setSelectedReceipt(null);
    }
    await fetchTransactionsData();
  };

  const handleExportCsv = () => {
    if (!transactions || transactions.length === 0) {
      showToast('Danh sách giao dịch đang trống, không thể xuất báo cáo.', 'warning');
      return;
    }

    const sanitizeCsvCell = (val) => {
      if (val === null || val === undefined) return '""';
      let str = String(val).trim();
      if (/^[=@+\-\t\r]/.test(str)) str = `'${str}`;
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = ['Mã GD', 'Thời Gian', 'Khách Hàng', 'SĐT', 'Khoản Mục', 'Số Tiền (VNĐ)', 'Phương Thức', 'Trạng Thái', 'Ghi Chú'];
    const csvRows = [
      headers.map(sanitizeCsvCell).join(','),
      ...transactions.map((t) => {
        const catUpper = String(t.category || '').toUpperCase();
        const typeUpper = String(t.type || '').toUpperCase();
        const statusUpper = String(t.status || '').toUpperCase();
        const isRefunded = statusUpper === 'REFUNDED' || statusUpper === 'HOÀN TIỀN' || catUpper === 'REFUND';
        const isNegative = typeUpper === 'EXPENSE' || catUpper === 'MEMBER_WITHDRAW' || isRefunded;
        const rawAmt = Math.abs(Number(t.amount) || 0);
        const signedAmt = isNegative ? -rawAmt : rawAmt;
        return [
          sanitizeCsvCell(t.txnCode || t.txn_code || `TXN-${t.id}`),
          sanitizeCsvCell(t.createdAt || t.created_at || ''),
          sanitizeCsvCell(t.memberName || t.member_name || 'Khách Vãng Lai'),
          sanitizeCsvCell(t.phone || t.member_phone || ''),
          sanitizeCsvCell(t.category || ''),
          sanitizeCsvCell(signedAmt),
          sanitizeCsvCell(t.paymentMethod || t.payment_method || ''),
          sanitizeCsvCell(t.status || ''),
          sanitizeCsvCell(t.notes || '')
        ].join(',');
      })
    ];

    const blob = new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `transactions_ledger_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Đã xuất báo cáo ${transactions.length} giao dịch thành công!`, 'success');
  };

  return (
    <div className="bg-slate-50 font-sans text-slate-900 antialiased min-h-screen overflow-x-hidden">
      <Header user={user} onLogout={onLogout} />
      <Sidebar activeNav="transactions" />
      <FloatingToast toast={toast} onClose={() => setToast(null)} />

      <div className="lg:pl-[240px] w-full min-h-screen overflow-x-hidden">
        <main className="relative pt-20 sm:pt-[88px] min-h-screen bg-slate-50 w-full px-4 sm:px-6 pb-20 flex flex-col justify-between">
          <div className="flex flex-col w-full max-w-7xl mx-auto gap-5 sm:gap-6">
            {/* Banner tiêu đề trang */}
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20 shrink-0">
                  <Receipt className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    Sổ Cái Giao Dịch
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tra cứu, lọc và đối soát toàn bộ giao dịch nạp ví, bán hàng, gói Combo, khuyến mãi và hoàn tiền
                  </p>
                </div>
              </div>
            </div>

            {isOffline && (
              <div className="flex items-center gap-2 p-3.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-semibold shadow-xs">
                <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Thiết bị đang ngoại tuyến. Vui lòng kiểm tra kết nối mạng.</span>
              </div>
            )}

            {error && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold shadow-xs">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void fetchTransactionsData();
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 self-end sm:self-auto shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Thử Lại</span>
                </button>
              </div>
            )}

            <TransactionKpiCards metrics={metrics} loading={loading} dateRange={filters.dateRange} />

            <TransactionFilterBar
              filters={filters}
              onFilterChange={handleFilterChange}
              onExport={handleExportCsv}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
            />

            {(filters.startDate || filters.endDate) && (
              <div className="px-4 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <Calendar className="w-4 h-4 text-sky-700 shrink-0" />
                  <span>
                    Đang lọc khoảng ngày tùy chỉnh:{' '}
                    <strong className="font-mono font-bold">
                      {formatIsoDayVN(filters.startDate) || '...'} → {formatIsoDayVN(filters.endDate) || '...'}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearCustomDateRange}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Xóa khoảng ngày</span>
                </button>
              </div>
            )}

            <TransactionTable
              transactions={transactions}
              totalItems={totalItems}
              currentPage={currentPage}
              pageSize={pageSize}
              loading={loading}
              onPageChange={setCurrentPage}
              onPageSizeChange={(newSize) => {
                setPageSize(newSize);
                setCurrentPage(1);
              }}
              onResetFilters={handleResetFilters}
              onSelectReceipt={(txn) => setSelectedReceipt(txn)}
              onRefundTransaction={(txn) => setRefundTxn(txn)}
            />
          </div>

          <Footer />
        </main>
      </div>

      <CreateTopUpModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateTopUpSubmit}
      />

      {refundTxn && (
        <RefundConfirmModal
          isOpen={Boolean(refundTxn)}
          transaction={refundTxn}
          onClose={() => setRefundTxn(null)}
          onSubmit={handleConfirmRefund}
        />
      )}

      {selectedReceipt && (
        <TransactionDetailDrawer
          transaction={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
          onRefund={(txn) => setRefundTxn(txn)}
        />
      )}
    </div>
  );
}
