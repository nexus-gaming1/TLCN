import { useState, useEffect } from 'react';
import { X, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import authService from '../../../shared/api/auth.service';

export default function GoogleSetupModal({ isOpen, onClose, onSuccess }) {
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    let isMounted = true;
    setLoadingProfile(true);
    setErrorMsg('');

    void authService
      .getPendingGoogleSignup()
      .then((data) => {
        if (!isMounted) return;
        setGoogleEmail(data.email || '');
        setFullName(data.full_name || '');
        setUsername(data.suggested_username || '');
      })
      .catch((err) => {
        if (isMounted) setErrorMsg(err.message || 'Phiên đăng ký Google đã hết hạn.');
      })
      .finally(() => {
        if (isMounted) setLoadingProfile(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setErrorMsg('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const data = await authService.completeGoogleRegistration({
        username: username.trim().toLowerCase(),
        password,
        full_name: fullName.trim(),
      });
      if (onSuccess) {
        onSuccess(data.user);
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Không thể hoàn tất tài khoản hội viên.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-setup-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại hoàn tất tài khoản"
        disabled={submitting}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 id="google-setup-title" className="text-base font-bold text-slate-900">
                Hoàn tất tài khoản hội viên
              </h3>
              <p className="text-[11px] text-slate-500 tabular-nums">{googleEmail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 bg-cyan-50/70 border border-cyan-100 rounded-xl p-3 leading-relaxed">
          Tạo tên đăng nhập &amp; mật khẩu để bạn có thể đăng nhập trực tiếp tại máy trạm ở quán
          (NetClient).
        </p>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {loadingProfile ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-600" />
            <span>Đang tải thông tin Google...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <div>
              <label htmlFor="gg-username" className="block text-xs font-bold text-slate-700 mb-1">
                Tên đăng nhập <span className="text-rose-500">*</span>
              </label>
              <input
                id="gg-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={submitting}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="gg-password" className="block text-xs font-bold text-slate-700 mb-1">
                Mật khẩu <span className="text-rose-500">*</span>
              </label>
              <input
                id="gg-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
                required
                disabled={submitting}
                className={inputCls}
              />
            </div>
            <div>
              <label
                htmlFor="gg-confirm-password"
                className="block text-xs font-bold text-slate-700 mb-1"
              >
                Xác nhận mật khẩu <span className="text-rose-500">*</span>
              </label>
              <input
                id="gg-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                required
                disabled={submitting}
                className={inputCls}
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || !googleEmail}
                className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>Hoàn tất &amp; Đăng nhập</span>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
