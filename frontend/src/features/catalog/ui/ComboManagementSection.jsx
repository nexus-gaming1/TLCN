import { useState, useEffect } from 'react';
import {
  Clock,
  Layers,
  Plus,
  Edit2,
  Trash2,
  CheckCircle,
  XCircle,
  Coffee,
  AlertCircle,
  RefreshCw,
  Search,
  Filter,
  X,
} from 'lucide-react';
import comboService from '../../../shared/api/combo.service';
import CreateEditComboModal from './CreateEditComboModal';

function formatComboTimeWindow(combo) {
  if (combo.start_time && combo.end_time) {
    return `${combo.start_time.slice(0, 5)} - ${combo.end_time.slice(0, 5)}`;
  }
  return 'Cả ngày (24/7)';
}

async function runToggleComboStatus(combo) {
  try {
    await comboService.toggleComboStatus(combo.combo_id, !combo.is_active);
    return true;
  } catch (err) {
    alert(err.message || 'Lỗi khi thay đổi trạng thái gói combo');
    return false;
  }
}

async function runDeleteCombo(combo) {
  const confirmed = window.confirm(
    `Bạn có chắc chắn muốn xóa gói "${combo.name}"? Nếu gói đã có lịch sử đơn hàng, hệ thống sẽ tự động chuyển sang ngừng kinh doanh để bảo toàn dữ liệu.`
  );
  if (!confirmed) return false;

  try {
    const res = await comboService.deleteCombo(combo.combo_id);
    alert(res?.message || 'Xóa gói combo thành công');
    return true;
  } catch (err) {
    alert(err.message || 'Lỗi khi xóa gói combo');
    return false;
  }
}

async function runSaveCombo(payload, comboId) {
  if (comboId) {
    await comboService.updateCombo(comboId, payload);
  } else {
    await comboService.createCombo(payload);
  }
}

