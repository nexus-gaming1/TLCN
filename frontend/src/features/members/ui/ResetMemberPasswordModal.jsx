import { useState, useEffect } from 'react';
import { X, KeyRound, AlertTriangle, Copy, Check, Loader2, ShieldAlert } from 'lucide-react';

export default function ResetMemberPasswordModal({
  isOpen,
  member,
  onClose,
  onConfirmReset,
  onSuccess,
}) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resetResult, setResetResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        setErrorMsg('');
        setResetResult(null);
        setCopied(false);
        onClose();
      }
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !member) return null;

  const handleClose = () => {
    if (submitting) return;
    setErrorMsg('');
    setResetResult(null);
    setCopied(false);
    onClose();
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setErrorMsg('');
    try {
      const data = await onConfirmReset(member.id);
      setResetResult(data);
      if (onSuccess) onSuccess(data);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể cấp lại mật khẩu tạm. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPassword = async () => {
    if (!resetResult?.tempPassword) return;
    try {
      await globalThis.navigator.clipboard.writeText(resetResult.tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-member-password-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại cấp lại mật khẩu tạm"
        disabled={submitting}
        onClick={handleClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h3 id="reset-member-password-title" className="text-base font-bold text-slate-900">
                {resetResult ? 'Mật khẩu tạm mới' : 'Cấp lại mật khẩu tạm'}
              </h3>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {member.name} (@{member.username})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {resetResult ? (
          <>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Tài khoản hội viên</span>
                <span className="tabular-nums font-bold text-slate-900">
                  @{resetResult.username}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white border border-cyan-200">
                <span className="tabular-nums text-lg font-black tracking-widest text-cyan-800 select-all">
                  {resetResult.tempPassword}
                </span>
                <button
                  type="button"
                  onClick={handleCopyPassword}
                  className="px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 text-rose-800 text-xs leading-relaxed">
              <strong>Chỉ hiển thị 1 lần.</strong> Vui lòng gửi cho hội viên và nhắc đổi mật khẩu
              ngay sau khi đăng nhập.
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs cursor-pointer"
              >
                Đã gửi &amp; Đóng
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs leading-relaxed flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  Xác nhận đặt lại mật khẩu cho hội viên @{member.username}?
                </p>
                <p className="text-amber-800">
                  Hệ thống sẽ tạo mật khẩu tạm ngẫu nhiên mới.{' '}
                  <strong>Phiên đăng nhập cũ của hội viên sẽ bị đăng xuất</strong> ngay lập tức.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={handleClose}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang tạo...</span>
                  </>
                ) : (
                  <span>Xác nhận cấp mật khẩu tạm</span>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
