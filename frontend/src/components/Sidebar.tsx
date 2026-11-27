import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Bell,
  HelpCircle,
  Lock,
  LogOut,
  Users,
  X,
  Activity,
  Palette,
  BookOpen,
  Globe,
  FileText,
  ChevronDown,
  Sparkles,
  UserCheck
} from 'lucide-react';
import { useSigmaStore } from '../store/SigmaStore';
import { useBrandConfig } from '../config/appConfig';
import { isPanelMaster } from '../utils/panelAuth';

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const { profile, logout } = useSigmaStore();
  const perms: string[] = (profile as any)?.permissions || [];
  const brand = useBrandConfig();
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname;

  const [openAccordions, setOpenAccordions] = useState<{ [key: string]: boolean }>({
    customers: true,
    resellers: false,
    security: true
  });

  const toggleAccordion = (key: string) => {
    setOpenAccordions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLogout = () => {
    logout();
    onClose?.();
    navigate('/login');
  };

  const handleLinkClick = () => {
    onClose?.();
  };

  const isMaster = isPanelMaster(profile?.username, profile);
  const isUnlimited = profile?.unlimited_credits || profile?.creditos_ilimitados || profile?.credits === 'ilimitado' || isMaster;
  const username = profile?.username || 'Andre2056';
  const initial = username.charAt(0).toUpperCase();

  const xtreamPrimary = '#3b82f6';
  const xtreamHeader = '#181c22';
  const xtreamSidebar = '#20252c';

  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const rawLogo = (
    brand.logoImageUrl ||
    (typeof window !== 'undefined' && (
      (window as any).SSMedia?.site?.settings?.logo_url ||
      (window as any).SSMedia?.site?.logo_url
    )) ||
    ''
  ).trim();

  useEffect(() => {
    setLogoImgFailed(false);
  }, [rawLogo]);

  const hasLogoImage = Boolean(rawLogo && !logoImgFailed);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed md:sticky top-0 inset-y-0 left-0 z-50 flex flex-col w-[240px] h-screen shrink-0 border-r border-[#2c333a] transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
        style={{ backgroundColor: xtreamSidebar }}
      >
        {/* Top Header: Logo do Servidor + Nome do Servidor + Notificações & Close */}
        <div
          className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0"
          style={{ backgroundColor: xtreamHeader }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
            {hasLogoImage ? (
              <img
                src={rawLogo}
                alt={brand.logoText || brand.appName || 'Logo'}
                className="w-8 h-8 rounded-xl object-contain shadow-md shrink-0 bg-black/20"
                onError={() => setLogoImgFailed(true)}
              />
            ) : (
              <div
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-black shadow-md shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${brand.logoGradientFrom || '#00c0ef'}, ${brand.primaryColor || '#3b82f6'})`
                }}
              >
                ▶
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="font-extrabold text-white tracking-tight text-sm truncate block leading-tight">
                {brand.logoText || brand.appName || 'FTV PRO'}
              </span>
              <span
                className="text-[10px] font-mono tracking-wider font-semibold block uppercase text-[#00c0ef]"
              >
                Xtream Control
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 text-[#9a9da0] shrink-0">
            <button
              onClick={() => { onClose?.(); navigate('/notices'); }}
              className="p-1.5 rounded-lg hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Avisos e Regras"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="md:hidden p-1.5 rounded-lg hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Top User & Balance Bar */}
        <div className="px-3.5 py-2.5 bg-black/30 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 shadow-xs bg-[#3b82f6]/20 border border-[#3b82f6]/40 text-[#3b82f6]"
            >
              {initial}
            </div>
            <div className="min-w-0">
              <span className="block text-white font-bold text-xs truncate leading-tight">{username}</span>
              <span className={`inline-block text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded ${
                isMaster
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
              }`}>
                {isMaster ? 'MASTER' : 'REVENDA'}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="block text-[9px] text-gray-400 uppercase font-semibold">Saldo</span>
            <span className="text-emerald-400 font-mono font-bold text-xs">
              {isUnlimited ? '∞ Ilimitado' : `${profile?.credits || 0} cr`}
            </span>
          </div>
        </div>

        {/* Navigation Body */}
        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-1.5 scrollbar-none text-xs">
          
          {/* 1. Dashboard */}
          <NavLink
            to="/dashboard"
            onClick={handleLinkClick}
            style={({ isActive }) => isActive ? { backgroundColor: brand.primaryColor || '#3b82f6' } : undefined}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                isActive
                  ? 'text-white shadow-md shadow-blue-500/20 font-bold'
                  : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0">
                <LayoutDashboard className="w-4 h-4" />
              </div>
              <span className="truncate">Dashboard</span>
            </div>
            <span className="text-[10px] opacity-60 group-hover:translate-x-0.5 transition-transform">›</span>
          </NavLink>

          {/* 2. Conexões Ativas */}
          <NavLink
            to="/customers/live-connections"
            onClick={handleLinkClick}
            style={({ isActive }) => isActive ? { backgroundColor: brand.primaryColor || '#3b82f6' } : undefined}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                isActive
                  ? 'text-white shadow-md shadow-blue-500/20 font-bold'
                  : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-emerald-400">
                <Activity className="w-4 h-4" />
              </div>
              <span className="truncate">Conexões Ativas</span>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
          </NavLink>

          {/* 3. Gestão de Clientes */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => toggleAccordion('customers')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                currentPath.startsWith('/customers') && !currentPath.includes('live-connections')
                  ? 'bg-[#181c22] text-white border border-[#334155]'
                  : 'text-[#9a9da0] hover:bg-[#181c22] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-[#94a3b8]">
                  <Users className="w-4 h-4" />
                </div>
                <span className="truncate">Gestão de Clientes</span>
              </div>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  openAccordions.customers ? 'rotate-180 text-[#94a3b8]' : 'text-gray-500'
                }`}
              />
            </button>

            {openAccordions.customers && (
              <div className="pl-4 pr-1 py-1 space-y-0.5 border-l-2 border-[#334155] ml-4 animate-fade-in">
                <NavLink
                  to="/customers"
                  end
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Clientes & Testes</span>
                </NavLink>

                <NavLink
                  to="/customers/add"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#cbd5e1] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>+ Criar Cliente / Teste</span>
                </NavLink>

                <NavLink
                  to="/customers/renewal-assistant"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Assistente de Renovação</span>
                </NavLink>

                {isMaster && (
                  <NavLink
                    to="/customers/migration"
                    onClick={handleLinkClick}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                      }`
                    }
                  >
                    <span>• Migração de Clientes</span>
                    <span className="px-1 py-0.2 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 font-bold text-[8px] uppercase">
                      ADMIN
                    </span>
                  </NavLink>
                )}

                <NavLink
                  to="/customers/deleted"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Lixeira de Clientes</span>
                </NavLink>
              </div>
            )}
          </div>

          {/* 4. Rede de Revendas */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => toggleAccordion('resellers')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                currentPath.startsWith('/resellers') || currentPath.startsWith('/billing')
                  ? 'bg-[#181c22] text-white border border-[#334155]'
                  : 'text-[#9a9da0] hover:bg-[#181c22] hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-emerald-400">
                  <UserCheck className="w-4 h-4" />
                </div>
                <span className="truncate">Rede de Revendas</span>
              </div>
              <ChevronDown
                className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                  openAccordions.resellers ? 'rotate-180 text-[#94a3b8]' : 'text-gray-500'
                }`}
              />
            </button>

            {openAccordions.resellers && (
              <div className="pl-4 pr-1 py-1 space-y-0.5 border-l-2 border-[#334155] ml-4 animate-fade-in">
                <NavLink
                  to="/resellers"
                  end
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Revendas Pré-pagas</span>
                </NavLink>

                <NavLink
                  to="/resellers/postpaid"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Revendas Pós-pagas</span>
                </NavLink>

                {(perms.includes('admins.view') || perms.includes('plugins.manage') || perms.includes('credits.adjust') || profile?.role === 'admin') && (
                  <NavLink
                    to="/resellers/source"
                    onClick={handleLinkClick}
                  className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                      }`
                    }
                  >
                    <span>• Revendedor-Fonte</span>
                  </NavLink>
                )}

                <NavLink
                  to="/resellers/add"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#cbd5e1] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>+ Cadastrar Sub-Revenda</span>
                </NavLink>

                <NavLink
                  to="/resellers/credit-transactions"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Extrato de Créditos</span>
                </NavLink>
              </div>
            )}
          </div>

          {/* 5. Regras & Avisos */}
          <NavLink
            to="/notices"
            onClick={handleLinkClick}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                isActive
                  ? 'bg-[#3b82f6] text-white shadow-md shadow-blue-500/20 font-bold'
                  : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-amber-400">
                <BookOpen className="w-4 h-4" />
              </div>
              <span className="truncate">Regras & Avisos</span>
            </div>
            <span className="text-[10px] opacity-60 group-hover:translate-x-0.5 transition-transform">›</span>
          </NavLink>

          {/* 6. Tickets de Suporte */}
          <NavLink
            to="/support-tickets"
            onClick={handleLinkClick}
            className={({ isActive }) =>
              `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                isActive
                  ? 'bg-[#3b82f6] text-white shadow-md shadow-blue-500/20 font-bold'
                  : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
              }`
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-sky-400">
                <HelpCircle className="w-4 h-4" />
              </div>
              <span className="truncate">Tickets de Suporte</span>
            </div>
            <span className="text-[10px] opacity-60 group-hover:translate-x-0.5 transition-transform">›</span>
          </NavLink>

          {/* 7. PAINEL MASTER */}
          {isMaster && (
            <div className="pt-2 space-y-1">
              <div className="px-3 py-1.5 flex items-center justify-between rounded-lg bg-[#181c22]/80 border border-[#2c333a]">
                <div className="flex items-center gap-2 text-[#60a5fa] font-bold text-[10px] uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>PAINEL MASTER</span>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/30 text-amber-300 font-bold text-[9px] uppercase">
                  MASTER
                </span>
              </div>

              <NavLink
                to="/customers/migration"
                onClick={handleLinkClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Users className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">Migração de Clientes</span>
              </NavLink>

              <NavLink
                to="/settings/client-modal-template"
                onClick={handleLinkClick}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#9a9da0] hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate">Tela de Ativação / Modal</span>
              </NavLink>
            </div>
          )}

          {/* 8. Conta & Segurança */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <NavLink
                to="/account"
                onClick={handleLinkClick}
                className={({ isActive }) =>
                  `flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive || currentPath.startsWith('/account')
                      ? 'bg-[#181c22] text-white border border-[#334155] font-bold'
                      : 'text-[#9a9da0] hover:bg-[#181c22] hover:text-white'
                  }`
                }
              >
                <div className="w-7 h-7 rounded-lg bg-black/20 flex items-center justify-center shrink-0 text-gray-400">
                  <Lock className="w-4 h-4" />
                </div>
                <span className="truncate">Conta & Segurança</span>
              </NavLink>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggleAccordion('security'); }}
                className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer ml-1"
                title={openAccordions.security ? "Recolher submenu" : "Expandir submenu"}
              >
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                    openAccordions.security ? 'rotate-180 text-[#94a3b8]' : 'text-gray-500'
                  }`}
                />
              </button>
            </div>

            {openAccordions.security && (
              <div className="pl-4 pr-1 py-1 space-y-0.5 border-l-2 border-gray-600/40 ml-4 animate-fade-in">
                <NavLink
                  to="/account"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Minha Conta / Perfil</span>
                </NavLink>

                <NavLink
                  to="/account-security"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Segurança da Conta</span>
                </NavLink>

                <NavLink
                  to="/active-sessions"
                  onClick={handleLinkClick}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                      isActive ? 'bg-[#1e293b] text-white font-bold border border-[#334155]' : 'text-[#8a929b] hover:bg-[#181c22] hover:text-white'
                    }`
                  }
                >
                  <span>• Sessões Ativas</span>
                </NavLink>
              </div>
            )}
          </div>

        </div>

        {/* Sidebar Footer: Server Status & Encerrar Sessão */}
        <div className="p-3 border-t border-[#2c333a] bg-[#181c22] shrink-0 space-y-2">
          <div className="px-1 flex items-center justify-between text-[11px]">
            <span className="text-gray-400 font-medium">Servidor Principal</span>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold text-[10px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Online</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Encerrar Sessão</span>
          </button>
        </div>
      </aside>
    </>
  );
};
