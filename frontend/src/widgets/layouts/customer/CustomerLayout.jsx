import { useState } from 'react';
import CustomerSidebar from './CustomerSidebar';
import CustomerHeader from './CustomerHeader';
import FloatingRentalWidget from '../../floating-rental-widget/FloatingRentalWidget';
import AnnouncementBanner from './AnnouncementBanner';
import { AiSupportChatWidget } from '../../../features/ai-support-chat';

/**
 * CustomerLayout Widget
 * Located at: widgets/layouts/customer/CustomerLayout.jsx
 * Wrapper component for all Customer Portal pages (Light Theme).
 */
export default function CustomerLayout({ user, onLogout, activeTab = 'profile', children }) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  return (
    <div className="bg-[#F1F5F9] font-sans text-slate-900 min-h-screen">
      <CustomerSidebar
        activeTab={activeTab}
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />
      <CustomerHeader
        user={user}
        onLogout={onLogout}
        onMenuClick={() => setIsMobileSidebarOpen((prev) => !prev)}
      />

      <div className="lg:pl-[17.5rem]">
        <main className="w-full pt-20 pb-8 px-4 sm:px-6 lg:px-8 min-h-screen">
          <AnnouncementBanner />
          {children}
        </main>
      </div>

      <FloatingRentalWidget />
      <AiSupportChatWidget positionClassName="bottom-5 right-5" />
    </div>
  );
}

