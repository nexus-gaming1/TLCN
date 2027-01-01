import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import orderService from '../../../shared/api/order.service';
import supportService from '../../../shared/api/support.service';
import transactionService from '../../../shared/api/transaction.service';
import { socket, connectSocket } from '../../../shared/socket/socket';

const VALID_STAFF_TABS = ['PENDING', 'PREPARING', 'UNPAID', 'COMPLETED', 'TICKETS'];

function getCollectPaymentToastTitle(paymentMethod, completeOrder) {
  const methodText = paymentMethod === 'VIETQR' ? 'chuyển khoản VietQR' : 'tiền mặt';
  return completeOrder ? `Đã thu ${methodText} & giao xong` : `Đã thu ${methodText}`;
}

const COMPLETED_LOOKBACK_MS = 24 * 60 * 60 * 1000;
function getStaffOrdersQueryParams(tab) {
  if (tab === 'UNPAID') return { paymentStatus: 'UNPAID' };
  if (tab === 'TICKETS') return { status: 'PENDING' };
  if (tab === 'COMPLETED') {
    return {
      status: 'COMPLETED',
      startDate: new Date(Date.now() - COMPLETED_LOOKBACK_MS).toISOString(),
      limit: 100,
    };
  }
  return { status: tab };
}

function playNotificationChime(audioCtxRef) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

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
    {
      id: 'PENDING',
      label: 'Chờ tiếp nhận',
      badge: orderCounts.pending,
      badgeCls: 'bg-amber-500 text-white',
    },
    {
      id: 'PREPARING',
      label: 'Đang chuẩn bị',
      badge: orderCounts.preparing,
      badgeCls: 'bg-sky-600 text-white',
    },
    {
      id: 'UNPAID',
      label: 'Chưa thu tiền',
      badge: orderCounts.unpaid,
      badgeCls: 'bg-rose-600 text-white',
    },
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

async function runOrderMutation({
  orderId,
  setActionLoadingId,
  setToast,
  fetchOrders,
  task,
  successToast,
}) {
  setActionLoadingId(orderId);
  try {
    await task();
    setToast(successToast);
    fetchOrders(true);
  } catch (error) {
    setToast({ type: 'error', title: 'Thao tác thất bại', message: error.message });
  } finally {
    setActionLoadingId(null);
  }
}

async function runCollectPaymentTask({
  modalState,
  paymentMethod,
  setCollectPaymentSubmitting,
  setActionLoadingId,
  setToast,
  setCollectPaymentModal,
  fetchOrders,
  bumpOrderHistoryRefresh,
}) {
  if (!modalState?.order) return;
  const { order, completeOrder } = modalState;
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
    bumpOrderHistoryRefresh();
  } catch (error) {
    setToast({ type: 'error', title: 'Thu tiền thất bại', message: error.message });
  } finally {
    setCollectPaymentSubmitting(false);
    setActionLoadingId(null);
  }
}

async function runCancelOrderTask({
  cancelModalOrder,
  cancelReason,
  refundMethod,
  setCancelSubmitting,
  setToast,
  setCancelModalOrder,
  setCancelReason,
  fetchOrders,
}) {
  if (!cancelModalOrder || !cancelReason.trim()) return;
  setCancelSubmitting(true);
  try {
    await orderService.staffCancelOrder(
      cancelModalOrder.order_id,
      cancelReason.trim(),
      refundMethod
    );
    setToast({
      type: 'warning',
      title: 'Đã hủy đơn dịch vụ',
      message: `Đơn #${cancelModalOrder.order_id} đã được hủy.`,
    });
    setCancelModalOrder(null);
    setCancelReason('');
    fetchOrders(true);
  } catch (error) {
    setToast({ type: 'error', title: 'Không thể hủy đơn', message: error.message });
  } finally {
    setCancelSubmitting(false);
  }
}

async function runRefundOrderTask({
  refundModalOrder,
  payload,
  setRefundSubmitting,
  setToast,
  setRefundModalOrder,
  fetchOrders,
  bumpOrderHistoryRefresh,
}) {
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
    bumpOrderHistoryRefresh();
  } catch (error) {
    setToast({
      type: 'error',
      title: 'Hoàn tiền thất bại',
      message: error.message || 'Không thể thực hiện hoàn tiền đơn dịch vụ',
    });
  } finally {
    setRefundSubmitting(false);
  }
}

async function runReverseRefundTask({
  orderId,
  transactionId,
  reason,
  options,
  setToast,
  setRefundModalOrder,
  fetchOrders,
  bumpOrderHistoryRefresh,
}) {
  try {
    const res = await orderService.reverseOrderRefund(orderId, transactionId, reason, options);
    setToast({
      type: 'success',
      title: 'Đã hủy hoàn tiền',
      message: res?.message || `Đã hủy giao dịch hoàn tiền #${transactionId}.`,
    });
    setRefundModalOrder(null);
    void fetchOrders(true);
    bumpOrderHistoryRefresh();
  } catch (error) {
    setToast({
      type: 'error',
      title: 'Hủy hoàn tiền thất bại',
      message: error.message || 'Không thể hủy giao dịch hoàn tiền',
    });
  }
}

