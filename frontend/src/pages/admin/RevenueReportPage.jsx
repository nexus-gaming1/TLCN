import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import useRevenueReport from '../../features/reports/model/useRevenueReport';
import ReportTimeFilterBar from '../../features/reports/ui/ReportTimeFilterBar';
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
  { id: 'tier-2', label: 'Tầng 2: Xu Hướng Và Cơ Cấu', icon: TrendingUp },
  { id: 'tier-3', label: 'Tầng 3: Hàng Hóa, Dịch Vụ & Kho', icon: PackageCheck },
  { id: 'tier-4', label: 'Tầng 4: Chất Lượng Và Hoàn Tiền', icon: ShieldCheck }
];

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
  const report = useRevenueReport();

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
                  onClick={report.handleRefresh}
                  className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs p-2.5 rounded-xl border border-slate-300 shadow-2xs transition-colors cursor-pointer"
                  title="Làm mới dữ liệu báo cáo"
                  aria-label="Làm mới dữ liệu báo cáo"
                >
                  <RefreshCw className={`w-4 h-4 text-slate-700 ${report.loadingOverview ? 'animate-spin' : ''}`} />
                </button>

                <button
                  type="button"
                  onClick={report.handleOpenExportModal}
                  disabled={Boolean(report.filterError)}
                  aria-label="Mở hộp thoại xem trước và xuất Excel"
                  className="bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl shadow-2xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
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

            <StickyTierNav activeTier={report.activeTier} onNavigateTier={report.handleNavigateTier} />

            <ReportTier1Financials overview={report.overviewData} loading={report.loadingOverview} />
            <ReportTier2Trends overview={report.overviewData} loading={report.loadingOverview} />

            <div ref={report.tier3TriggerRef}>
              <ReportTier3ServicesInventory
                overview={report.overviewData}
                revenue={report.revenueData}
                realWallet={report.realWalletData}
                bonusWallet={report.bonusWalletData}
                activated={report.tier3Activated}
                loading={report.loadingTier3}
                realMovementType={report.filters.realMovementType}
                realSearchKeyword={report.realSearch}
                bonusMovementType={report.filters.bonusMovementType}
                bonusSearchKeyword={report.bonusSearch}
                onOrdersPageChange={(nextPage) => report.handleUpdatePage('ordersPage', nextPage)}
                onComboOrdersPageChange={(nextPage) => report.handleUpdatePage('comboOrdersPage', nextPage)}
                onChangeRealMovementType={report.handleChangeRealMovementType}
                onChangeRealSearch={report.handleChangeRealSearch}
                onChangeBonusMovementType={report.handleChangeBonusMovementType}
                onChangeBonusSearch={report.handleChangeBonusSearch}
                onRealPageChange={(nextPage) => report.handleUpdatePage('realPage', nextPage)}
                onBonusPageChange={(nextPage) => report.handleUpdatePage('bonusPage', nextPage)}
              />
            </div>

            <div ref={report.tier4TriggerRef}>
              <ReportTier4QualityRefunds
                operations={report.operationsData}
                activated={report.tier4Activated}
                loading={report.loadingTier4}
                supportType={report.filters.supportType}
                onChangeSupportType={(val) => report.handleUpdateSupportFilter('supportType', val)}
                onSupportPageChange={(nextPage) => report.handleUpdatePage('supportPage', nextPage)}
                onFeedbackPageChange={(nextPage) => report.handleUpdatePage('feedbackPage', nextPage)}
                onRefundPageChange={(nextPage) => report.handleUpdatePage('refundPage', nextPage)}
              />
            </div>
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