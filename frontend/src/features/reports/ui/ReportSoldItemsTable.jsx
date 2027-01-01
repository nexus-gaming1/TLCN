import { Fragment } from 'react';
import { PackageCheck } from 'lucide-react';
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

function groupSoldItemsByCategory(soldItems) {
  const groupMap = new Map();
  soldItems.forEach((item, idx) => {
    const categoryName = item.categoryName || 'Chưa phân loại';
    if (!groupMap.has(categoryName)) {
      groupMap.set(categoryName, {
        categoryName,
        totalNetSold: 0,
        totalNetRevenue: 0,
        items: [],
      });
    }
    const group = groupMap.get(categoryName);
    group.items.push({ ...item, globalRank: idx + 1 });
    group.totalNetSold += Number(item.netSoldQuantity || 0);
    group.totalNetRevenue += Number(item.netRevenue || 0);
  });

  return Array.from(groupMap.values()).sort(
    (a, b) => b.totalNetRevenue - a.totalNetRevenue || b.totalNetSold - a.totalNetSold
  );
}

function SoldItemRow({ item }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="py-2.5 px-3 pl-5">
        <div className="flex items-center gap-2">
          <TopRankBadge rank={item.globalRank} />
          <span className="font-bold text-slate-900">{item.name}</span>
        </div>
        <div className="text-xs text-slate-600 mt-0.5">
          {item.trackInventory ? 'Hàng đóng gói' : 'Món chế biến'}
        </div>
      </td>
      <td className="py-2.5 px-3 text-right tabular-nums text-slate-800 whitespace-nowrap">
        {formatVnd(item.unitPrice)} ₫
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums text-slate-800">
        {item.grossQuantity}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums text-sky-800">
        {item.comboIncludedQuantity}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums">
        <div className="font-bold text-rose-700">{item.refundedQuantity}</div>
        {Number(item.refundedQuantity || 0) > 0 && (
          <div className="text-[11px] font-medium text-slate-500">
            {item.refundRatePercent || 0}%
          </div>
        )}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums font-black text-slate-900">
        {item.netSoldQuantity}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums text-sky-800">
        {item.trackInventory ? item.restockedQuantity : '-'}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums text-rose-700">
        {item.trackInventory ? item.discardedQuantity : '-'}
      </td>
      <td className="py-2.5 px-2.5 text-center tabular-nums text-slate-700">
        {item.revenueSharePercent || 0}%
      </td>
      <td className="py-2.5 px-3 text-right tabular-nums font-black text-slate-900 whitespace-nowrap">
        {formatVnd(item.netRevenue)} ₫
      </td>
    </tr>
  );
}

export default function ReportSoldItemsTable({ soldItems = [] }) {
  const categoryGroups = groupSoldItemsByCategory(soldItems);
  const sums = soldItems.reduce(
    (acc, item) => ({
      gross: acc.gross + Number(item.grossQuantity || 0),
      combo: acc.combo + Number(item.comboIncludedQuantity || 0),
      refunded: acc.refunded + Number(item.refundedQuantity || 0),
      net: acc.net + Number(item.netSoldQuantity || 0),
      restocked: acc.restocked + (item.trackInventory ? Number(item.restockedQuantity || 0) : 0),
      discarded: acc.discarded + (item.trackInventory ? Number(item.discardedQuantity || 0) : 0),
      revenue: acc.revenue + Number(item.netRevenue || 0),
    }),
    { gross: 0, combo: 0, refunded: 0, net: 0, restocked: 0, discarded: 0, revenue: 0 }
  );

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <PackageCheck className="w-4 h-4 text-cyan-700 shrink-0" />
          <h3 className="text-sm font-black text-slate-900">
            Thống Kê Bán Hàng Và Hoàn Kho Theo Mặt Hàng ({soldItems.length} mặt hàng •{' '}
            {categoryGroups.length} danh mục)
          </h3>
        </div>
        <span className="text-xs text-slate-600 font-medium">
          Món kèm trong gói Combo được đếm xuất kho nhưng không cộng trùng tiền bán lẻ
        </span>
      </div>

      {soldItems.length === 0 ? (
        <p className="text-xs text-slate-600 text-center py-8">
          Chưa có mặt hàng nào được bán trong kỳ lọc.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-extrabold border-y border-slate-200">
                <th className="py-2.5 px-3">Mặt Hàng</th>
                <th className="py-2.5 px-3 text-right">Đơn Giá</th>
                <th className="py-2.5 px-2.5 text-center">Xuất Bán</th>
                <th className="py-2.5 px-2.5 text-center">Kèm Combo</th>
                <th className="py-2.5 px-2.5 text-center">Khách Hoàn</th>
                <th className="py-2.5 px-2.5 text-center">Thực Bán</th>
                <th className="py-2.5 px-2.5 text-center">Hoàn Kho</th>
                <th className="py-2.5 px-2.5 text-center">Hủy Bỏ</th>
                <th className="py-2.5 px-2.5 text-center">Tỷ Trọng</th>
                <th className="py-2.5 px-3 text-right">Doanh Thu Thực</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoryGroups.map((group) => (
                <Fragment key={`cat-${group.categoryName}`}>
                  <tr className="bg-slate-100/80 border-y border-slate-200">
                    <td className="py-2 px-3" colSpan={5}>
                      <span className="font-black text-slate-900">{group.categoryName}</span>
                      <span className="ml-2 text-xs font-medium text-slate-600">
                        ({group.items.length} mặt hàng)
                      </span>
                    </td>
                    <td className="py-2 px-2.5 text-center tabular-nums font-black text-emerald-800 whitespace-nowrap">
                      {group.totalNetSold.toLocaleString('vi-VN')}
                    </td>
                    <td
                      className="py-2 px-2.5 text-right text-xs font-bold text-slate-600"
                      colSpan={3}
                    >
                      Doanh thu danh mục:
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-black text-slate-900 whitespace-nowrap">
                      {formatVnd(group.totalNetRevenue)} ₫
                    </td>
                  </tr>
                  {group.items.map((item) => {
                    const rowKey = item.itemId ? `sold-${item.itemId}` : `sold-name-${item.name}`;
                    return <SoldItemRow key={rowKey} item={item} />;
                  })}
                </Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-slate-300 font-black text-slate-900">
                <td className="py-3 px-3" colSpan={2}>
                  TỔNG CỘNG
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums">{sums.gross}</td>
                <td className="py-3 px-2.5 text-center tabular-nums">{sums.combo}</td>
                <td className="py-3 px-2.5 text-center tabular-nums text-rose-700">
                  {sums.refunded}
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums text-emerald-800">
                  {sums.net}
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums text-sky-800">
                  {sums.restocked}
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums text-amber-800">
                  {sums.discarded}
                </td>
                <td className="py-3 px-2.5 text-center tabular-nums">100%</td>
                <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                  {formatVnd(sums.revenue)} ₫
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
