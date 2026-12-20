const { ValidationError, ConflictError } = require('../utils/errors');

function parseBooleanField(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized !== 'false' && normalized !== '0';
  }
  return Boolean(value);
}

function parseComputerIdsField(rawValue) {
  if (rawValue === undefined) return undefined;
  if (Array.isArray(rawValue)) return rawValue;
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) {
        throw new ValidationError('Danh sách máy tính liên kết phải là mảng hợp lệ');
      }
      return parsed;
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      throw new ValidationError('Danh sách máy tính liên kết không đúng định dạng JSON');
    }
  }
  return undefined;
}

function normalizeOptionalString(rawValue) {
  if (rawValue === undefined) return undefined;
  if (rawValue === null) return null;
  const trimmed = String(rawValue).trim();
  return trimmed || null;
}

function parsePositiveIntId(rawValue) {
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function validateCreateGamePayload(data = {}) {
  const {
    name,
    category_id,
    cover_image_url,
    executable_path,
    is_remote_supported,
    is_available,
    computer_ids
  } = data || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    throw new ValidationError('Tên game không được để trống');
  }

  const parsedCategoryId = parsePositiveIntId(category_id);
  if (!parsedCategoryId) {
    throw new ValidationError('Vui lòng chọn thể loại cho game');
  }

  return {
    name: name.trim(),
    category_id: parsedCategoryId,
    cover_image_url: normalizeOptionalString(cover_image_url) ?? null,
    executable_path: normalizeOptionalString(executable_path) ?? null,
    is_remote_supported: parseBooleanField(is_remote_supported, false),
    is_available: parseBooleanField(is_available, true),
    computer_ids: parseComputerIdsField(computer_ids)
  };
}

async function validateUpdateGameFields(repository, categoryService, parsedId, data = {}) {
  const { name, category_id, computer_ids } = data || {};

  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      throw new ValidationError('Tên game không được để trống');
    }
    const existingGame = await repository.findByName(name.trim());
    if (existingGame && existingGame.game_id !== parsedId) {
      throw new ConflictError(`Game với tên "${name.trim()}" đã tồn tại`);
    }
  }

  if (category_id !== undefined) {
    const parsedCategoryId = parsePositiveIntId(category_id);
    if (!parsedCategoryId) {
      throw new ValidationError('Thể loại game không hợp lệ');
    }
    await categoryService.getCategoryById(parsedCategoryId);
  }

  return parseComputerIdsField(computer_ids);
}

function resolveUpdateCoverFields({ existingGame, rawCoverUrl, uploadedMedia, shouldRemoveCover }) {
  const oldPublicId = existingGame.cover_image_public_id || null;

  if (uploadedMedia) {
    return {
      coverFields: {
        cover_image_url: uploadedMedia.image_url,
        cover_image_public_id: uploadedMedia.image_public_id
      },
      shouldCleanupOld: Boolean(oldPublicId)
    };
  }

  if (shouldRemoveCover) {
    return {
      coverFields: {
        cover_image_url: null,
        cover_image_public_id: null
      },
      shouldCleanupOld: Boolean(oldPublicId)
    };
  }

  if (rawCoverUrl !== undefined) {
    const normalizedUrl = normalizeOptionalString(rawCoverUrl);
    const isUrlChanged = normalizedUrl !== (existingGame.cover_image_url || null);
    return {
      coverFields: isUrlChanged
        ? { cover_image_url: normalizedUrl, cover_image_public_id: null }
        : { cover_image_url: normalizedUrl },
      shouldCleanupOld: Boolean(oldPublicId && isUrlChanged)
    };
  }

  return { coverFields: {}, shouldCleanupOld: false };
}

function buildUpdateGamePayload(data, existingGame, uploadedMedia, shouldRemoveCover) {
  const { name, category_id, cover_image_url, executable_path, is_remote_supported, is_available } =
    data || {};

  const { coverFields, shouldCleanupOld } = resolveUpdateCoverFields({
    existingGame,
    rawCoverUrl: cover_image_url,
    uploadedMedia,
    shouldRemoveCover
  });

  const updatePayload = { ...coverFields };
  if (name !== undefined) updatePayload.name = name.trim();
  if (category_id !== undefined) updatePayload.category_id = Number(category_id);
  if (executable_path !== undefined) updatePayload.executable_path = normalizeOptionalString(executable_path);
  if (is_remote_supported !== undefined) {
    updatePayload.is_remote_supported = parseBooleanField(is_remote_supported, false);
  }
  if (is_available !== undefined) {
    updatePayload.is_available = parseBooleanField(is_available, true);
  }

  return { updatePayload, shouldCleanupOld };
}

async function safeDeleteGameCover(mediaHelper, publicId) {
  if (!publicId || typeof mediaHelper?.deleteGameCoverImage !== 'function') {
    return false;
  }
  try {
    return await mediaHelper.deleteGameCoverImage(publicId);
  } catch (error) {
    console.warn('[GameService] Dọn ảnh bìa trên Cloudinary thất bại:', error.message);
    return false;
  }
}

module.exports = {
  parseBooleanField,
  parseComputerIdsField,
  normalizeOptionalString,
  validateCreateGamePayload,
  validateUpdateGameFields,
  resolveUpdateCoverFields,
  buildUpdateGamePayload,
  safeDeleteGameCover
};