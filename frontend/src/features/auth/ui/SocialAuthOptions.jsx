import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import SocialIcon from '../../../shared/ui/SocialIcon';
import authService from '../../../shared/api/auth.service';

export default function SocialAuthOptions() {
  const [redirecting, setRedirecting] = useState(false);

  const handleGoogleLogin = () => {
    setRedirecting(true);
    window.location.href = authService.getGoogleLoginUrl();
  };

  return (
    <div className="w-full" data-purpose="social-identity-providers">
      <button
        className="w-full flex items-center justify-center space-x-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition shadow-sm active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
        disabled={redirecting}
        onClick={handleGoogleLogin}
        title="Đăng nhập bằng Google"
        type="button"
      >
        {redirecting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-brand-600" />
            <span>Đang chuyển hướng tới Google...</span>
          </>
        ) : (
          <>
            <SocialIcon provider="google" />
            <span>Tiếp tục với Google</span>
          </>
        )}
      </button>
    </div>
  );
}
