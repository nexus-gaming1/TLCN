import { useState, useRef, useEffect } from 'react';
import {
  User,
  LogOut,
  ChevronDown,
  ShieldCheck,
  BellRing,
  ClipboardList,
  ExternalLink,
  Wallet,
  Plus,
  Menu,
  Award,
} from 'lucide-react';
import { useAuth } from '../../../shared/context/AuthContext';
import CustomerSupportModal from './CustomerSupportModal';
import TopUpModal from '../../../features/customer-profile/components/TopUpModal';
import { useCustomerHeaderWallet } from './useCustomerHeaderWallet';

function getInitials(fullName, username) {
  const source = (fullName || username || 'NX').trim();
  const parts = source.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatHeaderBalance(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '...';
  }
  return `${Math.round(Number(amount)).toLocaleString('vi-VN')} đ`;
}

function resolveHeaderMemberId(user) {
  return user?.member_id ?? user?.id ?? user?.user_id ?? null;
}

function CustomerWalletPill({ balanceText, onOpenTopUp }) {
  return (
    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/90 p-0.5 sm:p-1 shadow-2xs shrink-0">
      <div
        className="flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-0.5"
        title="Số dư Ví chính (dùng cho giờ chơi, gói Combo và dịch vụ tại quán)"
      >
        <Wallet className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
        <span className="hidden md:inline text-[11px] font-semibold text-slate-500 whitespace-nowrap">
          Ví chính:
        </span>
        <span className="text-xs font-mono font-extrabold text-slate-900 whitespace-nowrap">
          {balanceText}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenTopUp}
        className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
        title="Nạp tiền vào Ví chính qua VietQR"
      >
        <Plus className="w-3.5 h-3.5 shrink-0" />
        <span>Nạp</span>
      </button>
    </div>
  );
}

