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
    <div className="min-h-screen flex font-sans relative text-white bg-[#0a0c10]">
      {/* Sidebar: Desktop Static + Mobile Drawer */}
      <Sidebar
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#0a0c10]">
        {/* Topbar ALWAYS visible, exactly like Image 2 */}
        <Topbar onToggleMobileMenu={() => setMobileMenuOpen(prev => !prev)} />
        
        {/* Banner de Avisos configurado no Plugin */}
        {brand.announcementEnabled && brand.announcementText && (
          <div className="bg-[#3b82f6]/10 border-b border-[#3b82f6]/30 px-4 py-2.5 flex items-center justify-between text-xs text-blue-200 animate-fade-in">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#3b82f6] shrink-0" />
              <span className="font-medium">{brand.announcementText}</span>
            </div>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-4 md:p-6 pb-20 md:pb-6 w-full max-w-[1600px] mx-auto overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
