const createHttpError = (message, statusCode) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

// Helper ép kiểu boolean an toàn (hỗ trợ cả boolean gốc và chuỗi từ multipart/form-data)
const toBoolean = (value, defaultValue = true) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized !== 'false' && normalized !== '0';
  }
  return Boolean(value);
};

// Helper chuẩn hóa min_discount_rank từ JSON hoặc chuỗi multipart ('', 'null', '2')
const parseOptionalRankId = (value) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  if (!text || text.toLowerCase() === 'null') return null;
  const parsed = Number.parseInt(text, 10);
  return Number.isNaN(parsed) ? null : parsed;
};

// Helper kiểm tra & ép kiểu đơn giá >= 0
const parseValidPrice = (price) => {
  if (price === undefined || price === null || String(price).trim() === '') {
    throw createHttpError('Giá bán phải lớn hơn hoặc bằng 0', 400);
  }
  const parsed = Number.parseFloat(price);
  if (Number.isNaN(parsed) || parsed < 0) {
    throw createHttpError('Giá bán phải lớn hơn hoặc bằng 0', 400);
  }
  return parsed;
};

// Helper kiểm tra & ép kiểu tồn kho không âm
const parseNonNegativeStock = (stockValue, errorMessage) => {
  const stock = Number.parseInt(stockValue, 10);
  if (Number.isNaN(stock) || stock < 0) {
    throw createHttpError(errorMessage, 400);
  }
  return stock;
};

// Validate & chuẩn hóa payload tạo món TRƯỚC khi upload ảnh
const validateCreateItemPayload = ({
  name,
  price,
  stock_quantity = 0,
  is_available = true,
  track_inventory = true,
  min_discount_rank = null,
  category_id
}) => {
  const trimmedName = name ? String(name).trim() : '';
  if (!trimmedName) {
    throw createHttpError('Tên món dịch vụ không được để trống', 400);
  }

  const parsedPrice = parseValidPrice(price);
  const trackInventory = toBoolean(track_inventory, true);
  const stock = trackInventory
    ? parseNonNegativeStock(stock_quantity, 'Số lượng tồn kho không hợp lệ (phải >= 0)')
    : 0;

  const parsedCategoryId = Number.parseInt(category_id, 10);
  if (!category_id || Number.isNaN(parsedCategoryId)) {
    throw createHttpError('Vui lòng chọn danh mục cho món dịch vụ', 400);
  }

  return {
    name: trimmedName,
    price: parsedPrice,
    stock_quantity: stock,
    is_available: toBoolean(is_available, true),
    track_inventory: trackInventory,
    min_discount_rank: parseOptionalRankId(min_discount_rank),
    category_id: parsedCategoryId
  };
};

// Validate & chuẩn hóa tên món khi cập nhật
const validateUpdateItemName = async (repository, name, itemId) => {
  const trimmedName = String(name).trim();
  if (!trimmedName) {
    throw createHttpError('Tên món dịch vụ không được để trống', 400);
  }
  const existing = await repository.findItemByName(trimmedName);
  if (existing && existing.service_item_id !== Number.parseInt(itemId, 10)) {
    throw createHttpError('Tên món dịch vụ đã trùng với một món khác', 409);
  }
  return trimmedName;
};

// Validate & chuẩn hóa danh mục khi cập nhật
const validateUpdateCategoryId = async (repository, categoryId) => {
  const parsedCategoryId = Number.parseInt(categoryId, 10);
  if (Number.isNaN(parsedCategoryId)) {
    throw createHttpError('Danh mục được chọn không tồn tại', 404);
  }
  const category = await repository.findCategoryById(parsedCategoryId);
  if (!category) {
    throw createHttpError('Danh mục được chọn không tồn tại', 404);
  }
  return parsedCategoryId;
};

const applyItemPricingAndInventoryUpdates = (item, updateData) => {
  const { price, stock_quantity, min_discount_rank, track_inventory, is_available } = updateData;

  if (price !== undefined) {
    item.price = parseValidPrice(price);
  }
  if (track_inventory !== undefined) {
    item.track_inventory = toBoolean(track_inventory, true);
    if (!item.track_inventory) {
      item.stock_quantity = 0;
    }
  }
  if (stock_quantity !== undefined && item.track_inventory) {
    item.stock_quantity = parseNonNegativeStock(stock_quantity, 'Số lượng tồn kho không được âm');
  }
  if (min_discount_rank !== undefined) {
    item.min_discount_rank = parseOptionalRankId(min_discount_rank);
  }
  if (is_available !== undefined) {
    item.is_available = toBoolean(is_available, true);
  }
};

// Gắn thay đổi ảnh vào cả instance item lẫn payload truyền xuống repository
const buildUpdatedItemPayload = (item, uploadedMedia, shouldRemoveImage) => {
  const payload = { ...item.dataValues };
  if (uploadedMedia) {
    item.image_url = uploadedMedia.image_url;
    item.image_public_id = uploadedMedia.image_public_id;
    payload.image_url = uploadedMedia.image_url;
    payload.image_public_id = uploadedMedia.image_public_id;
  } else if (shouldRemoveImage) {
    item.image_url = null;
    item.image_public_id = null;
    payload.image_url = null;
    payload.image_public_id = null;
  }
  return payload;
};

const shouldCleanupOldImage = (oldPublicId, uploadedMedia, shouldRemoveImage) =>
  Boolean(oldPublicId && (uploadedMedia || shouldRemoveImage));

// Xóa ảnh trên Cloudinary an toàn (không làm fail luồng chính nếu gặp lỗi mạng)
const safeDeleteImage = async (mediaHelper, publicId) => {
  if (!publicId || typeof mediaHelper?.deleteMenuItemImage !== 'function') {
    return false;
  }
  try {
    return await mediaHelper.deleteMenuItemImage(publicId);
  } catch (error) {
    console.warn('[ServiceCatalog] Dọn ảnh trên Cloudinary thất bại:', error.message);
    return false;
  }
};

module.exports = {
  createHttpError,
  toBoolean,
  parseOptionalRankId,
  parseValidPrice,
  parseNonNegativeStock,
  validateCreateItemPayload,
  validateUpdateItemName,
  validateUpdateCategoryId,
  applyItemPricingAndInventoryUpdates,
  buildUpdatedItemPayload,
  shouldCleanupOldImage,
  safeDeleteImage
};