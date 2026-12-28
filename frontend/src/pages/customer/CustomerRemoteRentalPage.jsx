
import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Monitor, RefreshCw, Search, Layers, Radio } from 'lucide-react';

import { useStations } from '../../shared/hooks/useRemoteMachine';
import { findPricingPlan } from '../../shared/utils/pricing';
import { socket, connectSocket } from '../../shared/socket/socket';
import PageHeader from '../../shared/ui/PageHeader';
import UserStationCard from '../../entities/station/ui/UserStationCard';
import RentalModal from '../../entities/station/ui/RentalModal';
import CustomerLayout from '../../widgets/layouts/customer/CustomerLayout';

function isStationReadyForRemote(station) {
    if (!station) return false;
    const isOnline = String(station.status || '').toUpperCase() === 'ONLINE';
    const isRemoteEnabled = station.is_remote_enabled !== false;
    const hasPricing = Boolean(findPricingPlan(station, new Date(), 'REMOTE'));
    return isOnline && isRemoteEnabled && hasPricing;
}

export default function RentalPage({ user, onLogout }) {
    const location = useLocation();
    const navigate = useNavigate();
    const {
        data: stations = [],
        isLoading,
        isError,
        error,
        refetch,
        isFetching
    } = useStations();

    const [selectedStation, setSelectedStation] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [hideUnavailable, setHideUnavailable] = useState(false);

    // Tự động mở RentalModal nếu được điều hướng từ nút "Thuê ngay" ở trang Game
    useEffect(() => {
        const preselectId = location.state?.preselectComputerId;
        if (!preselectId || isLoading || stations.length === 0) return;

        const targetStation = stations.find(
            (s) => Number(s.computer_id) === Number(preselectId)
        );
        if (targetStation && isStationReadyForRemote(targetStation)) {
            setSelectedStation(targetStation);
        }
        navigate(location.pathname, { replace: true, state: {} });
    }, [location.state, location.pathname, isLoading, stations, navigate]);

    // Lắng nghe socket để cập nhật trạng thái máy realtime
    useEffect(() => {
        connectSocket();

        const handleRealtimeUpdate = () => {
            refetch();
        };

        socket.on('machine:updated', handleRealtimeUpdate);
        socket.on('machine:status', handleRealtimeUpdate);
        socket.on('remote:pairing:cancelled', handleRealtimeUpdate);
        socket.on('remote:pairing:started', handleRealtimeUpdate);

        return () => {
            socket.off('machine:updated', handleRealtimeUpdate);
            socket.off('machine:status', handleRealtimeUpdate);
            socket.off('remote:pairing:cancelled', handleRealtimeUpdate);
            socket.off('remote:pairing:started', handleRealtimeUpdate);
        };
    }, [refetch]);

    // Select station for rental
    const handleSelectStation = (station) => {
        if (!isStationReadyForRemote(station)) return;
        setSelectedStation(station);
    };

    // Filter stations by name, zone and readiness toggle
    const keyword = searchQuery.trim().toLowerCase();

    const filteredStations = useMemo(() => {
        return stations.filter((station) => {
            if (hideUnavailable && !isStationReadyForRemote(station)) {
                return false;
            }

            if (!keyword) return true;
            const computerName = station.computer_name?.toLowerCase() || '';
            const zoneName = station.ComputerZone?.zone_name?.toLowerCase() || '';
            return computerName.includes(keyword) || zoneName.includes(keyword);
        });
    }, [stations, hideUnavailable, keyword]);

    // Group filtered stations by Zone (empty zones are naturally omitted)
    const groupedZones = useMemo(() => {
        const zoneMap = new Map();
        for (const station of filteredStations) {
            const zoneId = station.ComputerZone?.zone_id ?? station.zone_id ?? 'other';
            const zoneName = station.ComputerZone?.zone_name || 'Khu vực khác';
            const key = String(zoneId);
            if (!zoneMap.has(key)) {
                zoneMap.set(key, {
                    zoneKey: key,
                    zoneId: typeof zoneId === 'number' ? zoneId : Number.MAX_SAFE_INTEGER,
                    zoneName,
                    stations: []
                });
            }
            zoneMap.get(key).stations.push(station);
        }
        return Array.from(zoneMap.values()).sort((a, b) => a.zoneId - b.zoneId);
    }, [filteredStations]);

    return (
        <CustomerLayout user={user} onLogout={onLogout} activeTab="remote-rental">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header Card */}
                <PageHeader
                    icon={Radio}
                    title="Thuê máy từ xa"
                    subtitle="Chọn máy và kết nối để bắt đầu trải nghiệm."
                    actions={
                        <button
                            type="button"
                            onClick={() => refetch()}
                            disabled={isFetching}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw
                                size={16}
                                className={isFetching ? 'animate-spin' : ''}
                            />
                            Làm mới
                        </button>
                    }
                />

                    {/* Header Card */}
                    <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs mb-6 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-cyan-500/20 shrink-0">
                                <Radio className="w-6 h-6" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-black text-slate-900">
                                    Thuê máy từ xa
                                </h1>
                                <p className="text-sm text-slate-500 mt-1">
                                    Chọn máy và kết nối để bắt đầu trải nghiệm.
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => refetch()}
                            disabled={isFetching}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                        >
                            <RefreshCw
                                size={16}
                                className={isFetching ? 'animate-spin' : ''}
                            />
                            Làm mới
                        </button>
                    </div>

                    {/* Search & Availability Card */}
                    <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs mb-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="relative flex-1 max-w-sm">
                                <Search
                                    size={17}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                                />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Tìm theo tên máy hoặc khu vực..."
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:border-sky-400"
                                />
                            </div>

                            <label className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    role="switch"
                                    aria-checked={hideUnavailable}
                                    checked={hideUnavailable}
                                    onChange={(e) => setHideUnavailable(e.target.checked)}
                                    className="sr-only peer"
                                />
                                <span className="relative w-10 h-5 rounded-full bg-slate-200 peer-checked:bg-emerald-500 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4 after:h-4 after:rounded-full after:bg-white after:shadow-xs after:transition-transform peer-checked:after:translate-x-5" />
                                <span className="text-xs font-bold text-slate-700">
                                    Chỉ hiện máy sẵn sàng
                                </span>
                            </label>
                        </div>
                    </div>
                    {/* Station count */}
                    {!isLoading && !isError && (
                        <div className="flex items-center gap-2">
                            <Monitor size={17} className="text-slate-500" />
                            <span className="text-sm font-bold text-slate-700">
                                {filteredStations.length} máy • {groupedZones.length} khu vực
                            </span>
                        </div>
                    )}

                    {/* Loading */}
                    {isLoading && (
                        <div className="flex justify-center py-20 text-slate-500">
                            Đang tải danh sách máy...
                        </div>
                    )}

                    {/* Error */}
                    {isError && (
                        <div className="text-center py-16">
                            <p className="text-sm text-rose-600 mb-3">
                                {error?.message || 'Không thể tải danh sách máy.'}
                            </p>

                            <button
                                onClick={() => refetch()}
                                disabled={isFetching}
                                className="text-sm font-bold text-sky-600 hover:underline"
                            >
                                Thử lại
                            </button>
                        </div>
                    )}

                    {/* Empty */}
                    {!isLoading && !isError && filteredStations.length === 0 && (
                        <div className="flex flex-col items-center py-20 text-slate-400">
                            <Monitor size={40} className="mb-3" />
                            <p className="font-bold">
                                {keyword || hideUnavailable
                                    ? 'Không tìm thấy máy phù hợp'
                                    : 'Chưa có máy cho thuê từ xa'}
                            </p>
                            <p className="text-sm mt-1">
                                {hideUnavailable
                                    ? 'Hãy thử tắt bộ lọc máy sẵn sàng hoặc đổi từ khóa.'
                                    : 'Vui lòng thử từ khóa khác.'}
                            </p>
                        </div>
                    )}

                    {/* Station list grouped by Zone */}
                    {!isLoading && !isError && groupedZones.length > 0 && (
                        <div className="space-y-8">
                            {groupedZones.map((zone) => (
                                <section key={zone.zoneKey} className="space-y-3">
                                    <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
                                        <Layers size={18} className="text-sky-600 shrink-0" />
                                        <h2 className="text-base font-black text-slate-800">
                                            {zone.zoneName}
                                        </h2>
                                        <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold">
                                            {zone.stations.length} máy
                                        </span>
                                    </div>

                                    <div className="flex flex-wrap gap-4">
                                        {zone.stations.map((station) => (
                                            <UserStationCard
                                                key={station.computer_id}
                                                station={station}
                                                onClick={handleSelectStation}
                                            />
                                        ))}
                                    </div>
                                </section>
                            ))}
                        </div>
                    )}

                    {/* Rental modal */}
                    <RentalModal
                        station={selectedStation}
                        isOpen={!!selectedStation}
                        onClose={() => {
                            setSelectedStation(null);
                            refetch();
                        }}
                    />
            </div>
        </CustomerLayout>
    );
}
