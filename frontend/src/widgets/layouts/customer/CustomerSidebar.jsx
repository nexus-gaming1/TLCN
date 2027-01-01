import { useNavigate, useLocation } from 'react-router-dom';
import { User, Receipt, Gamepad2, Radio, Clock, UtensilsCrossed, X } from 'lucide-react';

/**
 * CustomerSidebar Widget
 * Located at: widgets/layouts/customer/CustomerSidebar.jsx
 * Light-themed navigation sidebar with responsive mobile drawer (< lg).
 */
export default function CustomerSidebar({ activeTab, onTabChange, isOpen = false, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();

  const navItems = [
    { id: 'profile', label: 'Hồ sơ cá nhân', icon: User, path: '/customer/profile' },
    { id: 'wallet-history', label: 'Lịch sử ví', icon: Receipt, path: '/customer/wallet-history' },
    { id: 'orders', label: 'Đặt đơn hàng', icon: UtensilsCrossed, path: '/customer/orders' },
    { id: 'games', label: 'Kho Game', icon: Gamepad2, path: '/customer/games' },
    { id: 'combos', label: 'Gói Combo Time', icon: Clock, path: '/customer/combos' },
    { id: 'remote-rental', label: 'Thuê máy từ xa', icon: Radio, path: '/customer/remote-rental' },
  ];

  const handleNavClick = (item) => {
    if (onTabChange) onTabChange(item.id);
    if (item.path && location.pathname !== item.path) {
      void navigate(item.path);
    }
    onClose?.();
  };

  const handleBrandClick = () => {
    void navigate('/customer');
    onClose?.();
  };

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Đóng menu điều hướng"
          onClick={onClose}
          className="fixed inset-0 z-[45] bg-slate-900/40 backdrop-blur-xs lg:hidden border-0 p-0 cursor-default"
        />
      )}

      <aside
        className={`fixed left-0 top-0 bottom-0 h-full w-[17.5rem] bg-[#F8FAFC] border-r border-slate-200/80 z-50 flex flex-col justify-between py-6 px-4 text-slate-800 shadow-xs transition-transform duration-200 ease-in-out ${
          isOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex flex-col gap-6 overflow-y-auto">
          {/* Brand Logo & Mobile Close */}
          <div className="flex items-center justify-between gap-2 px-2">
            <button
              type="button"
              onClick={handleBrandClick}
              className="flex items-center gap-3 cursor-pointer hover:opacity-90 transition-opacity text-left bg-transparent border-0 p-0"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-600 via-sky-500 to-blue-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 shrink-0">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-extrabold text-base text-slate-900 uppercase tracking-wider font-sans">
                  NEXUS
                </span>
                <span className="text-[11px] font-bold text-cyan-600 uppercase tracking-widest">
                  Cloud Gaming
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
              aria-label="Đóng menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab ? activeTab === item.id : location.pathname === item.path;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className={`flex items-center gap-3.5 px-4 py-2.5 rounded-xl transition-all duration-200 text-left font-semibold text-sm cursor-pointer ${
                    isActive
                      ? 'bg-cyan-500/10 text-cyan-700 font-bold border-l-4 border-cyan-500 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border-l-4 border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${isActive ? 'text-cyan-600' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
}
