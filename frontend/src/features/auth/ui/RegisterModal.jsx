import { useState, useEffect } from 'react';
import { X, UserPlus, Loader2, AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import authService from '../../../shared/api/auth.service';

const INITIAL_FORM = {
  username: '',
  full_name: '',
  phone: '',
  email: '',
  password: '',
  confirm_password: '',
};

const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;
const VN_PHONE_REGEX = /^0[35789]\d{8}$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function validateRegisterForm(form, { hasOtpForCurrentEmail, emailOtpInput }) {
  const username = form.username.trim().toLowerCase();
  if (!USERNAME_REGEX.test(username)) {
    return 'Tên đăng nhập gồm 3–30 ký tự chữ thường, số hoặc dấu gạch dưới (_).';
  }
  if (form.full_name.trim().length < 2) {
    return 'Họ và tên phải có ít nhất 2 ký tự.';
  }
  if (form.phone.trim() && !VN_PHONE_REGEX.test(form.phone.trim())) {
    return 'Số điện thoại phải gồm 10 chữ số hợp lệ.';
  }

  const normalizedEmail = form.email.trim().toLowerCase();
  if (normalizedEmail) {
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return 'Địa chỉ email không đúng định dạng.';
    }
    if (!hasOtpForCurrentEmail || !/^\d{6}$/.test(emailOtpInput)) {
      return 'Vui lòng bấm "Gửi mã xác nhận" và nhập đủ 6 chữ số OTP hoặc để trống ô email.';
    }
  }

  if (form.password.length < 6) {
    return 'Mật khẩu phải có ít nhất 6 ký tự.';
  }
  if (form.password !== form.confirm_password) {
    return 'Mật khẩu xác nhận không khớp.';
  }
  return '';
}

