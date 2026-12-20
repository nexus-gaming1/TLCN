import {
  Edit,
  Trash2,
  Plus,
  Minus,
  CheckCircle2,
  XCircle,
  ChefHat,
} from 'lucide-react';
import MenuItemImage from '../../../shared/ui/MenuItemImage';
import {
  isTrackedInventory,
  parseStockQuantity,
  formatItemPrice,
  resolveItemStatus,
} from './catalogItemHelpers';

function ItemStockSummary({ trackInventory, stockQuantity }) {
  if (!trackInventory) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 min-w-0">
        <ChefHat className="w-3 h-3 shrink-0" />
        <span className="truncate">Chế biến theo đơn</span>
      </span>
    );
  }

  if (stockQuantity <= 0) {
    return <span className="text-[11px] font-mono font-bold text-rose-600">Hết hàng (0)</span>;
  }

  if (stockQuantity <= 5) {
    return (
      <span className="text-[11px] font-mono font-semibold text-amber-700">
        Còn: {stockQuantity} (Sắp hết)
      </span>
    );
  }

  return (
    <span className="text-[11px] font-mono font-semibold text-slate-600">
      Còn: {stockQuantity}
    </span>
  );
}

function ItemCardStockStepper({ itemName, itemId, stockQuantity, onAdjustStock }) {
  const canDecrease = Boolean(onAdjustStock) && stockQuantity > 0;
  const canIncrease = Boolean(onAdjustStock);

  return (
    <div className="flex flex-wrap items-center justify-between gap-1">
      <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">Tồn kho</span>
      <div className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white p-0.5">
        <button
          type="button"
          disabled={!canDecrease}
          onClick={() => {
            void onAdjustStock?.(itemId, -1);
          }}
          className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
            canDecrease
              ? 'text-slate-700 hover:bg-slate-100 cursor-pointer'
              : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Trừ 1 tồn kho"
          aria-label={`Trừ 1 tồn kho cho ${itemName}`}
        >
          <Minus className="w-3 h-3" />
        </button>

        <span className="min-w-[1.5rem] text-center font-mono text-[11px] font-bold text-slate-900">
          {stockQuantity}
        </span>

        <button
          type="button"
          disabled={!canIncrease}
          onClick={() => {
            void onAdjustStock?.(itemId, 1);
          }}
          className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${
            canIncrease
              ? 'text-slate-700 hover:bg-slate-100 cursor-pointer'
              : 'text-slate-300 cursor-not-allowed'
          }`}
          title="Cộng 1 tồn kho"
          aria-label={`Cộng 1 tồn kho cho ${itemName}`}
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

function ItemCardFooter({
  item,
  trackInventory,
  stockQuantity,
  onAdjustStock,
  onToggleAvailable,
  onEditItem,
  onDeleteItem,
}) {
  const isAvailable = Boolean(item.is_available);

  return (
    <div className="px-2.5 py-2 bg-slate-50/80 border-t border-slate-100 flex flex-col gap-1.5">
      {trackInventory && (
        <ItemCardStockStepper
          itemName={item.name}
          itemId={item.service_item_id}
          stockQuantity={stockQuantity}
          onAdjustStock={onAdjustStock}
        />
      )}

      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => {
            void onToggleAvailable?.(item);
          }}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
            isAvailable
              ? 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
          }`}
          title={isAvailable ? 'Chuyển món sang tạm ngưng' : 'Mở bán lại món này'}
          aria-label={isAvailable ? `Tạm ngưng món ${item.name}` : `Mở bán lại món ${item.name}`}
        >
          {isAvailable ? (
            <>
              <XCircle className="w-3 h-3 text-slate-500 shrink-0" />
              <span>Ngưng</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>Mở bán</span>
            </>
          )}
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onEditItem?.(item)}
            className="w-6 h-6 rounded-md text-slate-600 hover:text-sky-700 hover:bg-sky-50 flex items-center justify-center transition-colors cursor-pointer"
            title="Chỉnh sửa món"
            aria-label={`Chỉnh sửa ${item.name}`}
          >
            <Edit className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              void onDeleteItem?.(item.service_item_id);
            }}
            className="w-6 h-6 rounded-md text-slate-600 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors cursor-pointer"
            title="Xóa món"
            aria-label={`Xóa ${item.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CatalogMenuCard({
  item,
  readOnly = false,
  onAdjustStock,
  onToggleAvailable,
  onEditItem,
  onDeleteItem,
}) {
  const trackInventory = isTrackedInventory(item);
  const stockQuantity = parseStockQuantity(item);
  const status = resolveItemStatus(item);
  const imageClass = status.dimImage
    ? 'border-b border-slate-100 opacity-60'
    : 'border-b border-slate-100';

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md hover:border-sky-300/80 transition-all">
      <div>
        <div className="relative">
          <MenuItemImage
            src={item.image_url}
            alt={item.name}
            width={320}
            height={240}
            className={imageClass}
            fallbackIconClassName="w-5 h-5"
          />
          <span
            className={`absolute top-2 left-2 px-2 py-0.5 rounded-full text-[11px] font-bold shadow-xs ${status.badgeClass}`}
          >
            {status.label}
          </span>
        </div>

        <div className="p-2.5 flex flex-col gap-1">
          <h4
            className="font-bold text-[13px] text-slate-900 leading-snug line-clamp-2 min-h-[2.25rem]"
            title={item.name}
          >
            {item.name}
          </h4>

          <p className="font-mono text-sm font-extrabold text-sky-700">
            {formatItemPrice(item.price)} đ
          </p>

          <ItemStockSummary trackInventory={trackInventory} stockQuantity={stockQuantity} />
        </div>
      </div>

      {!readOnly && (
        <ItemCardFooter
          item={item}
          trackInventory={trackInventory}
          stockQuantity={stockQuantity}
          onAdjustStock={onAdjustStock}
          onToggleAvailable={onToggleAvailable}
          onEditItem={onEditItem}
          onDeleteItem={onDeleteItem}
        />
      )}
    </div>
  );
}