import React, { useState } from 'react';
import { X, Search, DollarSign, Wallet, ArrowUpRight, Clock, ShieldCheck, AlertCircle, CheckCircle2, Users, Receipt } from 'lucide-react';
import { Customer, Reseller, UserProfile } from '../../types';
import { ConsolidatedCustomerMetrics, getCustomerPrice, parseExpiryDate } from '../../utils/customerMetrics';

interface FinancialSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  metrics: ConsolidatedCustomerMetrics;
  resellers: Reseller[];
  profile: UserProfile | null;
  resellerInvoicesRevenue: number;
}

export const FinancialSummaryModal: React.FC<FinancialSummaryModalProps> = ({
  isOpen,
  onClose,
  metrics,
  resellers,
  profile,
  resellerInvoicesRevenue
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'with_price' | 'no_price' | 'expiring'>('all');

  if (!isOpen) return null;

  const {
    directTotal,
    directActive,
    directExpired,
    directTrials,
    directCustomers,
    directActiveMRR,
    directTicketMedio,
    directWithPriceCount,
    directWithoutPriceCount,
    directExpiringSoon,
    directExpiringAmount
  } = metrics;

  const totalMonthlyRevenue = directActiveMRR + resellerInvoicesRevenue;

  const filteredCustomers = (directCustomers || []).filter(c => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = (c.name || '').toLowerCase().includes(q) || c.username.toLowerCase().includes(q);
    if (!matchesSearch) return false;

    const price = getCustomerPrice(c);
    if (activeTab === 'with_price') return price > 0;
    if (activeTab === 'no_price') return price <= 0;
    if (activeTab === 'expiring') {
      const exp = parseExpiryDate(c.expires_at || c.vencimento);
      if (!exp) return false;
      const now = new Date();
      const diff = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return diff >= 0 && diff <= 5;
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 md:p-6 animate-fade-in select-none">
      <div className="bg-[#111217] border border-[#232634] rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E202B] bg-[#161722]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-400 border border-emerald-500/30">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm tracking-wide">
                Extrato Financeiro & Gestão de Receita
              </h3>
              <p className="text-[11px] text-[#6b7a90]">
                Previsão de faturamento mensal dos clientes diretos e revendas
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-[#9aa8bc] hover:text-white hover:bg-[#1F212D]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-[#161822] border border-[#232634]">
              <span className="text-[11px] text-[#92929F] uppercase font-semibold">Receita Mensal (MRR)</span>
              <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
                R$ {directActiveMRR.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-[#6b7a90] mt-0.5 block">{directActive} clientes diretos ativos</span>
            </div>

            <div className="p-4 rounded-xl bg-[#161822] border border-[#232634]">
              <span className="text-[11px] text-[#92929F] uppercase font-semibold">Ticket Médio</span>
              <div className="text-2xl font-bold text-white mt-1 font-mono">
                R$ {directTicketMedio.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-[#6b7a90] mt-0.5 block">Por cliente ativo</span>
            </div>

            <div className="p-4 rounded-xl bg-[#161822] border border-[#232634]">
              <span className="text-[11px] text-[#92929F] uppercase font-semibold">A Renovar Próximos 5 Dias</span>
              <div className="text-2xl font-bold text-amber-400 mt-1 font-mono">
                R$ {directExpiringAmount.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-[#6b7a90] mt-0.5 block">{directExpiringSoon.length} assinaturas</span>
            </div>
          </div>

          {/* Search & Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 bg-[#0b0d10] p-1 rounded-xl border border-[#1a1f29]">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'all' ? 'bg-[#3b82f6] text-white' : 'text-[#92929F] hover:text-white'
                }`}
              >
                Todos ({directTotal})
              </button>
              <button
                onClick={() => setActiveTab('with_price')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'with_price' ? 'bg-[#3b82f6] text-white' : 'text-[#92929F] hover:text-white'
                }`}
              >
                Com Preço ({directWithPriceCount})
              </button>
              <button
                onClick={() => setActiveTab('expiring')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'expiring' ? 'bg-[#3b82f6] text-white' : 'text-[#92929F] hover:text-white'
                }`}
              >
                Vencendo ({directExpiringSoon.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar cliente..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0b0d10] border border-[#243041] text-xs text-white placeholder-[#6b7280] focus:outline-none focus:border-[#3b82f6]"
              />
            </div>
          </div>

          {/* Table */}
          <div className="border border-[#232634] rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#161822] text-[#6b7a90] uppercase text-[10px] tracking-wider border-b border-[#232634]">
                <tr>
                  <th className="px-4 py-2.5">Cliente</th>
                  <th className="px-4 py-2.5">Usuário</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Vencimento</th>
                  <th className="px-4 py-2.5 text-right">Valor Mensal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232634]">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#6b7280]">
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const price = getCustomerPrice(c);
                    return (
                      <tr key={c.id} className="hover:bg-[#161822] transition-colors">
                        <td className="px-4 py-2.5 font-medium text-white">{c.name || c.username}</td>
                        <td className="px-4 py-2.5 font-mono text-[#38bdf8]">{c.username}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : c.status === 'TRIAL'
                              ? 'bg-blue-500/15 text-blue-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-[#92929F]">
                          {c.expires_at ? new Date(c.expires_at).toLocaleDateString('pt-BR') : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-400">
                          R$ {price.toFixed(2).replace('.', ',')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
