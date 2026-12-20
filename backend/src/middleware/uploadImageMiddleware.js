const path = require('path');
const multer = require('multer');
const { ValidationError } = require('../utils/errors');

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function imageFileFilter(_req, file, cb) {
  const mime = String(file?.mimetype || '').toLowerCase();
  const ext = path.extname(String(file?.originalname || '')).toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) || !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return cb(new ValidationError('Chỉ chấp nhận tệp hình ảnh định dạng JPG, PNG hoặc WebP'));
  }
  return cb(null, true);
}

const uploadSingleMenuImage = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1
  },
  fileFilter: imageFileFilter
}).single('image');

function normalizeMulterUploadError(err) {
  if (err instanceof ValidationError) {
    return err;
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return new ValidationError('Kích thước ảnh vượt quá giới hạn tối đa 5MB');
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return new ValidationError('Chỉ được tải lên tối đa 1 tệp hình ảnh cho mỗi món');
    }
    return new ValidationError('Tệp hình ảnh tải lên không hợp lệ');
  }
  return err;
}

function optionalMenuItemImageUpload(req, res, next) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }

  return uploadSingleMenuImage(req, res, (err) => {
    if (err) {
      return next(normalizeMulterUploadError(err));
    }
    return next();
  });
}

module.exports = {
  MAX_IMAGE_SIZE_BYTES,
  optionalMenuItemImageUpload
};