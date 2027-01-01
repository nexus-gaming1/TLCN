import { Plus, Minus, Monitor, AlertTriangle } from 'lucide-react';
import MenuItemImage from '../../../../shared/ui/MenuItemImage';

const COUNTER_PAYMENT_MODES = [
  { value: 'PAY_LATER', label: 'Thanh toán sau' },
  { value: 'PAY_NOW', label: 'Đã thu tiền ngay' },
  { value: 'WALLET', label: 'Ví hội viên' },
];

const INSTANT_COLLECTION_METHODS = [
  { value: 'CASH', label: 'Tiền mặt tại quầy' },
  { value: 'VIETQR', label: 'Chuyển khoản VietQR' },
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

/**
 * Thẻ món dọc gọn (sẵn sàng chèn khung ảnh aspect-[4/3] ở đầu thẻ ở nhánh sau)
 */
/**
 * Thẻ món dọc gọn kèm ảnh 4:3 ở đầu thẻ
 */
export function MenuItemButton({ item, selectedQty, onAdd }) {
  const { disabled, subtitle, subtitleCls } = getMenuItemStatus(item, selectedQty);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onAdd(item)}
      className={`w-full h-full text-left p-3 rounded-lg bg-white border flex flex-col justify-between gap-2 transition ${
        disabled
          ? 'border-slate-200 opacity-55 cursor-not-allowed'
          : 'border-slate-200 hover:border-cyan-700 hover:bg-slate-50/70 cursor-pointer'
      }`}
    >
      <div className="space-y-2 w-full min-w-0">
        <MenuItemImage
          src={item.image_url}
          alt={item.name}
          width={320}
          height={240}
          className="rounded-md border border-slate-100"
          fallbackIconClassName="w-5 h-5"
        />

        <div className="space-y-1 min-w-0">
          <div className="flex items-start justify-between gap-1.5">
            <p className="text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
              {item.name}
            </p>
            {selectedQty > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-cyan-700 text-white tabular-nums text-xs font-bold leading-none shrink-0">
                {selectedQty}
              </span>
            )}
          </div>
          <p className={`text-xs tabular-nums ${subtitleCls}`}>{subtitle}</p>
        </div>
      </div>

      <span className="tabular-nums text-sm font-bold text-slate-900">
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
        <p className="font-semibold text-slate-800 truncate">{item.name}</p>
        <p className="text-xs tabular-nums text-slate-500">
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
        <span className="px-2 tabular-nums font-bold text-xs text-slate-900">{item.quantity}</span>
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
  const bonusBal = Number.parseFloat(member.bonus_balance || 0);

  return (
    <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2.5">
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs font-bold text-slate-900 truncate">{displayName}</p>
        <div className="flex items-center gap-3 flex-wrap text-xs tabular-nums text-slate-600">
          <span>
            Ví chính: <strong className="text-slate-900">{realBal.toLocaleString('vi-VN')}đ</strong>
          </span>
          <span>
            Ví KM: <strong className="text-cyan-700">{bonusBal.toLocaleString('vi-VN')}đ</strong>
          </span>
        </div>
      </div>
      {member.computer_name && (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 text-cyan-300 font-mono text-xs font-bold shrink-0">
          <Monitor className="w-3.5 h-3.5" />
          <span>{member.computer_name}</span>
        </span>
      )}
    </div>
  );
}

