import { useState } from 'react';
import { AlertCircle, Loader2, User, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import useToggle from '../../../shared/hooks/useToggle';
import { useAuth } from '../../../shared/context/AuthContext';

export default function LoginForm({ onSuccess, onOpenForgotPassword }) {
  const { login } = useAuth();
  const [showPassword, togglePassword] = useToggle(false);
  const [formData, setFormData] = useState({
    identity: '',
    password: '',
    rememberMe: false,
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (errorMsg) setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const user = await login(formData.identity, formData.password);
      if (onSuccess) {
        onSuccess(user);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      className="flex flex-col items-start w-full space-y-4"
      data-purpose="credential-form"
      onSubmit={handleSubmit}
    >
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5 shadow-xs animate-fadeIn">
          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="leading-relaxed font-medium">{errorMsg}</div>
        </div>
      )}

      {/* Username Field */}
      <div className="w-full">
        <label className="block text-xs font-bold text-slate-900 mb-1.5" htmlFor="identity_input">
          Tên đăng nhập
        </label>
        <div className="relative rounded-xl shadow-sm">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <User className="h-4 w-4" />
          </div>
          <input
            className="block w-full h-10 pl-10 pr-4 sm:text-xs text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition shadow-sm"
            id="identity_input"
            name="identity"
            placeholder="Nhập tên đăng nhập"
            required
            type="text"
            value={formData.identity}
            onChange={handleChange}
            disabled={loading}
          />
        </div>
      </div>

      {/* Password Field */}
      <div className="w-full">
        <label className="block text-xs font-bold text-slate-900 mb-1.5" htmlFor="password_input">
          Mật khẩu
        </label>
        <div className="relative rounded-xl shadow-sm">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Lock className="h-4 w-4" />
          </div>
          <input
            className="block w-full h-10 pl-10 pr-11 sm:text-xs text-slate-900 placeholder-slate-400 bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 transition shadow-sm"
            id="password_input"
            name="password"
            placeholder="Nhập mật khẩu"
            required
            type={showPassword ? 'text' : 'password'}
            value={formData.password}
            onChange={handleChange}
            disabled={loading}
          />
          <button
            aria-label="Hiện hoặc ẩn mật khẩu"
            className={`absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700 focus:outline-none cursor-pointer ${
              showPassword ? 'text-brand-600' : ''
            }`}
            id="toggle-password-btn"
            type="button"
            onClick={togglePassword}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Remember Me & Forgot Password */}
      <div className="flex items-center justify-between w-full pt-0.5">
        <div className="flex items-center space-x-2">
          <input
            className="h-4 w-4 text-brand-600 focus:ring-brand-500 border-slate-300 rounded cursor-pointer"
            id="remember-me"
            name="rememberMe"
            type="checkbox"
            checked={formData.rememberMe}
            onChange={handleChange}
            disabled={loading}
          />
          <label
            className="block text-xs font-medium text-slate-700 cursor-pointer select-none"
            htmlFor="remember-me"
          >
            Ghi nhớ đăng nhập
          </label>
        </div>
        <div>
          <button
            type="button"
            onClick={onOpenForgotPassword}
            className="text-xs font-bold text-brand-600 hover:text-brand-700 transition cursor-pointer bg-transparent border-0 p-0"
          >
            Quên mật khẩu?
          </button>
        </div>
      </div>

      {/* Submit Button */}
      <div className="pt-1 w-full">
        <button
          className="w-full relative group overflow-hidden rounded-xl p-[1px] font-semibold text-white transition-all shadow-md shadow-brand-500/25 hover:shadow-glow-cyan active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
          type="submit"
          disabled={loading}
        >
          <span className="absolute inset-0 bg-gradient-to-r from-brand-500 via-sky-500 to-blue-600 group-hover:opacity-95 transition-opacity"></span>
          <div className="relative flex items-center justify-center space-x-2.5 px-6 py-3 rounded-[11px] bg-gradient-to-r from-brand-600 to-sky-600 group-hover:from-brand-500 group-hover:to-sky-500 transition-colors text-sm font-bold tracking-wide">
            {loading ? (
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>ĐANG XÁC THỰC...</span>
              </span>
            ) : (
              <>
                <span className="whitespace-nowrap">ĐĂNG NHẬP NGAY</span>
                <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform flex-shrink-0" />
              </>
            )}
          </div>
        </button>
      </div>
    </form>
  );
}
