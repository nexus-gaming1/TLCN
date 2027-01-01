import { useState } from 'react';
import { UserCheck, Phone, Mail, Lock } from 'lucide-react';

/**
 * ProfileAccountForm Component
 * Form fields for basic customer account specifications (full_name, phone, email + OTP verification).
 */
export default function ProfileAccountForm({
  formData,
  errors = {},
  isGoogleLinked = false,
  savedEmail = '',
  emailOtpState = null,
  onRequestEmailOtp,
  onVerifyEmailOtp,
  onChange,
}) {
  const [otpInput, setOtpInput] = useState('');

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'phone' ? value.replaceAll(/\D/g, '').slice(0, 10) : value;
    if (name === 'email') setOtpInput('');
    if (onChange) {
      onChange(name, nextValue);
    }
  };

  const inputClass = (hasError, isReadOnly = false) =>
    `w-full rounded-lg border px-3.5 py-2.5 text-sm font-semibold placeholder:text-slate-400 transition-all focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
        : isReadOnly
          ? 'border-slate-300 focus:border-slate-300 focus:ring-0'
          : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
    } ${
      isReadOnly
        ? 'bg-slate-200/75 text-slate-600 cursor-not-allowed'
        : !onChange
          ? 'bg-slate-100 text-slate-700 cursor-default'
          : 'bg-white text-slate-900 shadow-sm'
    }`;

  const trimmedEmail = (formData?.email || '').trim().toLowerCase();
  const savedLower = (savedEmail || '').trim().toLowerCase();
  const isEmailLocked = isGoogleLinked || Boolean(savedLower);
  const canRequestOtp = !isEmailLocked && Boolean(trimmedEmail);
  const showOtpBox =
    !isEmailLocked && Boolean(emailOtpState?.token) && emailOtpState.targetEmail === trimmedEmail;
  let otpActionLabel = 'Gửi mã xác nhận';
  if (emailOtpState?.sending) {
    otpActionLabel = 'Đang gửi...';
  } else if (showOtpBox) {
    otpActionLabel = 'Gửi lại mã';
  }

  const handleConfirmOtp = async () => {
    if (!onVerifyEmailOtp) return;
    const ok = await onVerifyEmailOtp(otpInput);
    if (ok) setOtpInput('');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Full Name */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="profile-fullname-input"
          className="text-xs font-semibold text-slate-600 flex items-center gap-1.5"
        >
          <UserCheck className="w-4 h-4 text-slate-500" />
          Họ và tên <span className="text-rose-500">*</span>
        </label>
        <input
          id="profile-fullname-input"
          name="full_name"
          onChange={handleInputChange}
          className={inputClass(Boolean(errors.full_name))}
          type="text"
          value={formData?.full_name || ''}
          placeholder="vd: Nguyễn Văn A"
          maxLength={100}
          required
          readOnly={!onChange}
        />
        {errors.full_name && (
          <p className="text-xs text-rose-600 font-medium">{errors.full_name}</p>
        )}
      </div>

      {/* Phone Number */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="profile-phone-input"
          className="text-xs font-semibold text-slate-600 flex items-center gap-1.5"
        >
          <Phone className="w-4 h-4 text-slate-500" />
          Số điện thoại
        </label>
        <input
          id="profile-phone-input"
          name="phone"
          onChange={handleInputChange}
          className={inputClass(Boolean(errors.phone))}
          type="tel"
          inputMode="numeric"
          value={formData?.phone || ''}
          placeholder="vd: 0912345678"
          maxLength={10}
          readOnly={!onChange}
        />
        {errors.phone && <p className="text-xs text-rose-600 font-medium">{errors.phone}</p>}
      </div>

      {/* Email Address */}
      <div className="flex flex-col gap-2 md:col-span-2">
        <label
          htmlFor="profile-email-input"
          className="text-xs font-semibold text-slate-600 flex items-center gap-1.5"
        >
          <Mail className="w-4 h-4 text-slate-500" />
          Địa chỉ Email
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <input
              id="profile-email-input"
              name="email"
              onChange={handleInputChange}
              className={`${inputClass(Boolean(errors.email), isEmailLocked)} ${isEmailLocked ? 'pr-10' : ''}`}
              type="email"
              value={formData?.email || ''}
              placeholder="vd: email@example.com"
              maxLength={255}
              readOnly={!onChange || isEmailLocked}
              disabled={isEmailLocked}
            />
            {isEmailLocked && (
              <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
          </div>
          {canRequestOtp && onRequestEmailOtp && (
            <button
              type="button"
              onClick={onRequestEmailOtp}
              disabled={emailOtpState?.sending}
              className="px-4 py-2.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {otpActionLabel}
            </button>
          )}
        </div>

        {showOtpBox && (
          <div className="p-3 rounded-xl bg-cyan-50/70 border border-cyan-200 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <label
              htmlFor="profile-email-otp"
              className="text-xs font-bold text-cyan-900 whitespace-nowrap"
            >
              Mã OTP (6 số):
            </label>
            <input
              id="profile-email-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replaceAll(/\D/g, '').slice(0, 6))}
              placeholder="Nhập 6 chữ số"
              className="w-full sm:w-40 rounded-lg border border-cyan-300 bg-white px-3 py-1.5 text-sm tabular-nums font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
            />
            <button
              type="button"
              disabled={emailOtpState?.verifying || otpInput.length !== 6}
              onClick={handleConfirmOtp}
              className="px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {emailOtpState?.verifying ? 'Đang xác nhận...' : 'Xác nhận email'}
            </button>
          </div>
        )}

        {isEmailLocked && (
          <p className="text-xs text-slate-400">
            Email đã được liên kết cố định với tài khoản và không thể thay đổi.
          </p>
        )}
        {!isEmailLocked && !canRequestOtp && (
          <p className="text-xs text-slate-500">
            Cần xác nhận mã OTP gửi về email mới để liên kết địa chỉ email (sau khi liên kết sẽ khóa
            cố định).
          </p>
        )}
        {errors.email && <p className="text-xs text-rose-600 font-medium">{errors.email}</p>}
      </div>
    </div>
  );
}
