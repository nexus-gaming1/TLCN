const ExcelJS = require('exceljs');

const ALLOWED_SECTIONS = Object.freeze([
  'overview',
  'revenue',
  'items',
  'wallets',
  'operations'
]);

const CURRENCY_FMT = '#,##0 "₫"';

const THIN_CELL_BORDER = Object.freeze({
  top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
  right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
});

const CATEGORY_LABELS = Object.freeze({
  MEMBER_TOPUP: 'Nạp tài khoản',
  SERVICE_SALE: 'Bán dịch vụ',
  COMBO_PURCHASE: 'Mua gói Combo',
  MEMBER_WITHDRAW: 'Trừ tiền tài khoản',
  REFUND: 'Hoàn tiền sự cố',
  REFUND_REVERSAL: 'Hủy hoàn tiền',
  BONUS_TOPUP: 'Tặng tiền khuyến mãi',
  BONUS_WITHDRAW: 'Thu hồi tiền khuyến mãi',
  OTHER: 'Khác (dữ liệu cũ)'
});

const TRANSACTION_TYPE_LABELS = Object.freeze({
  INCOME: 'Thu',
  EXPENSE: 'Chi'
});

const PAYMENT_METHOD_LABELS = Object.freeze({
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'Chuyển khoản VietQR',
  WALLET: 'Số dư tài khoản'
});

