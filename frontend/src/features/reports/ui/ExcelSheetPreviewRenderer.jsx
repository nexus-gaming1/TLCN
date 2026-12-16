import {
  CATEGORY_META,
  SUPPORT_TYPE_LABELS,
  formatVnd,
  formatSignedVnd,
  formatDateTimeVN
} from './reportUiHelpers';

const COL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];

// Giữ đúng 3 phương thức thanh toán chuẩn; trạng thái UNPAID hiển thị tách bạch ở nhãn phụ
const EXCEL_PAYMENT_LABELS = Object.freeze({
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'Chuyển khoản VietQR',
  WALLET: 'Ví hội viên'
});

const TXN_TYPE_LABELS = Object.freeze({ INCOME: 'Thu', EXPENSE: 'Chi' });

const HEADER_TONE = Object.freeze({
  emerald: 'bg-emerald-700 text-white',
  sky: 'bg-sky-700 text-white',
  amber: 'bg-amber-700 text-white',
  rose: 'bg-rose-700 text-white',
  teal: 'bg-teal-700 text-white'
});

const SECTION_TONE = Object.freeze({
  emerald: 'text-emerald-800',
  sky: 'text-sky-800',
  amber: 'text-amber-800',
  rose: 'text-rose-800',
  teal: 'text-teal-800'
});

const ALIGN_CLASS = Object.freeze({
  left: 'text-left',
  center: 'text-center',
  right: 'text-right font-mono'
});

const SPAN_ROW_CLASS = Object.freeze({
  banner: 'bg-slate-900 text-white font-black text-center py-2.5 px-3 border-slate-700',
  subtitle: 'bg-white text-emerald-800 font-extrabold text-center py-2 px-3 border-slate-200',
  meta: 'bg-white font-bold text-slate-800 py-1.5 px-3 border-slate-200',
  metaItalic: 'bg-white italic text-slate-700 py-1.5 px-3 border-slate-200',
  blank: 'bg-white h-3 border-slate-200',
  note: 'bg-amber-50 text-amber-900 italic font-medium py-1.5 px-3 border-slate-200'
});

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

const formatCurrency = (val) => `${formatVnd(val)} ₫`;
const formatSignedCurrency = (val) => `${formatSignedVnd(val)} ₫`;
const textOr = (val, fallback = '—') => val || fallback;
const sumBy = (list, getter) => list.reduce((sum, item) => sum + Number(getter(item) || 0), 0);
const totalLabel = (shown, total, baseLabel = 'TỔNG CỘNG') => (
  total > shown ? `${baseLabel} (mẫu ${shown} dòng)` : baseLabel
);

function sumWalletNet(txRows) {
  return txRows.reduce((sum, tx) => {
    const amt = Number(tx.amount || 0);
    if (tx.type === 'INCOME') return sum + amt;
    if (tx.type === 'EXPENSE') return sum - amt;
    return sum;
  }, 0);
}

function sumRefundNet(refRows) {
  return refRows.reduce((sum, tx) => {
    const amt = Number(tx.amount || 0);
    if (tx.category === 'REFUND') return sum + amt;
    if (tx.category === 'REFUND_REVERSAL') return sum - amt;
    return sum;
  }, 0);
}

function formatStockCell(stockQuantity) {
  const qty = Number.parseInt(stockQuantity || 0, 10);
  return qty <= 0 ? '0 (Hết hàng)' : String(qty);
}

function formatChangeLabel(pct) {
  if (pct === null || pct === undefined) return 'Mới phát sinh / —';
  const prefix = pct > 0 ? '+' : '';
  return `${prefix}${pct}%`;
}

function formatPaymentDisplay(method, paymentStatus) {
  const base = EXCEL_PAYMENT_LABELS[method] || method || '—';
  if (paymentStatus === 'UNPAID') return `${base} (Chưa thu tiền)`;
  return base;
}

function formatSupportDetail(req) {
  const body = req.description || req.title || '—';
  const rated = req.rating ? `${req.rating}★ - ${body}` : body;
  if (req.resolutionNote) return `${rated} | Xử lý: ${req.resolutionNote}`;
  return rated;
}

