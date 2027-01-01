import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import SplitScreenLayout from '../../shared/ui/SplitScreenLayout';
import LoginForm from '../../features/auth/ui/LoginForm';
import SocialAuthOptions from '../../features/auth/ui/SocialAuthOptions';
import ShowcaseVisuals from '../../features/auth/ui/ShowcaseVisuals';
import RegisterModal from '../../features/auth/ui/RegisterModal';
import ForgotPasswordModal from '../../features/auth/ui/ForgotPasswordModal';
import GoogleSetupModal from '../../features/auth/ui/GoogleSetupModal';
import { useAuth } from '../../shared/context/AuthContext';

const OAUTH_ERROR_MESSAGES = {
  google_not_configured:
    'Đăng nhập Google chưa được cấu hình trên máy chủ (thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).',
  access_denied: 'Bạn đã hủy quá trình đăng nhập bằng Google.',
  invalid_state: 'Phiên xác thực Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
  missing_code: 'Không nhận được mã xác thực từ Google. Vui lòng thử lại.',
  account_locked: 'Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động.',
  session_failed: 'Không thể khởi tạo phiên đăng nhập sau khi xác thực Google.',
  google_auth_failed: 'Đăng nhập bằng Google thất bại. Vui lòng thử lại sau.',
};

export default function LoginPage({ onLoginSuccess }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { applyAuthenticatedUser } = useAuth();
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isForgotOpen, setIsForgotOpen] = useState(false);

  const isGoogleSetupOpen = searchParams.get('google_setup') === '1';
  const oauthErrorCode = searchParams.get('oauth_error');
  const oauthErrorMessage = oauthErrorCode
    ? OAUTH_ERROR_MESSAGES[oauthErrorCode] || OAUTH_ERROR_MESSAGES.google_auth_failed
    : '';

  const handleCloseGoogleSetup = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('google_setup');
    setSearchParams(next, { replace: true });
  };

  const handleNewMemberAuthenticated = (user) => {
    applyAuthenticatedUser(user);
    if (onLoginSuccess) onLoginSuccess(user);
  };
  const leftContent = (
    <>
      {/* Top Header Navigation */}
      <header className="flex items-center justify-between pb-2" data-purpose="brand-header">
        <a
          className="flex items-center space-x-2.5 group"
          href="/"
          title="NEXUS Cyber Command Home"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 via-brand-500 to-sky-400 flex items-center justify-center shadow-md shadow-brand-500/25 group-hover:scale-105 transition-transform duration-200">
            <svg
              aria-hidden="true"
              className="w-4.5 h-4.5 text-white"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
            >
              <polygon points="12 2 2 7 12 12 22 7 12 2"></polygon>
              <polyline points="2 17 12 22 22 17"></polyline>
              <polyline points="2 12 12 17 22 12"></polyline>
            </svg>
          </div>
          <div>
            <div className="flex items-center space-x-1.5">
              <span className="text-lg font-extrabold tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-slate-900 via-slate-800 to-brand-700">
                NEXUS
              </span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-brand-50 text-brand-600 border border-brand-200/70 uppercase tracking-widest">
                CLOUD
              </span>
            </div>
            <p className="text-[10px] tracking-widest text-slate-500 font-semibold uppercase">
              Cyber OS &amp; Cloud Gaming
            </p>
          </div>
        </a>
      </header>

      {/* Main Login Form Wrapper */}
      <div className="my-auto py-2 max-w-md w-full mx-auto" data-purpose="login-form-area">
        <div className="mb-5 text-left w-full">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-left">
            Chào mừng trở lại!
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1.5 text-left leading-snug">
            Đăng nhập tài khoản hội viên để mở khóa trạm máy và quản lý giờ chơi.
          </p>
        </div>

        {oauthErrorMessage && (
          <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5 shadow-xs">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <div className="leading-relaxed font-medium">{oauthErrorMessage}</div>
          </div>
        )}

        <LoginForm onSuccess={onLoginSuccess} onOpenForgotPassword={() => setIsForgotOpen(true)} />

        <div className="relative flex items-center justify-center my-4">
          <div className="border-t border-slate-200 w-full"></div>
          <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 whitespace-nowrap">
            HOẶC ĐĂNG NHẬP QUA
          </span>
          <div className="border-t border-slate-200 w-full"></div>
        </div>

        <SocialAuthOptions />

        <div className="mt-4 pt-3.5 border-t border-slate-100 text-center">
          <p className="text-xs text-slate-600 font-medium flex flex-wrap items-center justify-center gap-1.5">
            Chưa có tài khoản?{' '}
            <button
              type="button"
              onClick={() => setIsRegisterOpen(true)}
              className="font-bold text-brand-600 hover:text-brand-700 transition inline-flex items-center cursor-pointer"
            >
              <span className="underline underline-offset-2">Đăng ký hội viên mới</span>
            </button>
          </p>
        </div>
      </div>

      {/* Footer Info and Security Badges */}
      <footer
        className="pt-3 flex flex-col sm:flex-row items-center justify-between border-t border-slate-100 text-[11px] text-slate-500 space-y-1.5 sm:space-y-0"
        data-purpose="login-footer"
      >
        <div className="flex items-center space-x-3 text-xs text-slate-700 font-medium">
          <span className="inline-flex items-center">
            <svg
              aria-hidden="true"
              className="w-4 h-4 text-emerald-500 mr-1.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              ></path>
            </svg>
            Kết nối bảo mật
          </span>
          <span className="text-slate-400">•</span>
          <span className="hover:text-slate-900 transition-colors">Hỗ trợ tại quầy</span>
        </div>
        <div className="text-xs font-mono font-medium text-slate-600">Build v4.8.2-cloud</div>
      </footer>
    </>
  );

  const rightContent = <ShowcaseVisuals />;

  return (
    <>
      <SplitScreenLayout leftContent={leftContent} rightContent={rightContent} />
      <RegisterModal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        onSuccess={handleNewMemberAuthenticated}
      />
      <ForgotPasswordModal isOpen={isForgotOpen} onClose={() => setIsForgotOpen(false)} />
      <GoogleSetupModal
        isOpen={isGoogleSetupOpen}
        onClose={handleCloseGoogleSetup}
        onSuccess={handleNewMemberAuthenticated}
      />
    </>
  );
}
