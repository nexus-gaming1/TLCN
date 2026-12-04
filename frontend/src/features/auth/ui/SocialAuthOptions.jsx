import SocialIcon from '../../../shared/ui/SocialIcon';

export default function SocialAuthOptions() {
  return (
    <div className="grid grid-cols-3 gap-2.5" data-purpose="social-identity-providers">
      <button
        className="flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 transition shadow-sm hover:shadow active:scale-[0.99] border border-slate-800 cursor-pointer"
        title="Đăng nhập bằng tài khoản Steam"
        type="button"
      >
        <SocialIcon provider="steam" />
        <span>Steam</span>
      </button>

      <button
        className="flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition shadow-sm active:scale-[0.99] cursor-pointer"
        title="Đăng nhập bằng Discord"
        type="button"
      >
        <SocialIcon provider="discord" />
        <span>Discord</span>
      </button>

      <button
        className="flex items-center justify-center space-x-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition shadow-sm active:scale-[0.99] cursor-pointer"
        title="Đăng nhập bằng Google"
        type="button"
      >
        <SocialIcon provider="google" />
        <span>Google</span>
      </button>
    </div>
  );
}
