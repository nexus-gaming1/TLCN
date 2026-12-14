import { useState, useEffect, useRef, useCallback } from 'react';
import profileService from '../../../shared/api/profile.service';
import { socket, connectSocket } from '../../../shared/socket/socket';

/**
 * Custom Hook for Customer Profile
 * Separates data fetching, form handling, and API sync from UI rendering.
 */
export function useCustomerProfile(memberId) {
  const [profile, setProfile] = useState(null);
  const [formData, setFormData] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const latestBalanceUpdateRef = useRef(null);
  const profileRequestRef = useRef(0);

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
      setFormData({
        full_name: profileData.full_name,
        phone: profileData.phone || ''
      });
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

    const handleConnect = () => {
      latestBalanceUpdateRef.current = null;
      fetchProfile();
    };

    socket.on('member:balance_updated', handleMemberBalanceUpdated);
    socket.on('connect', handleConnect);
    connectSocket();

    return () => {
      socket.off('member:balance_updated', handleMemberBalanceUpdated);
      socket.off('connect', handleConnect);
    };
  }, [memberId, fetchProfile]);

  const handleAccountFormChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const showAvatarError = (msg) => {
    setError(msg);
    setTimeout(() => setError(null), 3000);
  };

  const handleAvatarChange = async (newAvatarUrl) => {
    try {
      setSaving(true);
      const updated = await profileService.updateAvatar(memberId, newAvatarUrl);
      if (updated && updated.data) {
        setProfile(updated.data);
      } else {
        setProfile((prev) => ({ ...prev, avatar_url: newAvatarUrl }));
      }
      setMessage('Đã cập nhật ảnh đại diện thành công!');
      setTimeout(() => setMessage(null), 2000);
    } catch (err) {
      setError(err.message || 'Lỗi khi cập nhật ảnh đại diện.');
      setTimeout(() => setError(null), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      setMessage(null);
      setError(null);

      // Save basic profile
      await profileService.updateProfile(memberId, formData);

      setMessage('Lưu thay đổi hồ sơ cá nhân thành công!');
      setTimeout(() => setMessage(null), 2000);
      await fetchProfile();
    } catch (err) {
      console.error('Lỗi khi lưu thông tin:', err);
      setError(err.message || 'Lỗi hệ thống khi lưu thay đổi.');
      setTimeout(() => setError(null), 2000);
    } finally {
      setSaving(false);
    }
  };

  const isDirty = profile ? (
    formData.full_name !== profile.full_name ||
    formData.phone !== (profile.phone || '')
  ) : false;

  return {
    profile,
    formData,
    loading,
    saving,
    message,
    error,
    isDirty,
    handleAccountFormChange,
    handleAvatarChange,
    showAvatarError,
    handleSaveProfile
  };
}
