import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Loader2 } from 'lucide-react';

const SERIES_META = [
  {
    key: 'sessionWalletRevenue',
    label: 'Tiền sử dụng máy',
    desc: 'Khoản tiền trừ từ ví theo thời gian sử dụng máy',
    color: '#0284c7',
    dotClass: 'bg-sky-500',
    textClass: 'text-sky-300',
    gradientId: 'colorWalletSession',
  },
  {
    key: 'walletServiceRevenue',
    label: 'Tiền mua hàng',
    desc: 'Khoản tiền trả đơn hàng bằng ví hội viên',
    color: '#d97706',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-300',
    gradientId: 'colorWalletService',
  },
  {
    key: 'walletComboRevenue',
    label: 'Tiền mua combo',
    desc: 'Khoản tiền thanh toán các gói combo bằng ví hội viên',
    color: '#4f46e5',
    dotClass: 'bg-indigo-500',
    textClass: 'text-indigo-300',
    gradientId: 'colorWalletCombo',
  },
];

const LEGEND_MAP = Object.freeze({
  sessionWalletRevenue: 'Tiền sử dụng máy',
  walletServiceRevenue: 'Tiền mua hàng',
  walletComboRevenue: 'Tiền mua combo',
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

function WalletTooltip({ active, payload, label, granularity }) {
  if (!active || !payload || payload.length === 0) return null;

  const row = payload[0].payload;
  const sessionAmt = Number(row.sessionWalletRevenue || 0);
  const serviceAmt = Number(row.walletServiceRevenue || 0);
  const comboAmt = Number(row.walletComboRevenue || 0);
  const total = Number(row.totalWalletConsumption ?? sessionAmt + serviceAmt + comboAmt);
  const isHourly = granularity === 'hourly';
  const headingText = isHourly ? `Khung giờ ${label}` : `Ngày ${label} (${row.date})`;
  const amountMap = {
    sessionWalletRevenue: sessionAmt,
    walletServiceRevenue: serviceAmt,
    walletComboRevenue: comboAmt,
  };

  return (
    <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700 text-xs max-w-[300px]">
      <p className="tabular-nums text-slate-200 font-bold mb-2 pb-1.5 border-b border-slate-700">
        {headingText}
      </p>
      <div className="space-y-2">
        {SERIES_META.map((item) => (
          <div key={item.key} className="space-y-0.5">
            <div className="flex items-center justify-between gap-3">
              <span className={`flex items-center gap-1.5 font-bold ${item.textClass}`}>
                <span className={`w-2 h-2 rounded-full ${item.dotClass}`} />
                {item.label}:
              </span>
              <span className="tabular-nums font-bold whitespace-nowrap">
                {amountMap[item.key].toLocaleString('vi-VN')} ₫
              </span>
            </div>
            <p className="text-xs text-slate-300 pl-3.5 leading-snug">{item.desc}</p>
          </div>
        ))}
        <div className="pt-2 mt-1 border-t border-slate-700 flex items-center justify-between gap-3 font-extrabold text-white">
          <span>Tổng tiêu thụ qua ví:</span>
          <span className="tabular-nums text-sm whitespace-nowrap">
            {total.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      </div>
    </div>
  );
}

function WalletChartBody({ data, granularity, loading }) {
  if (loading) {
    return (
      <div className="w-full h-72 flex flex-col items-center justify-center gap-2 text-slate-700">
        <Loader2 className="w-6 h-6 text-cyan-600 animate-spin" />
        <span className="tabular-nums text-xs">Đang tổng hợp doanh thu tiêu thụ qua ví...</span>
      </div>
    );
  }
  if (!data || data.length === 0) {
    return (
      <div className="w-full h-72 flex items-center justify-center text-slate-700 text-xs font-medium">
        Chưa có dữ liệu tiêu thụ qua Ví hội viên trong kỳ này.
      </div>
    );
  }

  const dotConfig = granularity === 'hourly' ? { r: 3.5, strokeWidth: 2 } : false;

  return (
    <div className="w-full h-[290px] pt-3">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <defs>
            {SERIES_META.map((item) => (
              <linearGradient
                key={item.gradientId}
                id={item.gradientId}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="5%" stopColor={item.color} stopOpacity={0.3} />
                <stop offset="95%" stopColor={item.color} stopOpacity={0} />
              </linearGradient>
            ))}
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
            tick={{ fill: '#334155', fontSize: 12, fontFamily: 'Inter, sans-serif' }}
          />
          <Tooltip content={<WalletTooltip granularity={granularity} />} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            wrapperStyle={{ paddingBottom: '12px', fontSize: '12px', fontWeight: 700 }}
            formatter={(val) => (
              <span className="text-slate-700 ml-1">{LEGEND_MAP[val] || val}</span>
            )}
          />
          {SERIES_META.map((item) => (
            <Area
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.key}
              stroke={item.color}
              strokeWidth={2.5}
              dot={dotConfig}
              fillOpacity={1}
              fill={`url(#${item.gradientId})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function WalletConsumptionChart({
  data = [],
  granularity = 'daily',
  rangeLabel = '',
  loading = false,
}) {
  const unitBadge = granularity === 'hourly' ? '6 khung giờ' : `${data.length} ngày`;

  return (
    <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col justify-between gap-3">
      <div className="border-b border-slate-200 pb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-slate-900">
            Doanh Thu Tiêu Thụ Qua Ví Hội Viên {rangeLabel ? `(${rangeLabel})` : ''}
          </h3>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            Các khoản hội viên thanh toán bằng số dư Ví hội viên
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
          {unitBadge}
        </span>
      </div>

      <WalletChartBody data={data} granularity={granularity} loading={loading} />

      <ul className="pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-700">
        {SERIES_META.map((item) => (
          <li key={item.key} className="flex items-start gap-2">
            <span className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${item.dotClass}`} />
            <span>
              <strong className="text-slate-900">{item.label}:</strong> {item.desc}.
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
