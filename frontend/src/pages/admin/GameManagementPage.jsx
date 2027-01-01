import { useState, useEffect, useMemo } from 'react';
import Header from '../../widgets/header/Header';
import Sidebar from '../../widgets/sidebar/Sidebar';
import Footer from '../../widgets/footer/Footer';
import gameService from '../../shared/api/game.service';
import GameKpiCards from '../../features/games/ui/GameKpiCards';
import GameFilterBar from '../../features/games/ui/GameFilterBar';
import GameTable from '../../features/games/ui/GameTable';
import GameTableSkeleton from '../../features/games/ui/GameTableSkeleton';
import GameFormModal from '../../features/games/ui/GameFormModal';
import GameComputerAssignmentModal from '../../features/games/ui/GameComputerAssignmentModal';
import Pagination from '../../shared/ui/Pagination';
import FloatingToast from '../../shared/ui/FloatingToast';
import PageHeader from '../../shared/ui/PageHeader';
import { useAuth } from '../../shared/context/AuthContext';
import { AlertCircle, X, Gamepad2, FolderOpen } from 'lucide-react';

export default function GameManagementPage({ user, onLogout }) {
  const { role } = useAuth();
  const isAdmin = role === 'ADMIN';

  const [allGames, setAllGames] = useState([]);
  const [categories, setCategories] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // Filters State
  const [filters, setFilters] = useState({
    search: '',
    category_id: 'all',
    is_remote_supported: 'all',
    is_available: 'all',
  });

  // Modals State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingGame, setEditingGame] = useState(null);
  const [assigningGame, setAssigningGame] = useState(null);
  const [viewingGame, setViewingGame] = useState(null);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Thông báo toast nổi đa năng (Success, Warning/Tạm ngưng, Error)
  const showToast = (payload, type = 'success') => {
    if (typeof payload === 'string') {
      setToast({
        type,
        title: type === 'warning' ? 'Đã tạm ngưng' : type === 'error' ? 'Lỗi' : 'Thành công',
        message: payload,
      });
    } else {
      setToast(payload);
    }
  };

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Tải danh sách categories
  const fetchCategories = async () => {
    try {
      const data = await gameService.getCategories();
      if (Array.isArray(data)) {
        setCategories(data);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh mục game:', err);
    }
  };

  // Đồng bộ thể loại mới vừa tạo từ Form Modal
  const handleCategoryCreated = (newCat) => {
    if (!newCat) return;
    setCategories((prev) => {
      if (prev.some((c) => c.category_id === newCat.category_id)) return prev;
      return [...prev, newCat];
    });
    showToast({
      type: 'success',
      title: 'Thêm thể loại mới',
      message: `Đã tạo thể loại "${newCat.name}" vào danh mục.`,
    });
  };

  // Tải toàn bộ kho game và metrics một lần duy nhất từ MySQL Backend (High Performance Architecture)
  const fetchGamesData = async (isInitial = false) => {
    if (isInitial) setInitialLoading(true);
    setError(null);
    try {
      const result = await gameService.getGames({});
      setAllGames(result.games || []);
      setMetrics(result.metrics || null);
    } catch (err) {
      console.error('Lỗi khi tải danh sách game:', err);
      setError('Không thể kết nối CSDL MySQL backend hoặc máy chủ. Vui lòng kiểm tra lại dịch vụ.');
    } finally {
      if (isInitial) setInitialLoading(false);
    }
  };

  useEffect(() => {
    void fetchCategories();
    void fetchGamesData(true);
  }, []);

  // Bộ lọc thay đổi
  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setFilters({
      search: '',
      category_id: 'all',
      is_remote_supported: 'all',
      is_available: 'all',
    });
    setCurrentPage(1);
  };

  // Tối ưu lọc dữ liệu tức thì tại Client (0ms In-Memory Filter) - Triệt tiêu 100% độ trễ backend & giật layout
  const filteredGames = useMemo(() => {
    return allGames.filter((game) => {
      // 1. Lọc theo từ khóa tìm kiếm (Tên, đường dẫn, tham số, thể loại)
      if (filters.search && filters.search.trim()) {
        const term = filters.search.trim().toLowerCase();
        const matchName = (game.name || '').toLowerCase().includes(term);
        const matchPath = (game.executable_path || '').toLowerCase().includes(term);
        const matchCategory = (game.GameCategory?.name || '').toLowerCase().includes(term);
        if (!matchName && !matchPath && !matchCategory) {
          return false;
        }
      }

      // 2. Lọc theo thể loại
      if (filters.category_id && filters.category_id !== 'all') {
        if (String(game.category_id) !== String(filters.category_id)) {
          return false;
        }
      }

      // 3. Lọc theo Remote Play
      if (filters.is_remote_supported !== undefined && filters.is_remote_supported !== 'all') {
        const isRemote = String(filters.is_remote_supported) === 'true';
        if (Boolean(game.is_remote_supported) !== isRemote) {
          return false;
        }
      }

      // 4. Lọc theo Trạng thái phục vụ
      if (filters.is_available !== undefined && filters.is_available !== 'all') {
        const isAvail = String(filters.is_available) === 'true';
        if (Boolean(game.is_available) !== isAvail) {
          return false;
        }
      }

      return true;
    });
  }, [allGames, filters]);

  // Phân trang dữ liệu
  const paginatedGames = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredGames.slice(startIndex, startIndex + pageSize);
  }, [filteredGames, currentPage, pageSize]);

  // Thao tác Tạo Game Mới (hỗ trợ cả JSON lẫn FormData khi tải ảnh bìa)
  const handleCreateGame = async (gameData) => {
    const created = await gameService.createGame(gameData);
    const createdName =
      created?.name || (gameData instanceof FormData ? gameData.get('name') : gameData?.name) || '';
    showToast({
      type: 'success',
      title: 'Thêm trò chơi thành công',
      message: `Đã thêm "${createdName}" vào kho game.`,
    });
    void fetchGamesData();
  };

  // Thao tác Chỉnh Sửa Game (ưu tiên dữ liệu server trả về để cập nhật ngay URL ảnh Cloudinary)
  const handleUpdateGame = async (gameId, updateData) => {
    const updated = await gameService.updateGame(gameId, updateData);
    showToast({
      type: 'success',
      title: 'Cập nhật thành công',
      message: 'Thông tin trò chơi đã được cập nhật thành công!',
    });
    const mergedPatch = updated || (updateData instanceof FormData ? {} : updateData);
    setAllGames((prev) => prev.map((g) => (g.game_id === gameId ? { ...g, ...mergedPatch } : g)));
    if (editingGame && editingGame.game_id === gameId) {
      setEditingGame((prev) => (prev ? { ...prev, ...mergedPatch } : null));
    }
    void fetchGamesData();
    return updated;
  };

  // Thao tác Bật/Tắt Trạng Thái Phục Vụ (Optimistic Update 0ms)
  const handleToggleAvailability = async (game) => {
    try {
      // Cập nhật giao diện lập tức (0ms)
      setAllGames((prev) =>
        prev.map((g) => (g.game_id === game.game_id ? { ...g, is_available: !g.is_available } : g))
      );
      if (editingGame && editingGame.game_id === game.game_id) {
        setEditingGame((prev) => (prev ? { ...prev, is_available: !prev.is_available } : null));
      }

      const updated = await gameService.toggleAvailability(game.game_id);
      if (updated.is_available) {
        showToast({
          type: 'success',
          title: 'Đã kích hoạt trò chơi',
          message: `Trò chơi "${game.name}" đã sẵn sàng phục vụ trên các máy trạm.`,
        });
      } else {
        showToast({
          type: 'warning',
          title: 'Đã ngưng kích hoạt trò chơi',
          message: `Trò chơi "${game.name}" đã tạm ngưng hiển thị trên máy trạm hội viên.`,
        });
      }
      // Đồng bộ lại metrics tổng thể
      void fetchGamesData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Lỗi cập nhật trạng thái',
        message: err?.message || 'Không thể thay đổi trạng thái trò chơi',
      });
      void fetchGamesData();
    }
  };

  // Thao tác Xóa Game
  const handleDeleteGame = async (game) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa trò chơi "${game.name}" khỏi kho game?`)) {
      return;
    }
    try {
      await gameService.deleteGame(game.game_id);
      showToast({
        type: 'success',
        title: 'Đã xóa trò chơi',
        message: `Đã chuyển trò chơi "${game.name}" vào thùng rác thành công!`,
      });
      void fetchGamesData();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Lỗi khi xóa trò chơi',
        message: err?.message || 'Không thể xóa trò chơi',
      });
    }
  };

  // Xuất danh sách game (dựa trên danh sách đang được lọc)
  const handleExport = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['ID,Tên Game,Thể Loại,Đường Dẫn,Remote Play,Trạng Thái']
        .concat(
          filteredGames.map(
            (g) =>
              `${g.game_id},"${g.name}","${g.GameCategory?.name || ''}","${g.executable_path || ''}",${
                g.is_remote_supported ? 'Có' : 'Không'
              },${g.is_available ? 'Hoạt động' : 'Tạm ngưng'}`
          )
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `danh_sach_game_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen w-full bg-[#F8F9FA] font-sans text-slate-900 antialiased overflow-x-hidden">
      {/* Top Header */}
      <Header user={user} onLogout={onLogout} />

      {/* Floating Toast Notification (0ms Layout Shift) */}
      <FloatingToast toast={toast} onClose={() => setToast(null)} />

      {/* Left Sidebar Menu */}
      <Sidebar activeNav="games" role={role || 'ADMIN'} />

      {/* Main Content Area - Thêm pl-[240px] để tránh hoàn toàn bị Sidebar che khuất & triệt tiêu thanh cuộn ngang */}
      <div className="lg:pl-[240px] w-full min-h-screen overflow-x-hidden">
        <main className="relative pt-20 sm:pt-[88px] pb-20 min-h-screen bg-[#F8F9FA] w-full px-4 sm:px-6 lg:px-8 flex flex-col justify-between overflow-x-hidden">
          <div className="flex flex-col w-full max-w-[1440px] mx-auto gap-5 sm:gap-6">
            <PageHeader
              icon={Gamepad2}
              title="Quản Lý Kho Game"
              subtitle="Quản lý danh mục trò chơi, cấu hình chạy game, hỗ trợ Remote Play và phân bổ máy trạm"
            />

            {/* Error Banner */}
            {error && (
              <div className="p-4 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-xl flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {/* 4 Cards KPI Metrics */}
            <GameKpiCards metrics={metrics} games={allGames} />

            {/* Thanh Bộ Lọc & Tìm Kiếm Tức Thì */}
            <GameFilterBar
              filters={filters}
              categories={categories}
              onFilterChange={handleFilterChange}
              onResetFilters={handleResetFilters}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
              onExport={handleExport}
              isAdmin={isAdmin}
            />

            {/* Bảng Danh Sách Trò Chơi Phản Hồi Tức Thì (0ms) với Skeleton Initial Loading */}
            {initialLoading ? (
              <GameTableSkeleton rows={pageSize} />
            ) : (
              <div className="flex flex-col min-h-[460px]">
                <GameTable
                  games={paginatedGames}
                  isAdmin={isAdmin}
                  onEditGame={(game) => setEditingGame(game)}
                  onViewGame={(game) => setViewingGame(game)}
                  onManageAssignments={(game) => setAssigningGame(game)}
                  onToggleAvailability={handleToggleAvailability}
                  onDeleteGame={handleDeleteGame}
                />

                {/* Phân trang */}
                {filteredGames.length > 0 && (
                  <Pagination
                    currentPage={currentPage}
                    totalItems={filteredGames.length}
                    pageSize={pageSize}
                    pageSizeOptions={[5, 10, 20, 50]}
                    onPageChange={(p) => setCurrentPage(p)}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setCurrentPage(1);
                    }}
                    itemLabel="trò chơi"
                  />
                )}
              </div>
            )}
          </div>

          {/* Footer Widget */}
          <Footer />
        </main>
      </div>

      {/* MODAL TẠO TRÒ CHƠI MỚI (Chỉ ADMIN) */}
      {isAdmin && (
        <GameFormModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreateGame}
          categories={categories}
          onCategoryCreated={handleCategoryCreated}
        />
      )}

      {/* MODAL CHỈNH SỬA TRÒ CHƠI (Chỉ ADMIN) */}
      {isAdmin && (
        <GameFormModal
          isOpen={Boolean(editingGame)}
          mode="edit"
          game={editingGame}
          onClose={() => setEditingGame(null)}
          onSubmit={(formData) => handleUpdateGame(editingGame?.game_id, formData)}
          categories={categories}
          onCategoryCreated={handleCategoryCreated}
        />
      )}

      {/* MODAL QUẢN LÝ LIÊN KẾT GAME - COMPUTER (Chỉ ADMIN) */}
      {isAdmin && (
        <GameComputerAssignmentModal
          isOpen={Boolean(assigningGame)}
          game={assigningGame}
          onClose={() => setAssigningGame(null)}
          onUpdated={fetchGamesData}
        />
      )}

      {/* MODAL XEM CHI TIẾT GAME CHẾ ĐỘ CHỈ ĐỌC (Dành cho STAFF) */}
      {viewingGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Gamepad2 className="w-4.5 h-4.5 text-sky-600" />
                <h3 className="text-sm font-extrabold text-slate-900">
                  Chi tiết trò chơi (Chỉ đọc)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingGame(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <p className="text-slate-400 font-bold uppercase text-[10px]">Tên trò chơi</p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">{viewingGame.name}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-slate-400 font-bold uppercase text-[10px]">Thể loại</p>
                  <p className="font-bold text-slate-800 mt-0.5">
                    {viewingGame.GameCategory?.name || 'Chưa phân loại'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 font-bold uppercase text-[10px]">Trạng thái</p>
                  <p className="font-bold text-slate-800 mt-0.5">
                    {viewingGame.is_available ? 'Đang mở' : 'Tạm tắt'}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-slate-400 font-bold uppercase text-[10px]">Đường dẫn thực thi</p>
                <p className="font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2 mt-1 flex items-center gap-1.5 break-all">
                  <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{viewingGame.executable_path || 'Chưa thiết lập'}</span>
                </p>
              </div>
              <div>
                <p className="text-slate-400 font-bold uppercase text-[10px]">
                  Máy tính đang liên kết
                </p>
                <p className="font-semibold text-slate-700 mt-0.5">
                  {Array.isArray(viewingGame.Computers) && viewingGame.Computers.length > 0
                    ? viewingGame.Computers.map((c) => c.computer_name).join(', ')
                    : 'Chưa liên kết máy tính nào'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
