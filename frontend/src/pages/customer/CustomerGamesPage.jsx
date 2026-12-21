import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Gamepad2,
  Search,
  Play,
  RefreshCw,
  Monitor,
  Cloud,
  AlertCircle,
  Loader2,
  Tag,
  ArrowRight,
  X,
  MapPin
} from 'lucide-react';
import CustomerLayout from '../../widgets/layouts/customer/CustomerLayout';
import gameService from '../../shared/api/game.service';
import MenuItemImage from '../../shared/ui/MenuItemImage';
import MachineService from '../../shared/api/machine.service';
import { findPricingPlan, formatCurrency } from '../../shared/utils/pricing';
import FloatingToast from '../../shared/ui/FloatingToast';
import SupportedComputersBadgeList from '../../features/games/ui/SupportedComputersBadgeList';
import { socket, connectSocket } from '../../shared/socket/socket';

export default function CustomerGamesPage({ user, onLogout }) {
  const navigate = useNavigate();
  const memberId = user?.member_id ?? user?.id ?? user?.user_id;

  const [games, setGames] = useState([]);
  const [categories, setCategories] = useState([]);
  const [sessionContext, setSessionContext] = useState({
    hasActiveSession: false,
    sessionMode: 'NO_SESSION',
    isRemote: false,
    computerId: null,
    computerName: null
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showOnlyAssignedGames, setShowOnlyAssignedGames] = useState(false);
  const prevHasSessionRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [launchingGameId, setLaunchingGameId] = useState(null);
  const [machinePickerState, setMachinePickerState] = useState(null);
  const [toast, setToast] = useState(null);

  const loadCatalog = useCallback(async (scopeOverride) => {
    setLoading(true);
    setError('');
    try {
      const params = scopeOverride ? { scope: scopeOverride } : {};
      const data = await gameService.getCustomerGames(params);
      setGames(Array.isArray(data?.games) ? data.games : []);
      setCategories(Array.isArray(data?.categories) ? data.categories : []);
      if (data?.sessionContext) {
        setSessionContext(data.sessionContext);
        const hasActive = Boolean(data.sessionContext.hasActiveSession);
        if (prevHasSessionRef.current !== hasActive) {
          prevHasSessionRef.current = hasActive;
          setShowOnlyAssignedGames(hasActive);
        }
      }
    } catch (err) {
      setError(err?.message || 'Không thể tải danh sách trò chơi từ máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleToggleScope = (checked) => {
    setShowOnlyAssignedGames(checked);
    if (sessionContext.hasActiveSession) {
      void loadCatalog(checked ? 'assigned' : 'all');
    }
  };

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Đồng bộ realtime khi phiên thuê hoặc pairing thay đổi
  useEffect(() => {
    if (!memberId) return undefined;
    connectSocket();
    socket.emit('customer:join', memberId);

    const handleSessionChange = () => {
      void loadCatalog();
    };

    socket.on('rental:session_ended', handleSessionChange);
    socket.on('remote:pairing:completed', handleSessionChange);
    socket.on('remote:pairing:cancelled', handleSessionChange);

    return () => {
      socket.off('rental:session_ended', handleSessionChange);
      socket.off('remote:pairing:completed', handleSessionChange);
      socket.off('remote:pairing:cancelled', handleSessionChange);
    };
  }, [memberId, loadCatalog]);

  // Lọc theo từ khóa, thể loại và phạm vi hiển thị (không trùng lặp)
  const filteredGames = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const seen = new Set();

    return games.filter((g) => {
      if (seen.has(g.game_id)) return false;
      seen.add(g.game_id);

      if (showOnlyAssignedGames && sessionContext.hasActiveSession && g.is_assigned_to_computer === false) {
        return false;
      }

      if (selectedCategory !== 'all' && String(g.category_id) !== String(selectedCategory)) {
        return false;
      }

      if (keyword) {
        const name = (g.name || '').toLowerCase();
        const cat = (g.GameCategory?.name || '').toLowerCase();
        if (!name.includes(keyword) && !cat.includes(keyword)) {
          return false;
        }
      }

      return true;
    });
  }, [games, searchQuery, selectedCategory, showOnlyAssignedGames, sessionContext.hasActiveSession]);

  const handleLaunchGame = async (game) => {
    // Chống nhấn liên tục
    if (launchingGameId !== null) return;

    // Trường hợp 1: Chưa thuê máy -> mở Modal chọn máy ONLINE + Remote + có liên kết game
    if (!sessionContext?.hasActiveSession) {
      setLaunchingGameId(game.game_id);
      try {
        const supportedIds = new Set(
          (game.supported_computers || []).map((c) => Number(c.computer_id))
        );

        if (supportedIds.size === 0) {
          setToast({
            type: 'warning',
            title: 'Chưa có máy phù hợp',
            message: `Hiện chưa có máy trạm nào được cài đặt "${game.name}".`
          });
          return;
        }

        const remoteMachines = await MachineService.getRemoteMachines();
        console.log(remoteMachines, 'remoteMachines');
        const now = new Date();
        const compatibleMachines = (Array.isArray(remoteMachines) ? remoteMachines : [])
          .filter((m) => {
            const isOnline = String(m?.status || '').toUpperCase() === 'ONLINE';
            const isRemoteEnabled = m?.is_remote_enabled === true;
            const isLinked = supportedIds.has(Number(m?.computer_id));
            return isOnline && isRemoteEnabled && isLinked;
          })
          .map((m) => {
            const plan = findPricingPlan(m, now, 'REMOTE');
            return {
              ...m,
              pricePerHour: plan?.price_per_hour != null ? Number(plan.price_per_hour) : null
            };
          });

        if (compatibleMachines.length === 0) {
          setToast({
            type: 'warning',
            title: 'Không có máy sẵn sàng',
            message: `Hiện không có máy ONLINE hỗ trợ Remote nào đang chạy được "${game.name}".`
          });
          return;
        }

        setMachinePickerState({ game, machines: compatibleMachines });
      } catch (err) {
        setToast({
          type: 'error',
          title: 'Không thể tải danh sách máy',
          message: err?.message || 'Vui lòng thử lại sau.'
        });
      } finally {
        setLaunchingGameId(null);
      }
      return;
    }

    setLaunchingGameId(game.game_id);
    try {
      const res = await gameService.launchCustomerGame(game.game_id);
      setToast({
        type: 'success',
        title: 'Mở game thành công',
        message: res?.message || `Đã gửi yêu cầu mở "${game.name}" tới máy ${sessionContext.computerName}.`
      });
    } catch (err) {
      setToast({
        type: 'error',
        title: 'Không thể mở game',
        message: err?.message || `Không thể khởi chạy "${game.name}" trên máy trạm.`
      });
    } finally {
      setLaunchingGameId(null);
    }
  };

  return (
    <CustomerLayout user={user} onLogout={onLogout} activeTab="games">
      <FloatingToast toast={toast} onClose={() => setToast(null)} />

      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs items-center justify-between gap-4">

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20">
                  <Gamepad2 className="w-6 h-6" />
                </div>
                <span>Kho Game NEXUS</span>
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                Khám phá kho trò chơi và khởi chạy trực tiếp trên máy trạm bạn đang thuê.
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadCatalog(sessionContext.hasActiveSession ? (showOnlyAssignedGames ? 'assigned' : 'all') : undefined)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-center"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>
        </div>
        {/* Session Status Banner */}
        {sessionContext.hasActiveSession ? (
          <div
            className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${sessionContext.isRemote
              ? 'bg-sky-50/90 border-sky-200 text-sky-900'
              : 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
              }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${sessionContext.isRemote ? 'bg-sky-100 text-sky-700' : 'bg-emerald-100 text-emerald-700'
                  }`}
              >
                {sessionContext.isRemote ? <Cloud className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
              </div>
              <div>
                <p className="text-xs font-extrabold">
                  {sessionContext.isRemote
                    ? `Đang thuê máy từ xa (Remote) — ${sessionContext.computerName}`
                    : `Đang thuê máy trực tiếp — ${sessionContext.computerName}`}
                </p>
                <p className="text-[11px] opacity-80 mt-0.5">
                  {sessionContext.isRemote
                    ? 'Chỉ hiển thị các trò chơi đã được cài đặt và liên kết trên máy Remote bạn đang sử dụng.'
                    : 'Chọn trò chơi đã cài đặt trên máy để khởi chạy ngay lập tức.'}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/90 text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-xs font-extrabold">Bạn chưa có phiên thuê máy đang hoạt động</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Bạn có thể xem toàn bộ danh sách game, vui lòng thuê máy trước khi sử dụng tính năng mở game.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/customer/remote-rental')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <span>Thuê máy ngay</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm theo tên game..."
              className="w-full h-[42px] pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 outline-none focus:outline-none focus:border-cyan-500 transition-colors"
            />
          </div>

          <div className="h-[42px] flex items-center gap-2 bg-white border border-slate-200 focus-within:border-cyan-500 rounded-xl px-3.5 transition-colors">
            <Tag className="w-4 h-4 text-cyan-600 shrink-0" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Lọc theo thể loại"
              className="h-full text-xs font-bold text-slate-700 bg-transparent border-0 outline-none focus:outline-none focus-visible:outline-none focus:ring-0 cursor-pointer pr-2"
            >
              <option value="all">Tất cả thể loại</option>
              {categories.map((cat) => (
                <option key={cat.category_id} value={cat.category_id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <label
            className={`h-[42px] inline-flex items-center gap-2.5 px-3.5 rounded-xl border text-xs font-bold select-none transition-colors whitespace-nowrap ${sessionContext.hasActiveSession
              ? 'bg-white border-slate-200 text-slate-700 cursor-pointer hover:bg-slate-50'
              : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            title={
              sessionContext.hasActiveSession
                ? 'Bật để chỉ xem game được cài trên máy bạn đang thuê'
                : 'Chỉ khả dụng khi bạn đang có phiên thuê máy'
            }
          >
            <input
              type="checkbox"
              checked={showOnlyAssignedGames}
              disabled={!sessionContext.hasActiveSession}
              onChange={(e) => handleToggleScope(e.target.checked)}
              className="w-4 h-4 accent-cyan-600 rounded cursor-pointer disabled:cursor-not-allowed"
            />
            <span>Chỉ hiển thị game trên máy đang thuê</span>
          </label>
        </div>

        {/* Error */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Game Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-cyan-600" />
            <span className="text-xs font-medium">Đang tải kho game...</span>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center text-center text-slate-400">
            <Gamepad2 className="w-10 h-10 mb-3 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Không tìm thấy trò chơi phù hợp</p>
            <p className="text-xs text-slate-500 mt-1">
              {sessionContext.isRemote
                ? 'Máy Remote hiện tại chưa có game phù hợp với bộ lọc hoặc chưa được gán game.'
                : 'Vui lòng thử lại với từ khóa hoặc thể loại khác.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredGames.map((game) => {
              const isLaunchingThis = launchingGameId === game.game_id;
              const isAnyLaunching = launchingGameId !== null;
              const isAssigned = game.is_assigned_to_computer !== false;

              return (
                <div
                  key={game.game_id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                >
                  <div className="relative overflow-hidden">
                    <MenuItemImage
                      src={game.cover_image_url}
                      alt={game.name}
                      width={640}
                      height={360}
                      aspectClassName="aspect-video"
                      fallbackIcon={<Gamepad2 aria-hidden="true" className="w-10 h-10 text-slate-300" />}
                    />
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/90 text-white shadow-xs">
                      Sẵn sàng
                    </span>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 line-clamp-1">
                        {game.name}
                      </h3>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {game.GameCategory?.name || 'Khác'}
                        </span>
                        {sessionContext.hasActiveSession && !sessionContext.isRemote && !isAssigned && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Chưa gán cho máy này
                          </span>
                        )}
                      </div>

                      <SupportedComputersBadgeList computers={game.supported_computers} />
                    </div>

                    <button
                      type="button"
                      disabled={isAnyLaunching}
                      onClick={() => handleLaunchGame(game)}
                      className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${!sessionContext.hasActiveSession
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        : 'bg-gradient-to-r from-cyan-600 to-sky-600 hover:from-cyan-700 hover:to-sky-700 text-white shadow-xs'
                        }`}
                    >
                      {isLaunchingThis ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang mở game...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Mở game</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal chọn máy có thể chạy game khi chưa thuê máy */}
      {machinePickerState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chọn máy chơi ${machinePickerState.game?.name || ''}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Đóng hộp thoại chọn máy"
            onClick={() => setMachinePickerState(null)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs border-0 p-0 cursor-default"
          />
          <div className="relative z-10 bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Chọn máy chơi {machinePickerState.game?.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chỉ hiển thị các máy ONLINE, hỗ trợ Remote và đã cài đặt trò chơi này.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMachinePickerState(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-3">
              {machinePickerState.machines.map((m) => (
                <div
                  key={m.computer_id}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-sky-300 bg-slate-50/60 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {m.computer_name || `PC-${m.computer_id}`}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        ONLINE
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-600 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {m.ComputerZone?.zone_name || 'Khu vực thường'}
                      </span>
                      <span className="font-bold text-sky-700">
                        {m.pricePerHour != null
                          ? `${formatCurrency(m.pricePerHour)}/giờ`
                          : 'Chưa có bảng giá'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const targetId = m.computer_id;
                      setMachinePickerState(null);
                      void navigate('/customer/remote-rental', {
                        state: { preselectComputerId: targetId }
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                  >
                    Thuê ngay
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </CustomerLayout>
  );
}
