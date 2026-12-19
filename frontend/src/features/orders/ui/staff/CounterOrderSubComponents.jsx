import { Plus, Minus, Banknote, CreditCard, QrCode, Clock, Monitor } from 'lucide-react';

const COUNTER_PAYMENT_MODES = [
  {
    value: 'PAY_LATER',
    label: 'Thanh toán sau',
    icon: Clock,
    activeCls: 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-300',
  },
  {
    value: 'PAY_NOW',
    label: 'Đã thu tiền ngay',
    icon: Banknote,
    activeCls: 'bg-emerald-50 text-emerald-800 border-emerald-300 ring-1 ring-emerald-300',
  },
  {
    value: 'WALLET',
    label: 'Ví hội viên',
    icon: CreditCard,
    activeCls: 'bg-cyan-50 text-cyan-800 border-cyan-300 ring-1 ring-cyan-300',
  },
];

const INSTANT_COLLECTION_METHODS = [
  {
    value: 'CASH',
    label: 'Tiền mặt tại quầy',
    icon: Banknote,
    activeCls: 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-300',
  },
  {
    value: 'VIETQR',
    label: 'Chuyển khoản VietQR',
    icon: QrCode,
    activeCls: 'bg-sky-50 text-sky-800 border-sky-300 ring-1 ring-sky-300',
  },
];

export function resolveCounterPaymentPayload(paymentMode, instantMethod) {
  if (paymentMode === 'WALLET') {
    return { paymentMethod: 'WALLET', collectNow: true };
  }
  if (paymentMode === 'PAY_NOW') {
    return { paymentMethod: instantMethod, collectNow: true };
  }
  return { paymentMethod: 'CASH', collectNow: false };
}

export function isItemTracked(item) {
  return item.track_inventory !== false;
}

export function getStockLimit(item) {
  return Math.max(0, Number.parseInt(item.stock_quantity ?? 0, 10) || 0);
}

function getMenuItemStatus(item, selectedQty) {
  const unavailable = item.is_available === false;
  const tracked = isItemTracked(item);
  const stock = getStockLimit(item);

  if (unavailable) {
    return { disabled: true, subtitle: 'Tạm ngưng bán', subtitleCls: 'text-slate-400' };
  }
  if (!tracked) {
    return { disabled: false, subtitle: 'Chế biến theo đơn', subtitleCls: 'text-sky-600' };
  }
  if (stock <= 0) {
    return { disabled: true, subtitle: 'Hết hàng', subtitleCls: 'text-rose-600 font-bold' };
  }
  if (selectedQty >= stock) {
    return {
      disabled: true,
      subtitle: `Đã chọn tối đa (${selectedQty}/${stock})`,
      subtitleCls: 'text-amber-600 font-semibold',
    };
  }
  return { disabled: false, subtitle: `Còn kho: ${stock}`, subtitleCls: 'text-slate-500' };
}

export function MenuItemButton({ item, selectedQty, onAdd }) {
  const { disabled, subtitle, subtitleCls } = getMenuItemStatus(item, selectedQty);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onAdd(item)}
      className={`w-full text-left p-2 rounded-lg bg-white border flex items-center justify-between text-xs transition ${
        disabled
          ? 'border-slate-200 opacity-55 cursor-not-allowed'
          : 'border-slate-200 hover:border-cyan-400 hover:shadow-2xs cursor-pointer'
      }`}
    >
      <div className="min-w-0 pr-2">
        <p className="font-bold text-slate-800 truncate">{item.name}</p>
        <p className={`text-[10px] font-mono ${subtitleCls}`}>{subtitle}</p>
      </div>
      <span className="font-mono font-bold text-cyan-700 shrink-0">
        {Number.parseFloat(item.price || 0).toLocaleString('vi-VN')}đ
      </span>
    </button>
  );
}

