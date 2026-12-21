const { v2: cloudinary } = require('cloudinary');
const { AppError, ValidationError } = require('../utils/errors');

const DEFAULT_MENU_FOLDER = 'nexus-cyber/menu-items';
const DEFAULT_GAME_FOLDER = 'nexus-cyber/games';

function resolveUploadFolder(customFolder, envKey, defaultFolder) {
  const candidate = customFolder || process.env[envKey] || defaultFolder;
  const trimmed = String(candidate).trim();
  return trimmed || defaultFolder;
}

function getCloudinaryCredentials() {
  return {
    cloudName: String(process.env.CLOUDINARY_CLOUD_NAME || '').trim(),
    apiKey: String(process.env.CLOUDINARY_API_KEY || '').trim(),
    apiSecret: String(process.env.CLOUDINARY_API_SECRET || '').trim(),
    folder: resolveUploadFolder(null, 'CLOUDINARY_FOLDER', DEFAULT_MENU_FOLDER)
  };
}

function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

function configureCloudinary() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    return false;
  }
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
  return true;
}

function isJpegBuffer(buf) {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function isPngBuffer(buf) {
  return (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

function isWebpBuffer(buf) {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function isValidImageMagicBytes(fileBuffer) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length < 3) {
    return false;
  }
  return isJpegBuffer(fileBuffer) || isPngBuffer(fileBuffer) || isWebpBuffer(fileBuffer);
}

async function uploadImage(fileBuffer, folder = DEFAULT_MENU_FOLDER) {
  if (!configureCloudinary()) {
    throw new AppError(
      'Dịch vụ lưu trữ hình ảnh (Cloudinary) chưa được cấu hình trên máy chủ',
      503,
      'MEDIA_NOT_CONFIGURED'
    );
  }

  if (!isValidImageMagicBytes(fileBuffer)) {
    throw new ValidationError(
      'Nội dung tệp hình ảnh không hợp lệ (chỉ chấp nhận JPEG, PNG hoặc WebP)'
    );
  }

  const targetFolder = String(folder || DEFAULT_MENU_FOLDER).trim() || DEFAULT_MENU_FOLDER;

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        asset_folder: targetFolder,
        use_asset_folder_as_public_id_prefix: true,
        resource_type: 'image',
        unique_filename: true,
        overwrite: false
      },
      (error, result) => {
        if (error || !result?.secure_url || !result?.public_id) {
          console.warn(
            '[Cloudinary] Upload thất bại:',
            error?.message || 'Thiếu secure_url/public_id'
          );
          reject(
            new AppError(
              'Không thể tải hình ảnh lên Cloudinary. Vui lòng thử lại sau.',
              502,
              'MEDIA_UPLOAD_FAILED'
            )
          );
          return;
        }
        resolve({
          image_url: result.secure_url,
          image_public_id: result.public_id
        });
      }
    );

    uploadStream.end(fileBuffer);
  });
}

async function deleteImage(publicId) {
  if (!publicId || !configureCloudinary()) {
    return false;
  }
  try {
    await cloudinary.uploader.destroy(String(publicId), { resource_type: 'image' });
    return true;
  } catch (error) {
    console.warn('[Cloudinary] Không thể xóa ảnh cũ trên Cloudinary:', error.message);
    return false;
  }
}

function uploadMenuItemImage(fileBuffer) {
  const folder = resolveUploadFolder(null, 'CLOUDINARY_FOLDER', DEFAULT_MENU_FOLDER);
  return uploadImage(fileBuffer, folder);
}

function deleteMenuItemImage(publicId) {
  return deleteImage(publicId);
}

function uploadGameCoverImage(fileBuffer) {
  const folder = resolveUploadFolder(null, 'CLOUDINARY_GAME_FOLDER', DEFAULT_GAME_FOLDER);
  return uploadImage(fileBuffer, folder);
}

function deleteGameCoverImage(publicId) {
  return deleteImage(publicId);
}

module.exports = {
  isCloudinaryConfigured,
  configureCloudinary,
  isValidImageMagicBytes,
  uploadImage,
  deleteImage,
  uploadMenuItemImage,
  deleteMenuItemImage,
  uploadGameCoverImage,
  deleteGameCoverImage
};