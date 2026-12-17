import CustomerLayout from '../../widgets/layouts/customer/CustomerLayout';
import {
  UtensilsCrossed,
  Search,
  RefreshCw,
  AlertTriangle,
  Monitor,
  Sparkles,
} from 'lucide-react';
import FloatingToast from '../../shared/ui/FloatingToast';
import { useCustomerFoodOrders } from '../../features/orders/model/useCustomerFoodOrders';
import MenuCard from '../../features/orders/ui/customer/MenuCard';
import CartDrawer from '../../features/orders/ui/customer/CartDrawer';
import ActiveOrderTracker from '../../features/orders/ui/customer/ActiveOrderTracker';
import ReportIssueModal from '../../features/orders/ui/customer/ReportIssueModal';

function getStationDisplayLabel(sessionInfo) {
  if (sessionInfo?.computer_name) return sessionInfo.computer_name;
  return sessionInfo?.can_order ? 'Máy trạm' : 'Chưa có máy';
}

function CustomerMenuGrid({
  loadingMenu,
  filteredMenu,
  cart,
  onAddToCart,
  onUpdateQuantity,
}) {
  if (loadingMenu) {
    return (
      <div className="p-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-slate-200">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-600 mb-2" />
        Đang chuẩn bị thực đơn tươi ngon...
      </div>
    );
  }

  if (filteredMenu.length === 0) {
    return (
      <div className="p-16 text-center text-slate-400 text-xs bg-white rounded-2xl border border-dashed border-slate-200">
        🍽️ Không tìm thấy món ăn nào phù hợp với từ khóa!
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {filteredMenu.map((item) => {
        const cartItem = cart.find((i) => i.service_item_id === item.service_item_id);
        return (
          <MenuCard
            key={item.service_item_id}
            item={item}
            cartItem={cartItem}
            onAddToCart={onAddToCart}
            onUpdateQuantity={onUpdateQuantity}
          />
        );
      })}
    </div>
  );
}

export default function CustomerFoodPage({ user, onLogout }) {
  const memberId = user?.member_id ?? user?.id ?? user?.user_id;
  const {
    loadingMenu,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    categories,
    filteredMenu,
    cart,
    paymentMethod,
    setPaymentMethod,
    isSubmitting,
    sessionInfo,
    walletBalance,
    orders,
    loadingOrders,
    cancellingOrderId,
    reportModalOrder,
    reportReason,
    setReportReason,
    reportSubmitting,
    toast,
    setToast,
    fetchMyOrders,
    handleAddToCart,
    handleUpdateQuantity,
    handleRemoveItem,
    handleClearCart,
    handleSubmitOrder,
    handleCancelOrder,
    handleOpenReportModal,
    handleCloseReportModal,
    handleSubmitReportIssue,
  } = useCustomerFoodOrders(memberId);

  return (
    <CustomerLayout user={user} onLogout={onLogout} activeTab="orders">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Banner tiêu đề trang + Trạng thái máy trạm */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20">
              <UtensilsCrossed className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Dịch Vụ Ăn Uống & Giải Khát (F&B)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Món ăn nấu tại chỗ - Phục vụ tận bàn trong vài phút
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <Monitor className="w-4 h-4 text-cyan-600" />
              <div className="text-left text-xs">
                <span className="text-[10px] text-slate-400 font-mono block">VỊ TRÍ PHỤC VỤ</span>
                <span className="font-extrabold text-slate-800 font-mono">
                  {getStationDisplayLabel(sessionInfo)}
                </span>
              </div>
            </div>

            <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <div className="text-left text-xs">
                <span className="text-[10px] text-slate-400 font-mono block">SỐ DƯ VÍ</span>
                <span className="font-black text-emerald-600 font-mono">
                  {walletBalance.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Cảnh báo nếu không có phiên chơi trực tiếp */}
        {!sessionInfo?.can_order && (
          <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs flex items-center gap-3 shadow-xs">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="flex-1">
              <strong className="block text-amber-800 font-bold">
                {sessionInfo?.reason === 'REMOTE_SESSION'
                  ? 'Tài khoản đang trong phiên chơi từ xa (Remote Session)'
                  : 'Chưa phát hiện phiên chơi trực tiếp tại phòng máy'}
              </strong>
              <span className="text-amber-700">
                {sessionInfo?.message ||
                  'Bạn vẫn có thể duyệt thực đơn, nhưng cần đăng nhập vào một máy trạm tại quán để gửi đơn đặt món.'}
              </span>
            </div>
          </div>
        )}

        {/* Bố Cục Chính: 2 Cột (Trái: Thực đơn, Phải: Giỏ hàng & Theo dõi đơn) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    }`}
                  >
                    {cat === 'ALL' ? 'Tất Cả Món' : cat}
                  </button>
                ))}
              </div>

              <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                <input
                  type="text"
                  aria-label="Tìm món ăn, nước uống"
                  placeholder="Tìm món ăn, nước uống..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500 font-medium"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            <CustomerMenuGrid
              loadingMenu={loadingMenu}
              filteredMenu={filteredMenu}
              cart={cart}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={handleUpdateQuantity}
            />
          </div>

          <div className="space-y-4">
            <CartDrawer
              cartItems={cart}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              paymentMethod={paymentMethod}
              onPaymentMethodChange={setPaymentMethod}
              walletBalance={walletBalance}
              sessionInfo={sessionInfo}
              isSubmitting={isSubmitting}
              onSubmitOrder={handleSubmitOrder}
            />

            <ActiveOrderTracker
              orders={orders}
              loading={loadingOrders}
              cancellingOrderId={cancellingOrderId}
              onCancelOrder={handleCancelOrder}
              onReportIssue={handleOpenReportModal}
              onRefresh={() => {
                void fetchMyOrders(false);
              }}
            />
          </div>
        </div>
      </div>

      <ReportIssueModal
        isOpen={Boolean(reportModalOrder)}
        order={reportModalOrder}
        reason={reportReason}
        onReasonChange={setReportReason}
        submitting={reportSubmitting}
        onSubmit={handleSubmitReportIssue}
        onClose={handleCloseReportModal}
      />

      <FloatingToast toast={toast} onClose={() => setToast(null)} />
    </CustomerLayout>
  );
}