export function SelectedOrderItemRow({ item, onUpdateQuantity }) {
  const isAtStockLimit = item.track_inventory && item.quantity >= item.stock_quantity;

  return (
    <div className="py-2 flex items-center justify-between text-xs gap-2">
      <div className="min-w-0 pr-1">
        <p className="font-bold text-slate-800 truncate">{item.name}</p>
        <p className="text-[10px] font-mono text-slate-500">
          {(Number.parseFloat(item.price || 0) * item.quantity).toLocaleString('vi-VN')}đ
          {item.track_inventory && (
            <span className="ml-1.5 text-slate-400">(tồn: {item.stock_quantity})</span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 shrink-0">
        <button
          type="button"
          aria-label={`Giảm số lượng ${item.name}`}
          onClick={() => onUpdateQuantity(item.service_item_id, item.quantity - 1)}
          className="w-5 h-5 rounded bg-white hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <Minus className="w-2.5 h-2.5" />
        </button>
        <span className="px-1.5 font-mono font-bold text-xs">{item.quantity}</span>
        <button
          type="button"
          aria-label={`Tăng số lượng ${item.name}`}
          disabled={isAtStockLimit}
          title={isAtStockLimit ? 'Đã đạt giới hạn tồn kho hiện có' : 'Tăng số lượng'}
          onClick={() => onUpdateQuantity(item.service_item_id, item.quantity + 1)}
          className="w-5 h-5 rounded bg-white hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <Plus className="w-2.5 h-2.5" />
        </button>
      </div>
    </div>
  );
}

/**
 * Thẻ hội viên bị khóa sẵn khi mở Tạo đơn dịch vụ từ chuột phải / Drawer thẻ máy
 */
export function LockedOrderMemberCard({ member }) {
  const displayName = member.full_name || member.username || `Hội viên #${member.member_id}`;
  const realBal = Number.parseFloat(member.real_balance || 0);

  return (
    <div className="p-2.5 rounded-xl bg-cyan-50/60 border border-cyan-200 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <span className="text-[10px] font-bold text-cyan-800 uppercase block">Hội viên đặt dịch vụ</span>
        <p className="text-xs font-extrabold text-slate-900 truncate">{displayName}</p>
        <p className="text-[11px] font-mono text-slate-600">
          Số dư tài khoản: <strong className="text-slate-900">{realBal.toLocaleString('vi-VN')}đ</strong>
        </p>
      </div>
      {member.computer_name && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-400 font-mono text-xs font-black shrink-0">
          <Monitor className="w-3.5 h-3.5" />
          <span>{member.computer_name}</span>
        </span>
      )}
    </div>
  );
}

export function CounterPaymentSelector({
  paymentMode,
  instantMethod,
  onSelectMode,
  onSelectInstantMethod,
  isWalletInsufficient,
  activeRealBalance,
}) {
  return (
    <div className="space-y-2">
      <span className="block text-xs font-bold text-slate-700">Hình thức thanh toán</span>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {COUNTER_PAYMENT_MODES.map((opt) => {
          const Icon = opt.icon;
          const isActive = paymentMode === opt.value;
          const btnCls = isActive
            ? opt.activeCls
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100';
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectMode(opt.value)}
              className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${btnCls}`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {paymentMode === 'PAY_NOW' && (
        <div className="p-2 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1.5">
          <span className="block text-xs font-bold text-emerald-900">Kênh đã thu tiền tại quầy</span>
          <div className="grid grid-cols-2 gap-1.5">
            {INSTANT_COLLECTION_METHODS.map((opt) => {
              const Icon = opt.icon;
              const isActive = instantMethod === opt.value;
              const btnCls = isActive
                ? opt.activeCls
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50';
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onSelectInstantMethod(opt.value)}
                  className={`py-1.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${btnCls}`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {paymentMode === 'PAY_LATER' && (
        <p className="text-xs font-medium text-slate-600">
          Đơn ở trạng thái chưa thu tiền; có thể thu bằng Tiền mặt hoặc VietQR khi giao đồ.
        </p>
      )}

      {isWalletInsufficient && (
        <p className="text-xs font-semibold text-rose-700">
          Số dư Ví hội viên ({activeRealBalance.toLocaleString('vi-VN')}đ) chưa đủ thanh toán đơn này.
        </p>
      )}
    </div>
  );
}