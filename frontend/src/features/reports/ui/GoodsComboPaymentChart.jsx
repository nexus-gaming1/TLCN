import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { ShoppingBag } from 'lucide-react';

const METHOD_COLORS = Object.freeze({
  WALLET: '#4f46e5',
  CASH: '#047857',
  VIETQR: '#0284c7'
});

const METHOD_LABELS = Object.freeze({
  WALLET: 'Ví hội viên',
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'Chuyển khoản VietQR'
});

const ALLOWED_METHODS = new Set(['WALLET', 'CASH', 'VIETQR']);

const CustomGoodsPieTooltip = ({ active, payload, totalAmount }) => {
  if (!active || !payload || payload.length === 0) return null;
  const data = payload[0];
  const total = Number(data.value || 0);
  const pct = totalAmount > 0 ? ((total / totalAmount) * 100).toFixed(1) : '0.0';
  const name = METHOD_LABELS[data.name] || data.name;

  return (
    <div className="bg-slate-900 text-white px-3 py-2 rounded-xl shadow-xl border border-slate-700 text-xs">
      <span className="font-bold block text-slate-200">{name}</span>
      <span className="font-mono text-sm font-black text-amber-300 mt-0.5 block">
        {total.toLocaleString('vi-VN')} ₫ ({pct}%)
      </span>
    </div>
  );
};

export default function GoodsComboPaymentChart({ data = [] }) {
  const validData = data.filter(
    (item) => ALLOWED_METHODS.has(item.method) && Number(item.total) > 0
  );
  const totalAmount = validData.reduce((acc, curr) => acc + Number(curr.total || 0), 0);

  if (validData.length === 0 || totalAmount === 0) {
    return (
      <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col items-center justify-center min-h-[260px] h-full text-center">
        <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 mb-2">
          <ShoppingBag className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-black text-slate-900">Cơ Cấu Thanh Toán Hàng Hóa Và Combo</h3>
        <p className="text-xs text-slate-600 mt-1">Chưa phát sinh đơn hàng hóa hoặc gói Combo trong kỳ này.</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col h-full">
      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 mb-2">
        <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
          <ShoppingBag className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-black text-slate-900 leading-tight">
            Cơ Cấu Thanh Toán Hàng Hóa Và Combo
          </h3>
          <p className="text-xs text-slate-600 font-medium">
            Phân bổ nguồn chi trả đơn hàng hóa, dịch vụ và gói Combo qua Ví hội viên, Tiền mặt và VietQR.
          </p>
        </div>
      </div>

      <div className="w-full h-[155px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={validData}
              dataKey="total"
              nameKey="method"
              cx="50%"
              cy="50%"
              innerRadius={42}
              outerRadius={66}
              paddingAngle={4}
              stroke="none"
            >
              {validData.map((entry) => (
                <Cell key={entry.method} fill={METHOD_COLORS[entry.method] || '#4f46e5'} />
              ))}
            </Pie>
            <Tooltip content={<CustomGoodsPieTooltip totalAmount={totalAmount} />} />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-auto pt-3 border-t border-slate-100 space-y-2">
        {validData.map((entry) => {
          const amount = Number(entry.total || 0);
          const pct = totalAmount > 0 ? ((amount / totalAmount) * 100).toFixed(1) : '0.0';
          const color = METHOD_COLORS[entry.method] || '#4f46e5';
          return (
            <div key={entry.method} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="font-bold text-slate-800 truncate">
                  {METHOD_LABELS[entry.method] || entry.method}
                </span>
              </div>
              <div className="flex items-center gap-1.5 font-mono shrink-0">
                <span className="font-black text-slate-900">{amount.toLocaleString('vi-VN')} ₫</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-xs">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}