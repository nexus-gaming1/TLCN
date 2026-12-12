import { useState, useEffect, useRef, useCallback } from 'react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import reportService from '../../shared/api/report.service';
import ReportTimeFilterBar, { getPresetDateTimeRange } from '../../features/reports/ui/ReportTimeFilterBar';
import ReportOverviewTab from '../../features/reports/ui/ReportOverviewTab';
import ReportRevenueItemsTab from '../../features/reports/ui/ReportRevenueItemsTab';
import ReportWalletLedgerTab from '../../features/reports/ui/ReportWalletLedgerTab';
import ReportOperationsTab from '../../features/reports/ui/ReportOperationsTab';
import ExportExcelPreviewModal from '../../features/reports/ui/ExportExcelPreviewModal';
import {
  RefreshCw,
  FileSpreadsheet,
  BarChart3,
  ReceiptText,
  Wallet,
  LifeBuoy
} from 'lucide-react';

const REPORT_TABS = [
  { id: 'overview', label: 'Tổng Quan Doanh Thu', icon: BarChart3 },
  { id: 'revenue', label: 'Dịch Vụ Và Hàng Bán', icon: ReceiptText },
  { id: 'wallets', label: 'Số Dư Hội Viên Và Khuyến Mãi', icon: Wallet },
  { id: 'operations', label: 'Khiếu Nại Và Hoàn Tiền', icon: LifeBuoy }
];

const EMPTY_TAB_DATA = Object.freeze({
  overview: null,
  revenue: null,
  wallets: null,
  operations: null
});

const INITIAL_PAGINATION = Object.freeze({
  ordersPage: 1,
  realPage: 1,
  bonusPage: 1,
  supportPage: 1,
  refundPage: 1
});

function buildTabRequestParams(activeTab, baseRange, filters, paging, debouncedSearch) {
  const params = {
    tab: activeTab,
    startDate: baseRange.startDate,
    endDate: baseRange.endDate,
    limit: 20
  };

  if (activeTab === 'revenue') {
    params.ordersPage = paging.ordersPage;
  } else if (activeTab === 'wallets') {
    params.walletType = filters.walletType;
    params.movementType = filters.movementType;
    if (debouncedSearch) params.search = debouncedSearch;
    params.realPage = paging.realPage;
    params.bonusPage = paging.bonusPage;
  } else if (activeTab === 'operations') {
    params.supportType = filters.supportType;
    params.supportStatus = filters.supportStatus;
    params.supportPage = paging.supportPage;
    params.refundPage = paging.refundPage;
  }

  return params;
}

function triggerBlobDownload(blob, filename) {
  const downloadUrl = globalThis.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  globalThis.URL.revokeObjectURL(downloadUrl);
}

async function fetchReportPreviewSummary(startDate, endDate, setPreviewData, setLoadingPreview) {
  setLoadingPreview(true);
  try {
    const data = await reportService.getDetailedReport({
      tab: 'all',
      startDate,
      endDate,
      limit: 5
    });
    setPreviewData(data);
  } catch {
    setPreviewData(null);
  } finally {
    setLoadingPreview(false);
  }
}

async function executeExcelDownload({
  startDate,
  endDate,
  selectedSections,
  controller,
  onSuccess,
  onError,
  onFinish
}) {
  try {
    const { blob, filename } = await reportService.exportRevenueExcel(
      { startDate, endDate, sections: selectedSections.join(',') },
      controller.signal
    );
    triggerBlobDownload(blob, filename);
    onSuccess();
  } catch (err) {
    if (err.name !== 'AbortError') {
      onError(err.message || 'Có lỗi xảy ra khi xuất file báo cáo Excel.');
    }
  } finally {
    if (!controller.signal.aborted) {
      onFinish();
    }
  }
}

