import React, { useMemo, useState } from 'react';
import { CalendarClock, Calendar, AlertTriangle, Clock } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { Customer } from '../../types';
import { RenewModal } from '../../components/modals/RenewModal';

export const RenewalAssistant: React.FC = () => {
  const { customers, renewCustomer } = useSigmaStore();
  const [renewTarget, setRenewTarget] = useState<Customer | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const items = useMemo(() => {
    const now = Date.now();
    const limit = now + 7 * 86400 * 1000;
    return customers
      .filter((c) => new Date(c.expires_at).getTime() <= limit)
      .sort((a, b) => new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime());
  }, [customers]);

  const quickRenew30 = async (c: Customer) => {
    setBusyId(c.id);
    await renewCustomer(c.id, 1, 30);
    setBusyId(null);
  };

  return (
    <div className="space-y-4 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
          <CalendarClock className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Assistente de Renovações</h1>
          <p className="text-xs text-[#6b7280]">
            Linhas vencidas ou com vencimento nos próximos 7 dias ({items.length}).
          </p>
        </div>
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E202B] text-[#6b7280] uppercase text-[10px] tracking-wider">
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Usuário</th>
                <th className="px-5 py-3">Situação</th>
                <th className="px-5 py-3">Vencimento</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E202B]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#6b7280]">
                    Nenhuma linha vencida ou próxima do vencimento.
                  </td>
                </tr>
              ) : (
                items.map((c) => {
                  const expired = new Date(c.expires_at).getTime() < Date.now();
                  return (
                    <tr key={c.id} className="hover:bg-[#151720]">
                      <td className="px-5 py-3 font-medium text-white">{c.name || c.username}</td>
                      <td className="px-5 py-3 font-mono text-[#009EF7]">{c.username}</td>
                      <td className="px-5 py-3">
                        {expired ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                            <AlertTriangle className="w-3 h-3" />
                            Vencido
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                            <Clock className="w-3 h-3" />
                            A vencer
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {new Date(c.expires_at).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-5 py-3 text-right space-x-2">
                        <button
                          onClick={() => quickRenew30(c)}
                          disabled={busyId === c.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          +30 dias
                        </button>
                        <button
                          onClick={() => setRenewTarget(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#009EF7]/15 border border-[#009EF7]/30 text-[#009EF7] hover:bg-[#009EF7]/25"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Outro prazo
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <RenewModal
        isOpen={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        customer={renewTarget}
      />
    </div>
  );
};
