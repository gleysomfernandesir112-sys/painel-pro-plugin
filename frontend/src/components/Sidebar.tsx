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
  BookOpen,
  FileText,
  ChevronDown,
  UserCheck,
  Play,
  ArrowRightLeft,
  Wallet,
  AppWindow,
  ArrowUpRight,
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
    resellers: typeof window !== 'undefined' && /#\/(resellers|billing)/.test(window.location.hash),
    security: false
  });

  // Abre sozinho o grupo da tela atual (Clientes, Revendas ou Conta & Segurança).
  useEffect(() => {
    const key = /^\/(resellers|billing)/.test(currentPath)
      ? 'resellers'
      : /^\/(account|active-sessions)/.test(currentPath)
        ? 'security'
        : /^\/customers/.test(currentPath) && !currentPath.includes('live-connections')
          ? 'customers'
          : '';
    if (key) setOpenAccordions(prev => (prev[key] ? prev : { ...prev, [key]: true }));
  }, [currentPath]);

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
  const username = profile?.username || '';
  const initial = username.charAt(0).toUpperCase();
  const canSeeSources = perms.includes('admins.view') || perms.includes('plugins.manage') || perms.includes('credits.adjust') || profile?.role === 'admin';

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

  const itemBase = 'group flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition-colors';
  const itemIdle = 'text-fg-muted hover:bg-tint/[0.04] hover:text-fg';
  const itemActive = 'bg-tint/[0.07] text-fg';
  const subBase = 'flex items-center justify-between gap-2 h-8 pl-3 pr-2 rounded-md text-[13px] transition-colors';
  const subIdle = 'text-fg-muted hover:text-fg hover:bg-tint/[0.04]';
  const subActive = 'text-fg bg-tint/[0.06] font-medium';

  const NavItem: React.FC<{ to: string; icon: React.ElementType; label: string; end?: boolean; trailing?: React.ReactNode }> = ({ to, icon: Icon, label, end, trailing }) => (
    <NavLink to={to} end={end} onClick={handleLinkClick} className={({ isActive }) => `${itemBase} ${isActive ? itemActive : itemIdle}`}>
      {({ isActive }) => (
        <>
          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand' : 'text-fg-subtle group-hover:text-fg-muted'}`} strokeWidth={1.75} />
          <span className="truncate flex-1">{label}</span>
          {trailing}
        </>
      )}
    </NavLink>
  );

  const SubItem: React.FC<{ to: string; label: string; end?: boolean; tag?: string }> = ({ to, label, end, tag }) => (
    <NavLink to={to} end={end} onClick={handleLinkClick} className={({ isActive }) => `${subBase} ${isActive ? subActive : subIdle}`}>
      <span className="truncate">{label}</span>
      {tag && <span className="text-[10px] font-medium text-fg-subtle border border-line rounded px-1 leading-4">{tag}</span>}
    </NavLink>
  );

  const Group: React.FC<{ id: string; icon: React.ElementType; label: string; active: boolean; children: React.ReactNode }> = ({ id, icon: Icon, label, active, children }) => {
    const open = !!openAccordions[id];
    return (
      <div>
        <button
          type="button"
          onClick={() => toggleAccordion(id)}
          aria-expanded={open}
          className={`w-full ${itemBase} cursor-pointer ${active && !open ? itemActive : itemIdle} ${active ? 'text-fg' : ''}`}
        >
          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-fg-subtle group-hover:text-fg-muted'}`} strokeWidth={1.75} />
          <span className="truncate flex-1 text-left">{label}</span>
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-fg-subtle transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && (
          <div className="mt-0.5 mb-1 ml-[17px] pl-2 border-l border-line space-y-px">
            {children}
          </div>
        )}
      </div>
    );
  };

  const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="px-2.5 pt-4 pb-1.5 text-[11px] font-medium text-fg-subtle">{children}</div>
  );

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={onClose}
        />
      )}

      <aside
        data-sidebar="sigma"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col w-[248px] shrink-0 border-r border-line bg-sidebar transition-transform duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        {/* Marca */}
        <div className="h-14 px-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
            {hasLogoImage ? (
              <img
                src={rawLogo}
                alt={brand.logoText || brand.appName || 'Logo'}
                className="w-7 h-7 rounded-md object-contain shrink-0"
                onError={() => setLogoImgFailed(true)}
              />
            ) : (
              <div className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0 bg-brand">
                <Play className="w-3.5 h-3.5 fill-current" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-fg tracking-tight text-sm truncate block leading-tight">
                {brand.logoText || brand.appName || 'FTV PRO'}
              </span>
              <span className="text-[11px] text-fg-subtle block leading-tight">Xtream Control</span>
            </div>
          </div>
          <div className="flex items-center gap-0.5 text-fg-subtle shrink-0">
            <button
              onClick={() => { onClose?.(); navigate('/notices'); }}
              className="p-1.5 rounded-md hover:text-fg hover:bg-tint/[0.06] transition-colors cursor-pointer"
              title="Avisos e Regras"
              aria-label="Avisos e Regras"
            >
              <Bell className="w-4 h-4" strokeWidth={1.75} />
            </button>
            <button
              onClick={onClose}
              className="md:hidden p-1.5 rounded-md hover:text-fg hover:bg-tint/[0.06] transition-colors cursor-pointer"
              title="Fechar"
              aria-label="Fechar menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Conta e saldo */}
        <div className="mx-3 mb-1 px-2.5 py-2 rounded-lg border border-line flex items-center gap-2.5 shrink-0">
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 bg-tint/[0.06] text-fg">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <span className="block text-fg font-medium text-[13px] truncate leading-tight">{username}</span>
            <span className="block text-[11px] text-fg-subtle leading-tight">{isMaster ? 'Master' : 'Revenda'}</span>
          </div>
          <div className="text-right shrink-0">
            <span className="block text-[11px] text-fg-subtle leading-tight">Saldo</span>
            <span className="block text-[13px] font-medium text-fg tabular-nums leading-tight">
              {isUnlimited ? '∞' : `${profile?.credits || 0} cr`}
            </span>
          </div>
        </div>

        {/* Navegação */}
        <nav className="flex-1 overflow-y-auto px-3 pb-3 scrollbar-none" aria-label="Menu principal">
          <SectionLabel>Geral</SectionLabel>
          <div className="space-y-px">
            <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" />
            <NavItem
              to="/customers/live-connections"
              icon={Activity}
              label="Conexões Ativas"
              trailing={<span className="w-1.5 h-1.5 rounded-full bg-ok shrink-0" aria-label="ao vivo" />}
            />
          </div>

          <SectionLabel>Operação</SectionLabel>
          <div className="space-y-px">
            <Group
              id="customers"
              icon={Users}
              label="Clientes"
              active={currentPath.startsWith('/customers') && !currentPath.includes('live-connections')}
            >
              <SubItem to="/customers" end label="Clientes & Testes" />
              <SubItem to="/customers/add" label="Criar cliente / teste" />
              <SubItem to="/customers/renewal-assistant" label="Assistente de renovação" />
              {isMaster && <SubItem to="/customers/migration" label="Migração" tag="Admin" />}
              <SubItem to="/customers/deleted" label="Lixeira" />
            </Group>

            <Group
              id="resellers"
              icon={UserCheck}
              label="Revendas"
              active={currentPath.startsWith('/resellers') || currentPath.startsWith('/billing')}
            >
              <SubItem to="/resellers" end label="Pré-pagas" />
              <SubItem to="/resellers/postpaid" label="Pós-pagas" />
              {canSeeSources && <SubItem to="/resellers/source" label="Revendedor-Fonte" />}
              <SubItem to="/resellers/add" label="Cadastrar sub-revenda" />
              <SubItem to="/resellers/credit-transactions" label="Extrato de créditos" />
            </Group>

            <NavItem to="/payments" icon={Wallet} label="PIX & Mercado Pago" />
            <NavItem to="/notices" icon={BookOpen} label="Regras & Avisos" />
            <a
              href="https://apps.tv-fast.com"
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleLinkClick}
              className={`${itemBase} ${itemIdle}`}
              title="Abre o ativador de apps em outra aba"
            >
              <AppWindow className="w-4 h-4 shrink-0 text-fg-subtle group-hover:text-fg-muted" strokeWidth={1.75} />
              <span className="truncate flex-1">Ativador de apps</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-fg-subtle" strokeWidth={1.75} />
            </a>
          </div>

          {isMaster && (
            <>
              <SectionLabel>Master</SectionLabel>
              <div className="space-y-px">
                <NavItem to="/customers/migration" icon={ArrowRightLeft} label="Migração de Clientes" />
                <NavItem to="/settings/client-modal-template" icon={FileText} label="Tela de Ativação / Modal" />
              </div>
            </>
          )}

          <SectionLabel>Conta</SectionLabel>
          <Group
            id="security"
            icon={Lock}
            label="Conta & Segurança"
            active={currentPath.startsWith('/account') || currentPath.startsWith('/active-sessions')}
          >
            <SubItem to="/account" label="Minha conta / perfil" />
            <SubItem to="/account-security" label="Segurança da conta" />
            <SubItem to="/active-sessions" label="Sessões ativas" />
          </Group>
        </nav>

        {/* Rodapé */}
        <div className="px-3 py-3 border-t border-line shrink-0 space-y-1">
          <div className="px-2.5 h-8 flex items-center justify-between text-[12px]">
            <span className="text-fg-subtle">Servidor principal</span>
            <span className="flex items-center gap-1.5 text-fg-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-ok"></span>
              Online
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full ${itemBase} text-fg-muted hover:text-danger hover:bg-danger/10 cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Encerrar sessão</span>
          </button>
        </div>
      </aside>
    </>
  );
};
