import { useState, useEffect, useRef, useCallback } from 'react';
import profileService from '../../../shared/api/profile.service';
import { socket, connectSocket } from '../../../shared/socket/socket';
import { useAuth } from '../../../shared/context/AuthContext';
import { subscribeCustomerWalletSync } from '../../../shared/utils/customerWalletEvents';
import { validateAccountFields } from '../utils/profileValidation';

const TOAST_DURATION_MS = 4000;

/**
 * Custom Hook for Customer Profile
 * Separates data fetching, form handling, validation, and API sync from UI rendering.
 */
export function useCustomerProfile(memberId) {
  const { updateCurrentUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState({ full_name: '', phone: '', email: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [emailOtpState, setEmailOtpState] = useState({ token: '', targetEmail: '', sending: false, verifying: false });
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const latestBalanceUpdateRef = useRef(null);
  const profileRequestRef = useRef(0);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((type, text) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    if (type === 'error') {
      setMessage(null);
      setError(text);
    } else {
      setError(null);
      setMessage(text);
    }
    toastTimerRef.current = setTimeout(() => {
      setMessage(null);
      setError(null);
      toastTimerRef.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const syncAuthUser = useCallback((updatedProfile) => {
    if (!updatedProfile) return;
    updateCurrentUser({
      full_name: updatedProfile.full_name,
      avatar_url: updatedProfile.avatar_url,
      email: updatedProfile.email
    });
  }, [updateCurrentUser]);

  const fetchProfile = useCallback(async () => {
    if (!memberId && memberId !== 0) return;
    const requestId = ++profileRequestRef.current;
    try {
      setLoading(true);
      setError(null);
      const data = await profileService.getProfile(memberId);
      if (requestId !== profileRequestRef.current) return;

      const latestBalanceUpdate = latestBalanceUpdateRef.current;
      const profileData = latestBalanceUpdate && Number(latestBalanceUpdate.memberId) === Number(memberId)
        ? {
          ...data,
          balances: {
            ...data.balances,
            real_balance: latestBalanceUpdate.realBalance,
            bonus_balance: latestBalanceUpdate.bonusBalance
          }
        }
        : data;
      setProfile(profileData);
      syncAuthUser(profileData);
      setFormData({
        full_name: profileData.full_name || '',
        phone: profileData.phone || '',
        email: profileData.email || ''
      });
      setFieldErrors({});
    } catch (err) {
      if (requestId !== profileRequestRef.current) return;
      console.error('Lỗi khi tải thông tin hồ sơ:', err);
      setError(err.message || 'Không thể tải thông tin hồ sơ từ hệ thống.');
    } finally {
      if (requestId === profileRequestRef.current) {
        setLoading(false);
      }
    }
  }, [memberId]);

  useEffect(() => {
    latestBalanceUpdateRef.current = null;
    if (!memberId && memberId !== 0) {
      setLoading(false);
      setError('Chưa xác thực người dùng hoặc thiếu mã thành viên hợp lệ. Vui lòng đăng nhập lại.');
      return;
    }
    fetchProfile();
  }, [memberId, fetchProfile]);

  useEffect(() => {
    const handleMemberBalanceUpdated = (data) => {
      if (!data || Number(data.memberId) !== Number(memberId)) return;
      latestBalanceUpdateRef.current = data;
      setProfile((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          balances: {
            ...prev.balances,
            real_balance: data.realBalance,
            bonus_balance: data.bonusBalance
          }
        };
      });
    };

    const handleRefreshProfile = () => {
      latestBalanceUpdateRef.current = null;
      void fetchProfile();
    };

    socket.on('member:balance_updated', handleMemberBalanceUpdated);
    socket.on('connect', handleRefreshProfile);
    connectSocket();
    const unsubscribeSync = subscribeCustomerWalletSync(handleRefreshProfile);

    return () => {
      socket.off('member:balance_updated', handleMemberBalanceUpdated);
      socket.off('connect', handleRefreshProfile);
      unsubscribeSync();
    };
  }, [memberId, fetchProfile]);

  const handleAccountFormChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === 'email') {
      setEmailOtpState((prev) => (prev.token ? { token: '', targetEmail: '', sending: false, verifying: false } : prev));
    }
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleResetForm = () => {
    if (!profile) return;
    setFormData({
      full_name: profile.full_name || '',
      phone: profile.phone || '',
      email: profile.email || ''
    });
    setEmailOtpState({ token: '', targetEmail: '', sending: false, verifying: false });
    setFieldErrors({});
  };

  const showAvatarError = (msg) => {
    showToast('error', msg);
  };

  const handleAvatarChange = async (newAvatarUrl) => {
    try {
      setSaving(true);
      const updated = await profileService.updateAvatar(memberId, newAvatarUrl);
      const nextProfile = updated?.data || { ...profile, avatar_url: newAvatarUrl };
      setProfile(nextProfile);
      syncAuthUser(nextProfile);
      showToast('success', 'Đã cập nhật ảnh đại diện thành công!');
    } catch (err) {
      showToast('error', err.message || 'Lỗi khi cập nhật ảnh đại diện.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetAvatar = async () => {
    try {
      setSaving(true);
      const updated = await profileService.resetAvatar(memberId);
      const nextProfile = updated?.data || { ...profile, avatar_url: null };
      setProfile(nextProfile);
      syncAuthUser(nextProfile);
      showToast('success', 'Đã khôi phục ảnh đại diện mặc định!');
    } catch (err) {
      showToast('error', err.message || 'Lỗi khi khôi phục ảnh đại diện.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    const errors = validateAccountFields(formData);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      showToast('error', Object.values(errors)[0]);
      return;
    }

    try {
      setSaving(true);
      const trimmedEmail = formData.email.trim();
      const isClearingEmail = !profile?.has_google_linked && Boolean(profile?.email) && trimmedEmail === '';
      const payload = {
        full_name: formData.full_name.trim(),
        phone: formData.phone.trim(),
        ...(isClearingEmail ? { email: '' } : {})
      };
      const updated = await profileService.updateProfile(memberId, payload);
      const nextProfile = updated?.data || updated;
      if (nextProfile && (nextProfile.member_id || nextProfile.uid)) {
        setProfile(nextProfile);
        setFormData({
          full_name: nextProfile.full_name || '',
          phone: nextProfile.phone || '',
          email: nextProfile.email || ''
        });
        syncAuthUser(nextProfile);
      } else {
        await fetchProfile();
        syncAuthUser({ ...profile, ...payload });
      }
      setFieldErrors({});
      showToast('success', 'Lưu thay đổi hồ sơ cá nhân thành công!');
    } catch (err) {
      console.error('Lỗi khi lưu thông tin:', err);
      showToast('error', err.message || 'Lỗi hệ thống khi lưu thay đổi.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEmailOtp = async () => {
    const trimmedEmail = formData.email.trim().toLowerCase();
    const errors = validateAccountFields({ ...formData, email: trimmedEmail });
    if (!trimmedEmail || errors.email) {
      setFieldErrors((prev) => ({ ...prev, email: errors.email || 'Vui lòng nhập địa chỉ email hợp lệ.' }));
      return;
    }

    setEmailOtpState((prev) => ({ ...prev, sending: true }));
    try {
      const res = await profileService.requestEmailOtp(memberId, trimmedEmail);
      setEmailOtpState({
        token: res.data?.otpToken || '',
        targetEmail: trimmedEmail,
        sending: false,
        verifying: false
      });
      showToast('success', res.message || `Đã gửi mã OTP đến ${trimmedEmail}`);
    } catch (err) {
      setEmailOtpState((prev) => ({ ...prev, sending: false }));
      showToast('error', err.message || 'Không thể gửi mã xác nhận email.');
    }
  };

  const handleVerifyEmailOtp = async (otpCode) => {
    setEmailOtpState((prev) => ({ ...prev, verifying: true }));
    try {
      const res = await profileService.verifyEmailOtp(memberId, {
        otp_token: emailOtpState.token,
        otp: otpCode
      });
      const nextProfile = res.data;
      if (nextProfile) {
        setProfile(nextProfile);
        setFormData((prev) => ({ ...prev, email: nextProfile.email || '' }));
        syncAuthUser(nextProfile);
      }
      setEmailOtpState({ token: '', targetEmail: '', sending: false, verifying: false });
      showToast('success', res.message || 'Xác thực và cập nhật email thành công!');
      return true;
    } catch (err) {
      setEmailOtpState((prev) => ({ ...prev, verifying: false }));
      showToast('error', err.message || 'Mã OTP không đúng hoặc đã hết hạn.');
      return false;
    }
  };

  const handleChangePassword = async (passwordPayload) => {
    try {
      setChangingPassword(true);
      await profileService.changePassword(memberId, passwordPayload);
      showToast('success', 'Đổi mật khẩu tài khoản thành công!');
      return true;
    } catch (err) {
      showToast('error', err.message || 'Không thể đổi mật khẩu.');
      return false;
    } finally {
      setChangingPassword(false);
    }
  };

  const isDirty = profile ? (
    formData.full_name !== (profile.full_name || '') ||
    formData.phone !== (profile.phone || '') ||
    (!profile.has_google_linked && Boolean(profile.email) && formData.email.trim() === '')
  ) : false;

  return {
    profile,
    formData,
    fieldErrors,
    loading,
    saving,
    changingPassword,
    emailOtpState,
    message,
    error,
    isDirty,
    handleAccountFormChange,
    handleResetForm,
    handleAvatarChange,
    handleResetAvatar,
    showAvatarError,
    handleSaveProfile,
    handleRequestEmailOtp,
    handleVerifyEmailOtp,
    handleChangePassword
  };
}
