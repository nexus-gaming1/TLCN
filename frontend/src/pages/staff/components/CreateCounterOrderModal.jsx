import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Plus, Minus, ShoppingBag, Banknote, CreditCard, AlertCircle } from 'lucide-react';
import orderService from '../../../shared/api/order.service';

function isItemTracked(item) {
  return item.track_inventory !== false;
}

function getStockLimit(item) {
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
    return { disabled: true, subtitle: `Đã chọn tối đa (${selectedQty}/${stock})`, subtitleCls: 'text-amber-600 font-semibold' };
  }
  return { disabled: false, subtitle: `Còn kho: ${stock}`, subtitleCls: 'text-slate-500' };
}

function MenuItemButton({ item, selectedQty, onAdd }) {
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

function SelectedOrderItemRow({ item, onUpdateQuantity }) {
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

export default function CreateCounterOrderModal({ isOpen, onClose, onOrderCreated }) {
  const [customerUsername, setCustomerUsername] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [menu, setMenu] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [searchItem, setSearchItem] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedItems, setSelectedItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isOpen) {
      setLoadingMenu(true);
      setErrorMsg('');
      void orderService
        .getMenu()
        .then((data) => setMenu(Array.isArray(data) ? data : []))
        .catch((err) => setErrorMsg(`Không thể tải danh mục dịch vụ: ${err.message}`))
        .finally(() => setLoadingMenu(false));
      return;
    }

    setSelectedCategory('ALL');
    setSearchItem('');
    setCustomerUsername('');
    setSelectedItems([]);
    setPaymentMethod('CASH');
    setErrorMsg('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  const categories = useMemo(() => {
    const set = new Set();
    menu.forEach((item) => {
      if (item.category_name) set.add(item.category_name);
    });
    return ['ALL', ...Array.from(set)];
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const keyword = searchItem.toLowerCase().trim();
    return menu.filter((item) => {
      const matchCategory = selectedCategory === 'ALL' || item.category_name === selectedCategory;
      const matchSearch = item.name?.toLowerCase().includes(keyword);
      return matchCategory && matchSearch;
    });
  }, [menu, selectedCategory, searchItem]);

  const selectedQtyMap = useMemo(() => {
    const map = {};
    selectedItems.forEach((it) => {
      map[it.service_item_id] = it.quantity;
    });
    return map;
  }, [selectedItems]);

  const handleAddItem = (item) => {
    const tracked = isItemTracked(item);
    const stock = getStockLimit(item);
    if (item.is_available === false) return;
    if (tracked && stock <= 0) return;

    setErrorMsg('');
    setSelectedItems((prev) => {
      const existing = prev.find((i) => i.service_item_id === item.service_item_id);
      if (existing) {
        if (tracked && existing.quantity >= stock) return prev;
        return prev.map((i) =>
          i.service_item_id === item.service_item_id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          service_item_id: item.service_item_id,
          name: item.name,
          price: item.price,
          quantity: 1,
          track_inventory: tracked,
          stock_quantity: stock,
        },
      ];
    });
  };

  const handleUpdateQuantity = (itemId, qty) => {
    if (qty <= 0) {
      setSelectedItems((prev) => prev.filter((i) => i.service_item_id !== itemId));
      return;
    }
    setSelectedItems((prev) =>
      prev.map((i) => {
        if (i.service_item_id !== itemId) return i;
        const nextQty = i.track_inventory ? Math.min(qty, i.stock_quantity) : qty;
        return { ...i, quantity: nextQty };
      })
    );
  };

  const totalAmount = selectedItems.reduce(
    (sum, it) => sum + Number.parseFloat(it.price || 0) * it.quantity,
    0
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerUsername.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập hội viên.');
      return;
    }
    if (selectedItems.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 món dịch vụ.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        target_member_id: customerUsername.trim(),
        paymentMethod,
        items: selectedItems.map((i) => ({
          service_item_id: i.service_item_id,
          quantity: i.quantity,
        })),
      };

      await orderService.createOrder(payload);
      onOrderCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || err.message || 'Lỗi khi tạo đơn tại quầy');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại tạo đơn tại quầy"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-cyan-100 text-cyan-700 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Tạo Đơn Dịch Vụ Tại Quầy</h3>
              <p className="text-[11px] text-slate-400">
                Tạo đơn trực tiếp cho hội viên mua tại quầy thu ngân
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col mt-4 space-y-4">
          {/* Thông tin hội viên & Phương thức thanh toán */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0">
            <div>
              <label htmlFor="counter-order-username" className="block text-xs font-bold text-slate-700 mb-1">
                Tài khoản hội viên mua hàng <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="counter-order-username"
                  type="text"
                  placeholder="Nhập tên đăng nhập hội viên..."
                  value={customerUsername}
                  onChange={(e) => setCustomerUsername(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500"
                  required
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-700 mb-1">Phương thức thanh toán</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('CASH')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'CASH'
                      ? 'bg-amber-50 text-amber-800 border-amber-300 ring-1 ring-amber-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>Tiền mặt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('WALLET')}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    paymentMethod === 'WALLET'
                      ? 'bg-cyan-50 text-cyan-800 border-cyan-300 ring-1 ring-cyan-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>Trừ ví</span>
                </button>
              </div>
            </div>
          </div>

          {/* Khu vực chọn món & Giỏ tạm */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 overflow-hidden">
            {/* Cột trái: Danh mục dịch vụ */}
            <div className="border border-slate-200 rounded-xl p-3 flex flex-col overflow-hidden bg-slate-50/50">
              <div className="relative mb-2 shrink-0">
                <input
                  type="text"
                  aria-label="Tìm món dịch vụ"
                  placeholder="Tìm món dịch vụ..."
                  value={searchItem}
                  onChange={(e) => setSearchItem(e.target.value)}
                  className="w-full pl-7 pr-2 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium focus:outline-none"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
              </div>

              {categories.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-1 shrink-0">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-cyan-600 text-white shadow-2xs'
                          : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cat === 'ALL' ? 'Tất cả' : cat}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
                {loadingMenu ? (
                  <p className="text-center text-slate-400 text-xs py-8">Đang tải danh mục dịch vụ...</p>
                ) : (
                  filteredMenu.map((item) => (
                    <MenuItemButton
                      key={item.service_item_id}
                      item={item}
                      selectedQty={selectedQtyMap[item.service_item_id] || 0}
                      onAdd={handleAddItem}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Cột phải: Món đã chọn */}
            <div className="border border-slate-200 rounded-xl p-3 flex flex-col justify-between overflow-hidden bg-white">
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1">
                <h4 className="text-xs font-extrabold text-slate-700 pb-1.5">
                  Món trong đơn ({selectedItems.length})
                </h4>
                {selectedItems.length === 0 ? (
                  <p className="text-center text-slate-400 text-xs py-8">Chưa chọn món nào</p>
                ) : (
                  selectedItems.map((it) => (
                    <SelectedOrderItemRow
                      key={it.service_item_id}
                      item={it}
                      onUpdateQuantity={handleUpdateQuantity}
                    />
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 mt-2 flex items-center justify-between shrink-0">
                <span className="text-xs text-slate-500 font-bold">Tổng thanh toán:</span>
                <span className="text-base font-black font-mono text-cyan-800">
                  {totalAmount.toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>{submitting ? 'Đang tạo đơn...' : 'Xác nhận tạo đơn'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}