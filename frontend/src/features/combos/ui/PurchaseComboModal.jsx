import { useState } from 'react';
import {
  X,
  Clock,
  Wallet,
  CheckCircle,
  AlertCircle,
  Coffee,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import comboService from '../../../shared/api/combo.service';
import { openCustomerTopUpModal } from '../../../shared/utils/customerWalletEvents';

export default function PurchaseComboModal({
  isOpen,
  onClose,
  combo,
  memberId,
  userBalance = 0,
  onSuccess,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen || !combo) return null;

  const price = Number(combo.price) || 0;
  const balance = Number(userBalance) || 0;
  const isInsufficientWallet = balance < price;
  const items = combo.comboItems || [];
  const durationMinutes = Number(combo.duration_minutes || combo.duration_time || 0);

  const handleConfirmPurchase = async () => {
    setError(null);
    if (isInsufficientWallet) {
      setError(
        'Số dư Ví chính không đủ để thanh toán. Vui lòng nạp thêm tiền trước khi mua gói Combo (không áp dụng Ví khuyến mãi).'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await comboService.purchaseCombo({
        combo_id: combo.combo_id,
        payment_method: 'WALLET',
        member_id: memberId,
      });

      if (onSuccess) {
        onSuccess(res?.message || 'Mua gói combo thành công!', res?.data);
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Lỗi khi thanh toán đơn hàng Combo');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">Xác Nhận Mua Gói Combo Time</h3>
              <p className="text-xs text-slate-300">
                Gói trả trước — Thời gian bắt đầu đếm ngay sau khi thanh toán thành công
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hộp thoại mua gói Combo"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Combo Detail Summary Card */}
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded text-xs font-extrabold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                  Zone Cấp Tối Đa: {combo.allowed_tier || 1}
                </span>
                <h4 className="text-base font-black text-slate-900 mt-1.5">{combo.name}</h4>
                <p className="text-xs text-slate-700 mt-0.5">
                  Thời lượng:{' '}
                  <strong className="text-slate-900 tabular-nums">{durationMinutes} phút</strong> (~
                  {(durationMinutes / 60).toFixed(1)} giờ)
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs text-slate-600 font-bold uppercase block">
                  Giá Trọn Gói
                </span>
                <span className="text-xl font-black tabular-nums text-emerald-700">
                  {price.toLocaleString('vi-VN')}đ
                </span>
              </div>
            </div>

            {items.length > 0 && (
              <div className="mt-3 pt-3 border-t border-amber-200/70">
                <span className="text-xs font-extrabold text-amber-900 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Coffee className="w-3.5 h-3.5 text-amber-800" />
                  <span>Dịch Vụ Kèm Theo Miễn Phí (Đã gồm trong giá):</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((it) => {
                    const itemKey =
                      it.service_item_id || it.serviceItem?.service_item_id || it.serviceItem?.name;
                    return (
                      <span
                        key={itemKey}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-200 text-slate-800 text-xs font-bold shadow-2xs"
                      >
                        <span>{it.serviceItem?.name || `Món #${it.service_item_id}`}</span>
                        <span className="text-amber-800 tabular-nums text-xs">x{it.quantity}</span>
                        <span className="text-xs text-emerald-800 font-extrabold bg-emerald-50 px-1 rounded ml-1">
                          0đ
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Phương thức thanh toán mặc định: Ví hội viên */}
          <div className="space-y-2">
            <span className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider">
              Phương Thức Thanh Toán
            </span>
            <div className="p-3.5 rounded-xl border border-cyan-300 bg-cyan-50/70 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    Ví chính hội viên (Mặc định)
                  </p>
                  <p className="text-xs text-slate-700">
                    Chỉ thanh toán bằng Ví chính (không áp dụng Ví khuyến mãi)
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs text-slate-600 block">Số dư ví chính</span>
                <span className="text-sm tabular-nums font-black text-slate-900">
                  {balance.toLocaleString('vi-VN')}đ
                </span>
              </div>
            </div>

            {isInsufficientWallet && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-xs text-rose-700 font-bold flex items-start gap-1.5 flex-1 min-w-[200px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Số dư Ví chính chưa đủ ({balance.toLocaleString('vi-VN')}đ &lt;{' '}
                    {price.toLocaleString('vi-VN')}đ). Vui lòng nạp thêm tiền vào ví chính.
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    openCustomerTopUpModal();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nạp tiền ngay</span>
                </button>
              </div>
            )}
          </div>

          {/* Business Rules Guarantee Notice */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Quy chế sử dụng gói Combo Time:</span>
            </div>
            <ul className="list-disc pl-5 space-y-0.5 text-xs text-slate-700">
              <li>Thời gian được tính ngay lập tức từ thời điểm thanh toán thành công.</li>
              <li>Được phép chuyển đổi giữa các máy có cấp Zone &le; {combo.allowed_tier || 1}.</li>
              <li>Thời gian trôi liên tục theo đồng hồ thực sau khi mua.</li>
            </ul>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition-colors cursor-pointer"
            >
              Hủy
            </button>

            <button
              type="button"
              onClick={() => {
                void handleConfirmPurchase();
              }}
              disabled={loading || isInsufficientWallet}
              className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-600 text-white font-extrabold text-xs shadow-sm flex items-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <CheckCircle className="w-4 h-4" />
                  <span>Xác Nhận Mua ({price.toLocaleString('vi-VN')}đ)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
