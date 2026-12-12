
import React from 'react';
import { Monitor, Power, Wrench, Lock, MapPin, Tag, Cpu, MemoryStick  } from 'lucide-react';
import { findPricingPlan, formatCurrency } from '../../../shared/utils/pricing';

const STATUS_CONFIG = {
    ONLINE: {
        label: 'Sẵn sàng',
        color: 'text-emerald-600',
        dot: 'bg-emerald-500',
        icon: Power,
        canRent: true
    },
    OFFLINE: {
        label: 'Ngoại tuyến',
        color: 'text-slate-500',
        dot: 'bg-slate-400',
        icon: Power,
        canRent: false
    },
    IN_USE: {
        label: 'Đang được thuê',
        color: 'text-sky-600',
        dot: 'bg-sky-500',
        icon: Monitor,
        canRent: false
    },
    LOCKED: {
        label: 'Đang giữ chỗ',
        color: 'text-amber-600',
        dot: 'bg-amber-500',
        icon: Lock,
        canRent: false
    },
    MAINTENANCE: {
        label: 'Đang bảo trì',
        color: 'text-rose-600',
        dot: 'bg-rose-500',
        icon: Wrench,
        canRent: false
    }
};

export default function StationCard({ station, onClick }) {
    if (!station) return null;

    // API fields
    const id = station.computer_id;
    const name = station.computer_name || `PC-${id}`;
    const zoneName = station.ComputerZone?.zone_name || 'Khu vực thường';
    const hw = station?.HardwareProfile || {};

    // Áp dụng logic findPricingPlan trong billingService.js
    const activePricingPlan = findPricingPlan(station, new Date(), 'REMOTE');

    const pricePerHour = activePricingPlan?.price_per_hour != null
        ? Number(activePricingPlan.price_per_hour)
        : null;

    const status = String(station.status || 'OFFLINE').toUpperCase();
    const config = STATUS_CONFIG[status] || STATUS_CONFIG.OFFLINE;

    // Cannot rent if no remote pricing exists
    const canRent = config.canRent && pricePerHour !== null;
    const StatusIcon = config.icon;

    return (
    <div
        onClick={() => canRent && onClick?.(station)}
        title={canRent ? 'Nhấn để thuê máy' : config.label}
        className={`
            group rounded-2xl p-4 bg-white border shadow-sm
            transition-all duration-200 flex flex-col justify-between w-64
            ${canRent
                ? 'cursor-pointer border-slate-200 hover:shadow-lg hover:border-sky-300 hover:-translate-y-1 active:scale-[0.98]'
                : 'cursor-not-allowed border-slate-200 opacity-75'
            }
        `}
    >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-base font-black text-slate-900">
                {name}
            </span>

            <StatusIcon
                className={`w-5 h-5 shrink-0 ${config.color}`}
                strokeWidth={2.5}
            />
        </div>

        {/* Status */}
        <div className="flex items-center gap-1.5 mt-2">
            <span className={`w-2 h-2 rounded-full shrink-0 ${config.dot}`} />
            <span className={`text-xs font-bold ${config.color}`}>
                {config.label}
            </span>
        </div>

        {/* Hardware Configuration */}
        <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 mb-3">
                <Monitor size={13} className="text-slate-500" />
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Cấu hình máy
                </span>
            </div>

            <div className="flex flex-col gap-2.5">
                {/* CPU */}
                <div className="flex items-start gap-2 min-w-0">
                    <Cpu size={14} className="text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                        <p className="text-[10px] text-slate-400 font-medium">
                            Processor
                        </p>
                        <p
                            className="text-xs font-semibold text-slate-700 truncate"
                            title={hw.cpu_model || 'Chưa cập nhật'}
                        >
                            {hw.cpu_model || 'Chưa cập nhật'}
                        </p>
                    </div>
                </div>

                {/* GPU */}
                <div className="flex items-start gap-2 min-w-0">
                    <Monitor size={14} className="text-slate-400 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                        <p className="text-[10px] text-slate-400 font-medium">
                            Graphics
                        </p>
                        <p
                            className="text-xs font-semibold text-slate-700 truncate"
                            title={hw.gpu_model || 'Chưa cập nhật'}
                        >
                            {hw.gpu_model || 'Chưa cập nhật'}
                        </p>
                    </div>
                </div>

                {/* RAM */}
                <div className="flex items-center gap-2">
                    <MemoryStick size={14} className="text-slate-400 shrink-0" />
                    <div>
                        <p className="text-[10px] text-slate-400 font-medium">
                            Memory
                        </p>
                        <p className="text-xs font-bold text-slate-700">
                            {hw.ram_capacity != null
                                ? `${hw.ram_capacity} GB`
                                : 'Chưa cập nhật'}
                        </p>
                    </div>
                </div>
            </div>
        </div>

        {/* Zone */}
        <div className="flex items-center gap-1.5 mt-3 min-w-0">
            <MapPin size={13} className="text-slate-400 shrink-0" />
            <span
                className="text-xs font-semibold text-slate-500 truncate"
                title={zoneName}
            >
                {zoneName}
            </span>
        </div>

        {/* Pricing */}
        <div className="mt-3 pt-3 border-t border-slate-100">
            {pricePerHour !== null ? (
                <>
                    <span className="text-xl font-black text-slate-900">
                        {formatCurrency(pricePerHour)}
                    </span>
                    <p
                        className="text-[10px] text-slate-400 font-medium truncate"
                        title={activePricingPlan?.name || 'Theo giờ'}
                    >
                        {activePricingPlan?.name
                            ? `${activePricingPlan.name} • / giờ`
                            : '/ giờ'}
                    </p>
                </>
            ) : (
                <span className="text-xs text-slate-400">
                    Chưa có bảng giá
                </span>
            )}
        </div>

        {/* Action */}
        <div
            className={`
                mt-3 py-2.5 rounded-xl text-center text-xs font-bold
                transition-all duration-200
                ${canRent
                    ? 'bg-sky-50 text-sky-700 group-hover:bg-sky-600 group-hover:text-white'
                    : 'bg-slate-100 text-slate-400'
                }
            `}
        >
            {canRent ? 'Thuê máy →' : 'Không khả dụng'}
        </div>
    </div>
);
}
