import { useState } from 'react';
import { Utensils, Edit, Trash2, Plus, Package, Filter } from 'lucide-react';
import { STATUS_FILTER_OPTIONS, matchesStatusFilter } from './catalogItemHelpers';
import CatalogMenuCard from './CatalogMenuCard';

function CatalogFilterBar({
  categories,
  activeCategoryId,
  onSelectCategory,
  statusFilter,
  onSelectStatus,
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs p-3.5 flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 mr-1">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span>Danh mục:</span>
        </span>

        <button
          type="button"
          onClick={() => onSelectCategory('ALL')}
          className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
            activeCategoryId === 'ALL'
              ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
          }`}
        >
          Tất cả
        </button>

        {categories.map((cat) => {
          const catId = String(cat.category_id);
          const isSelected = activeCategoryId === catId;
          return (
            <button
              key={cat.category_id}
              type="button"
              onClick={() => onSelectCategory(catId)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-sky-600 text-white border-sky-600 shadow-2xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 flex-wrap pt-2.5 border-t border-slate-100">
        <span className="text-xs font-bold text-slate-500 mr-1">Trạng thái:</span>

        {STATUS_FILTER_OPTIONS.map((opt) => {
          const isSelected = statusFilter === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onSelectStatus(opt.value)}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-cyan-700 text-white border-cyan-700 shadow-2xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CategoryGroupHeader({
  category,
  itemCount,
  readOnly,
  onAddNewItemToCategory,
  onEditCategory,
  onDeleteCategory,
}) {
  return (
    <div className="bg-slate-50/90 px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-200/80">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
          <Utensils className="w-4 h-4" />
        </div>
        <h3 className="font-extrabold text-sm text-slate-900 tracking-tight truncate">
          {category.name}
        </h3>
        <span className="font-mono text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full shrink-0">
          {itemCount} món
        </span>
      </div>

      {!readOnly && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onAddNewItemToCategory?.(category.category_id)}
            className="px-2.5 py-1.5 bg-white hover:bg-sky-50 text-sky-700 font-bold text-xs rounded-lg border border-sky-200/80 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm món</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void onEditCategory?.(category);
            }}
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-50 flex items-center justify-center transition-colors border border-transparent hover:border-sky-200 cursor-pointer"
            title="Đổi tên danh mục"
            aria-label={`Đổi tên danh mục ${category.name}`}
          >
            <Edit className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              void onDeleteCategory?.(category.category_id);
            }}
            className="w-8 h-8 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors border border-transparent hover:border-rose-200 cursor-pointer"
            title="Xóa danh mục"
            aria-label={`Xóa danh mục ${category.name}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function CategoryGroupSection({
  category,
  items,
  readOnly,
  onAddNewItemToCategory,
  onEditCategory,
  onDeleteCategory,
  onEditItem,
  onDeleteItem,
  onAdjustStock,
  onToggleAvailable,
}) {
  return (
    <section className="w-full bg-white rounded-xl shadow-xs border border-slate-200/90 overflow-hidden">
      <CategoryGroupHeader
        category={category}
        itemCount={items.length}
        readOnly={readOnly}
        onAddNewItemToCategory={onAddNewItemToCategory}
        onEditCategory={onEditCategory}
        onDeleteCategory={onDeleteCategory}
      />

      <div className="p-3.5">
        {items.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-xs font-medium">
            Danh mục này chưa có món dịch vụ nào.
            {!readOnly && (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => onAddNewItemToCategory?.(category.category_id)}
                  className="text-sky-600 font-bold underline hover:text-sky-700 cursor-pointer"
                >
                  Thêm món ngay
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3">
            {items.map((item) => (
              <CatalogMenuCard
                key={item.service_item_id}
                item={item}
                readOnly={readOnly}
                onAdjustStock={onAdjustStock}
                onToggleAvailable={onToggleAvailable}
                onEditItem={onEditItem}
                onDeleteItem={onDeleteItem}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default function CatalogTable({
  categories = [],
  readOnly = false,
  onEditCategory,
  onDeleteCategory,
  onEditItem,
  onDeleteItem,
  onAdjustStock,
  onToggleAvailable,
  onAddNewItemToCategory,
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  if (!categories || categories.length === 0) {
    return (
      <div className="w-full bg-white rounded-xl shadow-xs border border-slate-200/90 py-16 text-center text-slate-500">
        <Package className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-bold text-slate-700">
          Chưa có danh mục dịch vụ nào trong hệ thống
        </p>
        {!readOnly && (
          <p className="text-xs text-slate-400 mt-1">
            Vui lòng bấm nút &ldquo;+ Thêm Danh Mục&rdquo; để khởi tạo danh mục dịch vụ đầu tiên
          </p>
        )}
      </div>
    );
  }

  const isSelectedCategoryValid =
    selectedCategoryId === 'ALL' ||
    categories.some((cat) => String(cat.category_id) === selectedCategoryId);
  const activeCategoryId = isSelectedCategoryValid ? selectedCategoryId : 'ALL';

  const visibleGroups = categories
    .filter((cat) => activeCategoryId === 'ALL' || String(cat.category_id) === activeCategoryId)
    .map((cat) => ({
      category: cat,
      items: (cat.ServiceItems || []).filter((item) => matchesStatusFilter(item, statusFilter)),
    }))
    .filter((group) => statusFilter === 'ALL' || group.items.length > 0);

  return (
    <div className="w-full flex flex-col gap-4">
      <CatalogFilterBar
        categories={categories}
        activeCategoryId={activeCategoryId}
        onSelectCategory={setSelectedCategoryId}
        statusFilter={statusFilter}
        onSelectStatus={setStatusFilter}
      />

      {visibleGroups.length === 0 ? (
        <div className="w-full bg-white rounded-xl shadow-xs border border-slate-200/90 py-14 text-center text-slate-500">
          <Filter className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
          <p className="text-sm font-bold text-slate-700">
            Không có món nào khớp với bộ lọc hiện tại
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId('ALL');
              setStatusFilter('ALL');
            }}
            className="mt-3 px-3.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold transition-colors cursor-pointer"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : (
        visibleGroups.map(({ category, items }) => (
          <CategoryGroupSection
            key={category.category_id}
            category={category}
            items={items}
            readOnly={readOnly}
            onAddNewItemToCategory={onAddNewItemToCategory}
            onEditCategory={onEditCategory}
            onDeleteCategory={onDeleteCategory}
            onEditItem={onEditItem}
            onDeleteItem={onDeleteItem}
            onAdjustStock={onAdjustStock}
            onToggleAvailable={onToggleAvailable}
          />
        ))
      )}
    </div>
  );
}