import React, { useMemo, useState } from 'react';
import { Activity, RefreshCw, Search, Tv } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { PlaylistModal } from '../../components/modals/PlaylistModal';
import { Customer } from '../../types';

export const LiveConnections: React.FC = () => {
  const { customers, refreshLiveData, isLoadingLive } = useSigmaStore();
  const [search, setSearch] = useState('');
  const [playlistTarget, setPlaylistTarget] = useState<Customer | null>(null);

  const activeLines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (c.status !== 'ACTIVE' && c.status !== 'TRIAL') return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
      );
    });
  }, [customers, search]);

  return (
    <div className="space-y-4 text-[#9aa8bc] font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Linhas & Conexões Ativas</h1>
            <p className="text-xs text-[#6b7280]">{activeLines.length} linha(s) apta(s) para reprodução</p>
          </div>
        </div>

        <button
          onClick={() => refreshLiveData()}
          disabled={isLoadingLive}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs font-semibold text-white hover:border-[#334155]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin text-[#009EF7]' : ''}`} />
          Atualizar
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar linha ativa..."
          className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#111319] border border-[#1E202B] text-xs text-white focus:outline-none focus:border-[#009EF7]"
        />
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E202B] text-[#6b7280] uppercase text-[10px] tracking-wider">
                <th className="px-5 py-3">Cliente</th>
                <th className="px-5 py-3">Usuário</th>
                <th className="px-5 py-3">Servidor</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Validade</th>
                <th className="px-5 py-3 text-right">Acesso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E202B]">
              {activeLines.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#6b7280]">
                    Nenhuma linha ativa encontrada.
                  </td>
                </tr>
              ) : (
                activeLines.map((c) => (
                  <tr key={c.id} className="hover:bg-[#151720]">
                    <td className="px-5 py-3 font-medium text-white">{c.name || c.username}</td>
                    <td className="px-5 py-3 font-mono text-[#009EF7]">{c.username}</td>
                    <td className="px-5 py-3">{c.server || 'Padrão'}</td>
                    <td className="px-5 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                        {c.status}
                      </span>
                    </td>
                    <td className="px-5 py-3">{new Date(c.expires_at).toLocaleDateString('pt-BR')}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => setPlaylistTarget(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161822] border border-[#232634] text-[#9aa8bc] hover:text-white"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        M3U
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PlaylistModal
        isOpen={Boolean(playlistTarget)}
        onClose={() => setPlaylistTarget(null)}
        customer={playlistTarget}
      />
    </div>
  );
};
