import {
  CreditCard,
  Coffee,
  Search,
  RefreshCw,
  Wifi,
  WifiOff,
  ShoppingBag,
  History,
  X,
} from 'lucide-react';
import StaffOrderCard from './StaffOrderCard';

export function ConnectionStatusBadge({ isConnected }) {
  const badgeClass = isConnected
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse';

  return (
    <span
      className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${badgeClass}`}
    >
      {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
      <span>{isConnected ? 'Đang kết nối' : 'Mất kết nối'}</span>
    </span>
  );
}

export function StaffQuickToolbar({ onOpenCounterOrder, onOpenTopUp }) {
  return (
    <div className="p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={onOpenCounterOrder}
        className="h-9 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition shadow-xs flex items-center gap-1.5 cursor-pointer"
      >
        <ShoppingBag className="w-3.5 h-3.5" />
        <span>Tạo đơn tại quầy</span>
      </button>

      <button
        type="button"
        onClick={onOpenTopUp}
        className="h-9 px-4 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 font-bold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
      >
        <CreditCard className="w-3.5 h-3.5 text-cyan-600" />
        <span>Nạp tiền hội viên</span>
      </button>
    </div>
  );
}

export function StaffSectionHeader({
  isTicketsTab,
  isRefreshing,
  tabs,
  activeTab,
  onOpenHistory,
  onOpenOrderHistory,
  onRefresh,
  onSelectTab,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
      <div className="flex items-center gap-2">
        <Coffee className="w-5 h-5 text-cyan-600" />
        <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
          {isTicketsTab ? 'Hỗ Trợ & Khiếu Nại' : 'Đơn Hàng Dịch Vụ'}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isTicketsTab ? (
          <button
            type="button"
            onClick={onOpenHistory}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
            title="Xem lịch sử các phiếu hỗ trợ và khiếu nại đã xử lý"
          >
            <History className="w-3.5 h-3.5 text-cyan-600" />
            <span>Lịch sử đã xử lý</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenOrderHistory}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
            title="Tra cứu lịch sử đơn đã giao và đã hủy"
          >
            <History className="w-3.5 h-3.5 text-cyan-700" />
            <span>Lịch sử đơn hàng</span>
          </button>
        )}

        <button
          type="button"
          aria-label="Làm mới danh sách"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition shadow-2xs flex items-center justify-center cursor-pointer"
          title="Làm mới danh sách"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-cyan-600' : ''}`} />
        </button>

        <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70 gap-1 font-sans text-xs overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const tabBtnCls = isActive
              ? 'bg-white text-cyan-800 shadow-xs font-extrabold ring-1 ring-slate-200/80'
              : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-bold';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer relative flex items-center gap-1.5 whitespace-nowrap ${tabBtnCls}`}
              >
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none tabular-nums font-black ${
                      tab.badgeCls || 'bg-rose-600 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function CompletedOrdersSearchBar({
  query,
  onChange,
  onClear,
  displayedCount,
  totalCount,
  onOpenOrderHistory,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50/80 border border-slate-200/70 rounded-xl px-3.5 py-2.5">
      <div className="relative flex-1 max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          aria-label="Tìm kiếm đơn đã giao"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Tìm nhanh theo mã đơn (#12), tên hội viên hoặc máy trạm (PC-01)..."
          className="w-full pl-9 pr-8 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 outline-hidden transition"
        />
        {query && (
          <button
            type="button"
            aria-label="Xóa từ khóa tìm kiếm"
            onClick={onClear}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Xóa từ khóa tìm kiếm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 shrink-0">
        <span className="font-medium">
          Hiển thị{' '}
          <strong className="tabular-nums font-bold text-slate-800">{displayedCount}</strong> /{' '}
          {totalCount} đơn đã giao trong 24 giờ gần nhất
        </span>
        {onOpenOrderHistory && (
          <button
            type="button"
            onClick={onOpenOrderHistory}
            className="text-cyan-700 hover:text-cyan-800 hover:underline font-semibold cursor-pointer whitespace-nowrap"
          >
            Xem lịch sử cũ hơn
          </button>
        )}
      </div>
    </div>
  );
}

export function OrdersContentGrid({
  loadingOrders,
  orders,
  displayedOrders,
  searchQuery,
  onClearSearch,
  actionLoadingId,
  onConfirmCash,
  onStartCooking,
  onCompleteOrder,
  onOpenCancelModal,
  onOpenRefundModal,
  onOpenIncidentModal,
}) {
  if (loadingOrders && orders.length === 0) {
    return (
      <div className="p-16 text-center text-slate-400 font-medium text-xs">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto text-cyan-600 mb-2" />
        Đang đồng bộ danh sách đơn dịch vụ...
      </div>
    );
  }
  if (orders.length === 0) {
    return (
      <div className="p-16 text-center text-slate-400 text-xs font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200">
        Không có đơn dịch vụ nào trong mục này.
      </div>
    );
  }
  if (displayedOrders.length === 0) {
    return (
      <div className="p-12 text-center text-slate-500 text-xs font-medium bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
        <p>
          Không tìm thấy đơn đã giao nào khớp với{' '}
          <span className="font-bold text-slate-800">&ldquo;{searchQuery.trim()}&rdquo;</span>.
        </p>
        <button
          type="button"
          onClick={onClearSearch}
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition cursor-pointer"
        >
          Xóa bộ lọc tìm kiếm
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {displayedOrders.map((order) => (
        <StaffOrderCard
          key={order.order_id}
          order={order}
          actionLoadingId={actionLoadingId}
          onConfirmCash={onConfirmCash}
          onStartCooking={onStartCooking}
          onCompleteOrder={onCompleteOrder}
          onOpenCancelModal={onOpenCancelModal}
          onOpenRefundModal={onOpenRefundModal}
          onOpenIncidentModal={onOpenIncidentModal}
        />
      ))}
    </div>
  );
}
