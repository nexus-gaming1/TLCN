import { Trash2, Plus, Minus, AlertTriangle, ShoppingCart, ArrowRight } from 'lucide-react';
import { openCustomerTopUpModal } from '../../../../shared/utils/customerWalletEvents';

function CartItemList({ cartItems, onUpdateQuantity, onRemoveItem }) {
  if (cartItems.length === 0) {
    return (
      <div className="py-10 text-center text-slate-400 text-xs font-medium">
        Giỏ hàng đang trống. Hãy chọn sản phẩm ở danh sách bên trái.
      </div>
    );
  }

  return cartItems.map((it) => {
    const isMaxStock =
      it.track_inventory !== false &&
      it.stock_quantity !== undefined &&
      it.quantity >= it.stock_quantity;

    return (
      <div key={it.service_item_id} className="py-2.5 flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h5 className="font-bold text-xs text-slate-800 truncate" title={it.name}>
            {it.name}
          </h5>
          <p className="text-[11px] tabular-nums text-cyan-700 font-semibold mt-0.5">
            {Number.parseFloat(it.price || 0).toLocaleString('vi-VN')} đ
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-slate-100 rounded-lg p-0.5">
            <button
              type="button"
              aria-label={`Giảm số lượng ${it.name}`}
              onClick={() => onUpdateQuantity(it.service_item_id, it.quantity - 1)}
              className="w-6 h-6 rounded bg-white hover:bg-slate-200 text-slate-700 flex items-center justify-center shadow-2xs transition cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="tabular-nums font-bold text-xs text-slate-800 px-2">
              {it.quantity}
            </span>
            <button
              type="button"
              aria-label={`Tăng số lượng ${it.name}`}
              disabled={isMaxStock}
              onClick={() => onUpdateQuantity(it.service_item_id, it.quantity + 1)}
              className="w-6 h-6 rounded bg-white hover:bg-slate-200 text-slate-700 flex items-center justify-center shadow-2xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            aria-label={`Xóa ${it.name}`}
            onClick={() => onRemoveItem(it.service_item_id)}
            className="p-1 rounded text-slate-400 hover:text-rose-600 transition cursor-pointer"
            title="Xóa món"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  });
}

export default function CartDrawer({
  cartItems = [],
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  paymentMethod,
  onPaymentMethodChange,
  walletBalance = 0,
  sessionInfo = null,
  isSubmitting = false,
  onSubmitOrder,
}) {
  const totalAmount = cartItems.reduce(
    (sum, it) => sum + Number.parseFloat(it.price || 0) * it.quantity,
    0
  );

  const isWallet = paymentMethod === 'WALLET';
  const isWalletInsufficient = isWallet && walletBalance < totalAmount;
  const canSubmit =
    sessionInfo?.can_order && cartItems.length > 0 && !isWalletInsufficient && !isSubmitting;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col justify-between space-y-3">
      {/* 1. Header Giỏ Hàng */}
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-slate-800">Giỏ Hàng Của Bạn</h3>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {cartItems.length} món đã chọn
              </p>
            </div>
          </div>

          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              className="text-xs text-rose-500 hover:text-rose-700 font-medium flex items-center gap-1 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa hết</span>
            </button>
          )}
        </div>

        {/* 2. Cảnh Báo Phiên Chơi */}
        {!sessionInfo?.can_order && (
          <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-amber-800">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {sessionInfo?.reason === 'REMOTE_SESSION'
                  ? 'Không thể đặt từ xa'
                  : 'Chưa có phiên chơi'}
              </span>
            </div>
            <p className="text-[11px] text-amber-700">
              {sessionInfo?.message ||
                'Bạn cần mở máy trạm trực tiếp tại phòng máy để đặt dịch vụ.'}
            </p>
          </div>
        )}

        {/* 3. Danh sách món trong giỏ */}
        <div className="mt-3 divide-y divide-slate-100 max-h-[320px] overflow-y-auto pr-1">
          <CartItemList
            cartItems={cartItems}
            onUpdateQuantity={onUpdateQuantity}
            onRemoveItem={onRemoveItem}
          />
        </div>
      </div>

      {/* 4. Chọn Phương Thức Thanh Toán & Xác Nhận */}
      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="pt-2.5 border-t border-slate-100 space-y-2">
          <span className="block text-xs font-bold text-slate-700">Hình thức thanh toán</span>
          <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => onPaymentMethodChange('WALLET')}
              className={`px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer ${
                isWallet
                  ? 'bg-cyan-50 text-cyan-900 border-cyan-300 ring-1 ring-cyan-300 font-extrabold'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span className="block">Ví hội viên</span>
              <span className="block tabular-nums text-xs text-slate-600 font-semibold">
                {walletBalance.toLocaleString('vi-VN')}đ
              </span>
            </button>
            <button
              type="button"
              onClick={() => onPaymentMethodChange('CASH')}
              className={`px-2.5 py-2 rounded-xl border text-center transition-all cursor-pointer ${
                paymentMethod === 'CASH'
                  ? 'bg-amber-50 text-amber-900 border-amber-300 ring-1 ring-amber-300 font-extrabold'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span className="block">Trả tiền tại quầy</span>
              <span className="block text-xs text-slate-600 font-semibold">
                (Tiền mặt / VietQR)
              </span>
            </button>
          </div>
          {paymentMethod === 'CASH' && (
            <p className="text-xs text-slate-600">
              Thanh toán khi nhận món hoặc tại quầy bằng Tiền mặt hoặc chuyển khoản VietQR.
            </p>
          )}
        </div>

        {isWalletInsufficient && (
          <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 space-y-2">
              <div>
                <p className="font-bold">Số dư ví không đủ thanh toán!</p>
                <p className="text-xs text-rose-700 mt-0.5">
                  Bạn còn thiếu {(totalAmount - walletBalance).toLocaleString('vi-VN')} đ. Vui lòng
                  nạp thêm tiền hoặc chọn <strong>Trả tiền tại quầy (Tiền mặt / VietQR)</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={openCustomerTopUpModal}
                className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-extrabold inline-flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nạp tiền ngay</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-bold text-slate-500 uppercase tabular-nums">
            Tổng thanh toán
          </span>
          <span className="text-lg font-black tabular-nums text-slate-900">
            {totalAmount.toLocaleString('vi-VN')} đ
          </span>
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={onSubmitOrder}
          className={`w-full py-3 rounded-xl font-extrabold text-xs shadow-sm transition flex items-center justify-center gap-2 ${
            canSubmit
              ? 'bg-cyan-600 hover:bg-cyan-700 text-white cursor-pointer active:scale-98'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          {isSubmitting ? (
            <span>Đang gửi đơn...</span>
          ) : (
            <>
              <span>XÁC NHẬN ĐẶT ĐƠN</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
