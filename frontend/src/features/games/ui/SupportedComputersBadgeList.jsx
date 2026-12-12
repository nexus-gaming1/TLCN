import { Monitor } from 'lucide-react';

export default function SupportedComputersBadgeList({ computers = [], maxVisible = 4 }) {
  const supportedComputers = Array.isArray(computers) ? computers : [];
  const visibleComputers = supportedComputers.slice(0, maxVisible);
  const extraCount = supportedComputers.length - visibleComputers.length;
  const fullNames = supportedComputers.map((c) => c.computer_name).join(', ');

  return (
    <div
      className="mt-2.5 pt-2.5 border-t border-slate-100"
      title={fullNames || 'Chưa gán máy hỗ trợ'}
    >
      <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 mb-1">
        <Monitor className="w-3 h-3 text-slate-400 shrink-0" />
        <span>Máy hỗ trợ ({supportedComputers.length})</span>
      </div>
      {supportedComputers.length > 0 ? (
        <div className="flex items-center gap-1 flex-wrap">
          {visibleComputers.map((comp) => (
            <span
              key={comp.computer_id}
              className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/80 text-[10px] font-bold"
            >
              {comp.computer_name}
            </span>
          ))}
          {extraCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
              +{extraCount}
            </span>
          )}
        </div>
      ) : (
        <span className="text-[11px] text-slate-400 italic">
          Chưa gán máy nào
        </span>
      )}
    </div>
  );
}