const SUPPORT_TYPE_LABELS = Object.freeze({
  MACHINE_SUPPORT: 'Hỗ trợ máy trạm',
  ORDER_DISPUTE: 'Khiếu nại đơn dịch vụ',
  FEEDBACK: 'Đánh giá dịch vụ'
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
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 30;

  sheet.mergeCells(mergeRange2);
  const subCell = sheet.getCell(mergeRange2.split(':')[0]);
  subCell.value = title;
  subCell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF059669' } };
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

function writeOverviewKpiTable(sheet, summary, comparison) {
  const prevPrefix = comparison?.comparisonLabel || 'Kỳ Trước';
  const prevRangeLabel =
    comparison?.previousStartDate && comparison?.previousEndDate
      ? `${prevPrefix} (${comparison.previousStartDate} - ${comparison.previousEndDate})`
      : 'Kỳ Trước (VNĐ)';

  sheet.getCell('A6').value = '1. TỔNG HỢP DÒNG TIỀN THỰC THU VÀ SO SÁNH KỲ TRƯỚC';
  sheet.getCell('A6').font = { bold: true, color: { argb: 'FF059669' } };

  const headerRow = sheet.getRow(7);
  headerRow.values = ['STT', 'Chỉ Tiêu', 'Kỳ Hiện Tại (VNĐ)', prevRangeLabel, 'Tăng / Giảm'];
  styleHeaderRow(headerRow, 'FF059669');

  const prev = comparison?.previous || {};
  const pct = comparison?.changePercent || {};
  const kpiRows = [
    { label: 'Tổng tiền thu vào', curr: summary.cashInflow || 0, prev: prev.cashInflow ?? 0, pct: pct.cashInflow },
    { label: 'Tổng hoàn và chi thực tế', curr: summary.totalCashOutflow || 0, prev: prev.totalCashOutflow ?? 0, pct: pct.totalCashOutflow },
    { label: 'Tiền mặt tại quầy ròng', curr: summary.netCashInDrawer || 0, prev: prev.netCashInDrawer ?? 0, pct: pct.netCashInDrawer },
    { label: 'Chuyển khoản VietQR ròng', curr: summary.netVietqrFlow || 0, prev: prev.netVietqrFlow ?? 0, pct: pct.netVietqrFlow },
    { label: 'Thực thu ròng toàn kỳ', curr: summary.netCashFlow || 0, prev: prev.netCashFlow ?? 0, pct: pct.netCashFlow },
    { label: 'Doanh thu dịch vụ thực tế', curr: summary.netServiceRevenue || 0, prev: prev.netServiceRevenue ?? 0, pct: pct.netServiceRevenue },
    { label: 'Tổng doanh số gói Combo', curr: summary.totalComboSales || 0, prev: prev.totalComboSales ?? 0, pct: pct.totalComboSales },
    { label: 'Khuyến mãi thực tặng trong kỳ', curr: summary.netBonusChange || 0, prev: prev.netBonusChange ?? 0, pct: pct.netBonusChange }
  ];

  kpiRows.forEach((item, idx) => {
    const row = sheet.getRow(8 + idx);
    row.values = [idx + 1, item.label, item.curr, item.prev, formatChangeLabel(item.pct)];
    styleDataRow(row, [3, 4], [1, 5]);
  });

  return 8 + kpiRows.length + 1;
}

function writeSessionBreakdownTable(sheet, startRow, sessionBreakdown) {
  sheet.getCell(`A${startRow}`).value = '2. THỐNG KÊ GIỜ CHƠI TẠI QUÁN VÀ THUÊ MÁY TỪ XA';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: 'FF0284C7' } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = ['STT', 'Hình Thức Chơi', 'Số Phiên', 'Tổng Giờ Chơi', 'Tỷ Trọng Giờ', 'Doanh Thu Giờ Chơi (VNĐ)'];
  styleHeaderRow(headerRow, 'FF0284C7');

  const local = sessionBreakdown?.local || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const remote = sessionBreakdown?.remote || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const rows = [
    { label: 'Chơi trực tiếp tại quán', ...local },
    { label: 'Thuê máy từ xa', ...remote }
  ];

  rows.forEach((item, idx) => {
    const row = sheet.getRow(startRow + 2 + idx);
    row.values = [
      idx + 1,
      item.label,
      item.sessionCount,
      `${item.totalHours} giờ`,
      `${item.hoursSharePercent}%`,
      item.revenue
    ];
    styleDataRow(row, [6], [1, 3, 4, 5]);
  });

  return startRow + 5;
}

function writeDailyRevenueTable(sheet, startRow, chartData, chartGranularity = 'daily') {
  const isHourly = chartGranularity === 'hourly';
  sheet.getCell(`A${startRow}`).value = isHourly
    ? '3. DOANH THU TIỀN THẬT THEO KHUNG GIỜ'
    : '3. DOANH THU TIỀN THẬT THEO NGÀY';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: 'FF059669' } };

  const headerRowIdx = startRow + 1;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.values = [
    'STT',
    isHourly ? 'Khung Giờ' : 'Ngày',
    'Nạp Tài Khoản (VNĐ)',
    'Dịch Vụ Trực Tiếp (VNĐ)',
    'Gói Combo Trực Tiếp (VNĐ)',
    'Dịch Vụ Qua Tài Khoản (Tham chiếu)',
    isHourly ? 'Tổng Tiền Thu Khung Giờ (VNĐ)' : 'Tổng Tiền Thu Trong Ngày (VNĐ)'
  ];
  styleHeaderRow(headerRow, 'FF059669');

  const startDataRow = headerRowIdx + 1;
  const rows = chartData || [];
  rows.forEach((item, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    row.values = [
      idx + 1,
      isHourly ? item.displayDate : item.date,
      item.topupRevenue,
      item.serviceRevenue,
      item.comboRevenue || 0,
      item.walletServiceRevenue || 0,
      item.totalRevenue
    ];
    styleDataRow(row, [3, 4, 5, 6, 7], [1, 2]);
  });

  if (rows.length > 0) {
    const totalRowIdx = startDataRow + rows.length;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      { formula: `SUM(C${startDataRow}:C${totalRowIdx - 1})` },
      { formula: `SUM(D${startDataRow}:D${totalRowIdx - 1})` },
      { formula: `SUM(E${startDataRow}:E${totalRowIdx - 1})` },
      { formula: `SUM(F${startDataRow}:F${totalRowIdx - 1})` },
      { formula: `SUM(G${startDataRow}:G${totalRowIdx - 1})` }
    ];
    styleDataRow(totalRow, [3, 4, 5, 6, 7], [1, 2]);
    totalRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FF059669' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    });
  }
}

function buildOverviewSheet(workbook, overview, periodText) {
  const sheet = workbook.addWorksheet('1. Tổng Quan', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 42 },
    { key: 'c', width: 22 },
    { key: 'd', width: 22 },
    { key: 'e', width: 22 },
    { key: 'f', width: 28 },
    { key: 'g', width: 28 }
  ];

  applyBanner(sheet, 'BÁO CÁO TỔNG QUAN DOANH THU & ĐỐI SOÁT CHỐT CA', periodText, 'A1:G1', 'A2:G2');
  const nextAfterKpi = writeOverviewKpiTable(sheet, overview.summary || {}, overview.comparison);
  const nextAfterSession = writeSessionBreakdownTable(sheet, nextAfterKpi, overview.sessionBreakdown);
  writeDailyRevenueTable(sheet, nextAfterSession, overview.chartData, overview.chartGranularity);
}

