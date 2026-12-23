import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import orderService from '../../../shared/api/order.service';
import profileService from '../../../shared/api/profile.service';
import supportService from '../../../shared/api/support.service';
import { socket, connectSocket } from '../../../shared/socket/socket';
import {
  notifyCustomerWalletSync,
  subscribeCustomerWalletSync,
} from '../../../shared/utils/customerWalletEvents';

function parseValidWalletBalance(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

function createFoodSocketBalanceHandler(memberId, setWalletBalance) {
  return (data) => {
    if (!data || Number(data.memberId) !== Number(memberId)) return;
    const nextReal = parseValidWalletBalance(data.realBalance);
    if (nextReal !== null) {
      setWalletBalance(nextReal);
    }
  };
}

function createFoodWalletSyncHandler(memberId, stateRef, setWalletBalance) {
  return (detail) => {
    if (detail?.source === 'food-order') return;
    void profileService
      .getProfile(memberId)
      .then((res) => {
        const nextReal = parseValidWalletBalance(res?.balances?.real_balance);
        if (stateRef.active && nextReal !== null) {
          setWalletBalance(nextReal);
        }
      })
      .catch(() => {});
  };
}

function useFoodWalletBalanceSync(memberId, setWalletBalance) {
  useEffect(() => {
    if (memberId === undefined || memberId === null || memberId === '') {
      return undefined;
    }

    const stateRef = { active: true };
    const handleBalanceUpdated = createFoodSocketBalanceHandler(memberId, setWalletBalance);
    const handleWalletSync = createFoodWalletSyncHandler(memberId, stateRef, setWalletBalance);

    connectSocket();
    socket.on('member:balance_updated', handleBalanceUpdated);
    const unsubscribeSync = subscribeCustomerWalletSync(handleWalletSync);

    return () => {
      stateRef.active = false;
      socket.off('member:balance_updated', handleBalanceUpdated);
      unsubscribeSync();
    };
  }, [memberId, setWalletBalance]);
}

function formatOrderStatusMessage(updatedOrder) {
  if (updatedOrder.status === 'PREPARING') return 'Đang chuẩn bị';
  if (updatedOrder.status === 'COMPLETED') return 'Đã phục vụ hoàn tất';
  if (updatedOrder.status === 'CANCELLED') {
    const reasonSuffix = updatedOrder.reason ? ` — Lý do: ${updatedOrder.reason}` : '';
    return `Đã hủy đơn ${reasonSuffix}`;
  }
  return updatedOrder.status;
}

function buildOrderUpdatedToast(updatedOrder) {
  const isCancelled = updatedOrder.status === 'CANCELLED';
  return {
    type: isCancelled ? 'error' : 'success',
    title: isCancelled ? 'Đơn hàng đã bị hủy' : 'Trạng thái đơn hàng cập nhật!',
    message: `Đơn #${updatedOrder.order_id} hiện tại: ${formatOrderStatusMessage(updatedOrder)}`,
  };
}

function addItemToCart(prevCart, item) {
  const existing = prevCart.find((i) => i.service_item_id === item.service_item_id);
  if (existing) {
    return prevCart.map((i) =>
      i.service_item_id === item.service_item_id ? { ...i, quantity: i.quantity + 1 } : i
    );
  }
  return [
    ...prevCart,
    {
      service_item_id: item.service_item_id,
      name: item.name,
      price: item.price,
      quantity: 1,
      stock_quantity: item.stock_quantity,
      track_inventory: item.track_inventory !== false,
    },
  ];
}

function updateCartItemQuantity(prevCart, itemId, newQuantity) {
  if (newQuantity <= 0) {
    return prevCart.filter((i) => i.service_item_id !== itemId);
  }
  return prevCart.map((i) =>
    i.service_item_id === itemId ? { ...i, quantity: newQuantity } : i
  );
}

export function useCustomerFoodOrders(memberId) {
  const [menu, setMenu] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('WALLET');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [sessionInfo, setSessionInfo] = useState(null);
  const [walletBalance, setWalletBalance] = useState(0);

  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);

  const [reportModalOrder, setReportModalOrder] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const audioCtxRef = useRef(null);

  // Dọn dẹp WebAudio AudioContext khi unmount để tránh rò rỉ tài nguyên trình duyệt
  useEffect(() => {
    return () => {
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    };
  }, []);

  const playNotifySound = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {
      console.warn('[Audio] Không thể phát âm thanh:', e);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const [menuData, sessionData, profileData] = await Promise.all([
        orderService.getMenu().catch(() => []),
        orderService.checkSessionStatus().catch(() => ({ can_order: false })),
        memberId ? profileService.getProfile(memberId).catch(() => null) : Promise.resolve(null),
      ]);

      setMenu(Array.isArray(menuData) ? menuData : []);
      setSessionInfo(sessionData);

      if (profileData?.balances?.real_balance !== undefined) {
        setWalletBalance(Number.parseFloat(profileData.balances.real_balance || 0));
      }
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Lỗi tải dữ liệu',
        message: error.message || 'Không thể đồng bộ dữ liệu với máy chủ',
      });
    } finally {
      setLoadingMenu(false);
    }
  }, [memberId]);

  const fetchMyOrders = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingOrders(true);
    try {
      const data = await orderService.getMyOrders();
      const list = Array.isArray(data) ? data : data?.data || [];
      setOrders(list);
    } catch (error) {
      if (!isSilent) {
        console.error('Lỗi tải danh sách đơn:', error);
      }
    } finally {
      if (!isSilent) setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialData();
    void fetchMyOrders();
  }, [loadInitialData, fetchMyOrders]);

  useFoodWalletBalanceSync(memberId, setWalletBalance);

  useEffect(() => {
    if (!memberId) return undefined;

    let isActive = true;
    connectSocket();
    socket.emit('customer:join', memberId);

    const handleOrderUpdated = (updatedOrder) => {
      if (!isActive) return;
      playNotifySound();
      setToast(buildOrderUpdatedToast(updatedOrder));
      void fetchMyOrders(true);
      void profileService
        .getProfile(memberId)
        .then((res) => {
          if (isActive && res?.balances?.real_balance !== undefined) {
            setWalletBalance(Number.parseFloat(res.balances.real_balance || 0));
          }
        })
        .catch(() => {});
    };

    socket.on('order:updated', handleOrderUpdated);
    return () => {
      isActive = false;
      socket.off('order:updated', handleOrderUpdated);
    };
  }, [memberId, playNotifySound, fetchMyOrders]);

  const categories = useMemo(() => {
    const set = new Set();
    menu.forEach((item) => {
      if (item.category_name) set.add(item.category_name);
    });
    return ['ALL', ...Array.from(set)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const keyword = searchQuery.toLowerCase().trim();
    return menu.filter((item) => {
      const matchCategory = selectedCategory === 'ALL' || item.category_name === selectedCategory;
      const matchSearch = item.name?.toLowerCase().includes(keyword);
      return matchCategory && matchSearch;
    });
  }, [menu, selectedCategory, searchQuery]);

  const handleAddToCart = useCallback((item) => {
    setCart((prev) => addItemToCart(prev, item));
  }, []);

  const handleUpdateQuantity = useCallback((itemId, newQuantity) => {
    setCart((prev) => updateCartItemQuantity(prev, itemId, newQuantity));
  }, []);

  const handleRemoveItem = useCallback((itemId) => {
    setCart((prev) => prev.filter((i) => i.service_item_id !== itemId));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleSubmitOrder = async () => {
    if (cart.length === 0 || !sessionInfo?.can_order) return;

    setIsSubmitting(true);
    try {
      const payload = {
        paymentMethod,
        items: cart.map((i) => ({
          service_item_id: i.service_item_id,
          quantity: i.quantity,
        })),
      };

      await orderService.createOrder(payload);
      setToast({
        type: 'success',
        title: 'Đặt món thành công!',
        message: 'Đơn hàng của bạn đã được chuyển tới quầy nhân viên!',
      });
      setCart([]);
      void fetchMyOrders(true);
      void loadInitialData();
      notifyCustomerWalletSync({ source: 'food-order' });
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Đặt món thất bại',
        message: error.message || 'Không thể tạo đơn hàng. Vui lòng thử lại!',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    setCancellingOrderId(orderId);
    try {
      await orderService.customerCancelOrder(orderId);
      setToast({
        type: 'warning',
        title: 'Đã hủy đơn hàng',
        message: `Đơn #${orderId} đã được hủy thành công. Tiền (nếu đã trừ ví) đã được hoàn trả!`,
      });
      void fetchMyOrders(true);
      void loadInitialData();
      notifyCustomerWalletSync({ source: 'food-order' });
    } catch (error) {
      setToast({
        type: 'error',
        title: 'Không thể hủy đơn',
        message: error.message || 'Thao tác hủy đơn không thành công.',
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleOpenReportModal = useCallback((order) => {
    setReportModalOrder(order);
    setReportReason('');
  }, []);

  const handleCloseReportModal = useCallback(() => {
    setReportModalOrder(null);
  }, []);

  const handleSubmitReportIssue = async (e) => {
    e.preventDefault();
    if (!reportModalOrder || !reportReason.trim()) return;
    setReportSubmitting(true);
    try {
      await supportService.createRequest({
        type: 'ORDER_DISPUTE',
        order_id: reportModalOrder.order_id,
        title: `[SỰ CỐ ĐƠN HÀNG] Đơn hàng #${reportModalOrder.order_id}`,
        description: reportReason.trim(),
      });
      setToast({
        type: 'success',
        title: 'Đã gửi khiếu nại thành công!',
        message: 'Thu ngân sẽ kiểm tra và thực hiện hoàn tiền lại ví tài khoản cho bạn ngay.',
      });
      setReportModalOrder(null);
      setReportReason('');
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Gửi khiếu nại thất bại',
        message: err.message || 'Không thể tạo yêu cầu khiếu nại',
      });
    } finally {
      setReportSubmitting(false);
    }
  };

  return {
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
  };
}