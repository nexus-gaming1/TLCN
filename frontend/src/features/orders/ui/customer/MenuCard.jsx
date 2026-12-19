import { Plus, Minus } from 'lucide-react';
import MenuItemImage from '../../../../shared/ui/MenuItemImage';

function MenuStockBadge({ trackInventory, isOutOfStock, stockQuantity }) {
  if (!trackInventory) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
        Phục vụ theo món
      </span>
    );
  }
  if (isOutOfStock) {
    return (
      <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-black uppercase">
        Hết hàng
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono font-bold">
      Còn: {stockQuantity}
    </span>
  );
}

function MenuCardAction({
  item,
  trackInventory,
  isOutOfStock,
  quantityInCart,
  onAddToCart,
  onUpdateQuantity,
}) {
  if (isOutOfStock) {
    return (
      <button
        type="button"
        disabled
        className="w-full py-2 rounded-xl bg-slate-200 text-slate-400 font-bold text-xs cursor-not-allowed text-center"
      >
        Tạm ngưng phục vụ
      </button>
    );
  }

  if (quantityInCart > 0) {
    return (
      <div className="flex items-center justify-between bg-cyan-50 border border-cyan-200 rounded-xl p-1">
        <button
          type="button"
          aria-label={`Giảm số lượng ${item.name}`}
          onClick={() => onUpdateQuantity(item.service_item_id, quantityInCart - 1)}
          className="w-7 h-7 rounded-lg bg-white hover:bg-cyan-100 text-cyan-800 flex items-center justify-center shadow-xs transition cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono font-extrabold text-sm text-cyan-900 px-2">
          {quantityInCart}
        </span>
        <button
          type="button"
          aria-label={`Tăng số lượng ${item.name}`}
          disabled={trackInventory && quantityInCart >= item.stock_quantity}
          onClick={() => onUpdateQuantity(item.service_item_id, quantityInCart + 1)}
          className="w-7 h-7 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white flex items-center justify-center shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onAddToCart(item)}
      className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-700 hover:to-sky-700 text-white font-extrabold text-xs shadow-xs transition flex items-center justify-center gap-1.5 active:scale-98 cursor-pointer"
    >
      <Plus className="w-3.5 h-3.5" />
      <span>Thêm vào giỏ</span>
    </button>
  );
}

export default function MenuCard({
  item,
  cartItem,
  onAddToCart,
  onUpdateQuantity,
}) {
  const trackInventory = item.track_inventory !== false;
  const isOutOfStock = trackInventory && (!item.stock_quantity || item.stock_quantity <= 0);
  const quantityInCart = cartItem?.quantity || 0;

  return (
    <div
      className={`rounded-2xl border overflow-hidden transition-all flex flex-col bg-white ${
        isOutOfStock
          ? 'border-slate-200 opacity-60 bg-slate-50'
          : 'border-slate-200 hover:border-cyan-300 hover:shadow-md shadow-xs'
      }`}
    >
      <MenuItemImage
        src={item.image_url}
        alt={item.name}
        width={480}
        height={360}
        className="border-b border-slate-100"
      />

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex-1 min-w-0">
              <span className="text-[11px] font-bold text-cyan-600 uppercase tracking-wider block mb-0.5">
                {item.category_name || 'MÓN NGON'}
              </span>
              <h4 className="font-extrabold text-slate-800 text-sm leading-snug line-clamp-2" title={item.name}>
                {item.name}
              </h4>
            </div>

            <div className="shrink-0">
              <MenuStockBadge
                trackInventory={trackInventory}
                isOutOfStock={isOutOfStock}
                stockQuantity={item.stock_quantity}
              />
            </div>
          </div>

          <div className="mt-1 mb-3">
            <span className="text-base font-extrabold font-mono text-slate-900">
              {Number.parseFloat(item.price || 0).toLocaleString('vi-VN')} đ
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100">
          <MenuCardAction
            item={item}
            trackInventory={trackInventory}
            isOutOfStock={isOutOfStock}
            quantityInCart={quantityInCart}
            onAddToCart={onAddToCart}
            onUpdateQuantity={onUpdateQuantity}
          />
        </div>
      </div>
    </div>
  );
}