function ReportTabContent({
  activeTab,
  tabData,
  loading,
  filters,
  walletSearch,
  onUpdateFilter,
  onChangeWalletType,
  onChangeMovementType,
  onChangeWalletSearch,
  onUpdatePage
}) {
  if (activeTab === 'overview') {
    return <ReportOverviewTab overview={tabData.overview} loading={loading} />;
  }
  if (activeTab === 'revenue') {
    return (
      <ReportRevenueItemsTab
        revenue={tabData.revenue}
        loading={loading}
        onOrdersPageChange={(nextPage) => onUpdatePage('ordersPage', nextPage)}
      />
    );
  }
  if (activeTab === 'wallets') {
    return (
      <ReportWalletLedgerTab
        wallets={tabData.wallets}
        loading={loading}
        walletType={filters.walletType}
        movementType={filters.movementType}
        searchKeyword={walletSearch}
        onChangeWalletType={onChangeWalletType}
        onChangeMovementType={onChangeMovementType}
        onChangeSearch={onChangeWalletSearch}
        onRealPageChange={(nextPage) => onUpdatePage('realPage', nextPage)}
        onBonusPageChange={(nextPage) => onUpdatePage('bonusPage', nextPage)}
      />
    );
  }
  return (
    <ReportOperationsTab
      operations={tabData.operations}
      loading={loading}
      supportType={filters.supportType}
      supportStatus={filters.supportStatus}
      onChangeSupportType={(val) => onUpdateFilter('supportType', val, 'supportPage')}
      onChangeSupportStatus={(val) => onUpdateFilter('supportStatus', val, 'supportPage')}
      onSupportPageChange={(nextPage) => onUpdatePage('supportPage', nextPage)}
      onRefundPageChange={(nextPage) => onUpdatePage('refundPage', nextPage)}
    />
  );
}