function buildRevenueSheet(workbook, overview, revenueTab, periodText) {
  const sheet = workbook.addWorksheet('2. Đơn Dịch Vụ & Combo', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 14 },
    { key: 'c', width: 22 },
    { key: 'd', width: 24 },
    { key: 'e', width: 42 },
    { key: 'f', width: 22 },
    { key: 'g', width: 20 },
    { key: 'h', width: 22 }
  ];

  applyBanner(sheet, 'CHI TIẾT ĐƠN DỊCH VỤ, COMBO VÀ PHƯƠNG THỨC THANH TOÁN', periodText, 'A1:H1', 'A2:H2');

  sheet.getCell('A6').value = '1. TỶ LỆ TIỀN MẶT VÀ VIETQR (NẠP TIỀN, DỊCH VỤ, COMBO)';
  sheet.getCell('A6').font = { bold: true, color: { argb: 'FF0284C7' } };
  const pmHeader = sheet.getRow(7);
  pmHeader.values = ['STT', 'Phương Thức Thanh Toán', 'Tỷ Trọng', 'Tổng Tiền (VNĐ)'];
  styleHeaderRow(pmHeader, 'FF0284C7');

  const methods = overview.analytics?.paymentMethods || [];
  methods.forEach((pm, idx) => {
    const row = sheet.getRow(8 + idx);
    row.values = [
      idx + 1,
      translateLabel(PAYMENT_METHOD_LABELS, pm.method),
      `${pm.percentage || 0}%`,
      pm.total
    ];
    styleDataRow(row, [4], [1, 3]);
  });

  const orderTitleRow = 10 + methods.length;
  sheet.getCell(`A${orderTitleRow}`).value = '2. CHI TIẾT ĐƠN DỊCH VỤ VÀ COMBO TRONG KỲ';
  sheet.getCell(`A${orderTitleRow}`).font = { bold: true, color: { argb: 'FF059669' } };
  const orderHeader = sheet.getRow(orderTitleRow + 1);
  orderHeader.values = [
    'STT',
    'Mã Đơn',
    'Thời Gian',
    'Hội Viên / Máy',
    'Danh Sách Món Đặt',
    'Hình Thức Thanh Toán',
    'Tổng Tiền (VNĐ)',
    'Nhân Viên'
  ];
  styleHeaderRow(orderHeader, 'FF059669');

  const orders = revenueTab?.serviceOrders?.rows || [];
  orders.forEach((order, idx) => {
    const row = sheet.getRow(orderTitleRow + 2 + idx);
    const machineTag = order.computerName ? `${order.memberName} (${order.computerName})` : `${order.memberName} (Tại quầy)`;
    const methodLabel = translateLabel(PAYMENT_METHOD_LABELS, order.paymentMethod);
    const paymentDisplay =
      order.paymentStatus === 'UNPAID' ? `${methodLabel} (Chưa thu tiền)` : methodLabel;
    row.values = [
      idx + 1,
      order.orderCode || `#${order.orderId}`,
      formatDateTimeLabelVN(order.createdAt),
      machineTag,
      order.itemsSummary || '—',
      paymentDisplay,
      order.totalAmount,
      order.staffName || 'Hệ thống'
    ];
    styleDataRow(row, [7], [1, 2, 3]);
  });
}

function writeLowStockSection(sheet, startRow, lowStockItems) {
  sheet.getCell(`A${startRow}`).value = '2. CẢNH BÁO HÀNG TỒN KHO THẤP (CẦN NHẬP THÊM)';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: 'FFDC2626' } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = ['STT', 'Tên Mặt Hàng', 'Danh Mục', 'Tồn Kho Hiện Tại', 'Đơn Giá (VNĐ)', 'Mức Cảnh Báo'];
  styleHeaderRow(headerRow, 'FFDC2626');

  lowStockItems.forEach((item, idx) => {
    const row = sheet.getRow(startRow + 2 + idx);
    const severityLabel = item.severity === 'OUT_OF_STOCK' ? 'Hết hàng' : 'Sắp hết hàng';
    row.values = [idx + 1, item.name, item.categoryName, item.stockQuantity, item.price, severityLabel];
    styleDataRow(row, [5], [1, 4, 6]);
  });
}

