import { Package } from 'lucide-react';
import { formatVnd } from './reportUiHelpers';

const TOP_RANK_STYLES = Object.freeze({
  1: 'bg-amber-200 text-amber-950 border-amber-400',
  2: 'bg-slate-200 text-slate-800 border-slate-300',
  3: 'bg-slate-200 text-slate-800 border-slate-300',
});

function TopRankBadge({ rank }) {
  const badgeClass = TOP_RANK_STYLES[rank];
  if (!badgeClass) return null;
  return (
    <span
      className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-xs font-black border shrink-0 ${badgeClass}`}
    >
      {rank}
    </span>
  );
}

export default function ReportComboSalesTable({ soldCombos = [] }) {
  const sums = soldCombos.reduce(
    (acc, combo) => ({
      soldCount: acc.soldCount + Number(combo.soldCount || 0),
      totalRevenue: acc.totalRevenue + Number(combo.totalRevenue || 0),
    }),
    { soldCount: 0, totalRevenue: 0 }
  );

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-cyan-700 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            Thống Kê Doanh Số Theo Gói Combo ({soldCombos.length} gói)
          </h3>
        </div>
        <span className="text-xs text-slate-600 font-medium">
          Tổng hợp theo từng gói Combo đã hoàn tất thanh toán trong kỳ
        </span>
      </div>

      {soldCombos.length === 0 ? (
        <p className="text-xs text-slate-600 text-center py-8">
          Chưa phát sinh giao dịch mua gói Combo nào trong kỳ lọc.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
                <th className="py-2.5 px-3">Tên Gói Combo</th>
                <th className="py-2.5 px-3">Nội Dung Gói</th>
                <th className="py-2.5 px-3 text-right">Đơn Giá</th>
                <th className="py-2.5 px-2.5 text-center">Số Lượt Bán</th>
                <th className="py-2.5 px-2.5 text-center">Tỷ Trọng</th>
                <th className="py-2.5 px-3 text-right">Tổng Doanh Thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {soldCombos.map((combo, idx) => {
                const rowKey = combo.comboId
                  ? `combo-${combo.comboId}`
                  : `combo-name-${combo.name}`;
                return (
                  <tr key={rowKey} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <TopRankBadge rank={idx + 1} />
                        <span>{combo.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 font-medium">
                      {combo.packageContents || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 whitespace-nowrap">
                      {formatVnd(combo.unitPrice)} ₫
                    </td>
                    <td className="py-2.5 px-2.5 text-center tabular-nums font-bold text-sky-800">
                      {combo.soldCount}
                    </td>
                    <td className="py-2.5 px-2.5 text-center tabular-nums text-slate-700">
                      {combo.revenueSharePercent || 0}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-black text-slate-900 whitespace-nowrap">
                      {formatVnd(combo.totalRevenue)} ₫
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                <td className="py-3 px-3" colSpan={3}>
                  TỔNG CỘNG
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums text-sky-800">
                  {sums.soldCount}
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums">100%</td>
                <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                  {formatVnd(sums.totalRevenue)} ₫
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
