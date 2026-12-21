import { useState, useEffect, useRef, useCallback } from 'react';
import reportService from '../../../shared/api/report.service';
import { getPresetDateTimeRange } from '../ui/ReportTimeFilterBar';

const REPORT_FILTER_STORAGE_KEY = 'nexus_report_filters_v1';
const VALID_REPORT_TABS = new Set(['overview', 'sessions', 'inventory', 'quality']);
const VALID_DATE_PRESETS = new Set([
  'today',
  'yesterday',
  'this_week',
  'this_month',
  '7d',
  '30d',
  'custom'
]);
const ISO_DATE_OR_DATETIME_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;

const INITIAL_PAGINATION = Object.freeze({
  ordersPage: 1,
  comboOrdersPage: 1,
  realPage: 1,
  bonusPage: 1,
  supportPage: 1,
  feedbackPage: 1,
  refundPage: 1
});

const INITIAL_FILTERS = Object.freeze({
  realMovementType: 'ALL',
  bonusMovementType: 'ALL',
  supportType: 'INCIDENTS'
});

function isValidReportDateString(val) {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  if (!ISO_DATE_OR_DATETIME_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed
    .slice(0, 10)
    .split('-')
    .map((part) => Number.parseInt(part, 10));
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}

function parseSavedReportState(parsed, fallback) {
  if (!parsed || typeof parsed !== 'object') return fallback;
  const activeTab = VALID_REPORT_TABS.has(parsed.activeTab) ? parsed.activeTab : fallback.activeTab;
  const hasValidDates =
    isValidReportDateString(parsed.startDate) &&
    isValidReportDateString(parsed.endDate) &&
    parsed.startDate <= parsed.endDate;

  if (!hasValidDates) {
    return { ...fallback, activeTab };
  }

  const activePreset = VALID_DATE_PRESETS.has(parsed.activePreset) ? parsed.activePreset : 'custom';
  return {
    activeTab,
    activePreset,
    startDate: parsed.startDate.trim(),
    endDate: parsed.endDate.trim()
  };
}

function loadSavedReportState() {
  const defaultRange = getPresetDateTimeRange('today');
  const fallback = {
    activeTab: 'overview',
    activePreset: 'today',
    startDate: defaultRange.startDate,
    endDate: defaultRange.endDate
  };

  try {
    const raw = globalThis.sessionStorage?.getItem(REPORT_FILTER_STORAGE_KEY);
    if (!raw) return fallback;
    return parseSavedReportState(JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

function saveReportStateToSession(state) {
  try {
    globalThis.sessionStorage?.setItem(REPORT_FILTER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

function useDebouncedValue(value, delayMs = 300) {
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(String(value || '').trim());
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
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

function buildWalletQueryParams(walletType, startDate, endDate, movementType, pageKey, page, search) {
  const params = {
    tab: 'wallets',
    walletType,
    startDate,
    endDate,
    limit: 20,
    movementType,
    [pageKey]: page
  };
  if (search) params.search = search;
  return params;
}

export default function useRevenueReport() {
  const [initialState] = useState(loadSavedReportState);
  const [activeTab, setActiveTab] = useState(initialState.activeTab);
  const [activePreset, setActivePreset] = useState(initialState.activePreset);
  const [startDate, setStartDate] = useState(initialState.startDate);
  const [endDate, setEndDate] = useState(initialState.endDate);
  const [periodMeta, setPeriodMeta] = useState(null);
  const [filterError, setFilterError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTier, setActiveTier] = useState('tier-1');

  useEffect(() => {
    saveReportStateToSession({ activeTab, activePreset, startDate, endDate });
  }, [activeTab, activePreset, startDate, endDate]);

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

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [realSearch, setRealSearch] = useState('');
  const [bonusSearch, setBonusSearch] = useState('');
  const debouncedRealSearch = useDebouncedValue(realSearch, 300);
  const debouncedBonusSearch = useDebouncedValue(bonusSearch, 300);
  const [paging, setPaging] = useState(INITIAL_PAGINATION);

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportPreviewData, setExportPreviewData] = useState(null);
  const [loadingExportPreview, setLoadingExportPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const exportAbortRef = useRef(null);

  useEffect(() => () => exportAbortRef.current?.abort(), []);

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

  // Nhịp 1: Tải ngay Tầng 1 và Tầng 2 (tab=overview)
  useEffect(() => {
    if (!startDate || !endDate) return undefined;
    if (startDate > endDate) {
      setFilterError('Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.');
      return undefined;
    }

    let ignore = false;
    setFilterError('');

    const loadOverview = async () => {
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

    void loadOverview();
    return () => {
      ignore = true;
    };
  }, [activePreset, startDate, endDate, refreshKey]);

  // Kích hoạt tải cuốn chiếu Tầng 3 và Tầng 4 bằng IntersectionObserver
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

  // Nhịp 2A: Tải Tầng 3 (Hàng hóa, Combo, Đơn hàng + 2 sổ Ví hội viên & Khuyến mãi)
  useEffect(() => {
    if (!tier3Activated || !startDate || !endDate || startDate > endDate) return undefined;
    let ignore = false;

    const loadTier3 = async () => {
      setLoadingTier3(true);
      try {
        const realParams = buildWalletQueryParams(
          'REAL', startDate, endDate, filters.realMovementType, 'realPage', paging.realPage, debouncedRealSearch
        );
        const bonusParams = buildWalletQueryParams(
          'BONUS', startDate, endDate, filters.bonusMovementType, 'bonusPage', paging.bonusPage, debouncedBonusSearch
        );
        const [revRes, realRes, bonusRes] = await Promise.all([
          reportService.getDetailedReport({
            tab: 'revenue',
            startDate,
            endDate,
            limit: 20,
            orderKind: 'SERVICE',
            ordersPage: paging.ordersPage,
            comboOrdersPage: paging.comboOrdersPage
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
          setFilterError(err.response?.data?.message || err.message || 'Không thể tải dữ liệu Hàng hóa và Kho.');
        }
      } finally {
        if (!ignore) setLoadingTier3(false);
      }
    };

    void loadTier3();
    return () => {
      ignore = true;
    };
  }, [
    tier3Activated,
    startDate,
    endDate,
    paging.ordersPage,
    paging.comboOrdersPage,
    paging.realPage,
    paging.bonusPage,
    filters.realMovementType,
    filters.bonusMovementType,
    debouncedRealSearch,
    debouncedBonusSearch,
    refreshKey
  ]);

  // Nhịp 2B: Tải Tầng 4 (CSAT, Khiếu nại & Đối soát hoàn tiền)
  useEffect(() => {
    if (!tier4Activated || !startDate || !endDate || startDate > endDate) return undefined;
    let ignore = false;

    const loadTier4 = async () => {
      setLoadingTier4(true);
      try {
        const res = await reportService.getDetailedReport({
          tab: 'operations',
          startDate,
          endDate,
          limit: 20,
          supportType: filters.supportType,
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

    void loadTier4();
    return () => {
      ignore = true;
    };
  }, [
    tier4Activated,
    startDate,
    endDate,
    filters.supportType,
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
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenExportModal = () => {
    if (!startDate || !endDate || startDate > endDate) {
      setFilterError('Khoảng thời gian không hợp lệ. Vui lòng kiểm tra lại trước khi xuất Excel.');
      return;
    }
    setExportPreviewData(null);
    setIsExportModalOpen(true);
    void fetchReportPreviewSummary(startDate, endDate, activePreset, setExportPreviewData, setLoadingExportPreview);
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

  return {
    activeTab,
    setActiveTab,
    activePreset,
    startDate,
    endDate,
    periodMeta,
    filterError,
    activeTier,
    overviewData,
    revenueData,
    realWalletData,
    bonusWalletData,
    operationsData,
    loadingOverview,
    loadingTier3,
    loadingTier4,
    tier3Activated,
    tier4Activated,
    tier3TriggerRef,
    tier4TriggerRef,
    filters,
    realSearch,
    bonusSearch,
    isExportModalOpen,
    exportPreviewData,
    loadingExportPreview,
    isExporting,
    setIsExportModalOpen,
    handleRefresh: () => setRefreshKey((prev) => prev + 1),
    handleSelectPreset,
    handleStartDateChange,
    handleEndDateChange,
    handleNavigateTier,
    handleOpenExportModal,
    handleConfirmExport,
    handleUpdatePage,
    handleChangeRealMovementType,
    handleChangeRealSearch,
    handleChangeBonusMovementType,
    handleChangeBonusSearch,
    handleUpdateSupportFilter
  };
}