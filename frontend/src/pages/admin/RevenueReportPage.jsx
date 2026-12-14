import { useState, useEffect, useRef, useCallback } from 'react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import reportService from '../../shared/api/report.service';
import ReportTimeFilterBar, { getPresetDateTimeRange } from '../../features/reports/ui/ReportTimeFilterBar';
import ReportTier1Financials from '../../features/reports/ui/ReportTier1Financials';
import ReportTier2Trends from '../../features/reports/ui/ReportTier2Trends';
import ReportTier3ServicesInventory from '../../features/reports/ui/ReportTier3ServicesInventory';
import ReportTier4QualityRefunds from '../../features/reports/ui/ReportTier4QualityRefunds';
import ExportExcelPreviewModal from '../../features/reports/ui/ExportExcelPreviewModal';
import {
  RefreshCw,
  FileSpreadsheet,
  BarChart3,
  TrendingUp,
  PackageCheck,
  ShieldCheck
} from 'lucide-react';

const TIER_NAV_ITEMS = [
  { id: 'tier-1', label: 'Tầng 1: Chốt Tài Chính', icon: BarChart3 },
  { id: 'tier-2', label: 'Tầng 2: Xu Hướng Và So Sánh', icon: TrendingUp },
  { id: 'tier-3', label: 'Tầng 3: Dịch Vụ Và Kho', icon: PackageCheck },
  { id: 'tier-4', label: 'Tầng 4: Chất Lượng Và Sự Cố', icon: ShieldCheck }
];

const INITIAL_PAGINATION = Object.freeze({
  ordersPage: 1,
  realPage: 1,
  bonusPage: 1,
  supportPage: 1,
  feedbackPage: 1,
  refundPage: 1
});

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

