import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, ShoppingBag, AlertCircle } from 'lucide-react';
import orderService from '../../../../shared/api/order.service';
import memberService from '../../../../shared/api/member.service';
import MemberSearchCombobox from '../../../../shared/ui/MemberSearchCombobox';
import {
  isItemTracked,
  getStockLimit,
  resolveCounterPaymentPayload,
  MenuItemButton,
  SelectedOrderItemRow,
  LockedOrderMemberCard,
  CounterPaymentSelector,
} from './CounterOrderSubComponents';

function addCounterOrderItem(prev, item, tracked, stock) {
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
}

function updateCounterOrderItemQty(prev, itemId, qty) {
  if (qty <= 0) {
    return prev.filter((i) => i.service_item_id !== itemId);
  }
  return prev.map((i) => {
    if (i.service_item_id !== itemId) return i;
    const nextQty = i.track_inventory ? Math.min(qty, i.stock_quantity) : qty;
    return { ...i, quantity: nextQty };
  });
}

function extractMenuCategories(menu) {
  const set = new Set();
  menu.forEach((item) => {
    if (item.category_name) set.add(item.category_name);
  });
  return ['ALL', ...Array.from(set)];
}

function filterMenuItems(menu, selectedCategory, searchItem) {
  const keyword = searchItem.toLowerCase().trim();
  return menu.filter((item) => {
    const matchCategory = selectedCategory === 'ALL' || item.category_name === selectedCategory;
    const matchSearch = item.name?.toLowerCase().includes(keyword);
    return matchCategory && matchSearch;
  });
}

function mapLockedMemberSnapshot(currentLocked, res) {
  const m = res.data || res;
  return {
    ...currentLocked,
    username: m.userInfo?.username || currentLocked.username || '',
    full_name: m.userInfo?.full_name || currentLocked.full_name || '',
    real_balance: Number.parseFloat(m.real_balance ?? currentLocked.real_balance ?? 0),
  };
}

function validateCounterOrderSubmit({
  activeMember,
  selectedItems,
  isWalletInsufficient,
  activeRealBalance,
  totalAmount,
}) {
  if (!activeMember?.member_id) {
    return 'Vui lòng chọn tài khoản hội viên mua hàng.';
  }
  if (selectedItems.length === 0) {
    return 'Vui lòng chọn ít nhất 1 món dịch vụ.';
  }
  if (isWalletInsufficient) {
    return `Số dư tài khoản (${activeRealBalance.toLocaleString('vi-VN')}đ) không đủ để trừ ví (${totalAmount.toLocaleString('vi-VN')}đ).`;
  }
  return '';
}

function useEscapeCloseModal(isOpen, submitting, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);
}

function CounterMenuPanel({
  searchItem,
  onSearchChange,
  categories,
  selectedCategory,
  onSelectCategory,
  loadingMenu,
  filteredMenu,
  selectedQtyMap,
  onAddItem,
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-3 flex flex-col overflow-hidden bg-slate-50/70">
      <div className="relative mb-2.5 shrink-0">
        <input
          type="text"
          aria-label="Tìm món dịch vụ"
          placeholder="Tìm món dịch vụ..."
          value={searchItem}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-cyan-600"
        />
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
      </div>

      {categories.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-1.5 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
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
              onAdd={onAddItem}
            />
          ))
        )}
      </div>
    </div>
  );
}

function CounterCartPanel({ selectedItems, onUpdateQuantity, totalAmount }) {
  return (
    <div className="border border-slate-200 rounded-lg p-3 flex flex-col justify-between overflow-hidden bg-white">
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 pr-1">
        <h4 className="text-xs font-bold text-slate-700 pb-2">
          Món trong đơn ({selectedItems.length})
        </h4>
        {selectedItems.length === 0 ? (
          <p className="text-center text-slate-400 text-xs py-8">Chưa chọn món nào</p>
        ) : (
          selectedItems.map((it) => (
            <SelectedOrderItemRow
              key={it.service_item_id}
              item={it}
              onUpdateQuantity={onUpdateQuantity}
            />
          ))
        )}
      </div>

      <div className="pt-2.5 border-t border-slate-100 mt-2 flex items-center justify-between shrink-0">
        <span className="text-xs text-slate-600 font-semibold">Tổng thanh toán:</span>
        <span className="text-base font-black font-mono text-slate-900">
          {totalAmount.toLocaleString('vi-VN')} đ
        </span>
      </div>
    </div>
  );
}

