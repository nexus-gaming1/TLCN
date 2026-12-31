const ExcelJS = require('exceljs');
const {
  ALLOWED_SECTIONS,
  EXCEL_COLORS,
  CATEGORY_LABELS,
  TRANSACTION_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  SUPPORT_TYPE_LABELS,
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
} = require('./reports/reportExcelStyles');

const OVERVIEW_KPI_DEFS = [
  { key: 'cashInflow', label: 'Tổng tiền thu vào' },
  { key: 'totalCashOutflow', label: 'Tổng hoàn và điều chỉnh giảm' },
  { key: 'netCashInDrawer', label: 'Tiền mặt tại quầy ròng' },
  { key: 'netVietqrFlow', label: 'Chuyển khoản VietQR ròng' },
  { key: 'netCashFlow', label: 'Thực thu ròng toàn kỳ' },
  { key: 'netServiceRevenue', label: 'Doanh thu hàng hóa và dịch vụ thực tế' },
  { key: 'totalComboSales', label: 'Tổng doanh số gói Combo' },
  { key: 'netBonusChange', label: 'Khuyến mãi thực tặng trong kỳ' }
];

function numOrZero(value) {
  return value || 0;
}

function styleTotalRow(row, currencyCols, centerCols, textColorArgb) {
  styleDataRow(row, currencyCols, centerCols);
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: textColorArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  });
}

function formatStockCell(stockQuantity) {
  const qty = Number.parseInt(stockQuantity || 0, 10);
  return qty <= 0 ? '0 (Hết hàng)' : String(qty);
}

function resolvePrevRangeLabel(comparison) {
  if (comparison?.previousStartDate && comparison?.previousEndDate) {
    const prevPrefix = comparison.comparisonLabel || 'Kỳ Trước';
    return `${prevPrefix} (${comparison.previousStartDate} - ${comparison.previousEndDate})`;
  }
  return 'Kỳ Trước (VNĐ)';
}

function writeOverviewKpiTable(sheet, summary, comparison) {
  sheet.getCell('A6').value = '1. TỔNG HỢP DÒNG TIỀN THỰC THU VÀ SO SÁNH KỲ TRƯỚC';
  sheet.getCell('A6').font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const headerRow = sheet.getRow(7);
  headerRow.values = ['STT', 'Chỉ Tiêu', 'Kỳ Hiện Tại (VNĐ)', resolvePrevRangeLabel(comparison), 'Tăng / Giảm'];
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

  const prev = comparison?.previous || {};
  const pct = comparison?.changePercent || {};

  OVERVIEW_KPI_DEFS.forEach((item, idx) => {
    const row = sheet.getRow(8 + idx);
    row.values = [
      idx + 1,
      item.label,
      numOrZero(summary[item.key]),
      numOrZero(prev[item.key]),
      formatChangeLabel(pct[item.key])
    ];
    styleDataRow(row, [3, 4], [1, 5]);
  });

  return 8 + OVERVIEW_KPI_DEFS.length + 1;
}

