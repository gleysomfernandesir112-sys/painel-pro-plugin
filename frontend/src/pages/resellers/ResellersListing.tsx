import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Network, Plus, Search, Coins, RefreshCw } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const ResellersListing: React.FC = () => {
  const { resellers, refreshLiveData, isLoadingLive } = useSigmaStore();
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return resellers;
    return resellers.filter(
      (r) =>
        (r.name || '').toLowerCase().includes(q) ||
        r.username.toLowerCase().includes(q) ||
        (r.email || '').toLowerCase().includes(q)
    );
  }, [resellers, search]);

  return (
    <div className="space-y-4 text-[#9aa8bc] font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
            <Network className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Revendedores</h1>
            <p className="text-xs text-[#6b7280]">{filtered.length} revendedor(es) listado(s)</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => refreshLiveData()}
            disabled={isLoadingLive}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs font-semibold text-white hover:border-[#334155]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin text-[#009EF7]' : ''}`} />
            Atualizar
          </button>
          <Link
            to="/resellers/add"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Revendedor
          </Link>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar revendedor..."
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#111319] border border-[#1E202B] text-xs text-white focus:outline-none focus:border-[#009EF7]"
        />
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E202B] text-[#6b7280] uppercase text-[10px] tracking-wider">
                <th className="px-5 py-3">Nome</th>
                <th className="px-5 py-3">Usuário / E-mail</th>
                <th className="px-5 py-3">Saldo</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E202B]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-10 text-center text-[#6b7280]">
                    Nenhum revendedor encontrado.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-[#151720]">
                    <td className="px-5 py-3 font-medium text-white">{r.name || r.username}</td>
                    <td className="px-5 py-3 font-mono text-[#009EF7]">{r.email || r.username}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                        <Coins className="w-3.5 h-3.5" />
                        {r.creditos_ilimitados ? 'Ilimitado' : `${Number(r.credits || 0).toFixed(2)} créd.`}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.status === 'ACTIVE'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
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