export default function RegisterModal({ isOpen, onClose, onSuccess }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [emailOtpToken, setEmailOtpToken] = useState('');
  const [emailOtpTarget, setEmailOtpTarget] = useState('');
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [otpInfoMsg, setOtpInfoMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting && !sendingOtp) onClose();
    };
    globalThis.addEventListener('keydown', handleKeyDown);
    return () => globalThis.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, sendingOtp, onClose]);

  if (!isOpen) return null;

  const normalizedEmail = form.email.trim().toLowerCase();
  const hasEmail = normalizedEmail.length > 0;
  const isEmailFormatValid = EMAIL_REGEX.test(normalizedEmail);
  const hasOtpForCurrentEmail = Boolean(emailOtpToken) && emailOtpTarget === normalizedEmail;
  const isEmailOtpReady = !hasEmail || (hasOtpForCurrentEmail && /^\d{6}$/.test(emailOtpInput));
  let otpButtonLabel = 'Gửi mã xác nhận';
  if (sendingOtp) {
    otpButtonLabel = 'Đang gửi...';
  } else if (hasOtpForCurrentEmail) {
    otpButtonLabel = 'Gửi lại mã';
  }

  const resetOtpState = () => {
    setEmailOtpToken('');
    setEmailOtpTarget('');
    setEmailOtpInput('');
    setOtpInfoMsg('');
  };

  const handleClose = () => {
    if (submitting || sendingOtp) return;
    setErrorMsg('');
    onClose();
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'phone' ? value.replaceAll(/\D/g, '').slice(0, 10) : value;
    setForm((prev) => ({ ...prev, [name]: nextValue }));
    if (name === 'email') {
      resetOtpState();
    }
    if (errorMsg) setErrorMsg('');
  };

  const handleSendEmailOtp = async () => {
    if (!isEmailFormatValid) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ trước khi gửi mã xác nhận.');
      return;
    }

    setSendingOtp(true);
    setErrorMsg('');
    setOtpInfoMsg('');
    try {
      const res = await authService.requestRegisterEmailOtp(normalizedEmail);
      setEmailOtpToken(res.data?.otpToken || '');
      setEmailOtpTarget(normalizedEmail);
      setEmailOtpInput('');
      setOtpInfoMsg(res.message || `Đã gửi mã OTP 6 chữ số đến ${normalizedEmail}.`);
    } catch (err) {
      setErrorMsg(err.message || 'Không thể gửi mã xác nhận email. Vui lòng thử lại.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateRegisterForm(form, { hasOtpForCurrentEmail, emailOtpInput });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const payload = {
        username: form.username.trim().toLowerCase(),
        full_name: form.full_name.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        ...(hasEmail
          ? {
              email: normalizedEmail,
              email_otp_token: emailOtpToken,
              email_otp: emailOtpInput,
            }
          : {}),
      };

      const data = await authService.register(payload);
      setForm(INITIAL_FORM);
      resetOtpState();
      if (onSuccess) {
        onSuccess(data.user);
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Đăng ký thất bại. Vui lòng thử lại.');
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
      aria-labelledby="register-modal-title"
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Đóng hộp thoại đăng ký"
        disabled={submitting || sendingOtp}
        onClick={handleClose}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs cursor-default"
      />
      <div className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 id="register-modal-title" className="text-base font-bold text-slate-900">
                Đăng ký hội viên mới
              </h3>
              <p className="text-[11px] text-slate-500">
                Không bắt buộc email — dùng ngay cho web và máy trạm tại quán.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={submitting || sendingOtp}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {otpInfoMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{otpInfoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label htmlFor="reg-username" className="block text-xs font-bold text-slate-700 mb-1">
              Tên đăng nhập <span className="text-rose-500">*</span>
            </label>
            <input
              id="reg-username"
              name="username"
              type="text"
              value={form.username}
              onChange={handleChange}
              placeholder="vd: gamer_pro01"
              required
              disabled={submitting}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="reg-fullname" className="block text-xs font-bold text-slate-700 mb-1">
              Họ và tên <span className="text-rose-500">*</span>
            </label>
            <input
              id="reg-fullname"
              name="full_name"
              type="text"
              value={form.full_name}
              onChange={handleChange}
              placeholder="vd: Nguyễn Văn A"
              required
              disabled={submitting}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-bold text-slate-700 mb-1">
              Số điện thoại <span className="text-slate-400 font-normal">(Tùy chọn)</span>
            </label>
            <input
              id="reg-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={handleChange}
              placeholder="vd: 0912345678"
              disabled={submitting}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-bold text-slate-700 mb-1">
              Email liên kết <span className="text-slate-400 font-normal">(Tùy chọn)</span>
            </label>
            <div className="flex gap-2">
              <input
                id="reg-email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="vd: email@gmail.com"
                maxLength={255}
                disabled={submitting || sendingOtp}
                className={inputCls}
              />
              {isEmailFormatValid && (
                <button
                  type="button"
                  onClick={handleSendEmailOtp}
                  disabled={submitting || sendingOtp}
                  className="px-3.5 py-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {otpButtonLabel}
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Khuyên dùng để dễ dàng tự khôi phục mật khẩu từ xa. Lưu ý: sau khi xác nhận liên kết
              email thành công, email sẽ được khóa cố định và không thể đổi sang email khác.
            </p>

            {hasOtpForCurrentEmail && (
              <div className="mt-2 p-3 rounded-xl bg-cyan-50/70 border border-cyan-200 flex items-center justify-between gap-2.5">
                <label
                  htmlFor="reg-email-otp"
                  className="text-xs font-bold text-cyan-900 whitespace-nowrap"
                >
                  Mã OTP (6 số):
                </label>
                <input
                  id="reg-email-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={emailOtpInput}
                  onChange={(e) => {
                    setEmailOtpInput(e.target.value.replaceAll(/\D/g, '').slice(0, 6));
                    if (errorMsg) setErrorMsg('');
                  }}
                  placeholder="Nhập 6 chữ số"
                  disabled={submitting}
                  className="w-36 rounded-lg border border-cyan-300 bg-white px-3 py-1.5 text-xs tabular-nums font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
                />
              </div>
            )}

            {hasEmail && !isEmailOtpReady && (
              <p className="text-[11px] text-amber-700 font-medium mt-1">
                Vui lòng gửi và nhập đủ mã OTP 6 số (hoặc xóa trống ô email) để hoàn tất đăng ký.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-bold text-slate-700 mb-1">
              Mật khẩu <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="reg-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={handleChange}
                placeholder="Tối thiểu 6 ký tự"
                required
                disabled={submitting}
                className={`${inputCls} pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Hiện/ẩn mật khẩu"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-confirm-password"
              className="block text-xs font-bold text-slate-700 mb-1"
            >
              Xác nhận mật khẩu <span className="text-rose-500">*</span>
            </label>
            <input
              id="reg-confirm-password"
              name="confirm_password"
              type={showPassword ? 'text' : 'password'}
              value={form.confirm_password}
              onChange={handleChange}
              placeholder="Nhập lại mật khẩu"
              required
              disabled={submitting}
              className={inputCls}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting || sendingOtp}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || sendingOtp || !isEmailOtpReady}
              className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-extrabold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo...</span>
                </>
              ) : (
                <span>Tạo tài khoản</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
