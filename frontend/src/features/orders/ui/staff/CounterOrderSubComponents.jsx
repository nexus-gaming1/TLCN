import { Plus, Minus, Banknote, CreditCard, QrCode, Clock, Monitor } from 'lucide-react';

const COUNTER_PAYMENT_MODES = [
  { value: 'PAY_LATER', label: 'Thanh toán sau', icon: Clock },
  { value: 'PAY_NOW', label: 'Đã thu tiền ngay', icon: Banknote },
  { value: 'WALLET', label: 'Ví hội viên', icon: CreditCard },
];

const INSTANT_COLLECTION_METHODS = [
  { value: 'CASH', label: 'Tiền mặt tại quầy', icon: Banknote },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR', icon: QrCode },
];

const SEGMENT_ACTIVE_CLS = 'bg-white text-slate-900 border-slate-200 shadow-xs';
const SEGMENT_INACTIVE_CLS =
  'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-200/60';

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
    return { disabled: false, subtitle: 'Chế biến theo đơn', subtitleCls: 'text-slate-500' };
  }
  if (stock <= 0) {
    return { disabled: true, subtitle: 'Hết hàng', subtitleCls: 'text-rose-600 font-semibold' };
  }
  if (selectedQty >= stock) {
    return {
      disabled: true,
      subtitle: `Đã chọn tối đa (${selectedQty}/${stock})`,
      subtitleCls: 'text-rose-600 font-semibold',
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
      className={`w-full text-left px-3 py-2 rounded-lg bg-white border flex items-center justify-between gap-2 text-xs transition ${
        disabled
          ? 'border-slate-200 opacity-55 cursor-not-allowed'
          : 'border-slate-200 hover:border-cyan-600 hover:bg-slate-50/70 cursor-pointer'
      }`}
    >
      <div className="min-w-0">
        <p className="font-semibold text-slate-800 truncate">{item.name}</p>
        <p className={`text-xs font-mono ${subtitleCls}`}>{subtitle}</p>
      </div>
      <span className="font-mono font-bold text-slate-900 shrink-0">
        {Number.parseFloat(item.price || 0).toLocaleString('vi-VN')}đ
      </span>
    </button>
  );
}

export function SelectedOrderItemRow({ item, onUpdateQuantity }) {
  const isAtStockLimit = item.track_inventory && item.quantity >= item.stock_quantity;

  return (
    <div className="py-2.5 flex items-center justify-between text-xs gap-2">
      <div className="min-w-0 pr-1">
        <p className="font-semibold text-slate-800 truncate">{item.name}</p>
        <p className="text-xs font-mono text-slate-500">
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
          className="w-6 h-6 rounded-lg bg-white hover:bg-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="px-2 font-mono font-bold text-xs text-slate-900">{item.quantity}</span>
        <button
          type="button"
          aria-label={`Tăng số lượng ${item.name}`}
          disabled={isAtStockLimit}
          title={isAtStockLimit ? 'Đã đạt giới hạn tồn kho hiện có' : 'Tăng số lượng'}
          onClick={() => onUpdateQuantity(item.service_item_id, item.quantity + 1)}
          className="w-6 h-6 rounded-lg bg-white hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-slate-700 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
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
    <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <span className="text-xs font-semibold text-slate-500 block">Hội viên đặt dịch vụ</span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <p className="text-sm font-bold text-slate-900 truncate">{displayName}</p>
          <p className="text-xs font-mono text-slate-600">
            Số dư ví: <strong className="text-slate-900">{realBal.toLocaleString('vi-VN')}đ</strong>
          </p>
        </div>
      </div>
      {member.computer_name && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-cyan-300 font-mono text-xs font-bold shrink-0">
          <Monitor className="w-3.5 h-3.5" />
          <span>{member.computer_name}</span>
        </span>
      )}
    </div>
  );
}

function InstantCollectionMethodBar({ instantMethod, onSelectInstantMethod }) {
  return (
    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
      <span className="block text-xs font-semibold text-slate-700">Kênh đã thu tiền tại quầy</span>
      <div className="bg-slate-100 p-1 rounded-lg grid grid-cols-1 sm:grid-cols-2 gap-1">
        {INSTANT_COLLECTION_METHODS.map((opt) => {
          const Icon = opt.icon;
          const isActive = instantMethod === opt.value;
          const btnCls = isActive ? SEGMENT_ACTIVE_CLS : SEGMENT_INACTIVE_CLS;
          const iconCls = isActive ? 'text-cyan-700' : 'text-slate-500';
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectInstantMethod(opt.value)}
              className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${btnCls}`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconCls}`} />
              <span className="whitespace-nowrap">{opt.label}</span>
            </button>
          );
        })}
      </div>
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
      <span className="block text-xs font-semibold text-slate-700">Hình thức thanh toán</span>
      <div className="bg-slate-100 p-1 rounded-lg grid grid-cols-1 sm:grid-cols-3 gap-1">
        {COUNTER_PAYMENT_MODES.map((opt) => {
          const Icon = opt.icon;
          const isActive = paymentMode === opt.value;
          const btnCls = isActive ? SEGMENT_ACTIVE_CLS : SEGMENT_INACTIVE_CLS;
          const iconCls = isActive ? 'text-cyan-700' : 'text-slate-500';
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectMode(opt.value)}
              className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${btnCls}`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconCls}`} />
              <span className="whitespace-nowrap">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {paymentMode === 'PAY_NOW' && (
        <InstantCollectionMethodBar
          instantMethod={instantMethod}
          onSelectInstantMethod={onSelectInstantMethod}
        />
      )}

      {paymentMode === 'PAY_LATER' && (
        <p className="text-xs text-slate-600">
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