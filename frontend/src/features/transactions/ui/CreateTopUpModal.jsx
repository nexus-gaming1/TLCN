import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CreditCard, Banknote, QrCode, Wallet, Check, AlertCircle, Loader2, Gift } from 'lucide-react';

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

function validateTopUpForm({ trimmedCustomer, trimmedNotes, numericAmount, minAmount, isReasonRequired }) {
  if (!trimmedCustomer) {
    return 'Vui lòng nhập mã hội viên, số điện thoại hoặc tên đăng nhập.';
  }
  if (UNSAFE_REGEX.test(trimmedCustomer) || UNSAFE_REGEX.test(trimmedNotes)) {
    return 'Thông tin nhập vào chứa ký tự không an toàn.';
  }
  if (!Number.isFinite(numericAmount) || numericAmount < minAmount) {
    return `Số tiền tối thiểu cho giao dịch này là ${minAmount.toLocaleString('vi-VN')} ₫.`;
  }
  if (numericAmount > MAX_TOPUP_AMOUNT) {
    return `Số tiền tối đa là ${MAX_TOPUP_AMOUNT.toLocaleString('vi-VN')} ₫.`;
  }
  if (isReasonRequired && !trimmedNotes) {
    return 'Vui lòng nhập lý do rõ ràng cho thao tác trừ tiền hoặc điều chỉnh khuyến mãi.';
  }
  return null;
}

export default function CreateTopUpModal({ isOpen, onClose, onSubmit }) {
  const [actionType, setActionType] = useState('TOPUP');
  const [customerInput, setCustomerInput] = useState('');
  const [amount, setAmount] = useState(50000);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const isPromoAction = actionType === 'BONUS_ADD' || actionType === 'BONUS_DEDUCT';
  const isReasonRequired = actionType !== 'TOPUP';
  const minAmount = actionType === 'TOPUP' ? 10000 : 1000;
  const actionUi = ACTION_UI_CONFIG[actionType] || ACTION_UI_CONFIG.TOPUP;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleQuickAmount = (val) => {
    setAmount((prev) => Math.min(MAX_TOPUP_AMOUNT, (Number(prev) || 0) + val));
    setErrorMsg(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedCustomer = customerInput.trim();
    const trimmedNotes = notes.trim();
    const numericAmount = Number(amount);

    const validationError = validateTopUpForm({
      trimmedCustomer,
      trimmedNotes,
      numericAmount,
      minAmount,
      isReasonRequired,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit({
        actionType,
        customer_identifier: trimmedCustomer,
        amount: numericAmount,
        payment_method: isPromoAction ? 'WALLET' : paymentMethod,
        notes: trimmedNotes,
      });
      setCustomerInput('');
      setAmount(50000);
      setNotes('');
      setActionType('TOPUP');
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Lỗi khi ghi nhận giao dịch tại quầy.');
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
              <span className="font-bold text-base sm:text-lg text-slate-900 truncate">Giao Dịch Ví Tại Quầy</span>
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

        {/* 4 Tab thao tác ví dùng tông trung tính đồng bộ */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/70">
          {ACTION_TABS.map((tab) => {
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

        {/* Lưu ý tiền khuyến mãi không tính doanh thu */}
        {isPromoAction && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-cyan-600 shrink-0" />
            <span>
              Tiền khuyến mãi chỉ dùng để chơi game và hưởng ưu đãi, <strong>không tính vào Tổng doanh thu</strong>.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="topup-customer-input" className="text-xs font-semibold text-slate-700">
              Mã hội viên / Số điện thoại / Tên đăng nhập <span className="text-rose-500">*</span>
            </label>
            <input
              id="topup-customer-input"
              type="text"
              value={customerInput}
              onChange={(e) => setCustomerInput(e.target.value)}
              placeholder="Nhập ID, SĐT hoặc tên đăng nhập (VD: 1, 0912345678, user01)"
              required
              className="w-full px-3 py-2 bg-slate-50 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 border border-slate-200 font-mono"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="topup-amount-input" className="text-xs font-semibold text-slate-700">
              Số tiền giao dịch (₫) <span className="text-rose-500">*</span>
            </label>
            <input
              id="topup-amount-input"
              type="number"
              min={minAmount}
              max={MAX_TOPUP_AMOUNT}
              step="1000"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              required
              className="w-full px-3.5 py-2.5 bg-slate-50 rounded-lg text-slate-900 font-mono text-xl font-bold focus:bg-white focus:outline-none border border-slate-200"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-1">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAmount(val)}
                  className="py-1.5 rounded bg-slate-100 hover:bg-cyan-600 hover:text-white text-slate-700 text-xs font-mono font-semibold transition-colors border border-slate-200 cursor-pointer"
                >
                  +{val.toLocaleString('en-US')}
                </button>
              ))}
            </div>
          </div>

          {/* Phương thức giao dịch (chỉ hiện cho thao tác số dư tài khoản) */}
          {!isPromoAction && (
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
                        onChange={() => setPaymentMethod(opt.value)}
                        className="hidden"
                      />
                      <Icon className={`w-4 h-4 ${opt.iconColor} shrink-0`} />
                      <span className="text-xs truncate">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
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
              onChange={(e) => setNotes(e.target.value)}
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