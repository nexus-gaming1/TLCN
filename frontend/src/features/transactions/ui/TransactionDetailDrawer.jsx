import {
  X,
  Receipt,
  Printer,
  RotateCcw,
  CheckCircle2,
  Clock,
  XCircle,
  User,
  Monitor,
  Calendar,
  ShieldCheck,
  FileText,
  Package,
  Hash,
} from 'lucide-react';
import { printTransactionReceipt } from '../utils/receiptPrinter';

const CATEGORY_LABELS = Object.freeze({
  MEMBER_TOPUP: 'Nạp tiền vào ví',
  MEMBER_WITHDRAW: 'Điều chỉnh giảm số dư',
  SERVICE_SALE: 'Mua hàng hóa & dịch vụ',
  COMBO_PURCHASE: 'Mua gói Combo',
  BONUS_TOPUP: 'Tặng tiền khuyến mãi',
  BONUS_WITHDRAW: 'Thu hồi tiền khuyến mãi',
  REFUND: 'Hoàn tiền đơn hàng',
  REFUND_REVERSAL: 'Thu hồi hoàn đơn hàng',
  OTHER: 'Giao dịch khác',
});

const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'Chuyển khoản VietQR',
  WALLET: 'Ví hội viên',
});

const REFUND_CATEGORIES = new Set(['REFUND', 'REFUND_REVERSAL']);
const ORDER_LINKED_CATEGORIES = new Set(['SERVICE_SALE', 'COMBO_PURCHASE']);

