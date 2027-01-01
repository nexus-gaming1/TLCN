import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X, AlertCircle } from 'lucide-react';
import {
  ORIGINAL_METHOD_LABELS,
  isNonRefundableComboItem,
  buildRefundPayload,
  RefundModeFields,
  RefundMethodSelector,
  RefundHistorySection,
} from './RefundOrderSubComponents';

function applyItemSelectionPatch(prev, itemId, patch) {
  const current = prev[itemId] || { refundQty: 0, restock: false, restockQty: 0 };
  const next = { ...current, ...patch };
  if (next.refundQty <= 0) {
    next.restock = false;
    next.restockQty = 0;
  } else if (next.restock && next.restockQty > next.refundQty) {
    next.restockQty = next.refundQty;
  }
  return { ...prev, [itemId]: next };
}

export default function RefundOrderModal({
  order,
  submitting = false,
  onSubmitRefund,
  onReverseRefund,
  onClose,
}) {
  const [mode, setMode] = useState('ITEM');
  const [itemSelections, setItemSelections] = useState({});
  const [manualAmount, setManualAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('WALLET');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

  const [reversingTxnId, setReversingTxnId] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseLoading, setReverseLoading] = useState(false);
  const [reverseRestockMap, setReverseRestockMap] = useState({});

  const orderTotal = Number.parseFloat(order?.total_amount || 0);
  const alreadyRefunded = Number.parseFloat(order?.already_refunded || 0);
  const remainingRefundable =
    order?.remaining_refundable === undefined
      ? Math.max(0, orderTotal - alreadyRefunded)
      : Math.max(0, Number.parseFloat(order.remaining_refundable));

  const originalMethod = ORIGINAL_METHOD_LABELS[order?.payment_method]
    ? order.payment_method
    : 'WALLET';
  const orderItems = useMemo(() => order?.items || [], [order]);
  const refundHistory = useMemo(() => order?.refund_transactions || [], [order]);
  const restockedItems = useMemo(
    () =>
      orderItems.filter(
        (it) => it.track_inventory && Number.parseInt(it.restocked_quantity || 0, 10) > 0
      ),
    [orderItems]
  );

  useEffect(() => {
    if (!order) return;
    const hasRefundableItems = (order.items || []).some(
      (it) => !isNonRefundableComboItem(it) && it.quantity - (it.refunded_quantity || 0) > 0
    );
    setMode(hasRefundableItems ? 'ITEM' : 'MANUAL');
    const initMap = {};
    (order.items || []).forEach((it) => {
      initMap[it.service_item_id] = { refundQty: 0, restock: false, restockQty: 0 };
    });
    setItemSelections(initMap);
    setManualAmount(remainingRefundable > 0 ? String(remainingRefundable) : '');
    setRefundMethod(order.payment_method === 'CASH' ? 'CASH' : 'WALLET');
    setReason('');
    setValidationError('');
    setReversingTxnId(null);
    setReverseReason('');
    setReverseRestockMap({});
  }, [order, remainingRefundable]);

  useEffect(() => {
    if (!order) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting && !reverseLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, submitting, reverseLoading, onClose]);

  const itemModeTotal = useMemo(() => {
    return orderItems.reduce((sum, it) => {
      if (isNonRefundableComboItem(it)) return sum;
      const sel = itemSelections[it.service_item_id];
      const qty = Number.parseInt(sel?.refundQty || 0, 10);
      return sum + (qty > 0 ? Number.parseFloat(it.price || 0) * qty : 0);
    }, 0);
  }, [orderItems, itemSelections]);

  if (!order) return null;

  const isBusy = submitting || reverseLoading;

  const updateItemSel = (itemId, patch) => {
    setValidationError('');
    setItemSelections((prev) => applyItemSelectionPatch(prev, itemId, patch));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');
    const { error, payload } = buildRefundPayload({
      mode,
      orderItems,
      itemSelections,
      itemModeTotal,
      manualAmount,
      remainingRefundable,
      reason,
      refundMethod,
    });
    if (error) {
      setValidationError(error);
      return;
    }
    await onSubmitRefund(payload);
  };

  const handleConfirmReverse = async (txnId) => {
    if (!reverseReason.trim()) {
      setValidationError('Vui lòng nhập lý do hủy hoàn tiền.');
      return;
    }
    const restockDeductions = restockedItems
      .map((it) => ({
        service_item_id: it.service_item_id,
        quantity: Number.parseInt(reverseRestockMap[it.service_item_id] || 0, 10),
      }))
      .filter((entry) => entry.quantity > 0);

    setReverseLoading(true);
    setValidationError('');
    try {
      await onReverseRefund(order.order_id, txnId, reverseReason.trim(), {
        restock_deductions: restockDeductions,
      });
      setReversingTxnId(null);
      setReverseReason('');
      setReverseRestockMap({});
    } finally {
      setReverseLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại hoàn tiền"
        disabled={isBusy}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Hoàn Tiền Sự Cố Đơn #{order.order_id}
              </h3>
              <p className="text-[11px] text-slate-400 font-mono">
                {order.customer_name} • {order.computer_name || 'Tại quầy'} • Gốc:{' '}
                {ORIGINAL_METHOD_LABELS[originalMethod]}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            disabled={isBusy}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Đóng (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tóm tắt số tiền */}
        <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200 text-xs text-slate-700 space-y-1">
          <div className="flex justify-between">
            <span>Giá trị gốc của đơn:</span>
            <strong className="tabular-nums text-slate-900">
              {orderTotal.toLocaleString('vi-VN')}đ
            </strong>
          </div>
          {alreadyRefunded > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>Đã hoàn ròng trước đó:</span>
              <strong className="tabular-nums">-{alreadyRefunded.toLocaleString('vi-VN')}đ</strong>
            </div>
          )}
          <div className="flex justify-between pt-1 border-t border-amber-200/80 font-bold text-amber-900">
            <span>Còn lại có thể hoàn:</span>
            <span className="tabular-nums">{remainingRefundable.toLocaleString('vi-VN')}đ</span>
          </div>
        </div>

        {validationError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {remainingRefundable > 0 && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('ITEM')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  mode === 'ITEM'
                    ? 'bg-white text-amber-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoàn theo từng món
              </button>
              <button
                type="button"
                onClick={() => setMode('MANUAL')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  mode === 'MANUAL'
                    ? 'bg-white text-amber-800 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoàn theo số tiền
              </button>
            </div>

            <RefundModeFields
              mode={mode}
              orderId={order.order_id}
              orderItems={orderItems}
              itemSelections={itemSelections}
              itemModeTotal={itemModeTotal}
              manualAmount={manualAmount}
              remainingRefundable={remainingRefundable}
              onUpdateItemSel={updateItemSel}
              onManualAmountChange={setManualAmount}
            />

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-1">
                Phương thức hoàn tiền
              </span>
              <RefundMethodSelector
                originalMethod={originalMethod}
                refundMethod={refundMethod}
                onChange={setRefundMethod}
              />
            </div>

            <div>
              <label
                htmlFor="refund-reason-textarea"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Lý do sự cố <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="refund-reason-textarea"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Còn nguyên vẹn, chưa mở... hoặc mô tả sự cố món dịch vụ"
                className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{submitting ? 'Đang ghi sổ...' : 'Xác nhận hoàn tiền'}</span>
              </button>
            </div>
          </form>
        )}

        <RefundHistorySection
          refundHistory={refundHistory}
          restockedItems={restockedItems}
          reversingTxnId={reversingTxnId}
          reverseReason={reverseReason}
          reverseRestockMap={reverseRestockMap}
          reverseLoading={reverseLoading}
          onToggleReverse={(txnId) => {
            setReversingTxnId(reversingTxnId === txnId ? null : txnId);
            setReverseReason('');
            setReverseRestockMap({});
          }}
          onCloseReverse={() => setReversingTxnId(null)}
          onChangeReason={setReverseReason}
          onChangeRestockQty={(itemId, val) =>
            setReverseRestockMap((prev) => ({ ...prev, [itemId]: val }))
          }
          onConfirmReverse={handleConfirmReverse}
        />
      </div>
    </div>,
    document.body
  );
}