async function runOrderIncidentTask({
  payload,
  setIncidentSubmitting,
  setToast,
  setIncidentModalOrder,
  fetchSupportTickets,
  bumpOrderHistoryRefresh,
}) {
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
    bumpOrderHistoryRefresh();
  } catch (error) {
    setToast({
      type: 'error',
      title: 'Ghi nhận sự cố thất bại',
      message: error.message || 'Không thể lưu ghi nhận sự cố đơn dịch vụ',
    });
  } finally {
    setIncidentSubmitting(false);
  }
}

async function runProcessTicketTask({
  ticketId,
  action,
  refundAmountVal,
  note,
  ticketType,
  setToast,
  fetchSupportTickets,
  fetchOrders,
}) {
  try {
    const payload = buildTicketProcessPayload(action, refundAmountVal, note, ticketType);
    await supportService.processRequest(ticketId, payload);
    setToast({
      type: 'success',
      title: 'Thành công',
      message: 'Đã cập nhật trạng thái phiếu yêu cầu.',
    });
    fetchSupportTickets();
    if (action === 'REFUND') fetchOrders(true);
  } catch (err) {
    setToast({
      type: 'error',
      title: 'Thao tác thất bại',
      message: err.message || 'Lỗi khi cập nhật phiếu yêu cầu',
    });
  }
}

function buildNewOrderCreatedToast(newOrder) {
  if (newOrder?.combo_id) {
    const comboSuffix = newOrder.combo_name ? ` (${newOrder.combo_name})` : '';
    const locationText = newOrder.computer_name || 'Tại quầy / Chưa ngồi máy';
    return {
      type: 'success',
      title: 'Có đơn quà kèm Combo cần chuẩn bị',
      message: `Đơn #${newOrder.order_id}${comboSuffix} tại ${locationText} cần chuẩn bị món tặng kèm.`,
    };
  }
  return {
    type: 'success',
    title: 'Có đơn dịch vụ mới',
    message: `Đơn #${newOrder.order_id} tại ${newOrder.computer_name || 'Tại quầy'} vừa được tạo.`,
  };
}

