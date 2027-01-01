import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  X,
  Monitor,
  Search,
  Link2,
  Unlink,
  Layers,
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  CheckSquare,
  Square,
} from 'lucide-react';
import gameService from '../../../shared/api/game.service';

export default function GameComputerAssignmentModal({ isOpen, game, onClose, onUpdated }) {
  const [activeTab, setActiveTab] = useState('computers'); // 'computers' | 'zone' | 'all'
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resultBanner, setResultBanner] = useState(null);

  const [assignedComputers, setAssignedComputers] = useState([]);
  const [availableComputers, setAvailableComputers] = useState([]);
  const [zones, setZones] = useState([]);

  // Computers tab state
  const [searchQuery, setSearchQuery] = useState('');
  const [linkFilter, setLinkFilter] = useState('all'); // 'all' | 'assigned' | 'unassigned'
  const [selectedIds, setSelectedIds] = useState([]);

  // Zone tab state
  const [selectedZoneIds, setSelectedZoneIds] = useState([]);
  const [zonePreview, setZonePreview] = useState(null);
  const [loadingZonePreview, setLoadingZonePreview] = useState(false);

  // All computers confirmation
  const [confirmAllChecked, setConfirmAllChecked] = useState(false);

  const fetchAssignments = useCallback(async () => {
    if (!game?.game_id) return;
    setLoading(true);
    setError('');
    try {
      const data = await gameService.getGameAssignments(game.game_id);
      setAssignedComputers(data.assignedComputers || []);
      setAvailableComputers(data.availableComputers || []);
      setZones(data.zones || []);
    } catch (err) {
      setError(err?.message || 'Không thể tải danh sách liên kết máy tính.');
    } finally {
      setLoading(false);
    }
  }, [game?.game_id]);

  useEffect(() => {
    if (isOpen && game?.game_id) {
      setActiveTab('computers');
      setSearchQuery('');
      setLinkFilter('all');
      setSelectedIds([]);
      setSelectedZoneIds([]);
      setZonePreview(null);
      setConfirmAllChecked(false);
      setResultBanner(null);
      fetchAssignments();
    }
  }, [isOpen, game?.game_id, fetchAssignments]);

  // Preview zone computer counts whenever selectedZoneIds changes
  useEffect(() => {
    if (!isOpen || !game?.game_id || activeTab !== 'zone') return;
    if (selectedZoneIds.length === 0) {
      setZonePreview(null);
      return;
    }

    let cancelled = false;
    setLoadingZonePreview(true);
    gameService
      .assignComputers(game.game_id, {
        mode: 'zone',
        zone_ids: selectedZoneIds,
        preview: true,
      })
      .then((res) => {
        if (!cancelled) setZonePreview(res);
      })
      .catch(() => {
        if (!cancelled) setZonePreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingZonePreview(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, game?.game_id, activeTab, selectedZoneIds]);

  const allComputers = useMemo(() => {
    return [...assignedComputers, ...availableComputers].sort(
      (a, b) => Number(a.computer_id) - Number(b.computer_id)
    );
  }, [assignedComputers, availableComputers]);

  const filteredComputers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allComputers.filter((comp) => {
      if (linkFilter === 'assigned' && !comp.is_assigned) return false;
      if (linkFilter === 'unassigned' && comp.is_assigned) return false;
      if (q) {
        const name = (comp.computer_name || '').toLowerCase();
        const code = String(comp.computer_id || '');
        const zone = (comp.ComputerZone?.zone_name || '').toLowerCase();
        if (!name.includes(q) && !code.includes(q) && !zone.includes(q)) return false;
      }
      return true;
    });
  }, [allComputers, linkFilter, searchQuery]);

  if (!isOpen || !game) return null;

  const toggleSelectId = (cid) => {
    setSelectedIds((prev) =>
      prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]
    );
  };

  const allFilteredSelected =
    filteredComputers.length > 0 &&
    filteredComputers.every((c) => selectedIds.includes(c.computer_id));

  const handleToggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredComputers.map((c) => c.computer_id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filteredComputers.map((c) => c.computer_id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleAssignSingle = async (computerId) => {
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      const res = await gameService.assignComputers(game.game_id, {
        mode: 'single',
        computer_id: computerId,
      });
      setResultBanner({
        type: 'success',
        text: `Đã liên kết ${res?.assignedCount || 0} máy tính (bỏ qua trùng: ${res?.skippedCount || 0}).`,
      });
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Không thể liên kết máy tính.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnassignSingle = async (computerId) => {
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      await gameService.unassignComputer(game.game_id, computerId);
      setResultBanner({
        type: 'success',
        text: 'Đã gỡ liên kết máy tính thành công.',
      });
      setSelectedIds((prev) => prev.filter((id) => id !== computerId));
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Không thể gỡ liên kết máy tính.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchAssign = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      const res = await gameService.assignComputers(game.game_id, {
        mode: 'batch',
        computer_ids: selectedIds,
      });
      const failedCount = res?.failedItems?.length || 0;
      setResultBanner({
        type: failedCount > 0 ? 'warning' : 'success',
        text: `Liên kết hàng loạt: Thành công ${res?.assignedCount || 0}, Đã có sẵn ${res?.skippedCount || 0}, Lỗi ${failedCount}.`,
      });
      setSelectedIds([]);
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Lỗi khi liên kết hàng loạt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchUnassign = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      const res = await gameService.unassignComputers(game.game_id, selectedIds);
      setResultBanner({
        type: 'success',
        text: `Đã gỡ ${res?.removedCount || 0} liên kết máy tính.`,
      });
      setSelectedIds([]);
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Lỗi khi gỡ liên kết hàng loạt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignByZone = async () => {
    if (selectedZoneIds.length === 0) return;
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      const res = await gameService.assignComputers(game.game_id, {
        mode: 'zone',
        zone_ids: selectedZoneIds,
      });
      setResultBanner({
        type: 'success',
        text: `Liên kết theo Zone: Thành công ${res?.assignedCount || 0} máy, Đã liên kết trước đó ${res?.skippedCount || 0} máy.`,
      });
      setSelectedZoneIds([]);
      setZonePreview(null);
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Lỗi khi liên kết theo Zone.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignAll = async () => {
    if (!confirmAllChecked) return;
    setSubmitting(true);
    setError('');
    setResultBanner(null);
    try {
      const res = await gameService.assignComputers(game.game_id, {
        mode: 'all',
      });
      setResultBanner({
        type: 'success',
        text: `Liên kết toàn bộ: Đã liên kết mới ${res?.assignedCount || 0} máy, Đã có sẵn ${res?.skippedCount || 0} máy.`,
      });
      setConfirmAllChecked(false);
      await fetchAssignments();
      onUpdated?.();
    } catch (err) {
      setError(err?.message || 'Lỗi khi liên kết toàn bộ máy tính.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedAssignedCount = allComputers.filter(
    (c) => selectedIds.includes(c.computer_id) && c.is_assigned
  ).length;
  const selectedUnassignedCount = allComputers.filter(
    (c) => selectedIds.includes(c.computer_id) && !c.is_assigned
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-slate-900 truncate flex items-center gap-2">
              <Link2 className="w-4.5 h-4.5 text-sky-600 shrink-0" />
              <span>Quản lý liên kết máy tính — {game.name}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Thể loại:{' '}
              <span className="font-semibold text-slate-700">
                {game.GameCategory?.name || 'Chưa phân loại'}
              </span>{' '}
              • Đang liên kết:{' '}
              <span className="font-bold text-emerald-700">
                {assignedComputers.length}/{allComputers.length} máy
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label="Đóng modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab('computers')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'computers'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Từng máy &amp; Hàng loạt
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('zone')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'zone'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Theo Zone
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'all'
                ? 'border-sky-600 text-sky-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            Toàn bộ máy tính
          </button>
        </div>

        {/* Feedback Banners */}
        <div className="px-6 pt-3 space-y-2">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {resultBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{resultBanner.text}</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-sky-600" />
              <span className="text-xs font-medium">Đang tải danh sách máy tính...</span>
            </div>
          ) : activeTab === 'computers' ? (
            <div className="space-y-4">
              {/* Search & Filter Controls */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên máy, mã máy hoặc Zone..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:border-sky-500 outline-none"
                  />
                </div>
                <select
                  value={linkFilter}
                  onChange={(e) => setLinkFilter(e.target.value)}
                  className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 outline-none"
                >
                  <option value="all">Tất cả ({allComputers.length})</option>
                  <option value="assigned">Đã liên kết ({assignedComputers.length})</option>
                  <option value="unassigned">Chưa liên kết ({availableComputers.length})</option>
                </select>
              </div>

              {/* Bulk Selection Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
                <button
                  type="button"
                  onClick={handleToggleSelectAllFiltered}
                  className="flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-sky-700 cursor-pointer"
                >
                  {allFilteredSelected ? (
                    <CheckSquare className="w-4 h-4 text-sky-600" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>Chọn tất cả kết quả đang lọc ({filteredComputers.length})</span>
                </button>

                <div className="flex items-center gap-2">
                  {selectedUnassignedCount > 0 && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleBatchAssign}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Liên kết ({selectedUnassignedCount})
                    </button>
                  )}
                  {selectedAssignedCount > 0 && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleBatchUnassign}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      Gỡ liên kết ({selectedAssignedCount})
                    </button>
                  )}
                </div>
              </div>

              {/* Computer List */}
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-[320px] overflow-y-auto">
                {filteredComputers.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Không tìm thấy máy tính phù hợp.
                  </div>
                ) : (
                  filteredComputers.map((comp) => {
                    const isChecked = selectedIds.includes(comp.computer_id);
                    return (
                      <div
                        key={comp.computer_id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectId(comp.computer_id)}
                            className="w-4 h-4 rounded border-slate-300 text-sky-600 cursor-pointer"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {comp.computer_name}{' '}
                              <span className="font-mono text-[10px] text-slate-400">
                                (#{comp.computer_id})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              Zone: {comp.ComputerZone?.zone_name || 'Chưa phân khu'} • Trạng thái
                              máy: {comp.status}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              comp.is_assigned
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {comp.is_assigned ? 'Đã liên kết' : 'Chưa liên kết'}
                          </span>

                          {comp.is_assigned ? (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleUnassignSingle(comp.computer_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Unlink className="w-3 h-3" />
                              Gỡ
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleAssignSingle(comp.computer_id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Link2 className="w-3 h-3" />
                              Liên kết
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : activeTab === 'zone' ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600">
                Chọn một hoặc nhiều Zone bên dưới để liên kết toàn bộ máy tính hiện có trong các
                Zone đó với game <strong className="text-slate-900">{game.name}</strong>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {zones.map((zone) => {
                  const checked = selectedZoneIds.includes(zone.zone_id);
                  return (
                    <label
                      key={zone.zone_id}
                      className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                        checked
                          ? 'bg-sky-50 border-sky-300 text-sky-900'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedZoneIds((prev) =>
                            prev.includes(zone.zone_id)
                              ? prev.filter((id) => id !== zone.zone_id)
                              : [...prev, zone.zone_id]
                          )
                        }
                        className="w-4 h-4 rounded border-slate-300 text-sky-600"
                      />
                      <span className="text-xs font-bold">{zone.zone_name}</span>
                    </label>
                  );
                })}
              </div>

              {selectedZoneIds.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  {loadingZonePreview ? (
                    <span className="text-slate-500">
                      Đang tính số lượng máy tính trong Zone...
                    </span>
                  ) : zonePreview ? (
                    <>
                      <p className="font-bold text-slate-800">
                        Tổng số máy trong Zone đã chọn: {zonePreview.totalInZones} máy
                      </p>
                      <p className="text-slate-600">
                        Sẽ liên kết mới:{' '}
                        <strong className="text-sky-700">{zonePreview.toAssignCount} máy</strong>{' '}
                        (Đã liên kết trước đó: {zonePreview.alreadyAssignedCount} máy)
                      </p>
                    </>
                  ) : null}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submitting || selectedZoneIds.length === 0}
                  onClick={handleAssignByZone}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Đang xử lý...' : 'Xác nhận liên kết theo Zone'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
                <p className="font-extrabold">Liên kết với toàn bộ máy tính hợp lệ</p>
                <p>
                  Hệ thống hiện có <strong>{allComputers.length}</strong> máy tính hợp lệ (chưa liên
                  kết: <strong>{availableComputers.length}</strong> máy). Thao tác sẽ xử lý theo
                  batch và tự động bỏ qua các máy đã liên kết.
                </p>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmAllChecked}
                  onChange={(e) => setConfirmAllChecked(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-sky-600"
                />
                <span>
                  Tôi xác nhận muốn liên kết trò chơi "{game.name}" với toàn bộ máy tính hợp lệ
                </span>
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submitting || !confirmAllChecked}
                  onClick={handleAssignAll}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Đang xử lý...' : 'Liên kết toàn bộ máy tính'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
