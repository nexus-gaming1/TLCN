import { useState, useEffect } from 'react';
import { Receipt, PlusCircle } from 'lucide-react';
import CustomerLayout from '../../widgets/layouts/customer/CustomerLayout';
import transactionService from '../../shared/api/transaction.service';
import Pagination from '../../shared/ui/Pagination';
import TopUpModal from '../../features/customer-profile/components/TopUpModal';
import {
  DEFAULT_WALLET_FILTERS,
  EMPTY_WALLET_SUMMARY,
  validateWalletDateRange,
  hasActiveWalletFilters,
} from '../../features/customer-profile/components/walletHistoryHelpers';
import {
  WalletSummaryCards,
  WalletFilterBar,
  WalletTransactionsTable,
} from '../../features/customer-profile/components/WalletHistorySections';

const PAGE_LIMIT = 10;

export default function CustomerWalletHistoryPage({ user, onLogout }) {
  const memberId = user?.member_id ?? user?.id ?? user?.user_id;

  const [filters, setFilters] = useState(DEFAULT_WALLET_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    totalItems: 0,
    totalPages: 0,
  });
  const [summary, setSummary] = useState(EMPTY_WALLET_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [isTopUpOpen, setIsTopUpOpen] = useState(false);

  const dateError = validateWalletDateRange(filters.startDate, filters.endDate);
  const activeFilterFlag = hasActiveWalletFilters(filters);

  useEffect(() => {
    if (dateError) {
      setLoading(false);
      return undefined;
    }

    let ignore = false;
    const loadHistory = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await transactionService.getMyTransactions({
          page,
          limit: PAGE_LIMIT,
          category: filters.category,
          paymentMethod: filters.paymentMethod,
          startDate: filters.startDate,
          endDate: filters.endDate,
        });
        if (ignore) return;
        setItems(res.items);
        setPagination(res.pagination);
        setSummary(res.summary);
      } catch (err) {
        if (ignore) return;
        setError(err?.message || 'Đã xảy ra lỗi khi tải lịch sử ví.');
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    void loadHistory();
    return () => {
      ignore = true;
    };
  }, [page, filters, refreshTick, dateError]);

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPage(1);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_WALLET_FILTERS);
    setPage(1);
  };

  const handleRefresh = () => {
    setRefreshTick((prev) => prev + 1);
  };

  const handleCloseTopUp = () => {
    setIsTopUpOpen(false);
    handleRefresh();
  };

  return (
    <CustomerLayout user={user} onLogout={onLogout} activeTab="wallet-history">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Banner tiêu đề trang */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20">
              <Receipt className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Lịch Sử Giao Dịch &amp; Biến Động Ví
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Theo dõi chi tiết nạp ví, chi tiêu qua ví, đơn thanh toán trực tiếp và hoàn tiền của bạn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsTopUpOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-700 hover:to-sky-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Nạp thêm tiền</span>
          </button>
        </div>

        {/* Thanh bộ lọc */}
        <WalletFilterBar
          filters={filters}
          dateError={dateError}
          loading={loading}
          hasFilters={activeFilterFlag}
          onFilterChange={handleFilterChange}
          onReset={handleResetFilters}
          onRefresh={handleRefresh}
        />

        {/* 4 thẻ tóm tắt theo bộ lọc hiện tại */}
        <WalletSummaryCards summary={summary} />

        {/* Bảng lịch sử giao dịch + phân trang */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <WalletTransactionsTable
            items={items}
            loading={loading}
            error={error}
            hasFilters={activeFilterFlag}
            onRetry={handleRefresh}
            onResetFilters={handleResetFilters}
          />

          {!loading && !error && pagination.totalItems > 0 && (
            <Pagination
              currentPage={page}
              totalItems={pagination.totalItems}
              pageSize={PAGE_LIMIT}
              onPageChange={setPage}
              itemLabel="giao dịch"
            />
          )}
        </div>
      </div>

      <TopUpModal isOpen={isTopUpOpen} onClose={handleCloseTopUp} memberId={memberId} />
    </CustomerLayout>
  );
}