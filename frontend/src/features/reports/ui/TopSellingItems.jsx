import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Flame, AlertCircle, X, Search } from 'lucide-react';

function getRankClass(rank) {
  if (rank === 1) return 'bg-amber-200 text-amber-950 font-black border border-amber-400';
  if (rank === 2) return 'bg-slate-200 text-slate-800 font-bold border border-slate-300';
  if (rank === 3) return 'bg-orange-100 text-orange-900 font-bold border border-orange-300';
  return 'bg-slate-100 text-slate-700 font-bold border border-slate-200';
}

function getItemKey(item) {
  if (item.itemId) return `item-${item.itemId}`;
  return `item-name-${item.name || 'noname'}`;
}

export default function TopSellingItems({ data = [], allItems = [] }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');

  const fullList = useMemo(() => {
    if (Array.isArray(allItems) && allItems.length > 0) return allItems;
    return Array.isArray(data) ? data : [];
  }, [allItems, data]);

  const filteredItems = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    if (!q) return fullList;
    return fullList.filter((item) => String(item.name || '').toLowerCase().includes(q));
  }, [fullList, searchKeyword]);

  const totals = useMemo(
    () =>
      fullList.reduce(
        (acc, item) => ({
          sold: acc.sold + Number(item.totalSold || 0),
          revenue: acc.revenue + Number(item.revenue || 0)
        }),
        { sold: 0, revenue: 0 }
      ),
    [fullList]
  );

  useEffect(() => {
    if (!isModalOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen]);

  if (!data || data.length === 0) {
    return (
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-col items-center justify-center min-h-[280px] h-full text-center gap-2">
        <AlertCircle className="w-8 h-8 text-slate-600 mx-auto" />
        <p className="text-xs font-bold text-slate-800">Chưa có đơn dịch vụ nào</p>
        <p className="text-xs text-slate-600">Chưa phát sinh mặt hàng bán ra trong kỳ này.</p>
      </div>
    );
  }

  return (
    <>
      <div className="bg-white p-6 rounded-2xl shadow-xs border border-slate-200 flex flex-col h-full">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-800 shrink-0">
              <Flame className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 leading-tight truncate">Mặt Hàng Bán Chạy</h3>
              <p className="text-xs text-slate-600 font-medium truncate">Đồ ăn, thức uống &amp; sản phẩm bán chạy</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchKeyword('');
              setIsModalOpen(true);
            }}
            aria-label="Mở danh sách toàn bộ mặt hàng đã bán trong kỳ"
            className="px-2.5 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-orange-900 font-bold text-xs border border-orange-300 transition-colors cursor-pointer shrink-0"
          >
            Xem tất cả ({fullList.length})
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {data.map((item, idx) => {
            const rank = idx + 1;
            const revenue = Number(item.revenue || 0);
            return (
              <div
                key={getItemKey(item)}
                className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 ${getRankClass(rank)}`}>
                    {rank}
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-extrabold text-slate-900 truncate">
                      {item.name || 'Món không tên'}
                    </span>
                    <span className="text-xs text-slate-600 font-medium">
                      Thực bán: <strong className="text-slate-900">{item.totalSold}</strong> món
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end shrink-0 pl-3">
                  <span className="font-mono font-black text-xs text-amber-800">
                    {revenue.toLocaleString('vi-VN')} ₫
                  </span>
                  <span className="text-xs text-slate-600 font-medium">Doanh thu</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="top-items-modal-title">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Đóng danh sách mặt hàng bán chạy"
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-slate-900/50 cursor-default"
            />
            <div className="relative z-10 bg-white w-full max-w-2xl max-h-[85vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-orange-800">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 id="top-items-modal-title" className="text-base font-black text-slate-900 leading-tight">
                      Toàn Bộ Mặt Hàng Đã Bán Trong Kỳ
                    </h3>
                    <p className="text-xs text-slate-600 font-medium mt-0.5">
                      {fullList.length} mặt hàng • Tổng {totals.sold.toLocaleString('vi-VN')} món •{' '}
                      <span className="font-mono font-bold text-amber-800">
                        {totals.revenue.toLocaleString('vi-VN')} ₫
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="px-6 py-3 border-b border-slate-200 bg-white">
                <label htmlFor="top-items-search" className="sr-only">
                  Tìm nhanh theo tên mặt hàng
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-600" />
                  <input
                    id="top-items-search"
                    type="text"
                    value={searchKeyword}
                    onChange={(e) => setSearchKeyword(e.target.value)}
                    placeholder="Tìm nhanh theo tên mặt hàng..."
                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-xs font-medium text-slate-900 placeholder:text-slate-500 focus:ring-2 focus:ring-orange-600/20 focus:border-orange-600 outline-none transition"
                  />
                  {searchKeyword && (
                    <button
                      type="button"
                      onClick={() => setSearchKeyword('')}
                      aria-label="Xóa từ khóa tìm kiếm"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-slate-100">
                {filteredItems.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-600 font-medium">
                    Không tìm thấy mặt hàng nào khớp &quot;{searchKeyword.trim()}&quot;.
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const originalRank =
                      fullList.findIndex((x) => getItemKey(x) === getItemKey(item)) + 1;
                    const rank = originalRank > 0 ? originalRank : 1;
                    const revenue = Number(item.revenue || 0);
                    return (
                      <div key={getItemKey(item)} className="flex items-center justify-between py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs shrink-0 ${getRankClass(rank)}`}>
                            {rank}
                          </span>
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-extrabold text-slate-900 truncate">
                              {item.name || 'Món không tên'}
                            </span>
                            <span className="text-xs text-slate-600 font-medium">
                              Thực bán: <strong className="text-slate-900">{item.totalSold}</strong> món
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end shrink-0 pl-3">
                          <span className="font-mono font-black text-xs text-amber-800">
                            {revenue.toLocaleString('vi-VN')} ₫
                          </span>
                          <span className="text-xs text-slate-600 font-medium">Doanh thu</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  Hiển thị {filteredItems.length} / {fullList.length} mặt hàng
                </span>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}