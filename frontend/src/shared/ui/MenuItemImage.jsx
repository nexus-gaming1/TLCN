import { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { getOptimizedMenuImageUrl } from '../utils/cloudinaryImage';

export default function MenuItemImage({
  src,
  alt,
  width = 480,
  height = 360,
  aspectClassName = 'aspect-[4/3]',
  className = '',
  fallbackIconClassName = 'w-5 h-5',
  fallbackIcon = null,
}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const hasValidImage = Boolean(src) && failedSrc !== src;

  return (
    <div
      className={`relative ${aspectClassName} w-full overflow-hidden bg-slate-100 flex items-center justify-center ${className}`}
    >
      {hasValidImage ? (
        <img
          src={getOptimizedMenuImageUrl(src, width, height)}
          alt={alt || 'Hình ảnh món dịch vụ'}
          loading="lazy"
          onError={() => setFailedSrc(src)}
          className="w-full h-full object-cover"
        />
      ) : (
        fallbackIcon || (
          <ImageOff
            aria-hidden="true"
            className={`text-slate-400 ${fallbackIconClassName}`}
          />
        )
      )}
    </div>
  );
}