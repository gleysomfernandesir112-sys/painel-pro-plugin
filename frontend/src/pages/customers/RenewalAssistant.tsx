import React, { useState, useMemo, useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';
import { isDirectCustomer, getCustomerPrice, parseExpiryDate, isExpiringSoon } from '../../utils/customerMetrics';
import {
  RefreshCw,
  Send,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Coins,
  ShieldCheck,
  Search,
  Filter,
  Check,
  Copy,
  DollarSign,
  Tv,
  Tv2,
  Users,
  UserCheck,
  Smartphone,
  ExternalLink,
  ChevronDown,
  MessageSquare,
  AlertCircle,
  TrendingUp,
  Activity,
  Zap,
  Edit2
} from 'lucide-react';
import { BulkRenewModal } from '../../components/modals/BulkRenewModal';
import { RenewModal } from '../../components/modals/RenewModal';
import { isPanelMaster } from '../../utils/panelAuth';

export const RenewalAssistant: React.FC = () => {
  const { customers, profile, refreshLiveData, isLoadingLive, globalBillingSettings } = useSigmaStore();
  const location = useLocation();
  const urlParams = new URLSearchParams(location.search);
  const initialScope = urlParams.get('scope') === 'ALL' ? 'ALL' : 'DIRECT';

  const isMaster = isPanelMaster(profile?.username, profile);

  // Escopo: Meus Clientes (Diretos) ou Toda a Rede
  const [scope, setScope] = useState<'DIRECT' | 'ALL'>(initialScope);

  // Abas Principais: 'pending' (Faltam Renovar), 'expired' (Já Vencidos), 'renewed' (Já Renovaram), 'all' (Todos)
  const [activeTab, setActiveTab] = useState<'pending' | 'expired' | 'renewed' | 'all'>('pending');

  // Sub-filtro para a aba 'pending'
  const [pendingFilter, setPendingFilter] = useState<'all' | 'today' | '3days' | '7days' | '30days'>('all');

  // Busca textual
  const [searchTerm, setSearchTerm] = useState('');

  // Seleção múltipla
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkRenewOpen, setBulkRenewOpen] = useState(false);
  const [singleRenewTarget, setSingleRenewTarget] = useState<any | null>(null);

  // Editor do Modelo de Mensagem de Cobrança
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [messageTemplate, setMessageTemplate] = useState(() => {
    const pixPart = globalBillingSettings?.pix_key ? `\n\nChave PIX: ${globalBillingSettings.pix_key}` : '';
    return `Olá {nome}!\n\nPassando para avisar que sua assinatura vence no dia *{vencimento}*.\n\nAplicativo: {app}\nValor da Renovação: {valor}${pixPart}\n\nPara renovar seu acesso e manter tudo funcionando perfeitamente, basta responder esta mensagem.`;
  });

  const [copyFeedback, setCopyFeedback] = useState<Record<string, string>>({});

  // Separação de carteira direta vs clientes de revendas
  const directCustomers = useMemo(() => customers.filter(c => isDirectCustomer(c, profile)), [customers, profile]);
  const baseCustomers = scope === 'DIRECT' ? directCustomers : customers;

  // =========================================================================
  // REGRA DOS 70 DIAS E 2 CRÉDITOS MÍNIMOS (MANUTENÇÃO DO PAINEL ATIVO)
  // =========================================================================
  const panelHealth = useMemo(() => {
    if (isMaster) {
      return {
        isMaster: true,
        daysRemaining: 70,
        daysPassed: 0,
        deadlineFormatted: 'Ilimitado',
        isCritical: false,
        statusText: 'Conta Master PRO (Sem exigência de recarga periódica)'
      };
    }

    const userCreatedAt = (profile as any)?.createdAt ? new Date((profile as any).createdAt).getTime() : Date.now();
    const lastRechargeTime = (profile as any)?.lastRechargeAt
      ? new Date((profile as any).lastRechargeAt).getTime()
      : userCreatedAt;

    const msPassed = Date.now() - lastRechargeTime;
    const daysPassed = Math.max(0, Math.floor(msPassed / (1000 * 60 * 60 * 24)));
    const daysRemaining = Math.max(0, 70 - daysPassed);
    const deadlineDate = new Date(lastRechargeTime + 70 * 24 * 60 * 60 * 1000);
    const deadlineFormatted = deadlineDate.toLocaleDateString('pt-BR');
    const isCritical = daysRemaining <= 15;

    return {
      isMaster: false,
      daysRemaining,
      daysPassed,
      deadlineFormatted,
      isCritical,
      statusText: isCritical
        ? `Atenção: Faça uma recarga mínima de 2 créditos nos próximos ${daysRemaining} dias para evitar congelamento por inatividade.`
        : `Painel ativo e regular. Próxima recarga mínima de 2 créditos até ${deadlineFormatted}.`
    };
  }, [profile, isMaster]);

  // Auxiliar para custo em créditos de cada cliente
  const getCreditCost = (c: any): number => {
    // Custo do pacote proporcional às telas do cliente.
    const cost = Number(c?.credit_cost ?? 1);
    const screens = Math.max(1, Number(c?.max_connections || c?.connections_max || 1));
    const pkgScreens = Math.max(1, Number(c?.package_max_concurrent_sessions || 1));
    return Math.round(((cost * screens) / pkgScreens) * 100) / 100;
  };

  // Auxiliar para nome do App parceiro
  const getAppDisplayName = (c: any): string => {
    const p = c.partnerApp || c.partner_app;
    if (p && p.appName) return p.appName;
    if (Array.isArray(c.partnerDevices) && c.partnerDevices.length > 0) {
      return c.partnerDevices[0].appName || 'App Parceiro';
    }
    return 'Somente IPTV';
  };

  // =========================================================================
  // CATEGORIZAÇÃO DOS CLIENTES
  // =========================================================================
  const now = Date.now();

  const categorized = useMemo(() => {
    const pendingList: any[] = [];
    const expiredList: any[] = [];
    const renewedList: any[] = [];

    baseCustomers.forEach(c => {
      const expDate = parseExpiryDate(c);
      const isExp = c.status === 'EXPIRED' || (expDate !== null && expDate.getTime() <= now);

      if (isExp) {
        expiredList.push(c);
      } else if (expDate) {
        const diffDays = (expDate.getTime() - now) / (1000 * 60 * 60 * 24);
        if (diffDays <= 30) {
          pendingList.push(c);
        } else {
          renewedList.push(c);
        }
      } else {
        pendingList.push(c);
      }
    });

    return { pendingList, expiredList, renewedList };
  }, [baseCustomers, now]);

  // Contagens operacionais rápidas
  const todayCount = useMemo(() => {
    return categorized.pendingList.filter(c => {
      const exp = parseExpiryDate(c);
      if (!exp) return false;
      const diffDays = (exp.getTime() - now) / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 1;
    }).length;
  }, [categorized.pendingList, now]);

  const in3dCount = useMemo(() => {
    return categorized.pendingList.filter(c => isExpiringSoon(c, 3)).length;
  }, [categorized.pendingList]);

  const in7dCount = useMemo(() => {
    return categorized.pendingList.filter(c => isExpiringSoon(c, 7)).length;
  }, [categorized.pendingList]);

  // Créditos necessários para renovar todos os clientes a vencer no mês
  const totalCreditsNeededThisMonth = useMemo(() => {
    return categorized.pendingList.reduce((acc, c) => acc + getCreditCost(c), 0);
  }, [categorized.pendingList]);

  const currentCredits = Number(profile?.credits || 0);
  const creditDeficit = isMaster ? 0 : Math.max(0, totalCreditsNeededThisMonth - currentCredits);
  const recommendedRecharge = creditDeficit > 0 ? Math.max(2, Math.ceil(creditDeficit)) : 0;

  // Receita total esperada da carteira no mês
  const projectedMonthlyRevenue = useMemo(() => {
    return baseCustomers
      .filter(c => c.status === 'ACTIVE')
      .reduce((sum, c) => sum + getCustomerPrice(c), 0);
  }, [baseCustomers]);

  // =========================================================================
  // FILTRAGEM ATIVA DA TABELA
  // =========================================================================
  const displayedCustomers = useMemo(() => {
    let source: any[] = [];
    if (activeTab === 'pending') {
      source = categorized.pendingList.filter(c => {
        if (pendingFilter === 'today') {
          const exp = parseExpiryDate(c);
          if (!exp) return false;
          const diffDays = (exp.getTime() - now) / (1000 * 60 * 60 * 24);
          return diffDays >= 0 && diffDays <= 1;
        }
        if (pendingFilter === '3days') return isExpiringSoon(c, 3);
        if (pendingFilter === '7days') return isExpiringSoon(c, 7);
        return true;
      });
    } else if (activeTab === 'expired') {
      source = categorized.expiredList;
    } else if (activeTab === 'renewed') {
      source = categorized.renewedList;
    } else {
      source = baseCustomers;
    }

    if (!searchTerm.trim()) return source;
    const q = searchTerm.trim().toLowerCase();

    return source.filter(c => {
      const matchUser = (c.username || '').toLowerCase().includes(q);
      const matchName = (c.name || '').toLowerCase().includes(q);
      const matchZap = (c.whatsapp || '').includes(q);
      const matchApp = getAppDisplayName(c).toLowerCase().includes(q);
      const matchReseller = (c.reseller_username || c.dono || '').toLowerCase().includes(q);
      return matchUser || matchName || matchZap || matchApp || matchReseller;
    });
  }, [activeTab, pendingFilter, categorized, baseCustomers, searchTerm, now]);

  // Selecionar todos os clientes exibidos
  const toggleSelectAll = () => {
    if (selectedIds.length === displayedCustomers.length && displayedCustomers.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(displayedCustomers.map(c => c.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const selectedCustomersForRenew = useMemo(() => {
    return baseCustomers.filter(c => selectedIds.includes(c.id));
  }, [baseCustomers, selectedIds]);

  const selectedCostTotal = useMemo(() => {
    return selectedCustomersForRenew.reduce((acc, c) => acc + getCreditCost(c), 0);
  }, [selectedCustomersForRenew]);

  // Envio de Cobrança WhatsApp
  const handleSendWhatsApp = (customer: any) => {
    const renewLink = `${window.location.origin}/renew/${customer.username}`;
    const price = getCustomerPrice(customer);
    const priceText = price > 0 ? `R$ ${price.toFixed(2).replace('.', ',')}` : 'Valor sob consulta';
    const appName = getAppDisplayName(customer);

    const text = messageTemplate
      .replace(/{nome}/g, customer.name && customer.name !== customer.username ? customer.name : customer.username)
      .replace(/{vencimento}/g, customer.expires_at || 'Em breve')
      .replace(/{app}/g, appName)
      .replace(/{valor}/g, priceText)
      .replace(/{link_renovacao}/g, renewLink);

    const phone = (customer.whatsapp || '').replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const triggerCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback(prev => ({ ...prev, [id]: label }));
      setTimeout(() => {
        setCopyFeedback(prev => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }, 2000);
    } catch {}
  };

  return (
    <div className="space-y-6">
      {/* Header da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand/15 flex items-center justify-center shrink-0 text-brand border border-brand/30">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-semibold text-fg tracking-tight">Assistente de Renovação & Créditos</h1>
          </div>
          <p className="text-xs text-fg-muted mt-1">
            Gestão preventiva de cobranças, acompanhamento de clientes a renovar vs renovados e controle de créditos da revenda.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Toggle de Escopo */}
          <div className="flex items-center bg-canvas border border-line rounded-[10px] p-1">
            <button
              onClick={() => setScope('DIRECT')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                scope === 'DIRECT'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Meus Clientes ({directCustomers.length})</span>
            </button>
            <button
              onClick={() => setScope('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                scope === 'ALL'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Toda a Rede ({customers.length})</span>
            </button>
          </div>

          <button
            onClick={() => refreshLiveData()}
            disabled={isLoadingLive}
            className="p-2 bg-canvas hover:bg-hover text-fg-muted hover:text-fg border border-line rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            title="Recarregar dados"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingLive ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Painel Superior de Saúde da Conta & Demanda de Créditos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Card 1: Validade do Painel (Regra de 70 Dias) */}
        <div className={`p-4 rounded-[10px] border flex flex-col justify-between ${
          panelHealth.isCritical
            ? 'bg-danger/10 border-danger/35'
            : 'bg-raised border-line'
        }`}>
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider">Validade do Painel (70 Dias)</span>
              <Clock className={`w-4 h-4 ${panelHealth.isCritical ? 'text-danger' : 'text-brand'}`} />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-fg tabular-nums">{panelHealth.daysRemaining}</span>
              <span className="text-xs text-fg-muted">dias restantes</span>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            {/* Barra de Progresso Plana */}
            <div className="w-full h-1.5 bg-canvas rounded-full overflow-hidden">
              <div
                className={`h-full ${panelHealth.isCritical ? 'bg-danger' : 'bg-brand'}`}
                style={{ width: `${Math.min(100, Math.round((panelHealth.daysPassed / 70) * 100))}%` }}
              />
            </div>
            <p className="text-[10px] text-fg-muted leading-relaxed">
              {panelHealth.statusText}
            </p>
          </div>
        </div>

        {/* Card 2: Saldo Atual vs Demanda de Créditos */}
        <div className="p-4 bg-raised border border-line rounded-[10px] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider">Saldo & Demanda do Mês</span>
              <Coins className="w-4 h-4 text-warn" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <div>
                <span className="text-2xl font-semibold text-fg tabular-nums">
                  {isMaster ? 'Ilimitado' : currentCredits}
                </span>
                <span className="text-xs text-fg-muted ml-1">créditos</span>
              </div>
              <div className="text-right">
                <span className="text-xs font-semibold text-brand tabular-nums">{totalCreditsNeededThisMonth} cr</span>
                <span className="text-[10px] text-fg-subtle block">necessários</span>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-line text-[10px]">
            {isMaster ? (
              <span className="text-fg-muted">Conta Master com créditos ilimitados.</span>
            ) : recommendedRecharge > 0 ? (
              <span className="text-warn font-semibold">
                Recarga recomendada: <strong>{recommendedRecharge} créditos</strong> (mín. 2 cr).
              </span>
            ) : (
              <span className="text-ok font-semibold flex items-center gap-1">
                <Check className="w-3 h-3" /> Saldo suficiente para este mês.
              </span>
            )}
          </div>
        </div>

        {/* Card 3: Resumo Operacional da Base */}
        <div className="p-4 bg-raised border border-line rounded-[10px] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider">Status das Assinaturas</span>
              <Activity className="w-4 h-4 text-ok" />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 text-center">
              <div className="p-1 rounded bg-canvas border border-line">
                <span className="text-base font-semibold text-ok tabular-nums">{categorized.renewedList.length}</span>
                <span className="text-[9px] text-fg-muted block">Renovados</span>
              </div>
              <div className="p-1 rounded bg-canvas border border-line">
                <span className="text-base font-semibold text-brand tabular-nums">{categorized.pendingList.length}</span>
                <span className="text-[9px] text-fg-muted block">A Vencer</span>
              </div>
              <div className="p-1 rounded bg-canvas border border-line">
                <span className="text-base font-semibold text-danger tabular-nums">{categorized.expiredList.length}</span>
                <span className="text-[9px] text-fg-muted block">Vencidos</span>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-line text-[10px] text-fg-muted flex items-center justify-between">
            <span>Taxa de Renovação:</span>
            <strong className="text-fg font-mono">
              {baseCustomers.length > 0 ? Math.round((categorized.renewedList.length / baseCustomers.length) * 100) : 100}%
            </strong>
          </div>
        </div>

        {/* Card 4: Receita Projetada em R$ */}
        <div className="p-4 bg-raised border border-line rounded-[10px] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider">Receita Mensal Projetada</span>
              <DollarSign className="w-4 h-4 text-ok" />
            </div>
            <div className="mt-2">
              <span className="text-2xl font-semibold text-fg tabular-nums">
                {projectedMonthlyRevenue.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2 border-t border-line text-[10px] text-fg-muted flex items-center justify-between">
            <span>Base ativa calculada:</span>
            <strong className="text-fg">{baseCustomers.filter(c => c.status === 'ACTIVE').length} clientes</strong>
          </div>
        </div>
      </div>

            {/* Grid de Pacotes de Recarga Oficiais */}
      <div className="bg-raised border border-line rounded-[10px] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-line gap-1.5">
          <span className="text-xs font-semibold text-fg uppercase tracking-wider flex items-center gap-1.5">
            <Coins className="w-3.5 h-3.5 text-warn" /> Tabela de Recarga de Créditos (Revendedores)
          </span>
          <span className="text-[11px] text-fg-muted">DNS Exclusivo: <strong className="text-brand tabular-nums">dnspro.tv-fast.com</strong> (Mín. 2 cr / 70 dias)</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center text-xs">
          <div className="p-2.5 bg-canvas border border-line rounded-lg">
            <span className="text-[10px] text-fg-muted block">3 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 33,00</span>
            <span className="text-[9px] text-fg-subtle block">R$ 11,00/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-line rounded-lg">
            <span className="text-[10px] text-fg-muted block">5 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 52,50</span>
            <span className="text-[9px] text-fg-subtle block">R$ 10,50/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-brand/40 bg-brand/5 rounded-lg">
            <span className="text-[10px] text-brand font-medium block">10 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 100,00</span>
            <span className="text-[9px] text-brand/80 block">R$ 10,00/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-line rounded-lg">
            <span className="text-[10px] text-fg-muted block">20 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 190,00</span>
            <span className="text-[9px] text-fg-subtle block">R$ 9,50/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-line rounded-lg">
            <span className="text-[10px] text-ok font-medium block">30 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 270,00</span>
            <span className="text-[9px] text-fg-subtle block">R$ 9,00/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-ok/40 bg-ok/5 rounded-lg">
            <span className="text-[10px] text-ok font-medium block">50 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 425,00</span>
            <span className="text-[9px] text-ok/80 block">R$ 8,50/cr</span>
          </div>
          <div className="p-2.5 bg-canvas border border-brand/40 bg-brand/5 rounded-lg col-span-2 sm:col-span-1">
            <span className="text-[10px] text-brand font-medium block">100 Créditos</span>
            <span className="font-semibold font-mono text-fg text-sm">R$ 800,00</span>
            <span className="text-[9px] text-brand/80 block">R$ 8,00/cr</span>
          </div>
        </div>
      </div>

      {/* Editor do Modelo de Cobrança WhatsApp (Colapsável) */}
      <div className="bg-raised border border-line rounded-[10px] p-4">
        <div className="flex items-center justify-between cursor-pointer" onClick={() => setShowTemplateEditor(!showTemplateEditor)}>
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-brand" />
            <h3 className="text-xs font-semibold text-fg uppercase tracking-wider">Modelo da Mensagem de Cobrança WhatsApp</h3>
          </div>
          <button
            type="button"
            className="text-xs text-brand hover:underline flex items-center gap-1 font-semibold"
          >
            <span>{showTemplateEditor ? 'Ocultar Editor' : 'Personalizar Mensagem'}</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showTemplateEditor ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showTemplateEditor && (
          <div className="mt-3 pt-3 border-t border-line space-y-3 animate-in fade-in duration-150">
            <textarea
              rows={4}
              value={messageTemplate}
              onChange={e => setMessageTemplate(e.target.value)}
              className="w-full bg-canvas border border-line rounded-lg p-3 text-xs text-fg placeholder-fg-subtle outline-none focus:border-brand font-mono leading-relaxed"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-fg-subtle">Tags disponíveis:</span>
                <code className="bg-canvas px-1.5 py-0.5 rounded text-fg font-mono">{'{nome}'}</code>
                <code className="bg-canvas px-1.5 py-0.5 rounded text-fg font-mono">{'{vencimento}'}</code>
                <code className="bg-canvas px-1.5 py-0.5 rounded text-fg font-mono">{'{app}'}</code>
                <code className="bg-canvas px-1.5 py-0.5 rounded text-fg font-mono">{'{valor}'}</code>
                <code className="bg-canvas px-1.5 py-0.5 rounded text-fg font-mono">{'{link_renovacao}'}</code>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateEditor(false)}
                className="px-3 py-1 rounded bg-brand hover:bg-brand text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Modelo
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Navegação por Abas Principais das Tabelas */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Abas */}
          <div className="flex items-center bg-canvas border border-line rounded-[10px] p-1 overflow-x-auto scrollbar-none">
            <button
              onClick={() => { setActiveTab('pending'); setSelectedIds([]); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Faltam Renovar</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] tabular-nums font-semibold ${activeTab === 'pending' ? 'bg-tint/[0.07] text-fg' : 'bg-raised text-fg-muted'}`}>
                {categorized.pendingList.length}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab('expired'); setSelectedIds([]); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'expired'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Já Vencidos</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] tabular-nums font-semibold ${activeTab === 'expired' ? 'bg-tint/[0.07] text-fg' : 'bg-raised text-fg-muted'}`}>
                {categorized.expiredList.length}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab('renewed'); setSelectedIds([]); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'renewed'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Já Renovaram</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] tabular-nums font-semibold ${activeTab === 'renewed' ? 'bg-tint/[0.07] text-fg' : 'bg-raised text-fg-muted'}`}>
                {categorized.renewedList.length}
              </span>
            </button>

            <button
              onClick={() => { setActiveTab('all'); setSelectedIds([]); }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-tint/[0.08] text-fg'
                  : 'text-fg-muted hover:text-fg'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Todos da Carteira</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] tabular-nums font-semibold ${activeTab === 'all' ? 'bg-tint/[0.07] text-fg' : 'bg-raised text-fg-muted'}`}>
                {baseCustomers.length}
              </span>
            </button>
          </div>

          {/* Busca Textual */}
          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por usuário, nome ou app..."
              className="w-full bg-raised border border-line rounded-lg pl-8 pr-3 py-1.5 text-xs text-fg placeholder-fg-subtle outline-none focus:border-brand"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-fg-muted hover:text-fg">
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Sub-filtros específicos quando estiver na aba 'pending' */}
        {activeTab === 'pending' && (
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
            <button
              onClick={() => setPendingFilter('all')}
              className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                pendingFilter === 'all'
                  ? 'bg-brand/20 text-brand-fg border border-brand/40'
                  : 'bg-raised text-fg-muted border border-line hover:text-fg'
              }`}
            >
              Todos a Vencer ({categorized.pendingList.length})
            </button>
            <button
              onClick={() => setPendingFilter('today')}
              className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                pendingFilter === 'today'
                  ? 'bg-danger/20 text-danger border border-danger/40'
                  : 'bg-raised text-fg-muted border border-line hover:text-fg'
              }`}
            >
              Vence Hoje ({todayCount})
            </button>
            <button
              onClick={() => setPendingFilter('3days')}
              className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                pendingFilter === '3days'
                  ? 'bg-warn/20 text-warn border border-warn/40'
                  : 'bg-raised text-fg-muted border border-line hover:text-fg'
              }`}
            >
              Vence em 3 Dias ({in3dCount})
            </button>
            <button
              onClick={() => setPendingFilter('7days')}
              className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                pendingFilter === '7days'
                  ? 'bg-warn/20 text-warn border border-warn/40'
                  : 'bg-raised text-fg-muted border border-line hover:text-fg'
              }`}
            >
              Vence em 7 Dias ({in7dCount})
            </button>
          </div>
        )}
      </div>

      {/* Barra de Ações em Lote para Selecionados */}
      {selectedIds.length > 0 && (
        <div className="p-3 bg-raised border border-brand/40 rounded-[10px] flex items-center justify-between gap-3 flex-wrap animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <span className="text-xs text-fg font-medium">
              <strong className="text-brand">{selectedIds.length}</strong> cliente(s) selecionado(s)
            </span>
            <div className="h-4 w-px bg-hover" />
            <span className="text-xs text-fg-muted">
              Consumo previsto: <strong className="text-fg font-mono">{selectedCostTotal} créditos</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkRenewOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Renovar Selecionados</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 rounded-lg bg-canvas text-fg-muted hover:text-fg border border-line text-xs cursor-pointer"
            >
              Desmarcar
            </button>
          </div>
        </div>
      )}

      {/* Tabela Completa de Clientes */}
      <div className="bg-raised border border-line rounded-[10px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-panel text-fg-muted text-[11px] font-semibold uppercase tracking-wider border-b border-line">
                <th className="py-3 px-4 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={displayedCustomers.length > 0 && selectedIds.length === displayedCustomers.length}
                    onChange={toggleSelectAll}
                    className="rounded bg-canvas border-line cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">Cliente / Usuário</th>
                <th className="py-3 px-4">Aplicativo / Conexão</th>
                <th className="py-3 px-4">Vencimento</th>
                <th className="py-3 px-4">Custo Renovação</th>
                <th className="py-3 px-4">Mensalidade</th>
                <th className="py-3 px-4">WhatsApp</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/50">
              {displayedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-fg-muted">
                    <Search className="w-6 h-6 text-fg-subtle mx-auto mb-2" />
                    <span>Nenhum cliente encontrado para os critérios selecionados.</span>
                  </td>
                </tr>
              ) : (
                displayedCustomers.map(c => {
                  const isDirect = isDirectCustomer(c, profile);
                  const appName = getAppDisplayName(c);
                  const creditCost = getCreditCost(c);
                  const price = getCustomerPrice(c);
                  const isSelected = selectedIds.includes(c.id);

                  const expDate = parseExpiryDate(c);
                  const isExp = c.status === 'EXPIRED' || (expDate !== null && expDate.getTime() <= now);
                  const diffDays = expDate ? Math.round((expDate.getTime() - now) / (1000 * 60 * 60 * 24)) : null;

                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-raised/50 transition-colors ${
                        isSelected ? 'bg-raised' : ''
                      }`}
                    >
                      <td className="py-3 px-4 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(c.id)}
                          className="rounded bg-canvas border-line cursor-pointer"
                        />
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-fg font-mono">{c.username}</div>
                        {c.name && c.name !== c.username && (
                          <span className="text-[11px] text-fg-muted block truncate">{c.name}</span>
                        )}
                        {!isDirect && (
                          <span className="text-[10px] text-brand-fg bg-brand/10 px-1.5 py-0.2 rounded border border-brand/20 mt-0.5 inline-block">
                            Revenda: {c.reseller_username || c.dono || 'Sub'}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <Tv2 className="w-3.5 h-3.5 text-brand shrink-0" />
                          <span className="text-fg font-medium">{appName}</span>
                        </div>
                        {c.partnerApp?.mac && (
                          <span className="text-[10px] text-fg-subtle tabular-nums block mt-0.5">
                            MAC: {c.partnerApp.mac}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="text-fg font-medium">{c.expires_at || '-'}</div>
                        {isExp ? (
                          <span className="text-[10px] font-semibold text-danger bg-danger/15 border border-danger/30 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                            {diffDays !== null && diffDays < 0 ? `Vencido há ${Math.abs(diffDays)}d` : 'Vencido'}
                          </span>
                        ) : diffDays !== null ? (
                          diffDays <= 1 ? (
                            <span className="text-[10px] font-semibold text-danger bg-danger/20 border border-danger/40 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                              Vence hoje
                            </span>
                          ) : diffDays <= 3 ? (
                            <span className="text-[10px] font-semibold text-warn bg-warn/20 border border-warn/40 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                              Restam {diffDays} dias
                            </span>
                          ) : diffDays <= 7 ? (
                            <span className="text-[10px] font-semibold text-warn/90 bg-warn/15 border border-warn/30 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                              Restam {diffDays} dias
                            </span>
                          ) : (
                            <span className="text-[10px] text-ok bg-ok/10 border border-ok/25 px-1.5 py-0.2 rounded mt-0.5 inline-block">
                              Ativo ({diffDays}d)
                            </span>
                          )
                        ) : null}
                      </td>

                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] tabular-nums font-semibold border ${
                          creditCost === 1.0
                            ? 'bg-brand/15 text-brand-fg border-brand/30'
                            : 'bg-raised text-fg-muted border-line'
                        }`}>
                          {creditCost.toFixed(1).replace('.', ',')} cr
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {price > 0 ? (
                          <span className="tabular-nums text-ok font-semibold">
                            {price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                          </span>
                        ) : (
                          <span className="text-[11px] text-fg-subtle italic">Não fixado</span>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {c.whatsapp ? (
                          <a
                            href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-ok tabular-nums hover:underline flex items-center gap-1"
                          >
                            <Smartphone className="w-3 h-3" />
                            <span>{c.whatsapp}</span>
                          </a>
                        ) : (
                          <span className="text-fg-subtle text-[11px]">Sem WhatsApp</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Botão Cobrar WhatsApp */}
                          <button
                            type="button"
                            onClick={() => handleSendWhatsApp(c)}
                            className="px-2.5 py-1 rounded-lg bg-[#25D366]/15 hover:bg-[#25D366]/25 text-[#25D366] border border-[#25D366]/30 text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                            title="Enviar cobrança personalizada no WhatsApp"
                          >
                            <Send className="w-3 h-3" />
                            <span>Cobrar</span>
                          </button>

                          {/* Botão Renovar 1 Mês */}
                          <button
                            type="button"
                            onClick={() => setSingleRenewTarget(c)}
                            className="px-2.5 py-1 rounded-lg bg-brand hover:bg-brand text-white text-[11px] font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                            title={`Renovar este cliente (Debita ${creditCost} crédito)`}
                          >
                            <CalendarPlus className="w-3 h-3" />
                            <span>Renovar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Renovação Individual */}
      {singleRenewTarget && (
        <RenewModal
          customer={singleRenewTarget}
          onClose={() => setSingleRenewTarget(null)}
        />
      )}

      {/* Modal de Renovação em Massa */}
      <BulkRenewModal
        isOpen={bulkRenewOpen}
        selectedCustomers={selectedCustomersForRenew}
        onClose={() => setBulkRenewOpen(false)}
        onComplete={() => {
          setSelectedIds([]);
          refreshLiveData();
        }}
      />
    </div>
  );
};
