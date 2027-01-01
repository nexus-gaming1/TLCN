import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import authService from '../api/auth.service';
import { apiClient } from '../api/client';
import useIdleTimer from '../hooks/useIdleTimer';
import ReAuthModal from '../ui/ReAuthModal';
import { clearAiChatSessionStorage } from '../../features/ai-support-chat';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSessionLocked, setIsSessionLocked] = useState(false);
  const [isReAuthModalOpen, setIsReAuthModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  // 1. Tự động kiểm tra HttpOnly Cookie khi tải ứng dụng (Duy trì đăng nhập 1–2 ngày)
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        // Giới hạn thời gian xác thực ban đầu tối đa 3 giây để không bao giờ bị kẹt ở màn hình splash/loading
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('Auth initialization timeout')), 3000);
        });

        const user = await Promise.race([authService.refreshToken(), timeoutPromise]);
        if (isMounted && user) {
          setCurrentUser(user);
        }
      } catch (err) {
        // Chưa đăng nhập, hết hạn hoặc mất kết nối: hủy phiên và giải phóng loading
        if (isMounted) {
          setCurrentUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Theo dõi 30 phút không hoạt động (Inactivity Timeout Tracker)
  const { isIdle, resetTimer } = useIdleTimer({
    timeoutMs: 30 * 60 * 1000, // 30 phút
    onIdle: () => {
      if (currentUser) {
        setIsSessionLocked(true);
      }
    },
  });

  // Tự động kích hoạt cờ sessionLocked khi phát hiện nhàn rỗi
  useEffect(() => {
    if (isIdle && currentUser) {
      setIsSessionLocked(true);
    }
  }, [isIdle, currentUser]);

  const applyAuthenticatedUser = useCallback(
    (user) => {
      setCurrentUser(user);
      setIsSessionLocked(false);
      resetTimer();
    },
    [resetTimer]
  );

  const login = async (identity, password) => {
    const data = await authService.login(identity, password);
    applyAuthenticatedUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await authService.logout();
    clearAiChatSessionStorage();
    setCurrentUser(null);
    setIsSessionLocked(false);
  };

  const updateCurrentUser = useCallback((updates) => {
    setCurrentUser((prev) => {
      if (!prev) return prev;
      const next = typeof updates === 'function' ? updates(prev) : { ...prev, ...updates };
      apiClient.setCurrentUser(next);
      return next;
    });
  }, []);

  /**
   * Xác thực lại mật khẩu (Step-up Auth)
   */
  const verifyPassword = async (password) => {
    await authService.verifyStepUp(password);
    setIsSessionLocked(false);
    resetTimer();
    return true;
  };

  /**
   * Bọc các thao tác nhạy cảm: Nếu quá 30 phút -> Bật popup yêu cầu xác nhận mật khẩu
   * @param {Function} actionCallback Hàm thao tác nhạy cảm (vd: chuyển khoản, reset mật khẩu, xóa)
   */
  const requireStepUpAuth = useCallback(
    (actionCallback) => {
      if (!isSessionLocked) {
        return actionCallback();
      }
      setPendingAction(() => actionCallback);
      setIsReAuthModalOpen(true);
    },
    [isSessionLocked]
  );

  const handleConfirmReAuth = async (password) => {
    await verifyPassword(password);
    setIsReAuthModalOpen(false);
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      action();
    }
  };

  const normalizeRole = (role) => {
    if (!role) return 'CUSTOMER';
    const r = role.toUpperCase();
    if (r === 'MEMBER') return 'CUSTOMER';
    if (r === 'EMPLOYEE') return 'STAFF';
    return r;
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        role: normalizeRole(currentUser?.role),
        loading,
        login,
        logout,
        applyAuthenticatedUser,
        updateCurrentUser,
        isAuthenticated: !!currentUser,
        isSessionLocked,
        verifyPassword,
        requireStepUpAuth,
      }}
    >
      {children}
      {/* Hộp thoại xác thực danh tính tích hợp sẵn toàn ứng dụng */}
      <ReAuthModal
        isOpen={isReAuthModalOpen}
        user={currentUser}
        onConfirm={handleConfirmReAuth}
        onClose={() => {
          setIsReAuthModalOpen(false);
          setPendingAction(null);
        }}
      />
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
