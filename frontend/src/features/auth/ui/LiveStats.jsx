export default function LiveStats() {
  return (
    <div className="relative z-10 w-full">
      <div className="bg-slate-950/80 backdrop-blur-xl border border-cyan-400/20 p-5 rounded-2xl shadow-2xl text-white">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 text-[10px] font-extrabold uppercase tracking-wider border border-cyan-400/30">
              NEXUS Cyber OS
            </span>
            <span className="text-xs text-slate-500">•</span>
            <span className="text-xs font-semibold text-slate-200">Vận hành Cyber Cafe</span>
          </div>
          <span className="text-[11px] tabular-nums font-semibold text-cyan-300">24/7 Ready</span>
        </div>

        <p className="text-sm font-medium text-slate-100 leading-relaxed">
          Hệ thống trạm máy Esports cấu hình cao, đồng bộ tài khoản hội viên, giờ chơi và gọi món
          trực tiếp tại máy.
        </p>

        <div className="mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-semibold text-slate-200">
          <div className="flex items-center space-x-2">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
            </span>
            <span>84 trạm máy đang hoạt động</span>
          </div>
          <span className="text-cyan-300 font-bold">Mạng nội bộ 10Gbps</span>
        </div>
      </div>
    </div>
  );
}
