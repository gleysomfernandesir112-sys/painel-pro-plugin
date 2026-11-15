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
    <div className="space-y-4 text-[#9aa8bc] text-xs font-sans select-none">
      {/* Subtle Top Info Bar */}
      <div className="bg-[#111319] border border-[#1a1f29] px-3.5 py-2 rounded-xl flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#3b82f6]/15 text-[#3b82f6] border border-[#3b82f6]/30 shrink-0 uppercase">PAINEL</span>
          <span className="text-[#9aa8bc] truncate text-[11px]">Sincronização em tempo real</span>
        </div>
        <button
          onClick={() => refreshLiveData()}
          disabled={isLoadingLive}
          className="text-[#3b82f6] hover:text-[#3b82f6]/80 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors disabled:opacity-50"
        >
          <RotateCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Atualizar Dados</span>
        </button>
      </div>

      {/* Main Top Controls: Period Buttons & Toggle Clientes/Revendas */}
      <div className="space-y-2 pt-0.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Period selection */}
          <div className="flex items-center gap-1 bg-[#0b0d10] p-1 rounded-xl border border-[#1a1f29] overflow-x-auto scrollbar-none w-full lg:w-auto shrink-0">
            <button
              onClick={() => setPeriod('mes_atual')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'mes_atual' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
              }`}
            >
              Mês atual
            </button>
            <button
              onClick={() => setPeriod('ultimos_30')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'ultimos_30' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
              }`}
            >
              Últimos 30 dias
            </button>
            <button
              onClick={() => setPeriod('mes_passado')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all cursor-pointer ${
                period === 'mes_passado' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
              }`}
            >
              Mês passado
            </button>
            <button
              onClick={() => setPeriod('personalizado')}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                period === 'personalizado' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Personalizado</span>
            </button>
          </div>

          {/* View Type Toggle (Clientes / Revendas) */}
          <div className="flex items-center justify-between lg:justify-end gap-2.5 w-full lg:w-auto">
            <span className="text-[11px] text-[#6b7280] hidden sm:inline-block truncate">
              {periodRange.label}
            </span>
            <div className="flex items-center gap-1 bg-[#0b0d10] p-1 rounded-xl border border-[#1a1f29] w-full sm:w-auto shrink-0">
              <button
                onClick={() => setViewType('clientes')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg font-medium text-xs transition-all text-center cursor-pointer ${
                  viewType === 'clientes' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
                }`}
              >
                Clientes ({totalClients})
              </button>
              <button
                onClick={() => setViewType('revendas')}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg font-medium text-xs transition-all text-center cursor-pointer ${
                  viewType === 'revendas' ? 'bg-[#3b82f6] text-white shadow-xs font-semibold' : 'text-[#9aa8bc] hover:text-white'
                }`}
              >
                Revendas ({totalSubresellers})
              </button>
            </div>
          </div>
        </div>

        {/* Date Inputs when 'personalizado' is active */}
        {period === 'personalizado' && (
          <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-lg p-2.5 flex flex-wrap items-center gap-3 text-xs">
            <span className="text-white font-medium flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#3b82f6]" />
              <span>Filtrar datas:</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[#6b7280]">De:</span>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="bg-[#14181f] border border-[#243041] rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-[#3b82f6]"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[#6b7280]">Até:</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="bg-[#14181f] border border-[#243041] rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-[#3b82f6]"
              />
            </div>
            {(customStartDate || customEndDate) && (
              <button
                onClick={() => {
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className="text-[#9aa8bc] hover:text-[#3b82f6] underline text-[11px] cursor-pointer"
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
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-4 transition-all hover:border-[#374151]">
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="font-medium">Clientes ativos</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{activeClients}</div>
          <div className="text-[11px] text-[#6b7280] mt-1 flex items-center justify-between">
            <span>{directActive} diretos</span>
            <span>{resellerClientsActive} revendas</span>
          </div>
        </div>

        {/* 2. Total de Clientes */}
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-4 transition-all hover:border-[#374151]">
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="font-medium">Total de clientes</span>
            <RotateCw onClick={() => refreshLiveData()} className="w-3.5 h-3.5 text-[#6b7280] cursor-pointer hover:text-white transition-colors" />
          </div>
          <div className="text-2xl font-bold text-white mt-1.5">{totalClients}</div>
          <div className="text-[11px] text-[#6b7280] mt-1 flex items-center justify-between">
            <span>{directTotal} na carteira</span>
            <span>{trialClients} em teste</span>
          </div>
        </div>

        {/* 3. Vencidos / A Renovar */}
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-4 transition-all hover:border-[#374151]">
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="font-medium">Vencidos / A renovar</span>
            <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">Atenção</span>
          </div>
          <div className="text-2xl font-bold text-amber-400 mt-1.5">{expiredClients}</div>
          <div className="text-[11px] text-[#6b7280] mt-1 flex items-center justify-between">
            <span>{directExpiringSoon.length} diretos próximos</span>
            <Link to="/customers/renewal-assistant" className="text-blue-400 hover:underline">Cobrar &rarr;</Link>
          </div>
        </div>

        {/* 4. Créditos / Receita */}
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-4 transition-all hover:border-[#374151]">
          <div className="flex items-center justify-between text-xs text-[#9ca3af]">
            <span className="font-medium">Saldo de créditos</span>
            <Link to="/notices" className="text-emerald-400 hover:underline text-[10px] font-semibold">+ Recarregar</Link>
          </div>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-1.5">
            {isUnlimited ? '∞ Ilimitado' : `${profile?.credits || 0} cr`}
          </div>
          <div className="text-[11px] text-[#6b7280] mt-1 flex items-center justify-between">
            <span>Receita: R$ {directMrrFormatted}</span>
            <button onClick={() => setFinancialSummaryOpen(true)} className="text-blue-400 hover:underline cursor-pointer">Extrato</button>
          </div>
        </div>
      </div>

      {/* Bottom Section: Gráfico de Crescimento & Assistente de Renovação */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Crescimento & Histórico */}
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-[#9ca3af] uppercase tracking-wider block">CRESCIMENTO DA BASE</span>
              <span className="text-white font-bold text-sm block mt-0.5">{totalClients} clientes cadastrados</span>
            </div>
            <span className="text-xs text-emerald-400 font-semibold">{retentionRate}% ativos</span>
          </div>

          {/* Clean Minimalist Vector Graph */}
          <div className="h-32 flex items-end pt-2 relative">
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-10">
              <div className="border-b border-[#374151] w-full" />
              <div className="border-b border-[#374151] w-full" />
              <div className="border-b border-[#374151] w-full" />
            </div>
            <svg className="w-full h-full overflow-visible relative z-10" viewBox="0 0 300 80" preserveAspectRatio="none">
              <path
                d="M0,75 L40,72 L80,68 L120,55 L160,20 L200,45 L240,40 L300,28 L300,80 L0,80 Z"
                fill="rgba(59, 130, 246, 0.08)"
              />
              <path
                d="M0,75 L40,72 L80,68 L120,55 L160,20 L200,45 L240,40 L300,28"
                fill="none"
                stroke="#3b82f6"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="160" cy="20" r="3.5" fill="#3b82f6" stroke="#111827" strokeWidth="2" />
              <circle cx="300" cy="28" r="3.5" fill="#10b981" stroke="#111827" strokeWidth="2" />
            </svg>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#6b7280] pt-1 border-t border-[#1f2937]">
            <span>Servidor: <strong className="text-gray-300 font-mono font-medium">{getResolvedDnsDomain()}</strong></span>
            <span className="text-emerald-400 font-mono">100% online</span>
          </div>
        </div>

        {/* Assistente de Renovação & Ações Rápidas */}
        <div className="bg-[#111827] border border-[#1f2937] rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold text-[#9ca3af] uppercase tracking-wider">ASSISTENTE DE RENOVAÇÃO</span>
              <Link to="/customers/renewal-assistant" className="text-xs text-blue-400 hover:underline font-semibold">
                Abrir Módulo &rarr;
              </Link>
            </div>

            <div className="p-3.5 bg-[#0b0f19] rounded-xl border border-[#1f2937] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-white font-bold text-xs">{directExpiringSoon.length} Clientes Diretos a Renovar</span>
                <span className="text-xs text-emerald-400 font-bold">R$ {expiringAmountFormatted}</span>
              </div>
              <p className="text-[11px] text-[#6b7280] leading-relaxed">
                Envie lembretes automáticos com dados de PIX e renovação em 1 clique pelo WhatsApp.
              </p>
              <div className="pt-1">
                <Link
                  to="/customers/renewal-assistant?scope=DIRECT"
                  className="w-full py-2.5 px-3 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-black font-bold text-xs transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <span>Cobrar Clientes no WhatsApp</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-[#1f2937]">
            <Link
              to="/customers"
              className="flex-1 py-2 px-3 rounded-lg bg-[#1f2937] hover:bg-[#374151] text-white text-xs font-semibold text-center transition-all cursor-pointer"
            >
              Ver Lista de Clientes
            </Link>
            <Link
              to="/customers/add"
              style={{ backgroundColor: brand.primaryColor || '#3b82f6' }}
              className="flex-1 py-2 px-3 rounded-lg text-white text-xs font-bold text-center transition-all shadow-md cursor-pointer"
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