function HeaderUserAvatar({
  avatarUrl,
  fullName,
  username,
  avatarError,
  onError,
  sizeClass,
  iconClass,
  extraClass = '',
}) {
  if (avatarUrl && !avatarError) {
    return (
      <div
        className={`${sizeClass} rounded-full overflow-hidden shrink-0 bg-gradient-to-br from-cyan-600 to-indigo-700 flex items-center justify-center text-white relative ${extraClass}`}
      >
        <img
          src={avatarUrl}
          alt="User Avatar"
          onError={onError}
          className="w-full h-full max-w-full max-h-full rounded-full object-cover block"
        />
      </div>
    );
  }

  const hasName = Boolean(fullName || username);
  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden shrink-0 bg-gradient-to-br from-cyan-600 to-indigo-700 flex items-center justify-center text-white relative ${extraClass}`}
    >
      <span className="text-xs font-extrabold tracking-wider">
        {hasName ? getInitials(fullName, username) : <User className={iconClass} />}
      </span>
    </div>
  );
}

function CustomerUserDropdown({
  displayUser,
  profileName,
  usernameText,
  rankBadgeText,
  avatarError,
  onAvatarError,
  onClose,
  onLogout,
}) {
  return (
    <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] bg-white rounded-2xl shadow-xl border border-slate-200/90 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
      {/* Header Info Inside Dropdown */}
      <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center gap-3">
        <HeaderUserAvatar
          avatarUrl={displayUser?.avatar_url}
          fullName={displayUser?.full_name}
          username={displayUser?.username}
          avatarError={avatarError}
          onError={onAvatarError}
          sizeClass="w-10 h-10"
          iconClass="w-5 h-5 text-white"
          extraClass="shadow-xs"
        />
        <div className="flex flex-col min-w-0">
          <p className="text-xs font-extrabold text-slate-900 truncate">{profileName}</p>
          <p className="text-[11px] text-slate-500 font-mono truncate mt-0.5">@{usernameText}</p>
          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-mono font-bold w-fit max-w-full">
            <Award className="w-3 h-3 text-amber-600 shrink-0" />
            <span className="truncate">{rankBadgeText}</span>
          </div>
        </div>
      </div>

      {/* Quick Navigation Options */}
      <div className="px-1.5 py-1.5 space-y-0.5">
        <a
          href="https://docs.google.com/forms/d/e/1FAIpQLSd6-4ei_mewc3Gcmj5XoHM2PXIGTlcVo_wASW3QLEGDPlythw/viewform?usp=header"
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
          className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-cyan-700 rounded-xl transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ClipboardList className="w-4 h-4 text-cyan-600" />
            <span>Khảo Sát Cải Thiện</span>
          </span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        </a>
      </div>

      {/* Logout Action */}
      {onLogout && (
        <div className="border-t border-slate-100 px-1.5 pt-1.5 mt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-extrabold text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-xl transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span>Đăng Xuất</span>
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * CustomerHeader Widget
 * Located at: widgets/layouts/customer/CustomerHeader.jsx
 * Dedicated top navbar for Customer Portal with Wallet Pill, Shared TopUpModal, and Profile Dropdown.
 */
export default function CustomerHeader({ user, onLogout, onMenuClick }) {
  const { currentUser } = useAuth();
  const displayUser = currentUser || user;
  const memberId = resolveHeaderMemberId(displayUser);

  const [isOpen, setIsOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const dropdownRef = useRef(null);

  const { realBalance, rankName, isTopUpModalOpen, openTopUpModal, closeTopUpModal } =
    useCustomerHeaderWallet(memberId);

  useEffect(() => {
    setAvatarError(false);
  }, [displayUser?.avatar_url]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const greetingName = displayUser?.full_name || 'Hội viên';
  const profileName = displayUser?.full_name || 'Hội viên';
  const usernameText = displayUser?.username || 'user';
  const resolvedRankName =
    rankName || displayUser?.memberProfile?.MembershipRank?.name || displayUser?.rankName || null;
  const rankBadgeText = resolvedRankName ? `Hạng ${resolvedRankName}` : 'Hội viên NEXUS';
  const balanceText = formatHeaderBalance(realBalance);

  return (
    <>
      <header className="fixed top-0 left-0 lg:left-[17.5rem] right-0 h-16 bg-white/90 backdrop-blur-md z-40 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 lg:px-8 border-b border-slate-200/80 text-slate-800 shadow-xs">
        <div className="flex items-center gap-2 sm:gap-3 text-xs font-mono min-w-0">
          {onMenuClick && (
            <button
              type="button"
              onClick={onMenuClick}
              className="lg:hidden p-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors cursor-pointer shrink-0"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <span className="hidden sm:inline text-slate-400 uppercase tracking-wider font-semibold truncate">
            Xin chào, {greetingName}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 lg:gap-4 shrink-0">
          {/* Pill số dư Ví chính + nút Nạp nhanh dùng chung */}
          <CustomerWalletPill balanceText={balanceText} onOpenTopUp={openTopUpModal} />

          {/* Nút gọi hỗ trợ */}
          <button
            type="button"
            onClick={() => setIsSupportModalOpen(true)}
            className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-700 font-extrabold text-xs border border-cyan-200 transition-all shadow-2xs cursor-pointer whitespace-nowrap"
            title="Gọi nhân viên hoặc đánh giá dịch vụ"
            aria-label="Hỗ Trợ và Đánh Giá"
          >
            <BellRing className="w-4 h-4 text-cyan-600 animate-pulse shrink-0" />
            <span className="hidden lg:inline">Hỗ Trợ &amp; Đánh Giá</span>
          </button>

          {/* User Profile Dropdown Container */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="flex items-center gap-1.5 sm:gap-2.5 p-1 sm:p-1.5 rounded-xl hover:bg-slate-100 transition-all cursor-pointer group focus:outline-none"
              title="Tùy chọn tài khoản khách hàng"
            >
              <HeaderUserAvatar
                avatarUrl={displayUser?.avatar_url}
                fullName={displayUser?.full_name}
                username={displayUser?.username}
                avatarError={avatarError}
                onError={() => setAvatarError(true)}
                sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                iconClass="w-4 h-4 text-white"
                extraClass="shadow-sm group-hover:scale-105 transition-transform"
              />
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-extrabold text-slate-900 leading-tight group-hover:text-cyan-700 transition-colors">
                  {profileName}
                </span>
                <span className="font-mono text-[10px] text-cyan-600 font-bold flex items-center gap-1 leading-tight mt-0.5">
                  <ShieldCheck className="w-3 h-3 inline text-cyan-500" />
                  <span>@{usernameText}</span>
                </span>
              </div>
              <ChevronDown
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 group-hover:text-slate-600 transition-transform duration-200 ${
                  isOpen ? 'rotate-180 text-cyan-600' : ''
                }`}
              />
            </button>

            {isOpen && (
              <CustomerUserDropdown
                displayUser={displayUser}
                profileName={profileName}
                usernameText={usernameText}
                rankBadgeText={rankBadgeText}
                avatarError={avatarError}
                onAvatarError={() => setAvatarError(true)}
                onClose={() => setIsOpen(false)}
                onLogout={onLogout}
              />
            )}
          </div>
        </div>
      </header>

      {/* Modal hỗ trợ khách hàng */}
      <CustomerSupportModal
        isOpen={isSupportModalOpen}
        onClose={() => setIsSupportModalOpen(false)}
      />

      {/* Modal nạp tiền VietQR dùng chung cho toàn bộ Cổng Khách Hàng */}
      <TopUpModal
        isOpen={isTopUpModalOpen}
        onClose={closeTopUpModal}
        memberId={memberId}
      />
    </>
  );
}