function formatTransactionDate(rawDate) {
  const d = new Date(rawDate || Date.now());
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function buildDetailRows(transaction, categoryUpper, methodUpper, orderId, formattedDate) {
  const rows = [
    {
      key: 'member',
      label: 'Hội Viên / KH:',
      icon: User,
      value:
        transaction.memberName ||
        transaction.member_name ||
        transaction.customer_name ||
        'Khách Vãng Lai',
      valueClass: 'font-semibold text-slate-900',
    },
  ];

  const phone = transaction.phone || transaction.member_phone;
  if (phone && phone !== '—') {
    rows.push({
      key: 'phone',
      label: 'Số Điện Thoại:',
      value: phone,
      valueClass: 'tabular-nums font-medium text-slate-800',
    });
  }

  if (ORDER_LINKED_CATEGORIES.has(categoryUpper) && orderId) {
    rows.push({
      key: 'orderId',
      label: 'Mã Đơn Hàng:',
      icon: Hash,
      value: `#${orderId}`,
      valueClass: 'tabular-nums font-bold text-cyan-700',
    });
  }

  rows.push(
    {
      key: 'computer',
      label: 'Trạm Máy:',
      icon: Monitor,
      value: transaction.computerName || transaction.computer_name || 'Quầy Thu Ngân POS',
      valueClass: 'font-mono font-bold text-sky-700',
    },
    {
      key: 'date',
      label: 'Thời Gian:',
      icon: Calendar,
      value: formattedDate,
      valueClass: 'tabular-nums text-slate-800',
    },
    {
      key: 'category',
      label: 'Khoản Mục:',
      value: CATEGORY_LABELS[categoryUpper] || transaction.category || 'Khác',
      valueClass: 'font-semibold text-slate-900',
    },
    {
      key: 'method',
      label: 'Phương Thức:',
      value:
        PAYMENT_METHOD_LABELS[methodUpper] ||
        transaction.paymentMethod ||
        transaction.payment_method ||
        '—',
      valueClass: 'font-semibold text-slate-900',
    },
    {
      key: 'staff',
      label: 'Nhân Viên Thực Hiện:',
      icon: ShieldCheck,
      value: transaction.staffName || transaction.staff_name || 'Thu Ngân Quầy',
      valueClass: 'font-medium text-slate-800',
    }
  );

  return rows;
}

function resolveRefundSourceLabel(transaction, isComplaint) {
  if (!isComplaint) return 'Trực tiếp tại quầy';
  return transaction.ticketId
    ? `Khiếu nại (Phiếu #${transaction.ticketId})`
    : 'Khiếu nại khách hàng';
}

function RefundAuditSection({ transaction, categoryUpper, orderId }) {
  const isComplaint = Boolean(transaction.ticketId) || transaction.refundSource === 'COMPLAINT';
  const sourceLabel = resolveRefundSourceLabel(transaction, isComplaint);
  const reasonText = transaction.cleanReason || transaction.notes || transaction.description || '—';
  const inventoryText = transaction.inventoryHandling || 'Không biến động kho';
  const isReversal = categoryUpper === 'REFUND_REVERSAL';

  return (
    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">
          {isReversal ? 'Đối Soát Thu Hồi Tiền Hoàn' : 'Đối Soát Giao Dịch Hoàn Tiền'}
        </span>
        {transaction.isReversed && (
          <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-800 border border-slate-300 font-bold text-[11px]">
            Đã bị thu hồi hoàn
          </span>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500 shrink-0">Nguồn phát sinh:</span>
          <span
            className={`px-2 py-0.5 rounded-md font-bold border ${
              isComplaint
                ? 'bg-sky-50 text-sky-800 border-sky-200'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            {sourceLabel}
          </span>
        </div>

        {orderId && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500 shrink-0">Mã đơn gốc:</span>
            <span className="tabular-nums font-bold text-slate-900">Đơn #{orderId}</span>
          </div>
        )}

        <div className="flex items-start justify-between gap-3">
          <span className="text-slate-500 flex items-center gap-1 shrink-0">
            <Package className="w-3.5 h-3.5" />
            <span>Xử lý tồn kho:</span>
          </span>
          <span className="font-semibold text-slate-800 text-right break-words max-w-[230px]">
            {inventoryText}
          </span>
        </div>

        <div className="flex items-start justify-between gap-3 pt-1 border-t border-slate-200/80">
          <span className="text-slate-500 flex items-center gap-1 shrink-0">
            <FileText className="w-3.5 h-3.5" />
            <span>Lý do:</span>
          </span>
          <span className="font-medium text-slate-800 text-right break-words max-w-[230px]">
            {reasonText}
          </span>
        </div>
      </div>
    </div>
  );
}

function resolveDrawerAmountStyle(categoryUpper, typeUpper, isStrikeThrough) {
  if (categoryUpper === 'REFUND') {
    return { prefix: '-', colorClass: 'text-rose-600' };
  }
  if (isStrikeThrough) {
    return { prefix: '', colorClass: 'text-slate-400 line-through' };
  }
  if (typeUpper === 'EXPENSE' || categoryUpper === 'MEMBER_WITHDRAW') {
    return { prefix: '-', colorClass: 'text-rose-600' };
  }
  return { prefix: '+', colorClass: 'text-emerald-700' };
}

function resolveDrawerStatusMeta(statusUpper) {
  if (statusUpper === 'REFUNDED' || statusUpper === 'HOÀN TIỀN') {
    return { icon: RotateCcw, iconClass: 'text-purple-600', label: 'Đã hoàn nạp trên sổ cái' };
  }
  if (statusUpper === 'PENDING' || statusUpper === 'ĐANG XỬ LÝ') {
    return { icon: Clock, iconClass: 'text-amber-600', label: 'Đang chờ xử lý' };
  }
  if (statusUpper === 'FAILED' || statusUpper === 'THẤT BẠI') {
    return { icon: XCircle, iconClass: 'text-rose-600', label: 'Giao dịch thất bại' };
  }
  return {
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
    label: 'Đã xác nhận & ghi sổ kế toán',
  };
}

export default function TransactionDetailDrawer({ transaction, onClose, onRefund }) {
  if (!transaction) return null;

  const txnCode =
    transaction.txnCode ||
    transaction.txn_code ||
    `TXN-${String(transaction.transaction_id || transaction.id).padStart(5, '0')}`;
  const amountStr = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(
    transaction.amount || 0
  );
  const statusUpper = String(transaction.status || '').toUpperCase();
  const categoryUpper = String(transaction.category || '').toUpperCase();
  const methodUpper = String(
    transaction.paymentMethod || transaction.payment_method || ''
  ).toUpperCase();
  const typeUpper = String(transaction.type || '').toUpperCase();
  const orderId = transaction.orderId ?? transaction.order_id ?? null;

  const isRefundCategory = REFUND_CATEGORIES.has(categoryUpper);
  const isStrikeThrough =
    statusUpper === 'REFUNDED' ||
    statusUpper === 'HOÀN TIỀN' ||
    statusUpper === 'FAILED' ||
    statusUpper === 'THẤT BẠI';
  const amountStyle = resolveDrawerAmountStyle(categoryUpper, typeUpper, isStrikeThrough);
  const statusMeta = resolveDrawerStatusMeta(statusUpper);
  const StatusIcon = statusMeta.icon;
  const canRefund = statusUpper === 'COMPLETED' && categoryUpper === 'MEMBER_TOPUP';

  const formattedDate = formatTransactionDate(transaction.createdAt || transaction.created_at);
  const detailRows = buildDetailRows(
    transaction,
    categoryUpper,
    methodUpper,
    orderId,
    formattedDate
  );
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết giao dịch ${txnCode}`}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng chi tiết giao dịch"
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs cursor-default"
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-mono text-base font-bold text-slate-900 truncate">
                {txnCode}
              </span>
              <span className="text-xs text-slate-500">Chi Tiết Hóa Đơn Điện Tử</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 text-sm">
          {/* Amount Header Banner */}
          <div className="p-4 bg-sky-50 rounded-xl border border-sky-100 text-center flex flex-col items-center gap-1">
            <span className="text-xs text-sky-800 uppercase tabular-nums tracking-wider font-semibold">
              Tổng Giá Trị Giao Dịch
            </span>
            <span
              className={`tabular-nums text-2xl sm:text-3xl font-extrabold ${amountStyle.colorClass}`}
            >
              {amountStyle.prefix}
              {amountStr}
            </span>
            <span className="text-xs text-slate-500 flex items-center gap-1 mt-1">
              <StatusIcon className={`w-3.5 h-3.5 ${statusMeta.iconClass}`} />
              <span>{statusMeta.label}</span>
            </span>
          </div>

          {isRefundCategory && (
            <RefundAuditSection
              transaction={transaction}
              categoryUpper={categoryUpper}
              orderId={orderId}
            />
          )}

          {/* Information List */}
          <div className="space-y-3 border-t border-b border-slate-100 py-4">
            {detailRows.map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.key} className="flex justify-between items-center gap-3 text-xs">
                  <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    <span>{row.label}</span>
                  </span>
                  <span className={`${row.valueClass} text-right truncate`}>{row.value}</span>
                </div>
              );
            })}

            {!isRefundCategory && transaction.notes && (
              <div className="flex justify-between items-start gap-3 text-xs pt-1">
                <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                  <FileText className="w-3.5 h-3.5" /> Ghi Chú:
                </span>
                <span className="font-medium text-slate-700 max-w-[220px] text-right break-words">
                  {transaction.notes}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => printTransactionReceipt(transaction)}
            className="flex-1 py-2.5 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>In Phiếu Thu</span>
          </button>

          {canRefund && onRefund && (
            <button
              type="button"
              onClick={() => onRefund(transaction)}
              className="py-2.5 px-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-600 hover:text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Hoàn Nạp Ví</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
