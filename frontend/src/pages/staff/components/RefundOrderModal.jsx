import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X, AlertCircle, PackageCheck, ShieldAlert } from 'lucide-react';

export default function RefundOrderModal({
  order,
  submitting = false,
  onSubmitRefund,
  onReverseRefund,
  onClose,
}) {
  const [mode, setMode] = useState('ITEM'); // 'ITEM' | 'MANUAL'
  const [itemSelections, setItemSelections] = useState({});
  const [manualAmount, setManualAmount] = useState('');
  const [refundMethod, setRefundMethod] = useState('WALLET');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState('');

 // State hủy hoàn tiền (Staff và Admin)
  const [reversingTxnId, setReversingTxnId] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reverseLoading, setReverseLoading] = useState(false);
  const [reverseRestockMap, setReverseRestockMap] = useState({});

  const orderTotal = parseFloat(order?.total_amount || 0);
  const alreadyRefunded = parseFloat(order?.already_refunded || 0);
  const remainingRefundable =
    order?.remaining_refundable !== undefined
      ? Math.max(0, parseFloat(order.remaining_refundable))
      : Math.max(0, orderTotal - alreadyRefunded);

  const originalMethod = order?.payment_method === 'CASH' ? 'CASH' : 'WALLET';
  const orderItems = useMemo(() => order?.items || [], [order]);
  const refundHistory = useMemo(() => order?.refund_transactions || [], [order]);
  const restockedItems = useMemo( () => orderItems.filter((it) => it.track_inventory && parseInt(it.restocked_quantity || 0, 10) > 0), [orderItems] );

  useEffect(() => {
    if (!order) return;
    const hasRefundableItems = (order.items || []).some(
      (it) => it.quantity - (it.refunded_quantity || 0) > 0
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
    if (!order) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting && !reverseLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, submitting, reverseLoading, onClose]);

  const itemModeTotal = useMemo(() => {
    return orderItems.reduce((sum, it) => {
      const sel = itemSelections[it.service_item_id];
      const qty = parseInt(sel?.refundQty || 0, 10);
      return sum + (qty > 0 ? parseFloat(it.price || 0) * qty : 0);
    }, 0);
  }, [orderItems, itemSelections]);

  if (!order) return null;

  const updateItemSel = (itemId, patch) => {
    setValidationError('');
    setItemSelections((prev) => {
      const current = prev[itemId] || { refundQty: 0, restock: false, restockQty: 0 };
      const next = { ...current, ...patch };
      if (next.refundQty <= 0) {
        next.restock = false;
        next.restockQty = 0;
      } else if (next.restock && next.restockQty > next.refundQty) {
        next.restockQty = next.refundQty;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');

    if (remainingRefundable <= 0) {
      setValidationError('Đơn hàng này đã được hoàn đủ 100% trước đó.');
      return;
    }
    if (!reason.trim()) {
      setValidationError('Vui lòng nhập lý do sự cố hoàn tiền.');
      return;
    }

    if (mode === 'ITEM') {
      const selectedItems = orderItems
        .map((it) => {
          const sel = itemSelections[it.service_item_id];
          const rQty = parseInt(sel?.refundQty || 0, 10);
          const restockQty = it.track_inventory && sel?.restock ? parseInt(sel.restockQty || rQty, 10) : 0;
          return rQty > 0
            ? { service_item_id: it.service_item_id, refund_quantity: rQty, restock_quantity: restockQty }
            : null;
        })
        .filter(Boolean);

      if (selectedItems.length === 0) {
        setValidationError('Vui lòng chọn số lượng ít nhất 1 món bị lỗi để hoàn tiền.');
        return;
      }
      if (itemModeTotal > remainingRefundable) {
        setValidationError(
          `Tổng tiền món chọn (${itemModeTotal.toLocaleString('vi-VN')}đ) vượt quá mức còn lại có thể hoàn (${remainingRefundable.toLocaleString('vi-VN')}đ).`
        );
        return;
      }
      await onSubmitRefund({
        items: selectedItems,
        reason: reason.trim(),
        refund_method: refundMethod
      });
      return;
    }

    const parsedAmount = parseFloat(manualAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0){
      setValidationError('Số tiền hoàn trả phải lớn hơn 0đ.');
      return;
    }
    if (parsedAmount > remainingRefundable) {
      setValidationError(
        `Số tiền hoàn (${parsedAmount.toLocaleString('vi-VN')}đ) vượt quá mức còn lại (${remainingRefundable.toLocaleString('vi-VN')}đ).`
      );
      return;
    }
    await onSubmitRefund({
      amount: parsedAmount,
      reason: reason.trim(),
      refund_method: refundMethod
    });
  };

  const handleConfirmReverse = async (txnId) => {
    if (!reverseReason.trim()) {
      setValidationError('Vui lòng nhập lý do hủy hoàn tiền.');
      return;
    }
    const restockDeductions = restockedItems
      .map((it) => ({
        service_item_id: it.service_item_id,
        quantity: parseInt(reverseRestockMap[it.service_item_id] || 0, 10)
      }))
      .filter((entry) => entry.quantity > 0);

    setReverseLoading(true);
    setValidationError('');
    try {
      await onReverseRefund(order.order_id, txnId, reverseReason.trim(), {
        restock_deductions: restockDeductions
      });
      setReversingTxnId(null);
      setReverseReason('');
      setReverseRestockMap({});
    } finally {
      setReverseLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting && !reverseLoading) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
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
                {order.customer_name} • {order.computer_name || 'MÁY TRẠM'} • Gốc: {originalMethod === 'CASH' ? 'Tiền mặt' : 'Ví hội viên'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting || reverseLoading}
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
            <strong className="font-mono text-slate-900">{orderTotal.toLocaleString('vi-VN')}đ</strong>
          </div>
          {alreadyRefunded > 0 && (
            <div className="flex justify-between text-rose-600">
              <span>Đã hoàn ròng trước đó:</span>
              <strong className="font-mono">-{alreadyRefunded.toLocaleString('vi-VN')}đ</strong>
            </div>
          )}
          <div className="flex justify-between pt-1 border-t border-amber-200/80 font-bold text-amber-900">
            <span>Còn lại có thể hoàn:</span>
            <span className="font-mono">{remainingRefundable.toLocaleString('vi-VN')}đ</span>
          </div>
        </div>

        {validationError && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Form hoàn tiền (nếu còn số dư hoàn) */}
        {remainingRefundable > 0 && (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Chuyển chế độ Hoàn theo món vs Hoàn theo số tiền */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setMode('ITEM')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  mode === 'ITEM' ? 'bg-white text-amber-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoàn theo món bị lỗi
              </button>
              <button
                type="button"
                onClick={() => setMode('MANUAL')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  mode === 'MANUAL' ? 'bg-white text-amber-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hoàn theo số tiền
              </button>
            </div>

            {mode === 'ITEM' ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {orderItems.map((it) => {
                  const maxQty = Math.max(0, it.quantity - (it.refunded_quantity || 0));
                  const sel = itemSelections[it.service_item_id] || { refundQty: 0, restock: false, restockQty: 0 };
                  return (
                    <div key={it.service_item_id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate">{it.item_name}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {parseFloat(it.price || 0).toLocaleString('vi-VN')}đ • Còn được hoàn: {maxQty}/{it.quantity}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] text-slate-500 font-semibold">SL hoàn:</span>
                          <input
                            type="number"
                            min={0}
                            max={maxQty}
                            disabled={maxQty <= 0}
                            value={sel.refundQty}
                            onChange={(e) => {
                              const val = Math.min(maxQty, Math.max(0, parseInt(e.target.value, 10) || 0));
                              updateItemSel(it.service_item_id, { refundQty: val, restockQty: sel.restock ? val : 0 });
                            }}
                            className="w-14 px-2 py-1 rounded-lg bg-white border border-slate-300 font-mono font-bold text-center text-slate-900 disabled:bg-slate-100"
                          />
                        </div>
                      </div>

                      {/* Xác nhận tình trạng hàng CHỈ hiện khi track_inventory === true và SL hoàn > 0 */}
                      {it.track_inventory && sel.refundQty > 0 && (
                        <div className="pt-2 border-t border-slate-200/80 space-y-2">
                          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => updateItemSel(it.service_item_id, { restock: false, restockQty: 0 })}
                              className={`py-1.5 px-2 rounded-lg border text-center transition cursor-pointer ${
                                !sel.restock
                                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              Hủy bỏ (không nhập kho)
                            </button>
                            <button
                              type="button"
                              onClick={() => updateItemSel(it.service_item_id, { restock: true, restockQty: sel.refundQty })}
                              className={`py-1.5 px-2 rounded-lg border text-center transition cursor-pointer flex items-center justify-center gap-1 ${
                                sel.restock
                                  ? 'bg-sky-50 text-sky-800 border-sky-300'
                                  : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Nguyên vẹn (nhập kho)</span>
                            </button>
                          </div>

                          {sel.restock && (
                            <div className="flex items-center justify-between gap-2 text-[11px] text-sky-800 bg-sky-50/70 px-2.5 py-1.5 rounded-lg border border-sky-200">
                              <span className="font-semibold">
                                Nhập lại kho: <strong>{sel.restockQty}</strong>
                                {sel.refundQty - sel.restockQty > 0 && (
                                  <span className="text-rose-700"> • Hủy bỏ: {sel.refundQty - sel.restockQty}</span>
                                )}
                              </span>
                              <input
                                type="number"
                                min={1}
                                max={sel.refundQty}
                                value={sel.restockQty}
                                onChange={(e) => {
                                  const val = Math.min(sel.refundQty, Math.max(1, parseInt(e.target.value, 10) || 1));
                                  updateItemSel(it.service_item_id, { restockQty: val });
                                }}
                                className="w-14 px-1.5 py-0.5 rounded bg-white border border-sky-300 font-mono text-[11px] font-bold text-center"
                                title="Số lượng nguyên vẹn nhập lại kho"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="flex justify-between items-center px-1 pt-1 text-xs font-extrabold text-amber-800">
                  <span>Tổng tiền hoàn theo món:</span>
                  <span className="font-mono text-sm">{itemModeTotal.toLocaleString('vi-VN')}đ</span>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    Số tiền hoàn (VNĐ) <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setManualAmount(String(remainingRefundable))}
                    className="text-[11px] font-bold text-amber-700 hover:underline cursor-pointer"
                  >
                    Hoàn 100% ({remainingRefundable.toLocaleString('vi-VN')}đ)
                  </button>
                </div>
                <input
                  type="number"
                  min={1}
                  max={remainingRefundable}
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                  required
                />
              </div>
            )}

            {/* Chọn phương thức hoàn tiền (đơn CASH cho phép hoàn Tiền mặt hoặc Ví; đơn WALLET chỉ hoàn Ví) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Phương thức hoàn tiền</label>
              {originalMethod === 'CASH' ? (
                <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setRefundMethod('CASH')}
                    className={`py-2 px-3 rounded-xl border transition cursor-pointer ${
                      refundMethod === 'CASH'
                        ? 'bg-amber-50 text-amber-900 border-amber-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Tiền mặt tại quầy
                  </button>
                  <button
                    type="button"
                    onClick={() => setRefundMethod('WALLET')}
                    className={`py-2 px-3 rounded-xl border transition cursor-pointer ${
                      refundMethod === 'WALLET'
                        ? 'bg-cyan-50 text-cyan-900 border-cyan-400'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Hoàn vào Ví hội viên
                  </button>
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl bg-cyan-50/70 border border-cyan-200 text-xs font-bold text-cyan-900">
                  Ví hội viên (Đơn thanh toán bằng Ví chỉ được hoàn về Ví)
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Lý do sự cố <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Giao nhầm lon Sting (còn nguyên vẹn nhập kho), mì nguội..."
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
                <span>{submitting ? 'Đang ghi sổ...' : 'Xác Nhận Hoàn Tiền'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Lịch sử hoàn tiền của đơn & Hủy hoàn tiền (Mở cho cả Staff & Admin) */}
        {refundHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>Lịch Sử Hoàn Tiền Của Đơn ({refundHistory.length})</span>
            </h4>
            <div className="space-y-2">
              {refundHistory.map((tx) => (
                <div key={tx.transaction_id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-extrabold text-slate-900">
                      #{tx.transaction_id} • {tx.amount.toLocaleString('vi-VN')}đ ({tx.payment_method === 'WALLET' ? 'Ví' : 'Tiền mặt'})
                    </span>
                    {tx.is_reversed ? (
                      <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">
                        Đã hủy hoàn
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReversingTxnId(reversingTxnId === tx.transaction_id ? null : tx.transaction_id);
                          setReverseReason('');
                          setReverseRestockMap({});
                        }}
                        className="px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-extrabold cursor-pointer"
                      >
                        Hủy Hoàn Tiền
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">{tx.notes}</p>

                  {reversingTxnId === tx.transaction_id && !tx.is_reversed && (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <input
                        type="text"
                        value={reverseReason}
                        onChange={(e) => setReverseReason(e.target.value)}
                        placeholder="Lý do hủy hoàn tiền (VD: bấm nhầm đơn, nhập sai số lượng)..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-xs focus:outline-none"
                      />
                      {restockedItems.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-50/80 border border-amber-200 space-y-1.5">
                          <p className="text-[11px] font-extrabold text-amber-900">
                            Trừ lại tồn kho đã nhập nhầm (tùy chọn — để 0 nếu không trừ):
                          </p>
                          {restockedItems.map((it) => {
                            const maxDeduct = parseInt(it.restocked_quantity || 0, 10);
                            const currentVal = parseInt(reverseRestockMap[it.service_item_id] || 0, 10);
                            return (
                              <div key={it.service_item_id} className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-slate-800 font-semibold truncate">
                                  {it.item_name} <span className="text-slate-500 font-mono">(đã nhập kho: {maxDeduct})</span>
                                </span>
                                <input
                                  type="number"
                                  min={0}
                                  max={maxDeduct}
                                  value={currentVal}
                                  onChange={(e) => {
                                    const val = Math.min(maxDeduct, Math.max(0, parseInt(e.target.value, 10) || 0));
                                    setReverseRestockMap((prev) => ({ ...prev, [it.service_item_id]: val }));
                                  }}
                                  className="w-14 px-1.5 py-0.5 rounded bg-white border border-amber-300 font-mono font-bold text-center text-slate-900"
                                  title="Số lượng cần trừ lại khỏi kho"
                                />
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setReversingTxnId(null)}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          Đóng
                        </button>
                        <button
                          type="button"
                          disabled={reverseLoading}
                          onClick={() => handleConfirmReverse(tx.transaction_id)}
                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          {reverseLoading ? 'Đang xử lý...' : 'Xác Nhận Hủy Hoàn'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}