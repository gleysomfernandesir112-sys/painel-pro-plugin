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
      <div className="bg-panel border border-line rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-raised">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-ok/15 flex items-center justify-center text-ok border border-ok/30">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-fg font-semibold text-sm tracking-wide">
                Extrato Financeiro & Gestão de Receita
              </h3>
              <p className="text-[11px] text-fg-subtle">
                Previsão de faturamento mensal dos clientes diretos e revendas
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-fg-muted hover:text-fg hover:bg-hover">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-4 rounded-xl bg-raised border border-line">
              <span className="text-[11px] text-fg-muted uppercase font-semibold">Receita Mensal (MRR)</span>
              <div className="text-2xl font-semibold text-ok mt-1 tabular-nums">
                R$ {directActiveMRR.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-fg-subtle mt-0.5 block">{directActive} clientes diretos ativos</span>
            </div>

            <div className="p-4 rounded-xl bg-raised border border-line">
              <span className="text-[11px] text-fg-muted uppercase font-semibold">Ticket Médio</span>
              <div className="text-2xl font-semibold text-fg mt-1 tabular-nums">
                R$ {directTicketMedio.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-fg-subtle mt-0.5 block">Por cliente ativo</span>
            </div>

            <div className="p-4 rounded-xl bg-raised border border-line">
              <span className="text-[11px] text-fg-muted uppercase font-semibold">A Renovar Próximos 5 Dias</span>
              <div className="text-2xl font-semibold text-warn mt-1 tabular-nums">
                R$ {directExpiringAmount.toFixed(2).replace('.', ',')}
              </div>
              <span className="text-[10px] text-fg-subtle mt-0.5 block">{directExpiringSoon.length} assinaturas</span>
            </div>
          </div>

          {/* Search & Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-1.5 bg-canvas p-1 rounded-xl border border-line">
              <button
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'all' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                Todos ({directTotal})
              </button>
              <button
                onClick={() => setActiveTab('with_price')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'with_price' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                Com Preço ({directWithPriceCount})
              </button>
              <button
                onClick={() => setActiveTab('expiring')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  activeTab === 'expiring' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
                }`}
              >
                Vencendo ({directExpiringSoon.length})
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar cliente..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-canvas border border-line text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-brand"
              />
            </div>
          </div>

          {/* Table */}
          <div className="border border-line rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-raised text-fg-subtle uppercase text-[10px] tracking-wider border-b border-line">
                <tr>
                  <th className="px-4 py-2.5">Cliente</th>
                  <th className="px-4 py-2.5">Usuário</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Vencimento</th>
                  <th className="px-4 py-2.5 text-right">Valor Mensal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-fg-subtle">
                      Nenhum cliente encontrado.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const price = getCustomerPrice(c);
                    return (
                      <tr key={c.id} className="hover:bg-raised transition-colors">
                        <td className="px-4 py-2.5 font-medium text-fg">{c.name || c.username}</td>
                        <td className="px-4 py-2.5 tabular-nums text-brand">{c.username}</td>
                        <td className="px-4 py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            c.status === 'ACTIVE'
                              ? 'bg-ok/15 text-ok'
                              : c.status === 'TRIAL'
                              ? 'bg-brand/15 text-brand'
                              : 'bg-danger/15 text-danger'
                          }`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-fg-muted">
                          {c.expires_at ? new Date(c.expires_at).toLocaleDateString('pt-BR') : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-ok">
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
