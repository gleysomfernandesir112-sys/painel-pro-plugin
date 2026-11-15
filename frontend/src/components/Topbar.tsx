import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Maximize2, Settings, RefreshCw, Menu, Wallet } from 'lucide-react';
import { useSigmaStore } from '../store/SigmaStore';
import { useBrandConfig } from '../config/appConfig';

interface TopbarProps {
  onToggleMobileMenu?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onToggleMobileMenu }) => {
  const { profile, isLoadingLive, refreshLiveData } = useSigmaStore();
  const brand = useBrandConfig();
  const navigate = useNavigate();

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const isUnlimited = profile?.unlimited_credits || profile?.creditos_ilimitados || profile?.credits === 'ilimitado' || profile?.role === 'admin' || profile?.username === 'Andre2056';
  const username = profile?.username || 'Andre2056';
  const initials = username.substring(0, 2).toUpperCase();

  return (
    <header className="h-16 px-3 sm:px-6 flex items-center justify-between shrink-0 select-none z-20 bg-[#111217] border-b border-[#1B1D24]">
      {/* Left: Mobile hamburger + Title / Status */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden p-2 rounded-lg text-[#92929F] hover:text-white hover:bg-[#1A1C24] transition-colors shrink-0"
            title="Abrir Menu de Navegação"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        {/* Desktop Title & Live Connection Status Pill */}
        <div className="flex items-center gap-3">
          <h1 className="text-white font-bold text-base tracking-wide">
            {brand.appName || 'Painel de Gestão'}
          </h1>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1e293b] text-[#94a3b8] border border-[#334155]">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Servidor Online</span>
          </div>
        </div>
      </div>

      {/* Right action icons */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        {/* Prominent Credit Balance Pill */}
        <div 
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-bold text-xs"
          title="Saldo de Créditos Atual"
        >
          <Wallet className="w-3.5 h-3.5 text-emerald-400" />
          <span>{isUnlimited ? '∞ Ilimitado' : `${profile?.credits ?? 0} cr`}</span>
        </div>

        {/* Quick Refresh Live Data Button */}
        <button
          onClick={() => refreshLiveData()}
          disabled={isLoadingLive}
          className="p-2 rounded-lg text-[#92929F] hover:text-white hover:bg-[#16171F] transition-all disabled:opacity-50 cursor-pointer"
          title="Sincronizar dados do servidor"
        >
          <RefreshCw className={`w-4 h-4 ${isLoadingLive ? 'animate-spin text-[#94a3b8]' : ''}`} />
        </button>

        {/* Bell Notifications */}
        <button
          onClick={() => navigate('/notices')}
          className="p-2 rounded-lg text-[#92929F] hover:text-white hover:bg-[#16171F] transition-all cursor-pointer"
          title="Avisos e Notificações"
        >
          <Bell className="w-4 h-4" />
        </button>

        {/* Fullscreen (Desktop only) */}
        <button
          onClick={toggleFullscreen}
          className="hidden sm:block p-2 rounded-lg text-[#92929F] hover:text-white hover:bg-[#16171F] transition-all cursor-pointer"
          title="Alternar Tela Cheia"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* Settings */}
        <button
          onClick={() => navigate('/account')}
          className="p-2 rounded-lg text-[#92929F] hover:text-white hover:bg-[#16171F] transition-all cursor-pointer"
          title="Configurações do Perfil"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* User Avatar & Credits Pill */}
        <div
          onClick={() => navigate('/account')}
          className="ml-1 sm:ml-2 flex items-center gap-2 sm:gap-2.5 pl-2 sm:pl-3 border-l border-[#1B1D24] cursor-pointer group"
          title="Detalhes da conta"
        >
          <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold tracking-wider group-hover:ring-2 transition-all shrink-0 shadow-md bg-[#3b82f6]">
            {initials}
          </div>
          <div className="text-left hidden sm:block">
            <div className="text-xs font-bold text-white group-hover:text-white transition-colors truncate max-w-[90px] sm:max-w-[120px]">
              {username}
            </div>
            <div className="text-[10px] text-[#94a3b8] font-bold">
              {isUnlimited ? '∞ Ilimitado' : `${profile?.credits ?? 0} cr`}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
