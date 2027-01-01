import { useState, useEffect, useRef } from 'react';
import {
  X,
  Plus,
  Save,
  Gamepad2,
  FolderOpen,
  Wifi,
  AlertCircle,
  Upload,
  HardDrive,
} from 'lucide-react';
import gameService, { buildGameSubmitPayload } from '../../../shared/api/game.service';
import MenuItemImagePicker from '../../catalog/ui/MenuItemImagePicker';

function buildInitialGameForm(activeGame, categories) {
  return {
    name: activeGame?.name || '',
    category_id: activeGame?.category_id || categories[0]?.category_id || 1,
    cover_image_url: activeGame?.cover_image_url || '',
    executable_path: activeGame?.executable_path || '',
    is_remote_supported: activeGame ? Boolean(activeGame.is_remote_supported) : true,
    is_available: activeGame ? Boolean(activeGame.is_available) : true,
  };
}

function GameCategoryField({
  categoryId,
  categoryList,
  isAddingCategory,
  newCategoryName,
  isSubmittingCategory,
  onSelectCategory,
  onStartAddCategory,
  onCancelAddCategory,
  onNewCategoryNameChange,
  onCreateCategory,
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label
          htmlFor={isAddingCategory ? 'game-new-category-input' : 'game-category-select'}
          className="text-xs font-bold text-slate-800 flex items-center gap-1"
        >
          Thể Loại / Phân Khu <span className="text-red-500">*</span>
        </label>
        {!isAddingCategory ? (
          <button
            type="button"
            onClick={onStartAddCategory}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600 hover:text-sky-700 hover:underline cursor-pointer transition-colors"
            title="Tạo thêm thể loại game mới"
          >
            <Plus className="w-3 h-3" />
            <span>Thêm thể loại</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancelAddCategory}
            className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            Hủy bỏ
          </button>
        )}
      </div>

      {!isAddingCategory ? (
        <select
          id="game-category-select"
          value={categoryId}
          onChange={(e) => {
            if (e.target.value === '__NEW__') {
              onStartAddCategory();
            } else {
              onSelectCategory(Number(e.target.value));
            }
          }}
          className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30 transition-all cursor-pointer"
        >
          {categoryList.map((cat) => (
            <option key={cat.category_id} value={cat.category_id}>
              {cat.name}
            </option>
          ))}
          <option value="__NEW__" className="text-sky-600 font-bold">
            + Tạo thể loại mới...
          </option>
        </select>
      ) : (
        <div className="flex gap-1.5 animate-in fade-in duration-200">
          <input
            id="game-new-category-input"
            type="text"
            value={newCategoryName}
            onChange={(e) => onNewCategoryNameChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void onCreateCategory();
              } else if (e.key === 'Escape') {
                onCancelAddCategory();
              }
            }}
            placeholder="Tên thể loại (vd: Sinh Tồn, VR...)"
            className="flex-1 px-3 py-2 bg-white border border-sky-300 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
          <button
            type="button"
            disabled={isSubmittingCategory || !newCategoryName.trim()}
            onClick={() => {
              void onCreateCategory();
            }}
            className="px-3 py-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer whitespace-nowrap"
          >
            {isSubmittingCategory ? 'Đang tạo...' : 'Lưu'}
          </button>
          <button
            type="button"
            onClick={onCancelAddCategory}
            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            title="Đóng"
            aria-label="Đóng ô thêm thể loại mới"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function GameCoverField({
  coverUrl,
  selectedFile,
  removeCover,
  imageError,
  disabled,
  onSelectFile,
  onRemoveImage,
  onImageError,
  onCoverUrlChange,
}) {
  return (
    <div className="space-y-2.5 p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80">
      <MenuItemImagePicker
        existingImageUrl={coverUrl}
        selectedFile={selectedFile}
        removeImage={removeCover}
        errorMessage={imageError}
        disabled={disabled}
        onSelectFile={onSelectFile}
        onRemoveImage={onRemoveImage}
        onError={onImageError}
        label="Ảnh Bìa Trò Chơi (16:9)"
        hintText="(Tải lên Cloudinary JPG/PNG/WebP ≤ 5MB hoặc dán link ngoài)"
        inputId="game-cover-image-input"
        previewAlt="Xem trước ảnh bìa trò chơi 16:9"
        aspectClassName="aspect-video"
        previewWidth={640}
        previewHeight={360}
        previewMaxWidthClass="max-w-[260px]"
        fallbackIcon={<Gamepad2 aria-hidden="true" className="w-7 h-7 text-slate-400" />}
      />

      <div className="pt-1">
        <label
          htmlFor="game-cover-url-input"
          className="block text-[11px] font-semibold text-slate-500 mb-1"
        >
          Hoặc dán đường dẫn ảnh bìa từ web (https://...)
        </label>
        <input
          id="game-cover-url-input"
          type="text"
          disabled={disabled}
          value={selectedFile ? '' : coverUrl}
          onChange={(e) => onCoverUrlChange(e.target.value)}
          placeholder={
            selectedFile
              ? `Đang dùng tệp đã chọn: ${selectedFile.name}`
              : 'Dán link ảnh từ Steam, Epic hoặc web (https://...)...'
          }
          className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/30 transition-all truncate disabled:opacity-60"
        />
      </div>
    </div>
  );
}

function GameExecutableField({
  executablePath,
  disabled,
  onPathChange,
  onLocalExeSelect,
  exeFileInputRef,
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label
          htmlFor="game-executable-path-input"
          className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
        >
          <HardDrive className="w-4 h-4 text-amber-600" />
          <span>
            Đường dẫn file thực thi (.exe) <span className="text-red-500">*</span>
          </span>
        </label>
        <span className="text-[10px] text-slate-400 font-normal">Ổ Game</span>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <FolderOpen className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="game-executable-path-input"
            type="text"
            required
            disabled={disabled}
            value={executablePath}
            onChange={(e) => onPathChange(e.target.value)}
            placeholder="D:\Games\Steam\steamapps\common\game.exe"
            className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl tabular-nums text-xs text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30 transition-all truncate"
          />
        </div>

        <input
          ref={exeFileInputRef}
          type="file"
          accept=".exe,.bat,.cmd,*"
          onChange={onLocalExeSelect}
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => exeFileInputRef.current?.click()}
          className="flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs border border-slate-200 shadow-2xs transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          title="Mở thư mục máy tính để chọn file (.exe)"
        >
          <Upload className="w-4 h-4 text-sky-600" />
          <span>Chọn từ máy tính</span>
        </button>
      </div>
    </div>
  );
}

function GameModalFooter({ loading, hasUploadFile, isEditMode, disableSubmit, onClose }) {
  let submitLabel = isEditMode ? 'Lưu Thay Đổi' : 'Thêm Vào Kho';
  if (loading) {
    submitLabel = hasUploadFile ? 'Đang tải ảnh & lưu...' : 'Đang lưu...';
  }

  let submitIcon = isEditMode ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />;
  if (loading) {
    submitIcon = (
      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
    );
  }

  return (
    <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
      <button
        type="button"
        disabled={loading}
        onClick={onClose}
        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-all cursor-pointer disabled:opacity-50"
      >
        Hủy Bỏ
      </button>
      <button
        type="submit"
        disabled={disableSubmit}
        className={`px-5 py-2.5 text-white font-extrabold rounded-xl text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 ${
          isEditMode ? 'bg-amber-600 hover:bg-amber-700' : 'bg-sky-600 hover:bg-sky-700'
        }`}
      >
        {submitIcon}
        <span>{submitLabel}</span>
      </button>
    </div>
  );
}

export default function GameFormModal({
  isOpen,
  mode = 'create',
  game = null,
  initialData = null,
  onClose,
  onSubmit,
  categories = [],
  onCategoryCreated,
}) {
  const activeGame = game || initialData;
  const isEditMode = mode === 'edit' || Boolean(activeGame);
  const exeFileInputRef = useRef(null);

  const [categoryList, setCategoryList] = useState(categories);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false);

  const [formData, setFormData] = useState(() => buildInitialGameForm(activeGame, categories));
  const [selectedCoverFile, setSelectedCoverFile] = useState(null);
  const [removeCoverImage, setRemoveCoverImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const categoriesRef = useRef(categories);

  useEffect(() => {
    categoriesRef.current = categories;
    if (categories && categories.length > 0) {
      setCategoryList(categories);
    }
  }, [categories]);

  useEffect(() => {
    if (isOpen) {
      setFormData(buildInitialGameForm(activeGame, categoriesRef.current));
      setSelectedCoverFile(null);
      setRemoveCoverImage(false);
      setImageError('');
      setError(null);
      setIsAddingCategory(false);
      setNewCategoryName('');
    }
  }, [isOpen, activeGame]);

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setError(null);
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) {
      setError('Vui lòng nhập tên thể loại mới');
      return;
    }

    try {
      setIsSubmittingCategory(true);
      setError(null);
      const created = await gameService.createCategory(newCategoryName.trim());
      if (created) {
        setCategoryList((prev) =>
          prev.some((c) => c.category_id === created.category_id) ? prev : [...prev, created]
        );
        handleChange('category_id', created.category_id);
        onCategoryCreated?.(created);
        setNewCategoryName('');
        setIsAddingCategory(false);
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Không thể tạo thể loại mới');
    } finally {
      setIsSubmittingCategory(false);
    }
  };

  const handleLocalExeSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fullPath = file.path;
    if (fullPath) {
      handleChange('executable_path', fullPath);
    } else {
      const currentPath = formData.executable_path || '';
      const lastSlashIndex = Math.max(currentPath.lastIndexOf('\\'), currentPath.lastIndexOf('/'));
      const folderPrefix =
        lastSlashIndex !== -1 ? currentPath.substring(0, lastSlashIndex + 1) : 'D:\\Games\\';
      handleChange('executable_path', `${folderPrefix}${file.name}`);
    }
    e.target.value = '';
  };

  const handleSelectCoverFile = (file) => {
    setSelectedCoverFile(file);
    setRemoveCoverImage(false);
    setError(null);
  };

  const handleRemoveCover = () => {
    setSelectedCoverFile(null);
    setRemoveCoverImage(true);
    setImageError('');
    handleChange('cover_image_url', '');
  };

  const handleCoverUrlChange = (urlValue) => {
    setSelectedCoverFile(null);
    setImageError('');
    setRemoveCoverImage(!urlValue.trim() && Boolean(activeGame?.cover_image_url));
    handleChange('cover_image_url', urlValue);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!formData.name.trim()) {
      setError('Vui lòng nhập tên trò chơi');
      return;
    }
    if (!formData.category_id) {
      setError('Vui lòng chọn thể loại trò chơi');
      return;
    }
    if (imageError) {
      setError(imageError);
      return;
    }

    const payload = buildGameSubmitPayload(formData, {
      coverImageFile: selectedCoverFile,
      removeCoverImage,
    });

    setLoading(true);
    setError(null);
    try {
      if (isEditMode && activeGame?.game_id) {
        await onSubmit(payload, activeGame.game_id);
      } else {
        await onSubmit(payload);
      }
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Có lỗi xảy ra khi lưu trò chơi');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                isEditMode
                  ? 'bg-amber-50 text-amber-600 border-amber-200'
                  : 'bg-sky-50 text-sky-600 border-sky-200'
              }`}
            >
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isEditMode ? 'Chỉnh Sửa Trò Chơi' : 'Thêm Trò Chơi Mới'}
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                {isEditMode
                  ? `#GM-${String(activeGame?.game_id || 0).padStart(3, '0')} • ${activeGame?.name || ''}`
                  : 'Đăng ký game vào kho thư viện Cyber SAN 10Gbps'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Đóng hộp thoại trò chơi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form Body */}
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="p-6 space-y-5 overflow-y-auto flex-1"
        >
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2 animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* MỤC 1: TÊN GAME & THỂ LOẠI */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="game-name-input"
                className="block text-xs font-bold text-slate-800 mb-1"
              >
                Tên Trò Chơi <span className="text-red-500">*</span>
              </label>
              <input
                id="game-name-input"
                type="text"
                required
                disabled={loading}
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder="Ví dụ: Black Myth: Wukong, Valorant..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/30 transition-all"
              />
            </div>

            <GameCategoryField
              categoryId={formData.category_id}
              categoryList={categoryList}
              isAddingCategory={isAddingCategory}
              newCategoryName={newCategoryName}
              isSubmittingCategory={isSubmittingCategory}
              onSelectCategory={(catId) => handleChange('category_id', catId)}
              onStartAddCategory={() => {
                setIsAddingCategory(true);
                setNewCategoryName('');
              }}
              onCancelAddCategory={() => setIsAddingCategory(false)}
              onNewCategoryNameChange={setNewCategoryName}
              onCreateCategory={handleCreateCategory}
            />
          </div>

          {/* MỤC 2: ẢNH BÌA 16:9 (CLOUDINARY UPLOAD + LINK NGOÀI) */}
          <GameCoverField
            coverUrl={formData.cover_image_url}
            selectedFile={selectedCoverFile}
            removeCover={removeCoverImage}
            imageError={imageError}
            disabled={loading}
            onSelectFile={handleSelectCoverFile}
            onRemoveImage={handleRemoveCover}
            onImageError={setImageError}
            onCoverUrlChange={handleCoverUrlChange}
          />

          {/* MỤC 3: ĐƯỜNG DẪN THỰC THI */}
          <GameExecutableField
            executablePath={formData.executable_path}
            disabled={loading}
            onPathChange={(val) => handleChange('executable_path', val)}
            onLocalExeSelect={handleLocalExeSelect}
            exeFileInputRef={exeFileInputRef}
          />

          {/* MỤC 4: CÁC CỜ CẤU HÌNH */}
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <input
                id="game-remote-checkbox"
                type="checkbox"
                disabled={loading}
                checked={formData.is_remote_supported}
                onChange={(e) => handleChange('is_remote_supported', e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-indigo-600 cursor-pointer"
              />
              <div className="flex flex-col">
                <label
                  htmlFor="game-remote-checkbox"
                  className="text-xs font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer select-none"
                >
                  <Wifi aria-hidden="true" className="w-3.5 h-3.5 text-indigo-600" />
                  Hỗ trợ Cloud Streaming (WebRTC Remote Play 60 FPS)
                </label>
                <span className="text-[11px] text-slate-500">
                  Cho phép hội viên chơi từ xa qua trình duyệt mạng Nexus Cloud
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <input
                id="game-available-checkbox"
                type="checkbox"
                disabled={loading}
                checked={formData.is_available}
                onChange={(e) => handleChange('is_available', e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-emerald-600 cursor-pointer"
              />
              <div className="flex flex-col">
                <label
                  htmlFor="game-available-checkbox"
                  className="text-xs font-bold text-slate-800 cursor-pointer select-none"
                >
                  Kích hoạt sẵn sàng phục vụ
                </label>
                <span className="text-[11px] text-slate-500">
                  Hiển thị trò chơi trên máy khách NetClient của hội viên
                </span>
              </div>
            </div>
          </div>

          <GameModalFooter
            loading={loading}
            hasUploadFile={Boolean(selectedCoverFile)}
            isEditMode={isEditMode}
            disableSubmit={loading || Boolean(imageError)}
            onClose={onClose}
          />
        </form>
      </div>
    </div>
  );
}