export default function RevenueReportPage({ user, onLogout }) {
  const initialRange = getPresetDateTimeRange('7d');

  const [activeTab, setActiveTab] = useState('overview');
  const [activePreset, setActivePreset] = useState('7d');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [periodMeta, setPeriodMeta] = useState(null);
  const [filterError, setFilterError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const [tabData, setTabData] = useState(EMPTY_TAB_DATA);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    walletType: 'ALL',
    movementType: 'ALL',
    supportType: 'ALL',
    supportStatus: 'ALL'
  });
  const [walletSearch, setWalletSearch] = useState('');
  const [debouncedWalletSearch, setDebouncedWalletSearch] = useState('');
  const [paging, setPaging] = useState(INITIAL_PAGINATION);

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportPreviewData, setExportPreviewData] = useState(null);
  const [loadingExportPreview, setLoadingExportPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      exportAbortRef.current?.abort();
    };
  }, []);

  // Trì hoãn 300ms khi gõ tìm kiếm ở Tab 3 để tránh gọi API liên tục theo từng ký tự
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedWalletSearch(walletSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [walletSearch]);

  const resetRangeState = useCallback(() => {
    setPaging(INITIAL_PAGINATION);
    setTabData(EMPTY_TAB_DATA);
    setPeriodMeta(null);
  }, []);

  const handleSelectPreset = (presetId) => {
    const range = getPresetDateTimeRange(presetId);
    setFilterError('');
    setActivePreset(presetId);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    resetRangeState();
  };

  const handleStartDateChange = (nextVal) => {
    setActivePreset('custom');
    setStartDate(nextVal);
    resetRangeState();
  };

  const handleEndDateChange = (nextVal) => {
    setActivePreset('custom');
    setEndDate(nextVal);
    resetRangeState();
  };

  useEffect(() => {
    if (!startDate || !endDate) return undefined;
    if (startDate > endDate) {
      setFilterError('Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.');
      return undefined;
    }

    let ignore = false;
    setFilterError('');

    const fetchActiveTab = async () => {
      setLoading(true);
      try {
        const params = buildTabRequestParams(
          activeTab,
          { startDate, endDate },
          filters,
          paging,
          debouncedWalletSearch
        );
        const res = await reportService.getDetailedReport(params);
        if (!ignore && res) {
          setTabData((prev) => ({ ...prev, [activeTab]: res[activeTab] }));
          if (res.period) setPeriodMeta(res.period);
        }
      } catch (err) {
        if (!ignore) {
          setFilterError(err.response?.data?.message || err.message || 'Không thể tải báo cáo thống kê.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    void fetchActiveTab();
    return () => {
      ignore = true;
    };
  }, [activeTab, startDate, endDate, filters, paging, debouncedWalletSearch, refreshKey]);

  const handleOpenExportModal = () => {
    if (!startDate || !endDate || startDate > endDate) {
      setFilterError('Khoảng thời gian không hợp lệ. Vui lòng kiểm tra lại trước khi xuất Excel.');
      return;
    }
    setExportPreviewData(null);
    setIsExportModalOpen(true);
    void fetchReportPreviewSummary(startDate, endDate, setExportPreviewData, setLoadingExportPreview);
  };

  const handleConfirmExport = async (selectedSections) => {
    if (isExporting || selectedSections.length === 0) return;
    setIsExporting(true);
    setFilterError('');

    const controller = new AbortController();
    exportAbortRef.current = controller;

    await executeExcelDownload({
      startDate,
      endDate,
      selectedSections,
      controller,
      onSuccess: () => setIsExportModalOpen(false),
      onError: setFilterError,
      onFinish: () => setIsExporting(false)
    });
  };

  const handleUpdateFilter = (key, value, pageKey) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPaging((prev) => ({ ...prev, [pageKey]: 1 }));
  };

  const handleChangeWalletType = (val) => {
    setFilters((prev) => ({ ...prev, walletType: val }));
    setPaging((prev) => ({ ...prev, realPage: 1, bonusPage: 1 }));
  };

  const handleChangeMovementType = (val) => {
    setFilters((prev) => ({ ...prev, movementType: val }));
    setPaging((prev) => ({ ...prev, realPage: 1, bonusPage: 1 }));
  };

  const handleChangeWalletSearch = (val) => {
    setWalletSearch(val);
    setPaging((prev) => ({ ...prev, realPage: 1, bonusPage: 1 }));
  };

  const handleUpdatePage = (pageKey, nextPage) => {
    setPaging((prev) => ({ ...prev, [pageKey]: nextPage }));
  };

  return (
    <div className="bg-background font-sans text-on-surface antialiased min-h-screen">
      <Header user={user} onLogout={onLogout} />
      <Sidebar activeNav="reports" />

      <div className="lg:pl-[240px]">
        <main className="relative pt-16 pb-20 min-h-screen bg-[#F8F9FA] w-full px-6 sm:px-8 py-6 flex flex-col justify-between">
          <div className="flex flex-col w-full gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">
                  Báo Cáo Thống Kê
                </h1>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setRefreshKey((prev) => prev + 1)}
                  className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs p-2.5 rounded-xl border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                  title="Làm mới dữ liệu báo cáo"
                  aria-label="Làm mới dữ liệu báo cáo"
                >
                  <RefreshCw className={`w-4 h-4 text-slate-700 ${loading ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={handleOpenExportModal}
                  disabled={Boolean(filterError)}
                  aria-label="Mở hộp thoại xem trước và xuất Excel"
                  className="bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <FileSpreadsheet className="w-4 h-4 text-white" />
                  <span>Xem trước &amp; Xuất Excel</span>
                </button>
              </div>
            </div>

            <ReportTimeFilterBar
              activePreset={activePreset}
              startDate={startDate}
              endDate={endDate}
              previousPeriod={periodMeta || tabData.overview?.comparison}
              filterError={filterError}
              onSelectPreset={handleSelectPreset}
              onChangeStartDate={handleStartDateChange}
              onChangeEndDate={handleEndDateChange}
            />

            <div className="bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap gap-1.5">
              {REPORT_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <ReportTabContent
              activeTab={activeTab}
              tabData={tabData}
              loading={loading}
              filters={filters}
              walletSearch={walletSearch}
              onUpdateFilter={handleUpdateFilter}
              onChangeWalletType={handleChangeWalletType}
              onChangeMovementType={handleChangeMovementType}
              onChangeWalletSearch={handleChangeWalletSearch}
              onUpdatePage={handleUpdatePage}
            />
          </div>

          <ExportExcelPreviewModal
            isOpen={isExportModalOpen}
            onClose={() => setIsExportModalOpen(false)}
            startDate={startDate}
            endDate={endDate}
            previewData={exportPreviewData}
            loadingPreview={loadingExportPreview}
            isExporting={isExporting}
            onConfirmExport={handleConfirmExport}
          />

          <Footer />
        </main>
      </div>
    </div>
  );
}