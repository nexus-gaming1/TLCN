import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import authService from '../../shared/api/auth.service';
import orderService from '../../shared/api/order.service';
import supportService from '../../shared/api/support.service';
import transactionService from '../../shared/api/transaction.service';
import { socket, connectSocket } from '../../shared/socket/socket';
import FloatingToast from '../../shared/ui/FloatingToast';
import CreateTopUpModal from '../../features/transactions/ui/CreateTopUpModal';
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

import StaffOrderCard from '../../features/orders/ui/staff/StaffOrderCard';
import CancelOrderModal from '../../features/orders/ui/staff/CancelOrderModal';
import RefundOrderModal from '../../features/orders/ui/staff/RefundOrderModal';
import CreateCounterOrderModal from '../../features/orders/ui/staff/CreateCounterOrderModal';
import StaffSupportTicketSection from './components/StaffSupportTicketSection';
import LogOrderIncidentModal from '../../features/orders/ui/staff/LogOrderIncidentModal';
import CollectOrderPaymentModal from '../../features/orders/ui/staff/CollectOrderPaymentModal';

const VALID_STAFF_TABS = ['PENDING', 'PREPARING', 'UNPAID', 'COMPLETED', 'TICKETS'];

function getCollectPaymentToastTitle(paymentMethod, completeOrder) {
  const methodText = paymentMethod === 'VIETQR' ? 'chuyển khoản VietQR' : 'tiền mặt';
  return completeOrder ? `Đã thu ${methodText} & giao xong` : `Đã thu ${methodText}`;
}

function getStaffOrdersQueryParams(tab) {
  if (tab === 'UNPAID') return { paymentStatus: 'UNPAID' };
  if (tab === 'TICKETS') return { status: 'PENDING' };
  return { status: tab };
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
    gain1.gain.setValueAtTime(0.3, ctx.currentTime);
    gain1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.3);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain2.gain.setValueAtTime(0.35, ctx.currentTime + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(ctx.currentTime + 0.12);
    osc2.stop(ctx.currentTime + 0.5);
  } catch (err) {
    console.warn('[Audio] Không thể phát âm thanh chuông báo:', err);
  }
}

function getDefaultTicketNote(action, ticketType) {
  const isDispute = ticketType === 'ORDER_DISPUTE';
  if (action === 'IN_PROGRESS') {
    return isDispute
      ? 'Thu ngân đã tiếp nhận và đang kiểm tra đơn dịch vụ'
      : 'Nhân viên đang tới máy hỗ trợ';
  }
  if (action === 'RESOLVE') {
    return isDispute
      ? 'Đã xử lý sự cố đơn dịch vụ (không hoàn tiền)'
      : 'Nhân viên đã hỗ trợ xử lý hoàn tất tại máy';
  }
  if (action === 'REJECT') return 'Từ chối yêu cầu';
  if (action === 'REFUND') return 'Duyệt hoàn tiền sự cố đơn dịch vụ';
  return '';
}

function buildTicketProcessPayload(action, refundAmountVal, note, ticketType) {
  const payload = {
    action,
    resolution_note: note?.trim() || getDefaultTicketNote(action, ticketType),
  };
  if (refundAmountVal !== null && refundAmountVal !== undefined) {
    const parsedRefund = Number.parseFloat(refundAmountVal);
    if (!Number.isNaN(parsedRefund)) {
      payload.refund_amount = parsedRefund;
    }
  }
  return payload;
}

