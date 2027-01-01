import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Utensils, AlertCircle } from 'lucide-react';
import MenuItemImagePicker from './MenuItemImagePicker';

function validateItemForm({ name, categoryId, price, imageError }) {
  if (imageError) return imageError;
  if (!name.trim()) return 'Vui lòng nhập tên sản phẩm';
  if (!categoryId) return 'Vui lòng chọn danh mục sản phẩm';
  const parsedPrice = Number.parseFloat(price);
  if (price === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
    return 'Vui lòng nhập đơn giá hợp lệ (>= 0)';
  }
  return '';
}

function buildItemSubmitPayload({
  name,
  categoryId,
  price,
  trackInventory,
  stockQuantity,
  isAvailable,
  minDiscountRank,
  selectedFile,
  removeImage,
}) {
  const parsedStock = trackInventory ? Math.max(0, Number.parseInt(stockQuantity, 10) || 0) : 0;
  const parsedCategoryId = Number.parseInt(categoryId, 10);
  const parsedPrice = Number.parseFloat(price);

  if (selectedFile || removeImage) {
    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('category_id', String(parsedCategoryId));
    formData.append('price', String(parsedPrice));
    formData.append('track_inventory', String(Boolean(trackInventory)));
    formData.append('stock_quantity', String(trackInventory ? parsedStock : 0));
    formData.append('is_available', String(Boolean(isAvailable)));
    formData.append('min_discount_rank', minDiscountRank ? String(minDiscountRank) : '');
    if (selectedFile) {
      formData.append('image', selectedFile);
    } else {
      formData.append('remove_image', 'true');
    }
    return formData;
  }

  return {
    name: name.trim(),
    category_id: parsedCategoryId,
    price: parsedPrice,
    track_inventory: trackInventory,
    stock_quantity: parsedStock,
    is_available: isAvailable,
  };
}

function useEscapeCloseItemModal(isOpen, submitting, onClose) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);
}

