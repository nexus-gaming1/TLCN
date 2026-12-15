import React, { useState } from 'react';
import { Lock, Eye, EyeOff, KeyRound, ShieldCheck, Loader2, X } from 'lucide-react';
import { validatePasswordFields } from '../utils/profileValidation';

const INITIAL_PASSWORDS = {
  current_password: '',
  new_password: '',
  confirm_password: ''
};

/**
 * ChangePasswordCard Component
 * Renders a compact security bar on the profile page and opens a modal for changing password.
 */
export default function ChangePasswordCard({ profile, changingPassword, onChangePassword }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [passwords, setPasswords] = useState(INITIAL_PASSWORDS);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [formError, setFormError] = useState('');

  const handleOpenModal = () => {
    setPasswords(INITIAL_PASSWORDS);
    setFormError('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    if (changingPassword) return;
    setIsModalOpen(false);
    setPasswords(INITIAL_PASSWORDS);
    setFormError('');
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setPasswords((prev) => ({ ...prev, [name]: value }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validatePasswordFields(passwords);
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const ok = await onChangePassword(passwords);
    if (ok) {
      setIsModalOpen(false);
      setPasswords(INITIAL_PASSWORDS);
      setFormError('');
    }
  };

  const passwordInputClass =
    'w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm font-medium text-slate-900 placeholder:text-slate-400 transition-all focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500';

  return (
    <>
      {/* Compact Security Bar */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Bảo mật &amp; Đổi mật khẩu</h3>
            <p className="text-xs text-slate-500">Cập nhật mật khẩu định kỳ để bảo vệ tài khoản của bạn.</p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2.5 sm:justify-end">
          {profile?.has_google_linked && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap bg-emerald-50 text-emerald-700 border-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              Đã liên kết Google
            </span>
          )}

          <button
            type="button"
            onClick={handleOpenModal}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-sm transition-all cursor-pointer whitespace-nowrap"
          >
            Đổi mật khẩu
          </button>
        </div>
      </div>

      {/* Change Password Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-700">
                  <KeyRound className="w-4 h-4" />
                </div>
                <h4 className="text-base font-bold text-slate-900">Đổi mật khẩu tài khoản</h4>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={changingPassword}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                aria-label="Đóng hộp thoại"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              {/* Current Password */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  Mật khẩu hiện tại
                </label>
                <div className="relative">
                  <input
                    name="current_password"
                    type={showCurrent ? 'text' : 'password'}
                    value={passwords.current_password}
                    onChange={handleChange}
                    placeholder="Nhập mật khẩu cũ"
                    className={passwordInputClass}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Hiện/ẩn mật khẩu hiện tại"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  Mật khẩu mới
                </label>
                <div className="relative">
                  <input
                    name="new_password"
                    type={showNew ? 'text' : 'password'}
                    value={passwords.new_password}
                    onChange={handleChange}
                    placeholder="Tối thiểu 6 ký tự"
                    className={passwordInputClass}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Hiện/ẩn mật khẩu mới"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  Xác nhận mật khẩu mới
                </label>
                <div className="relative">
                  <input
                    name="confirm_password"
                    type={showConfirm ? 'text' : 'password'}
                    value={passwords.confirm_password}
                    onChange={handleChange}
                    placeholder="Nhập lại mật khẩu mới"
                    className={passwordInputClass}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Hiện/ẩn xác nhận mật khẩu mới"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {formError && <p className="text-xs text-rose-600 font-semibold">{formError}</p>}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={changingPassword}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors cursor-pointer disabled:opacity-60"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 via-sky-600 to-blue-600 hover:brightness-110 text-white font-extrabold text-xs shadow-md shadow-cyan-500/20 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60"
                >
                  {changingPassword ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang cập nhật...</span>
                    </>
                  ) : (
                    <span>Cập nhật mật khẩu</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
