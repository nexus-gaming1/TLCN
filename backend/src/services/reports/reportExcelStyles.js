const ALLOWED_SECTIONS = Object.freeze([
  'overview',
  'revenue',
  'items',
  'wallets',
  'operations'
]);

const CURRENCY_FMT = '#,##0 "₫"';

const EXCEL_COLORS = Object.freeze({
  BANNER: 'FF0F172A',
  PRIMARY: 'FF0284C7',
  ALERT: 'FFBE123C'
});

const THIN_CELL_BORDER = Object.freeze({
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
});

const CATEGORY_LABELS = Object.freeze({
  MEMBER_TOPUP: 'Nạp Ví hội viên',
  SERVICE_SALE: 'Bán hàng hóa và dịch vụ',
  COMBO_PURCHASE: 'Mua gói Combo',
  MEMBER_WITHDRAW: 'Trừ Ví hội viên',
  REFUND: 'Hoàn tiền sự cố',
  REFUND_REVERSAL: 'Thu hồi hủy hoàn',
  BONUS_TOPUP: 'Tặng tiền khuyến mãi',
  BONUS_WITHDRAW: 'Thu hồi tiền khuyến mãi',
  OTHER: 'Khác (dữ liệu cũ)'
});

const TRANSACTION_TYPE_LABELS = Object.freeze({
  INCOME: 'Thu',
  EXPENSE: 'Chi'
});

//  3 phương thức thanh toán chuẩn; trạng thái UNPAID hiển thị ở nhãn phụ
const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'Chuyển khoản VietQR',
  WALLET: 'Ví hội viên'
});

const SUPPORT_TYPE_LABELS = Object.freeze({
  MACHINE_SUPPORT: 'Hỗ trợ máy trạm',
  ORDER_DISPUTE: 'Khiếu nại đơn hàng',
  FEEDBACK: 'Đánh giá chất lượng'
});

const SUPPORT_STATUS_LABELS = Object.freeze({
  PENDING: 'Chờ tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  RESOLVED: 'Đã hoàn thành',
  REJECTED: 'Đã từ chối'
});

function translateLabel(labelMap, value, fallback = '—') {
  if (!value) return fallback;
  return labelMap[value] || value;
}

function formatChangeLabel(pct) {
  if (pct === null || pct === undefined) return 'Mới phát sinh / —';
  const prefix = pct > 0 ? '+' : '';
  return `${prefix}${pct}%`;
}

function parseExcelSections(sectionsParam) {
  if (!sectionsParam || !String(sectionsParam).trim()) {
    return [...ALLOWED_SECTIONS];
  }
  const tokens = String(sectionsParam)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter((item) => ALLOWED_SECTIONS.includes(item));

  const unique = [...new Set(tokens)];
  return unique.length > 0 ? unique : [...ALLOWED_SECTIONS];
}

function formatDateTimeLabelVN(rawValue) {
  if (!rawValue) return '';
  const d = rawValue instanceof Date ? rawValue : new Date(rawValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23' });
}

function applyBanner(sheet, title, periodText, mergeRange1, mergeRange2) {
  sheet.mergeCells(mergeRange1);
  const titleCell = sheet.getCell(mergeRange1.split(':')[0]);
  titleCell.value = 'HỆ THỐNG QUẢN LÝ PHÒNG MÁY NEXUS CLOUD CYBER OS';
  titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.BANNER } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(mergeRange2);
  const subCell = sheet.getCell(mergeRange2.split(':')[0]);
  subCell.value = title;
  subCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(2).height = 22;

  sheet.getCell('A3').value = `Kỳ báo cáo: ${periodText}`;
  sheet.getCell('A3').font = { bold: true, size: 10, color: { argb: 'FF334155' } };
  sheet.getCell('A4').value = `Thời gian xuất: ${formatDateTimeLabelVN(new Date())}`;
  sheet.getCell('A4').font = { italic: true, size: 10, color: { argb: 'FF64748B' } };
}

function styleHeaderRow(row, fillArgb) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'medium' },
      right: { style: 'thin' }
    };
  });
}

function styleDataRow(row, currencyCols = [], centerCols = []) {
  row.height = 20;
  row.eachCell((cell, colNumber) => {
    cell.border = THIN_CELL_BORDER;
    if (currencyCols.includes(colNumber)) {
      cell.numFmt = CURRENCY_FMT;
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (centerCols.includes(colNumber)) {
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  });
}

function writeKpiRows(sheet, startRow, items) {
  items.forEach((item, index) => {
    const row = sheet.getRow(startRow + index);
    row.getCell(2).value = item.label;
    row.getCell(2).font = { bold: true };
    row.getCell(3).value = item.value;
    if (item.isCurrency !== false) {
      row.getCell(3).numFmt = CURRENCY_FMT;
    }
    row.getCell(3).font = { bold: true, color: { argb: item.color || 'FF0F172A' } };
  });
}

function formatSupportDetailText(req) {
  const body = req.description || req.title || '—';
  const ratedBody = req.rating ? `${req.rating}★ - ${body}` : body;
  if (req.resolutionNote) {
    return `${ratedBody} | Xử lý: ${req.resolutionNote}`;
  }
  return ratedBody;
}

function formatRefundStatusLabel(tx) {
  if (tx.category !== 'REFUND') {
    return 'Giao dịch thu hồi hủy hoàn';
  }
  return tx.isReversed ? 'Đã bị hủy hoàn' : 'Đã hoàn tiền';
}

function formatRefundOriginRef(tx) {
  const parts = [];
  if (tx.ticketId) parts.push(`Phiếu #${tx.ticketId}`);
  if (tx.orderId) parts.push(`Đơn #${tx.orderId}`);
  return parts.join(' • ') || '—';
}

module.exports = {
  ALLOWED_SECTIONS,
  EXCEL_COLORS,
  CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  SUPPORT_TYPE_LABELS,
  SUPPORT_STATUS_LABELS,
  translateLabel,
  formatChangeLabel,
  parseExcelSections,
  formatDateTimeLabelVN,
  applyBanner,
  styleHeaderRow,
  styleDataRow,
  writeKpiRows,
  formatSupportDetailText,
  formatRefundStatusLabel,
  formatRefundOriginRef
};