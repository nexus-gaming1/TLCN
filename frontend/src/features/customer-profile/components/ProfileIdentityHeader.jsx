import React, { useState } from 'react';
import { Camera, Star, Copy, Check, X, User } from 'lucide-react';

const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_RAW_AVATAR_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_AVATAR_DATA_URL_LENGTH = 65000;
const AVATAR_MAX_DIMENSION = 256;

const STATUS_DISPLAY_MAP = {
  ACTIVE: {
    label: 'Trạng thái: Hoạt động (Active)',
    containerClass: 'bg-green-50 text-green-700 border-green-200',
    dotClass: 'bg-green-500 animate-pulse',
  },
  INACTIVE: {
    label: 'Trạng thái: Tạm ngưng (Inactive)',
    containerClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  LOCKED: {
    label: 'Trạng thái: Đang khóa (Locked)',
    containerClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  BANNED: {
    label: 'Trạng thái: Bị cấm (Banned)',
    containerClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

function compressAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh đã chọn.'));
    reader.onloadend = () => {
      const dataUrl = reader.result;
      if (file.type === 'image/gif') {
        if (typeof dataUrl === 'string' && dataUrl.length <= MAX_AVATAR_DATA_URL_LENGTH) {
          resolve(dataUrl);
        } else {
          reject(
            new Error(
              'Ảnh GIF quá lớn (tối đa ~48KB). Vui lòng chọn ảnh nhỏ hơn hoặc định dạng JPG/PNG.'
            )
          );
        }
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ hoặc bị hỏng.'));
      img.onload = () => {
        const scale = Math.min(1, AVATAR_MAX_DIMENSION / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        if (compressed.length > MAX_AVATAR_DATA_URL_LENGTH) {
          reject(
            new Error('Ảnh sau khi nén vẫn vượt quá giới hạn lưu trữ. Vui lòng chọn ảnh khác.')
          );
          return;
        }
        resolve(compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function getInitials(fullName, username) {
  const source = (fullName || username || 'NX').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * ProfileIdentityHeader Component
 * Displays customer identity banner, avatar preview/reset controls, rank badge, and dynamic status.
 */
export default function ProfileIdentityHeader({
  profile,
  saving = false,
  onAvatarChange,
  onAvatarError,
}) {
  const [copied, setCopied] = useState(false);
  const [pendingPreview, setPendingPreview] = useState(null);
  const uidString = profile?.uid || 'NX-0000';
  const fileInputRef = React.useRef(null);

  const statusInfo = STATUS_DISPLAY_MAP[profile?.status] || STATUS_DISPLAY_MAP.ACTIVE;
  const displayedAvatar = pendingPreview || profile?.avatar_url;

  const handleCopyUid = () => {
    navigator.clipboard.writeText(uidString);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAvatarClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      onAvatarError?.('Chỉ hỗ trợ ảnh định dạng PNG, JPG, WEBP hoặc GIF.');
      return;
    }

    if (file.size > MAX_RAW_AVATAR_BYTES) {
      onAvatarError?.('Dung lượng ảnh tối đa là 2MB.');
      return;
    }

    try {
      const processedAvatar = await compressAvatarImage(file);
      setPendingPreview(processedAvatar);
    } catch (err) {
      onAvatarError?.(err.message || 'Không thể xử lý ảnh đại diện.');
    }
  };

  const handleConfirmAvatar = async () => {
    if (!pendingPreview || !onAvatarChange) return;
    await onAvatarChange(pendingPreview);
    setPendingPreview(null);
  };

  const handleCancelPreview = () => {
    setPendingPreview(null);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl bg-white shadow-sm border border-slate-200/80">
      {/* Top Banner Gradient */}
      <div
        className="h-24 w-full relative overflow-hidden flex items-start justify-between p-4"
        style={{
          background: 'linear-gradient(135deg, #090e1a 0%, #171d3d 45%, #0369a1 80%, #06b6d4 100%)',
        }}
      >
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#00f2fe 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        ></div>

        <div className="relative z-10 flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/50 backdrop-blur-md text-white border border-white/20 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-[#00f2fe] animate-pulse"></span>
          <span className="tabular-nums text-[11px] uppercase tracking-wider text-[#a5f3fc] font-bold">
            THÀNH VIÊN HỆ THỐNG NEXUS
          </span>
        </div>
      </div>

      {/* Identity Bar & Badges */}
      <div className="px-6 pb-6 pt-3 bg-white flex flex-col gap-4 relative">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 relative z-20">
            {/* Avatar Container */}
            <div className="relative group shrink-0 -mt-10 sm:-mt-12">
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
              />
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shrink-0 shadow-xl ring-4 ring-white bg-gradient-to-br from-cyan-600 to-indigo-700 relative flex items-center justify-center">
                {displayedAvatar ? (
                  <img
                    className="w-full h-full max-w-full max-h-full block object-cover transition-transform duration-300 group-hover:scale-105"
                    alt="Avatar"
                    src={displayedAvatar}
                  />
                ) : (
                  <span className="text-2xl sm:text-3xl font-extrabold text-white tracking-wider flex items-center gap-1">
                    {profile?.full_name || profile?.username ? (
                      getInitials(profile?.full_name, profile?.username)
                    ) : (
                      <User className="w-10 h-10" />
                    )}
                  </span>
                )}
              </div>
              <button
                onClick={handleAvatarClick}
                disabled={saving}
                className="absolute bottom-0 right-0 w-8.5 h-8.5 rounded-full text-white flex items-center justify-center shadow-md transition-transform hover:scale-110 border-2 border-white cursor-pointer disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #06b6d4, #6366f1)' }}
                title="Chọn ảnh đại diện mới"
                type="button"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {/* User Details Column */}
            <div className="flex flex-col gap-1.5 pt-2 sm:pt-0">
              {/* Row 1: Large Display Name */}
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-sans leading-tight">
                {profile?.full_name || 'Khách Hàng NEXUS'}
              </h2>

              {/* Row 2: Nickname & Rank Badge */}
              <div className="flex items-center flex-wrap gap-2.5">
                <span className="text-sm font-semibold text-slate-500 tabular-nums">
                  (@{profile?.username || 'user'})
                </span>
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-800 border border-amber-400/40 shadow-xs">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span className="text-[11px] font-extrabold uppercase tracking-wider tabular-nums">
                    {(profile?.rank?.name || 'Đồng').toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Row 3: Dynamic Activity Status Tag */}
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <div
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border shadow-sm ${statusInfo.containerClass}`}
                >
                  <span className={`w-2 h-2 rounded-full ${statusInfo.dotClass}`}></span>
                  <span className="text-xs font-medium">{statusInfo.label}</span>
                </div>
              </div>
            </div>
          </div>

          {/* UID Box Container (Right Aligned) */}
          <div className="flex items-center gap-2 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 shadow-xs shrink-0 mt-4 md:mt-0 self-start md:self-center">
            <span className="text-[11px] text-slate-500 uppercase font-bold">UID:</span>
            <span className="text-xs font-extrabold text-cyan-700 tabular-nums tracking-wide">
              {uidString}
            </span>
            <button
              onClick={handleCopyUid}
              className="text-slate-400 hover:text-cyan-600 transition-colors flex items-center ml-1 cursor-pointer"
              title="Sao chép UID"
              type="button"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Avatar Preview Action Bar */}
        {pendingPreview && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
            <span className="text-cyan-700 font-semibold">
              Đang xem trước ảnh đại diện mới. Nhấn &ldquo;Lưu ảnh&rdquo; để áp dụng.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelPreview}
                disabled={saving}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Hủy chọn</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmAvatar}
                disabled={saving}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu ảnh'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
