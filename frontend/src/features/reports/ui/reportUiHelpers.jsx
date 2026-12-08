import { ChevronLeft, ChevronRight } from 'lucide-react';

export const CATEGORY_META = Object.freeze({
  MEMBER_TOPUP: { label: 'Nạp Ví Hội Viên', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  SERVICE_SALE: { label: 'Bán Dịch Vụ F&B', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  COMBO_PURCHASE: { label: 'Mua Gói Combo', badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  MEMBER_WITHDRAW: { label: 'Rút Tiền Từ Ví', badgeClass: 'bg-orange-50 text-orange-700 border-orange-200' },
  REFUND: { label: 'Hoàn Tiền Sự Cố', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  REFUND_REVERSAL: { label: 'Hủy Hoàn Tiền', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BONUS_TOPUP: { label: 'Tặng Ví Bonus', badgeClass: 'bg-purple-50 text-purple-700 border-purple-200' },
  BONUS_WITHDRAW: { label: 'Thu Hồi Ví Bonus', badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' },
  OTHER: { label: 'Khác (Dữ liệu cũ)', badgeClass: 'bg-slate-100 text-slate-700 border-slate-200' }
});

export const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: 'Tiền mặt',
  VIETQR: 'VietQR',
  WALLET: 'Ví hội viên'
});

export const SUPPORT_TYPE_LABELS = Object.freeze({
  MACHINE_SUPPORT: 'Hỗ trợ máy',
  ORDER_DISPUTE: 'Khiếu nại đơn',
  FEEDBACK: 'Đánh giá CSAT'
});

export const SUPPORT_STATUS_META = Object.freeze({
  PENDING: { label: 'Chờ tiếp nhận', badgeClass: 'bg-amber-50 text-amber-700 border-amber-200' },
  IN_PROGRESS: { label: 'Đang xử lý', badgeClass: 'bg-sky-50 text-sky-700 border-sky-200' },
  RESOLVED: { label: 'Đã hoàn thành', badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'Đã từ chối', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' }
});

export function formatVnd(value) {
  const num = Number.parseFloat(value || 0);
  if (Number.isNaN(num)) return '0';
  return num.toLocaleString('vi-VN');
}

export function formatSignedVnd(value) {
  const num = Number.parseFloat(value || 0);
  if (Number.isNaN(num)) return '0';
  const prefix = num > 0 ? '+' : '';
  return `${prefix}${num.toLocaleString('vi-VN')}`;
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
    hourCycle: 'h23'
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
  return CATEGORY_META[category] || {
    label: category || 'Khác',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
  };
}

export function ReportPaginationBar({ page = 1, totalPages = 1, total = 0, onPageChange }) {
  if (total <= 0) return null;
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeTotalPages = Math.max(1, Number.parseInt(totalPages, 10) || 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-slate-100 text-xs">
      <span className="text-slate-500 font-medium">
        Tổng <strong className="text-slate-800">{total.toLocaleString('vi-VN')}</strong> bản ghi — Trang{' '}
        <strong className="font-mono text-slate-800">{safePage}</strong> / {safeTotalPages}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>
        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 font-bold flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}