export default function CreateCounterOrderModal({
  isOpen,
  onClose,
  onOrderCreated,
  lockedMember = null,
}) {
  const [selectedMember, setSelectedMember] = useState(null);
  const [freshLockedMember, setFreshLockedMember] = useState(null);
  const [paymentMode, setPaymentMode] = useState('PAY_LATER');
  const [instantMethod, setInstantMethod] = useState('CASH');
  const [menu, setMenu] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [searchItem, setSearchItem] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedItems, setSelectedItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const lockedMemberId = lockedMember?.member_id ?? null;
  const lockedMemberRef = useRef(lockedMember);
  lockedMemberRef.current = lockedMember;

  // Tải thực đơn & làm mới số dư của lockedMember khi mở modal; reset sạch khi đóng
  useEffect(() => {
    if (!isOpen) {
      setSelectedCategory('ALL');
      setSearchItem('');
      setSelectedMember(null);
      setFreshLockedMember(null);
      setSelectedItems([]);
      setPaymentMode('PAY_LATER');
      setInstantMethod('CASH');
      setErrorMsg('');
      return undefined;
    }

    let isMounted = true;
    setLoadingMenu(true);
    setErrorMsg('');
    void orderService
      .getMenu()
      .then((data) => {
        if (isMounted) setMenu(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (isMounted) setErrorMsg(`Không thể tải danh mục dịch vụ: ${err.message}`);
      })
      .finally(() => {
        if (isMounted) setLoadingMenu(false);
      });

    const currentLocked = lockedMemberRef.current;
    if (lockedMemberId && currentLocked) {
      setFreshLockedMember(currentLocked);
      void memberService
        .getMemberById(lockedMemberId)
        .then((res) => {
          if (isMounted && res) {
            setFreshLockedMember(mapLockedMemberSnapshot(currentLocked, res));
          }
        })
        .catch(() => {
          // Giữ nguyên số dư đã có từ thẻ máy
        });
    }

    return () => {
      isMounted = false;
    };
  }, [isOpen, lockedMemberId]);

  useEscapeCloseModal(isOpen, submitting, onClose);

  const categories = useMemo(() => extractMenuCategories(menu), [menu]);
  const filteredMenu = useMemo(
    () => filterMenuItems(menu, selectedCategory, searchItem),
    [menu, selectedCategory, searchItem]
  );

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
    if (item.is_available === false || (tracked && stock <= 0)) return;
    setErrorMsg('');
    setSelectedItems((prev) => addCounterOrderItem(prev, item, tracked, stock));
  };

  const handleUpdateQuantity = (itemId, qty) => {
    setSelectedItems((prev) => updateCounterOrderItemQty(prev, itemId, qty));
  };

  const totalAmount = selectedItems.reduce(
    (sum, it) => sum + Number.parseFloat(it.price || 0) * it.quantity,
    0
  );

  const activeMember = lockedMember ? (freshLockedMember || lockedMember) : selectedMember;
  const activeRealBalance = Number.parseFloat(activeMember?.real_balance || 0);
  const isWalletInsufficient =
    paymentMode === 'WALLET' && Boolean(activeMember) && totalAmount > activeRealBalance;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateCounterOrderSubmit({
      activeMember,
      selectedItems,
      isWalletInsufficient,
      activeRealBalance,
      totalAmount,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const { paymentMethod, collectNow } = resolveCounterPaymentPayload(paymentMode, instantMethod);
      const payload = {
        target_member_id: activeMember.member_id,
        paymentMethod,
        collectNow,
        items: selectedItems.map((i) => ({
          service_item_id: i.service_item_id,
          quantity: i.quantity,
        })),
      };

      await orderService.createOrder(payload);
      if (onOrderCreated) onOrderCreated();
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
        aria-label="Đóng hộp thoại tạo đơn dịch vụ"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-cyan-700 border border-slate-200 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Tạo Đơn Dịch Vụ Tại Quầy</h3>
              <p className="text-xs text-slate-500">
                Tạo đơn trực tiếp cho hội viên mua tại quán hoặc tại máy trạm
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            disabled={submitting}
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-hidden flex flex-col mt-4 space-y-4">
          {/* 2 hàng full-width: Hội viên + Hình thức thanh toán */}
          <div className="space-y-3 shrink-0">
            <div>
              {lockedMember ? (
                <LockedOrderMemberCard member={activeMember} />
              ) : (
                <MemberSearchCombobox
                  selectedMember={selectedMember}
                  onSelect={(member) => {
                    setSelectedMember(member);
                    setErrorMsg('');
                  }}
                  onClear={() => {
                    setSelectedMember(null);
                    setErrorMsg('');
                  }}
                  blockRemoteSession={true}
                  label="Tài khoản hội viên mua hàng"
                  placeholder="Tìm hội viên theo tên đăng nhập, họ tên, SĐT..."
                  inputId="counter-order-member-search"
                />
              )}
            </div>

            <CounterPaymentSelector
              paymentMode={paymentMode}
              instantMethod={instantMethod}
              onSelectMode={(mode) => {
                setPaymentMode(mode);
                setErrorMsg('');
              }}
              onSelectInstantMethod={(method) => {
                setInstantMethod(method);
                setErrorMsg('');
              }}
              isWalletInsufficient={isWalletInsufficient}
              activeRealBalance={activeRealBalance}
            />
          </div>

          {/* Khu vực chọn món & Giỏ tạm */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 overflow-hidden min-h-[240px]">
            <CounterMenuPanel
              searchItem={searchItem}
              onSearchChange={setSearchItem}
              categories={categories}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              loadingMenu={loadingMenu}
              filteredMenu={filteredMenu}
              selectedQtyMap={selectedQtyMap}
              onAddItem={handleAddItem}
            />

            <CounterCartPanel
              selectedItems={selectedItems}
              onUpdateQuantity={handleUpdateQuantity}
              totalAmount={totalAmount}
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 shrink-0">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || isWalletInsufficient}
              className="px-5 py-2 rounded-lg bg-cyan-700 hover:bg-cyan-800 disabled:opacity-50 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition cursor-pointer"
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