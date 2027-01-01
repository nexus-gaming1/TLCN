import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, FolderPlus, AlertCircle, Loader2 } from 'lucide-react';

function normalizeCategoryName(raw) {
  if (!raw) return '';
  const trimmed = raw.replaceAll(/\s+/g, ' ').trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : '';
}

export default function CategoryFormModal({ isOpen, category = null, onClose, onSubmit }) {
  const isEdit = Boolean(category);
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setName(category?.name || '');
    setErrorMsg('');
  }, [isOpen, category]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const formatted = normalizeCategoryName(name);
    if (formatted.length < 2) {
      setErrorMsg('Tên danh mục quá ngắn, vui lòng nhập ít nhất 2 ký tự.');
      return;
    }
    if (formatted.length > 100) {
      setErrorMsg('Tên danh mục không được vượt quá 100 ký tự.');
      return;
    }
    if (isEdit && formatted === category.name) {
      onClose();
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await onSubmit(formatted, category?.category_id || null);
      onClose();
    } catch (err) {
      setErrorMsg(
        err.message || (isEdit ? 'Lỗi khi cập nhật danh mục.' : 'Lỗi khi tạo danh mục mới.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="catalog-category-modal-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại danh mục"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 id="catalog-category-modal-title" className="text-base font-bold text-slate-900">
                {isEdit ? 'Chỉnh Sửa Danh Mục' : 'Thêm Danh Mục Mới'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isEdit
                  ? `Đổi tên hiển thị cho danh mục "${category.name}"`
                  : 'Phân loại món ăn, đồ uống hoặc hàng hóa bán tại quán'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="catalog-category-name"
              className="block text-xs font-bold text-slate-700 mb-1.5"
            >
              Tên danh mục <span className="text-rose-500">*</span>
            </label>
            <input
              id="catalog-category-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="VD: Đồ Uống, Đồ Ăn, Đồ Lưu Niệm"
              maxLength={100}
              required
              disabled={submitting}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <span>{isEdit ? 'Lưu thay đổi' : 'Tạo danh mục'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
