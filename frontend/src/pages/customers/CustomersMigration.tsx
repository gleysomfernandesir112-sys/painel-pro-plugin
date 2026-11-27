import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';
import { isPanelMaster } from '../../utils/panelAuth';
import { isDirectCustomer } from '../../utils/customerMetrics';
import { getResolvedDnsBaseUrl } from '../../utils/dns';
import {
  Upload,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FileText,
  Tv,
  Check,
  X,
  Trash2,
  Copy,
  Loader2,
  Layers,
  Sparkles,
  RefreshCw,
  Search,
  ShieldAlert,
  Server,
  Users,
  Lock,
  CheckSquare,
  Square
} from 'lucide-react';

interface ParsedExternalClient {
  id: string;
  username: string;
  password: string;
  originalServer?: string;
  days: number;
  notes: string;
  status: 'pending' | 'success' | 'error';
  errorMessage?: string;
  m3uUrl?: string;
}

export const CustomersMigration: React.FC = () => {
  const {
    profile,
    customers,
    resellers,
    packages,
    servers,
    bouquets,
    createCustomer,
    updateCustomer,
    refreshLiveData,
    isLoadingLive
  } = useSigmaStore();

  const isMaster = isPanelMaster(profile?.username, profile);

  const [activeTab, setActiveTab] = useState<'internal' | 'external'>('internal');

  // --- ABA 1: MIGRAÇÃO EM MASSA DE CLIENTES DO PAINEL ---
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [serverFilter, setServerFilter] = useState<string>('ALL');
  const [packageFilter, setPackageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [targetServerId, setTargetServerId] = useState<string>('');
  const [targetBouquetId, setTargetBouquetId] = useState<string>('');
  const [targetPackageId, setTargetPackageId] = useState<string>('');
  const [targetStatus, setTargetStatus] = useState<string>('');

  const [isMigratingInternal, setIsMigratingInternal] = useState(false);
  const [internalResult, setInternalResult] = useState<{ ok: boolean; message: string } | null>(null);

  // --- ABA 2: IMPORTAÇÃO / MIGRAÇÃO DE OUTRO PAINEL (M3U / TXT / CSV / XTREAM) ---
  const [inputMode, setInputMode] = useState<'text' | 'file'>('text');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [extPackageId, setExtPackageId] = useState<string>('');
  const [extServerId, setExtServerId] = useState<string>('');
  const [extBouquetId, setExtBouquetId] = useState<string>('');
  const [extDefaultDays, setExtDefaultDays] = useState<number>(30);

  const [parsedClients, setParsedClients] = useState<ParsedExternalClient[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number; currentUsername: string }>({
    current: 0,
    total: 0,
    currentUsername: ''
  });
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (packages.length > 0 && !extPackageId) setExtPackageId(String(packages[0].id));
    if (servers.length > 0 && !extServerId) setExtServerId(String(servers[0].id));
    if (bouquets.length > 0 && !extBouquetId) setExtBouquetId(String(bouquets[0].id));
  }, [packages, servers, bouquets, extPackageId, extServerId, extBouquetId]);

  const filteredInternalCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (ownerFilter === 'DIRECT' && !isDirectCustomer(c, profile)) return false;
      if (ownerFilter === 'RESELLERS' && isDirectCustomer(c, profile)) return false;
      if (ownerFilter !== 'ALL' && ownerFilter !== 'DIRECT' && ownerFilter !== 'RESELLERS') {
        const cOwner = (c.dono || c.reseller_username || '').toLowerCase();
        if (cOwner !== ownerFilter.toLowerCase() && String((c as any).owner_user_id || '') !== ownerFilter) {
          return false;
        }
      }
      if (serverFilter !== 'ALL') {
        if (String(c.server_id || '') !== serverFilter && (c.server_name || c.server || '') !== serverFilter) {
          return false;
        }
      }
      if (packageFilter !== 'ALL') {
        if (String(c.package_id || '') !== packageFilter && (c.package_name || c.package || '') !== packageFilter) {
          return false;
        }
      }
      if (statusFilter !== 'ALL' && String(c.status).toUpperCase() !== statusFilter) {
        return false;
      }
      if (q) {
        const match =
          c.username.toLowerCase().includes(q) ||
          (c.name || '').toLowerCase().includes(q) ||
          (c.notes || '').toLowerCase().includes(q) ||
          (c.dono || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [customers, ownerFilter, serverFilter, packageFilter, statusFilter, searchQuery, profile]);

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const allSelected =
      filteredInternalCustomers.length > 0 &&
      filteredInternalCustomers.every((c) => selectedIds.has(String(c.id)));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredInternalCustomers.map((c) => String(c.id))));
    }
  };

  const handleBulkMigrateInternal = async (e: React.FormEvent) => {
    e.preventDefault();
    setInternalResult(null);

    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      setInternalResult({ ok: false, message: 'Selecione ao menos um cliente na tabela para migrar.' });
      return;
    }
    if (!targetServerId && !targetBouquetId && !targetPackageId && !targetStatus) {
      setInternalResult({
        ok: false,
        message: 'Escolha ao menos um destino (Servidor, Bouquet, Pacote ou Status) para aplicar a migração.'
      });
      return;
    }

    setIsMigratingInternal(true);
    try {
      const payload: {
        line_ids: string[];
        server_id?: string;
        bouquet_id?: string;
        status?: string;
      } = { line_ids: ids };

      if (targetServerId) payload.server_id = targetServerId;
      if (targetBouquetId) payload.bouquet_id = targetBouquetId;
      if (targetStatus) payload.status = targetStatus;

      if (targetServerId || targetBouquetId || targetStatus) {
        await ssmediaService.bulkMigrateLines(payload);
      }

      if (targetPackageId) {
        const pkgObj = packages.find((p) => String(p.id) === String(targetPackageId));
        for (const id of ids) {
          await updateCustomer(id, {
            package_id: targetPackageId,
            package_name: pkgObj?.name || 'Padrão',
            package: pkgObj?.name || 'Padrão'
          } as any);
        }
      }

      await refreshLiveData();
      setInternalResult({
        ok: true,
        message: `${ids.length} cliente(s) migrado(s) com sucesso!`
      });
      setSelectedIds(new Set());
    } catch (err: any) {
      setInternalResult({
        ok: false,
        message: err?.message || 'Falha ao executar migração em lote.'
      });
    } finally {
      setIsMigratingInternal(false);
    }
  };

  // Parser de links M3U, Xtream e listas usuario:senha
  const parseExternalInput = (text: string): ParsedExternalClient[] => {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: ParsedExternalClient[] = [];
    const seen = new Set<string>();

    for (const line of lines) {
      if (line.startsWith('#EXTINF') || line.startsWith('#EXTM3U')) continue;

      let username = '';
      let password = '';
      let server = '';
      let days = extDefaultDays || 30;
      let notes = 'Migrado pelo Admin';

      if (line.includes('get.php') || line.includes('username=') || /^https?:\/\//i.test(line)) {
        try {
          const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
          const targetUrl = urlMatch ? urlMatch[0] : line;
          const uObj = new URL(targetUrl);
          username = uObj.searchParams.get('username') || uObj.searchParams.get('user') || '';
          password = uObj.searchParams.get('password') || uObj.searchParams.get('pass') || '';
          server = uObj.hostname;

          if (!username && uObj.pathname.includes('/live/')) {
            const parts = uObj.pathname.split('/').filter(Boolean);
            const liveIdx = parts.indexOf('live');
            if (liveIdx >= 0 && parts.length >= liveIdx + 3) {
              username = parts[liveIdx + 1];
              password = parts[liveIdx + 2];
            }
          }
        } catch {
          // ignore malformed URL
        }
      } else {
        const sep = line.includes(';') ? ';' : line.includes(',') ? ',' : line.includes(':') ? ':' : /\s+/;
        const parts = line.split(sep).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 2) {
          username = parts[0].replace(/[^a-zA-Z0-9_.-]/g, '');
          password = parts[1];
          if (parts[2] && /^\d+$/.test(parts[2])) {
            days = Math.max(1, parseInt(parts[2], 10));
          } else if (parts[2]) {
            notes = parts.slice(2).join(' ');
          }
        } else if (parts.length === 1) {
          username = parts[0].replace(/[^a-zA-Z0-9_.-]/g, '');
          password = String(Math.floor(100000 + Math.random() * 900000));
        }
      }

      if (username && password) {
        const key = username.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          parsed.push({
            id: `mig_${Date.now()}_${parsed.length}`,
            username,
            password,
            originalServer: server || undefined,
            days,
            notes: server ? `Migrado de ${server}` : notes,
            status: 'pending'
          });
        }
      }
    }

    return parsed;
  };

  const handleAnalyzeExternal = () => {
    const list = parseExternalInput(rawText);
    setParsedClients(list);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setRawText(content);
      setParsedClients(parseExternalInput(content));
    };
    reader.readAsText(file);
  };

  const updateParsedClient = (id: string, patch: Partial<ParsedExternalClient>) => {
    setParsedClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeParsedClient = (id: string) => {
    setParsedClients((prev) => prev.filter((c) => c.id !== id));
  };

  const handleRunExternalImport = async () => {
    const pending = parsedClients.filter((c) => c.status !== 'success');
    if (pending.length === 0) return;

    setIsImporting(true);
    setImportProgress({ current: 0, total: pending.length, currentUsername: '' });
    const baseDns = getResolvedDnsBaseUrl();

    for (let i = 0; i < pending.length; i++) {
      const item = pending[i];
      setImportProgress({ current: i + 1, total: pending.length, currentUsername: item.username });

      const res = await createCustomer({
        customer_name: item.username,
        username: item.username,
        password: item.password,
        secret: item.password,
        package_id: extPackageId || undefined,
        server_id: extServerId || undefined,
        bouquet_id: extBouquetId || undefined,
        duration_days: item.days || extDefaultDays || 30,
        notes: item.notes
      });

      if (res.success) {
        const finalPass = res.line?.secret_plain || item.password;
        const finalUser = res.line?.username || item.username;
        const m3u = `${baseDns}/get.php?username=${encodeURIComponent(finalUser)}&password=${encodeURIComponent(finalPass)}&type=m3u_plus&output=ts`;
        updateParsedClient(item.id, {
          status: 'success',
          username: finalUser,
          password: finalPass,
          m3uUrl: m3u,
          errorMessage: undefined
        });
      } else {
        updateParsedClient(item.id, {
          status: 'error',
          errorMessage: res.message || 'Erro ao criar linha'
        });
      }
    }

    await refreshLiveData();
    setIsImporting(false);
  };

  // Bloqueio estrito para não-administradores
  if (!isMaster) {
    return (
      <div className="max-w-xl mx-auto mt-12 bg-[#14181f] border border-red-500/30 rounded-2xl p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-lg font-bold text-white">Acesso Exclusivo do Administrador</h1>
        <p className="text-xs text-[#9aa8bc] leading-relaxed">
          O sistema de migração e transferência em lote de clientes é restrito exclusivamente ao administrador principal do painel.
        </p>
        <Link
          to="/customers"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3b82f6] text-white text-xs font-bold hover:bg-[#2563eb] transition-colors"
        >
          Voltar para Clientes
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-[#9aa8bc] font-sans">
      {/* Header Principal */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#14181f] border border-[#243041] rounded-2xl p-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-white tracking-tight">Central de Migração de Clientes</h1>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-[10px] uppercase tracking-wider">
                Exclusivo Admin
              </span>
            </div>
            <p className="text-xs text-[#9aa8bc] mt-1">
              Migre clientes existentes entre servidores, bouquets e pacotes em massa, ou importe listas M3U / Xtream / CSV de outros painéis mantendo usuário e senha.
            </p>
          </div>
        </div>

        {/* Alternador de Abas */}
        <div className="flex items-center bg-[#0b0d10] border border-[#243041] rounded-xl p-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('internal')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'internal'
                ? 'bg-[#3b82f6] text-white shadow-sm'
                : 'text-[#9aa8bc] hover:text-white'
            }`}
          >
            <Server className="w-3.5 h-3.5" />
            <span>Migrar Clientes do Painel ({customers.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('external')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'external'
                ? 'bg-[#3b82f6] text-white shadow-sm'
                : 'text-[#9aa8bc] hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar de Outro Painel / M3U</span>
          </button>
        </div>
      </div>

      {/* ABA 1: MIGRAÇÃO DE CLIENTES EXISTENTES DO PAINEL */}
      {activeTab === 'internal' && (
        <div className="space-y-5">
          {/* Card 1: Filtros de Origem */}
          <div className="bg-[#14181f] border border-[#243041] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#243041] pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                <Users className="w-4 h-4 text-[#3b82f6]" />
                <span>1. Filtrar e Selecionar Clientes de Origem</span>
              </div>
              <button
                type="button"
                onClick={() => refreshLiveData()}
                className="flex items-center gap-1.5 text-xs text-[#9aa8bc] hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin text-[#3b82f6]' : ''}`} />
                <span>Atualizar Lista</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Carteira / Revendedor</label>
                <select
                  value={ownerFilter}
                  onChange={(e) => setOwnerFilter(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="ALL">Toda a Rede ({customers.length})</option>
                  <option value="DIRECT">Meus Clientes Diretos</option>
                  <option value="RESELLERS">Apenas Clientes de Revendas</option>
                  {resellers.map((r) => (
                    <option key={r.id} value={r.username}>
                      Revenda: {r.name || r.username}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Servidor Atual</label>
                <select
                  value={serverFilter}
                  onChange={(e) => setServerFilter(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="ALL">Todos os Servidores</option>
                  {servers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Pacote Atual</label>
                <select
                  value={packageFilter}
                  onChange={(e) => setPackageFilter(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="ALL">Todos os Pacotes</option>
                  {packages.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="ALL">Todos os Status</option>
                  <option value="ACTIVE">Ativos</option>
                  <option value="TRIAL">Em Teste</option>
                  <option value="EXPIRED">Vencidos</option>
                  <option value="BLOCKED">Bloqueados</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Buscar Cliente</label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#6b7a90] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Usuário, nome ou nota..."
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-[#6b7a90] outline-none focus:border-[#3b82f6]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Destino da Migração */}
          <form onSubmit={handleBulkMigrateInternal} className="bg-[#14181f] border border-[#3b82f6]/40 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#243041] pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>2. Configurar Destino da Migração em Massa</span>
              </div>
              <span className="text-xs font-semibold text-[#3b82f6]">
                {selectedIds.size} cliente(s) selecionado(s) de {filteredInternalCustomers.length} filtrado(s)
              </span>
            </div>

            {internalResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                  internalResult.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
                }`}
              >
                {internalResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{internalResult.message}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Novo Servidor de Destino</label>
                <select
                  value={targetServerId}
                  onChange={(e) => setTargetServerId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">— Manter Servidor Atual —</option>
                  {servers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      Migrar para: {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Novo Bouquet de Destino</label>
                <select
                  value={targetBouquetId}
                  onChange={(e) => setTargetBouquetId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">— Manter Bouquet Atual —</option>
                  {bouquets.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      Migrar para: {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Novo Pacote / Plano</label>
                <select
                  value={targetPackageId}
                  onChange={(e) => setTargetPackageId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">— Manter Pacote Atual —</option>
                  {packages.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      Alterar para: {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Status após Migração</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">— Manter Status Atual —</option>
                  <option value="active">Ativar Linhas (active)</option>
                  <option value="suspended">Bloquear / Suspender (suspended)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="px-3 py-2 rounded-xl bg-[#0b0d10] hover:bg-[#1a1f29] border border-[#243041] text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#3b82f6]" />
                  <span>
                    {filteredInternalCustomers.length > 0 &&
                    filteredInternalCustomers.every((c) => selectedIds.has(String(c.id)))
                      ? 'Desmarcar Todos'
                      : `Selecionar Todos os Filtrados (${filteredInternalCustomers.length})`}
                  </span>
                </button>

                {selectedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="px-3 py-2 rounded-xl bg-[#0b0d10] hover:bg-[#1a1f29] border border-[#243041] text-xs text-[#9aa8bc] hover:text-white cursor-pointer"
                  >
                    Limpar Seleção
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={isMigratingInternal || selectedIds.size === 0}
                className="px-5 py-2.5 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer shadow-md shadow-blue-500/20"
              >
                {isMigratingInternal ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Migrando Clientes...</span>
                  </>
                ) : (
                  <>
                    <ArrowRight className="w-4 h-4" />
                    <span>Migrar {selectedIds.size} Cliente(s) Agora</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Tabela de Seleção de Clientes */}
          <div className="bg-[#14181f] border border-[#243041] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#0b0d10] border-b border-[#243041] text-[#6b7a90] uppercase text-[10px] tracking-wider z-10">
                  <tr>
                    <th className="py-3 px-4 w-10">
                      <button type="button" onClick={toggleSelectAllFiltered} className="cursor-pointer">
                        {filteredInternalCustomers.length > 0 &&
                        filteredInternalCustomers.every((c) => selectedIds.has(String(c.id))) ? (
                          <CheckSquare className="w-4 h-4 text-[#3b82f6]" />
                        ) : (
                          <Square className="w-4 h-4 text-[#6b7a90]" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4">Usuário / Cliente</th>
                    <th className="py-3 px-4">Dono / Carteira</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Pacote Atual</th>
                    <th className="py-3 px-4">Servidor Atual</th>
                    <th className="py-3 px-4">Vencimento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#243041]">
                  {filteredInternalCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#6b7a90]">
                        Nenhum cliente encontrado com os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    filteredInternalCustomers.map((c) => {
                      const isSel = selectedIds.has(String(c.id));
                      return (
                        <tr
                          key={c.id}
                          onClick={() => toggleSelectOne(String(c.id))}
                          className={`cursor-pointer transition-colors ${
                            isSel ? 'bg-[#3b82f6]/10 hover:bg-[#3b82f6]/15' : 'hover:bg-[#1a1f29]/60'
                          }`}
                        >
                          <td className="py-3 px-4">
                            {isSel ? (
                              <CheckSquare className="w-4 h-4 text-[#3b82f6]" />
                            ) : (
                              <Square className="w-4 h-4 text-[#6b7a90]" />
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-white font-mono">{c.username}</div>
                            {c.name && c.name !== c.username && (
                              <div className="text-[11px] text-[#9aa8bc]">{c.name}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded bg-[#0b0d10] border border-[#243041] text-[11px] font-medium text-[#cbd5e1]">
                              {c.dono || c.reseller_username || 'Direto'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                c.status === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                  : c.status === 'TRIAL'
                                    ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                                    : 'bg-red-500/15 text-red-400 border border-red-500/30'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-white font-medium">
                            {c.package_name || c.package || 'Padrão'}
                          </td>
                          <td className="py-3 px-4 text-[#9aa8bc] font-mono text-[11px]">
                            {c.server_name || c.server || 'Padrão'}
                          </td>
                          <td className="py-3 px-4 text-[#9aa8bc] font-mono text-[11px]">
                            {c.expires_at}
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
      )}

      {/* ABA 2: IMPORTAÇÃO DE OUTRO PAINEL (M3U / XTREAM / CSV / TXT) */}
      {activeTab === 'external' && (
        <div className="space-y-5">
          <div className="bg-[#14181f] border border-[#243041] rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#243041] pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-xs uppercase tracking-wider">
                <Upload className="w-4 h-4 text-[#3b82f6]" />
                <span>1. Destino & Fonte dos Clientes Externos</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    inputMode === 'text' ? 'bg-[#3b82f6] text-white' : 'bg-[#0b0d10] text-[#9aa8bc]'
                  }`}
                >
                  Colar Lista / Links M3U
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('file')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    inputMode === 'file' ? 'bg-[#3b82f6] text-white' : 'bg-[#0b0d10] text-[#9aa8bc]'
                  }`}
                >
                  Enviar Arquivo (.txt / .csv / .m3u)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Pacote / Plano</label>
                <select
                  value={extPackageId}
                  onChange={(e) => setExtPackageId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  {packages.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Servidor de Destino</label>
                <select
                  value={extServerId}
                  onChange={(e) => setExtServerId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">Padrão do Painel</option>
                  {servers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Bouquet</label>
                <select
                  value={extBouquetId}
                  onChange={(e) => setExtBouquetId(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                >
                  <option value="">Padrão do Pacote</option>
                  {bouquets.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#9aa8bc] mb-1">Validade Padrão (Dias)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={extDefaultDays}
                  onChange={(e) => setExtDefaultDays(Math.max(1, parseInt(e.target.value, 10) || 30))}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                />
              </div>
            </div>

            {inputMode === 'text' ? (
              <div className="space-y-2">
                <label className="block text-xs text-[#9aa8bc]">
                  Cole links M3U completos (<code className="text-white">http://.../get.php?username=...&password=...</code>) ou credenciais (<code className="text-white">usuario:senha</code> ou <code className="text-white">usuario:senha:dias</code>), um por linha:
                </label>
                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={
                    'http://servidor-antigo.com:80/get.php?username=cliente01&password=123456&type=m3u_plus\ncliente02:654321:30\ncliente03;senha123;45'
                  }
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl p-3 text-xs text-white font-mono placeholder-[#6b7a90] outline-none focus:border-[#3b82f6]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAnalyzeExternal}
                    className="px-4 py-2 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Processar e Pré-visualizar Lista</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-[#243041] rounded-2xl p-6 text-center space-y-2">
                <input
                  type="file"
                  accept=".txt,.csv,.m3u,.m3u8"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="mig-file-upload"
                />
                <label
                  htmlFor="mig-file-upload"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#3b82f6] text-white text-xs font-bold cursor-pointer hover:bg-[#2563eb]"
                >
                  <Upload className="w-4 h-4" />
                  <span>Selecionar Arquivo (.txt, .csv, .m3u)</span>
                </label>
                {fileName && <p className="text-xs text-emerald-400 font-mono">Arquivo carregado: {fileName}</p>}
              </div>
            )}
          </div>

          {parsedClients.length > 0 && (
            <div className="bg-[#14181f] border border-[#243041] rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#243041] pb-3">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    2. Revisar Clientes Identificados ({parsedClients.length})
                  </h2>
                  <p className="text-xs text-[#9aa8bc]">
                    Confira ou edite usuário, senha e dias de validade antes de confirmar a criação em lote.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isImporting}
                  onClick={handleRunExternalImport}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        Importando {importProgress.current}/{importProgress.total} ({importProgress.currentUsername})...
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Importar {parsedClients.length} Cliente(s) para o Painel</span>
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-x-auto max-h-[420px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#0b0d10] border-b border-[#243041] text-[#6b7a90] uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Usuário</th>
                      <th className="py-2.5 px-3">Senha</th>
                      <th className="py-2.5 px-3">Dias</th>
                      <th className="py-2.5 px-3">Notas / Origem</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#243041]">
                    {parsedClients.map((item) => (
                      <tr key={item.id} className="hover:bg-[#1a1f29]/50">
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={item.username}
                            onChange={(e) => updateParsedClient(item.id, { username: e.target.value })}
                            className="bg-[#0b0d10] border border-[#243041] rounded-lg px-2.5 py-1 text-xs text-white font-mono w-36"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={item.password}
                            onChange={(e) => updateParsedClient(item.id, { password: e.target.value })}
                            className="bg-[#0b0d10] border border-[#243041] rounded-lg px-2.5 py-1 text-xs text-white font-mono w-32"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={1}
                            value={item.days}
                            onChange={(e) => updateParsedClient(item.id, { days: Math.max(1, parseInt(e.target.value, 10) || 30) })}
                            className="bg-[#0b0d10] border border-[#243041] rounded-lg px-2.5 py-1 text-xs text-white font-mono w-20"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={item.notes}
                            onChange={(e) => updateParsedClient(item.id, { notes: e.target.value })}
                            className="bg-[#0b0d10] border border-[#243041] rounded-lg px-2.5 py-1 text-xs text-white w-48"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          {item.status === 'pending' && (
                            <span className="text-[11px] text-[#9aa8bc]">Aguardando</span>
                          )}
                          {item.status === 'success' && (
                            <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Migrado
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span className="text-[11px] text-red-400 font-semibold">
                              {item.errorMessage || 'Erro'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {item.m3uUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(item.m3uUrl!);
                                  setCopiedId(item.id);
                                  setTimeout(() => setCopiedId(null), 2000);
                                }}
                                className="px-2 py-1 rounded bg-[#0b0d10] border border-[#243041] text-[11px] text-white hover:border-[#3b82f6] flex items-center gap-1 cursor-pointer"
                              >
                                {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                                <span>M3U</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeParsedClient(item.id)}
                              className="p-1.5 rounded text-[#9aa8bc] hover:text-red-400 cursor-pointer"
                              title="Remover linha"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