function writeSessionBreakdownTable(sheet, startRow, sessionBreakdown) {
  sheet.getCell(`A${startRow}`).value = '2. THỐNG KÊ GIỜ CHƠI TẠI QUÁN VÀ THUÊ MÁY TỪ XA';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = ['STT', 'Hình Thức Chơi', 'Số Phiên', 'Tổng Giờ Chơi', 'Tỷ Trọng Giờ', 'Doanh Thu Giờ Chơi (VNĐ)'];
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

  const local = sessionBreakdown?.local || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const remote = sessionBreakdown?.remote || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const rows = [
    { label: 'Chơi trực tiếp tại quán', ...local },
    { label: 'Thuê máy từ xa', ...remote }
  ];

  const firstDataRow = startRow + 2;
  rows.forEach((item, idx) => {
    const row = sheet.getRow(firstDataRow + idx);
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

  const lastDataRow = firstDataRow + rows.length - 1;
  const totalHours =
    sessionBreakdown?.totalHours ?? Number((numOrZero(local.totalHours) + numOrZero(remote.totalHours)).toFixed(1));
  const totalRow = sheet.getRow(lastDataRow + 1);
  totalRow.values = [
    '',
    'TỔNG CỘNG',
    { formula: `SUM(C${firstDataRow}:C${lastDataRow})` },
    `${totalHours} giờ`,
    '100%',
    { formula: `SUM(F${firstDataRow}:F${lastDataRow})` }
  ];
  styleTotalRow(totalRow, [6], [1, 3, 4, 5], EXCEL_COLORS.PRIMARY);

  const noteRowIdx = lastDataRow + 2;
  sheet.mergeCells(`A${noteRowIdx}:F${noteRowIdx}`);
  const noteCell = sheet.getCell(`A${noteRowIdx}`);
  noteCell.value =
    'Ghi chú: Doanh thu/tiêu thụ giờ chơi phản ánh tổng tiền phiên chơi (gộp cả Ví chính và Ví khuyến mãi).';
  noteCell.font = { italic: true, size: 10, color: { argb: 'FF475569' } };

  return lastDataRow + 4;
}
function buildDailyHeaderLabels(isHourly) {
  return [
    'STT',
    isHourly ? 'Khung Giờ' : 'Ngày',
    'Tiền Nạp Tài Khoản (VNĐ)',
    'Đơn Hàng Thu Trực Tiếp (VNĐ)',
    'Tổng Dòng Tiền Thực Thu (VNĐ)',
    'Tiền Sử Dụng Máy Qua Ví (VNĐ)',
    'Tiền Mua Hàng Qua Ví (VNĐ)',
    'Tiền Mua Combo Qua Ví (VNĐ)',
    'Tổng Tiêu Thụ Qua Ví (VNĐ)'
  ];
}

function writeDailyRevenueTable(sheet, startRow, chartData, chartGranularity = 'daily') {
  const isHourly = chartGranularity === 'hourly';
  sheet.getCell(`A${startRow}`).value = isHourly
    ? '3. DOANH THU TIỀN THẬT VÀ TIÊU THỤ QUA VÍ THEO KHUNG GIỜ'
    : '3. DOANH THU TIỀN THẬT VÀ TIÊU THỤ QUA VÍ THEO NGÀY';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const headerRowIdx = startRow + 1;
  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.values = buildDailyHeaderLabels(isHourly);
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

  const startDataRow = headerRowIdx + 1;
  const rows = chartData || [];
  rows.forEach((item, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    row.values = [
      idx + 1,
      isHourly ? item.displayDate : item.date,
      numOrZero(item.topupRevenue),
      numOrZero(item.serviceRevenue),
      numOrZero(item.totalRevenue),
      numOrZero(item.sessionWalletRevenue),
      numOrZero(item.walletServiceRevenue),
      numOrZero(item.walletComboRevenue),
      numOrZero(item.totalWalletConsumption)
    ];
    styleDataRow(row, [3, 4, 5, 6, 7, 8, 9], [1, 2]);
  });

  if (rows.length > 0) {
    const totalRowIdx = startDataRow + rows.length;
    const endDataRow = totalRowIdx - 1;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      { formula: `SUM(C${startDataRow}:C${endDataRow})` },
      { formula: `SUM(D${startDataRow}:D${endDataRow})` },
      { formula: `SUM(E${startDataRow}:E${endDataRow})` },
      { formula: `SUM(F${startDataRow}:F${endDataRow})` },
      { formula: `SUM(G${startDataRow}:G${endDataRow})` },
      { formula: `SUM(H${startDataRow}:H${endDataRow})` },
      { formula: `SUM(I${startDataRow}:I${endDataRow})` }
    ];
    styleTotalRow(totalRow, [3, 4, 5, 6, 7, 8, 9], [1, 2], EXCEL_COLORS.PRIMARY);
  }
}

function buildOverviewSheet(workbook, overview, periodText) {
  const sheet = workbook.addWorksheet('1. Tổng Quan', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 42 },
    { key: 'c', width: 22 },
    { key: 'd', width: 24 },
    { key: 'e', width: 24 },
    { key: 'f', width: 24 },
    { key: 'g', width: 24 },
    { key: 'h', width: 24 },
    { key: 'i', width: 24 }
  ];

  applyBanner(sheet, 'BÁO CÁO TỔNG QUAN DOANH THU & ĐỐI SOÁT CHỐT CA', periodText, 'A1:I1', 'A2:I2');
  const nextAfterKpi = writeOverviewKpiTable(sheet, overview.summary || {}, overview.comparison);
  const nextAfterSession = writeSessionBreakdownTable(sheet, nextAfterKpi, overview.sessionBreakdown);
  writeDailyRevenueTable(sheet, nextAfterSession, overview.chartData, overview.chartGranularity);
}

