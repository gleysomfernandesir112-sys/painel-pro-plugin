import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Plus,
  RefreshCw,
  Tv,
  Trash2,
  Calendar,
  Zap,
  ChevronLeft,
  ChevronRight,
  Download,
  MessageCircle,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { Customer } from '../../types';
import { RenewModal } from '../../components/modals/RenewModal';
import { PlaylistModal } from '../../components/modals/PlaylistModal';
import { QuickTestModal } from '../../components/modals/QuickTestModal';

const STATUS_TABS = [
  { key: 'ALL', label: 'Todos' },
  { key: 'ACTIVE', label: 'Ativos' },
  { key: 'TRIAL', label: 'Testes' },
  { key: 'EXPIRED', label: 'Vencidos' },
  { key: 'BLOCKED', label: 'Bloqueados' },
];

const PAGE_SIZE = 20;

export const CustomersListing: React.FC = () => {
  const {
    customers,
    deleteCustomer,
    bulkRenewCustomers,
    bulkDeleteCustomers,
    whatsappTemplates,
    refreshLiveData,
    isLoadingLive,
  } = useSigmaStore();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [quickTestOpen, setQuickTestOpen] = useState(false);
  const [renewTarget, setRenewTarget] = useState<Customer | null>(null);
  const [playlistTarget, setPlaylistTarget] = useState<Customer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q)
      );
    });
  }, [customers, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllPage = () => {
    const pageIds = paginated.map((c) => c.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleBulkRenew30 = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Renovar ${selectedIds.length} linha(s) por +30 dias?`)) return;
    setBulkBusy(true);
    await bulkRenewCustomers(selectedIds, 30);
    setSelectedIds([]);
    setBulkBusy(false);
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Excluir ${selectedIds.length} linha(s) selecionada(s)?`)) return;
    setBulkBusy(true);
    await bulkDeleteCustomers(selectedIds);
    setSelectedIds([]);
    setBulkBusy(false);
  };

  const handleExportCsv = () => {
    const rows = [
      ['Cliente', 'Usuario', 'Status', 'Validade', 'M3U'].join(';'),
      ...filtered.map((c) =>
        [
          `"${(c.name || c.username).replace(/"/g, '""')}"`,
          c.username,
          c.status,
          new Date(c.expires_at).toLocaleDateString('pt-BR'),
          c.m3u_url || '',
        ].join(';')
      ),
    ].join('\n');
    const blob = new Blob([rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clientes-painel-pro-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWhatsAppReminder = (c: Customer) => {
    const expiry = new Date(c.expires_at).toLocaleDateString('pt-BR');
    const msg = whatsappTemplates.reminder
      .replace(/\{cliente\}/g, c.name || c.username)
      .replace(/\{usuario\}/g, c.username)
      .replace(/\{senha\}/g, c.password || '')
      .replace(/\{vencimento\}/g, expiry)
      .replace(/\{m3u\}/g, c.m3u_url || '');
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleDelete = async (c: Customer) => {
    if (!window.confirm(`Excluir a linha "${c.username}" (${c.name || c.username})?`)) return;
    await deleteCustomer(c.id);
  };

  return (
    <div className="space-y-4 text-[#9aa8bc] font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
        <div>
          <h1 className="text-lg font-bold text-white">Clientes & Linhas</h1>
          <p className="text-xs text-[#6b7280]">{filtered.length} registro(s) encontrado(s)</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs font-semibold text-[#9aa8bc] hover:text-white"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            onClick={() => refreshLiveData()}
            disabled={isLoadingLive}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs font-semibold text-white hover:border-[#334155] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin text-[#009EF7]' : ''}`} />
            Atualizar
          </button>
          <button
            onClick={() => setQuickTestOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white"
          >
            <Zap className="w-3.5 h-3.5" />
            Linha Rápida
          </button>
          <Link
            to="/customers/add"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/25"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Cliente
          </Link>
        </div>
      </div>

      {/* Bulk Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[#009EF7]/10 border border-[#009EF7]/30 text-xs">
          <span className="font-semibold text-white">{selectedIds.length} linha(s) selecionada(s)</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBulkRenew30}
              disabled={bulkBusy}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-semibold hover:bg-emerald-500/30"
            >
              Renovar +30d em Lote
            </button>
            <button
              onClick={handleBulkDelete}
              disabled={bulkBusy}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-semibold hover:bg-rose-500/30"
            >
              Excluir em Lote
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => {
                setStatusFilter(t.key);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                statusFilter === t.key
                  ? 'bg-[#009EF7]/15 border-[#009EF7] text-white'
                  : 'bg-[#111319] border-[#1E202B] text-[#92929F] hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar cliente ou usuário..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#111319] border border-[#1E202B] text-xs text-white focus:outline-none focus:border-[#009EF7]"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E202B] text-[#6b7280] uppercase text-[10px] tracking-wider">
                <th className="px-4 py-3 w-8">
                  <button onClick={toggleSelectAllPage} className="text-[#92929F] hover:text-white">
                    {paginated.length > 0 && paginated.every((c) => selectedIds.includes(c.id)) ? (
                      <CheckSquare className="w-4 h-4 text-[#009EF7]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Validade</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E202B]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-[#6b7280]">
                    Nenhum cliente encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                paginated.map((c) => {
                  const checked = selectedIds.includes(c.id);
                  return (
                    <tr key={c.id} className="hover:bg-[#151720] transition-colors">
                      <td className="px-4 py-3">
                        <button onClick={() => toggleSelect(c.id)} className="text-[#92929F] hover:text-white">
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-[#009EF7]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-3 font-medium text-white">{c.name || c.username}</td>
                      <td className="px-4 py-3 font-mono text-[#009EF7]">{c.username}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : c.status === 'TRIAL'
                              ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                              : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[#9aa8bc]">
                        {new Date(c.expires_at).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-5 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          onClick={() => handleWhatsAppReminder(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20"
                          title="Enviar lembrete WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setPlaylistTarget(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161822] border border-[#232634] text-[#9aa8bc] hover:text-white"
                          title="Ver M3U / Acesso"
                        >
                          <Tv className="w-3.5 h-3.5" />
                          M3U
                        </button>
                        <button
                          onClick={() => setRenewTarget(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#009EF7]/15 border border-[#009EF7]/30 text-[#009EF7] hover:bg-[#009EF7]/25"
                          title="Renovar linha"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          Renovar
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20"
                          title="Excluir linha"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-[#1E202B] flex items-center justify-between text-xs">
            <span className="text-[#6b7280]">
              Página {currentPage} de {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-lg bg-[#161822] border border-[#232634] disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                className="p-1.5 rounded-lg bg-[#161822] border border-[#232634] disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      <QuickTestModal isOpen={quickTestOpen} onClose={() => setQuickTestOpen(false)} />
      <RenewModal
        isOpen={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        customer={renewTarget}
      />
      <PlaylistModal
        isOpen={Boolean(playlistTarget)}
        onClose={() => setPlaylistTarget(null)}
        customer={playlistTarget}
      />
    </div>
  );
};