async function fetchReportPreviewSummary(startDate, endDate, preset, setPreviewData, setLoadingPreview) {
  setLoadingPreview(true);
  try {
    const data = await reportService.getDetailedReport({
      tab: 'all',
      preset,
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
  preset,
  selectedSections,
  controller,
  onSuccess,
  onError,
  onFinish
}) {
  try {
    const { blob, filename } = await reportService.exportRevenueExcel(
      { startDate, endDate, preset, sections: selectedSections.join(',') },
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

function StickyTierNav({ activeTier, onNavigateTier }) {
  return (
    <nav
      aria-label="Điều hướng nhanh 4 tầng báo cáo"
      className="sticky top-16 z-20 bg-white/95 backdrop-blur-xs p-1.5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap gap-1.5"
    >
      {TIER_NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeTier === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigateTier(item.id)}
            className={`flex-1 min-w-[170px] px-3 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function RevenueReportPage({ user, onLogout }) {
  const initialRange = getPresetDateTimeRange('today');

  const [activePreset, setActivePreset] = useState('today');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [periodMeta, setPeriodMeta] = useState(null);
  const [filterError, setFilterError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTier, setActiveTier] = useState('tier-1');

  // Dữ liệu tách riêng theo nhịp tải cuốn chiếu
  const [overviewData, setOverviewData] = useState(null);
  const [revenueData, setRevenueData] = useState(null);
  const [realWalletData, setRealWalletData] = useState(null);
  const [bonusWalletData, setBonusWalletData] = useState(null);
  const [operationsData, setOperationsData] = useState(null);

  const [loadingOverview, setLoadingOverview] = useState(true);
  const [loadingTier3, setLoadingTier3] = useState(false);
  const [loadingTier4, setLoadingTier4] = useState(false);

  const [tier3Activated, setTier3Activated] = useState(false);
  const [tier4Activated, setTier4Activated] = useState(false);

  const tier3TriggerRef = useRef(null);
  const tier4TriggerRef = useRef(null);

  const [filters, setFilters] = useState({
    ordersPaymentStatus: 'ALL',
    realMovementType: 'ALL',
    bonusMovementType: 'ALL',
    supportType: 'INCIDENTS',
    supportStatus: 'ALL'
  });
  const [realSearch, setRealSearch] = useState('');
  const [debouncedRealSearch, setDebouncedRealSearch] = useState('');
  const [bonusSearch, setBonusSearch] = useState('');
  const [debouncedBonusSearch, setDebouncedBonusSearch] = useState('');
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

  // Trì hoãn 300ms khi gõ tìm kiếm sổ tài khoản & sổ khuyến mãi ở Tầng 3
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRealSearch(realSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [realSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedBonusSearch(bonusSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [bonusSearch]);

  const resetRangeState = useCallback(() => {
    setPaging(INITIAL_PAGINATION);
    setOverviewData(null);
    setRevenueData(null);
    setRealWalletData(null);
    setBonusWalletData(null);
    setOperationsData(null);
    setPeriodMeta(null);
    setTier3Activated(false);
    setTier4Activated(false);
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

  // Nhịp 1: Luôn tải ngay Tầng 1 và Tầng 2 (tab=overview)
  useEffect(() => {
    if (!startDate || !endDate) return undefined;
    if (startDate > endDate) {
      setFilterError('Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.');
      return undefined;
    }

    let ignore = false;
    setFilterError('');

    const fetchOverview = async () => {
      setLoadingOverview(true);
      try {
        const res = await reportService.getDetailedReport({
          tab: 'overview',
          preset: activePreset,
          startDate,
          endDate
        });
        if (!ignore && res) {
          setOverviewData(res.overview || null);
          if (res.period) setPeriodMeta(res.period);
        }
      } catch (err) {
        if (!ignore) {
          setFilterError(err.response?.data?.message || err.message || 'Không thể tải báo cáo tổng quan.');
        }
      } finally {
        if (!ignore) setLoadingOverview(false);
      }
    };

    void fetchOverview();
    return () => {
      ignore = true;
    };
  }, [activePreset, startDate, endDate, refreshKey]);

  // Quan sát cuộn (IntersectionObserver) để tự động kích hoạt tải cuốn chiếu Tầng 3 và Tầng 4
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setTier3Activated(true);
      setTier4Activated(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === tier3TriggerRef.current) setTier3Activated(true);
          if (entry.target === tier4TriggerRef.current) setTier4Activated(true);
        }
      },
      { rootMargin: '220px 0px' }
    );

    if (!tier3Activated && tier3TriggerRef.current) observer.observe(tier3TriggerRef.current);
    if (!tier4Activated && tier4TriggerRef.current) observer.observe(tier4TriggerRef.current);

    return () => observer.disconnect();
  }, [tier3Activated, tier4Activated]);

  // Nhịp 2A: Tải Tầng 3 (Hàng bán, Combo, Đơn hàng + 2 sổ độc lập Tài khoản & Khuyến mãi)
  useEffect(() => {
    if (!tier3Activated || !startDate || !endDate || startDate > endDate) return undefined;
    let ignore = false;

    const fetchTier3 = async () => {
      setLoadingTier3(true);
      try {
        const realParams = {
          tab: 'wallets',
          walletType: 'REAL',
          startDate,
          endDate,
          limit: 20,
          movementType: filters.realMovementType,
          realPage: paging.realPage
        };
        if (debouncedRealSearch) realParams.search = debouncedRealSearch;

        const bonusParams = {
          tab: 'wallets',
          walletType: 'BONUS',
          startDate,
          endDate,
          limit: 20,
          movementType: filters.bonusMovementType,
          bonusPage: paging.bonusPage
        };
        if (debouncedBonusSearch) bonusParams.search = debouncedBonusSearch;

        const [revRes, realRes, bonusRes] = await Promise.all([
          reportService.getDetailedReport({
            tab: 'revenue',
            startDate,
            endDate,
            limit: 20,
            ordersPage: paging.ordersPage,
            ordersPaymentStatus: filters.ordersPaymentStatus
          }),
          reportService.getDetailedReport(realParams),
          reportService.getDetailedReport(bonusParams)
        ]);

        if (!ignore) {
          if (revRes?.revenue) setRevenueData(revRes.revenue);
          if (realRes?.wallets?.realWallet) setRealWalletData(realRes.wallets.realWallet);
          if (bonusRes?.wallets?.bonusWallet) setBonusWalletData(bonusRes.wallets.bonusWallet);
        }
      } catch (err) {
        if (!ignore) {
          setFilterError(err.response?.data?.message || err.message || 'Không thể tải dữ liệu Dịch vụ và Kho.');
        }
      } finally {
        if (!ignore) setLoadingTier3(false);
      }
    };

    void fetchTier3();
    return () => {
      ignore = true;
    };
  }, [
    tier3Activated,
    startDate,
    endDate,
    paging.ordersPage,
    paging.realPage,
    paging.bonusPage,
    filters.ordersPaymentStatus,
    filters.realMovementType,
    filters.bonusMovementType,
    debouncedRealSearch,
    debouncedBonusSearch,
    refreshKey
  ]);

  // Nhịp 2B: Tải Tầng 4 (CSAT & Đối soát hoàn tiền) khi đã kích hoạt
  useEffect(() => {
    if (!tier4Activated || !startDate || !endDate || startDate > endDate) return undefined;
    let ignore = false;

    const fetchTier4 = async () => {
      setLoadingTier4(true);
      try {
        const res = await reportService.getDetailedReport({
          tab: 'operations',
          startDate,
          endDate,
          limit: 20,
          supportType: filters.supportType,
          supportStatus: filters.supportStatus,
          supportPage: paging.supportPage,
          feedbackPage: paging.feedbackPage,
          refundPage: paging.refundPage
        });
        if (!ignore && res?.operations) {
          setOperationsData(res.operations);
        }
      } catch (err) {
        if (!ignore) {
          setFilterError(err.response?.data?.message || err.message || 'Không thể tải dữ liệu Chất lượng và Sự cố.');
        }
      } finally {
        if (!ignore) setLoadingTier4(false);
      }
    };

    void fetchTier4();
    return () => {
      ignore = true;
    };
  }, [
    tier4Activated,
    startDate,
    endDate,
    filters.supportType,
    filters.supportStatus,
    paging.supportPage,
    paging.feedbackPage,
    paging.refundPage,
    refreshKey
  ]);

  const handleNavigateTier = (tierId) => {
    setActiveTier(tierId);
    if (tierId === 'tier-3') setTier3Activated(true);
    if (tierId === 'tier-4') {
      setTier3Activated(true);
      setTier4Activated(true);
    }
    const el = document.getElementById(tierId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenExportModal = () => {
    if (!startDate || !endDate || startDate > endDate) {
      setFilterError('Khoảng thời gian không hợp lệ. Vui lòng kiểm tra lại trước khi xuất Excel.');
      return;
    }
    setExportPreviewData(null);
    setIsExportModalOpen(true);
    void fetchReportPreviewSummary(
      startDate,
      endDate,
      activePreset,
      setExportPreviewData,
      setLoadingExportPreview
    );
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
      preset: activePreset,
      selectedSections,
      controller,
      onSuccess: () => setIsExportModalOpen(false),
      onError: setFilterError,
      onFinish: () => setIsExporting(false)
    });
  };

  const handleUpdatePage = (pageKey, nextPage) => {
    setPaging((prev) => ({ ...prev, [pageKey]: nextPage }));
  };

  const handleChangeOrdersPaymentStatus = (val) => {
    setFilters((prev) => ({ ...prev, ordersPaymentStatus: val }));
    setPaging((prev) => ({ ...prev, ordersPage: 1 }));
  };

  const handleChangeRealMovementType = (val) => {
    setFilters((prev) => ({ ...prev, realMovementType: val }));
    setPaging((prev) => ({ ...prev, realPage: 1 }));
  };

  const handleChangeRealSearch = (val) => {
    setRealSearch(val);
    setPaging((prev) => ({ ...prev, realPage: 1 }));
  };

  const handleChangeBonusMovementType = (val) => {
    setFilters((prev) => ({ ...prev, bonusMovementType: val }));
    setPaging((prev) => ({ ...prev, bonusPage: 1 }));
  };

  const handleChangeBonusSearch = (val) => {
    setBonusSearch(val);
    setPaging((prev) => ({ ...prev, bonusPage: 1 }));
  };

  const handleUpdateSupportFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPaging((prev) => ({ ...prev, supportPage: 1 }));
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
                  <RefreshCw className={`w-4 h-4 text-slate-700 ${loadingOverview ? 'animate-spin' : ''}`} />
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
              previousPeriod={overviewData?.comparison || periodMeta}
              filterError={filterError}
              onSelectPreset={handleSelectPreset}
              onChangeStartDate={handleStartDateChange}
              onChangeEndDate={handleEndDateChange}
            />

            <StickyTierNav activeTier={activeTier} onNavigateTier={handleNavigateTier} />

            {/* Tầng 1: Chốt Tài Chính */}
            <ReportTier1Financials overview={overviewData} loading={loadingOverview} />

            {/* Tầng 2: Xu Hướng Và So Sánh */}
            <ReportTier2Trends overview={overviewData} loading={loadingOverview} />

            {/* Tầng 3: Dịch Vụ Và Kho (tự động tải cuốn chiếu khi cuộn tới) */}
            <div ref={tier3TriggerRef}>
              <ReportTier3ServicesInventory
                revenue={revenueData}
                realWallet={realWalletData}
                bonusWallet={bonusWalletData}
                activated={tier3Activated}
                loading={loadingTier3}
                ordersPaymentStatus={filters.ordersPaymentStatus}
                realMovementType={filters.realMovementType}
                realSearchKeyword={realSearch}
                bonusMovementType={filters.bonusMovementType}
                bonusSearchKeyword={bonusSearch}
                onChangeOrdersPaymentStatus={handleChangeOrdersPaymentStatus}
                onOrdersPageChange={(nextPage) => handleUpdatePage('ordersPage', nextPage)}
                onChangeRealMovementType={handleChangeRealMovementType}
                onChangeRealSearch={handleChangeRealSearch}
                onChangeBonusMovementType={handleChangeBonusMovementType}
                onChangeBonusSearch={handleChangeBonusSearch}
                onRealPageChange={(nextPage) => handleUpdatePage('realPage', nextPage)}
                onBonusPageChange={(nextPage) => handleUpdatePage('bonusPage', nextPage)}
              />
            </div>

            {/* Tầng 4: Chất Lượng Và Sự Cố (tự động tải cuốn chiếu khi cuộn tới) */}
            <div ref={tier4TriggerRef}>
              <ReportTier4QualityRefunds
                operations={operationsData}
                activated={tier4Activated}
                loading={loadingTier4}
                supportType={filters.supportType}
                supportStatus={filters.supportStatus}
                onChangeSupportType={(val) => handleUpdateSupportFilter('supportType', val)}
                onChangeSupportStatus={(val) => handleUpdateSupportFilter('supportStatus', val)}
                onSupportPageChange={(nextPage) => handleUpdatePage('supportPage', nextPage)}
                onFeedbackPageChange={(nextPage) => handleUpdatePage('feedbackPage', nextPage)}
                onRefundPageChange={(nextPage) => handleUpdatePage('refundPage', nextPage)}
              />
            </div>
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