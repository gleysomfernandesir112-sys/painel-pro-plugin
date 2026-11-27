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

  const iconBtn = 'inline-flex items-center justify-center w-8 h-8 rounded-md text-fg-subtle hover:text-fg hover:bg-tint/[0.06] transition-colors cursor-pointer disabled:opacity-50';

  return (
    <header className="sticky top-0 h-14 px-3 sm:px-6 flex items-center justify-between shrink-0 select-none z-20 bg-canvas/85 backdrop-blur-md border-b border-line">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className={`md:hidden ${iconBtn}`}
            title="Abrir menu de navegação"
            aria-label="Abrir menu de navegação"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-fg font-semibold text-[15px] tracking-tight truncate">
            {brand.appName || 'Painel de Gestão'}
          </h1>
          <div className="hidden sm:flex items-center gap-1.5 text-[12px] text-fg-subtle">
            <span className="w-1.5 h-1.5 rounded-full bg-ok"></span>
            <span>Servidor online</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <div
          className="hidden sm:flex items-center gap-1.5 h-8 px-2.5 mr-1 rounded-md border border-line text-[12px] text-fg-muted"
          title="Saldo de créditos atual"
        >
          <Wallet className="w-3.5 h-3.5 text-fg-subtle" strokeWidth={1.75} />
          <span className="font-medium text-fg tabular-nums">{isUnlimited ? '∞ Ilimitado' : `${profile?.credits ?? 0} cr`}</span>
        </div>

        <button
          onClick={() => refreshLiveData()}
          disabled={isLoadingLive}
          className={iconBtn}
          title="Sincronizar dados do servidor"
          aria-label="Sincronizar dados do servidor"
        >
          <RefreshCw className={`w-4 h-4 ${isLoadingLive ? 'animate-spin' : ''}`} strokeWidth={1.75} />
        </button>

        <button onClick={() => navigate('/notices')} className={iconBtn} title="Avisos e notificações" aria-label="Avisos e notificações">
          <Bell className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <button onClick={toggleFullscreen} className={`hidden sm:inline-flex ${iconBtn}`} title="Alternar tela cheia" aria-label="Alternar tela cheia">
          <Maximize2 className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <button onClick={() => navigate('/account')} className={iconBtn} title="Configurações do perfil" aria-label="Configurações do perfil">
          <Settings className="w-4 h-4" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={() => navigate('/account')}
          className="ml-1 sm:ml-2 flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-line cursor-pointer group"
          title="Detalhes da conta"
        >
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-fg text-[11px] font-semibold shrink-0 bg-tint/[0.07] group-hover:bg-tint/[0.11] transition-colors">
            {initials}
          </div>
          <div className="text-left hidden sm:block">
            <div className="text-[13px] font-medium text-fg truncate max-w-[120px] leading-tight">
              {username}
            </div>
            <div className="text-[11px] text-fg-subtle leading-tight sm:hidden lg:block">
              {isUnlimited ? '∞ Ilimitado' : `${profile?.credits ?? 0} cr`}
            </div>
          </div>
        </button>
      </div>
    </header>
  );
};
