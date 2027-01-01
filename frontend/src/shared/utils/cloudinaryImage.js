const CLOUDINARY_HOST_PREFIX = 'https://res.cloudinary.com/';
const UPLOAD_SEGMENT = '/upload/';
const TRANSFORM_MARKERS = ['f_auto', 'q_auto', 'c_fill', 'w_'];

export const MAX_MENU_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_MENU_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function hasExistingTransform(afterUploadSegment) {
  const firstSlashIdx = afterUploadSegment.indexOf('/');
  const firstSegment =
    firstSlashIdx === -1 ? afterUploadSegment : afterUploadSegment.slice(0, firstSlashIdx);
  return TRANSFORM_MARKERS.some((marker) => firstSegment.includes(marker));
}

export function getOptimizedMenuImageUrl(url, width = 480, height = 360) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed.startsWith(CLOUDINARY_HOST_PREFIX)) return trimmed;

  const uploadIdx = trimmed.indexOf(UPLOAD_SEGMENT);
  if (uploadIdx === -1) return trimmed;

  const insertPos = uploadIdx + UPLOAD_SEGMENT.length;
  const before = trimmed.slice(0, insertPos);
  const after = trimmed.slice(insertPos);
  if (!after || hasExistingTransform(after)) return trimmed;

  return `${before}f_auto,q_auto,c_fill,w_${width},h_${height}/${after}`;
}
