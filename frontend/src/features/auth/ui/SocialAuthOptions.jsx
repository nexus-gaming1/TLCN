import SocialIcon from '../../../shared/ui/SocialIcon';

export default function SocialAuthOptions() {
  return (
    <div className="w-full" data-purpose="social-identity-providers">
      <button
        className="w-full flex items-center justify-center space-x-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 transition shadow-sm active:scale-[0.99] cursor-pointer"
        title="Đăng nhập bằng Google"
        type="button"
      >
        <SocialIcon provider="google" />
        <span>Tiếp tục với Google</span>
      </button>
    </div>
  );
}
