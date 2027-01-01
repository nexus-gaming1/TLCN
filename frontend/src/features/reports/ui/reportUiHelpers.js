export const CATEGORY_META = Object.freeze({
  MEMBER_TOPUP: { label: 'Nạp Ví hội viên', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  SERVICE_SALE: {
    label: 'Bán hàng hóa và dịch vụ',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  COMBO_PURCHASE: {
    label: 'Mua gói Combo',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  MEMBER_WITHDRAW: {
    label: 'Điều chỉnh giảm số dư',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  REFUND: { label: 'Hoàn tiền sự cố', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
  REFUND_REVERSAL: {
    label: 'Thu hồi tiền hoàn',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  BONUS_TOPUP: { label: 'Tặng khuyến mãi', badgeClass: 'bg-teal-50 text-teal-800 border-teal-200' },
  BONUS_WITHDRAW: {
    label: 'Thu hồi khuyến mãi',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
});

// Giữ đúng 3 phương thức thanh toán chuẩn; trạng thái UNPAID hiển thị tách bạch ở nhãn phụ
export const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  WALLET: 'Ví hội viên',
});

export const SUPPORT_TYPE_LABELS = Object.freeze({
  MACHINE_SUPPORT: 'Hỗ trợ máy trạm',
  ORDER_DISPUTE: 'Khiếu nại đơn hàng',
  FEEDBACK: 'Đánh giá chất lượng',
});

export const SUPPORT_STATUS_META = Object.freeze({
  PENDING: { label: 'Chờ tiếp nhận', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  IN_PROGRESS: { label: 'Đang xử lý', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  RESOLVED: {
    label: 'Đã hoàn thành',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: { label: 'Đã từ chối', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
});

function toSafeNumber(value) {
  const num = Number.parseFloat(value || 0);
  if (Number.isNaN(num) || num === 0) return 0;
  return num;
}

export function formatVnd(value) {
  const num = toSafeNumber(value);
  return num.toLocaleString('vi-VN');
}

export function formatSignedVnd(value) {
  const num = toSafeNumber(value);
  if (num === 0) return '0';
  const prefix = num > 0 ? '+' : '';
  return `${prefix}${num.toLocaleString('vi-VN')}`;
}

export function formatPositiveOrZeroVnd(value) {
  const num = toSafeNumber(value);
  if (num <= 0) return '0 ₫';
  return `+${num.toLocaleString('vi-VN')} ₫`;
}

export function formatNegativeOrZeroVnd(value) {
  const num = toSafeNumber(value);
  if (num <= 0) return '0 ₫';
  return `-${num.toLocaleString('vi-VN')} ₫`;
}

export function formatPreviousPeriodLabel(comparisonLabel) {
  const raw = String(comparisonLabel || '').trim();
  if (!raw) return 'kỳ trước';
  const stripped = raw.replace(/^so với\s+/i, '').trim();
  if (!stripped) return 'kỳ trước';
  return stripped.toLowerCase();
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function extractIsoDay(rawDate) {
  if (typeof rawDate !== 'string') return '';
  const day = rawDate.trim().slice(0, 10);
  return ISO_DAY_RE.test(day) ? day : '';
}

export function buildTransactionsFilterUrl(category, startDate, endDate) {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  const safeStart = extractIsoDay(startDate);
  const safeEnd = extractIsoDay(endDate);
  if (safeStart) params.set('startDate', safeStart);
  if (safeEnd) params.set('endDate', safeEnd);
  return `/admin/transactions?${params.toString()}`;
}

export function formatShortDateVN(isoDateStr) {
  if (!isoDateStr || String(isoDateStr).length < 10) return '—';
  const [year, month, day] = String(isoDateStr).slice(0, 10).split('-');
  if (!year || !month || !day) return String(isoDateStr);
  return `${day}/${month}/${year}`;
}

export function formatDateTimeVN(rawValue) {
  if (!rawValue) return '—';
  const normalized =
    typeof rawValue === 'string' && rawValue.includes(' ') && !rawValue.includes('T')
      ? `${rawValue.replace(' ', 'T')}+07:00`
      : rawValue;
  const date = normalized instanceof Date ? normalized : new Date(normalized);
  if (Number.isNaN(date.getTime())) return String(rawValue);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${pick('day')}/${pick('month')}/${pick('year')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
}

export function formatLocalInputDateTime(isoLike) {
  if (!isoLike || String(isoLike).length < 16) return '—';
  const clean = String(isoLike).trim().replace(' ', 'T');
  const [datePart, timeRaw = '00:00:00'] = clean.split('T');
  const [year, month, day] = datePart.split('-');
  const timePart = timeRaw.length === 5 ? `${timeRaw}:00` : timeRaw.slice(0, 8);
  return `${day}/${month}/${year} ${timePart}`;
}

export function getCategoryMeta(category) {
  return (
    CATEGORY_META[category] || {
      label: category || 'Khác',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
}

function resolveComparisonBadgeClass(delta, invertColor) {
  if (delta === 0) return 'bg-slate-100 text-slate-700 border-slate-200';
  const isPositiveOutcome = invertColor ? delta < 0 : delta > 0;
  return isPositiveOutcome
    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
    : 'bg-rose-50 text-rose-800 border-rose-200';
}

function buildInvertedComparisonText(delta, safePrev) {
  const prevText = `${formatVnd(safePrev)} ₫`;
  if (delta === 0) return `Không đổi so với kỳ trước (${prevText})`;
  const verb = delta > 0 ? 'Tăng' : 'Giảm';
  return `${verb} ${formatVnd(Math.abs(delta))} ₫ so với kỳ trước (${prevText})`;
}

export function getComparisonBadge(
  currentValue,
  previousValue,
  changePercent,
  invertColor = false
) {
  const safeCurr = toSafeNumber(currentValue);
  const safePrev = toSafeNumber(previousValue);
  const delta = safeCurr - safePrev;
  const className = resolveComparisonBadgeClass(delta, invertColor);

  if (invertColor) {
    return { text: buildInvertedComparisonText(delta, safePrev), className };
  }

  const deltaText = `${formatSignedVnd(delta)} ₫`;
  if (changePercent === null || changePercent === undefined || safePrev === 0) {
    return { text: `${deltaText} (Kỳ trước: 0 ₫)`, className };
  }

  const pctPrefix = changePercent > 0 ? '+' : '';
  return { text: `${deltaText} (${pctPrefix}${changePercent}%)`, className };
}
