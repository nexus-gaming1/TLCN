/**
 * PageHeader - Thanh thẻ tiêu đề đầu trang dùng chung toàn hệ thống (chuẩn FSD)
 */
export default function PageHeader({
  icon: Icon,
  title,
  subtitle = '',
  badge = null,
  actions = null,
  className = '',
}) {
  return (
    <div
      className={`p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4 ${className}`.trim()}
    >
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-600 to-sky-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-cyan-500/20">
            <Icon className="w-6 h-6" aria-hidden="true" />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
            {badge && <div className="shrink-0">{badge}</div>}
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{subtitle}</p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">{actions}</div>
      )}
    </div>
  );
}