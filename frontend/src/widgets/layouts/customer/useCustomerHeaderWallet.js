import { useState, useEffect, useCallback } from 'react';
import profileService from '../../../shared/api/profile.service';
import { socket, connectSocket } from '../../../shared/socket/socket';
import {
  notifyCustomerWalletSync,
  subscribeCustomerTopUpOpen,
  subscribeCustomerWalletSync,
} from '../../../shared/utils/customerWalletEvents';

function parseValidBalance(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

function parseValidRankName(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function fetchMemberHeaderSnapshot(memberId) {
  const data = await profileService.getProfile(memberId);
  return {
    realBalance: parseValidBalance(data?.balances?.real_balance),
    rankName: parseValidRankName(data?.rank?.name),
  };
}

export function useCustomerHeaderWallet(memberId) {
  const [realBalance, setRealBalance] = useState(null);
  const [rankName, setRankName] = useState(null);
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState(false);

  const hasValidMemberId = memberId !== undefined && memberId !== null && memberId !== '';

  const refreshBalance = useCallback(async () => {
    if (!hasValidMemberId) return;
    try {
      const snapshot = await fetchMemberHeaderSnapshot(memberId);
      if (snapshot.realBalance !== null) {
        setRealBalance(snapshot.realBalance);
      }
      if (snapshot.rankName !== null) {
        setRankName(snapshot.rankName);
      }
    } catch (err) {
      console.warn('[CustomerHeader] Không thể tải số dư ví:', err?.message);
    }
  }, [hasValidMemberId, memberId]);

  useEffect(() => {
    if (!hasValidMemberId) {
      setRealBalance(null);
      setRankName(null);
      return undefined;
    }

    let active = true;
    const loadInitial = async () => {
      try {
        const snapshot = await fetchMemberHeaderSnapshot(memberId);
        if (!active) return;
        if (snapshot.realBalance !== null) {
          setRealBalance(snapshot.realBalance);
        }
        if (snapshot.rankName !== null) {
          setRankName(snapshot.rankName);
        }
      } catch (err) {
        console.warn('[CustomerHeader] Không thể tải số dư ví ban đầu:', err?.message);
      }
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [hasValidMemberId, memberId]);

  useEffect(() => {
    if (!hasValidMemberId) return undefined;

    const handleBalanceUpdated = (data) => {
      if (!data || Number(data.memberId) !== Number(memberId)) return;
      const nextReal = parseValidBalance(data.realBalance);
      if (nextReal !== null) {
        setRealBalance(nextReal);
      }
    };

    const handleReconnect = () => {
      void refreshBalance();
    };

    connectSocket();
    socket.on('member:balance_updated', handleBalanceUpdated);
    socket.on('connect', handleReconnect);

    const unsubscribeOpen = subscribeCustomerTopUpOpen(() => {
      setIsTopUpModalOpen(true);
    });

    const unsubscribeSync = subscribeCustomerWalletSync((detail) => {
      if (detail?.source === 'topup-modal-close') return;
      const nextReal = parseValidBalance(detail?.realBalance);
      if (nextReal !== null) {
        setRealBalance(nextReal);
        return;
      }
      void refreshBalance();
    });

    return () => {
      socket.off('member:balance_updated', handleBalanceUpdated);
      socket.off('connect', handleReconnect);
      unsubscribeOpen();
      unsubscribeSync();
    };
  }, [hasValidMemberId, memberId, refreshBalance]);

  const openTopUpModal = useCallback(() => {
    setIsTopUpModalOpen(true);
  }, []);

  const closeTopUpModal = useCallback(() => {
    setIsTopUpModalOpen(false);
    void refreshBalance();
    notifyCustomerWalletSync({ source: 'topup-modal-close' });
  }, [refreshBalance]);

  return {
    realBalance,
    rankName,
    isTopUpModalOpen,
    openTopUpModal,
    closeTopUpModal,
  };
}
