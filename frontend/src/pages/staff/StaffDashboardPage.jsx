import { Store } from 'lucide-react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import authService from '../../shared/api/auth.service';
import FloatingToast from '../../shared/ui/FloatingToast';
import PageHeader from '../../shared/ui/PageHeader';
import CreateTopUpModal from '../../features/transactions/ui/CreateTopUpModal';
import { useStaffOrdersBoard } from '../../features/orders/model/useStaffOrdersBoard';
import {
  ConnectionStatusBadge,
  StaffQuickToolbar,
  StaffSectionHeader,
  CompletedOrdersSearchBar,
  OrdersContentGrid,
} from '../../features/orders/ui/staff/StaffDashboardHeader';
import CancelOrderModal from '../../features/orders/ui/staff/CancelOrderModal';
import RefundOrderModal from '../../features/orders/ui/staff/RefundOrderModal';
import CreateCounterOrderModal from '../../features/orders/ui/staff/CreateCounterOrderModal';
import LogOrderIncidentModal from '../../features/orders/ui/staff/LogOrderIncidentModal';
import CollectOrderPaymentModal from '../../features/orders/ui/staff/CollectOrderPaymentModal';
import StaffOrderHistoryModal from '../../features/orders/ui/staff/StaffOrderHistoryModal';
import StaffSupportTicketSection from './components/StaffSupportTicketSection';

