export const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'AVAILABLE', label: 'Đang bán' },
  { value: 'OUT_OF_STOCK', label: 'Hết hàng' },
  { value: 'PAUSED', label: 'Tạm ngưng' },
];

export function isTrackedInventory(item) {
  if (item?.track_inventory === undefined || item?.track_inventory === null) {
    return true;
  }
  return Boolean(item.track_inventory);
}

export function parseStockQuantity(item) {
  const parsed = Number.parseInt(item?.stock_quantity ?? 0, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatItemPrice(price) {
  const parsed = Number.parseFloat(price ?? 0);
  const safeValue = Number.isNaN(parsed) ? 0 : parsed;
  return safeValue.toLocaleString('vi-VN');
}

export function resolveItemStatus(item) {
  const isAvailable = Boolean(item?.is_available);
  const trackInventory = isTrackedInventory(item);
  const stockQuantity = parseStockQuantity(item);

  if (!isAvailable) {
    return {
      code: 'PAUSED',
      label: 'Tạm ngưng',
      badgeClass: 'bg-slate-800/90 text-white',
      dimImage: true,
    };
  }

  if (trackInventory && stockQuantity <= 0) {
    return {
      code: 'OUT_OF_STOCK',
      label: 'Hết hàng',
      badgeClass: 'bg-rose-600/95 text-white',
      dimImage: true,
    };
  }

  return {
    code: 'AVAILABLE',
    label: 'Đang bán',
    badgeClass: 'bg-emerald-600/95 text-white',
    dimImage: false,
  };
}

export function matchesStatusFilter(item, statusFilter) {
  if (statusFilter === 'ALL') return true;
  return resolveItemStatus(item).code === statusFilter;
}
