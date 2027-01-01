import { useState, useEffect, useCallback, useRef } from 'react';
import MachineService from '../../shared/api/machine.service';
import { socket, connectSocket } from '../../shared/socket/socket';
import { useAuth } from '../../shared/context/AuthContext';

export const WIDGET_STATUS = Object.freeze({
  NO_ACTIVE_SESSION: 'NO_ACTIVE_SESSION',
  LOADING: 'LOADING',
  ACTIVE: 'ACTIVE',
  ERROR: 'ERROR',
  LOGGING_OUT: 'LOGGING_OUT',
  ENDED: 'ENDED',
});

const SYNC_CHANNEL_NAME = 'nexus_rental_session_sync';

export function useActiveRentalSession() {
  const { currentUser, isAuthenticated } = useAuth();
  const memberId = currentUser?.member_id ?? currentUser?.id ?? currentUser?.user_id ?? null;

  const [session, setSession] = useState(null);
  const [widgetStatus, setWidgetStatus] = useState(WIDGET_STATUS.NO_ACTIVE_SESSION);
  const [errorMessage, setErrorMessage] = useState('');
  const [logoutFeedback, setLogoutFeedback] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSocketConnected, setIsSocketConnected] = useState(Boolean(socket.connected));

  const sessionRef = useRef(null);
  sessionRef.current = session;
  const fetchRequestRef = useRef(0);

  const logoutInFlightRef = useRef(false);
  const broadcastRef = useRef(null);

  const fetchSession = useCallback(
    async ({ silent = false } = {}) => {
      const requestId = ++fetchRequestRef.current;
      if (!isAuthenticated || !memberId) {
        setSession(null);
        setWidgetStatus(WIDGET_STATUS.NO_ACTIVE_SESSION);
        setErrorMessage('');
        return;
      }

      if (silent) {
        setIsRefreshing(true);
      } else if (!sessionRef.current) {
        setWidgetStatus(WIDGET_STATUS.LOADING);
      }

      try {
        const result = await MachineService.getMyActiveSession();
        if (requestId !== fetchRequestRef.current) return;
        setErrorMessage('');

        if (result?.hasActiveSession && result?.session) {
          setSession(result.session);
          setWidgetStatus(WIDGET_STATUS.ACTIVE);
          setLogoutFeedback(null);
        } else {
          // Nếu trước đó đang ACTIVE mà giờ backend không còn phiên -> đã kết thúc từ nơi khác
          if (sessionRef.current) {
            setSession(null);
            setWidgetStatus(WIDGET_STATUS.ENDED);
          } else {
            setSession(null);
            setWidgetStatus(WIDGET_STATUS.NO_ACTIVE_SESSION);
          }
        }
      } catch (err) {
        if (requestId !== fetchRequestRef.current) return;
        const msg = err?.message || 'Không thể tải thông tin phiên thuê từ máy chủ.';
        setErrorMessage(msg);
        if (!sessionRef.current) {
          setWidgetStatus(WIDGET_STATUS.ERROR);
        }
      } finally {
        if (requestId === fetchRequestRef.current) {
          setIsRefreshing(false);
        }
      }
    },
    [isAuthenticated, memberId]
  );

  // Initial load on mount / user change
  useEffect(() => {
    fetchSession({ silent: false });
  }, [fetchSession]);

  // Multi-tab synchronization via BroadcastChannel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    broadcastRef.current = channel;

    channel.onmessage = (event) => {
      const payload = event?.data;
      if (!payload || Number(payload.memberId) !== Number(memberId)) return;

      if (payload.type === 'SESSION_ENDED') {
        setSession(null);
        setWidgetStatus(WIDGET_STATUS.ENDED);
        setLogoutFeedback({
          type: 'success',
          message: 'Phiên thuê máy đã được kết thúc từ một tab khác.',
        });
      } else if (payload.type === 'SESSION_REFRESH') {
        fetchSession({ silent: true });
      }
    };

    return () => {
      channel.close();
      broadcastRef.current = null;
    };
  }, [memberId, fetchSession]);

  // Reuse shared Socket.IO connection
  useEffect(() => {
    if (!isAuthenticated || !memberId) return undefined;

    connectSocket();
    setIsSocketConnected(Boolean(socket.connected));

    if (socket.connected) {
      socket.emit('customer:join', memberId);
    }

    const handleConnect = () => {
      setIsSocketConnected(true);
      socket.emit('customer:join', memberId);
      // Đồng bộ lại dữ liệu ngay khi kết nối Socket.IO được khôi phục
      fetchSession({ silent: true });
    };

    const handleDisconnect = () => {
      setIsSocketConnected(false);
    };

    const handleConnectError = () => {
      setIsSocketConnected(false);
    };

    const handleSessionTimeUpdated = (data) => {
      if (!data) return;
      const current = sessionRef.current;
      const matchesMember = data.memberId && Number(data.memberId) === Number(memberId);
      const matchesComputer =
        current && data.computerId && Number(data.computerId) === Number(current.computer_id);

      if (!matchesMember && !matchesComputer) return;
      if (!current) {
        if (matchesMember) fetchSession({ silent: false });
        return;
      }

      fetchRequestRef.current += 1;
      setIsRefreshing(false);

      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          remaining_minutes: data.remainingMinutes ?? prev.remaining_minutes,
          real_balance: data.realBalance ?? prev.real_balance,
          bonus_balance: data.bonusBalance ?? prev.bonus_balance,
          total_balance: data.totalBalance ?? prev.total_balance,
          has_active_combo: data.hasActiveCombo ?? prev.has_active_combo,
        };
      });
    };

    const handleMemberBalanceUpdated = (data) => {
      if (!data || Number(data.memberId) !== Number(memberId)) return;
      if (sessionRef.current) {
        fetchRequestRef.current += 1;
        setIsRefreshing(false);
      }
      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          real_balance: data.realBalance ?? prev.real_balance,
          bonus_balance: data.bonusBalance ?? prev.bonus_balance,
          total_balance: data.totalBalance ?? prev.total_balance,
        };
      });
    };

    const handleMachineUpdated = (machine) => {
      if (!machine) return;
      const current = sessionRef.current;
      if (!current) {
        if (
          machine.memberId &&
          Number(machine.memberId) === Number(memberId) &&
          machine.status === 'IN_USE'
        ) {
          fetchSession({ silent: true });
        }
        return;
      }

      const matchesComputer =
        (machine.computerId && Number(machine.computerId) === Number(current.computer_id)) ||
        (machine.machineId && machine.machineId === current.computer_name);

      if (!matchesComputer) return;
      fetchRequestRef.current += 1;
      setIsRefreshing(false);

      if (machine.status === 'ONLINE' && !machine.memberId) {
        setSession(null);
        setWidgetStatus(WIDGET_STATUS.ENDED);
        return;
      }

      setSession((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          computer_status: machine.status || prev.computer_status,
          remaining_minutes: machine.remainingMinutes ?? prev.remaining_minutes,
          real_balance: machine.realBalance ?? prev.real_balance,
          bonus_balance: machine.bonusBalance ?? prev.bonus_balance,
          total_balance: machine.totalBalance ?? prev.total_balance,
          has_active_combo: machine.hasActiveCombo ?? prev.has_active_combo,
        };
      });
    };

    const handleSessionEnded = (data) => {
      if (data?.memberId && Number(data.memberId) !== Number(memberId)) return;
      setSession(null);
      setWidgetStatus(WIDGET_STATUS.ENDED);
      if (data?.reason === 'INSUFFICIENT_BALANCE') {
        setLogoutFeedback({
          type: 'error',
          message: 'Phiên thuê đã kết thúc do số dư tài khoản không đủ.',
        });
      }
    };

    const handlePairingLifecycle = () => {
      fetchSession({ silent: true });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('session:time_updated', handleSessionTimeUpdated);
    socket.on('member:balance_updated', handleMemberBalanceUpdated);
    socket.on('machine:updated', handleMachineUpdated);
    socket.on('rental:session_ended', handleSessionEnded);
    socket.on('remote:pairing:completed', handlePairingLifecycle);
    socket.on('remote:pairing:cancelled', handlePairingLifecycle);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('session:time_updated', handleSessionTimeUpdated);
      socket.off('member:balance_updated', handleMemberBalanceUpdated);
      socket.off('machine:updated', handleMachineUpdated);
      socket.off('rental:session_ended', handleSessionEnded);
      socket.off('remote:pairing:completed', handlePairingLifecycle);
      socket.off('remote:pairing:cancelled', handlePairingLifecycle);
    };
  }, [isAuthenticated, memberId, fetchSession]);

  const logoutSession = useCallback(async () => {
    if (logoutInFlightRef.current || !sessionRef.current) return { ok: false };
    logoutInFlightRef.current = true;
    setWidgetStatus(WIDGET_STATUS.LOGGING_OUT);
    setLogoutFeedback(null);

    try {
      const res = await MachineService.logoutMySession(sessionRef.current.rental_session_id);
      setSession(null);
      setWidgetStatus(WIDGET_STATUS.ENDED);
      setLogoutFeedback({
        type: 'success',
        message: res?.message || 'Đã kết thúc phiên thuê máy thành công.',
      });

      if (broadcastRef.current) {
        broadcastRef.current.postMessage({ type: 'SESSION_ENDED', memberId });
      }
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Không thể kết thúc phiên thuê. Vui lòng thử lại.';
      setWidgetStatus(sessionRef.current ? WIDGET_STATUS.ACTIVE : WIDGET_STATUS.ERROR);
      setLogoutFeedback({
        type: 'error',
        message: msg,
      });
      return { ok: false, error: msg };
    } finally {
      logoutInFlightRef.current = false;
    }
  }, [memberId]);

  const dismissEndedState = useCallback(() => {
    setLogoutFeedback(null);
    setErrorMessage('');
    setWidgetStatus(WIDGET_STATUS.NO_ACTIVE_SESSION);
  }, []);

  return {
    session,
    widgetStatus,
    errorMessage,
    logoutFeedback,
    isRefreshing,
    isSocketConnected,
    refreshSession: () => fetchSession({ silent: Boolean(sessionRef.current) }),
    logoutSession,
    dismissEndedState,
  };
}
