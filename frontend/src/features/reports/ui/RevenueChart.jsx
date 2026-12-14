import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';

const LEGEND_LABELS = Object.freeze({
  topupRevenue: 'Nạp tài khoản hội viên',
  serviceRevenue: 'Thanh toán dịch vụ',
  comboRevenue: 'Mua gói Combo'
});

const formatCompactVND = (value) => {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(0)}k`;
  }
  return value;
};

const CustomTooltip = ({ active, payload, label, granularity }) => {
  if (!active || !payload || payload.length === 0) return null;

  const data = payload[0].payload;
  const topup = Number(data.topupRevenue || 0);
  const service = Number(data.serviceRevenue || 0);
  const combo = Number(data.comboRevenue || 0);
  const total = Number(data.totalRevenue || topup + service + combo);
  const isHourly = granularity === 'hourly';
  const headingText = isHourly ? `Khung giờ ${label}` : `Ngày ${label} (${data.date})`;
  const totalLabel = isHourly ? 'Tổng thực thu khung giờ:' : 'Tổng thực thu ngày:';

  return (
    <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs min-w-[230px]">
      <p className="font-mono text-slate-200 font-bold mb-2 pb-1.5 border-b border-slate-700">
        {headingText}
      </p>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-sky-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            Nạp tài khoản hội viên:
          </span>
          <span className="font-mono font-bold">{topup.toLocaleString('vi-VN')} ₫</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-amber-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            Thanh toán dịch vụ:
          </span>
          <span className="font-mono font-bold">{service.toLocaleString('vi-VN')} ₫</span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-emerald-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            Mua gói Combo:
          </span>
          <span className="font-mono font-bold">{combo.toLocaleString('vi-VN')} ₫</span>
        </div>

        <div className="pt-2 mt-2 border-t border-slate-700 flex items-center justify-between gap-3 font-extrabold text-white">
          <span>{totalLabel}</span>
          <span className="font-mono text-sm">{total.toLocaleString('vi-VN')} ₫</span>
        </div>
      </div>
    </div>
  );
};

export default function RevenueChart({ data = [], granularity = 'daily' }) {
  if (!data || data.length === 0) {
    return (
      <div className="w-full h-80 flex items-center justify-center text-slate-600 text-xs font-medium">
        Chưa có dữ liệu doanh thu trong khoảng thời gian này.
      </div>
    );
  }

  const isHourly = granularity === 'hourly';
  const dotConfig = isHourly ? { r: 3.5, strokeWidth: 2 } : false;

  return (
    <div className="w-full h-[340px] pt-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="colorTopup" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#0284c7" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorService" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#d97706" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorCombo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#059669" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#059669" stopOpacity={0} />
            </linearGradient>
          </defs>

          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />

          <XAxis
            dataKey="displayDate"
            tickLine={false}
            axisLine={{ stroke: '#cbd5e1' }}
            tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
          />

          <YAxis
            tickFormatter={formatCompactVND}
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#334155', fontSize: 12, fontFamily: 'monospace' }}
          />

          <Tooltip content={<CustomTooltip granularity={granularity} />} />

          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            wrapperStyle={{ paddingBottom: '16px', fontSize: '12px', fontWeight: 700 }}
            formatter={(value) => (
              <span className="text-slate-700 ml-1">{LEGEND_LABELS[value] || value}</span>
            )}
          />

          <Area
            type="monotone"
            dataKey="topupRevenue"
            name="topupRevenue"
            stroke="#0284c7"
            strokeWidth={2.5}
            dot={dotConfig}
            fillOpacity={1}
            fill="url(#colorTopup)"
          />
          <Area
            type="monotone"
            dataKey="serviceRevenue"
            name="serviceRevenue"
            stroke="#d97706"
            strokeWidth={2.5}
            dot={dotConfig}
            fillOpacity={1}
            fill="url(#colorService)"
          />
          <Area
            type="monotone"
            dataKey="comboRevenue"
            name="comboRevenue"
            stroke="#059669"
            strokeWidth={2.5}
            dot={dotConfig}
            fillOpacity={1}
            fill="url(#colorCombo)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}