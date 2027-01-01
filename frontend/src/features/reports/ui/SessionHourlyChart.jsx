import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Clock, Loader2 } from 'lucide-react';

const BAR_LABELS = Object.freeze({
  localHours: 'Chơi tại quán (LOCAL)',
  remoteHours: 'Thuê máy từ xa (REMOTE)',
});

function findPeakSlot(data) {
  let peak = null;
  for (const item of data || []) {
    const total = Number.parseFloat(item.totalHours || 0);
    if (!Number.isNaN(total) && total > 0 && (!peak || total > peak.totalHours)) {
      peak = { label: item.label, totalHours: total };
    }
  }
  return peak;
}

function CustomSessionTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;

  const row = payload[0].payload || {};
  const localHours = Number.parseFloat(row.localHours || 0);
  const remoteHours = Number.parseFloat(row.remoteHours || 0);
  const totalHours = Number.parseFloat(row.totalHours || 0);
  const localSessions = Number.parseInt(row.localSessions || 0, 10);
  const remoteSessions = Number.parseInt(row.remoteSessions || 0, 10);

  return (
    <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[230px]">
      <p className="tabular-nums text-slate-200 font-bold mb-2 pb-1.5 border-b border-slate-700">
        Khung giờ {label}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-sky-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Tại quán (LOCAL):
          </span>
          <span className="tabular-nums font-bold">
            {localHours} giờ ({localSessions} phiên)
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Thuê từ xa (REMOTE):
          </span>
          <span className="tabular-nums font-bold">
            {remoteHours} giờ ({remoteSessions} phiên)
          </span>
        </div>

        <div className="pt-2 mt-2 border-t border-slate-700 flex items-center justify-between gap-3 font-extrabold text-white">
          <span>Tổng thời lượng:</span>
          <span className="tabular-nums text-sm">{totalHours} giờ</span>
        </div>
      </div>
    </div>
  );
}

function SessionHourlyChartBody({ data, loading, hasData }) {
  if (loading) {
    return (
      <div className="w-full h-[220px] flex flex-col items-center justify-center gap-2 text-slate-600">
        <Loader2 className="w-6 h-6 text-sky-700 animate-spin" />
        <span className="tabular-nums text-xs">Đang tổng hợp giờ chơi theo khung giờ...</span>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="w-full h-[220px] flex items-center justify-center text-slate-600 text-xs font-medium text-center px-4">
        Chưa phát sinh giờ chơi phòng máy trong kỳ thống kê này.
      </div>
    );
  }

  return (
    <div className="w-full h-[220px] pt-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: '#cbd5e1' }}
            tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
          />
          <YAxis
            tickFormatter={(val) => `${val}h`}
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#334155', fontSize: 12, fontFamily: 'Inter, sans-serif' }}
          />
          <Tooltip content={<CustomSessionTooltip />} cursor={{ fill: '#f1f5f9' }} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            wrapperStyle={{ paddingBottom: '10px', fontSize: '12px', fontWeight: 700 }}
            formatter={(value) => (
              <span className="text-slate-700 ml-1">{BAR_LABELS[value] || value}</span>
            )}
          />
          <Bar
            dataKey="localHours"
            name="localHours"
            fill="#0284c7"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
          <Bar
            dataKey="remoteHours"
            name="remoteHours"
            fill="#059669"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SessionHourlyChart({ data = [], loading = false }) {
  const safeData = Array.isArray(data) ? data : [];
  const peakSlot = findPeakSlot(safeData);
  const hasData = Boolean(peakSlot);

  return (
    <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col">
      <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-sky-800 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            Phân Bố Giờ Chơi Theo Khung Giờ (Tại Quán Và Thuê Từ Xa)
          </h3>
        </div>

        {peakSlot ? (
          <span className="px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold tabular-nums">
            Cao điểm: {peakSlot.label} ({peakSlot.totalHours} giờ)
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
            Chưa có dữ liệu giờ chơi
          </span>
        )}
      </div>

      <SessionHourlyChartBody data={safeData} loading={loading} hasData={hasData} />
    </div>
  );
}
