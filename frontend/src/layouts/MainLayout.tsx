import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { Topbar } from '../components/Topbar';
import { Sidebar } from '../components/Sidebar';
import { useBrandConfig } from '../config/appConfig';

export const MainLayout: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const brand = useBrandConfig();

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex font-sans relative text-fg bg-canvas">
      {/* Sidebar: Desktop Static + Mobile Drawer */}
      <Sidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-canvas md:pl-[248px]">
        {/* Topbar ALWAYS visible, exactly like Image 2 */}
        <Topbar onToggleMobileMenu={() => setMobileMenuOpen(prev => !prev)} />
        
        {/* Banner de Avisos configurado no Plugin */}
        {brand.announcementEnabled && brand.announcementText && (
          <div className="bg-brand/[0.08] border-b border-line px-6 py-2 flex items-center justify-between text-[13px] text-fg animate-fade-in">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
              <span className="font-medium">{brand.announcementText}</span>
            </div>
          </div>
        )}

        <main className="flex-1 px-3 py-4 sm:px-5 md:px-8 md:py-7 pb-20 md:pb-8 w-full max-w-[1520px] mx-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
