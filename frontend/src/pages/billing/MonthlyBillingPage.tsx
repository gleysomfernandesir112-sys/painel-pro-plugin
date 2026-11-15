import React, { useMemo, useState } from 'react';
import { Receipt, Users, CheckCircle2, AlertTriangle, DollarSign } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const MonthlyBillingPage: React.FC = () => {
  const { customers, packages } = useSigmaStore();
  const [ticketPrice, setTicketPrice] = useState<string>(() => localStorage.getItem('ssmedia_pro_ticket') || '35');

  const summary = useMemo(() => {
    const active = customers.filter((c) => c.status === 'ACTIVE').length;
    const expired = customers.filter((c) => c.status === 'EXPIRED').length;
    const price = Number(ticketPrice) || 0;
    const estimatedMrr = active * price;
    const lostMrr = expired * price;
    return { active, expired, price, estimatedMrr, lostMrr };
  }, [customers, ticketPrice]);

  const handlePriceChange = (val: string) => {
    setTicketPrice(val);
    localStorage.setItem('ssmedia_pro_ticket', val);
  };

  return (
    <div className="space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Resumo Financeiro Mensal</h1>
            <p className="text-xs text-[#6b7280]">Projeção de faturamento com base nas linhas ativas.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="text-[#92929F]">Ticket Médio (R$):</label>
          <input
            type="number"
            min="0"
            step="1"
            value={ticketPrice}
            onChange={(e) => handlePriceChange(e.target.value)}
            className="w-24 px-3 py-1.5 rounded-xl bg-[#161822] border border-[#232634] text-white font-semibold"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Receita Estimada (MRR)</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">
            R$ {summary.estimatedMrr.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Clientes Ativos</span>
            <CheckCircle2 className="w-4 h-4 text-[#009EF7]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{summary.active}</div>
        </div>

        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Potencial em Vencidos</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-400">
            R$ {summary.lostMrr.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Pacotes Ativos</span>
            <Users className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{packages.length}</div>
        </div>
      </div>
    </div>
  );
};
