import React from 'react';
import { Trash2 } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const CustomersDeleted: React.FC = () => {
  const { deletedCustomers } = useSigmaStore();

  return (
    <div className="space-y-4 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
          <Trash2 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Histórico de Linhas Excluídas</h1>
          <p className="text-xs text-[#6b7280]">Registro local de linhas removidas através da Suite Painel PRO.</p>
        </div>
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E202B] text-[#6b7280] uppercase text-[10px] tracking-wider">
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Usuário</th>
                <th className="px-5 py-3">Motivo</th>
                <th className="px-5 py-3">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E202B]">
              {deletedCustomers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-[#6b7280]">
                    Nenhuma exclusão registrada neste navegador.
                  </td>
                </tr>
              ) : (
                deletedCustomers.map((d, idx) => (
                  <tr key={`${d.id}-${idx}`} className="hover:bg-[#151720]">
                    <td className="px-5 py-3 font-medium text-white">{d.name}</td>
                    <td className="px-5 py-3 font-mono text-[#009EF7]">{d.username}</td>
                    <td className="px-5 py-3">{d.reason}</td>
                    <td className="px-5 py-3">{new Date(d.deletedAt).toLocaleString('pt-BR')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