function formatRefundStatus(tx) {
  if (tx.category !== 'REFUND') return 'Giao dịch thu hồi hủy hoàn';
  return tx.isReversed ? 'Đã bị hủy hoàn' : 'Đã hoàn tiền';
}

function formatRefundOrigin(tx) {
  const parts = [];
  if (tx.ticketId) parts.push(`Phiếu #${tx.ticketId}`);
  if (tx.orderId) parts.push(`Đơn #${tx.orderId}`);
  return parts.join(' • ') || '—';
}

function formatPrevRangeLabel(comp) {
  if (comp?.previousStartDate && comp?.previousEndDate) {
    const prefix = comp.comparisonLabel || 'Kỳ Trước';
    return `${prefix} (${comp.previousStartDate} - ${comp.previousEndDate})`;
  }
  return 'Kỳ Trước (VNĐ)';
}

function makeCells(values, rightCols = [], centerCols = []) {
  return values.map((text, pos) => {
    const colNum = pos + 1;
    let align = 'left';
    if (rightCols.includes(colNum)) align = 'right';
    else if (centerCols.includes(colNum)) align = 'center';
    return { col: COL_LETTERS[pos], text: text ?? '—', align };
  });
}

const makeHeader = (id, tone, labels) => ({ id, kind: 'header', tone, cells: makeCells(labels) });
const makeTotalRow = (id, tone, values, rightCols, centerCols) => ({
  id,
  kind: 'total',
  tone,
  cells: makeCells(values, rightCols, centerCols)
});

function makeMetaRows(title, periodText, exportedAtText) {
  return [
    { id: 'r-banner', kind: 'banner', text: 'HỆ THỐNG QUẢN LÝ PHÒNG MÁY NEXUS CLOUD CYBER OS' },
    { id: 'r-title', kind: 'subtitle', text: title },
    { id: 'r-period', kind: 'meta', text: `Kỳ báo cáo: ${periodText}` },
    { id: 'r-exported', kind: 'metaItalic', text: `Thời gian xuất: ${exportedAtText}` },
    { id: 'r-gap-top', kind: 'blank' }
  ];
}

function makeMoreRow(id, shownCount, totalCount) {
  const remaining = totalCount - shownCount;
  if (remaining <= 0) return [];
  return [{
    id,
    kind: 'note',
    text: `Đang xem trước ${shownCount}/${totalCount.toLocaleString('vi-VN')} dòng mẫu — còn ${remaining.toLocaleString('vi-VN')} dòng nữa sẽ có đủ trong file .xlsx.`
  }];
}

function makeEmptyRow(id, message) {
  return [{ id, kind: 'note', text: message }];
}

function ExcelSpanRow({ row, colCount }) {
  if (row.kind === 'section') {
    const toneCls = SECTION_TONE[row.tone] || 'text-slate-900';
    return (
      <td colSpan={colCount} className={`bg-slate-50 font-black text-xs py-2 px-3 border border-slate-200 ${toneCls}`}>
        {row.text}
      </td>
    );
  }
  if (row.kind === 'kpi') {
    const toneCls = SECTION_TONE[row.tone] || 'text-slate-900';
    return (
      <>
        <td className="bg-white border border-slate-200" />
        <td colSpan={2} className="bg-white font-bold text-slate-800 text-xs py-1.5 px-3 border border-slate-200">
          {row.label}
        </td>
        <td colSpan={colCount - 3} className={`bg-white font-mono font-bold text-xs py-1.5 px-3 border border-slate-200 ${toneCls}`}>
          {row.value}
        </td>
      </>
    );
  }
  const styleCls = SPAN_ROW_CLASS[row.kind] || SPAN_ROW_CLASS.meta;
  return (
    <td colSpan={colCount} className={`text-xs border ${styleCls}`}>
      {textOr(row.text, '')}
    </td>
  );
}

