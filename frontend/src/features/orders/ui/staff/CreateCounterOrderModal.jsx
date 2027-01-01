import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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

const LOW_BALANCE_WARNING_THRESHOLD = 15000;

function mapMemberBalanceSnapshot(currentMember, res) {
  const m = res.data || res;
  return {
    ...currentMember,
    username: m.userInfo?.username || currentMember.username || '',
    full_name: m.userInfo?.full_name || currentMember.full_name || '',
    real_balance: Number.parseFloat(m.real_balance ?? currentMember.real_balance ?? 0),
    bonus_balance: Number.parseFloat(m.bonus_balance ?? currentMember.bonus_balance ?? 0),
  };
}

function validateCounterOrderSubmit({
  activeMember,
  selectedItems,
  isWalletInsufficient,
  activeRealBalance,
  totalAmount,
  needsLowBalanceConfirm,
  lowBalanceConfirmed,
}) {
  if (!activeMember?.member_id) {
    return 'Vui lòng chọn tài khoản hội viên mua hàng.';
  }
  if (selectedItems.length === 0) {
    return 'Vui lòng chọn ít nhất 1 món dịch vụ.';
  }
  if (isWalletInsufficient) {
    return `Số dư Ví chính (${activeRealBalance.toLocaleString('vi-VN')}đ) không đủ để trừ ví (${totalAmount.toLocaleString('vi-VN')}đ).`;
  }
  if (needsLowBalanceConfirm && !lowBalanceConfirmed) {
    return 'Vui lòng tích xác nhận đã thông báo số dư Ví chính còn thấp cho khách trước khi chốt đơn.';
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

function useCounterOrderResources({
  isOpen,
  lockedMemberId,
  lockedMemberRef,
  onResetState,
  setMenu,
  setLoadingMenu,
  setErrorMsg,
  setFreshLockedMember,
}) {
  useEffect(() => {
    if (!isOpen) {
      onResetState();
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
            setFreshLockedMember(mapMemberBalanceSnapshot(currentLocked, res));
          }
        })
        .catch(() => {
          // Giữ nguyên số dư đã có từ thẻ máy
        });
    }

    return () => {
      isMounted = false;
    };
  }, [
    isOpen,
    lockedMemberId,
    lockedMemberRef,
    onResetState,
    setMenu,
    setLoadingMenu,
    setErrorMsg,
    setFreshLockedMember,
  ]);
}

function CounterMenuGrid({ loadingMenu, filteredMenu, selectedQtyMap, onAddItem }) {
  if (loadingMenu) {
    return <p className="text-center text-slate-400 text-xs py-12">Đang tải danh mục dịch vụ...</p>;
  }
  if (filteredMenu.length === 0) {
    return (
      <p className="text-center text-slate-400 text-xs py-12">
        Không tìm thấy món dịch vụ phù hợp.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 xl:grid-cols-3 gap-2.5">
      {filteredMenu.map((item) => (
        <MenuItemButton
          key={item.service_item_id}
          item={item}
          selectedQty={selectedQtyMap[item.service_item_id] || 0}
          onAdd={onAddItem}
        />
      ))}
    </div>
  );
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
    <div className="flex-1 min-w-0 flex flex-col lg:min-h-0 p-4 sm:p-5 bg-white lg:rounded-bl-xl">
      <div className="flex flex-col xl:flex-row xl:items-center gap-2 mb-3 shrink-0">
        <div className="relative xl:w-64 shrink-0">
          <input
            type="text"
            aria-label="Tìm món dịch vụ"
            placeholder="Tìm món dịch vụ..."
            value={searchItem}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-cyan-700"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {categories.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-w-0 flex-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer shrink-0 ${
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
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        <CounterMenuGrid
          loadingMenu={loadingMenu}
          filteredMenu={filteredMenu}
          selectedQtyMap={selectedQtyMap}
          onAddItem={onAddItem}
        />
      </div>
    </div>
  );
}

