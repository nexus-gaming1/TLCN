import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, CreditCard, Banknote, QrCode, Wallet, Check, AlertCircle, Loader2, Gift } from 'lucide-react';

const QUICK_AMOUNTS = [20000, 50000, 100000, 200000];
const MAX_TOPUP_AMOUNT = 100_000_000;
const UNSAFE_REGEX = /<script|javascript:|data:\s*text\/html|\0/i;

const ACTION_TABS = [
  { id: 'TOPUP', label: 'Nạp Real', activeCls: 'bg-sky-600 text-white' },
  { id: 'WITHDRAW', label: 'Rút Real (sửa sai)', activeCls: 'bg-rose-600 text-white' },
  { id: 'BONUS_ADD', label: 'Tặng Bonus', activeCls: 'bg-purple-600 text-white' },
  { id: 'BONUS_DEDUCT', label: 'Thu hồi Bonus', activeCls: 'bg-amber-600 text-white' },
];

const ACTION_UI_CONFIG = {
  TOPUP: {
    iconBgCls: 'bg-sky-600',
    submitBtnCls: 'bg-sky-600 hover:bg-sky-700',
    notesPlaceholder: 'VD: Khách nạp tiền mặt trực tiếp tại quầy...',
  },
  WITHDRAW: {
    iconBgCls: 'bg-rose-600',
    submitBtnCls: 'bg-rose-600 hover:bg-rose-700',
    notesPlaceholder: 'VD: Nạp nhầm 500k thay vì 50k, rút điều chỉnh 450k...',
  },
  BONUS_ADD: {
    iconBgCls: 'bg-purple-600',
    submitBtnCls: 'bg-purple-600 hover:bg-purple-700',
    notesPlaceholder: 'VD: Khuyến mãi nạp cuối tuần, tặng khách VIP...',
  },
  BONUS_DEDUCT: {
    iconBgCls: 'bg-purple-600',
    submitBtnCls: 'bg-purple-600 hover:bg-purple-700',
    notesPlaceholder: 'VD: Tặng nhầm Bonus, thu hồi điều chỉnh...',
  },
};

const PAYMENT_OPTIONS = [
  { value: 'CASH', label: 'Tiền Mặt', icon: Banknote, iconColor: 'text-amber-600' },
  { value: 'VIETQR', label: 'VietQR', icon: QrCode, iconColor: 'text-sky-600' },
];

export default function CreateTopUpModal({ isOpen, onClose, onSubmit }) {
  const [actionType, setActionType] = useState('TOPUP');
  const [customerInput, setCustomerInput] = useState('');
  const [amount, setAmount] = useState(50000);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const isBonus = actionType === 'BONUS_ADD' || actionType === 'BONUS_DEDUCT';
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

    if (!trimmedCustomer) {
      setErrorMsg('Vui lòng nhập mã hội viên, số điện thoại hoặc tên đăng nhập!');
      return;
    }
    if (UNSAFE_REGEX.test(trimmedCustomer) || UNSAFE_REGEX.test(trimmedNotes)) {
      setErrorMsg('Thông tin nhập vào chứa ký tự không an toàn!');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < minAmount) {
      setErrorMsg(`Số tiền tối thiểu cho giao dịch này là ${minAmount.toLocaleString('vi-VN')} ₫!`);
      return;
    }
    if (numericAmount > MAX_TOPUP_AMOUNT) {
      setErrorMsg(`Số tiền tối đa là ${MAX_TOPUP_AMOUNT.toLocaleString('vi-VN')} ₫!`);
      return;
    }
    if (isReasonRequired && !trimmedNotes) {
      setErrorMsg('Vui lòng nhập lý do rõ ràng cho thao tác rút tiền hoặc điều chỉnh Bonus!');
      return;
    }

    try {
      setSubmitting(true);
      await onSubmit({
        actionType,
        customer_identifier: trimmedCustomer,
        amount: numericAmount,
        payment_method: isBonus ? 'WALLET' : paymentMethod,
        notes: trimmedNotes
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
    <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 ${actionUi.iconBgCls}`}>
      <div className="bg-white rounded-2xl p-4 sm:p-6 max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col gap-4 border border-slate-200 animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl text-white flex items-center justify-center shadow-xs shrink-0 ${isBonus ? 'bg-purple-600' : actionType === 'WITHDRAW' ? 'bg-rose-600' : 'bg-sky-600'}`}>
              {isBonus ? <Gift className="w-5 h-5" /> : <CreditCard className="w-5 h-5" />}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-bold text-base sm:text-lg text-slate-900 truncate">Giao Dịch Ví Tại Quầy</span>
              <span className="text-xs text-slate-500 truncate">Hỗ trợ nạp/rút Real &amp; tặng/thu hồi Bonus cho khách tại quầy</span>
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

        {/* 4 Nút chọn loại thao tác ví */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
          {ACTION_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActionType(tab.id);
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                actionType === tab.id ? `${tab.activeCls} shadow-xs` : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lưu ý Bonus không tính doanh thu */}
        {isBonus && (
          <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-800 text-xs font-semibold flex items-center gap-2">
            <Wallet className="w-4 h-4 text-purple-600 shrink-0" />
            <span>Tiền Bonus chỉ dùng chơi game/khuyến mãi, <strong>không tính vào Tổng doanh thu</strong>.</span>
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
            <label className="text-xs font-semibold text-slate-700">
              Mã Hội Viên / Số Điện Thoại / Tên Đăng Nhập <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={customerInput}
              onChange={(e) => setCustomerInput(e.target.value)}
              placeholder="Nhập ID, SĐT hoặc username (VD: 1, 0912345678, user01)"
              required
              className="w-full px-3 py-2 bg-slate-50 rounded-lg text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 border border-slate-200 font-mono"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-slate-700">
              Số Tiền Giao Dịch (₫) <span className="text-rose-500">*</span>
            </label>
            <input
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
                  className="py-1.5 rounded bg-slate-100 hover:bg-sky-600 hover:text-white text-slate-700 text-xs font-mono font-semibold transition-colors border border-slate-200 cursor-pointer"
                >
                  +{val.toLocaleString('en-US')}
                </button>
              ))}
            </div>
          </div>

          {/* Phương thức thanh toán (chỉ hiện cho giao dịch tiền Real) */}
          {!isBonus && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-slate-700">Phương Thức Giao Dịch</label>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = paymentMethod === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`flex items-center justify-center gap-1.5 p-2.5 rounded-lg border cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-sky-50 border-sky-500 text-sky-700 font-semibold shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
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
            <label className="text-xs font-semibold text-slate-700">
              Lý Do / Ghi Chú {isReasonRequired ? <span className="text-rose-500">*</span> : <span className="text-slate-400 font-normal">(Tùy chọn)</span>}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              required={isReasonRequired}
              placeholder={actionUi.notesPlaceholder}
              maxLength={500}
              className="w-full px-3 py-2 bg-slate-50 rounded-lg text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 border border-slate-200"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-medium text-sm hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy Bỏ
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
                  <span>Xác Nhận Giao Dịch</span>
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