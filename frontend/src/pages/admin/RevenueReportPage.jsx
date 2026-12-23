import { useEffect } from 'react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import useRevenueReport from '../../features/reports/model/useRevenueReport';
import ReportTimeFilterBar from '../../features/reports/ui/ReportTimeFilterBar';
import ReportTier1Financials from '../../features/reports/ui/ReportTier1Financials';
import ReportTier2Trends, { ReportSessionsTabPanel } from '../../features/reports/ui/ReportTier2Trends';
import ReportTier3ServicesInventory from '../../features/reports/ui/ReportTier3ServicesInventory';
import ReportTier4QualityRefunds from '../../features/reports/ui/ReportTier4QualityRefunds';
import ExportExcelPreviewModal from '../../features/reports/ui/ExportExcelPreviewModal';
import {
  RefreshCw,
  FileSpreadsheet,
  BarChart3,
  Monitor,
  PackageCheck,
  ShieldCheck
} from 'lucide-react';

const REPORT_TABS = [
  { id: 'overview', label: 'Tổng quan & Dòng tiền', icon: BarChart3 },
  { id: 'sessions', label: 'Hoạt động phòng máy', icon: Monitor },
  { id: 'inventory', label: 'Sản phẩm, Combo & Tồn kho', icon: PackageCheck },
  { id: 'quality', label: 'Chất lượng & Hoàn tiền', icon: ShieldCheck }
];

function ReportTabBar({ activeTab, onSelectTab }) {
  return (
    <div
      role="tablist"
      aria-label="Phân mục báo cáo thống kê"
      className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap gap-1.5"
    >
      {REPORT_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`report-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={isActive ? `report-panel-${tab.id}` : undefined}
            onClick={() => onSelectTab(tab.id)}
            className={`flex-1 min-w-[170px] px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              isActive
                ? 'bg-gradient-to-r from-cyan-600 to-sky-600 text-white shadow-xs'
                : 'bg-slate-50/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function ReportTabContent({ activeTab, report }) {
  if (activeTab === 'sessions') {
    return (
      <div id="report-panel-sessions" role="tabpanel" aria-labelledby="report-tab-sessions">
        <ReportSessionsTabPanel overview={report.overviewData} loading={report.loadingOverview} />
      </div>
    );
  }

  if (activeTab === 'inventory') {
    return (
      <div
        id="report-panel-inventory"
        role="tabpanel"
        aria-labelledby="report-tab-inventory"
        ref={report.tier3TriggerRef}
      >
        <ReportTier3ServicesInventory
          revenue={report.revenueData}
          activated={report.tier3Activated}
          loading={report.loadingTier3}
          startDate={report.startDate}
          endDate={report.endDate}
        />
      </div>
    );
  }

  if (activeTab === 'quality') {
    return (
      <div
        id="report-panel-quality"
        role="tabpanel"
        aria-labelledby="report-tab-quality"
        ref={report.tier4TriggerRef}
      >
        <ReportTier4QualityRefunds
          operations={report.operationsData}
          activated={report.tier4Activated}
          loading={report.loadingTier4}
          startDate={report.startDate}
          endDate={report.endDate}
          supportType={report.filters.supportType}
          onChangeSupportType={(val) => report.handleUpdateSupportFilter('supportType', val)}
          onSupportPageChange={(nextPage) => report.handleUpdatePage('supportPage', nextPage)}
          onFeedbackPageChange={(nextPage) => report.handleUpdatePage('feedbackPage', nextPage)}
        />
      </div>
    );
  }

  return (
    <div
      id="report-panel-overview"
      role="tabpanel"
      aria-labelledby="report-tab-overview"
      className="space-y-5"
    >
      <ReportTier1Financials overview={report.overviewData} loading={report.loadingOverview} />
      <ReportTier2Trends overview={report.overviewData} loading={report.loadingOverview} />
    </div>
  );
}

export default function RevenueReportPage({ user, onLogout }) {
  const report = useRevenueReport();
  const { activeTab, setActiveTab, tier3Activated, tier4Activated, handleNavigateTier } = report;

  useEffect(() => {
    if (activeTab === 'inventory' && !tier3Activated) {
      handleNavigateTier('tier-3');
    } else if (activeTab === 'quality' && !tier4Activated) {
      handleNavigateTier('tier-4');
    }
  }, [activeTab, tier3Activated, tier4Activated, handleNavigateTier]);

  const isRefreshing = report.loadingOverview || report.loadingTier3 || report.loadingTier4;

  return (
    <div className="bg-background font-sans text-on-surface antialiased min-h-screen">
      <Header user={user} onLogout={onLogout} />
      <Sidebar activeNav="reports" />

      <div className="lg:pl-[240px]">
        <main className="relative pt-20 sm:pt-[88px] pb-20 min-h-screen bg-[#F8F9FA] w-full px-6 sm:px-8 flex flex-col justify-between">
          <div className="flex flex-col w-full gap-5">
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/20">
                  <BarChart3 className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    Báo Cáo Thống Kê
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tổng hợp dòng tiền thực thu, hoạt động phòng máy, doanh số sản phẩm &amp; Combo và chất lượng dịch vụ
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={report.handleRefresh}
                  className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs p-2.5 rounded-xl border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                  title="Làm mới dữ liệu báo cáo"
                  aria-label="Làm mới dữ liệu báo cáo"
                >
                  <RefreshCw className={`w-4 h-4 text-slate-700 ${isRefreshing ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={report.handleOpenExportModal}
                  disabled={Boolean(report.filterError)}
                  aria-label="Mở hộp thoại xem trước và xuất Excel"
                  className="bg-cyan-600 hover:bg-cyan-700 disabled:bg-cyan-300 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <FileSpreadsheet className="w-4 h-4 text-white" />
                  <span>Xem trước &amp; Xuất Excel</span>
                </button>
              </div>
            </div>

            <ReportTimeFilterBar
              activePreset={report.activePreset}
              startDate={report.startDate}
              endDate={report.endDate}
              previousPeriod={report.overviewData?.comparison || report.periodMeta}
              filterError={report.filterError}
              onSelectPreset={report.handleSelectPreset}
              onChangeStartDate={report.handleStartDateChange}
              onChangeEndDate={report.handleEndDateChange}
            />

            <ReportTabBar activeTab={activeTab} onSelectTab={setActiveTab} />

            <ReportTabContent activeTab={activeTab} report={report} />
          </div>

          <ExportExcelPreviewModal
            isOpen={report.isExportModalOpen}
            onClose={() => report.setIsExportModalOpen(false)}
            startDate={report.startDate}
            endDate={report.endDate}
            previewData={report.exportPreviewData}
            loadingPreview={report.loadingExportPreview}
            isExporting={report.isExporting}
            onConfirmExport={report.handleConfirmExport}
          />

          <Footer />
        </main>
      </div>
    </div>
  );
}