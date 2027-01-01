import { Calendar, Clock } from 'lucide-react';
import { formatShortDateVN } from './reportUiHelpers';
import { normalizeDateTimeParam } from '../../../shared/api/report.service';

export const DATE_PRESETS = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'yesterday', label: 'Hôm qua' },
  { id: 'this_week', label: 'Tuần này' },
  { id: 'this_month', label: 'Tháng này' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' },
];

function pad2(num) {
  return String(num).padStart(2, '0');
}

function toLocalDateStr(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function computePreviousDateLabels(startDateStr, endDateStr, preset = 'custom') {
  if (!startDateStr || !endDateStr) return null;
  const start = new Date(`${String(startDateStr).slice(0, 19)}+07:00`);
  const end = new Date(`${String(endDateStr).slice(0, 19)}+07:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return null;

  if (preset === 'today' || preset === 'yesterday') {
    const prevDay = new Date(start.getTime() - 24 * 60 * 60 * 1000);
    const label = formatShortDateVN(toLocalDateStr(prevDay));
    return {
      comparisonLabel: preset === 'today' ? 'So với trọn Hôm qua' : 'So với trọn Hôm kia',
      startLabel: label,
      endLabel: label,
    };
  }

  const durationMs = end.getTime() - start.getTime();
  const prevEnd = new Date(start.getTime() - 1000);
  const prevStart = new Date(prevEnd.getTime() - durationMs);
  return {
    comparisonLabel: 'So với kỳ liền trước',
    startLabel: formatShortDateVN(toLocalDateStr(prevStart)),
    endLabel: formatShortDateVN(toLocalDateStr(prevEnd)),
  };
}

export function getPresetDateTimeRange(presetId) {
  const today = new Date();
  const endDay = toLocalDateStr(today);
  const endDateTime = `${endDay}T23:59:59`;

  if (presetId === 'today') {
    return { startDate: `${endDay}T00:00:00`, endDate: endDateTime };
  }
  if (presetId === 'yesterday') {
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yDay = toLocalDateStr(yesterday);
    return { startDate: `${yDay}T00:00:00`, endDate: `${yDay}T23:59:59` };
  }
  if (presetId === 'this_week') {
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const monday = new Date(today);
    monday.setDate(today.getDate() - diffToMonday);
    return { startDate: `${toLocalDateStr(monday)}T00:00:00`, endDate: endDateTime };
  }
  if (presetId === 'this_month') {
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    return { startDate: `${toLocalDateStr(firstDay)}T00:00:00`, endDate: endDateTime };
  }
  if (presetId === '30d') {
    const start = new Date(today);
    start.setDate(today.getDate() - 29);
    return { startDate: `${toLocalDateStr(start)}T00:00:00`, endDate: endDateTime };
  }

  const start = new Date(today);
  start.setDate(today.getDate() - 6);
  return { startDate: `${toLocalDateStr(start)}T00:00:00`, endDate: endDateTime };
}

export default function ReportTimeFilterBar({
  activePreset,
  startDate,
  endDate,
  previousPeriod,
  filterError,
  onSelectPreset,
  onChangeStartDate,
  onChangeEndDate,
}) {
  const handleStartChange = (e) => {
    onChangeStartDate(normalizeDateTimeParam(e.target.value, false));
  };

  const handleEndChange = (e) => {
    onChangeEndDate(normalizeDateTimeParam(e.target.value, true));
  };

  const startShort = formatShortDateVN(startDate);
  const endShort = formatShortDateVN(endDate);
  const currentRangeText = startShort === endShort ? startShort : `${startShort} - ${endShort}`;
  const fallbackPrev = computePreviousDateLabels(startDate, endDate, activePreset);
  const prevStartLabel = previousPeriod?.previousStartDate || fallbackPrev?.startLabel;
  const prevEndLabel = previousPeriod?.previousEndDate || fallbackPrev?.endLabel;
  const comparisonTitle =
    previousPeriod?.comparisonLabel || fallbackPrev?.comparisonLabel || 'Kỳ trước đối chiếu';
  const prevRangeDisplay =
    prevStartLabel && prevEndLabel && prevStartLabel === prevEndLabel
      ? prevStartLabel
      : `${prevStartLabel || ''} - ${prevEndLabel || ''}`;

  return (
    <div className="space-y-2">
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activePreset === preset.id
                  ? 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <Calendar className="w-4 h-4 text-slate-600 shrink-0" />
            <label htmlFor="report-start-datetime" className="text-xs font-bold text-slate-700">
              Từ
            </label>
            <input
              id="report-start-datetime"
              type="datetime-local"
              step="1"
              value={startDate}
              onChange={handleStartChange}
              className="bg-transparent tabular-nums text-xs font-bold text-slate-900 outline-none cursor-pointer"
            />
          </div>

          <span className="text-slate-600 font-bold" aria-hidden="true">
            →
          </span>

          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <Calendar className="w-4 h-4 text-slate-600 shrink-0" />
            <label htmlFor="report-end-datetime" className="text-xs font-bold text-slate-700">
              Đến
            </label>
            <input
              id="report-end-datetime"
              type="datetime-local"
              step="1"
              value={endDate}
              onChange={handleEndChange}
              className="bg-transparent tabular-nums text-xs font-bold text-slate-900 outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-700 font-medium">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>
            Đang xem: <strong className="tabular-nums text-slate-900">{currentRangeText}</strong>
          </span>
        </span>
        {prevStartLabel && prevEndLabel && (
          <span className="text-slate-600">
            {comparisonTitle}:{' '}
            <strong className="tabular-nums text-slate-800">{prevRangeDisplay}</strong>
          </span>
        )}
      </div>

      {filterError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {filterError}
        </div>
      )}
    </div>
  );
}
