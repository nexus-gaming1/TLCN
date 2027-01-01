import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CreditCard,
  Banknote,
  QrCode,
  Wallet,
  Check,
  AlertCircle,
  Loader2,
  Gift,
  ArrowRight,
  RotateCcw,
  Monitor,
} from 'lucide-react';
import memberService from '../../../shared/api/member.service';
import { toVietnameseWords } from '../../../shared/utils/formatters';
import MemberSearchCombobox from '../../../shared/ui/MemberSearchCombobox';

const QUICK_AMOUNTS = [20000, 50000, 100000, 200000];
const MAX_TOPUP_AMOUNT = 100_000_000;
const UNSAFE_REGEX = /<script|javascript:|data:\s*text\/html|\0/i;

const ACTION_TABS = [
  { id: 'TOPUP', label: 'Nạp tiền' },
  { id: 'WITHDRAW', label: 'Trừ tiền (Sửa sai)' },
  { id: 'BONUS_ADD', label: 'Tặng khuyến mãi' },
  { id: 'BONUS_DEDUCT', label: 'Thu hồi khuyến mãi' },
];

const ACTION_UI_CONFIG = {
  TOPUP: {
    iconBgCls: 'bg-cyan-600',
    submitBtnCls: 'bg-cyan-600 hover:bg-cyan-700',
    submitLabel: 'Xác nhận nạp tiền',
    notesPlaceholder: 'VD: Hội viên nạp tiền mặt trực tiếp tại quầy...',
  },
  WITHDRAW: {
    iconBgCls: 'bg-rose-600',
    submitBtnCls: 'bg-rose-600 hover:bg-rose-700',
    submitLabel: 'Xác nhận trừ tiền',
    notesPlaceholder: 'VD: Nạp nhầm 500k thay vì 50k, trừ điều chỉnh 450k...',
  },
  BONUS_ADD: {
    iconBgCls: 'bg-cyan-600',
    submitBtnCls: 'bg-cyan-600 hover:bg-cyan-700',
    submitLabel: 'Xác nhận tặng khuyến mãi',
    notesPlaceholder: 'VD: Chương trình khuyến mãi cuối tuần, tặng hội viên thân thiết...',
  },
  BONUS_DEDUCT: {
    iconBgCls: 'bg-rose-600',
    submitBtnCls: 'bg-rose-600 hover:bg-rose-700',
    submitLabel: 'Xác nhận thu hồi',
    notesPlaceholder: 'VD: Tặng nhầm tiền khuyến mãi, thu hồi điều chỉnh...',
  },
};

const PAYMENT_OPTIONS = [
  { value: 'CASH', label: 'Tiền mặt', icon: Banknote, iconColor: 'text-amber-600' },
  { value: 'VIETQR', label: 'Chuyển khoản (VietQR)', icon: QrCode, iconColor: 'text-cyan-600' },
];

/**
 * Chọn tab khởi tạo hợp lệ nằm trong danh sách allowedActions (nếu trang gọi có giới hạn tab)
 */
function resolveStartingAction(initialAction, allowedActions) {
  const validTabs =
    Array.isArray(allowedActions) && allowedActions.length > 0
      ? ACTION_TABS.filter((t) => allowedActions.includes(t.id))
      : ACTION_TABS;
  const fallback = validTabs[0]?.id || 'TOPUP';
  return validTabs.some((t) => t.id === initialAction) ? initialAction : fallback;
}

/**
 * Kiểm tra toàn bộ điều kiện hợp lệ trước khi gửi giao dịch ví lên Backend
 */
function validateTopUpSubmission({
  activeMember,
  actionType,
  numericAmount,
  minAmount,
  trimmedNotes,
  isReasonRequired,
  realBalance,
  bonusBalance,
}) {
  if (!activeMember?.member_id) {
    return 'Vui lòng chọn một tài khoản hội viên hợp lệ.';
  }
  if (UNSAFE_REGEX.test(trimmedNotes)) {
    return 'Lý do / ghi chú chứa ký tự không an toàn.';
  }
  if (!Number.isFinite(numericAmount) || numericAmount < minAmount) {
    return `Số tiền tối thiểu cho giao dịch này là ${minAmount.toLocaleString('vi-VN')} ₫.`;
  }
  if (numericAmount > MAX_TOPUP_AMOUNT) {
    return `Số tiền tối đa là ${MAX_TOPUP_AMOUNT.toLocaleString('vi-VN')} ₫.`;
  }
  if (actionType === 'WITHDRAW' && numericAmount > realBalance) {
    return `Số tiền trừ (${numericAmount.toLocaleString('vi-VN')}đ) vượt quá số dư tài khoản hiện có (${realBalance.toLocaleString('vi-VN')}đ).`;
  }
  if (actionType === 'BONUS_DEDUCT' && numericAmount > bonusBalance) {
    return `Số tiền thu hồi (${numericAmount.toLocaleString('vi-VN')}đ) vượt quá tiền khuyến mãi hiện có (${bonusBalance.toLocaleString('vi-VN')}đ).`;
  }
  if (isReasonRequired && !trimmedNotes) {
    return 'Vui lòng nhập lý do rõ ràng cho thao tác trừ tiền hoặc điều chỉnh khuyến mãi.';
  }
  return null;
}