export default function CreateItemModal({
  isOpen,
  onClose,
  item,
  categories = [],
  defaultCategoryId = '',
  onSubmit,
}) {
  const isEdit = Boolean(item);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState(10);
  const [trackInventory, setTrackInventory] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [selectedFile, setSelectedFile] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setErrorMsg('');
    setImageError('');
    setSelectedFile(null);
    setRemoveImage(false);
    setSubmitting(false);

    if (item) {
      const tracked = item.track_inventory === undefined ? true : Boolean(item.track_inventory);
      const initialStock = item.stock_quantity === undefined ? 10 : item.stock_quantity;
      setName(item.name || '');
      setCategoryId(item.category_id || '');
      setPrice(item.price ?? '');
      setTrackInventory(tracked);
      setStockQuantity(tracked ? initialStock : 0);
      setIsAvailable(item.is_available === undefined ? true : Boolean(item.is_available));
      return;
    }

    setName('');
    setCategoryId(defaultCategoryId || (categories.length > 0 ? categories[0].category_id : ''));
    setPrice('');
    setTrackInventory(true);
    setStockQuantity(10);
    setIsAvailable(true);
  }, [item, isOpen, defaultCategoryId, categories]);

  useEscapeCloseItemModal(isOpen, submitting, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const validationError = validateItemForm({ name, categoryId, price, imageError });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const payload = buildItemSubmitPayload({
      name,
      categoryId,
      price,
      trackInventory,
      stockQuantity,
      isAvailable,
      minDiscountRank: item?.min_discount_rank ?? null,
      selectedFile,
      removeImage,
    });

    setSubmitting(true);
    try {
      if (onSubmit) {
        await onSubmit(payload, item?.service_item_id);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err.message || 'Lỗi khi lưu sản phẩm');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectFile = (file) => {
    setSelectedFile(file);
    setRemoveImage(false);
    setImageError('');
    setErrorMsg('');
  };

  const handleRemoveImage = () => {
    setSelectedFile(null);
    setRemoveImage(Boolean(item?.image_url));
    setImageError('');
    setErrorMsg('');
  };

  const submitLabel = isEdit ? 'Lưu Thay Đổi' : '+ Thêm Món Dịch Vụ';

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in duration-150 max-h-[90vh] overflow-y-auto">
        {/* 1. Header của Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-600 flex items-center justify-center font-bold shrink-0">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900">
                {isEdit ? 'Chỉnh Sửa Món Dịch Vụ' : 'Thêm Món Dịch Vụ Mới'}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {isEdit
                  ? 'Cập nhật thông tin hình ảnh, giá bán và tồn kho'
                  : 'Tạo sản phẩm mới cho danh mục bán hàng'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            disabled={submitting}
            title="Đóng (Esc)"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Thông báo lỗi inline */}
        {errorMsg && (
          <div className="mt-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 3. Nội dung Form */}
        <form onSubmit={handleSubmit} className="py-4 space-y-4 text-xs">
          {/* Hình ảnh sản phẩm */}
          <MenuItemImagePicker
            existingImageUrl={item?.image_url || null}
            selectedFile={selectedFile}
            removeImage={removeImage}
            errorMessage={imageError}
            disabled={submitting}
            onSelectFile={handleSelectFile}
            onRemoveImage={handleRemoveImage}
            onError={setImageError}
          />

          {/* Ô nhập Tên món */}
          <div>
            <label htmlFor="catalog-item-name" className="block font-bold text-slate-700 mb-1">
              Tên Món Dịch Vụ / F&amp;B *
            </label>
            <input
              id="catalog-item-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Mì Tôm Trứng Bò Băm, Sting Dâu 330ml..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          {/* Ô chọn Danh mục */}
          <div>
            <label htmlFor="catalog-item-category" className="block font-bold text-slate-700 mb-1">
              Danh Mục Dịch Vụ *
            </label>
            <select
              id="catalog-item-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30"
            >
              <option value="">-- Chọn danh mục --</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Công tắc phân loại Hàng đóng gói vs Món chế biến */}
          <div className="flex items-center justify-between bg-sky-50/70 p-3 rounded-lg border border-sky-200/80">
            <div className="pr-3">
              <span className="block font-bold text-slate-800 text-xs">
                Quản lý số lượng tồn kho
              </span>
              <span className="block text-xs text-slate-500">
                Bật cho hàng đóng gói (nước chai, snack). Tắt cho món bếp chế biến (mì, cơm, trà
                pha).
              </span>
            </div>
            <label
              htmlFor="catalog-item-track-inventory"
              className="relative inline-flex items-center cursor-pointer shrink-0"
            >
              <span className="sr-only">Quản lý số lượng tồn kho</span>
              <input
                id="catalog-item-track-inventory"
                type="checkbox"
                checked={trackInventory}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setTrackInventory(checked);
                  if (!checked) {
                    setStockQuantity(0);
                  } else if ((Number.parseInt(stockQuantity, 10) || 0) <= 0) {
                    setStockQuantity(10);
                  }
                }}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600 shadow-2xs"></div>
            </label>
          </div>

          {/* Đơn giá & Tồn kho */}
          <div className={trackInventory ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1'}>
            <div>
              <label htmlFor="catalog-item-price" className="block font-bold text-slate-700 mb-1">
                Đơn Giá (VNĐ) *
              </label>
              <input
                id="catalog-item-price"
                type="number"
                min="0"
                step="500"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="VD: 25000"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums font-bold text-sky-800 outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
            {trackInventory && (
              <div>
                <label htmlFor="catalog-item-stock" className="block font-bold text-slate-700 mb-1">
                  {isEdit ? 'Số Lượng Tồn Kho' : 'Tồn Kho Ban Đầu'}
                </label>
                <input
                  id="catalog-item-stock"
                  type="number"
                  min="0"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg tabular-nums font-bold text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30"
                />
              </div>
            )}
          </div>

          {/* 4. Công tắc Trạng Thái Phục Vụ */}
          <div className="pt-1 flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div>
              <span className="block font-bold text-slate-800 text-xs">Trạng Thái Phục Vụ</span>
              <span className="block text-xs text-slate-500">
                Sẵn sàng hiển thị để khách hàng đặt mua
              </span>
            </div>
            <label
              htmlFor="catalog-item-is-available"
              className="relative inline-flex items-center cursor-pointer shrink-0"
            >
              <span className="sr-only">Trạng thái phục vụ</span>
              <input
                id="catalog-item-is-available"
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600 shadow-2xs"></div>
            </label>
          </div>

          {/* 5. Footer */}
          <div className="border-t border-slate-100 pt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg text-xs transition cursor-pointer disabled:opacity-50"
            >
              Hủy Bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-lg text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Đang lưu...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