function InstantCollectionMethodBar({ instantMethod, onSelectInstantMethod }) {
  return (
    <div
      role="group"
      aria-label="Kênh đã thu tiền tại quầy"
      className="bg-slate-100 p-1 rounded-lg grid grid-cols-2 gap-1"
    >
      {INSTANT_COLLECTION_METHODS.map((opt) => {
        const isActive = instantMethod === opt.value;
        const btnCls = isActive ? SEGMENT_ACTIVE_CLS : SEGMENT_INACTIVE_CLS;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onSelectInstantMethod(opt.value)}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap text-center transition cursor-pointer ${btnCls}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function WalletPaymentNotice({
  isWalletInsufficient,
  activeRealBalance,
  activeBonusBalance,
  totalAmount,
  remainingRealBalance,
  needsLowBalanceConfirm,
  activeStationName,
  lowBalanceConfirmed,
  onToggleLowBalanceConfirm,
  onSelectMode,
}) {
  if (isWalletInsufficient) {
    const shortage = Math.max(0, totalAmount - activeRealBalance);
    return (
      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
        <div className="flex items-start gap-1.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <p className="leading-snug">
            <strong>Ví chính không đủ</strong> ({activeRealBalance.toLocaleString('vi-VN')}đ &lt;{' '}
            {totalAmount.toLocaleString('vi-VN')}đ, thiếu{' '}
            <strong className="tabular-nums">{shortage.toLocaleString('vi-VN')}đ</strong>). Vui lòng
            đổi sang phương thức khác hoặc nạp thêm tiền cho khách.
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => onSelectMode('PAY_NOW')}
            className="px-2.5 py-1 rounded-md bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 font-bold text-[11px] cursor-pointer transition"
          >
            Đổi sang Đã thu tiền ngay
          </button>
          <button
            type="button"
            onClick={() => onSelectMode('PAY_LATER')}
            className="px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer transition"
          >
            Đổi sang Thanh toán sau
          </button>
        </div>
      </div>
    );
  }

  if (needsLowBalanceConfirm) {
    return (
      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900 space-y-2">
        <div className="flex items-start gap-1.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="leading-snug space-y-0.5">
            <p className="font-bold">
              Cảnh báo giờ chơi ({activeStationName || 'Phiên đang hoạt động'}):
            </p>
            <p>
              Sau khi trừ đơn này, <strong>Ví chính</strong> chỉ còn{' '}
              <strong className="tabular-nums text-rose-700">
                {remainingRealBalance.toLocaleString('vi-VN')}đ
              </strong>
              {activeBonusBalance > 0
                ? ` (Ví khuyến mãi còn ${activeBonusBalance.toLocaleString('vi-VN')}đ).`
                : ' — máy có thể sớm tự đăng xuất khi hết tiền giờ.'}
            </p>
          </div>
        </div>

        <label
          htmlFor="confirm-low-balance-counter-order"
          className="flex items-start gap-2 pt-1 border-t border-amber-200/80 cursor-pointer select-none"
        >
          <input
            id="confirm-low-balance-counter-order"
            type="checkbox"
            checked={lowBalanceConfirmed}
            onChange={(e) => onToggleLowBalanceConfirm(e.target.checked)}
            className="mt-0.5 rounded border-amber-400 text-cyan-700 focus:ring-cyan-600 cursor-pointer"
          />
          <span className="text-[11px] font-semibold text-amber-950 leading-snug">
            Tôi đã thông báo số dư Ví chính còn lại cho khách và xác nhận chốt đơn.
          </span>
        </label>
      </div>
    );
  }

  return null;
}

export function CounterPaymentSelector({
  paymentMode,
  instantMethod,
  onSelectMode,
  onSelectInstantMethod,
  isWalletInsufficient,
  activeRealBalance,
  activeBonusBalance = 0,
  totalAmount = 0,
  remainingRealBalance = 0,
  needsLowBalanceConfirm = false,
  activeStationName = '',
  lowBalanceConfirmed = false,
  onToggleLowBalanceConfirm,
}) {
  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label="Hình thức thanh toán"
        className="bg-slate-100 p-1 rounded-lg flex gap-1"
      >
        {COUNTER_PAYMENT_MODES.map((opt) => {
          const isActive = paymentMode === opt.value;
          const btnCls = isActive ? SEGMENT_ACTIVE_CLS : SEGMENT_INACTIVE_CLS;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectMode(opt.value)}
              className={`flex-auto px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap text-center transition cursor-pointer ${btnCls}`}
            >
              {opt.label}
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
        <p className="text-xs text-slate-500">Thu Tiền mặt hoặc VietQR khi giao đồ.</p>
      )}

      {paymentMode === 'WALLET' && (
        <WalletPaymentNotice
          isWalletInsufficient={isWalletInsufficient}
          activeRealBalance={activeRealBalance}
          activeBonusBalance={activeBonusBalance}
          totalAmount={totalAmount}
          remainingRealBalance={remainingRealBalance}
          needsLowBalanceConfirm={needsLowBalanceConfirm}
          activeStationName={activeStationName}
          lowBalanceConfirmed={lowBalanceConfirmed}
          onToggleLowBalanceConfirm={onToggleLowBalanceConfirm}
          onSelectMode={onSelectMode}
        />
      )}
    </div>
  );
}
