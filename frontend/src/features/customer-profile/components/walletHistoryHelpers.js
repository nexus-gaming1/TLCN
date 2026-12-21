export const DEFAULT_WALLET_FILTERS = Object.freeze({
  category: 'all',
  paymentMethod: 'all',
  startDate: '',
  endDate: ''
});

export const EMPTY_WALLET_SUMMARY = Object.freeze({
  totalTopUp: 0,
  totalSpent: 0,
  totalRefunded: 0,
  totalWithdrawn: 0,
  totalCount: 0
});

export const WALLET_CATEGORY_OPTIONS = [
  { value: 'all', label: 'Tất cả danh mục' },
  { value: 'MEMBER_TOPUP', label: 'Nạp tiền' },
  { value: 'SERVICE_SALE', label: 'Mua hàng hóa & dịch vụ' },
  { value: 'COMBO_PURCHASE', label: 'Mua gói Combo' },
  { value: 'REFUND', label: 'Hoàn tiền' },
  { value: 'REFUND_REVERSAL', label: 'Hủy hoàn tiền' },
  { value: 'MEMBER_WITHDRAW', label: 'Rút & điều chỉnh' },
  { value: 'OTHER', label: 'Khác' }
];

export const WALLET_PAYMENT_OPTIONS = [
  { value: 'all', label: 'Tất cả phương thức' },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR' },
  { value: 'WALLET', label: 'Ví hội viên' },
  { value: 'CASH', label: 'Tiền mặt tại quầy' }
];

export const WALLET_CATEGORY_META = Object.freeze({
  MEMBER_TOPUP: { label: 'Nạp tiền', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  SERVICE_SALE: { label: 'Mua hàng hóa & dịch vụ', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  COMBO_PURCHASE: { label: 'Mua gói Combo', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  REFUND: { label: 'Hoàn tiền', cls: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  REFUND_REVERSAL: { label: 'Hủy hoàn tiền', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  MEMBER_WITHDRAW: { label: 'Rút & điều chỉnh', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  OTHER: { label: 'Khác', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
});

export const WALLET_PAYMENT_LABELS = Object.freeze({
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  WALLET: 'Ví hội viên'
});

export const WALLET_STATUS_META = Object.freeze({
  COMPLETED: { label: 'Hoàn tất', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PENDING: { label: 'Đang xử lý', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  FAILED: { label: 'Thất bại', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REFUNDED: { label: 'Đã hoàn tiền', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
});

const VN_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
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