function writeRevenueKpiSummary(sheet, summary, orderCount) {
  const totalGoodsAndCombo = numOrZero(summary.totalServiceSales) + numOrZero(summary.totalComboSales);
  const walletGoodsAndCombo = numOrZero(summary.walletServiceRevenue) + numOrZero(summary.walletComboRevenue);
  writeKpiRows(sheet, 6, [
    { label: 'Tổng số đơn hàng hóa & Combo trong kỳ:', value: `${orderCount} đơn`, isCurrency: false, color: EXCEL_COLORS.BANNER },
    { label: 'Tổng giá trị bán hàng hóa & gói Combo:', value: totalGoodsAndCombo, color: EXCEL_COLORS.PRIMARY },
    { label: 'Thu trực tiếp đơn hàng (Tiền mặt / VietQR):', value: numOrZero(summary.directServiceRevenue), color: EXCEL_COLORS.PRIMARY },
    { label: 'Thanh toán qua Ví hội viên (Hàng hóa & Combo):', value: walletGoodsAndCombo, color: EXCEL_COLORS.BANNER }
  ]);
  return 11;
}

function writeGoodsComboPaymentTable(sheet, startRow, methods) {
  sheet.getCell(`A${startRow}`).value = '1. CƠ CẤU THANH TOÁN HÀNG HÓA VÀ COMBO';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const pmHeader = sheet.getRow(startRow + 1);
  pmHeader.values = ['STT', 'Phương Thức Thanh Toán', 'Tỷ Trọng', 'Tổng Tiền (VNĐ)'];
  styleHeaderRow(pmHeader, EXCEL_COLORS.PRIMARY);

  const startDataRow = startRow + 2;
  methods.forEach((pm, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    row.values = [
      idx + 1,
      translateLabel(PAYMENT_METHOD_LABELS, pm.method),
      `${numOrZero(pm.percentage)}%`,
      pm.total
    ];
    styleDataRow(row, [4], [1, 3]);
  });

  if (methods.length > 0) {
    const totalRowIdx = startDataRow + methods.length;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      '100%',
      { formula: `SUM(D${startDataRow}:D${totalRowIdx - 1})` }
    ];
    styleTotalRow(totalRow, [4], [1, 3], EXCEL_COLORS.PRIMARY);
    return totalRowIdx + 2;
  }

  return startRow + 4;
}

