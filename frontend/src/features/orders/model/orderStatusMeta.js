import { Clock, ChefHat, CheckCircle2, CheckCheck, XCircle } from 'lucide-react';

export const CUSTOMER_ORDER_STATUS_META = Object.freeze({
  PENDING_UNPAID: {
    label: 'Chờ tiếp nhận – Chưa thanh toán',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: Clock,
  },
  PENDING_PAID: {
    label: 'Chờ tiếp nhận – Đã thanh toán',
    color: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: Clock,
  },
  PREPARING_UNPAID: {
    label: 'Đang chuẩn bị – Chưa thanh toán',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: ChefHat,
  },
  PREPARING_PAID: {
    label: 'Đang chuẩn bị – Đã thanh toán',
    color: 'bg-sky-100 text-sky-800 border-sky-200',
    icon: ChefHat,
  },
  COMPLETED_UNPAID: {
    label: 'Đã giao – Chưa thu tiền',
    color: 'bg-amber-100 text-amber-900 border-amber-300',
    icon: Clock,
  },
  COMPLETED_PAID: {
    label: 'Đã giao – Đã thanh toán',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: CheckCircle2,
  },
  CANCELLED_UNPAID: {
    label: 'Đã hủy',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: XCircle,
  },
  CANCELLED_PAID: {
    label: 'Đã hủy – Đã hoàn tiền',
    color: 'bg-rose-100 text-rose-800 border-rose-200',
    icon: XCircle,
  },
});

export const STAFF_ORDER_STATUS_META = Object.freeze({
  PENDING_UNPAID: {
    label: 'Chờ tiếp nhận – Chưa thanh toán',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
    icon: Clock,
  },
  PENDING_PAID: {
    label: 'Chờ tiếp nhận – Đã thanh toán',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    icon: CheckCheck,
  },
  PREPARING_UNPAID: {
    label: 'Đang chuẩn bị – Chưa thanh toán',
    cls: 'bg-amber-50 text-amber-800 border-amber-300',
    icon: Clock,
  },
  PREPARING_PAID: {
    label: 'Đang chuẩn bị – Đã thanh toán',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
    icon: ChefHat,
  },
  COMPLETED_UNPAID: {
    label: 'Đã giao – Chưa thu tiền',
    cls: 'bg-rose-50 text-rose-800 border-rose-300',
    icon: Clock,
  },
  COMPLETED_PAID: {
    label: 'Đã giao – Đã thanh toán',
    cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: CheckCheck,
  },
  CANCELLED_UNPAID: {
    label: 'Đã hủy',
    cls: 'bg-slate-100 text-slate-700 border-slate-300',
    icon: XCircle,
  },
  CANCELLED_PAID: {
    label: 'Đã hủy – Đã hoàn tiền',
    cls: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
});

export function getCustomerOrderStatusMeta(status, paymentStatus) {
  const key = `${status}_${paymentStatus}`;
  return (
    CUSTOMER_ORDER_STATUS_META[key] || {
      label: status,
      color: 'bg-slate-100 text-slate-800 border-slate-200',
      icon: Clock,
    }
  );
}

export function getStaffOrderStatusMeta(status, paymentStatus) {
  const key = `${status}_${paymentStatus}`;
  return (
    STAFF_ORDER_STATUS_META[key] || {
      label: `${status} – ${paymentStatus}`,
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: Clock,
    }
  );
}

export function getOrderStepIndex(status) {
  if (status === 'PENDING') return 1;
  if (status === 'PREPARING') return 2;
  if (status === 'COMPLETED') return 3;
  return 0;
}

export function getOrderPaymentMethodLabel(order) {
  if (order.payment_status === 'UNPAID' || !order.payment_method) {
    return order.status === 'CANCELLED'
      ? 'Chưa phát sinh thanh toán'
      : 'Chưa thanh toán (Trả tại quầy)';
  }
  if (order.payment_method === 'WALLET') return 'Ví hội viên';
  if (order.payment_method === 'VIETQR') return 'Chuyển khoản VietQR';
  return 'Tiền mặt';
}

export function isCounterPaidPendingOrder(order) {
  return (
    order.status === 'PENDING' &&
    order.payment_status === 'PAID' &&
    (order.payment_method === 'CASH' || order.payment_method === 'VIETQR')
  );
}
