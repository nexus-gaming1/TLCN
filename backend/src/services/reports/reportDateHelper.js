const { ValidationError } = require('../../utils/errors');

const DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
const ALLOWED_PRESETS = new Set(['today', 'yesterday', 'this_week', 'this_month', '7d', '30d', 'custom']);

const HOURLY_SLOTS = Object.freeze([
  { key: '00-04', label: '00h - 04h' },
  { key: '04-08', label: '04h - 08h' },
  { key: '08-12', label: '08h - 12h' },
  { key: '12-16', label: '12h - 16h' },
  { key: '16-20', label: '16h - 20h' },
  { key: '20-24', label: '20h - 24h' }
]);

function formatDateVN(date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
}

function formatDateTimeVN(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const pick = (type) => parts.find((p) => p.type === type)?.value || '00';
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}:${pick('second')}`;
}

function formatDisplayDateVN(date) {
  const parts = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit'
  }).formatToParts(date);
  const day = parts.find((p) => p.type === 'day')?.value || '';
  const month = parts.find((p) => p.type === 'month')?.value || '';
  return `${day}/${month}`;
}

function formatFullDateVN(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).formatToParts(date);
  const pick = (type) => parts.find((p) => p.type === type)?.value || '';
  return `${pick('day')}/${pick('month')}/${pick('year')}`;
}

function formatHourVN(date) {
  const rawHour = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    hourCycle: 'h23'
  }).format(date);
  const parsed = Number.parseInt(rawHour, 10);
  if (Number.isNaN(parsed)) return 0;
  return parsed % 24;
}

function parsePositiveInt(rawValue, fallback, maxVal = 10000) {
  const parsed = Number.parseInt(rawValue, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, maxVal);
}

function parseSingleDateTimeVN(rawText, isEnd) {
  const clean = String(rawText).trim();
  if (!DATE_INPUT_REGEX.test(clean)) {
    throw new ValidationError(
      'Định dạng thời gian không hợp lệ. Vui lòng dùng YYYY-MM-DD hoặc YYYY-MM-DDTHH:mm:ss.'
    );
  }

  const datePart = clean.slice(0, 10);
  const timePart = clean.length > 10 ? clean.slice(11) : '';
  let normalizedTime = isEnd ? '23:59:59.999' : '00:00:00.000';

  if (timePart.length === 5) {
    normalizedTime = isEnd ? `${timePart}:59.999` : `${timePart}:00.000`;
  } else if (timePart.length === 8) {
    normalizedTime = isEnd ? `${timePart}.999` : `${timePart}.000`;
  }

  const parsed = new Date(`${datePart}T${normalizedTime}+07:00`);
  if (Number.isNaN(parsed.getTime()) || formatDateVN(parsed) !== datePart) {
    throw new ValidationError('Ngày hoặc giờ bắt đầu/kết thúc không tồn tại trên lịch.');
  }
  return parsed;
}

function resolveCustomDateRange(startDateStr, endDateStr) {
  const startDate = parseSingleDateTimeVN(startDateStr, false);
  const endDate = parseSingleDateTimeVN(endDateStr, true);

  if (startDate > endDate) {
    throw new ValidationError('Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.');
  }

  const startNoon = new Date(`${formatDateVN(startDate)}T12:00:00.000+07:00`);
  const endNoon = new Date(`${formatDateVN(endDate)}T12:00:00.000+07:00`);
  const parsedDays = Math.round((endNoon - startNoon) / (24 * 60 * 60 * 1000)) + 1;

  if (parsedDays > 366) {
    throw new ValidationError('Khoảng thời gian thống kê tối đa là 366 ngày.');
  }

  return {
    startDate,
    endDate,
    parsedDays,
    startDateText: formatDateVN(startDate),
    endDateText: formatDateVN(endDate),
    startDateTimeText: formatDateTimeVN(startDate),
    endDateTimeText: formatDateTimeVN(endDate)
  };
}

function resolveDateRange(days = 7, startDateStr = null, endDateStr = null) {
  const hasStart = Boolean(startDateStr && String(startDateStr).trim());
  const hasEnd = Boolean(endDateStr && String(endDateStr).trim());

  if (hasStart || hasEnd) {
    if (!hasStart || !hasEnd) {
      throw new ValidationError(
        'Vui lòng chọn đầy đủ cả thời điểm bắt đầu (startDate) và kết thúc (endDate).'
      );
    }
    return resolveCustomDateRange(startDateStr, endDateStr);
  }

  const parsedDays = Math.min(Math.max(1, Number.parseInt(days, 10) || 7), 365);
  const todayVN = formatDateVN(new Date());
  const endDate = new Date(`${todayVN}T23:59:59.999+07:00`);
  const startNoon = new Date(`${todayVN}T12:00:00.000+07:00`);
  startNoon.setDate(startNoon.getDate() - (parsedDays - 1));
  const startText = formatDateVN(startNoon);
  const startDate = new Date(`${startText}T00:00:00.000+07:00`);

  return {
    startDate,
    endDate,
    parsedDays,
    startDateText: startText,
    endDateText: todayVN,
    startDateTimeText: formatDateTimeVN(startDate),
    endDateTimeText: formatDateTimeVN(endDate)
  };
}

function buildEmptyHourlyMap(dateText) {
  const slotMap = {};
  for (const slot of HOURLY_SLOTS) {
    slotMap[slot.key] = {
      date: `${dateText} (${slot.label})`,
      bucketKey: slot.key,
      displayDate: slot.label,
      topupRevenue: 0,
      serviceRevenue: 0,
      totalRevenue: 0,
      sessionWalletRevenue: 0,
      walletServiceRevenue: 0,
      walletComboRevenue: 0,
      totalWalletConsumption: 0
    };
  }
  return slotMap;
}

function buildEmptyDateMap(startDate, parsedDays) {
  const dateMap = {};
  const startNoon = new Date(`${formatDateVN(startDate)}T12:00:00.000+07:00`);
  for (let i = 0; i < parsedDays; i += 1) {
    const d = new Date(startNoon.getTime() + i * 24 * 60 * 60 * 1000);
    const dateKey = formatDateVN(d);
    dateMap[dateKey] = {
      date: dateKey,
      displayDate: formatDisplayDateVN(d),
      topupRevenue: 0,
      serviceRevenue: 0,
      totalRevenue: 0,
      sessionWalletRevenue: 0,
      walletServiceRevenue: 0,
      walletComboRevenue: 0,
      totalWalletConsumption: 0
    };
  }
  return dateMap;
}

function resolveChartBucket(bucketMap, createdAt, isHourly) {
  const txDate = new Date(createdAt);
  if (isHourly) {
    const hour = formatHourVN(txDate);
    const slotIndex = Math.min(HOURLY_SLOTS.length - 1, Math.floor(hour / 4));
    return bucketMap[HOURLY_SLOTS[slotIndex].key] || null;
  }
  const dateKey = formatDateVN(txDate);
  return bucketMap[dateKey] || null;
}

function normalizePreset(rawPreset) {
  const clean = String(rawPreset || '').trim().toLowerCase();
  return ALLOWED_PRESETS.has(clean) ? clean : 'custom';
}

function shiftVNDateText(dateText, deltaDays) {
  const noon = new Date(`${dateText}T12:00:00.000+07:00`);
  const shifted = new Date(noon.getTime() + deltaDays * 24 * 60 * 60 * 1000);
  return formatDateVN(shifted);
}

function buildFullDayRangeInfo(startText, endText, parsedDays, comparisonLabel) {
  const startDate = new Date(`${startText}T00:00:00.000+07:00`);
  const endDate = new Date(`${endText}T23:59:59.999+07:00`);
  return {
    startDate,
    endDate,
    parsedDays,
    startDateText: startText,
    endDateText: endText,
    startDateTimeText: formatDateTimeVN(startDate),
    endDateTimeText: formatDateTimeVN(endDate),
    comparisonLabel
  };
}

function computePreviousCalendarWeek(startDateText) {
  const noon = new Date(`${startDateText}T12:00:00.000+07:00`);
  const dow = noon.getUTCDay();
  const diffToMonday = dow === 0 ? 6 : dow - 1;
  const thisMondayText = shiftVNDateText(startDateText, -diffToMonday);
  const prevMondayText = shiftVNDateText(thisMondayText, -7);
  const prevSundayText = shiftVNDateText(thisMondayText, -1);
  return buildFullDayRangeInfo(prevMondayText, prevSundayText, 7, 'So với trọn Tuần trước');
}

function computePreviousCalendarMonth(startDateText) {
  const [rawYear, rawMonth] = String(startDateText).split('-');
  const year = Number.parseInt(rawYear, 10);
  const month = Number.parseInt(rawMonth, 10);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
  const mm = String(prevMonth).padStart(2, '0');
  const dd = String(lastDay).padStart(2, '0');
  return buildFullDayRangeInfo(
    `${prevYear}-${mm}-01`,
    `${prevYear}-${mm}-${dd}`,
    lastDay,
    'So với trọn Tháng trước'
  );
}

function resolveAdjacentLabel(preset) {
  if (preset === '7d') return 'So với 7 ngày liền trước';
  if (preset === '30d') return 'So với 30 ngày liền trước';
  return 'So với kỳ liền trước';
}

function computePreviousRange(rangeInfo, rawPreset = null) {
  const preset = normalizePreset(rawPreset);
  if (preset === 'today') {
    const prevDay = shiftVNDateText(rangeInfo.startDateText, -1);
    return buildFullDayRangeInfo(prevDay, prevDay, 1, 'So với trọn Hôm qua');
  }
  if (preset === 'yesterday') {
    const prevDay = shiftVNDateText(rangeInfo.startDateText, -1);
    return buildFullDayRangeInfo(prevDay, prevDay, 1, 'So với trọn Hôm kia');
  }
  if (preset === 'this_week') {
    return computePreviousCalendarWeek(rangeInfo.startDateText);
  }
  if (preset === 'this_month') {
    return computePreviousCalendarMonth(rangeInfo.startDateText);
  }

  const durationMs = rangeInfo.endDate.getTime() - rangeInfo.startDate.getTime();
  const prevEnd = new Date(rangeInfo.startDate.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs);
  return {
    startDate: prevStart,
    endDate: prevEnd,
    parsedDays: rangeInfo.parsedDays,
    startDateText: formatDateVN(prevStart),
    endDateText: formatDateVN(prevEnd),
    startDateTimeText: formatDateTimeVN(prevStart),
    endDateTimeText: formatDateTimeVN(prevEnd),
    comparisonLabel: resolveAdjacentLabel(preset)
  };
}

module.exports = {
  HOURLY_SLOTS,
  ALLOWED_PRESETS,
  formatDateVN,
  formatDateTimeVN,
  formatDisplayDateVN,
  formatFullDateVN,
  formatHourVN,
  parsePositiveInt,
  resolveDateRange,
  buildEmptyHourlyMap,
  buildEmptyDateMap,
  resolveChartBucket,
  computePreviousRange
};