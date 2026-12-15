import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatVnd } from './reportUiHelpers';

export default function ReportLowStockCard({ lowStockItems = [] }) {
  if (lowStockItems.length === 0) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex items-start gap-3 h-full">
        <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-black text-slate-900">Cảnh Báo Hàng Tồn Kho Thấp</h3>
          <p className="text-xs text-slate-600 font-medium mt-1">
            Tồn kho ổn định. Không có mặt hàng đóng gói đang mở bán nào có tồn &le; 10.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-rose-200 shadow-xs overflow-hidden flex flex-col h-full">
      <div className="px-5 py-3.5 border-b border-rose-200 bg-rose-50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
          <h3 className="text-sm font-black text-rose-900 truncate">
            Cảnh Báo Hàng Tồn Kho Thấp ({lowStockItems.length})
          </h3>
        </div>
        <span className="text-xs font-bold text-rose-800 whitespace-nowrap">Tồn &le; 10</span>
      </div>

      <div className="divide-y divide-slate-100 max-h-[320px] overflow-y-auto flex-1">
        {lowStockItems.map((item) => {
          const stockQty = Number(item.stockQuantity || 0);
          const isOut = stockQty <= 0 || item.severity === 'OUT_OF_STOCK';
          return (
            <div key={`low-${item.itemId}`} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">{item.name}</p>
                <p className="text-slate-600 truncate">
                  {item.categoryName} • {formatVnd(item.price)} ₫
                </p>
              </div>
              <div className="shrink-0">
                {isOut ? (
                  <span className="px-2 py-0.5 rounded-md font-bold border bg-rose-100 text-rose-900 border-rose-300">
                    Hết hàng
                  </span>
                ) : (
                  <span className="font-mono font-black text-amber-800">
                    Còn {stockQty}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}