function filterCompletedOrders(orders, activeTab, searchQuery) {
  if (activeTab !== 'COMPLETED') return orders;
  const keyword = searchQuery.trim().toLowerCase().replace(/^#/, '');
  if (!keyword) return orders;

  return orders.filter((order) => {
    const orderIdText = String(order.order_id || '').toLowerCase();
    const customerText = String(order.customer_name || '').toLowerCase();
    const computerText = String(order.computer_name || '').toLowerCase();
    return (
      orderIdText.includes(keyword) ||
      customerText.includes(keyword) ||
      computerText.includes(keyword)
    );
  });
}

function buildStaffTabs(orderCounts, pendingTicketsCount) {
  return [
    { id: 'PENDING', label: 'Chờ tiếp nhận', badge: orderCounts.pending, badgeCls: 'bg-amber-500 text-white' },
    { id: 'PREPARING', label: 'Đang chuẩn bị', badge: orderCounts.preparing, badgeCls: 'bg-sky-600 text-white' },
    { id: 'UNPAID', label: 'Chưa thu tiền', badge: orderCounts.unpaid, badgeCls: 'bg-rose-600 text-white' },
    { id: 'COMPLETED', label: 'Đã giao' },
    {
      id: 'TICKETS',
      label: 'Hỗ trợ & Khiếu nại',
      badge: pendingTicketsCount,
      badgeCls: 'bg-rose-600 text-white animate-pulse',
    },
  ];
}

async function submitCounterWalletTransaction(formData) {
  const { actionType = 'TOPUP', ...payload } = formData;
  const actionMap = {
    TOPUP: {
      fn: () => transactionService.createTopUp(payload),
      msg: 'Nạp tiền tài khoản tại quầy thành công.',
    },
    WITHDRAW: {
      fn: () => transactionService.createWithdraw(payload),
      msg: 'Rút điều chỉnh tiền tài khoản thành công.',
    },
    BONUS_ADD: {
      fn: () => transactionService.createBonusTopUp(payload),
      msg: 'Tặng tiền khuyến mãi cho hội viên thành công.',
    },
    BONUS_DEDUCT: {
      fn: () => transactionService.createBonusWithdraw(payload),
      msg: 'Thu hồi tiền khuyến mãi của hội viên thành công.',
    },
  };
  const handler = actionMap[actionType] || actionMap.TOPUP;
  await handler.fn();
  return handler.msg;
}

function ConnectionStatusBadge({ isConnected }) {
  const badgeClass = isConnected
    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse';

  return (
    <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${badgeClass}`}>
      {isConnected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
      <span>{isConnected ? 'Đang kết nối' : 'Mất kết nối'}</span>
    </span>
  );
}

function CompletedOrdersSearchBar({ query, onChange, onClear, displayedCount, totalCount }) {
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
            onClick={onClear}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Xóa từ khóa tìm kiếm"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <span className="text-[11px] font-semibold text-slate-500 shrink-0">
        Hiển thị{' '}
        <strong className="font-mono font-extrabold text-slate-800">{displayedCount}</strong> / {totalCount} đơn đã giao
      </span>
    </div>
  );
}

function OrdersContentGrid({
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

function updateTabQueryParam(searchParams, setSearchParams, tabId) {
  if (!searchParams.get('tab')) return;
  const nextParams = new URLSearchParams(searchParams);
  if (tabId === 'PENDING') {
    nextParams.delete('tab');
  } else {
    nextParams.set('tab', tabId);
  }
  setSearchParams(nextParams, { replace: true });
}

async function runOrderMutation({ orderId, setActionLoadingId, setToast, fetchOrders, task, successToast }) {
  setActionLoadingId(orderId);
  try {
    await task();
    setToast(successToast);
    void fetchOrders(true);
  } catch (error) {
    setToast({ type: 'error', title: 'Thao tác thất bại', message: error.message });
  } finally {
    setActionLoadingId(null);
  }
}

function useStaffSocketSync({ fetchOrders, fetchSupportTickets, setToast, setIsSocketConnected }) {
  useEffect(() => {
    connectSocket();
    socket.emit('staff:join');

    const handleConnect = () => setIsSocketConnected(true);
    const handleDisconnect = () => setIsSocketConnected(false);

    const handleOrderCreated = (newOrder) => {
      playNotificationChime();
      setToast({
        type: 'success',
        title: 'Có đơn dịch vụ mới',
        message: `Đơn #${newOrder.order_id} tại ${newOrder.computer_name || 'Tại quầy'} vừa được tạo.`,
      });
      void fetchOrders(true);
    };

    const handleOrderUpdated = () => {
      void fetchOrders(true);
    };

    const handleSupportCreated = (newTicket) => {
      if (newTicket.type === 'FEEDBACK') return;
      playNotificationChime();
      setToast({
        type: 'warning',
        title: 'Có yêu cầu hỗ trợ mới',
        message: `${newTicket.title} - ${newTicket.description || 'Khách cần hỗ trợ tại máy'}`,
      });
      void fetchSupportTickets();
      void fetchOrders(true);
    };

    const handleSupportUpdated = () => {
      void fetchSupportTickets();
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('order:created', handleOrderCreated);
    socket.on('order:updated', handleOrderUpdated);
    socket.on('support:created', handleSupportCreated);
    socket.on('support:updated', handleSupportUpdated);
    setIsSocketConnected(Boolean(socket.connected));

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('order:created', handleOrderCreated);
      socket.off('order:updated', handleOrderUpdated);
      socket.off('support:created', handleSupportCreated);
      socket.off('support:updated', handleSupportUpdated);
    };
  }, [fetchOrders, fetchSupportTickets, setToast, setIsSocketConnected]);
}

