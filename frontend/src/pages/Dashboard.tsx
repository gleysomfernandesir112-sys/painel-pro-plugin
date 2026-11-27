import React, { useState } from 'react';
import { RotateCw, Calendar } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSigmaStore } from '../store/SigmaStore';
import { useBrandConfig } from '../config/appConfig';
import { getResolvedDnsDomain } from '../utils/dns';
import { QuickTestModal } from '../components/modals/QuickTestModal';
import { FinancialSummaryModal } from '../components/modals/FinancialSummaryModal';
import { 
  calculateCustomerMetrics, 
  isDirectReseller, 
  DashboardPeriod, 
  getPeriodDateRange, 
  filterCustomersByPeriod, 
  filterResellersByPeriod 
} from '../utils/customerMetrics';

export const Dashboard: React.FC = () => {
  const brand = useBrandConfig();
  const { profile, customers, resellers, refreshLiveData, isLoadingLive, calculateResellerInvoice } = useSigmaStore();
  const [period, setPeriod] = useState<DashboardPeriod>('mes_atual');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [viewType, setViewType] = useState<'clientes' | 'revendas'>('clientes');
  const [quickTestOpen, setQuickTestOpen] = useState(false);
  const [financialSummaryOpen, setFinancialSummaryOpen] = useState(false);

  // Intervalo e filtragem ativa por período
  const periodRange = getPeriodDateRange(period, customStartDate, customEndDate);
  const filteredCustomers = filterCustomersByPeriod(customers, periodRange);
  const filteredResellers = filterResellersByPeriod(resellers, periodRange);

  // Consolidação de métricas
  const metrics = calculateCustomerMetrics(filteredCustomers, filteredResellers, profile);

  const {
    totalClients,
    activeClients,
    expiredClients,
    trialClients,
    retentionRate,
    directTotal,
    directActive,
    directActiveMRR,
    directExpiringSoon,
    directExpiringAmount,
    resellerClientsActive,
    totalSubresellers
  } = metrics;

  const directMrrFormatted = directActiveMRR.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const expiringAmountFormatted = directExpiringAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

  const directResellers = filteredResellers.filter(r => isDirectReseller(r, profile));
  const resellerInvoicesRevenue = directResellers.reduce((acc, r) => acc + (calculateResellerInvoice ? calculateResellerInvoice(r.username).total_amount : 0), 0);

  const isUnlimited = profile?.unlimited_credits || profile?.creditos_ilimitados || profile?.credits === 'ilimitado' || profile?.role === 'admin' || profile?.username === 'Andre2056';

  return (
    <div className="space-y-4 text-fg-muted text-xs font-sans select-none">
      {/* Subtle Top Info Bar */}
      <div className="bg-panel border border-line px-3.5 py-2 rounded-xl flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand/15 text-brand border border-brand/30 shrink-0 uppercase">PAINEL</span>
          <span className="text-fg-muted truncate text-[11px]">Sincronização em tempo real</span>
        </div>
        <button
          onClick={() => refreshLiveData()}
          disabled={isLoadingLive}
          className="text-brand hover:text-brand/80 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors disabled:opacity-50"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Atualizar Dados</span>
        </button>
      </div>

      {/* Main Top Controls: Period Buttons & Toggle Clientes/Revendas */}
      <div className="space-y-2 pt-0.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Period selection */}
          <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line overflow-x-auto scrollbar-none w-full lg:w-auto shrink-0">
            <button
              onClick={() => setPeriod('mes_atual')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'mes_atual' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Mês atual
            </button>
            <button
              onClick={() => setPeriod('ultimos_30')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'ultimos_30' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Últimos 30 dias
            </button>
            <button
              onClick={() => setPeriod('mes_passado')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'mes_passado' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
              }`}
            >
              Mês passado
            </button>
            <button
              onClick={() => setPeriod('personalizado')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                period === 'personalizado' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Personalizado</span>
            </button>
          </div>

          {/* View Type Toggle (Clientes / Revendas) */}
          <div className="flex items-center justify-between lg:justify-end gap-2.5 w-full lg:w-auto">
            <span className="text-[11px] text-fg-subtle hidden sm:inline-block truncate">
              {periodRange.label}
            </span>
            <div className="flex items-center gap-1 bg-canvas p-1 rounded-xl border border-line w-full sm:w-auto shrink-0">
              <button
                onClick={() => setViewType('clientes')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg font-medium text-xs transition-all text-center cursor-pointer ${
                  viewType === 'clientes' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
                }`}
              >
                Clientes ({totalClients})
              </button>
              <button
                onClick={() => setViewType('revendas')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg font-medium text-xs transition-all text-center cursor-pointer ${
                  viewType === 'revendas' ? 'bg-tint/[0.08] text-fg font-semibold' : 'text-fg-muted hover:text-fg'
                }`}
              >
                Revendas ({totalSubresellers})
              </button>
            </div>
          </div>
        </div>

        {/* Date Inputs when 'personalizado' is active */}
        {period === 'personalizado' && (
          <div className="bg-canvas border border-line rounded-lg p-2.5 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-fg font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-brand" />
              <span>Filtrar datas:</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-fg-subtle">De:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-raised border border-line rounded px-2 py-1 text-fg text-xs focus:outline-none focus:border-brand"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-fg-subtle">Até:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-raised border border-line rounded px-2 py-1 text-fg text-xs focus:outline-none focus:border-brand"
              />
            </div>
            {(customStartDate || customEndDate) && (
              <button
                onClick={() => {
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className="text-fg-muted hover:text-brand underline text-[11px] cursor-pointer"
              >
                Limpar datas
              </button>
            )}
          </div>
        )}
      </div>

      {/* 4 KPIs Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Clientes Ativos */}
        <div className="bg-raised border border-line rounded-xl p-4 transition-all hover:border-line-strong">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">Clientes ativos</span>
            <span className="w-2 h-2 rounded-full bg-ok" />
          </div>
          <div className="text-2xl font-semibold text-fg mt-1.5">{activeClients}</div>
          <div className="text-[11px] text-fg-subtle mt-1 flex items-center justify-between">
            <span>{directActive} diretos</span>
            <span>{resellerClientsActive} revendas</span>
          </div>
        </div>

        {/* 2. Total de Clientes */}
        <div className="bg-raised border border-line rounded-xl p-4 transition-all hover:border-line-strong">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">Total de clientes</span>
            <RotateCw onClick={() => refreshLiveData()} className="w-3.5 h-3.5 text-fg-subtle cursor-pointer hover:text-fg transition-colors" />
          </div>
          <div className="text-2xl font-semibold text-fg mt-1.5">{totalClients}</div>
          <div className="text-[11px] text-fg-subtle mt-1 flex items-center justify-between">
            <span>{directTotal} na carteira</span>
            <span>{trialClients} em teste</span>
          </div>
        </div>

        {/* 3. Vencidos / A Renovar */}
        <div className="bg-raised border border-line rounded-xl p-4 transition-all hover:border-line-strong">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">Vencidos / A renovar</span>
            <span className="w-2 h-2 rounded-full bg-warn" aria-label="Atenção" />
          </div>
          <div className="text-2xl font-semibold text-fg tabular-nums mt-1.5">{expiredClients}</div>
          <div className="text-[11px] text-fg-subtle mt-1 flex items-center justify-between">
            <span>{directExpiringSoon.length} diretos próximos</span>
            <Link to="/customers/renewal-assistant" className="text-brand hover:underline">Cobrar &rarr;</Link>
          </div>
        </div>

        {/* 4. Créditos / Receita */}
        <div className="bg-raised border border-line rounded-xl p-4 transition-all hover:border-line-strong">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">Saldo de créditos</span>
            <Link to="/notices" className="text-fg-muted hover:text-fg text-[11px] font-medium">Recarregar</Link>
          </div>
          <div className="text-2xl font-semibold text-fg tabular-nums mt-1.5">
            {isUnlimited ? <>∞ <span className="text-base font-medium text-fg-muted">ilimitado</span></> : `${profile?.credits || 0} cr`}
          </div>
          <div className="text-[11px] text-fg-subtle mt-1 flex items-center justify-between">
            <span>Receita: R$ {directMrrFormatted}</span>
            <button onClick={() => setFinancialSummaryOpen(true)} className="text-brand hover:underline cursor-pointer">Extrato</button>
          </div>
        </div>
      </div>

      {/* Bottom Section: Gráfico de Crescimento & Assistente de Renovação */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Crescimento & Histórico */}
        <div className="bg-raised border border-line rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider block">CRESCIMENTO DA BASE</span>
              <span className="text-fg font-semibold text-sm block mt-0.5">{totalClients} clientes cadastrados</span>
            </div>
            <span className="text-xs text-fg-muted font-medium tabular-nums">{retentionRate}% ativos</span>
          </div>

          {/* Clean Minimalist Vector Graph */}
          <div className="h-32 flex items-end pt-2 relative">
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-10">
              <div className="border-b border-line-strong w-full" />
              <div className="border-b border-line-strong w-full" />
              <div className="border-b border-line-strong w-full" />
            </div>
            <svg className="w-full h-full overflow-visible relative z-10" viewBox="0 0 300 80" preserveAspectRatio="none">
              <path
                d="M0,75 L40,72 L80,68 L120,55 L160,20 L200,45 L240,40 L300,28 L300,80 L0,80 Z"
                fill="var(--ui-brand)" fillOpacity="0.08"
              />
              <path
                d="M0,75 L40,72 L80,68 L120,55 L160,20 L200,45 L240,40 L300,28"
                fill="none"
                stroke="var(--ui-brand)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="160" cy="20" r="3.5" fill="var(--ui-brand)" stroke="var(--ui-raised)" strokeWidth="2" />
              <circle cx="300" cy="28" r="3.5" fill="var(--ui-brand)" stroke="var(--ui-raised)" strokeWidth="2" />
            </svg>
          </div>
          <div className="flex items-center justify-between text-[11px] text-fg-subtle pt-1 border-t border-line">
            <span>Servidor: <strong className="text-fg font-mono font-medium">{getResolvedDnsDomain()}</strong></span>
            <span className="flex items-center gap-1.5 text-fg-muted"><span className="w-1.5 h-1.5 rounded-full bg-ok" />100% online</span>
          </div>
        </div>

        {/* Assistente de Renovação & Ações Rápidas */}
        <div className="bg-raised border border-line rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold text-fg-muted uppercase tracking-wider">ASSISTENTE DE RENOVAÇÃO</span>
              <Link to="/customers/renewal-assistant" className="text-xs text-brand hover:underline font-semibold">
                Abrir Módulo &rarr;
              </Link>
            </div>

            <div className="p-3.5 bg-canvas rounded-xl border border-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-fg font-semibold text-xs">{directExpiringSoon.length} Clientes Diretos a Renovar</span>
                <span className="text-xs text-fg font-medium tabular-nums">R$ {expiringAmountFormatted}</span>
              </div>
              <p className="text-[11px] text-fg-subtle leading-relaxed">
                Envie lembretes automáticos com dados de PIX e renovação em 1 clique pelo WhatsApp.
              </p>
              <div className="pt-1">
                <Link
                  to="/customers/renewal-assistant?scope=DIRECT"
                  className="w-full h-9 px-3 rounded-lg border border-line-strong bg-hover hover:bg-tint/[0.08] text-fg font-medium text-xs transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Cobrar Clientes no WhatsApp</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-line">
            <Link
              to="/customers"
              className="flex-1 h-9 leading-9 px-3 rounded-lg border border-line bg-transparent hover:bg-hover text-fg text-xs font-medium text-center transition-colors cursor-pointer"
            >
              Ver Lista de Clientes
            </Link>
            <Link
              to="/customers/add"
              className="flex-1 h-9 leading-9 px-3 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-medium text-center transition-colors cursor-pointer"
            >
              + Adicionar Cliente
            </Link>
          </div>
        </div>
      </div>

      <QuickTestModal isOpen={quickTestOpen} onClose={() => setQuickTestOpen(false)} />
      <FinancialSummaryModal
        isOpen={financialSummaryOpen}
        onClose={() => setFinancialSummaryOpen(false)}
        metrics={metrics}
        resellers={resellers}
        profile={profile}
        resellerInvoicesRevenue={resellerInvoicesRevenue}
      />
    </div>
  );
};
