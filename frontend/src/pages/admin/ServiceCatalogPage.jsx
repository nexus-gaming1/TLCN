import { useState, useEffect, useMemo } from 'react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import PageHeader from '../../shared/ui/PageHeader';
import FloatingToast from '../../shared/ui/FloatingToast';
import { useAuth } from '../../shared/context/AuthContext';

import catalogService from '../../shared/api/catalog.service';
import CatalogTable from '../../features/catalog/ui/CatalogTable';
import CreateItemModal from '../../features/catalog/ui/CreateItemModal';
import CategoryFormModal from '../../features/catalog/ui/CategoryFormModal';
import ConfirmCatalogDeleteModal from '../../features/catalog/ui/ConfirmCatalogDeleteModal';
import ComboManagementSection from '../../features/catalog/ui/ComboManagementSection';
import {
  Package,
  Utensils,
  Plus,
  FolderPlus,
  RefreshCw,
  Clock,
  Search,
  Tag,
  Filter,
  X,
} from 'lucide-react';

export default function ServiceCatalogPage({ user, onLogout }) {
  const { role } = useAuth();
  const isReadOnly = role !== 'ADMIN';

  const [activeTab, setActiveTab] = useState('fnb'); // 'fnb' | 'combo'
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'available' | 'paused' | 'low_stock'
  const [actionError, setActionError] = useState('');

  // Modal State cho Danh mục, Món dịch vụ & Xác nhận xóa
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'category' | 'item', id, title, message }
  const [toast, setToast] = useState(null);
  const [comboRefreshKey, setComboRefreshKey] = useState(0);
  const [comboCreateKey, setComboCreateKey] = useState(0);

  const showToast = (title, message, type = 'success') => {
    setToast({ type, title, message });
  };

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Tải danh sách Danh mục & Món ăn từ CSDL
  const fetchCatalog = async () => {
    setLoading(true);
    try {
      const data = await catalogService.getCategories();
      setCategories(data || []);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu menu dịch vụ:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCatalog();
  }, []);

  const handleOpenCreateCategory = () => {
    setEditingCategory(null);
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (category) => {
    setEditingCategory(category);
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (name, categoryId) => {
    if (categoryId) {
      await catalogService.updateCategory(categoryId, { name });
      await fetchCatalog();
      showToast('Đã cập nhật danh mục', `Danh mục đã được đổi tên thành "${name}".`);
    } else {
      await catalogService.createCategory({ name });
      await fetchCatalog();
      showToast('Đã tạo danh mục mới', `Danh mục "${name}" đã được thêm vào thực đơn.`);
    }
  };

  const handleRequestDeleteCategory = (categoryId) => {
    const target = categories.find((c) => Number(c.category_id) === Number(categoryId));
    setDeleteTarget({
      kind: 'category',
      id: categoryId,
      title: 'Xóa danh mục dịch vụ',
      message: `Bạn có chắc chắn muốn xóa ${target?.name ? `danh mục "${target.name}"` : 'danh mục này'}? Thao tác này không thể hoàn tác.`,
    });
  };

  // Handler cho Món Dịch Vụ (chuyển tiếp cả FormData lẫn JSON, giữ lỗi để CreateItemModal hiển thị inline)
  const handleSaveItem = async (payload, itemId) => {
    if (itemId) {
      await catalogService.updateItem(itemId, payload);
      await fetchCatalog();
      showToast('Đã cập nhật món', 'Thông tin sản phẩm đã được lưu thành công.');
    } else {
      await catalogService.createItem(payload);
      await fetchCatalog();
      showToast('Đã thêm món mới', 'Sản phẩm mới đã được thêm vào thực đơn.');
    }
  };

  const handleRequestDeleteItem = (itemId) => {
    setDeleteTarget({
      kind: 'item',
      id: itemId,
      title: 'Xóa sản phẩm',
      message:
        'Bạn có chắc chắn muốn xóa món dịch vụ này khỏi thực đơn? Thao tác này không thể hoàn tác.',
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'category') {
      await catalogService.deleteCategory(deleteTarget.id);
      await fetchCatalog();
      showToast('Đã xóa danh mục', 'Danh mục dịch vụ đã được xóa thành công.');
    } else {
      await catalogService.deleteItem(deleteTarget.id);
      await fetchCatalog();
      showToast('Đã xóa sản phẩm', 'Món dịch vụ đã được xóa khỏi thực đơn.');
    }
  };

  const handleAdjustStock = async (itemId, delta) => {
    try {
      await catalogService.adjustItemStock(itemId, delta);
      await fetchCatalog();
    } catch (err) {
      showToast(
        'Không thể điều chỉnh tồn kho',
        err.message || 'Lỗi khi điều chỉnh tồn kho',
        'error'
      );
    }
  };

  const handleToggleAvailable = async (item) => {
    setActionError('');
    try {
      await catalogService.updateItem(item.service_item_id, {
        is_available: !item.is_available,
      });
      await fetchCatalog();
    } catch (err) {
      setActionError(
        err.response?.data?.message || err.message || 'Lỗi khi cập nhật trạng thái món'
      );
    }
  };

  // Filter tìm kiếm món theo tên, danh mục và trạng thái / tồn kho
  const filteredCategories = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const hasFilter = Boolean(keyword) || categoryFilter !== 'all' || statusFilter !== 'all';

    return categories
      .filter(
        (cat) => categoryFilter === 'all' || String(cat.category_id) === String(categoryFilter)
      )
      .map((cat) => {
        const items = (cat.ServiceItems || []).filter((item) => {
          if (keyword) {
            const nameMatch = (item.name || '').toLowerCase().includes(keyword);
            const catMatch = (cat.name || '').toLowerCase().includes(keyword);
            if (!nameMatch && !catMatch) return false;
          }

          if (statusFilter === 'available' && !item.is_available) return false;
          if (statusFilter === 'paused' && item.is_available) return false;
          if (statusFilter === 'low_stock') {
            const isTracked = item.track_inventory !== false;
            const stock = Number.parseInt(item.stock_quantity ?? 0, 10) || 0;
            if (!isTracked || stock > 5) return false;
          }

          return true;
        });
        return { ...cat, ServiceItems: items };
      })
      .filter((cat) => !hasFilter || cat.ServiceItems.length > 0);
  }, [categories, searchQuery, categoryFilter, statusFilter]);

  const hasActiveFnbFilters =
    Boolean(searchQuery.trim()) || categoryFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="bg-[#F8F9FA] font-sans text-slate-900 antialiased min-h-screen">
      {/* Shared Header */}
      <Header
        user={user}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onLogout={onLogout}
      />

      {/* Shared sidebar */}
      <Sidebar activeNav="catalog" role={role || 'ADMIN'} />

      {/* Floating Toast */}
      <FloatingToast toast={toast} onClose={() => setToast(null)} />

      {/* Vùng nội dung chính */}
      <div className="lg:pl-[240px]">
        <main className="relative pt-20 sm:pt-[88px] pb-20 min-h-screen bg-[#F8F9FA] w-full px-4 sm:px-6 lg:px-8 flex flex-col justify-between">
          <div className="flex flex-col w-full max-w-[1440px] mx-auto gap-5 sm:gap-6">
            {/* Banner tiêu đề trang */}
            <PageHeader
              icon={Package}
              title="Sản Phẩm & Combo"
              subtitle="Quản lý danh mục sản phẩm, giá bán, tồn kho và các gói Combo giờ chơi tại phòng máy"
            />

            {/* TAB SELECTOR & ACTIONS */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 pb-3 min-h-[54px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('fnb')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'fnb'
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Utensils className="w-4 h-4" />
                  <span>Sản Phẩm &amp; Hàng Hóa</span>
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-slate-200 text-slate-700">
                    {categories.reduce((acc, cat) => acc + (cat.ServiceItems?.length || 0), 0)}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('combo')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'combo'
                      ? 'bg-cyan-50 text-cyan-700 border border-cyan-200 shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>Gói Combo Time &amp; Giờ Chơi</span>
                </button>
              </div>

              {activeTab === 'fnb' ? (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => {
                      void fetchCatalog();
                    }}
                    className="bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-bold text-xs p-2.5 rounded-lg border border-slate-200 shadow-2xs transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
                    title="Tải lại dữ liệu"
                    aria-label="Tải lại danh sách sản phẩm"
                  >
                    <RefreshCw
                      className={`w-4 h-4 text-slate-500 ${loading ? 'animate-spin' : ''}`}
                    />
                  </button>

                  {!isReadOnly && (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenCreateCategory}
                        className="bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs px-4 py-2.5 rounded-lg border border-slate-200 shadow-2xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <FolderPlus className="w-4 h-4 text-cyan-600 shrink-0" />
                        <span>Thêm Danh Mục</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingItem(null);
                          setSelectedCategoryId('');
                          setIsItemModalOpen(true);
                        }}
                        className="bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-lg shadow-xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span> Thêm Món Mới</span>
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setComboRefreshKey((prev) => prev + 1)}
                    className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs p-2.5 rounded-lg border border-slate-200 shadow-2xs transition-colors cursor-pointer shrink-0"
                    title="Tải lại danh sách"
                    aria-label="Tải lại danh sách gói Combo"
                  >
                    <RefreshCw className="w-4 h-4 text-slate-500" />
                  </button>

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setComboCreateKey((prev) => prev + 1)}
                      className="bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-lg shadow-xs flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span> Tạo Gói Combo Mới</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center justify-between gap-2">
                <span>{actionError}</span>
                <button
                  type="button"
                  onClick={() => setActionError('')}
                  className="text-rose-500 hover:text-rose-800 font-black cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            )}

            {/* TAB CONTENT */}
            {activeTab === 'fnb' ? (
              <div className="space-y-4">
                {/* Tìm kiếm & Lọc nhanh Tab F&B */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                  <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm kiếm món ăn, đồ uống, danh mục..."
                        className="w-full h-[38px] pl-9 pr-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div className="h-[38px] flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white focus-within:border-cyan-500">
                      <Tag className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
                      <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        aria-label="Lọc theo danh mục dịch vụ"
                        className="h-full text-xs font-bold text-slate-700 bg-transparent border-0 outline-none focus:outline-none cursor-pointer"
                      >
                        <option value="all">Tất cả danh mục</option>
                        {categories.map((cat) => (
                          <option key={cat.category_id} value={cat.category_id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="h-[38px] flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white focus-within:border-cyan-500">
                      <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        aria-label="Lọc nhanh trạng thái món"
                        className="h-full text-xs font-bold text-slate-700 bg-transparent border-0 outline-none focus:outline-none cursor-pointer"
                      >
                        <option value="all">Tất cả trạng thái</option>
                        <option value="available">Đang mở bán</option>
                        <option value="paused">Tạm ngưng</option>
                        <option value="low_stock">Sắp hết / Hết hàng (≤ 5)</option>
                      </select>
                    </div>

                    {hasActiveFnbFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setCategoryFilter('all');
                          setStatusFilter('all');
                        }}
                        className="h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Xóa lọc</span>
                      </button>
                    )}
                  </div>
                </div>
                <CatalogTable
                  categories={filteredCategories}
                  isAdmin={!isReadOnly}
                  readOnly={isReadOnly}
                  onEditCategory={handleOpenEditCategory}
                  onDeleteCategory={handleRequestDeleteCategory}
                  onEditItem={(item) => {
                    setEditingItem(item);
                    setIsItemModalOpen(true);
                  }}
                  onDeleteItem={handleRequestDeleteItem}
                  onAdjustStock={handleAdjustStock}
                  onToggleAvailable={handleToggleAvailable}
                  onAddNewItemToCategory={(catId) => {
                    setEditingItem(null);
                    setSelectedCategoryId(catId);
                    setIsItemModalOpen(true);
                  }}
                />
              </div>
            ) : (
              <ComboManagementSection
                isAdmin={!isReadOnly}
                readOnly={isReadOnly}
                refreshTrigger={comboRefreshKey}
                createTrigger={comboCreateKey}
                hideToolbarActions
              />
            )}
          </div>

          {/* Footer */}
          <Footer />
        </main>
      </div>

      {/* Các Modal quản trị Danh mục & Món dịch vụ */}
      {!isReadOnly && (
        <>
          <CategoryFormModal
            isOpen={isCategoryModalOpen}
            category={editingCategory}
            onClose={() => {
              setIsCategoryModalOpen(false);
              setEditingCategory(null);
            }}
            onSubmit={handleSaveCategory}
          />

          <CreateItemModal
            isOpen={isItemModalOpen}
            onClose={() => {
              setIsItemModalOpen(false);
              setEditingItem(null);
            }}
            item={editingItem}
            categories={categories}
            defaultCategoryId={selectedCategoryId}
            onSubmit={handleSaveItem}
          />

          <ConfirmCatalogDeleteModal
            isOpen={Boolean(deleteTarget)}
            title={deleteTarget?.title || 'Xác nhận xóa'}
            message={deleteTarget?.message || ''}
            onClose={() => setDeleteTarget(null)}
            onConfirm={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}