function useStaffSocketSync({
  fetchOrders,
  fetchSupportTickets,
  setToast,
  setIsSocketConnected,
  audioCtxRef,
}) {
  useEffect(() => {
    let isActive = true;
    connectSocket();
    socket.emit('staff:join');

    const handleConnect = () => {
      if (isActive) setIsSocketConnected(true);
    };
    const handleDisconnect = () => {
      if (isActive) setIsSocketConnected(false);
    };

    const handleOrderCreated = (newOrder) => {
      if (!isActive) return;
      playNotificationChime(audioCtxRef);
      setToast(buildNewOrderCreatedToast(newOrder));
      void fetchOrders(true);
    };

    const handleOrderUpdated = () => {
      if (isActive) fetchOrders(true);
    };

    const handleSupportCreated = (newTicket) => {
      if (!isActive || newTicket.type === 'FEEDBACK') return;
      playNotificationChime(audioCtxRef);
      setToast({
        type: 'warning',
        title: 'Có yêu cầu hỗ trợ mới',
        message: `${newTicket.title} - ${newTicket.description || 'Khách cần hỗ trợ tại máy'}`,
      });
      fetchSupportTickets();
      fetchOrders(true);
    };

    const handleSupportUpdated = () => {
      if (isActive) fetchSupportTickets();
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('order:created', handleOrderCreated);
    socket.on('order:updated', handleOrderUpdated);
    socket.on('support:created', handleSupportCreated);
    socket.on('support:updated', handleSupportUpdated);
    setIsSocketConnected(Boolean(socket.connected));

    return () => {
      isActive = false;
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('order:created', handleOrderCreated);
      socket.off('order:updated', handleOrderUpdated);
      socket.off('support:created', handleSupportCreated);
      socket.off('support:updated', handleSupportUpdated);
    };
  }, [fetchOrders, fetchSupportTickets, setToast, setIsSocketConnected, audioCtxRef]);
}

export function useStaffOrdersBoard() {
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
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [orderHistoryRefreshKey, setOrderHistoryRefreshKey] = useState(0);

  const bumpOrderHistoryRefresh = useCallback(() => {
    setOrderHistoryRefreshKey((k) => k + 1);
  }, []);

  const [supportTickets, setSupportTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  const isMountedRef = useRef(true);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    };
  }, []);

  const fetchOrders = useCallback(
    async (isSilent = false) => {
      const shouldToggleLoading = !isSilent && activeTab !== 'TICKETS';
      if (shouldToggleLoading) setLoadingOrders(true);
      try {
        const res = await orderService.getStaffPendingOrders(getStaffOrdersQueryParams(activeTab));
        if (!isMountedRef.current) return;
        setOrderCounts(res.counts || { pending: 0, preparing: 0, unpaid: 0 });
        if (activeTab !== 'TICKETS') {
          setOrders(Array.isArray(res.orders) ? res.orders : []);
        }
      } catch (error) {
        if (isMountedRef.current && activeTab !== 'TICKETS') {
          setToast({
            type: 'error',
            title: 'Lỗi tải đơn dịch vụ',
            message: error.message || 'Không thể lấy danh sách đơn từ máy chủ',
          });
        }
      } finally {
        if (isMountedRef.current && shouldToggleLoading) setLoadingOrders(false);
      }
    },
    [activeTab]
  );

  const fetchSupportTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await supportService.getStaffRequests({
        type: 'MACHINE_SUPPORT,ORDER_DISPUTE',
        status: 'PENDING,IN_PROGRESS',
        limit: 50,
      });
      if (isMountedRef.current) {
        setSupportTickets(res.rows || []);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách phiếu hỗ trợ:', err);
    } finally {
      if (isMountedRef.current) setLoadingTickets(false);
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

  useStaffSocketSync({
    fetchOrders,
    fetchSupportTickets,
    setToast,
    setIsSocketConnected,
    audioCtxRef,
  });

  const handleProcessTicket = (
    ticketId,
    action,
    refundAmountVal = null,
    note = '',
    ticketType = null
  ) =>
    runProcessTicketTask({
      ticketId,
      action,
      refundAmountVal,
      note,
      ticketType,
      setToast,
      fetchSupportTickets,
      fetchOrders,
    });

  const handleConfirmCash = (order, options = {}) => {
    setCollectPaymentModal({ order, completeOrder: Boolean(options.completeOrder) });
  };

  const handleConfirmCollectPayment = (paymentMethod) =>
    runCollectPaymentTask({
      modalState: collectPaymentModal,
      paymentMethod,
      setCollectPaymentSubmitting,
      setActionLoadingId,
      setToast,
      setCollectPaymentModal,
      fetchOrders,
      bumpOrderHistoryRefresh,
    });

  const handleStartCooking = (orderId) =>
    runOrderMutation({
      orderId,
      setActionLoadingId,
      setToast,
      fetchOrders,
      task: () => orderService.updateOrderStatus(orderId, 'PREPARING'),
      successToast: {
        type: 'success',
        title: 'Đã tiếp nhận đơn',
        message: `Đơn #${orderId} đang được chuẩn bị.`,
      },
    });

  const handleCompleteOrder = (orderId) =>
    runOrderMutation({
      orderId,
      setActionLoadingId,
      setToast,
      fetchOrders,
      task: () => orderService.updateOrderStatus(orderId, 'COMPLETED'),
      successToast: {
        type: 'success',
        title: 'Đã giao đơn',
        message: `Đơn #${orderId} đã giao hoàn tất.`,
      },
    });

  const handleConfirmCancelSubmit = (e, refundMethod = null) => {
    e.preventDefault();
    return runCancelOrderTask({
      cancelModalOrder,
      cancelReason,
      refundMethod,
      setCancelSubmitting,
      setToast,
      setCancelModalOrder,
      setCancelReason,
      fetchOrders,
    });
  };

  const handleConfirmRefundSubmit = (payload) =>
    runRefundOrderTask({
      refundModalOrder,
      payload,
      setRefundSubmitting,
      setToast,
      setRefundModalOrder,
      fetchOrders,
      bumpOrderHistoryRefresh,
    });

  const handleReverseRefund = (orderId, transactionId, reason, options = {}) =>
    runReverseRefundTask({
      orderId,
      transactionId,
      reason,
      options,
      setToast,
      setRefundModalOrder,
      fetchOrders,
      bumpOrderHistoryRefresh,
    });

  const handleSubmitOrderIncident = (payload) =>
    runOrderIncidentTask({
      payload,
      setIncidentSubmitting,
      setToast,
      setIncidentModalOrder,
      fetchSupportTickets,
      bumpOrderHistoryRefresh,
    });

  const handleCreateTopUpSubmit = async (formData) => {
    const successMsg = await submitCounterWalletTransaction(formData);
    setToast({ type: 'success', title: 'Giao dịch ví thành công', message: successMsg });
  };

  const handleCounterOrderCreated = () => {
    void fetchOrders(true);
    setToast({
      type: 'success',
      title: 'Tạo đơn tại quầy thành công',
      message: 'Đơn dịch vụ mới đã được tạo và ghi nhận.',
    });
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

  const handleOpenCancelModal = (ord) => {
    setCancelModalOrder(ord);
    setCancelReason('');
  };

  const pendingTicketsCount = supportTickets.filter((t) => t.status === 'PENDING').length;
  const tabs = buildStaffTabs(orderCounts, pendingTicketsCount);
  const displayedOrders = useMemo(
    () => filterCompletedOrders(orders, activeTab, historySearchQuery),
    [orders, activeTab, historySearchQuery]
  );

  return {
    orders,
    displayedOrders,
    tabs,
    activeTab,
    isTicketsTab: activeTab === 'TICKETS',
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
  };
}