function resolveCellClass(row, cell) {
  if (row.kind === 'header') {
    const toneCls = HEADER_TONE[row.tone] || 'bg-slate-800 text-white';
    return `${toneCls} font-bold text-center whitespace-nowrap py-2 px-2.5 border border-slate-300 text-xs`;
  }
  if (row.kind === 'total') {
    const toneCls = SECTION_TONE[row.tone] || 'text-slate-900';
    return `bg-slate-100 font-black whitespace-nowrap py-1.5 px-2.5 border border-slate-300 text-xs ${toneCls} ${ALIGN_CLASS[cell.align]}`;
  }
  return `bg-white text-slate-800 whitespace-nowrap py-1.5 px-2.5 border border-slate-200 text-xs ${ALIGN_CLASS[cell.align]}`;
}

function ExcelCellRow({ row, colCount }) {
  const padCols = colCount - row.cells.length;
  return (
    <>
      {row.cells.map((cell) => (
        <td key={`${row.id}-${cell.col}`} className={resolveCellClass(row, cell)}>
          {cell.text}
        </td>
      ))}
      {padCols > 0 && <td colSpan={padCols} className="bg-slate-50/50 border border-slate-200" />}
    </>
  );
}

function ExcelGridTable({ colCount, rows }) {
  const letters = COL_LETTERS.slice(0, colCount);
  const numberedRows = rows.map((row, idx) => ({ row, rowNumber: idx + 1 }));

  return (
    <div className="border border-slate-300 rounded-xl overflow-hidden bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-mono">
              <th className="w-10 py-1.5 px-2 border border-slate-300 text-center font-bold select-none" aria-label="Số thứ tự dòng" />
              {letters.map((letter) => (
                <th key={letter} className="py-1.5 px-2.5 border border-slate-300 text-center font-bold select-none">
                  {letter}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {numberedRows.map(({ row, rowNumber }) => {
              const isTabular = row.kind === 'header' || row.kind === 'data' || row.kind === 'total';
              return (
                <tr key={row.id}>
                  <td className="bg-slate-100 text-slate-700 font-mono text-center py-1 px-2 border border-slate-300 select-none">
                    {rowNumber}
                  </td>
                  {isTabular ? <ExcelCellRow row={row} colCount={colCount} /> : <ExcelSpanRow row={row} colCount={colCount} />}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function buildChartTotalRow(allChart, shownLen) {
  if (allChart.length === 0) return [];
  const label = allChart.length > shownLen ? 'TỔNG CỘNG (toàn kỳ)' : 'TỔNG CỘNG';
  return [
    makeTotalRow('ov-ch-total', 'emerald', [
      '', label,
      formatCurrency(sumBy(allChart, (c) => c.topupRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.serviceRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.totalRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.sessionWalletRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.walletServiceRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.walletComboRevenue)),
      formatCurrency(sumBy(allChart, (c) => c.totalWalletConsumption))
    ], [3, 4, 5, 6, 7, 8, 9], [1, 2])
  ];
}

function OverviewSheetPreview({ overview, periodText, exportedAtText }) {
  const summary = overview?.summary || {};
  const prev = overview?.comparison?.previous || {};
  const pct = overview?.comparison?.changePercent || {};
  const sb = overview?.sessionBreakdown || {};
  const local = sb.local || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const remote = sb.remote || { sessionCount: 0, totalHours: 0, hoursSharePercent: 0, revenue: 0 };
  const totalSessions = Number(local.sessionCount || 0) + Number(remote.sessionCount || 0);
  const totalHours = sb.totalHours ?? Number((Number(local.totalHours || 0) + Number(remote.totalHours || 0)).toFixed(1));
  const totalSesRev = Number(local.revenue || 0) + Number(remote.revenue || 0);
  const isHourly = overview?.chartGranularity === 'hourly';
  const allChart = overview?.chartData || [];
  const sampleChart = allChart.slice(0, 5);

  const rows = [
    ...makeMetaRows('BÁO CÁO TỔNG QUAN DOANH THU & ĐỐI SOÁT CHỐT CA', periodText, exportedAtText),
    { id: 'ov-s1', kind: 'section', tone: 'emerald', text: '1. TỔNG HỢP DÒNG TIỀN THỰC THU VÀ SO SÁNH KỲ TRƯỚC' },
    makeHeader('ov-h1', 'emerald', ['STT', 'Chỉ Tiêu', 'Kỳ Hiện Tại (VNĐ)', formatPrevRangeLabel(overview?.comparison), 'Tăng / Giảm']),
    ...OVERVIEW_KPI_DEFS.map((item, i) => ({
      id: `ov-kpi-${item.key}`,
      kind: 'data',
      cells: makeCells([i + 1, item.label, formatCurrency(summary[item.key]), formatCurrency(prev[item.key]), formatChangeLabel(pct[item.key])], [3, 4], [1, 5])
    })),
    { id: 'ov-gap-1', kind: 'blank' },
    { id: 'ov-s2', kind: 'section', tone: 'sky', text: '2. THỐNG KÊ GIỜ CHƠI TẠI QUÁN VÀ THUÊ MÁY TỪ XA' },
    makeHeader('ov-h2', 'sky', ['STT', 'Hình Thức Chơi', 'Số Phiên', 'Tổng Giờ Chơi', 'Tỷ Trọng Giờ', 'Doanh Thu Giờ Chơi (VNĐ)']),
    ...[
      { id: 'local', label: 'Chơi trực tiếp tại quán', ...local },
      { id: 'remote', label: 'Thuê máy từ xa', ...remote }
    ].map((s, i) => ({
      id: `ov-ses-${s.id}`,
      kind: 'data',
      cells: makeCells([i + 1, s.label, s.sessionCount, `${s.totalHours} giờ`, `${s.hoursSharePercent}%`, formatCurrency(s.revenue)], [6], [1, 3, 4, 5])
    })),
    makeTotalRow('ov-ses-total', 'sky', ['', 'TỔNG CỘNG', totalSessions, `${totalHours} giờ`, '100%', formatCurrency(totalSesRev)], [6], [1, 3, 4, 5]),
    { id: 'ov-gap-2', kind: 'blank' },
    {
      id: 'ov-s3',
      kind: 'section',
      tone: 'emerald',
      text: isHourly
        ? '3. DOANH THU TIỀN THẬT VÀ TIÊU THỤ QUA VÍ THEO KHUNG GIỜ'
        : '3. DOANH THU TIỀN THẬT VÀ TIÊU THỤ QUA VÍ THEO NGÀY'
    },
    makeHeader('ov-h3', 'emerald', [
      'STT', isHourly ? 'Khung Giờ' : 'Ngày', 'Tiền Nạp Tài Khoản (VNĐ)', 'Tiền Trả Trực Tiếp Đơn Hàng (VNĐ)',
      'Tổng Dòng Tiền Thực Thu (VNĐ)', 'Tiền Sử Dụng Máy Qua Ví (VNĐ)', 'Tiền Mua Hàng Qua Ví (VNĐ)',
      'Tiền Mua Combo Qua Ví (VNĐ)', 'Tổng Tiêu Thụ Qua Ví (VNĐ)'
    ]),
    ...sampleChart.map((item, i) => ({
      id: `ov-ch-${item.date || item.displayDate}`,
      kind: 'data',
      cells: makeCells([
        i + 1, isHourly ? item.displayDate : item.date,
        formatCurrency(item.topupRevenue), formatCurrency(item.serviceRevenue), formatCurrency(item.totalRevenue),
        formatCurrency(item.sessionWalletRevenue), formatCurrency(item.walletServiceRevenue),
        formatCurrency(item.walletComboRevenue), formatCurrency(item.totalWalletConsumption)
      ], [3, 4, 5, 6, 7, 8, 9], [1, 2])
    })),
    ...buildChartTotalRow(allChart, sampleChart.length),
    ...(sampleChart.length === 0 ? makeEmptyRow('ov-empty', 'Chưa có dữ liệu doanh thu theo mốc thời gian trong kỳ.') : []),
    ...makeMoreRow('ov-more', sampleChart.length, allChart.length)
  ];

  return <ExcelGridTable colCount={9} rows={rows} />;
}

function RevenueSheetPreview({ overview, revenue, periodText, exportedAtText }) {
  const methods = overview?.analytics?.goodsComboPaymentMethods || [];
  const orders = (revenue?.serviceOrders?.rows || []).slice(0, 5);
  const totalOrders = revenue?.serviceOrders?.total ?? orders.length;

  const rows = [
    ...makeMetaRows('CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ, COMBO VÀ PHƯƠNG THỨC THANH TOÁN', periodText, exportedAtText),
    { id: 'rv-s1', kind: 'section', tone: 'sky', text: '1. CƠ CẤU THANH TOÁN HÀNG HÓA VÀ COMBO' },
    makeHeader('rv-h1', 'sky', ['STT', 'Phương Thức Thanh Toán', 'Tỷ Trọng', 'Tổng Tiền (VNĐ)']),
    ...methods.map((pm, i) => ({
      id: `rv-pm-${pm.method}`,
      kind: 'data',
      cells: makeCells([i + 1, formatPaymentDisplay(pm.method), `${textOr(pm.percentage, 0)}%`, formatCurrency(pm.total)], [4], [1, 3])
    })),
    ...(methods.length > 0
      ? [makeTotalRow('rv-pm-total', 'sky', ['', 'TỔNG CỘNG', '100%', formatCurrency(sumBy(methods, (m) => m.total))], [4], [1, 3])]
      : makeEmptyRow('rv-pm-empty', 'Chưa phát sinh thanh toán Hàng hóa & Combo trong kỳ.')),
    { id: 'rv-gap', kind: 'blank' },
    { id: 'rv-s2', kind: 'section', tone: 'emerald', text: '2. CHI TIẾT ĐƠN HÀNG HÓA, DỊCH VỤ VÀ COMBO TRONG KỲ' },
    makeHeader('rv-h2', 'emerald', ['STT', 'Mã Đơn', 'Thời Gian', 'Hội Viên / Máy', 'Danh Sách Món Đặt', 'Hình Thức Thanh Toán', 'Tổng Tiền (VNĐ)', 'Nhân Viên']),
    ...orders.map((ord, i) => {
      const target = ord.computerName ? `${ord.memberName} (${ord.computerName})` : `${ord.memberName} (Tại quầy)`;
      return {
        id: `rv-ord-${ord.orderId}`,
        kind: 'data',
        cells: makeCells([
          i + 1, textOr(ord.orderCode, `#${ord.orderId}`), formatDateTimeVN(ord.createdAt), target,
          textOr(ord.itemsSummary), formatPaymentDisplay(ord.paymentMethod, ord.paymentStatus), formatCurrency(ord.totalAmount), textOr(ord.staffName, 'Hệ thống')
        ], [7], [1, 2, 3])
      };
    }),
    ...(orders.length > 0
      ? [makeTotalRow('rv-ord-total', 'emerald', ['', totalLabel(orders.length, totalOrders), '', '', '', '', formatCurrency(sumBy(orders, (o) => o.totalAmount)), ''], [7], [1, 2, 3])]
      : makeEmptyRow('rv-ord-empty', 'Chưa có đơn hàng hóa, dịch vụ hoặc Combo trong kỳ.')),
    ...makeMoreRow('rv-ord-more', orders.length, totalOrders)
  ];

  return <ExcelGridTable colCount={8} rows={rows} />;
}

function buildSoldTotalRow(allSold, shownLen) {
  if (allSold.length === 0) return [];
  const label = allSold.length > shownLen ? 'TỔNG CỘNG (toàn kỳ)' : 'TỔNG CỘNG';
  return [
    makeTotalRow('it-sold-total', 'amber', [
      '', label, '', '',
      sumBy(allSold, (x) => x.grossQuantity),
      sumBy(allSold, (x) => x.comboIncludedQuantity),
      sumBy(allSold, (x) => x.refundedQuantity),
      '',
      sumBy(allSold, (x) => x.netSoldQuantity),
      sumBy(allSold, (x) => (x.trackInventory ? x.restockedQuantity : 0)),
      sumBy(allSold, (x) => (x.trackInventory ? x.discardedQuantity : 0)),
      '100%',
      formatCurrency(sumBy(allSold, (x) => x.netRevenue))
    ], [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  ];
}

function SoldItemsSheetPreview({ revenue, periodText, exportedAtText }) {
  const allSold = revenue?.soldItems || [];
  const sampleSold = allSold.slice(0, 5);
  const allLow = revenue?.lowStockItems || [];
  const sampleLow = allLow.slice(0, 5);

  const rows = [
    ...makeMetaRows('DANH SÁCH HÀNG HÓA ĐÃ BÁN & KIỂM SOÁT TỒN KHO', periodText, exportedAtText),
    { id: 'it-s1', kind: 'section', tone: 'amber', text: '1. TỔNG HỢP HÀNG HÓA BÁN RA & HOÀN KHO' },
    makeHeader('it-h1', 'amber', [
      'STT', 'Tên Mặt Hàng', 'Danh Mục', 'Quản Lý Kho', 'Tổng Xuất Bán', 'Kèm Gói Combo', 'Đã Hoàn',
      'Tỷ Lệ Hoàn', 'Bán Thực Tế', 'Nhập Lại Kho', 'Hủy Bỏ', 'Tỷ Trọng DT', 'Doanh Thu Thực (VNĐ)'
    ]),
    ...sampleSold.map((item, i) => ({
      id: `it-sold-${item.itemId}`,
      kind: 'data',
      cells: makeCells([
        i + 1, item.name, item.categoryName, item.trackInventory ? 'Hàng đóng gói' : 'Món chế biến',
        item.grossQuantity, item.comboIncludedQuantity, item.refundedQuantity, `${textOr(item.refundRatePercent, 0)}%`,
        item.netSoldQuantity, item.trackInventory ? item.restockedQuantity : '-', item.trackInventory ? item.discardedQuantity : '-',
        `${textOr(item.revenueSharePercent, 0)}%`, formatCurrency(item.netRevenue)
      ], [13], [1, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    })),
    ...buildSoldTotalRow(allSold, sampleSold.length),
    ...(sampleSold.length === 0 ? makeEmptyRow('it-sold-empty', 'Chưa có mặt hàng nào phát sinh bán trong kỳ.') : []),
    ...makeMoreRow('it-sold-more', sampleSold.length, allSold.length),
    { id: 'it-gap', kind: 'blank' },
    { id: 'it-s2', kind: 'section', tone: 'rose', text: '2. CẢNH BÁO HÀNG TỒN KHO THẤP (CẦN NHẬP THÊM)' },
    makeHeader('it-h2', 'rose', ['STT', 'Tên Mặt Hàng', 'Danh Mục', 'Tồn Kho Hiện Tại', 'Đơn Giá (VNĐ)']),
    ...sampleLow.map((item, i) => ({
      id: `it-low-${item.itemId}`,
      kind: 'data',
      cells: makeCells([
        i + 1, item.name, item.categoryName, formatStockCell(item.stockQuantity), formatCurrency(item.price)
      ], [5], [1, 4])
    })),
    ...(sampleLow.length === 0 ? makeEmptyRow('it-low-empty', 'Tồn kho ổn định — không có mặt hàng đóng gói nào dưới ngưỡng cảnh báo.') : []),
    ...makeMoreRow('it-low-more', sampleLow.length, allLow.length)
  ];

  return <ExcelGridTable colCount={13} rows={rows} />;
}

function buildWalletSectionRows(prefix, tone, title, cols, txRows, totalCount, emptyText) {
  const dataRows = txRows.map((tx, i) => ({
    id: `${prefix}-${tx.transactionId}`,
    kind: 'data',
    cells: makeCells([
      i + 1, formatDateTimeVN(tx.createdAt), CATEGORY_META[tx.category]?.label || textOr(tx.category, 'Khác'),
      TXN_TYPE_LABELS[tx.type] || textOr(tx.type), formatPaymentDisplay(tx.paymentMethod),
      formatCurrency(tx.amount), textOr(tx.memberName), textOr(tx.staffName, 'Hệ thống'), textOr(tx.notes || tx.description, '')
    ], [6], [1, 2, 4])
  }));
   const footerRows = txRows.length > 0
    ? [makeTotalRow(
      `${prefix}-total`,
      tone,
      ['', totalLabel(txRows.length, totalCount, 'CHÊNH LỆCH THU - CHI'), '', '', '', formatSignedCurrency(sumWalletNet(txRows)), '', '', ''],
      [6],
      [1, 2, 4]
    )]
    : makeEmptyRow(`${prefix}-empty`, emptyText);

  return [
    { id: `${prefix}-s`, kind: 'section', tone, text: title },
    makeHeader(`${prefix}-h`, tone, cols),
    ...dataRows,
    ...footerRows,
    ...makeMoreRow(`${prefix}-more`, txRows.length, totalCount)
  ];
}

function WalletLedgerSheetPreview({ wallets, periodText, exportedAtText }) {
  const realSum = wallets?.realWallet?.summary || {};
  const bonusSum = wallets?.bonusWallet?.summary || {};
  const realRows = (wallets?.realWallet?.transactions?.rows || []).slice(0, 5);
  const realTotal = wallets?.realWallet?.transactions?.total ?? realRows.length;
  const bonusRows = (wallets?.bonusWallet?.transactions?.rows || []).slice(0, 5);
  const bonusTotal = wallets?.bonusWallet?.transactions?.total ?? bonusRows.length;
  const cols = ['STT', 'Thời Gian', 'Danh Mục', 'Thu / Chi', 'Phương Thức', 'Số Tiền (VNĐ)', 'Hội Viên', 'Nhân Viên', 'Lý Do / Ghi Chú'];

  const rows = [
    ...makeMetaRows('BIẾN ĐỘNG VÍ HỘI VIÊN VÀ TIỀN KHUYẾN MÃI', periodText, exportedAtText),
    { id: 'wl-k1', kind: 'kpi', tone: 'sky', label: 'Chênh lệch nạp - chi trong kỳ (Ví hội viên):', value: formatCurrency(realSum.netWalletFlow) },
    { id: 'wl-k2', kind: 'kpi', tone: 'teal', label: 'Tiền khuyến mãi đã tặng trong kỳ:', value: formatCurrency(bonusSum.totalBonusIssued) },
    { id: 'wl-k3', kind: 'kpi', tone: 'rose', label: 'Tiền khuyến mãi đã thu hồi trong kỳ:', value: formatCurrency(bonusSum.totalBonusRevoked) },
    { id: 'wl-g1', kind: 'blank' },
    ...buildWalletSectionRows('wl-r', 'sky', '1. BIẾN ĐỘNG VÍ HỘI VIÊN', cols, realRows, realTotal, 'Chưa có biến động Ví hội viên trong kỳ.'),
    { id: 'wl-g2', kind: 'blank' },
    ...buildWalletSectionRows('wl-b', 'teal', '2. BIẾN ĐỘNG TIỀN KHUYẾN MÃI (Không tính vào doanh thu)', cols, bonusRows, bonusTotal, 'Chưa có giao dịch tiền khuyến mãi trong kỳ.')
  ];

  return <ExcelGridTable colCount={9} rows={rows} />;
}

function OperationsSheetPreview({ operations, periodText, exportedAtText }) {
  const supSum = operations?.supportSummary || operations?.support?.summary || {};
  const supRows = (operations?.support?.requests?.rows || []).slice(0, 5);
  const supTotal = operations?.support?.requests?.total ?? supRows.length;
  const refRows = (operations?.refunds?.transactions?.rows || []).slice(0, 5);
  const refTotal = operations?.refunds?.transactions?.total ?? refRows.length;

  const rows = [
    ...makeMetaRows('KHIẾU NẠI, ĐÁNH GIÁ HÀI LÒNG VÀ ĐỐI SOÁT HOÀN TIỀN', periodText, exportedAtText),
    { id: 'op-k1', kind: 'kpi', tone: 'amber', label: 'Điểm hài lòng (CSAT) trong kỳ:', value: `${textOr(supSum.averageRating, '0.0')} / 5.0 (${textOr(supSum.totalReviews, 0)} lượt)` },
    { id: 'op-k2', kind: 'kpi', tone: 'rose', label: 'Số ca & tổng tiền hoàn từ khiếu nại:', value: `${textOr(supSum.complaintRefundCount, 0)} ca — ${formatCurrency(supSum.complaintRefundAmount)}` },
    { id: 'op-k3', kind: 'kpi', tone: 'sky', label: 'Hoàn tiền mặt / Hoàn về Ví hội viên:', value: `${formatCurrency(supSum.cashRefundTotal)} / ${formatCurrency(supSum.walletRefundTotal)}` },
    { id: 'op-g1', kind: 'blank' },
    { id: 'op-s1', kind: 'section', tone: 'sky', text: '1. TỔNG HỢP KHIẾU NẠI, HỖ TRỢ VÀ ĐÁNH GIÁ TRONG KỲ' },
    makeHeader('op-h1', 'sky', ['STT', 'Thời Gian', 'Nhóm Nguyên Nhân', 'Hội Viên', 'Máy / Đơn', 'Người Xử Lý', 'Nội Dung & Kết Quả Xử Lý']),
    ...supRows.map((req, i) => {
      const target = req.computerName || (req.orderId ? `Đơn #${req.orderId}` : '—');
      return {
        id: `op-sup-${req.requestId}`,
        kind: 'data',
        cells: makeCells([
          i + 1, formatDateTimeVN(req.createdAt), SUPPORT_TYPE_LABELS[req.type] || textOr(req.type),
          textOr(req.memberName), target, textOr(req.resolverName), formatSupportDetail(req)
        ], [], [1, 2])
      };
    }),
    ...(supRows.length === 0 ? makeEmptyRow('op-sup-empty', 'Chưa ghi nhận phiếu khiếu nại, hỗ trợ hoặc đánh giá trong kỳ.') : []),
    ...makeMoreRow('op-sup-more', supRows.length, supTotal),
    { id: 'op-g2', kind: 'blank' },
    { id: 'op-s2', kind: 'section', tone: 'rose', text: '2. ĐỐI SOÁT HOÀN TIỀN VÀ HỦY HOÀN TIỀN' },
    makeHeader('op-h2', 'rose', ['STT', 'Thời Gian', 'Phiếu / Đơn Gốc', 'Hình Thức', 'Số Tiền (VNĐ)', 'Tình Trạng Giao Dịch', 'Nhân Viên Duyệt', 'Lý Do Hoàn Tiền']),
    ...refRows.map((tx, i) => ({
      id: `op-ref-${tx.transactionId}`,
      kind: 'data',
      cells: makeCells([
        i + 1, formatDateTimeVN(tx.createdAt), formatRefundOrigin(tx), formatPaymentDisplay(tx.paymentMethod),
        formatCurrency(tx.amount), formatRefundStatus(tx), textOr(tx.staffName, 'Hệ thống'), textOr(tx.notes || tx.description, '')
      ], [5], [1, 2, 6])
    })),
    ...(refRows.length > 0
      ? [makeTotalRow(
        'op-ref-total',
        'rose',
        ['', totalLabel(refRows.length, refTotal, 'TỔNG HOÀN THỰC TẾ'), '', '', formatCurrency(sumRefundNet(refRows)), '', '', ''],
        [5],
        [1, 2, 6]
      )]
      : makeEmptyRow('op-ref-empty', 'Chưa phát sinh giao dịch hoàn tiền hoặc hủy hoàn trong kỳ.')),
    ...makeMoreRow('op-ref-more', refRows.length, refTotal)
  ];

  return <ExcelGridTable colCount={8} rows={rows} />;
}

export default function ExcelSheetPreviewRenderer({ activeSheet, previewData, periodText, exportedAtText }) {
  if (activeSheet === 'overview') {
    return <OverviewSheetPreview overview={previewData?.overview} periodText={periodText} exportedAtText={exportedAtText} />;
  }
  if (activeSheet === 'revenue') {
    return <RevenueSheetPreview overview={previewData?.overview} revenue={previewData?.revenue} periodText={periodText} exportedAtText={exportedAtText} />;
  }
  if (activeSheet === 'items') {
    return <SoldItemsSheetPreview revenue={previewData?.revenue} periodText={periodText} exportedAtText={exportedAtText} />;
  }
  if (activeSheet === 'wallets') {
    return <WalletLedgerSheetPreview wallets={previewData?.wallets} periodText={periodText} exportedAtText={exportedAtText} />;
  }
  return <OperationsSheetPreview operations={previewData?.operations} periodText={periodText} exportedAtText={exportedAtText} />;
}