function writeServiceOrdersTable(sheet, orderTitleRow, orders) {
  sheet.getCell(`A${orderTitleRow}`).value = '2. CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ VÀ COMBO TRONG KỲ';
  sheet.getCell(`A${orderTitleRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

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
  styleHeaderRow(orderHeader, EXCEL_COLORS.PRIMARY);

  const startDataRow = orderTitleRow + 2;
  orders.forEach((order, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    const machineTag = order.computerName
      ? `${order.memberName} (${order.computerName})`
      : `${order.memberName} (Tại quầy)`;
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

  if (orders.length > 0) {
    const totalRowIdx = startDataRow + orders.length;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      '',
      '',
      '',
      '',
      { formula: `SUM(G${startDataRow}:G${totalRowIdx - 1})` },
      ''
    ];
    styleTotalRow(totalRow, [7], [1, 2, 3], EXCEL_COLORS.PRIMARY);
  }
}

function buildRevenueSheet(workbook, overview, revenueTab, periodText) {
  const sheet = workbook.addWorksheet('2. Đơn Hàng Hóa & Combo', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 34 },
    { key: 'c', width: 22 },
    { key: 'd', width: 24 },
    { key: 'e', width: 42 },
    { key: 'f', width: 24 },
    { key: 'g', width: 20 },
    { key: 'h', width: 22 }
  ];

  applyBanner(sheet, 'CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ, COMBO VÀ PHƯƠNG THỨC THANH TOÁN', periodText, 'A1:H1', 'A2:H2');
  const orders = revenueTab?.serviceOrders?.rows || [];
  const methodsStartRow = writeRevenueKpiSummary(sheet, overview.summary || {},revenueTab?.serviceOrders?.total ?? orders.length);
  const methods = overview.analytics?.goodsComboPaymentMethods || [];
  const nextRow = writeGoodsComboPaymentTable(sheet, methodsStartRow, methods);
  writeServiceOrdersTable(sheet, nextRow, orders);
}

function writeSoldItemsKpiSummary(sheet, soldItems, soldCombos, lowStockItems) {
  const totalNetSoldQty = (soldItems || []).reduce((sum, item) => sum + numOrZero(item.netSoldQuantity), 0);
  const totalGoodsRevenue = (soldItems || []).reduce((sum, item) => sum + numOrZero(item.netRevenue), 0);
  const totalComboCount = (soldCombos || []).reduce((sum, item) => sum + numOrZero(item.soldCount), 0);
  const totalComboRevenue = (soldCombos || []).reduce((sum, item) => sum + numOrZero(item.totalRevenue), 0);
  const lowStockCount = Array.isArray(lowStockItems) ? lowStockItems.length : 0;

  writeKpiRows(sheet, 6, [
    { label: 'Tổng số lượng hàng hóa bán thực tế:', value: `${totalNetSoldQty.toLocaleString('vi-VN')} món`, isCurrency: false, color: EXCEL_COLORS.BANNER },
    { label: 'Tổng doanh thu hàng hóa thực tế:', value: totalGoodsRevenue, color: EXCEL_COLORS.PRIMARY },
    { label: `Tổng doanh số gói Combo (${totalComboCount} lượt):`, value: totalComboRevenue, color: EXCEL_COLORS.PRIMARY },
    {
      label: 'Số mặt hàng cảnh báo tồn kho thấp:',
      value: `${lowStockCount} mặt hàng`,
      isCurrency: false,
      color: lowStockCount > 0 ? EXCEL_COLORS.ALERT : EXCEL_COLORS.BANNER
    }
  ]);
  return 11;
}

function writeSoldCombosSection(sheet, startRow, soldCombos) {
  sheet.getCell(`A${startRow}`).value = '2. DOANH SỐ THEO TỪNG GÓI COMBO';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = [
    'STT',
    'Tên Gói Combo',
    'Thành Phần Gói',
    'Đơn Giá (VNĐ)',
    'Số Lượt Bán',
    'Tỷ Trọng DT',
    'Doanh Thu Combo (VNĐ)'
  ];
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

  const startDataRow = startRow + 2;
  const rows = Array.isArray(soldCombos) ? soldCombos : [];
  rows.forEach((combo, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    row.values = [
      idx + 1,
      combo.name,
      combo.packageContents || '—',
      numOrZero(combo.unitPrice),
      numOrZero(combo.soldCount),
      `${numOrZero(combo.revenueSharePercent)}%`,
      numOrZero(combo.totalRevenue)
    ];
    styleDataRow(row, [4, 7], [1, 5, 6]);
  });

  if (rows.length > 0) {
    const totalRowIdx = startDataRow + rows.length;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG CỘNG',
      '',
      '',
      { formula: `SUM(E${startDataRow}:E${totalRowIdx - 1})` },
      '100%',
      { formula: `SUM(G${startDataRow}:G${totalRowIdx - 1})` }
    ];
    styleTotalRow(totalRow, [4, 7], [1, 5, 6], EXCEL_COLORS.PRIMARY);
    return totalRowIdx + 2;
  }

  return startRow + 3;
}

function writeLowStockSection(sheet, startRow, lowStockItems) {
  sheet.getCell(`A${startRow}`).value = '3. CẢNH BÁO HÀNG TỒN KHO THẤP (CẦN NHẬP THÊM)';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.ALERT } };

  const headerRow = sheet.getRow(startRow + 1);
  headerRow.values = ['STT', 'Tên Mặt Hàng', 'Danh Mục', 'Tồn Kho Hiện Tại', 'Đơn Giá (VNĐ)'];
  styleHeaderRow(headerRow, EXCEL_COLORS.ALERT);

  lowStockItems.forEach((item, idx) => {
    const row = sheet.getRow(startRow + 2 + idx);
    row.values = [idx + 1, item.name, item.categoryName, formatStockCell(item.stockQuantity), item.price];
    styleDataRow(row, [5], [1, 4]);
  });
}

function writeSoldItemsTotalRow(sheet, startDataRow, rowCount) {
  const totalRowIdx = startDataRow + rowCount;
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
  styleTotalRow(totalRow, [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12], EXCEL_COLORS.PRIMARY);
  return totalRowIdx + 2;
}

function buildSoldItemsSheet(workbook, soldItems, soldCombos, lowStockItems, periodText) {
  const sheet = workbook.addWorksheet('3. Hàng Hóa Đã Bán', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 32 },
    { key: 'c', width: 26 },
    { key: 'd', width: 16 },
    { key: 'e', width: 16 },
    { key: 'f', width: 14 },
    { key: 'g', width: 12 },
    { key: 'h', width: 14 },
    { key: 'i', width: 14 },
    { key: 'j', width: 12 },
    { key: 'k', width: 14 },
    { key: 'l', width: 14 },
    { key: 'm', width: 22 }
  ];

  applyBanner(sheet, 'DANH SÁCH HÀNG HÓA ĐÃ BÁN, COMBO & KIỂM SOÁT TỒN KHO', periodText, 'A1:M1', 'A2:M2');

  const itemsTitleRow = writeSoldItemsKpiSummary(sheet, soldItems, soldCombos, lowStockItems);
  sheet.getCell(`A${itemsTitleRow}`).value = '1. TỔNG HỢP HÀNG HÓA BÁN RA & HOÀN KHO';
  sheet.getCell(`A${itemsTitleRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const headerRow = sheet.getRow(itemsTitleRow + 1);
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
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

  const startDataRow = itemsTitleRow + 2;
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
      `${numOrZero(item.refundRatePercent)}%`,
      item.netSoldQuantity,
      item.trackInventory ? item.restockedQuantity : '-',
      item.trackInventory ? item.discardedQuantity : '-',
      `${numOrZero(item.revenueSharePercent)}%`,
      item.netRevenue
    ];
    styleDataRow(row, [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  const nextAfterItems = rows.length > 0
    ? writeSoldItemsTotalRow(sheet, startDataRow, rows.length)
    : startDataRow + 2;

  const nextAfterCombos = writeSoldCombosSection(sheet, nextAfterItems, soldCombos);

  if (Array.isArray(lowStockItems) && lowStockItems.length > 0) {
    writeLowStockSection(sheet, nextAfterCombos, lowStockItems);
  }
}

function buildWalletNetFormula(startDataRow, endDataRow, isRealWallet) {
  if (!isRealWallet) {
    return `SUMIF(D${startDataRow}:D${endDataRow},"Thu",F${startDataRow}:F${endDataRow})-SUMIF(D${startDataRow}:D${endDataRow},"Chi",F${startDataRow}:F${endDataRow})`;
  }
  const catRange = `C${startDataRow}:C${endDataRow}`;
  const amtRange = `F${startDataRow}:F${endDataRow}`;
  return [
    `SUMIF(${catRange},"${CATEGORY_LABELS.MEMBER_TOPUP}",${amtRange})`,
    `+SUMIF(${catRange},"${CATEGORY_LABELS.REFUND}",${amtRange})`,
    `-SUMIF(${catRange},"${CATEGORY_LABELS.SERVICE_SALE}",${amtRange})`,
    `-SUMIF(${catRange},"${CATEGORY_LABELS.COMBO_PURCHASE}",${amtRange})`,
    `-SUMIF(${catRange},"${CATEGORY_LABELS.MEMBER_WITHDRAW}",${amtRange})`,
    `-SUMIF(${catRange},"${CATEGORY_LABELS.REFUND_REVERSAL}",${amtRange})`
  ].join('');
}

function writeWalletTable(sheet, startRow, title, fillArgb, rows, isRealWallet = false) {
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

  const startDataRow = startRow + 2;
  rows.forEach((tx, idx) => {
    const row = sheet.getRow(startDataRow + idx);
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

  if (rows.length > 0) {
    const totalRowIdx = startDataRow + rows.length;
    const endDataRow = totalRowIdx - 1;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'CHÊNH LỆCH THU - CHI',
      '',
      '',
      '',
      {
        formula: buildWalletNetFormula(startDataRow, endDataRow, isRealWallet)
      },
      '',
      '',
      ''
    ];
    styleTotalRow(totalRow, [6], [1, 2, 4], fillArgb);
    return totalRowIdx + 1;
  }

  return startRow + 3;
}

function buildWalletLedgerSheet(workbook, walletsTab, overview, periodText) {
  const sheet = workbook.addWorksheet('4. Ví Hội Viên & Khuyến Mãi', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 42 },
    { key: 'c', width: 26 },
    { key: 'd', width: 12 },
    { key: 'e', width: 22 },
    { key: 'f', width: 20 },
    { key: 'g', width: 22 },
    { key: 'h', width: 22 },
    { key: 'i', width: 38 }
  ];

  applyBanner(sheet, 'BIẾN ĐỘNG VÍ HỘI VIÊN VÀ TIỀN KHUYẾN MÃI', periodText, 'A1:I1', 'A2:I2');

  const realSummary = walletsTab?.realWallet?.summary || {};
  const bonusSummary = walletsTab?.bonusWallet?.summary || {};
  const overviewSummary = overview?.summary || {};
  const sessionTotalRevenue = numOrZero(overview?.sessionBreakdown?.totalRevenue);
  const bonusNetChange =
    bonusSummary.netBonusChange ??
    (numOrZero(bonusSummary.totalBonusIssued) - numOrZero(bonusSummary.totalBonusRevoked));

  sheet.getCell('A6').value = 'TỔNG HỢP VÍ CHÍNH (VÍ HỘI VIÊN)';
  sheet.getCell('A6').font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };
  writeKpiRows(sheet, 7, [
    { label: 'Tổng nạp vào ví chính:', value: numOrZero(realSummary.totalTopup), color: EXCEL_COLORS.PRIMARY },
    { label: 'Tổng chi giờ chơi (gồm Ví chính & Ví khuyến mãi):', value: sessionTotalRevenue, color: EXCEL_COLORS.BANNER },
    { label: 'Tổng chi mua hàng hóa qua ví:', value: numOrZero(overviewSummary.walletServiceRevenue), color: EXCEL_COLORS.BANNER },
    { label: 'Tổng chi mua gói Combo qua ví:', value: numOrZero(overviewSummary.walletComboRevenue), color: EXCEL_COLORS.BANNER },
    { label: 'Hoàn tiền về ví hội viên:', value: numOrZero(realSummary.totalWalletRefund), color: EXCEL_COLORS.PRIMARY },
    { label: 'Thu hồi tiền hoàn từ ví hội viên:', value: numOrZero(realSummary.totalWalletReversal), color: EXCEL_COLORS.ALERT },
    { label: 'Điều chỉnh giảm số dư ví:', value: numOrZero(realSummary.totalWithdraw), color: EXCEL_COLORS.ALERT },
    { label: 'Chênh lệch nạp - chi ròng trên sổ cái ví:', value: numOrZero(realSummary.netWalletFlow), color: EXCEL_COLORS.PRIMARY }
  ]);

  sheet.getCell('A16').value = 'TỔNG HỢP VÍ KHUYẾN MÃI (KHÔNG TÍNH VÀO DOANH THU)';
  sheet.getCell('A16').font = { bold: true, color: { argb: EXCEL_COLORS.BANNER } };
  writeKpiRows(sheet, 17, [
    { label: 'Tổng tiền khuyến mãi đã tặng:', value: numOrZero(bonusSummary.totalBonusIssued), color: EXCEL_COLORS.PRIMARY },
    { label: 'Tổng tiền khuyến mãi đã thu hồi:', value: numOrZero(bonusSummary.totalBonusRevoked), color: EXCEL_COLORS.ALERT },
    { label: 'Biến động ròng ví khuyến mãi:', value: bonusNetChange, color: EXCEL_COLORS.BANNER }
  ]);

  const realRows = walletsTab?.realWallet?.transactions?.rows || [];
  const bonusRows = walletsTab?.bonusWallet?.transactions?.rows || [];
  const nextRow = writeWalletTable(sheet, 21, '1. BIẾN ĐỘNG VÍ HỘI VIÊN', EXCEL_COLORS.PRIMARY, realRows, true);
  writeWalletTable(
    sheet,
    nextRow + 1,
    '2. BIẾN ĐỘNG TIỀN KHUYẾN MÃI (Không tính vào doanh thu)',
    EXCEL_COLORS.PRIMARY,
    bonusRows,
    false
  );
}

function writeSupportRequestsTable(sheet, startRow, supRows) {
  sheet.getCell(`A${startRow}`).value = '1. TỔNG HỢP KHIẾU NẠI, HỖ TRỢ VÀ ĐÁNH GIÁ TRONG KỲ';
  sheet.getCell(`A${startRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const supHeader = sheet.getRow(startRow + 1);
  supHeader.values = [
    'STT',
    'Thời Gian',
    'Nhóm Nguyên Nhân',
    'Hội Viên',
    'Máy / Đơn',
    'Người Xử Lý',
    'Nội Dung & Kết Quả Xử Lý'
  ];
  styleHeaderRow(supHeader, EXCEL_COLORS.PRIMARY);

  const startDataRow = startRow + 2;
  supRows.forEach((req, idx) => {
    const row = sheet.getRow(startDataRow + idx);
    const target = req.computerName || (req.orderId ? `Đơn #${req.orderId}` : '—');
    row.values = [
      idx + 1,
      formatDateTimeLabelVN(req.createdAt),
      translateLabel(SUPPORT_TYPE_LABELS, req.type),
      req.memberName,
      target,
      req.resolverName || '—',
      formatSupportDetailText(req)
    ];
    styleDataRow(row, [], [1, 2]);
  });

  return startDataRow + supRows.length + 1;
}

function writeRefundTransactionsTable(sheet, refundTitleRow, refRows) {
  sheet.getCell(`A${refundTitleRow}`).value = '2. ĐỐI SOÁT HOÀN TIỀN VÀ THU HỒI TIỀN HOÀN';
  sheet.getCell(`A${refundTitleRow}`).font = { bold: true, color: { argb: EXCEL_COLORS.ALERT } };

  const refHeader = sheet.getRow(refundTitleRow + 1);
  refHeader.values = [
    'STT',
    'Thời Gian',
    'Phiếu / Đơn Gốc',
    'Hình Thức',
    'Số Tiền (VNĐ)',
    'Tình Trạng Giao Dịch',
    'Nhân Viên Duyệt',
    'Lý Do Hoàn Tiền'
  ];
  styleHeaderRow(refHeader, EXCEL_COLORS.ALERT);

  const startDataRow = refundTitleRow + 2;
  refRows.forEach((tx, idx) => {
    const row = sheet.getRow(startDataRow + idx);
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

  if (refRows.length > 0) {
    const totalRowIdx = startDataRow + refRows.length;
    const endDataRow = totalRowIdx - 1;
    const totalRow = sheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TỔNG HOÀN THỰC TẾ',
      '',
      '',
      {
        formula: `SUMIF(F${startDataRow}:F${endDataRow},"<>Thu hồi tiền hoàn",E${startDataRow}:E${endDataRow})-SUMIF(F${startDataRow}:F${endDataRow},"Thu hồi tiền hoàn",E${startDataRow}:E${endDataRow})`
      },
      '',
      '',
      ''
    ];
    styleTotalRow(totalRow, [5], [1, 2, 6], EXCEL_COLORS.ALERT);
  }
}

function buildOperationsSheet(workbook, operationsTab, periodText) {
  const sheet = workbook.addWorksheet('5. Khiếu Nại & Hoàn Tiền', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 34 },
    { key: 'c', width: 24 },
    { key: 'd', width: 22 },
    { key: 'e', width: 22 },
    { key: 'f', width: 24 },
    { key: 'g', width: 28 },
    { key: 'h', width: 42 }
  ];

  applyBanner(sheet, 'KHIẾU NẠI, ĐÁNH GIÁ HÀI LÒNG VÀ ĐỐI SOÁT HOÀN TIỀN', periodText, 'A1:H1', 'A2:H2');

  const supSum = operationsTab?.supportSummary || operationsTab?.support?.summary || {};
  const refSum = operationsTab?.refunds?.summary || {};
  writeKpiRows(sheet, 6, [
    { label: 'Điểm hài lòng (CSAT) trong kỳ:', value: `${supSum.averageRating || '0.0'} / 5.0 (${numOrZero(supSum.totalReviews)} lượt)`, isCurrency: false, color: EXCEL_COLORS.BANNER },
    { label: 'Số ca & tổng tiền hoàn từ khiếu nại:', value: `${numOrZero(supSum.complaintRefundCount)} ca — ${numOrZero(supSum.complaintRefundAmount).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: EXCEL_COLORS.ALERT },
    { label: 'Tổng tiền hoàn thực tế trong kỳ (sau thu hồi):', value: numOrZero(refSum.netRefundAmount), color: EXCEL_COLORS.ALERT },
    { label: 'Thu hồi lại từ ca hoàn nhầm:', value: numOrZero(refSum.reversalAmount), color: EXCEL_COLORS.PRIMARY },
    { label: 'Hoàn tiền mặt / Hoàn về Ví hội viên:', value: `${numOrZero(supSum.cashRefundTotal).toLocaleString('vi-VN')} ₫ / ${numOrZero(supSum.walletRefundTotal).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: EXCEL_COLORS.PRIMARY }
  ]);

  const supRows = operationsTab?.support?.requests?.rows || [];
  const refundTitleRow = writeSupportRequestsTable(sheet, 12, supRows);
  const refRows = operationsTab?.refunds?.transactions?.rows || [];
  writeRefundTransactionsTable(sheet, refundTitleRow, refRows);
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
      reportBundle.revenue?.soldCombos || [],
      reportBundle.revenue?.lowStockItems || [],
      periodText
    );
  }
  if (sections.includes('wallets')) {
    buildWalletLedgerSheet(workbook, reportBundle.wallets, reportBundle.overview, periodText);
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