/**
 * Thẻ hiển thị hội viên đã khóa sẵn (khi mở modal từ Sơ đồ phòng máy)
 */
function LockedMemberBanner({ member }) {
  const displayName = member.full_name || member.username || `Hội viên #${member.member_id}`;
  const showUsernameTag = member.username && member.username !== displayName;

  return (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <span className="text-[11px] font-semibold text-slate-500 block">
          Hội viên thực hiện giao dịch
        </span>
        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
          <span className="text-sm font-extrabold text-slate-900 truncate">{displayName}</span>
          {showUsernameTag && (
            <span className="text-xs tabular-nums text-slate-500">@{member.username}</span>
          )}
        </div>
      </div>
      {member.computer_name && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-400 font-mono text-xs font-black shrink-0">
          <Monitor className="w-3.5 h-3.5" />
          <span>{member.computer_name}</span>
        </span>
      )}
    </div>
  );
}

/**
 * Hiển thị 2 thẻ số dư hiện tại và khung "Dự kiến sau giao dịch"
 */
function MemberBalancePreview({
  realBalance,
  bonusBalance,
  loadingBalance,
  actionType,
  numericAmount,
}) {
  const isPromoAction = actionType === 'BONUS_ADD' || actionType === 'BONUS_DEDUCT';
  const isAddAction = actionType === 'TOPUP' || actionType === 'BONUS_ADD';
  const safeAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;

  let nextReal = realBalance;
  if (!isPromoAction) {
    nextReal = isAddAction ? realBalance + safeAmount : Math.max(0, realBalance - safeAmount);
  }

  let nextBonus = bonusBalance;
  if (isPromoAction) {
    nextBonus = isAddAction ? bonusBalance + safeAmount : Math.max(0, bonusBalance - safeAmount);
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-2.5 rounded-xl bg-cyan-50/60 border border-cyan-200/80">
          <span className="text-[10px] font-bold text-cyan-800 uppercase block">
            Số dư tài khoản
          </span>
          <span className="tabular-nums text-sm font-extrabold text-slate-900 mt-0.5 block">
            {loadingBalance ? 'Đang tải...' : `${realBalance.toLocaleString('vi-VN')}đ`}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
          <span className="text-[10px] font-bold text-slate-600 uppercase block">
            Tiền khuyến mãi
          </span>
          <span className="tabular-nums text-sm font-extrabold text-cyan-700 mt-0.5 block">
            {loadingBalance ? 'Đang tải...' : `${bonusBalance.toLocaleString('vi-VN')}đ`}
          </span>
        </div>
      </div>

      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-[11px] tabular-nums">
        <span className="text-[10px] font-extrabold uppercase text-slate-400 block">
          Dự kiến sau giao dịch
        </span>
        <div className="flex items-center justify-between">
          <span className="text-slate-600 font-sans font-semibold">Số dư tài khoản:</span>
          <span className="flex items-center gap-1.5">
            <span className="text-slate-500">{realBalance.toLocaleString('vi-VN')}đ</span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <strong className={nextReal === realBalance ? 'text-slate-700' : 'text-cyan-700'}>
              {nextReal.toLocaleString('vi-VN')}đ
            </strong>
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-600 font-sans font-semibold">Tiền khuyến mãi:</span>
          <span className="flex items-center gap-1.5">
            <span className="text-slate-500">{bonusBalance.toLocaleString('vi-VN')}đ</span>
            <ArrowRight className="w-3 h-3 text-slate-400" />
            <strong className={nextBonus === bonusBalance ? 'text-slate-700' : 'text-cyan-700'}>
              {nextBonus.toLocaleString('vi-VN')}đ
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Khối chọn Phương thức giao dịch (Tiền mặt / Chuyển khoản VietQR)
 */
function PaymentMethodSelector({ paymentMethod, onChange }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-slate-700">Phương thức giao dịch</span>
      <div className="grid grid-cols-2 gap-2">
        {PAYMENT_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isSelected = paymentMethod === opt.value;
          const optCls = isSelected
            ? 'bg-cyan-50 border-cyan-500 text-cyan-800 font-semibold shadow-xs'
            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100';
          return (
            <label
              key={opt.value}
              className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border cursor-pointer transition-all ${optCls}`}
            >
              <input
                type="radio"
                name="pm"
                value={opt.value}
                checked={isSelected}
                onChange={() => onChange(opt.value)}
                className="hidden"
              />
              <Icon className={`w-4 h-4 ${opt.iconColor} shrink-0`} />
              <span className="text-xs truncate">{opt.label}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

export default function CreateTopUpModal({
  isOpen,
  onClose,
  onSubmit,
  initialAction = 'TOPUP',
  lockedMember = null,
  allowedActions = null,
}) {
  const [actionType, setActionType] = useState(() =>
    resolveStartingAction(initialAction, allowedActions)
  );
  const [selectedMember, setSelectedMember] = useState(null);
  const [freshLockedMember, setFreshLockedMember] = useState(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [amount, setAmount] = useState(50000);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const visibleTabs = useMemo(() => {
    if (Array.isArray(allowedActions) && allowedActions.length > 0) {
      return ACTION_TABS.filter((tab) => allowedActions.includes(tab.id));
    }
    return ACTION_TABS;
  }, [allowedActions]);

  const lockedMemberId = lockedMember?.member_id ?? null;
  const allowedActionsKey = Array.isArray(allowedActions) ? allowedActions.join(',') : '';
  const lockedMemberRef = useRef(lockedMember);
  lockedMemberRef.current = lockedMember;
  const allowedActionsRef = useRef(allowedActions);
  allowedActionsRef.current = allowedActions;

  // Đồng bộ state khởi tạo mỗi lần mở modal và tải dữ liệu mới nhất khi mở từ Sơ đồ phòng máy
  useEffect(() => {
    if (!isOpen) return undefined;

    const currentLocked = lockedMemberRef.current;
    const currentAllowed = allowedActionsRef.current;

    setActionType(resolveStartingAction(initialAction, currentAllowed));
    setAmount(50000);
    setPaymentMethod('CASH');
    setNotes('');
    setErrorMsg(null);

    if (!lockedMemberId || !currentLocked) {
      setSelectedMember(null);
      setFreshLockedMember(null);
      setLoadingBalance(false);
      return undefined;
    }

    let isMounted = true;
    setFreshLockedMember(currentLocked);
    setLoadingBalance(true);

    void memberService
      .getMemberById(lockedMemberId)
      .then((res) => {
        if (!isMounted || !res) return;
        const m = res.data || res;
        setFreshLockedMember({
          ...currentLocked,
          username: m.userInfo?.username || currentLocked.username || '',
          full_name: m.userInfo?.full_name || currentLocked.full_name || '',
          real_balance: Number.parseFloat(m.real_balance ?? currentLocked.real_balance ?? 0),
          bonus_balance: Number.parseFloat(m.bonus_balance ?? currentLocked.bonus_balance ?? 0),
        });
      })
      .catch(() => {
        // Giữ nguyên số dư hiện có từ thẻ máy nếu không gọi được API chi tiết
      })
      .finally(() => {
        if (isMounted) setLoadingBalance(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, initialAction, allowedActionsKey, lockedMemberId]);

  // Đóng hộp thoại bằng phím Escape
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const activeMember = lockedMember ? freshLockedMember || lockedMember : selectedMember;
  const realBalance = Number.parseFloat(activeMember?.real_balance || 0);
  const bonusBalance = Number.parseFloat(activeMember?.bonus_balance || 0);

  const isPromoAction = actionType === 'BONUS_ADD' || actionType === 'BONUS_DEDUCT';
  const isReasonRequired = actionType !== 'TOPUP';
  const minAmount = actionType === 'TOPUP' ? 10000 : 1000;
  const numericAmount = Number(amount) || 0;
  const actionUi = ACTION_UI_CONFIG[actionType] || ACTION_UI_CONFIG.TOPUP;
  const tabGridCols = visibleTabs.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4';

  const handleQuickAmount = (val) => {
    setAmount((prev) => Math.min(MAX_TOPUP_AMOUNT, (Number(prev) || 0) + val));
    setErrorMsg(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedNotes = notes.trim();

    const validationError = validateTopUpSubmission({
      activeMember,
      actionType,
      numericAmount,
      minAmount,
      trimmedNotes,
      isReasonRequired,
      realBalance,
      bonusBalance,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit({
        actionType,
        member_id: activeMember.member_id,
        customer_identifier: activeMember.username || String(activeMember.member_id),
        amount: numericAmount,
        payment_method: isPromoAction ? 'WALLET' : paymentMethod,
        notes: trimmedNotes,
      });
      setSelectedMember(null);
      setAmount(50000);
      setNotes('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || err?.message || 'Lỗi khi ghi nhận giao dịch tại quầy.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại giao dịch ví"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl p-4 sm:p-6 max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col gap-4 border border-slate-200 animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 ${actionUi.iconBgCls}`}
            >
              {isPromoAction ? <Gift className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-base sm:text-lg text-slate-900 truncate">
                Giao Dịch Ví Tại Quầy
              </span>
              <span className="text-xs text-slate-500">
                Thực hiện nạp, điều chỉnh số dư tài khoản và tiền khuyến mãi cho hội viên tại quầy.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            title="Đóng (Esc)"
            className="w-8 h-8 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dải tab chọn thao tác ví */}
        <div
          className={`grid ${tabGridCols} gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/70`}
        >
          {visibleTabs.map((tab) => {
            const isActive = actionType === tab.id;
            const tabBtnCls = isActive
              ? 'bg-white text-slate-900 shadow-xs font-extrabold ring-1 ring-slate-200/80'
              : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 font-bold';
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActionType(tab.id);
                  setErrorMsg(null);
                }}
                className={`py-2 px-2 rounded-lg text-[11px] transition cursor-pointer ${tabBtnCls}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {isPromoAction && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-cyan-600 shrink-0" />
            <span>
              Tiền khuyến mãi chỉ dùng để chơi game và hưởng ưu đãi,{' '}
              <strong>không tính vào Tổng doanh thu</strong>.
            </span>
          </div>
        )}

        {actionType === 'WITHDRAW' && (
          <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p>
                Chỉ dùng để điều chỉnh sửa sai (ví dụ: nạp nhầm số tiền) — quán không hỗ trợ rút
                tiền tự do từ ví.
              </p>
              <p className="text-[11px] font-medium text-rose-700">
                Thao tác này sẽ trừ điểm tích lũy tương ứng (1.000đ = 1 điểm) và tự cập nhật lại
                hạng hội viên nếu dưới ngưỡng.
              </p>
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {/* Chọn hội viên hoặc khóa hội viên đang ngồi máy */}
          {lockedMember ? (
            <LockedMemberBanner member={activeMember} />
          ) : (
            <MemberSearchCombobox
              selectedMember={selectedMember}
              onSelect={(member) => {
                setSelectedMember(member);
                setErrorMsg(null);
              }}
              onClear={() => {
                setSelectedMember(null);
                setErrorMsg(null);
              }}
              blockRemoteSession={false}
              label="Hội viên thực hiện giao dịch"
              placeholder="Tìm theo tên đăng nhập, họ tên, SĐT hoặc ID..."
              inputId="topup-member-search"
            />
          )}

          {/* Hiển thị số dư hiện tại & dự kiến sau giao dịch khi đã xác định hội viên */}
          {activeMember && (
            <MemberBalancePreview
              realBalance={realBalance}
              bonusBalance={bonusBalance}
              loadingBalance={loadingBalance}
              actionType={actionType}
              numericAmount={numericAmount}
            />
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="topup-amount-input" className="text-xs font-semibold text-slate-700">
                Số tiền giao dịch (₫) <span className="text-rose-500">*</span>
              </label>
              {numericAmount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmount(0);
                    setErrorMsg(null);
                  }}
                  className="text-[11px] font-bold text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Đặt lại 0đ</span>
                </button>
              )}
            </div>
            <input
              id="topup-amount-input"
              type="number"
              min={minAmount}
              max={MAX_TOPUP_AMOUNT}
              step="1000"
              value={amount}
              onChange={(e) => {
                setAmount(Number(e.target.value));
                setErrorMsg(null);
              }}
              required
              className="w-full px-3.5 py-2.5 bg-slate-50 rounded-lg text-slate-900 tabular-nums text-xl font-bold focus:bg-white focus:outline-none border border-slate-200"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-0.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAmount(val)}
                  className="py-1.5 rounded bg-slate-100 hover:bg-cyan-600 hover:text-white text-slate-700 text-xs tabular-nums font-semibold transition-colors border border-slate-200 cursor-pointer"
                >
                  +{val.toLocaleString('en-US')}
                </button>
              ))}
            </div>
            <div className="px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200/70 text-[11px] text-amber-900">
              Bằng chữ: <strong className="font-bold">{toVietnameseWords(numericAmount)}</strong>
            </div>
          </div>

          {!isPromoAction && (
            <PaymentMethodSelector paymentMethod={paymentMethod} onChange={setPaymentMethod} />
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="topup-notes-input" className="text-xs font-semibold text-slate-700">
              Lý do / Ghi chú{' '}
              {isReasonRequired ? (
                <span className="text-rose-500">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(Tùy chọn)</span>
              )}
            </label>
            <input
              id="topup-notes-input"
              type="text"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setErrorMsg(null);
              }}
              required={isReasonRequired}
              placeholder={actionUi.notesPlaceholder}
              maxLength={500}
              className="w-full px-3 py-2 bg-slate-50 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 border border-slate-200"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-medium text-sm hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 rounded-lg text-white font-semibold text-sm shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${actionUi.submitBtnCls}`}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{actionUi.submitLabel}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
