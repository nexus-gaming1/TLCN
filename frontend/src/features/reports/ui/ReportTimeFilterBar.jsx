import { Calendar, Clock } from 'lucide-react';
import { formatLocalInputDateTime } from './reportUiHelpers';
import { normalizeDateTimeParam } from '../../../shared/api/report.service';

export const DATE_PRESETS = [
  { id: 'today', label: 'Hôm nay' },
  { id: 'this_week', label: 'Tuần này' },
  { id: 'this_month', label: 'Tháng này' },
  { id: '7d', label: '7 ngày' },
  { id: '30d', label: '30 ngày' }
];

function pad2(num) {
  return String(num).padStart(2, '0');
}

function toLocalDateStr(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getPresetDateTimeRange(presetId) {
  const today = new Date();
  const endDay = toLocalDateStr(today);
  const endDateTime = `${endDay}T23:59:59`;

  if (presetId === 'today') {
    return { startDate: `${endDay}T00:00:00`, endDate: endDateTime };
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
  filterError,
  onSelectPreset,
  onChangeStartDate,
  onChangeEndDate
}) {
  const handleStartChange = (e) => {
    const normalized = normalizeDateTimeParam(e.target.value, false);
    onChangeStartDate(normalized);
  };

  const handleEndChange = (e) => {
    const normalized = normalizeDateTimeParam(e.target.value, true);
    onChangeEndDate(normalized);
  };

  return (
    <div className="space-y-2">
      <div className="bg-white p-2.5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activePreset === preset.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label htmlFor="report-start-datetime" className="text-[11px] font-bold text-slate-500">
              Từ
            </label>
            <input
              id="report-start-datetime"
              type="datetime-local"
              step="1"
              value={startDate}
              onChange={handleStartChange}
              className="bg-transparent font-mono text-xs font-bold text-slate-800 outline-none cursor-pointer"
            />
          </div>

          <span className="text-slate-400 font-bold">➔</span>

          <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <label htmlFor="report-end-datetime" className="text-[11px] font-bold text-slate-500">
              Đến
            </label>
            <input
              id="report-end-datetime"
              type="datetime-local"
              step="1"
              value={endDate}
              onChange={handleEndChange}
              className="bg-transparent font-mono text-xs font-bold text-slate-800 outline-none cursor-pointer"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 font-medium">
        <span className="inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-emerald-600" />
          <span>
            Kỳ thống kê chuẩn (VN):{' '}
            <strong className="font-mono text-slate-700">{formatLocalInputDateTime(startDate)}</strong>
            {' ➔ '}
            <strong className="font-mono text-slate-700">{formatLocalInputDateTime(endDate)}</strong>
          </span>
        </span>
      </div>

      {filterError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
          {filterError}
        </div>
      )}
    </div>
  );
}