export default function StaffDashboardPage({ user, onLogout }) {
  const {
    orders,
    displayedOrders,
    tabs,
    activeTab,
    isTicketsTab,
    historySearchQuery,
    setHistorySearchQuery,
    loadingOrders,
    loadingTickets,
    actionLoadingId,
    toast,
    setToast,
    isSocketConnected,
    supportTickets,
    cancelModalOrder,
    setCancelModalOrder,
    cancelReason,
    setCancelReason,
    cancelSubmitting,
    refundModalOrder,
    setRefundModalOrder,
    refundSubmitting,
    incidentModalOrder,
    setIncidentModalOrder,
    incidentSubmitting,
    collectPaymentModal,
    setCollectPaymentModal,
    collectPaymentSubmitting,
    isCreateCounterModalOpen,
    setIsCreateCounterModalOpen,
    isTopUpModalOpen,
    setIsTopUpModalOpen,
    isTicketHistoryOpen,
    setIsTicketHistoryOpen,
    isOrderHistoryOpen,
    setIsOrderHistoryOpen,
    orderHistoryRefreshKey,
    handleProcessTicket,
    handleConfirmCash,
    handleConfirmCollectPayment,
    handleStartCooking,
    handleCompleteOrder,
    handleOpenCancelModal,
    handleConfirmCancelSubmit,
    handleConfirmRefundSubmit,
    handleReverseRefund,
    handleSubmitOrderIncident,
    handleCreateTopUpSubmit,
    handleCounterOrderCreated,
    handleSelectTab,
    handleRefreshList,
  } = useStaffOrdersBoard();

  const handleLogout = () => {
    void authService.logout();
    if (onLogout) onLogout();
  };

  return (
    <div className="bg-[#F8F9FA] min-h-screen text-slate-900 font-sans antialiased">
      <Header user={user} onLogout={handleLogout} />
      <Sidebar activeNav="pos" />

      <div className="lg:pl-[240px]">
        <main className="relative pt-20 sm:pt-[88px] pb-20 min-h-screen bg-[#F8F9FA] w-full px-4 sm:px-6 lg:px-8 flex flex-col justify-between">
          <div className="flex flex-col w-full max-w-[1440px] mx-auto gap-5">
            <PageHeader
              icon={Store}
              title="Quầy Nhân Viên"
              subtitle="Tiếp nhận đơn hàng, hỗ trợ máy trạm và nạp tiền trực tiếp trong ca."
              actions={<ConnectionStatusBadge isConnected={isSocketConnected} />}
            />

            <StaffQuickToolbar
              onOpenCounterOrder={() => setIsCreateCounterModalOpen(true)}
              onOpenTopUp={() => setIsTopUpModalOpen(true)}
            />

            <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
              <StaffSectionHeader
                isTicketsTab={isTicketsTab}
                isRefreshing={loadingOrders || loadingTickets}
                tabs={tabs}
                activeTab={activeTab}
                onOpenHistory={() => setIsTicketHistoryOpen(true)}
                onOpenOrderHistory={() => setIsOrderHistoryOpen(true)}
                onRefresh={handleRefreshList}
                onSelectTab={handleSelectTab}
              />

              {activeTab === 'COMPLETED' && (
                <CompletedOrdersSearchBar
                  query={historySearchQuery}
                  onChange={setHistorySearchQuery}
                  onClear={() => setHistorySearchQuery('')}
                  displayedCount={displayedOrders.length}
                  totalCount={orders.length}
                  onOpenOrderHistory={() => setIsOrderHistoryOpen(true)}
                />
              )}

              {isTicketsTab ? (
                <StaffSupportTicketSection
                  tickets={supportTickets}
                  loading={loadingTickets}
                  onProcessTicket={handleProcessTicket}
                  isHistoryOpen={isTicketHistoryOpen}
                  onCloseHistory={() => setIsTicketHistoryOpen(false)}
                />
              ) : (
                <OrdersContentGrid
                  loadingOrders={loadingOrders}
                  orders={orders}
                  displayedOrders={displayedOrders}
                  searchQuery={historySearchQuery}
                  onClearSearch={() => setHistorySearchQuery('')}
                  actionLoadingId={actionLoadingId}
                  onConfirmCash={handleConfirmCash}
                  onStartCooking={handleStartCooking}
                  onCompleteOrder={handleCompleteOrder}
                  onOpenCancelModal={handleOpenCancelModal}
                  onOpenRefundModal={setRefundModalOrder}
                  onOpenIncidentModal={setIncidentModalOrder}
                />
              )}
            </div>
          </div>
        </main>

        <StaffOrderHistoryModal
          isOpen={isOrderHistoryOpen}
          isBlocked={Boolean(
            cancelModalOrder || refundModalOrder || incidentModalOrder || collectPaymentModal
          )}
          refreshKey={orderHistoryRefreshKey}
          actionLoadingId={actionLoadingId}
          onClose={() => setIsOrderHistoryOpen(false)}
          onConfirmCash={handleConfirmCash}
          onOpenRefundModal={setRefundModalOrder}
          onOpenIncidentModal={setIncidentModalOrder}
        />

        <CancelOrderModal
          order={cancelModalOrder}
          reason={cancelReason}
          onReasonChange={setCancelReason}
          submitting={cancelSubmitting}
          onSubmit={handleConfirmCancelSubmit}
          onClose={() => setCancelModalOrder(null)}
        />

        <RefundOrderModal
          order={refundModalOrder}
          submitting={refundSubmitting}
          onSubmitRefund={handleConfirmRefundSubmit}
          onReverseRefund={handleReverseRefund}
          onClose={() => setRefundModalOrder(null)}
        />

        <LogOrderIncidentModal
          order={incidentModalOrder}
          submitting={incidentSubmitting}
          onSubmit={handleSubmitOrderIncident}
          onClose={() => setIncidentModalOrder(null)}
        />

        <CollectOrderPaymentModal
          order={collectPaymentModal?.order || null}
          completeOrder={Boolean(collectPaymentModal?.completeOrder)}
          submitting={collectPaymentSubmitting}
          onConfirm={handleConfirmCollectPayment}
          onClose={() => setCollectPaymentModal(null)}
        />

        <CreateCounterOrderModal
          isOpen={isCreateCounterModalOpen}
          onClose={() => setIsCreateCounterModalOpen(false)}
          onOrderCreated={handleCounterOrderCreated}
        />

        <CreateTopUpModal
          isOpen={isTopUpModalOpen}
          onClose={() => setIsTopUpModalOpen(false)}
          onSubmit={handleCreateTopUpSubmit}
        />

        <FloatingToast toast={toast} onClose={() => setToast(null)} />
      </div>

      <Footer />
    </div>
  );
}
