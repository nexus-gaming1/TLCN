import React, { useState, useEffect } from 'react';
import { useActiveRentalSession, WIDGET_STATUS } from './useActiveRentalSession';
import RentalWidgetButton from './RentalWidgetButton';
import RentalWidgetPanel from './RentalWidgetPanel';
import { useAuth } from '../../shared/context/AuthContext';

/**
 * FloatingRentalWidget
 * Fixed bottom-right widget for Customer Portal to monitor active rental session
 * (local or remote) and initiate safe backend-verified logout.
 */
export default function FloatingRentalWidget() {
  const { isAuthenticated, role } = useAuth();
  const [isExpanded, setIsExpanded] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const {
    session,
    widgetStatus,
    errorMessage,
    logoutFeedback,
    isRefreshing,
    isSocketConnected,
    refreshSession,
    logoutSession,
    dismissEndedState
  } = useActiveRentalSession();

  // Đóng confirm dialog nếu phiên không còn active
  useEffect(() => {
    if (widgetStatus !== WIDGET_STATUS.ACTIVE && widgetStatus !== WIDGET_STATUS.LOGGING_OUT) {
      setShowLogoutConfirm(false);
    }
  }, [widgetStatus]);

  // Hỗ trợ phím Escape để đóng hộp thoại xác nhận hoặc thu gọn widget
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (showLogoutConfirm && widgetStatus !== WIDGET_STATUS.LOGGING_OUT) {
        setShowLogoutConfirm(false);
      } else if (isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExpanded, showLogoutConfirm, widgetStatus]);

  // Chỉ hiển thị cho khách hàng đang đăng nhập
  if (!isAuthenticated || (role !== 'CUSTOMER' && role !== 'MEMBER')) {
    return null;
  }

  // Không có phiên thuê nào đang hoạt động và không cần hiển thị trạng thái kết thúc/lỗi
  if (
    widgetStatus === WIDGET_STATUS.NO_ACTIVE_SESSION ||
    (widgetStatus === WIDGET_STATUS.LOADING && !session && !isExpanded)
  ) {
    return null;
  }

  const handleConfirmLogout = async () => {
    const res = await logoutSession();
    if (res?.ok) {
      setShowLogoutConfirm(false);
    } else {
      setShowLogoutConfirm(false);
    }
  };

  const handleDismissEnded = () => {
    setIsExpanded(false);
    dismissEndedState();
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {isExpanded ? (
        <RentalWidgetPanel
          session={session}
          widgetStatus={widgetStatus}
          errorMessage={errorMessage}
          logoutFeedback={logoutFeedback}
          isRefreshing={isRefreshing}
          isSocketConnected={isSocketConnected}
          showLogoutConfirm={showLogoutConfirm}
          onRefresh={refreshSession}
          onCollapse={() => setIsExpanded(false)}
          onRequestLogout={() => setShowLogoutConfirm(true)}
          onConfirmLogout={handleConfirmLogout}
          onCancelLogout={() => setShowLogoutConfirm(false)}
          onDismissEnded={handleDismissEnded}
        />
      ) : (
        <RentalWidgetButton
          isExpanded={isExpanded}
          widgetStatus={widgetStatus}
          isSocketConnected={isSocketConnected}
          computerName={session?.computer_name}
          onClick={() => setIsExpanded(true)}
        />
      )}
    </div>
  );
}
