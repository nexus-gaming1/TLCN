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
  { key: 'totalCashOutflow', label: 'Tổng hoàn và chi thực tế' },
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

  return lastDataRow + 3;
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

function writeGoodsComboPaymentTable(sheet, methods) {
  sheet.getCell('A6').value = '1. CƠ CẤU THANH TOÁN HÀNG HÓA VÀ COMBO';
  sheet.getCell('A6').font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

  const pmHeader = sheet.getRow(7);
  pmHeader.values = ['STT', 'Phương Thức Thanh Toán', 'Tỷ Trọng', 'Tổng Tiền (VNĐ)'];
  styleHeaderRow(pmHeader, EXCEL_COLORS.PRIMARY);

  const startDataRow = 8;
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

  return 10;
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
    { key: 'b', width: 14 },
    { key: 'c', width: 22 },
    { key: 'd', width: 24 },
    { key: 'e', width: 42 },
    { key: 'f', width: 24 },
    { key: 'g', width: 20 },
    { key: 'h', width: 22 }
  ];

  applyBanner(sheet, 'CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ, COMBO VÀ PHƯƠNG THỨC THANH TOÁN', periodText, 'A1:H1', 'A2:H2');
  const methods = overview.analytics?.goodsComboPaymentMethods || [];
  const nextRow = writeGoodsComboPaymentTable(sheet, methods);
  const orders = revenueTab?.serviceOrders?.rows || [];
  writeServiceOrdersTable(sheet, nextRow, orders);
}

function writeLowStockSection(sheet, startRow, lowStockItems) {
  sheet.getCell(`A${startRow}`).value = '2. CẢNH BÁO HÀNG TỒN KHO THẤP (CẦN NHẬP THÊM)';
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

function buildSoldItemsSheet(workbook, soldItems, lowStockItems, periodText) {
  const sheet = workbook.addWorksheet('3. Hàng Hóa Đã Bán', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 28 },
    { key: 'c', width: 18 },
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

  applyBanner(sheet, 'DANH SÁCH HÀNG HÓA ĐÃ BÁN & KIỂM SOÁT TỒN KHO', periodText, 'A1:M1', 'A2:M2');

  sheet.getCell('A6').value = '1. TỔNG HỢP HÀNG HÓA BÁN RA & HOÀN KHO';
  sheet.getCell('A6').font = { bold: true, color: { argb: EXCEL_COLORS.PRIMARY } };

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
  styleHeaderRow(headerRow, EXCEL_COLORS.PRIMARY);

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
      `${numOrZero(item.refundRatePercent)}%`,
      item.netSoldQuantity,
      item.trackInventory ? item.restockedQuantity : '-',
      item.trackInventory ? item.discardedQuantity : '-',
      `${numOrZero(item.revenueSharePercent)}%`,
      item.netRevenue
    ];
    styleDataRow(row, [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  const nextRow = rows.length > 0
    ? writeSoldItemsTotalRow(sheet, startDataRow, rows.length)
    : startDataRow + 2;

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
        formula: `SUMIF(D${startDataRow}:D${endDataRow},"Thu",F${startDataRow}:F${endDataRow})-SUMIF(D${startDataRow}:D${endDataRow},"Chi",F${startDataRow}:F${endDataRow})`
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

function buildWalletLedgerSheet(workbook, walletsTab, periodText) {
  const sheet = workbook.addWorksheet('4. Ví Hội Viên & Khuyến Mãi', { views: [{ showGridLines: true }] });
  sheet.columns = [
    { key: 'a', width: 8 },
    { key: 'b', width: 22 },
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
  writeKpiRows(sheet, 6, [
    { label: 'Chênh lệch nạp - chi trong kỳ (Ví hội viên):', value: numOrZero(realSummary.netWalletFlow), color: EXCEL_COLORS.PRIMARY },
    { label: 'Tiền khuyến mãi đã tặng trong kỳ:', value: numOrZero(bonusSummary.totalBonusIssued), color: EXCEL_COLORS.BANNER },
    { label: 'Tiền khuyến mãi đã thu hồi trong kỳ:', value: numOrZero(bonusSummary.totalBonusRevoked), color: EXCEL_COLORS.ALERT }
  ]);

  const realRows = walletsTab?.realWallet?.transactions?.rows || [];
  const bonusRows = walletsTab?.bonusWallet?.transactions?.rows || [];
  const nextRow = writeWalletTable(sheet, 10, '1. BIẾN ĐỘNG VÍ HỘI VIÊN', EXCEL_COLORS.PRIMARY, realRows);
  writeWalletTable(
    sheet,
    nextRow + 1,
    '2. BIẾN ĐỘNG TIỀN KHUYẾN MÃI (Không tính vào doanh thu)',
    EXCEL_COLORS.PRIMARY,
    bonusRows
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
  sheet.getCell(`A${refundTitleRow}`).value = '2. ĐỐI SOÁT HOÀN TIỀN VÀ HỦY HOÀN TIỀN';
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
        formula: `SUMIF(F${startDataRow}:F${endDataRow},"<>Giao dịch thu hồi hủy hoàn",E${startDataRow}:E${endDataRow})-SUMIF(F${startDataRow}:F${endDataRow},"Giao dịch thu hồi hủy hoàn",E${startDataRow}:E${endDataRow})`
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
  writeKpiRows(sheet, 6, [
    { label: 'Điểm hài lòng (CSAT) trong kỳ:', value: `${supSum.averageRating || '0.0'} / 5.0 (${numOrZero(supSum.totalReviews)} lượt)`, isCurrency: false, color: EXCEL_COLORS.BANNER },
    { label: 'Số ca & tổng tiền hoàn từ khiếu nại:', value: `${numOrZero(supSum.complaintRefundCount)} ca — ${numOrZero(supSum.complaintRefundAmount).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: EXCEL_COLORS.ALERT },
    { label: 'Hoàn tiền mặt / Hoàn về Ví hội viên:', value: `${numOrZero(supSum.cashRefundTotal).toLocaleString('vi-VN')} ₫ / ${numOrZero(supSum.walletRefundTotal).toLocaleString('vi-VN')} ₫`, isCurrency: false, color: EXCEL_COLORS.PRIMARY }
  ]);

  const supRows = operationsTab?.support?.requests?.rows || [];
  const refundTitleRow = writeSupportRequestsTable(sheet, 10, supRows);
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