function StaffQuickToolbar({ onOpenCounterOrder, onOpenTopUp }) {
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
        className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition shadow-xs flex items-center gap-1.5 cursor-pointer"
      >
        <CreditCard className="w-3.5 h-3.5 text-cyan-400" />
        <span>Nạp tiền hội viên</span>
      </button>
    </div>
  );
}

function StaffSectionHeader({
  isTicketsTab,
  isRefreshing,
  tabs,
  activeTab,
  onOpenHistory,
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
        {isTicketsTab && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition shadow-2xs flex items-center gap-1.5 cursor-pointer"
            title="Xem lịch sử các phiếu hỗ trợ và khiếu nại đã xử lý"
          >
            <History className="w-3.5 h-3.5 text-cyan-600" />
            <span>Lịch sử đã xử lý</span>
          </button>
        )}

        <button
          type="button"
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
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none font-mono font-black ${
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

export default function StaffDashboardPage({ user, onLogout }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = (searchParams.get('tab') || '').toUpperCase();

  const [orders, setOrders] = useState([]);
  const [orderCounts, setOrderCounts] = useState({ pending: 0, preparing: 0, unpaid: 0 });
  const [activeTab, setActiveTab] = useState(
    VALID_STAFF_TABS.includes(initialTabParam) ? initialTabParam : 'PENDING'
  );
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [toast, setToast] = useState(null);
  const [isSocketConnected, setIsSocketConnected] = useState(Boolean(socket?.connected));

  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const [refundModalOrder, setRefundModalOrder] = useState(null);
  const [refundSubmitting, setRefundSubmitting] = useState(false);
  const [incidentModalOrder, setIncidentModalOrder] = useState(null);
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);
  const [collectPaymentModal, setCollectPaymentModal] = useState(null);
  const [collectPaymentSubmitting, setCollectPaymentSubmitting] = useState(false);

  const [isCreateCounterModalOpen, setIsCreateCounterModalOpen] = useState(false);
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState(false);
  const [isTicketHistoryOpen, setIsTicketHistoryOpen] = useState(false);

  const [supportTickets, setSupportTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const fetchOrders = useCallback(async (isSilent = false) => {
    const shouldToggleLoading = !isSilent && activeTab !== 'TICKETS';
    if (shouldToggleLoading) setLoadingOrders(true);
    try {
      const res = await orderService.getStaffPendingOrders(getStaffOrdersQueryParams(activeTab));
      setOrderCounts(res.counts || { pending: 0, preparing: 0, unpaid: 0 });
      if (activeTab !== 'TICKETS') {
        setOrders(Array.isArray(res.orders) ? res.orders : []);
      }
    } catch (error) {
      if (activeTab !== 'TICKETS') {
        setToast({
          type: 'error',
          title: 'Lỗi tải đơn dịch vụ',
          message: error.message || 'Không thể lấy danh sách đơn từ máy chủ',
        });
      }
    } finally {
      if (shouldToggleLoading) setLoadingOrders(false);
    }
  }, [activeTab]);

  const fetchSupportTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await supportService.getStaffRequests({
        type: 'MACHINE_SUPPORT,ORDER_DISPUTE',
        status: 'PENDING,IN_PROGRESS',
        limit: 50,
      });
      setSupportTickets(res.rows || []);
    } catch (err) {
      console.error('Lỗi khi tải danh sách phiếu hỗ trợ:', err);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    const tabParam = (searchParams.get('tab') || '').toUpperCase();
    if (VALID_STAFF_TABS.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
      setHistorySearchQuery('');
    }
  }, [searchParams, activeTab]);

  useEffect(() => {
    void fetchOrders();
    void fetchSupportTickets();
  }, [fetchOrders, fetchSupportTickets]);

  useStaffSocketSync({ fetchOrders, fetchSupportTickets, setToast, setIsSocketConnected });

  const handleProcessTicket = async (ticketId, action, refundAmountVal = null, note = '', ticketType = null) => {
    try {
      const payload = buildTicketProcessPayload(action, refundAmountVal, note, ticketType);
      await supportService.processRequest(ticketId, payload);
      setToast({ type: 'success', title: 'Thành công', message: 'Đã cập nhật trạng thái phiếu yêu cầu.' });
      void fetchSupportTickets();
      if (action === 'REFUND') void fetchOrders(true);
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Thao tác thất bại',
        message: err.message || 'Lỗi khi cập nhật phiếu yêu cầu',
      });
    }
  };

  const handleConfirmCash = (order, options = {}) => {
    setCollectPaymentModal({ order, completeOrder: Boolean(options.completeOrder) });
  };

  const handleConfirmCollectPayment = async (paymentMethod) => {
    if (!collectPaymentModal?.order) return;
    const { order, completeOrder } = collectPaymentModal;
    setCollectPaymentSubmitting(true);
    setActionLoadingId(order.order_id);
    try {
      await orderService.confirmOrderPayment(order.order_id, { paymentMethod, completeOrder });
      setToast({
        type: 'success',
        title: getCollectPaymentToastTitle(paymentMethod, completeOrder),
        message: `Đơn #${order.order_id} đã được cập nhật thành công.`,
      });
      setCollectPaymentModal(null);
      void fetchOrders(true);
    } catch (error) {
      setToast({ type: 'error', title: 'Thu tiền thất bại', message: error.message });
    } finally {
      setCollectPaymentSubmitting(false);
      setActionLoadingId(null);
    }
  };

  const handleStartCooking = (orderId) =>
    runOrderMutation({
      orderId,
      setActionLoadingId,
      setToast,
      fetchOrders,
      task: () => orderService.updateOrderStatus(orderId, 'PREPARING'),
      successToast: { type: 'success', title: 'Đã tiếp nhận đơn', message: `Đơn #${orderId} đang được chuẩn bị.` },
    });

  const handleCompleteOrder = (orderId) =>
    runOrderMutation({
      orderId,
      setActionLoadingId,
      setToast,
      fetchOrders,
      task: () => orderService.updateOrderStatus(orderId, 'COMPLETED'),
      successToast: { type: 'success', title: 'Đã giao đơn', message: `Đơn #${orderId} đã giao hoàn tất.` },
    });

  const handleConfirmCancelSubmit = async (e, refundMethod = null) => {
    e.preventDefault();
    if (!cancelModalOrder || !cancelReason.trim()) return;
    setCancelSubmitting(true);
    try {
      await orderService.staffCancelOrder(cancelModalOrder.order_id, cancelReason.trim(), refundMethod);
      setToast({
        type: 'warning',
        title: 'Đã hủy đơn dịch vụ',
        message: `Đơn #${cancelModalOrder.order_id} đã được hủy.`,
      });
      setCancelModalOrder(null);
      setCancelReason('');
      void fetchOrders(true);
    } catch (error) {
      setToast({ type: 'error', title: 'Không thể hủy đơn', message: error.message });
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleConfirmRefundSubmit = async (payload) => {
    if (!refundModalOrder) return;
    setRefundSubmitting(true);
    try {
      const res = await orderService.refundCompletedOrder(refundModalOrder.order_id, payload);
      setToast({
        type: 'success',
        title: 'Hoàn tiền thành công',
        message: res?.message || 'Đã ghi nhận giao dịch hoàn tiền.',
      });
      setRefundModalOrder(null);
      void fetchOrders(true);
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Hoàn tiền thất bại',
        message: error.message || 'Không thể thực hiện hoàn tiền đơn dịch vụ',
      });
    } finally {
      setRefundSubmitting(false);
    }
  };

  const handleReverseRefund = async (orderId, transactionId, reason, options = {}) => {
    try {
      const res = await orderService.reverseOrderRefund(orderId, transactionId, reason, options);
      setToast({
        type: 'success',
        title: 'Đã hủy hoàn tiền',
        message: res?.message || `Đã hủy giao dịch hoàn tiền #${transactionId}.`,
      });
      setRefundModalOrder(null);
      void fetchOrders(true);
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Hủy hoàn tiền thất bại',
        message: error.message || 'Không thể hủy giao dịch hoàn tiền',
      });
    }
  };

  const handleSubmitOrderIncident = async (payload) => {
    setIncidentSubmitting(true);
    try {
      await supportService.createStaffIncident(payload);
      setToast({
        type: 'success',
        title: 'Đã ghi nhận sự cố',
        message: `Đã lưu biên bản xử lý sự cố cho đơn #${payload.order_id} vào lịch sử Hỗ trợ & Khiếu nại.`,
      });
      setIncidentModalOrder(null);
      void fetchSupportTickets();
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Ghi nhận sự cố thất bại',
        message: error.message || 'Không thể lưu ghi nhận sự cố đơn dịch vụ',
      });
    } finally {
      setIncidentSubmitting(false);
    }
  };

  const handleCreateTopUpSubmit = async (formData) => {
    const successMsg = await submitCounterWalletTransaction(formData);
    setToast({ type: 'success', title: 'Giao dịch ví thành công', message: successMsg });
  };

  const handleLogout = () => {
    void authService.logout();
    if (onLogout) onLogout();
  };

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setHistorySearchQuery('');
    updateTabQueryParam(searchParams, setSearchParams, tabId);
    if (tabId === 'TICKETS') void fetchSupportTickets();
  };

  const handleRefreshList = () => {
    if (activeTab === 'TICKETS') {
      void fetchSupportTickets();
      return;
    }
    void fetchOrders();
  };

  const pendingTicketsCount = supportTickets.filter((t) => t.status === 'PENDING').length;
  const tabs = buildStaffTabs(orderCounts, pendingTicketsCount);
  const displayedOrders = useMemo(
    () => filterCompletedOrders(orders, activeTab, historySearchQuery),
    [orders, activeTab, historySearchQuery]
  );

  const isTicketsTab = activeTab === 'TICKETS';

  return (
    <div className="bg-[#F8F9FA] min-h-screen text-slate-800 font-sans antialiased">
      <Header user={user} onLogout={handleLogout} />
      <Sidebar activeNav="pos" />

      <div className="lg:pl-[240px]">
        <main className="pt-20 pb-16 px-6 max-w-7xl mx-auto space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Quầy Nhân Viên</h1>
              <p className="text-xs font-semibold text-slate-500 mt-1">
                Tiếp nhận đơn dịch vụ, hỗ trợ máy trạm và nạp tiền trực tiếp trong ca.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <ConnectionStatusBadge isConnected={isSocketConnected} />
            </div>
          </div>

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
                onOpenCancelModal={(ord) => {
                  setCancelModalOrder(ord);
                  setCancelReason('');
                }}
                onOpenRefundModal={(ord) => setRefundModalOrder(ord)}
                onOpenIncidentModal={(ord) => setIncidentModalOrder(ord)}
              />
            )}
          </div>
        </main>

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
          onOrderCreated={() => {
            void fetchOrders(true);
            setToast({
              type: 'success',
              title: 'Tạo đơn tại quầy thành công',
              message: 'Đơn dịch vụ mới đã được tạo và ghi nhận.',
            });
          }}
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