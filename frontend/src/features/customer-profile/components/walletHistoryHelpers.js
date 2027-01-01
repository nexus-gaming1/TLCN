export const DEFAULT_WALLET_FILTERS = Object.freeze({
  category: 'all',
  paymentMethod: 'all',
  startDate: '',
  endDate: '',
});

export const EMPTY_WALLET_SUMMARY = Object.freeze({
  totalTopUp: 0,
  totalWalletSpent: 0,
  totalDirectSpent: 0,
  totalRefunded: 0,
  totalCount: 0,
});

export const WALLET_CATEGORY_OPTIONS = [
  { value: 'all', label: 'Tất cả danh mục' },
  { value: 'MEMBER_TOPUP', label: 'Nạp tiền' },
  { value: 'SERVICE_SALE', label: 'Mua hàng hóa & dịch vụ' },
  { value: 'COMBO_PURCHASE', label: 'Mua gói Combo' },
  { value: 'BONUS_TOPUP', label: 'Tặng tiền khuyến mãi' },
  { value: 'BONUS_WITHDRAW', label: 'Thu hồi tiền khuyến mãi' },
  { value: 'REFUND', label: 'Hoàn tiền' },
  { value: 'REFUND_REVERSAL', label: 'Thu hồi tiền hoàn' },
  { value: 'MEMBER_WITHDRAW', label: 'Điều chỉnh giảm số dư' },
];

export const WALLET_PAYMENT_OPTIONS = [
  { value: 'all', label: 'Tất cả phương thức' },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR' },
  { value: 'WALLET', label: 'Ví hội viên' },
  { value: 'CASH', label: 'Tiền mặt tại quầy' },
];

export const WALLET_CATEGORY_META = Object.freeze({
  MEMBER_TOPUP: { label: 'Nạp tiền', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  SERVICE_SALE: { label: 'Mua hàng hóa & dịch vụ', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  COMBO_PURCHASE: { label: 'Mua gói Combo', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  BONUS_TOPUP: { label: 'Tặng tiền khuyến mãi', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  BONUS_WITHDRAW: {
    label: 'Thu hồi tiền khuyến mãi',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  REFUND: { label: 'Hoàn tiền', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  REFUND_REVERSAL: { label: 'Thu hồi tiền hoàn', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  MEMBER_WITHDRAW: {
    label: 'Điều chỉnh giảm số dư',
    cls: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  OTHER: { label: 'Giao dịch khác', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
});

export const WALLET_PAYMENT_LABELS = Object.freeze({
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  WALLET: 'Ví hội viên',
});

export const WALLET_STATUS_META = Object.freeze({
  COMPLETED: { label: 'Hoàn tất', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PENDING: { label: 'Đang xử lý', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  FAILED: { label: 'Thất bại', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REFUNDED: { label: 'Đã hoàn nạp', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
});

const VN_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatWalletCurrency(rawAmount) {
  const parsed = Number.parseFloat(rawAmount ?? 0);
  const safeValue = Number.isNaN(parsed) ? 0 : Math.round(parsed);
  return `${safeValue.toLocaleString('vi-VN')} đ`;
}

export function formatWalletDateTime(rawDate) {
  if (!rawDate) return '—';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return '—';
  return VN_DATE_TIME_FORMATTER.format(parsed);
}

export function validateWalletDateRange(startDate, endDate) {
  if (startDate && endDate && startDate > endDate) {
    return 'Ngày bắt đầu không được lớn hơn ngày kết thúc.';
  }
  return '';
}

export function hasActiveWalletFilters(filters) {
  return (
    filters.category !== 'all' ||
    filters.paymentMethod !== 'all' ||
    Boolean(filters.startDate) ||
    Boolean(filters.endDate)
  );
}

export function formatIsoToVnDate(isoDate) {
  if (!isoDate || typeof isoDate !== 'string') return '';
  const parts = isoDate.trim().split('-');
  if (parts.length !== 3) return '';
  const [year, month, day] = parts;
  if (year.length !== 4 || month.length !== 2 || day.length !== 2) return '';
  return `${day}/${month}/${year}`;
}

const CUSTOMER_PURCHASE_CATEGORIES = new Set(['SERVICE_SALE', 'COMBO_PURCHASE']);
const STATIC_AMOUNT_DISPLAY = Object.freeze({
  MEMBER_WITHDRAW: {
    prefix: '-',
    colorCls: 'text-rose-600',
    subNote: 'Quán điều chỉnh giảm số dư ví',
  },
  BONUS_TOPUP: { prefix: '+', colorCls: 'text-cyan-700', subNote: 'Cộng vào Ví khuyến mãi' },
  BONUS_WITHDRAW: { prefix: '-', colorCls: 'text-rose-700', subNote: 'Thu hồi từ Ví khuyến mãi' },
});

function resolveTopupAmountDisplay(status) {
  if (status === 'REFUNDED') {
    return { prefix: '', colorCls: 'text-slate-400 line-through', subNote: 'Đã hủy khoản nạp' };
  }
  if (status === 'PENDING' || status === 'FAILED') {
    return { prefix: '', colorCls: 'text-slate-500', subNote: '' };
  }
  return { prefix: '+', colorCls: 'text-emerald-600', subNote: '' };
}

function resolveWalletOrCashDisplay(paymentMethod, walletDisplay, cashDisplay) {
  return paymentMethod === 'WALLET' ? walletDisplay : cashDisplay;
}

/**
 * Xác định dấu (+/-), màu sắc và ghi chú phụ cho số tiền theo góc nhìn KHÁCH HÀNG
 * dựa hoàn toàn vào category + payment_method (không dùng item.type của sổ cái quán).
 */
export function resolveCustomerAmountDisplay(item) {
  const category = item?.category;
  const paymentMethod = item?.payment_method;

  if (category === 'MEMBER_TOPUP') {
    return resolveTopupAmountDisplay(item?.status);
  }

  if (category === 'REFUND') {
    return resolveWalletOrCashDisplay(
      paymentMethod,
      { prefix: '+', colorCls: 'text-emerald-600', subNote: 'Cộng lại vào ví' },
      { prefix: '', colorCls: 'text-slate-600', subNote: 'Hoàn tiền mặt — không cộng ví' }
    );
  }

  if (category === 'REFUND_REVERSAL') {
    return resolveWalletOrCashDisplay(
      paymentMethod,
      { prefix: '-', colorCls: 'text-rose-600', subNote: 'Thu hồi từ ví' },
      { prefix: '', colorCls: 'text-slate-600', subNote: 'Thu hồi tiền mặt — không trừ ví' }
    );
  }

  if (CUSTOMER_PURCHASE_CATEGORIES.has(category)) {
    return resolveWalletOrCashDisplay(
      paymentMethod,
      { prefix: '-', colorCls: 'text-rose-600', subNote: '' },
      { prefix: '', colorCls: 'text-slate-600', subNote: 'Trả trực tiếp — không trừ ví' }
    );
  }

  return STATIC_AMOUNT_DISPLAY[category] || { prefix: '', colorCls: 'text-slate-700', subNote: '' };
}
