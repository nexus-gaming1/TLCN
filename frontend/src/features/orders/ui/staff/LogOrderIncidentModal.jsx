import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardList, X, CheckCircle2 } from 'lucide-react';

const INCIDENT_RESOLUTION_TEMPLATES = [
  'Đổi bù hàng đóng gói bị lỗi (đã giảm tồn kho thủ công)',
  'Làm lại món chế biến mới (không hoàn tiền)',
  'Khách phản ánh khác tại quán',
];

export default function LogOrderIncidentModal({ order, submitting = false, onSubmit, onClose }) {
  const [description, setDescription] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');

  useEffect(() => {
    if (!order) return;
    setDescription('');
    setResolutionNote('');
  }, [order]);

  useEffect(() => {
    if (!order) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [order, submitting, onClose]);

  if (!order) return null;

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!resolutionNote.trim()) return;
    await onSubmit({
      order_id: order.order_id,
      description: description.trim(),
      resolution_note: resolutionNote.trim(),
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Đóng hộp thoại ghi nhận sự cố"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-50 text-cyan-700 shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 truncate">
                Ghi Nhận Sự Cố Đơn #{order.order_id}
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">
                {order.customer_name || 'Hội viên'} • {order.computer_name || 'Tại quầy'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            disabled={submitting}
            onClick={onClose}
            title="Đóng (Esc)"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mẫu chọn nhanh */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide">
            Chọn nhanh mẫu xử lý:
          </span>
          <div className="flex flex-col gap-1.5">
            {INCIDENT_RESOLUTION_TEMPLATES.map((tpl) => {
              const isSelected = resolutionNote === tpl;
              const tplCls = isSelected
                ? 'bg-cyan-50 border-cyan-400 text-cyan-900 font-bold'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 font-medium';
              return (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setResolutionNote(tpl)}
                  className={`text-left px-3 py-2 rounded-xl border text-xs transition cursor-pointer ${tplCls}`}
                >
                  {tpl}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="incident-description"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Mô tả sự cố khách báo <span className="text-slate-400 font-normal">(Tùy chọn)</span>
            </label>
            <textarea
              id="incident-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="VD: Lon nước bị móp, món mì khách báo nguội..."
              className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
            />
          </div>

          <div>
            <label
              htmlFor="incident-resolution-note"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Cách nhân viên đã xử lý <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="incident-resolution-note"
              rows={3}
              required
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Mô tả phương án đã xử lý tại quầy (đổi bù món, làm lại món mới...)..."
              className="w-full p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 font-bold text-xs cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting || !resolutionNote.trim()}
              className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Đang lưu...' : 'Lưu ghi nhận sự cố'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