function buildSoldItemsSheet(workbook, soldItems, lowStockItems, periodText) {
  const sheet = workbook.addWorksheet('3. Hàng Hóa Đã Bán', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 28 },
    { key: 'c', width: 18 },
    { key: 'd', width: 14 },
    { key: 'e', width: 14 },
    { key: 'f', width: 14 },
    { key: 'g', width: 12 },
    { key: 'h', width: 14 },
    { key: 'i', width: 14 },
    { key: 'j', width: 12 },
    { key: 'k', width: 14 },
    { key: 'l', width: 14 },
    { key: 'm', width: 22 }
  ];

  applyBanner(sheet, 'DANH SÁCH HÀNG HÓA ĐÃ BÁN & KIỂM SOÁT TỒN KHO', periodText, 'A1:M1', 'A2:M2');

  sheet.getCell('A6').value = '1. TỔNG HỢP HÀNG HÓA BÁN RA & HOÀN KHO';
  sheet.getCell('A6').font = { bold: true, color: { argb: 'FFD97706' } };

  const headerRow = sheet.getRow(7);
  headerRow.values = [
    'STT',
    'Tên Mặt Hàng',
    'Danh Mục',
    'Quản Lý Kho',
    'Tổng Xuất Bán',
    'Kèm Gói Combo',
    'Đã Hoàn',
    'Tỷ Lệ Hoàn',
    'Bán Thực Tế',
    'Nhập Lại Kho',
    'Hủy Bỏ',
    'Tỷ Trọng DT',
    'Doanh Thu Thực (VNĐ)'
  ];
  styleHeaderRow(headerRow, 'FFD97706');

    const startDataRow = 8;
  const rows = soldItems || [];
  rows.forEach((item, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    row.values = [
      idx + 1,
      item.name,
      item.categoryName,
      item.trackInventory ? 'Hàng đóng gói' : 'Món chế biến',
      item.grossQuantity,
      item.comboIncludedQuantity,
      item.refundedQuantity,
      `${item.refundRatePercent || 0}%`,
      item.netSoldQuantity,
      item.trackInventory ? item.restockedQuantity : '-',
      item.trackInventory ? item.discardedQuantity : '-',
      `${item.revenueSharePercent || 0}%`,
      item.netRevenue
    ];
    styleDataRow(row, [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  let nextRow = startDataRow + rows.length + 2;
  if (rows.length > 0) {
    const totalRowIdx = startDataRow + rows.length;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      '',
      '',
      { formula: `SUM(E${startDataRow}:E${totalRowIdx - 1})` },
      { formula: `SUM(F${startDataRow}:F${totalRowIdx - 1})` },
      { formula: `SUM(G${startDataRow}:G${totalRowIdx - 1})` },
      '',
      { formula: `SUM(I${startDataRow}:I${totalRowIdx - 1})` },
      { formula: `SUM(J${startDataRow}:J${totalRowIdx - 1})` },
      { formula: `SUM(K${startDataRow}:K${totalRowIdx - 1})` },
      '100%',
      { formula: `SUM(M${startDataRow}:M${totalRowIdx - 1})` }
    ];
    styleDataRow(totalRow, [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    totalRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFD97706' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    });
    nextRow = totalRowIdx + 2;
  }

  if (Array.isArray(lowStockItems) && lowStockItems.length > 0) {
    writeLowStockSection(sheet, nextRow, lowStockItems);
  }
}

function writeWalletTable(sheet, startRow, title, fillArgb, rows) {
  sheet.getCell(`A${startRow}`).value = title;
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: fillArgb } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = [
    'STT',
    'Thời Gian',
    'Danh Mục',
    'Thu / Chi',
    'Phương Thức',
    'Số Tiền (VNĐ)',
    'Hội Viên',
    'Nhân Viên',
    'Lý Do / Ghi Chú'
  ];
  styleHeaderRow(headerRow, fillArgb);

  rows.forEach((tx, idx) => {
    const row = sheet.getRow(startRow + 2 + idx);
    row.values = [
      idx + 1,
      formatDateTimeLabelVN(tx.createdAt),
      translateLabel(CATEGORY_LABELS, tx.category),
      translateLabel(TRANSACTION_TYPE_LABELS, tx.type),
      translateLabel(PAYMENT_METHOD_LABELS, tx.paymentMethod),
      tx.amount,
      tx.memberName,
      tx.staffName,
      tx.notes || tx.description || ''
    ];
    styleDataRow(row, [6], [1, 2, 4]);
  });

  return startRow + 3 + rows.length;
}

function buildWalletLedgerSheet(workbook, walletsTab, periodText) {
  const sheet = workbook.addWorksheet('4. Số Dư & Khuyến Mãi', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 22 },
    { key: 'c', width: 24 },
    { key: 'd', width: 12 },
    { key: 'e', width: 22 },
    { key: 'f', width: 20 },
    { key: 'g', width: 22 },
    { key: 'h', width: 22 },
    { key: 'i', width: 38 }
  ];

  applyBanner(sheet, 'BIẾN ĐỘNG SỐ DƯ HỘI VIÊN VÀ TIỀN KHUYẾN MÃI', periodText, 'A1:I1', 'A2:I2');

  const realSummary = walletsTab?.realWallet?.summary || {};
  const bonusSummary = walletsTab?.bonusWallet?.summary || {};
  writeKpiRows(sheet, 6, [
    { label: 'Chênh lệch nạp - chi trong kỳ (số dư tài khoản):', value: realSummary.netWalletFlow || 0, color: 'FF0284C7' },
    { label: 'Tiền khuyến mãi đã tặng trong kỳ:', value: bonusSummary.totalBonusIssued || 0, color: 'FF0F766E' },
    { label: 'Tiền khuyến mãi đã thu hồi trong kỳ:', value: bonusSummary.totalBonusRevoked || 0, color: 'FFDC2626' }
  ]);

  const realRows = walletsTab?.realWallet?.transactions?.rows || [];
  const bonusRows = walletsTab?.bonusWallet?.transactions?.rows || [];
  const nextRow = writeWalletTable(sheet, 10, '1. BIẾN ĐỘNG SỐ DƯ TÀI KHOẢN HỘI VIÊN', 'FF0284C7', realRows);
  writeWalletTable(
    sheet,
    nextRow + 1,
    '2. BIẾN ĐỘNG TIỀN KHUYẾN MÃI (Không tính vào doanh thu)',
    'FF0F766E',
    bonusRows
  );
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
    return 'Giao dịch hủy hoàn';
  }
  return tx.isReversed ? 'Đã hủy hoàn' : 'Đang hiệu lực';
}

function formatRefundOriginRef(tx) {
  const parts = [];
  if (tx.ticketId) parts.push(`Phiếu #${tx.ticketId}`);
  if (tx.orderId) parts.push(`Đơn #${tx.orderId}`);
  return parts.join(' • ') || '—';
}

function buildOperationsSheet(workbook, operationsTab, periodText) {
  const sheet = workbook.addWorksheet('5. Khiếu Nại & Hoàn Tiền', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 34 },
    { key: 'c', width: 24 },
    { key: 'd', width: 22 },
    { key: 'e', width: 22 },
    { key: 'f', width: 20 },
    { key: 'g', width: 22 },
    { key: 'h', width: 42 }
  ];

  applyBanner(sheet, 'KHIẾU NẠI, ĐÁNH GIÁ HÀI LÒNG VÀ ĐỐI SOÁT HOÀN TIỀN', periodText, 'A1:H1', 'A2:H2');

  const supSum = operationsTab?.supportSummary || operationsTab?.support?.summary || {};
  writeKpiRows(sheet, 6, [
    { label: 'Điểm hài lòng (CSAT) trong kỳ:', value: `${supSum.averageRating || '0.0'} / 5.0 (${supSum.totalReviews || 0} lượt)`, isCurrency: false, color: 'FFD97706' },
    { label: 'Số ca & tổng tiền hoàn từ khiếu nại:', value: `${supSum.complaintRefundCount || 0} ca — ${(supSum.complaintRefundAmount || 0).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: 'FFDC2626' },
    { label: 'Hoàn tiền mặt / Hoàn về số dư tài khoản:', value: `${(supSum.cashRefundTotal || 0).toLocaleString('vi-VN')} ₫ / ${(supSum.walletRefundTotal || 0).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: 'FF0284C7' }
  ]);

  const supStartRow = 10;
  sheet.getCell(`A${supStartRow}`).value = '1. TỔNG HỢP KHIẾU NẠI, HỖ TRỢ VÀ ĐÁNH GIÁ TRONG KỲ';
  sheet.getCell(`A${supStartRow}`).font = { bold: true, color: { argb: 'FF0284C7' } };
  const supHeader = sheet.getRow(supStartRow + 1);
  supHeader.values = [
    'STT',
    'Thời Gian',
    'Nhóm Nguyên Nhân',
    'Trạng Thái',
    'Hội Viên',
    'Máy / Đơn',
    'Người Xử Lý',
    'Nội Dung & Kết Quả Xử Lý'
  ];
  styleHeaderRow(supHeader, 'FF0284C7');

  const supRows = operationsTab?.support?.requests?.rows || [];
  supRows.forEach((req, idx) => {
    const row = sheet.getRow(supStartRow + 2 + idx);
    const target = req.computerName || (req.orderId ? `Đơn #${req.orderId}` : '—');
    row.values = [
      idx + 1,
      formatDateTimeLabelVN(req.createdAt),
      translateLabel(SUPPORT_TYPE_LABELS, req.type),
      translateLabel(SUPPORT_STATUS_LABELS, req.status),
      req.memberName,
      target,
      req.resolverName || '—',
      formatSupportDetailText(req)
    ];
    styleDataRow(row, [], [1, 2, 4]);
  });

  const refundTitleRow = supStartRow + 4 + supRows.length;
  sheet.getCell(`A${refundTitleRow}`).value = '2. ĐỐI SOÁT HOÀN TIỀN VÀ HỦY HOÀN TIỀN';
  sheet.getCell(`A${refundTitleRow}`).font = { bold: true, color: { argb: 'FFDC2626' } };
  const refHeader = sheet.getRow(refundTitleRow + 1);
  refHeader.values = [
    'STT',
    'Thời Gian',
    'Phiếu / Đơn Gốc',
    'Hình Thức',
    'Số Tiền (VNĐ)',
    'Trạng Thái',
    'Nhân Viên Duyệt',
    'Lý Do Hoàn Tiền'
  ];
  styleHeaderRow(refHeader, 'FFDC2626');

  const refRows = operationsTab?.refunds?.transactions?.rows || [];
  refRows.forEach((tx, idx) => {
    const row = sheet.getRow(refundTitleRow + 2 + idx);
    row.values = [
      idx + 1,
      formatDateTimeLabelVN(tx.createdAt),
      formatRefundOriginRef(tx),
      translateLabel(PAYMENT_METHOD_LABELS, tx.paymentMethod),
      tx.amount,
      formatRefundStatusLabel(tx),
      tx.staffName || 'Hệ thống',
      tx.notes || tx.description || ''
    ];
    styleDataRow(row, [5], [1, 2, 6]);
  });
}

function buildRevenueWorkbook(reportBundle, sectionsParam) {
  const sections = parseExcelSections(sectionsParam);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NEXUS Cloud Cyber OS';
  workbook.created = new Date();

  const { summary } = reportBundle.overview;
  const periodText = `${summary.startDateTime} đến ${summary.endDateTime}`;

  if (sections.includes('overview')) {
    buildOverviewSheet(workbook, reportBundle.overview, periodText);
  }
  if (sections.includes('revenue')) {
    buildRevenueSheet(workbook, reportBundle.overview, reportBundle.revenue, periodText);
  }
  if (sections.includes('items')) {
    buildSoldItemsSheet(
      workbook,
      reportBundle.revenue?.soldItems || [],
      reportBundle.revenue?.lowStockItems || [],
      periodText
    );
  }
  if (sections.includes('wallets')) {
    buildWalletLedgerSheet(workbook, reportBundle.wallets, periodText);
  }
  if (sections.includes('operations')) {
    buildOperationsSheet(workbook, reportBundle.operations, periodText);
  }

  return { workbook, sections };
}

module.exports = {
  ALLOWED_SECTIONS,
  parseExcelSections,
  buildRevenueWorkbook
};