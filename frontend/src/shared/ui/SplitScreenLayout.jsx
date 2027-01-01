export default function SplitScreenLayout({ leftContent, rightContent }) {
  return (
    <main
      className="h-screen w-full flex flex-col lg:flex-row relative font-sans text-slate-800 antialiased select-none overflow-hidden"
      data-purpose="split-login-container"
    >
      {/* Left Login Section */}
      <section
        className="w-full lg:w-1/2 h-full flex flex-col justify-between p-6 sm:p-8 lg:px-12 lg:py-8 xl:px-14 xl:py-10 overflow-y-auto lg:overflow-hidden overscroll-none bg-white relative z-10 border-r border-slate-200/70"
        data-purpose="auth-interface"
      >
        {leftContent}
      </section>

      {/* Right Visual Showcase Section */}
      <section
        className="hidden lg:block lg:w-1/2 h-full relative overflow-hidden select-none"
        data-purpose="cloud-gaming-showcase"
      >
        {rightContent}
      </section>
    </main>
  );
}
