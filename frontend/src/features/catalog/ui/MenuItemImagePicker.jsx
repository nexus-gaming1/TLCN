import { useEffect, useRef, useState } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import MenuItemImage from '../../../shared/ui/MenuItemImage';
import {
  ALLOWED_MENU_IMAGE_TYPES,
  MAX_MENU_IMAGE_SIZE_BYTES,
} from '../../../shared/utils/cloudinaryImage';

function validateMenuImageFile(file) {
  if (!file) return '';
  if (!ALLOWED_MENU_IMAGE_TYPES.has(file.type)) {
    return 'Chỉ chấp nhận tệp hình ảnh định dạng JPG, PNG hoặc WebP.';
  }
  if (file.size > MAX_MENU_IMAGE_SIZE_BYTES) {
    return 'Kích thước ảnh vượt quá giới hạn tối đa 5MB.';
  }
  return '';
}

export default function MenuItemImagePicker({
  existingImageUrl = null,
  selectedFile = null,
  removeImage = false,
  errorMessage = '',
  disabled = false,
  onSelectFile,
  onRemoveImage,
  onError,
  label = 'Hình Ảnh Món Dịch Vụ',
  hintText = '(Tùy chọn, JPG/PNG/WebP ≤ 5MB)',
  inputId = 'catalog-item-image-input',
  previewAlt = 'Xem trước hình ảnh món dịch vụ',
  aspectClassName = 'aspect-[4/3]',
  previewWidth = 480,
  previewHeight = 360,
  previewMaxWidthClass = 'max-w-[240px]',
  fallbackIcon = null,
}) {
  const fileInputRef = useRef(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');

  useEffect(() => {
    if (!selectedFile) {
      setLocalPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setLocalPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const activePreviewUrl = localPreviewUrl || (removeImage ? '' : existingImageUrl || '');
  const hasImage = Boolean(activePreviewUrl);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    if (!file) return;

    const validationError = validateMenuImageFile(file);
    if (validationError) {
      onError(validationError);
      return;
    }
    onError('');
    onSelectFile(file);
  };

  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block font-bold text-slate-700 text-xs">
        {label} <span className="text-slate-400 font-normal">{hintText}</span>
      </label>

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className={`w-full ${previewMaxWidthClass} shrink-0`}>
          <MenuItemImage
            src={activePreviewUrl}
            alt={previewAlt}
            width={previewWidth}
            height={previewHeight}
            aspectClassName={aspectClassName}
            className="rounded-lg border border-slate-200"
            fallbackIcon={fallbackIcon}
          />
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
            <span>{hasImage ? 'Đổi ảnh' : 'Chọn ảnh'}</span>
          </button>

          {hasImage && (
            <button
              type="button"
              disabled={disabled}
              onClick={onRemoveImage}
              className="px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Gỡ ảnh</span>
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <p className="text-xs font-semibold text-rose-700">{errorMessage}</p>
      )}
    </div>
  );
}