function ComboToolbar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  zoneFilter,
  onZoneChange,
  hasActiveFilters,
  onResetFilters,
  onRefresh,
  readOnly,
  onCreate,
  hideActions = false,
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
      <div className="flex flex-wrap items-center gap-2.5 flex-1">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Tìm kiếm gói Combo Time"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm kiếm gói Combo Time..."
            className="w-full h-[38px] pl-9 pr-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 placeholder-slate-400 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="h-[38px] flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white focus-within:border-cyan-500">
          <Layers className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
          <select
            value={zoneFilter}
            onChange={(e) => onZoneChange(e.target.value)}
            aria-label="Lọc theo cấp Zone"
            className="h-full text-xs font-bold text-slate-700 bg-transparent border-0 outline-none focus:outline-none cursor-pointer"
          >
            <option value="all">Tất cả Zone</option>
            <option value="1">Zone Tier ≤ 1 (Phổ thông)</option>
            <option value="2">Zone Tier ≤ 2 (Thi đấu / VIP)</option>
            <option value="3">Zone Tier ≤ 3 (Streamer)</option>
            <option value="4">Zone Tier ≤ 4 (Siêu VIP)</option>
          </select>
        </div>

        <div className="h-[38px] flex items-center gap-2 px-3 rounded-xl border border-slate-200 bg-white focus-within:border-cyan-500">
          <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value)}
            aria-label="Lọc theo trạng thái gói Combo"
            className="h-full text-xs font-bold text-slate-700 bg-transparent border-0 outline-none focus:outline-none cursor-pointer"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang bán</option>
            <option value="inactive">Tạm ngưng</option>
          </select>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Xóa lọc</span>
          </button>
        )}
      </div>

      {!hideActions && (
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl border border-slate-200 transition-colors cursor-pointer"
            title="Tải lại danh sách"
            aria-label="Tải lại danh sách gói Combo"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {!readOnly && (
            <button
              type="button"
              onClick={onCreate}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs flex items-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Tạo Gói Combo Mới</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ComboEmptyState({ readOnly, hasActiveFilters, onCreate }) {
  return (
    <div className="py-16 text-center bg-white rounded-2xl border border-dashed border-slate-300 p-8">
      <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
      <h3 className="text-sm font-extrabold text-slate-700">
        {hasActiveFilters ? 'Không có gói Combo nào khớp bộ lọc' : 'Chưa có gói Combo Time nào'}
      </h3>
      <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
        {hasActiveFilters || readOnly
          ? 'Thử thay đổi từ khóa tìm kiếm, cấp Zone hoặc trạng thái để xem các gói Combo khác.'
          : 'Tạo các gói Combo giờ chơi kèm sản phẩm và đồ uống để thu hút khách hàng và tối ưu doanh thu phòng máy.'}
      </p>
      {!readOnly && !hasActiveFilters && (
        <button
          type="button"
          onClick={onCreate}
          className="mt-4 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo Gói Đầu Tiên</span>
        </button>
      )}
    </div>
  );
}

function ComboIncludedItems({ items }) {
  return (
    <div className="mt-3.5">
      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
        <Coffee className="w-3 h-3 text-amber-600" />
        Dịch Vụ Kèm Theo ({items.length})
      </span>

      {items.length === 0 ? (
        <span className="text-xs text-slate-400 italic">Chỉ gồm giờ chơi, không kèm F&amp;B</span>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {items.map((it) => (
            <span
              key={it.combo_item_id || `${it.service_item_id}-${it.quantity}`}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200 text-amber-900 text-xs font-semibold"
            >
              <span>{it.serviceItem?.name || `Món #${it.service_item_id}`}</span>
              <span className="tabular-nums font-bold text-amber-700 bg-amber-100 px-1 rounded text-[10px]">
                x{it.quantity}
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function ComboCardFooter({ combo, onToggleStatus, onEdit, onDelete }) {
  const isActive = Boolean(combo.is_active);

  return (
    <div className="flex items-center justify-between gap-2 mt-5 pt-3 border-t border-slate-100">
      <button
        type="button"
        onClick={() => onToggleStatus(combo)}
        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
          isActive
            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
        }`}
      >
        {isActive ? (
          <>
            <XCircle className="w-3.5 h-3.5 text-slate-500" />
            <span>Ngưng Bán</span>
          </>
        ) : (
          <>
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Kích Hoạt</span>
          </>
        )}
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onEdit(combo)}
          className="p-1.5 hover:bg-slate-100 text-slate-600 rounded-lg transition-colors cursor-pointer"
          title="Chỉnh sửa combo"
          aria-label={`Chỉnh sửa gói ${combo.name}`}
        >
          <Edit2 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(combo)}
          className="p-1.5 hover:bg-rose-50 text-rose-600 rounded-lg transition-colors cursor-pointer"
          title="Xóa combo"
          aria-label={`Xóa gói ${combo.name}`}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function ComboCard({ combo, readOnly, onToggleStatus, onEdit, onDelete }) {
  const durationMins = combo.duration_minutes || combo.duration_time || 0;
  const hours = (durationMins / 60).toFixed(1);
  const items = combo.comboItems || [];
  const isActive = Boolean(combo.is_active);
  const formattedPrice = Number.parseFloat(combo.price || 0).toLocaleString('vi-VN');

  return (
    <div
      className={`bg-white rounded-2xl border p-5 flex flex-col justify-between shadow-xs transition-all hover:shadow-md ${
        isActive ? 'border-slate-200/90' : 'border-slate-200 bg-slate-50/60 opacity-80'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase border ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-500 border-slate-200'
                }`}
              >
                {isActive ? 'Đang Bán' : 'Tạm Ngưng'}
              </span>

              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                Zone Tier ≤ {combo.allowed_tier || 1}
              </span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900 mt-1.5">{combo.name}</h3>
          </div>

          <div className="text-right shrink-0">
            <span className="text-lg font-black tabular-nums text-emerald-600">
              {formattedPrice}đ
            </span>
          </div>
        </div>

        {combo.description && (
          <p className="text-xs text-slate-500 mt-2.5 line-clamp-2">{combo.description}</p>
        )}

        <div className="grid grid-cols-2 gap-2 mt-3.5 pt-3 border-t border-slate-100 text-xs">
          <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                Thời lượng
              </span>
              <span className="font-extrabold tabular-nums text-slate-800">
                {durationMins} phút ({hours}h)
              </span>
            </div>
          </div>

          <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-500 shrink-0" />
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                Khung Giờ
              </span>
              <span className="font-extrabold text-slate-800 text-[11px]">
                {formatComboTimeWindow(combo)}
              </span>
            </div>
          </div>
        </div>

        <ComboIncludedItems items={items} />
      </div>

      {!readOnly && (
        <ComboCardFooter
          combo={combo}
          onToggleStatus={onToggleStatus}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}

function ComboGridContent({
  loading,
  combos,
  readOnly,
  hasActiveFilters,
  onCreate,
  onToggleStatus,
  onEdit,
  onDelete,
}) {
  if (loading) {
    return (
      <div className="py-20 text-center bg-white rounded-2xl border border-slate-200">
        <div className="inline-block w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-bold text-slate-500">Đang tải danh sách gói Combo Time...</p>
      </div>
    );
  }

  if (combos.length === 0) {
    return (
      <ComboEmptyState
        readOnly={readOnly}
        hasActiveFilters={hasActiveFilters}
        onCreate={onCreate}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      {combos.map((combo) => (
        <ComboCard
          key={combo.combo_id}
          combo={combo}
          readOnly={readOnly}
          onToggleStatus={onToggleStatus}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

export default function ComboManagementSection({
  readOnly = false,
  refreshTrigger = 0,
  createTrigger = 0,
  hideToolbarActions = false,
}) {
  const [combos, setCombos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCombo, setEditingCombo] = useState(null);

  const fetchCombos = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await comboService.getCombos(true);
      setCombos(data || []);
    } catch (err) {
      setError(err.message || 'Lỗi khi tải danh sách gói Combo');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchCombos();
  }, [refreshTrigger]);

  useEffect(() => {
    if (createTrigger > 0 && !readOnly) {
      setEditingCombo(null);
      setIsModalOpen(true);
    }
  }, [createTrigger, readOnly]);

  const handleToggleStatus = async (combo) => {
    const ok = await runToggleComboStatus(combo);
    if (ok) await fetchCombos();
  };

  const handleDeleteCombo = async (combo) => {
    const ok = await runDeleteCombo(combo);
    if (ok) await fetchCombos();
  };

  const handleSaveCombo = async (payload, comboId) => {
    await runSaveCombo(payload, comboId);
    await fetchCombos();
  };

  const openCreateModal = () => {
    setEditingCombo(null);
    setIsModalOpen(true);
  };

  const openEditModal = (combo) => {
    setEditingCombo(combo);
    setIsModalOpen(true);
  };

  const normalizedSearch = searchQuery.toLowerCase().trim();
  const hasActiveFilters =
    Boolean(normalizedSearch) || statusFilter !== 'all' || zoneFilter !== 'all';

  const filteredCombos = combos.filter((c) => {
    const matchesSearch =
      !normalizedSearch ||
      (c.name || '').toLowerCase().includes(normalizedSearch) ||
      (c.description || '').toLowerCase().includes(normalizedSearch);
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && Boolean(c.is_active)) ||
      (statusFilter === 'inactive' && !c.is_active);
    const matchesZone = zoneFilter === 'all' || Number(c.allowed_tier || 1) === Number(zoneFilter);

    return matchesSearch && matchesStatus && matchesZone;
  });

  return (
    <div className="space-y-6">
      <ComboToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        zoneFilter={zoneFilter}
        onZoneChange={setZoneFilter}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={() => {
          setSearchQuery('');
          setStatusFilter('all');
          setZoneFilter('all');
        }}
        onRefresh={() => {
          void fetchCombos();
        }}
        readOnly={readOnly}
        onCreate={openCreateModal}
        hideActions={hideToolbarActions}
      />

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2 font-semibold">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <ComboGridContent
        loading={loading}
        combos={filteredCombos}
        readOnly={readOnly}
        hasActiveFilters={hasActiveFilters}
        onCreate={openCreateModal}
        onToggleStatus={(combo) => {
          void handleToggleStatus(combo);
        }}
        onEdit={openEditModal}
        onDelete={(combo) => {
          void handleDeleteCombo(combo);
        }}
      />

      {!readOnly && (
        <CreateEditComboModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingCombo(null);
          }}
          combo={editingCombo}
          onSubmit={handleSaveCombo}
        />
      )}
    </div>
  );
}