function CounterCheckoutColumn({
  lockedMember,
  activeMember,
  selectedMember,
  onSelectMember,
  onClearMember,
  selectedItems,
  onUpdateQuantity,
  paymentMode,
  instantMethod,
  onSelectMode,
  onSelectInstantMethod,
  walletCheck,
  lowBalanceConfirmed,
  onToggleLowBalanceConfirm,
  errorMsg,
  totalAmount,
  submitting,
  onClose,
}) {
  const isSubmitBlocked =
    submitting ||
    walletCheck.isWalletInsufficient ||
    (walletCheck.needsLowBalanceConfirm && !lowBalanceConfirmed);

  return (
    <div className="w-full lg:w-[420px] shrink-0 flex flex-col lg:min-h-0 bg-slate-50/40 border-t lg:border-t-0 lg:border-l border-slate-200 rounded-b-xl lg:rounded-bl-none lg:rounded-br-xl">
      {/* Phần 1: Hội viên (không overflow-hidden để dropdown MemberSearchCombobox không bị cắt mép) */}
      <div className="shrink-0 relative z-20 p-4 border-b border-slate-200">
        {lockedMember ? (
          <LockedOrderMemberCard member={activeMember} />
        ) : (
          <MemberSearchCombobox
            selectedMember={selectedMember}
            onSelect={onSelectMember}
            onClear={onClearMember}
            blockRemoteSession={true}
            label="Tài khoản hội viên mua hàng"
            placeholder="Tìm hội viên theo tên đăng nhập, họ tên, SĐT..."
            inputId="counter-order-member-search"
          />
        )}
      </div>

      {/* Phần 2: Danh sách món đã chọn */}
      <div className="flex-1 min-h-[120px] overflow-y-auto px-4 py-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <h4 className="text-xs font-bold text-slate-700">
            Món trong đơn ({selectedItems.length})
          </h4>
        </div>
        {selectedItems.length === 0 ? (
          <p className="text-center text-slate-400 text-xs py-8">Chưa chọn món nào</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {selectedItems.map((it) => (
              <SelectedOrderItemRow
                key={it.service_item_id}
                item={it}
                onUpdateQuantity={onUpdateQuantity}
              />
            ))}
          </div>
        )}
      </div>

      {/* Phần 3: Thanh toán, tổng tiền & hành động ghim đáy cột phải */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 space-y-2.5 rounded-b-xl lg:rounded-bl-none lg:rounded-br-xl">
        <CounterPaymentSelector
          paymentMode={paymentMode}
          instantMethod={instantMethod}
          onSelectMode={onSelectMode}
          onSelectInstantMethod={onSelectInstantMethod}
          isWalletInsufficient={walletCheck.isWalletInsufficient}
          activeRealBalance={walletCheck.activeRealBalance}
          activeBonusBalance={walletCheck.activeBonusBalance}
          totalAmount={totalAmount}
          remainingRealBalance={walletCheck.remainingRealBalance}
          needsLowBalanceConfirm={walletCheck.needsLowBalanceConfirm}
          activeStationName={walletCheck.activeStationName}
          lowBalanceConfirmed={lowBalanceConfirmed}
          onToggleLowBalanceConfirm={onToggleLowBalanceConfirm}
        />

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-semibold text-slate-600">Tổng thanh toán</span>
          <span className="text-base font-black tabular-nums text-slate-900">
            {totalAmount.toLocaleString('vi-VN')} đ
          </span>
        </div>

        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shrink-0 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={isSubmitBlocked}
            className="flex-1 py-2 px-4 rounded-lg bg-cyan-700 hover:bg-cyan-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span>{submitting ? 'Đang tạo đơn...' : 'Xác nhận tạo đơn'}</span>
          </button>
        </div>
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
  const [lowBalanceConfirmed, setLowBalanceConfirmed] = useState(false);

  const lockedMemberId = lockedMember?.member_id ?? null;
  const lockedMemberRef = useRef(lockedMember);
  lockedMemberRef.current = lockedMember;

  const handleResetState = useCallback(() => {
    setSelectedCategory('ALL');
    setSearchItem('');
    setSelectedMember(null);
    setFreshLockedMember(null);
    setSelectedItems([]);
    setPaymentMode('PAY_LATER');
    setInstantMethod('CASH');
    setErrorMsg('');
    setLowBalanceConfirmed(false);
  }, []);

  useCounterOrderResources({
    isOpen,
    lockedMemberId,
    lockedMemberRef,
    onResetState: handleResetState,
    setMenu,
    setLoadingMenu,
    setErrorMsg,
    setFreshLockedMember,
  });

  // Làm mới số dư Ví chính & Ví khuyến mãi thời gian thực khi chọn khách từ ô tìm kiếm
  const selectedMemberId = selectedMember?.member_id ?? null;
  useEffect(() => {
    if (!isOpen || lockedMemberId || !selectedMemberId) return undefined;
    let isMounted = true;
    void memberService
      .getMemberById(selectedMemberId)
      .then((res) => {
        if (!isMounted || !res) return;
        setSelectedMember((prev) =>
          prev && prev.member_id === selectedMemberId ? mapMemberBalanceSnapshot(prev, res) : prev
        );
      })
      .catch(() => {
        // Giữ nguyên snapshot số dư vừa tải từ danh sách tìm kiếm
      });
    return () => {
      isMounted = false;
    };
  }, [isOpen, lockedMemberId, selectedMemberId]);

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

  const activeMember = lockedMember ? freshLockedMember || lockedMember : selectedMember;
  const activeRealBalance = Number.parseFloat(activeMember?.real_balance || 0);
  const activeBonusBalance = Number.parseFloat(activeMember?.bonus_balance || 0);
  const activeStationName =
    activeMember?.active_session?.computer_name || activeMember?.computer_name || '';
  const hasActiveSession = Boolean(activeStationName);
  const isWalletInsufficient =
    paymentMode === 'WALLET' && Boolean(activeMember) && totalAmount > activeRealBalance;
  const remainingRealBalance = Math.max(0, activeRealBalance - totalAmount);
  const needsLowBalanceConfirm =
    paymentMode === 'WALLET' &&
    Boolean(activeMember) &&
    !isWalletInsufficient &&
    totalAmount > 0 &&
    hasActiveSession &&
    remainingRealBalance < LOW_BALANCE_WARNING_THRESHOLD;

  // Tự bỏ tích xác nhận cảnh báo nếu đổi hội viên, đổi tổng tiền hoặc đổi hình thức thanh toán
  const activeMemberId = activeMember?.member_id ?? null;
  useEffect(() => {
    setLowBalanceConfirmed(false);
  }, [activeMemberId, totalAmount, paymentMode]);

  const walletCheck = {
    isWalletInsufficient,
    activeRealBalance,
    activeBonusBalance,
    remainingRealBalance,
    needsLowBalanceConfirm,
    activeStationName,
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateCounterOrderSubmit({
      activeMember,
      selectedItems,
      isWalletInsufficient,
      activeRealBalance,
      totalAmount,
      needsLowBalanceConfirm,
      lowBalanceConfirmed,
    });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const { paymentMethod, collectNow } = resolveCounterPaymentPayload(
        paymentMode,
        instantMethod
      );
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
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại tạo đơn dịch vụ"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-xl max-w-6xl w-full h-[88vh] max-h-[780px] shadow-2xl border border-slate-200 flex flex-col">
        {/* Header gọn */}
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 rounded-t-xl bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-slate-100 text-cyan-700 border border-slate-200 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2 min-w-0 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 whitespace-nowrap">
                Tạo Đơn Dịch Vụ Tại Quầy
              </h3>
              <span className="text-xs text-slate-500 truncate hidden sm:inline">
                Tạo đơn trực tiếp cho hội viên tại quán hoặc máy trạm
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            disabled={submitting}
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Thân POS 2 cột: Cột trái thực đơn 100% chiều cao, Cột phải giỏ hàng + thanh toán */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-visible"
        >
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

          <CounterCheckoutColumn
            lockedMember={lockedMember}
            activeMember={activeMember}
            selectedMember={selectedMember}
            onSelectMember={(member) => {
              setSelectedMember(member);
              setErrorMsg('');
            }}
            onClearMember={() => {
              setSelectedMember(null);
              setErrorMsg('');
            }}
            selectedItems={selectedItems}
            onUpdateQuantity={handleUpdateQuantity}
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
            walletCheck={walletCheck}
            lowBalanceConfirmed={lowBalanceConfirmed}
            onToggleLowBalanceConfirm={setLowBalanceConfirmed}
            errorMsg={errorMsg}
            totalAmount={totalAmount}
            submitting={submitting}
            onClose={onClose}
          />
        </form>
      </div>
    </div>,
    document.body
  );
}
