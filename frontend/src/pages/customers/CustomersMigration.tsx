import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';
import { isPanelMaster } from '../../utils/panelAuth';
import { isDirectCustomer } from '../../utils/customerMetrics';
import { getResolvedDnsBaseUrl } from '../../utils/dns';
import { bouquetsForServer, pickBouquetForServer } from '../../utils/bouquets';
import {
  Upload,
  ArrowRight,
  Check,
  X,
  Trash2,
  Copy,
  Loader2,
  RefreshCw,
  Search,
  Lock,
  Download,
  RotateCcw,
  Square,
  CheckSquare,
  MinusSquare,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Utilitários                                                         */
/* ------------------------------------------------------------------ */

const STATUS_INFO: Record<string, { label: string; dot: string }> = {
  ACTIVE: { label: 'Ativo', dot: 'bg-ok' },
  TRIAL: { label: 'Teste', dot: 'bg-warn' },
  EXPIRED: { label: 'Vencido', dot: 'bg-danger' },
  BLOCKED: { label: 'Bloqueado', dot: 'bg-fg-subtle' },
};

const TARGET_STATUS_LABEL: Record<string, string> = { active: 'Ativo', suspended: 'Bloqueado' };

const PAGE = 200;
const DAY = 86_400_000;

const inputCls =
  'w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg outline-none focus:border-line-strong transition-colors';
const labelCls = 'block text-[11px] font-medium text-fg-muted mb-1';
const cardCls = 'bg-raised border border-line rounded-[10px]';
const ghostBtn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-xs text-fg-muted hover:text-fg hover:bg-hover transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer';
const primaryBtn =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer';

function fmtDate(v: any): string {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return d.toLocaleDateString('pt-BR');
}

function daysUntil(v: any): number | null {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / DAY);
}

const errMsg = (err: any, fallback: string) =>
  String(err?.message || err?.error || err?.detail || fallback);

/** Executa `fn` em paralelo limitado; para de pegar novos itens quando `stop()` vira true. */
async function runPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>, stop: () => boolean) {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stop()) {
      const item = items[next++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/* ---------------- parser de listas externas ---------------- */

interface ParsedExternalClient {
  id: string;
  username: string;
  password: string;
  originalServer?: string;
  days: number;
  notes: string;
  whatsapp?: string;
  generatedPassword: boolean;
  exists: boolean;
  expired: boolean;
  include: boolean;
  status: 'pending' | 'running' | 'success' | 'error';
  errorMessage?: string;
  m3uUrl?: string;
}

interface ParseResult {
  rows: ParsedExternalClient[];
  invalid: number;
  duplicates: number;
  headerDetected: boolean;
}

const HEADER_ALIASES: Record<string, string[]> = {
  username: ['usuario', 'usuário', 'username', 'user', 'login'],
  password: ['senha', 'password', 'pass', 'secret'],
  expiry: ['vencimento', 'exp_date', 'expira', 'expiracao', 'expiração', 'validade', 'expires_at', 'valid_until'],
  days: ['dias', 'days', 'duracao', 'duração'],
  notes: ['notas', 'notes', 'obs', 'observacao', 'observação', 'observacoes', 'observações'],
  whatsapp: ['whatsapp', 'telefone', 'phone', 'celular', 'fone'],
};

const normHeader = (s: string) => s.trim().replace(/^["']|["']$/g, '').toLowerCase();

function detectDelimiter(line: string): string | RegExp {
  if (line.includes('\t')) return '\t';
  if (line.includes(';')) return ';';
  if (line.includes(',')) return ',';
  if (line.includes(':')) return ':';
  return /\s+/;
}

const splitCells = (line: string, sep: string | RegExp) =>
  line.split(sep as any).map((s) => s.trim().replace(/^["']|["']$/g, '').trim());

/** dd/mm/aaaa [hh:mm], aaaa-mm-dd, unix (s ou ms). Retorna dias até a data ou null. */
function parseExpiryToDays(raw: string): number | null {
  const v = raw.trim();
  if (!v) return null;
  let d: Date | null = null;
  let m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] || 23), Number(m[5] || 59));
  if (!d) {
    m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) d = new Date(v.length > 10 ? v.replace(' ', 'T') : `${v}T23:59:00`);
  }
  if (!d && /^\d{10}$/.test(v)) d = new Date(Number(v) * 1000);
  if (!d && /^\d{13}$/.test(v)) d = new Date(Number(v));
  if (!d || isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / DAY);
}

const cleanUser = (s: string) => s.replace(/[^a-zA-Z0-9_.@-]/g, '');
const randomPass = () => String(Math.floor(100000 + Math.random() * 900000));

function parseExternalInput(text: string, defaultDays: number, existing: Set<string>): ParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#EXTINF') && !l.startsWith('#EXTM3U'));

  const rows: ParsedExternalClient[] = [];
  const seen = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  let headerDetected = false;
  let colMap: Record<string, number> | null = null;
  let headerSep: string | RegExp = ',';

  // Cabeçalho CSV na primeira linha útil?
  if (lines.length && !/^https?:\/\//i.test(lines[0])) {
    const sep = detectDelimiter(lines[0]);
    const cells = splitCells(lines[0], sep).map(normHeader);
    const map: Record<string, number> = {};
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      const idx = cells.findIndex((c) => aliases.includes(c));
      if (idx >= 0) map[field] = idx;
    }
    if (map.username !== undefined) {
      colMap = map;
      headerSep = sep;
      headerDetected = true;
      lines.shift();
    }
  }

  lines.forEach((line, i) => {
    let username = '';
    let password = '';
    let server = '';
    let days = defaultDays;
    let notes = '';
    let whatsapp = '';
    let generated = false;

    if (/^https?:\/\//i.test(line) || line.includes('get.php') || line.includes('username=')) {
      try {
        const urlMatch = line.match(/https?:\/\/[^\s"'<>]+/i);
        const u = new URL(urlMatch ? urlMatch[0] : line);
        username = u.searchParams.get('username') || u.searchParams.get('user') || '';
        password = u.searchParams.get('password') || u.searchParams.get('pass') || '';
        server = u.hostname;
        if (!username) {
          const parts = u.pathname.split('/').filter(Boolean);
          const liveIdx = parts.findIndex((p) => ['live', 'movie', 'series'].includes(p));
          if (liveIdx >= 0 && parts.length >= liveIdx + 3) {
            username = parts[liveIdx + 1];
            password = parts[liveIdx + 2];
          } else if (parts.length >= 3 && /^\d+(\.\w+)?$/.test(parts[parts.length - 1])) {
            // http://host/usuario/senha/123.ts
            username = parts[parts.length - 3];
            password = parts[parts.length - 2];
          }
        }
      } catch {
        /* URL quebrada: conta como inválida abaixo */
      }
    } else if (colMap) {
      const cells = splitCells(line, headerSep);
      const get = (f: string) => (colMap![f] !== undefined ? cells[colMap![f]] || '' : '');
      username = cleanUser(get('username'));
      password = get('password');
      notes = get('notes');
      whatsapp = get('whatsapp').replace(/\D/g, '');
      const exp = parseExpiryToDays(get('expiry'));
      const d = parseInt(get('days'), 10);
      if (exp !== null) days = exp;
      else if (!isNaN(d) && d > 0) days = d;
    } else {
      const parts = splitCells(line, detectDelimiter(line)).filter(Boolean);
      if (parts.length >= 1) username = cleanUser(parts[0]);
      if (parts.length >= 2) password = parts[1];
      if (parts[2]) {
        const exp = parseExpiryToDays(parts[2]);
        if (exp !== null && !/^\d{1,4}$/.test(parts[2])) days = exp;
        else if (/^\d{1,4}$/.test(parts[2])) days = Math.max(1, parseInt(parts[2], 10));
        else notes = parts.slice(2).join(' ');
      }
    }

    if (username && !password) {
      password = randomPass();
      generated = true;
    }
    if (!username || !password) {
      invalid++;
      return;
    }
    const key = username.toLowerCase();
    if (seen.has(key)) {
      duplicates++;
      return;
    }
    seen.add(key);
    const expired = days <= 0;
    const exists = existing.has(key);
    rows.push({
      id: `mig_${Date.now()}_${i}`,
      username,
      password,
      originalServer: server || undefined,
      days: expired ? defaultDays : days,
      notes: notes || (server ? `Migrado de ${server}` : 'Migrado pelo Admin'),
      whatsapp: whatsapp || undefined,
      generatedPassword: generated,
      exists,
      expired,
      include: !exists && !expired,
      status: 'pending',
    });
  });

  return { rows, invalid, duplicates, headerDetected };
}

function downloadCsv(name: string, rows: string[][]) {
  const esc = (v: string) => (/[";\n,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const blob = new Blob(['﻿' + rows.map((r) => r.map((c) => esc(String(c ?? ''))).join(';')).join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ------------------------------------------------------------------ */
/* Pequenos componentes                                                */
/* ------------------------------------------------------------------ */

const Dot: React.FC<{ cls: string }> = ({ cls }) => <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cls}`} />;

const Notice: React.FC<{ tone: 'ok' | 'warn' | 'danger' | 'muted'; children: React.ReactNode; onClose?: () => void }> = ({
  tone,
  children,
  onClose,
}) => {
  const dot = tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'danger' ? 'bg-danger' : 'bg-fg-subtle';
  return (
    <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-xs text-fg-muted">
      <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
      <div className="flex-1 min-w-0 leading-relaxed">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} className="text-fg-subtle hover:text-fg cursor-pointer" aria-label="Fechar aviso">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

const ProgressBar: React.FC<{ done: number; total: number; label?: string }> = ({ done, total, label }) => {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] text-fg-muted">
        <span className="truncate">{label}</span>
        <span className="tabular-nums text-fg">
          {done}/{total} · {pct}%
        </span>
      </div>
      <div className="h-1 rounded-full bg-canvas border border-line overflow-hidden">
        <div className="h-full bg-fg transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

const SectionTitle: React.FC<{ n: number; title: string; hint?: string; right?: React.ReactNode }> = ({ n, title, hint, right }) => (
  <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-line">
    <div className="flex items-start gap-3 min-w-0">
      <span className="w-5 h-5 rounded-md border border-line-strong text-[11px] text-fg flex items-center justify-center tabular-nums shrink-0 mt-px">
        {n}
      </span>
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {hint && <p className="text-[11px] text-fg-subtle mt-0.5">{hint}</p>}
      </div>
    </div>
    {right}
  </div>
);

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export const CustomersMigration: React.FC = () => {
  const { profile, customers, resellers, packages, servers, bouquets, refreshLiveData, isLoadingLive } = useSigmaStore();
  const isMaster = isPanelMaster(profile?.username, profile);
  const [activeTab, setActiveTab] = useState<'internal' | 'external'>('internal');

  /* ---------------- Aba 1: migração interna ---------------- */
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [serverFilter, setServerFilter] = useState('ALL');
  const [packageFilter, setPackageFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [visible, setVisible] = useState(PAGE);

  const [targetServerId, setTargetServerId] = useState('');
  const [targetBouquetId, setTargetBouquetId] = useState('');
  const [targetStatus, setTargetStatus] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isMigratingInternal, setIsMigratingInternal] = useState(false);
  const [internalResult, setInternalResult] = useState<{ ok: boolean; message: string } | null>(null);

  const targetBouquets = useMemo(() => bouquetsForServer(bouquets, targetServerId), [bouquets, targetServerId]);
  useEffect(() => {
    if (targetBouquetId && !targetBouquets.some((b) => String(b.id) === targetBouquetId)) setTargetBouquetId('');
  }, [targetBouquets, targetBouquetId]);

  const serverName = (id: string) => servers.find((s) => String(s.id) === String(id))?.name || id;
  const bouquetName = (id: string) => bouquets.find((b) => String(b.id) === String(id))?.name || id;

  const filteredInternalCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers.filter((c) => {
      if (ownerFilter === 'DIRECT' && !isDirectCustomer(c, profile)) return false;
      if (ownerFilter === 'RESELLERS' && isDirectCustomer(c, profile)) return false;
      if (!['ALL', 'DIRECT', 'RESELLERS'].includes(ownerFilter)) {
        const owner = (c.dono || c.reseller_username || '').toLowerCase();
        if (owner !== ownerFilter.toLowerCase() && String((c as any).owner_user_id || '') !== ownerFilter) return false;
      }
      if (serverFilter === 'NONE' && c.server_id) return false;
      if (serverFilter !== 'ALL' && serverFilter !== 'NONE') {
        if (String(c.server_id || '') !== serverFilter && (c.server_name || (c as any).server || '') !== serverFilter) return false;
      }
      if (packageFilter !== 'ALL') {
        if (String(c.package_id || '') !== packageFilter && (c.package_name || (c as any).package || '') !== packageFilter) return false;
      }
      if (statusFilter !== 'ALL' && String(c.status).toUpperCase() !== statusFilter) return false;
      if (q) {
        const hit =
          c.username.toLowerCase().includes(q) ||
          (c.name || '').toLowerCase().includes(q) ||
          (c.notes || '').toLowerCase().includes(q) ||
          (c.dono || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [customers, ownerFilter, serverFilter, packageFilter, statusFilter, searchQuery, profile]);

  useEffect(() => setVisible(PAGE), [ownerFilter, serverFilter, packageFilter, statusFilter, searchQuery]);

  // Seleção que sumiu da lista (cliente apagado) é descartada.
  useEffect(() => {
    setSelectedIds((prev) => {
      if (!prev.size) return prev;
      const ids = new Set(customers.map((c) => String(c.id)));
      const next = new Set([...prev].filter((id) => ids.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [customers]);

  const filteredIdSet = useMemo(() => new Set(filteredInternalCustomers.map((c) => String(c.id))), [filteredInternalCustomers]);
  const selectedInFilter = useMemo(() => [...selectedIds].filter((id) => filteredIdSet.has(id)).length, [selectedIds, filteredIdSet]);
  const hiddenSelected = selectedIds.size - selectedInFilter;
  const allFilteredSelected = filteredInternalCustomers.length > 0 && selectedInFilter === filteredInternalCustomers.length;

  const toggleSelectOne = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleSelectAllFiltered = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filteredIdSet.forEach((id) => next.delete(id));
      else filteredIdSet.forEach((id) => next.add(id));
      return next;
    });

  const keepOnlyFiltered = () => setSelectedIds((prev) => new Set([...prev].filter((id) => filteredIdSet.has(id))));

  const selectedCustomers = useMemo(() => customers.filter((c) => selectedIds.has(String(c.id))), [customers, selectedIds]);

  const changes = useMemo(() => {
    const list: string[] = [];
    if (targetServerId) list.push(`Servidor → ${serverName(targetServerId)}`);
    if (targetBouquetId) list.push(`Bouquet → ${bouquetName(targetBouquetId)}`);
    else if (targetServerId) list.push('Bouquet → o primeiro ativo do novo servidor, se o atual for de outro servidor');
    if (targetStatus) list.push(`Status → ${TARGET_STATUS_LABEL[targetStatus]}`);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetServerId, targetBouquetId, targetStatus, servers, bouquets]);

  const selectionBreakdown = useMemo(() => {
    const byServer = new Map<string, number>();
    selectedCustomers.forEach((c) => {
      const k = c.server_name || (c.server_id ? serverName(String(c.server_id)) : 'Sem servidor');
      byServer.set(k, (byServer.get(k) || 0) + 1);
    });
    return [...byServer.entries()].sort((a, b) => b[1] - a[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomers, servers]);

  const reviewInternal = () => {
    setInternalResult(null);
    if (!selectedIds.size) {
      setInternalResult({ ok: false, message: 'Selecione ao menos um cliente na tabela.' });
      return;
    }
    if (!targetServerId && !targetBouquetId && !targetStatus) {
      setInternalResult({ ok: false, message: 'Escolha ao menos um destino: Servidor, Bouquet ou Status.' });
      return;
    }
    setConfirmOpen(true);
  };

  const runInternal = async () => {
    const ids = [...selectedIds];
    setIsMigratingInternal(true);
    try {
      const payload: { line_ids: string[]; server_id?: string; bouquet_id?: string; status?: string } = { line_ids: ids };
      if (targetServerId) payload.server_id = targetServerId;
      if (targetBouquetId) payload.bouquet_id = targetBouquetId;
      if (targetStatus) payload.status = targetStatus;
      const res = await ssmediaService.bulkMigrateLines(payload);
      const migrated = Number(res?.migrated ?? 0);
      await refreshLiveData();
      setConfirmOpen(false);
      setSelectedIds(new Set());
      setInternalResult({
        ok: migrated > 0,
        message:
          migrated === ids.length
            ? `${migrated} cliente(s) migrado(s).`
            : `${migrated} de ${ids.length} cliente(s) migrado(s). Os outros não foram encontrados nesta franquia.`,
      });
    } catch (err) {
      setConfirmOpen(false);
      setInternalResult({ ok: false, message: errMsg(err, 'Falha ao executar a migração em lote.') });
    } finally {
      setIsMigratingInternal(false);
    }
  };

  /* ---------------- Aba 2: importação externa ---------------- */
  const [inputMode, setInputMode] = useState<'text' | 'file'>('text');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [extPackageId, setExtPackageId] = useState('');
  const [extServerId, setExtServerId] = useState('');
  const [extBouquetId, setExtBouquetId] = useState('');
  const [extDefaultDays, setExtDefaultDays] = useState(30);
  const [extScreens, setExtScreens] = useState(1);

  const [parsedClients, setParsedClients] = useState<ParsedExternalClient[]>([]);
  const [parseInfo, setParseInfo] = useState<Omit<ParseResult, 'rows'> | null>(null);
  const [rowFilter, setRowFilter] = useState<'all' | 'include' | 'exists' | 'error' | 'success'>('all');
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, ok: 0, fail: 0 });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (packages.length && !extPackageId) setExtPackageId(String(packages[0].id));
    if (servers.length && !extServerId) setExtServerId(String(servers[0].id));
  }, [packages, servers, extPackageId, extServerId]);

  const extBouquets = useMemo(() => bouquetsForServer(bouquets, extServerId), [bouquets, extServerId]);
  useEffect(() => {
    if (!bouquets.length) return;
    const next = pickBouquetForServer(bouquets, extServerId, extBouquetId);
    if (next !== extBouquetId) setExtBouquetId(next);
  }, [bouquets, extServerId, extBouquetId]);

  const existingUsernames = useMemo(() => new Set(customers.map((c) => c.username.toLowerCase())), [customers]);

  const analyze = (text: string) => {
    const { rows, ...info } = parseExternalInput(text, extDefaultDays || 30, existingUsernames);
    setParsedClients(rows);
    setParseInfo(info);
    setRowFilter('all');
    setProgress({ done: 0, total: 0, ok: 0, fail: 0 });
  };

  const readFile = (file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setRawText(content);
      analyze(content);
    };
    reader.readAsText(file);
  };

  const updateRow = (id: string, patch: Partial<ParsedExternalClient>) =>
    setParsedClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));

  const removeRow = (id: string) => setParsedClients((prev) => prev.filter((c) => c.id !== id));

  const counts = useMemo(() => {
    const c = { total: parsedClients.length, include: 0, exists: 0, expired: 0, generated: 0, success: 0, error: 0 };
    parsedClients.forEach((r) => {
      if (r.include && r.status !== 'success') c.include++;
      if (r.exists) c.exists++;
      if (r.expired) c.expired++;
      if (r.generatedPassword) c.generated++;
      if (r.status === 'success') c.success++;
      if (r.status === 'error') c.error++;
    });
    return c;
  }, [parsedClients]);

  const shownRows = useMemo(() => {
    switch (rowFilter) {
      case 'include':
        return parsedClients.filter((r) => r.include && r.status !== 'success');
      case 'exists':
        return parsedClients.filter((r) => r.exists);
      case 'error':
        return parsedClients.filter((r) => r.status === 'error');
      case 'success':
        return parsedClients.filter((r) => r.status === 'success');
      default:
        return parsedClients;
    }
  }, [parsedClients, rowFilter]);

  const setIncludeAll = (value: boolean, pred: (r: ParsedExternalClient) => boolean = () => true) =>
    setParsedClients((prev) => prev.map((r) => (r.status !== 'success' && pred(r) ? { ...r, include: value } : r)));

  const runImport = async (onlyFailed = false) => {
    const queue = parsedClients.filter((r) =>
      r.status === 'success' ? false : onlyFailed ? r.status === 'error' : r.include,
    );
    if (!queue.length) return;
    cancelRef.current = false;
    setIsImporting(true);
    setProgress({ done: 0, total: queue.length, ok: 0, fail: 0 });
    const baseDns = getResolvedDnsBaseUrl().replace(/\/+$/, '');
    const screens = Math.max(1, Number(extScreens) || 1);

    await runPool(
      queue,
      3,
      async (item) => {
        updateRow(item.id, { status: 'running', errorMessage: undefined });
        try {
          const line: any = await ssmediaService.createUnifiedLine({
            customer_name: item.username,
            username: item.username,
            password: item.password,
            secret: item.password,
            package_id: extPackageId || undefined,
            server_id: extServerId || undefined,
            bouquet_id: extBouquetId || undefined,
            duration_days: Math.max(1, item.days || extDefaultDays || 30),
            notes: item.notes,
            customer_phone: item.whatsapp,
            whatsapp: item.whatsapp,
            max_connections: screens,
            max_concurrent_sessions: screens,
          } as any);
          const u = line?.username || item.username;
          const p = line?.secret_plain || item.password;
          updateRow(item.id, {
            status: 'success',
            username: u,
            password: p,
            m3uUrl: `${baseDns}/get.php?username=${encodeURIComponent(u)}&password=${encodeURIComponent(p)}&type=m3u_plus&output=ts`,
          });
          setProgress((s) => ({ ...s, done: s.done + 1, ok: s.ok + 1 }));
        } catch (err) {
          updateRow(item.id, { status: 'error', errorMessage: errMsg(err, 'Erro ao criar a linha') });
          setProgress((s) => ({ ...s, done: s.done + 1, fail: s.fail + 1 }));
        }
      },
      () => cancelRef.current,
    );

    // Itens que ficaram presos em "running" por causa do cancelamento voltam para pendente.
    setParsedClients((prev) => prev.map((r) => (r.status === 'running' ? { ...r, status: 'pending' } : r)));
    setIsImporting(false);
    await refreshLiveData();
  };

  const exportResults = () => {
    downloadCsv(`migracao-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['usuario', 'senha', 'dias', 'status', 'erro', 'm3u'],
      ...parsedClients.map((r) => [
        r.username,
        r.password,
        String(r.days),
        r.status === 'success' ? 'criado' : r.status === 'error' ? 'erro' : r.include ? 'pendente' : 'ignorado',
        r.errorMessage || (r.exists ? 'já existe no painel' : ''),
        r.m3uUrl || '',
      ]),
    ]);
  };

  const copyM3u = (r: ParsedExternalClient) => {
    if (!r.m3uUrl) return;
    navigator.clipboard?.writeText(r.m3uUrl).catch(() => {});
    setCopiedId(r.id);
    setTimeout(() => setCopiedId((v) => (v === r.id ? null : v)), 1500);
  };

  const resetExternal = () => {
    setRawText('');
    setFileName(null);
    setParsedClients([]);
    setParseInfo(null);
    setProgress({ done: 0, total: 0, ok: 0, fail: 0 });
  };

  /* ---------------- Bloqueio ---------------- */
  if (!isMaster) {
    return (
      <div className={`max-w-md mx-auto mt-12 ${cardCls} p-8 text-center space-y-3`}>
        <Lock className="w-5 h-5 text-fg-subtle mx-auto" />
        <h1 className="text-base font-semibold text-fg">Só o administrador</h1>
        <p className="text-xs text-fg-muted leading-relaxed">
          A migração em lote e a importação de outros painéis ficam restritas ao administrador principal.
        </p>
        <Link to="/customers" className={`${ghostBtn} mt-2`}>
          Voltar para Clientes
        </Link>
      </div>
    );
  }

  const tabBtn = (key: 'internal' | 'external', label: string, count?: number) => (
    <button
      type="button"
      onClick={() => setActiveTab(key)}
      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
        activeTab === key ? 'bg-hover text-fg' : 'text-fg-muted hover:text-fg'
      }`}
    >
      {label}
      {count !== undefined && <span className="ml-1.5 text-fg-subtle tabular-nums">{count}</span>}
    </button>
  );

  const hasTargets = Boolean(targetServerId || targetBouquetId || targetStatus);

  return (
    <div className="space-y-5 text-fg-muted">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-fg">Migração de clientes</h1>
          <p className="text-xs text-fg-muted mt-1 max-w-2xl">
            Mova clientes do painel entre servidores e bouquets em lote, ou importe listas de outro painel (M3U, Xtream, TXT ou CSV)
            mantendo usuário e senha.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg border border-line bg-raised shrink-0">
          {tabBtn('internal', 'Clientes do painel', customers.length)}
          {tabBtn('external', 'Importar de outro painel')}
        </div>
      </div>

      {/* ================= ABA 1 ================= */}
      {activeTab === 'internal' && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
          <div className={`${cardCls} min-w-0`}>
            <SectionTitle
              n={1}
              title="Escolha os clientes"
              hint="Filtre e marque quem vai ser migrado. A seleção continua ao trocar o filtro."
              right={
                <button type="button" onClick={() => refreshLiveData()} className={ghostBtn}>
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin' : ''}`} />
                  Atualizar
                </button>
              }
            />

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={labelCls}>Carteira</label>
                  <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className={inputCls}>
                    <option value="ALL">Toda a rede</option>
                    <option value="DIRECT">Meus clientes diretos</option>
                    <option value="RESELLERS">Só clientes de revendas</option>
                    {resellers.map((r) => (
                      <option key={r.id} value={r.username}>
                        Revenda: {r.username}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Servidor atual</label>
                  <select value={serverFilter} onChange={(e) => setServerFilter(e.target.value)} className={inputCls}>
                    <option value="ALL">Todos</option>
                    <option value="NONE">Sem servidor</option>
                    {servers.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Pacote</label>
                  <select value={packageFilter} onChange={(e) => setPackageFilter(e.target.value)} className={inputCls}>
                    <option value="ALL">Todos</option>
                    {packages.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Status</label>
                  <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={inputCls}>
                    <option value="ALL">Todos</option>
                    {Object.entries(STATUS_INFO).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por usuário, nome, dono ou notas"
                  className={`${inputCls} pl-8`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <span className="text-fg-muted">
                  <span className="text-fg tabular-nums">{filteredInternalCustomers.length}</span> no filtro ·{' '}
                  <span className="text-fg tabular-nums">{selectedIds.size}</span> selecionado(s)
                </span>
                {hiddenSelected > 0 && (
                  <span className="inline-flex items-center gap-2 text-fg-muted">
                    <Dot cls="bg-warn" />
                    {hiddenSelected} selecionado(s) fora deste filtro
                    <button type="button" onClick={keepOnlyFiltered} className="underline underline-offset-2 hover:text-fg cursor-pointer">
                      manter só os do filtro
                    </button>
                  </span>
                )}
                {selectedIds.size > 0 && (
                  <button type="button" onClick={() => setSelectedIds(new Set())} className="ml-auto text-fg-muted hover:text-fg cursor-pointer">
                    Limpar seleção
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-line overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[11px] text-fg-subtle border-b border-line">
                    <th className="pl-5 pr-2 py-2.5 w-8">
                      <button
                        type="button"
                        onClick={toggleSelectAllFiltered}
                        className="text-fg-muted hover:text-fg cursor-pointer flex"
                        aria-label="Selecionar todos do filtro"
                      >
                        {allFilteredSelected ? (
                          <CheckSquare className="w-4 h-4 text-fg" />
                        ) : selectedInFilter > 0 ? (
                          <MinusSquare className="w-4 h-4 text-fg" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="px-2 py-2.5 font-medium">Usuário</th>
                    <th className="px-2 py-2.5 font-medium">Dono</th>
                    <th className="px-2 py-2.5 font-medium">Status</th>
                    <th className="px-2 py-2.5 font-medium">Pacote</th>
                    <th className="px-2 py-2.5 font-medium">Servidor</th>
                    <th className="px-2 pr-5 py-2.5 font-medium text-right">Vencimento</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredInternalCustomers.slice(0, visible).map((c) => {
                    const id = String(c.id);
                    const sel = selectedIds.has(id);
                    const st = STATUS_INFO[String(c.status).toUpperCase()];
                    const left = daysUntil(c.expires_at);
                    return (
                      <tr
                        key={id}
                        onClick={() => toggleSelectOne(id)}
                        className={`border-b border-line last:border-0 cursor-pointer transition-colors ${sel ? 'bg-hover' : 'hover:bg-hover/60'}`}
                      >
                        <td className="pl-5 pr-2 py-2">
                          {sel ? <CheckSquare className="w-4 h-4 text-fg" /> : <Square className="w-4 h-4 text-fg-subtle" />}
                        </td>
                        <td className="px-2 py-2">
                          <div className="text-fg font-medium">{c.username}</div>
                          {c.name && c.name !== c.username && <div className="text-[11px] text-fg-subtle truncate max-w-[180px]">{c.name}</div>}
                        </td>
                        <td className="px-2 py-2 text-fg-muted">{c.dono || c.reseller_username || '—'}</td>
                        <td className="px-2 py-2">
                          <span className="inline-flex items-center gap-1.5 text-fg-muted">
                            <Dot cls={st?.dot || 'bg-fg-subtle'} />
                            {st?.label || c.status}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-fg-muted truncate max-w-[160px]">{c.package_name || '—'}</td>
                        <td className="px-2 py-2 text-fg-muted">
                          {c.server_name || (c.server_id ? serverName(String(c.server_id)) : '—')}
                          {c.server_lock && <span className="ml-1.5 text-[10px] text-fg-subtle">fixo</span>}
                        </td>
                        <td className="px-2 pr-5 py-2 text-right tabular-nums">
                          <span className={left !== null && left < 0 ? 'text-danger' : left !== null && left <= 3 ? 'text-warn' : 'text-fg-muted'}>
                            {fmtDate(c.expires_at)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredInternalCustomers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-fg-subtle">
                        Nenhum cliente com esses filtros.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {filteredInternalCustomers.length > visible && (
                <div className="flex items-center justify-center gap-3 py-3 border-t border-line text-xs">
                  <span className="text-fg-subtle">
                    Mostrando {visible} de {filteredInternalCustomers.length}
                  </span>
                  <button type="button" onClick={() => setVisible((v) => v + PAGE)} className={ghostBtn}>
                    Mostrar mais {Math.min(PAGE, filteredInternalCustomers.length - visible)}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Destino */}
          <div className={`${cardCls} xl:sticky xl:top-4`}>
            <SectionTitle n={2} title="Destino" hint="Deixe em branco o que não deve mudar." />
            <div className="p-5 space-y-3.5">
              <div>
                <label className={labelCls}>Servidor</label>
                <select value={targetServerId} onChange={(e) => setTargetServerId(e.target.value)} className={inputCls}>
                  <option value="">Manter o atual</option>
                  {servers.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Bouquet</label>
                <select value={targetBouquetId} onChange={(e) => setTargetBouquetId(e.target.value)} className={inputCls}>
                  <option value="">{targetServerId ? 'Automático pelo servidor' : 'Manter o atual'}</option>
                  {targetBouquets.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                      {!b.server_id ? ' (global)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Status</label>
                <select value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)} className={inputCls}>
                  <option value="">Manter o atual</option>
                  <option value="active">Ativar</option>
                  <option value="suspended">Bloquear</option>
                </select>
              </div>

              <p className="text-[11px] text-fg-subtle leading-relaxed">
                Usuário, senha, vencimento e telas não mudam. Clientes com servidor fixo também são movidos.
              </p>

              {internalResult && (
                <Notice tone={internalResult.ok ? 'ok' : 'danger'} onClose={() => setInternalResult(null)}>
                  {internalResult.message}
                </Notice>
              )}

              <button
                type="button"
                onClick={reviewInternal}
                disabled={isMigratingInternal || !selectedIds.size || !hasTargets}
                className={`${primaryBtn} w-full`}
              >
                Revisar migração de {selectedIds.size || 0}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
          onClick={() => !isMigratingInternal && setConfirmOpen(false)}
        >
          <div className={`${cardCls} w-full max-w-md bg-panel`} onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-line">
              <h2 className="text-sm font-semibold text-fg">Confirmar migração</h2>
              <p className="text-xs text-fg-muted mt-0.5">
                {selectedIds.size} cliente(s) vão ser alterados agora. Os clientes conectados podem precisar reabrir o app.
              </p>
            </div>
            <div className="px-5 py-4 space-y-4 text-xs">
              <div>
                <div className="text-[11px] text-fg-subtle mb-1.5">O que muda</div>
                <ul className="space-y-1">
                  {changes.map((c) => (
                    <li key={c} className="flex items-start gap-2 text-fg">
                      <Dot cls="bg-fg mt-1.5" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
              {selectionBreakdown.length > 0 && (
                <div>
                  <div className="text-[11px] text-fg-subtle mb-1.5">Origem</div>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {selectionBreakdown.map(([name, n]) => (
                      <div key={name} className="flex items-center justify-between text-fg-muted">
                        <span className="truncate">{name}</span>
                        <span className="tabular-nums text-fg">{n}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-line">
              <button type="button" onClick={() => setConfirmOpen(false)} disabled={isMigratingInternal} className={ghostBtn}>
                Cancelar
              </button>
              <button type="button" onClick={runInternal} disabled={isMigratingInternal} className={primaryBtn}>
                {isMigratingInternal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Migrar {selectedIds.size}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ABA 2 ================= */}
      {activeTab === 'external' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
            <div className={cardCls}>
              <SectionTitle
                n={1}
                title="Cole ou envie a lista"
                hint="Uma conta por linha: links M3U/Xtream, usuario:senha, usuario;senha;dias ou CSV com cabeçalho."
                right={
                  <div className="flex items-center gap-1 p-0.5 rounded-md border border-line">
                    {(['text', 'file'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setInputMode(m)}
                        className={`px-2.5 py-1 rounded text-[11px] cursor-pointer ${inputMode === m ? 'bg-hover text-fg' : 'text-fg-muted hover:text-fg'}`}
                      >
                        {m === 'text' ? 'Colar texto' : 'Arquivo'}
                      </button>
                    ))}
                  </div>
                }
              />
              <div className="p-5 space-y-3">
                {inputMode === 'text' ? (
                  <textarea
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    rows={9}
                    spellCheck={false}
                    placeholder={
                      'usuario;senha;vencimento;whatsapp\njoao123;abc456;20/12/2026;5511999999999\nhttp://servidor:8080/get.php?username=maria&password=xyz&type=m3u_plus\npedro:senha789:30'
                    }
                    className={`${inputCls} font-mono text-[12px] leading-relaxed resize-y min-h-[180px]`}
                  />
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) readFile(f);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex flex-col items-center justify-center gap-2 min-h-[180px] rounded-lg border border-dashed cursor-pointer transition-colors ${
                      dragOver ? 'border-fg bg-hover' : 'border-line-strong hover:bg-hover/60'
                    }`}
                  >
                    <Upload className="w-5 h-5 text-fg-subtle" />
                    <div className="text-xs text-fg">{fileName || 'Arraste o arquivo aqui ou clique para escolher'}</div>
                    <div className="text-[11px] text-fg-subtle">.m3u, .txt ou .csv</div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".m3u,.m3u8,.txt,.csv,text/plain,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) readFile(f);
                        e.target.value = '';
                      }}
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => analyze(rawText)} disabled={!rawText.trim() || isImporting} className={primaryBtn}>
                    Analisar lista
                  </button>
                  {(rawText || parsedClients.length > 0) && (
                    <button type="button" onClick={resetExternal} disabled={isImporting} className={ghostBtn}>
                      Limpar
                    </button>
                  )}
                  {rawText && (
                    <span className="text-[11px] text-fg-subtle ml-auto tabular-nums">
                      {rawText.split(/\r?\n/).filter((l) => l.trim()).length} linha(s)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className={`${cardCls} xl:sticky xl:top-4`}>
              <SectionTitle n={2} title="Onde criar" hint="Vale para todas as contas importadas." />
              <div className="p-5 space-y-3.5">
                <div>
                  <label className={labelCls}>Pacote</label>
                  <select value={extPackageId} onChange={(e) => setExtPackageId(e.target.value)} className={inputCls}>
                    {packages.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Servidor</label>
                  <select value={extServerId} onChange={(e) => setExtServerId(e.target.value)} className={inputCls}>
                    {servers.map((s) => (
                      <option key={s.id} value={String(s.id)}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Bouquet</label>
                  <select value={extBouquetId} onChange={(e) => setExtBouquetId(e.target.value)} className={inputCls}>
                    {extBouquets.length === 0 && <option value="">Sem bouquet</option>}
                    {extBouquets.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}
                        {!b.server_id ? ' (global)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Dias padrão</label>
                    <input
                      type="number"
                      min={1}
                      value={extDefaultDays}
                      onChange={(e) => setExtDefaultDays(Math.max(1, Number(e.target.value) || 1))}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Telas</label>
                    <input
                      type="number"
                      min={1}
                      value={extScreens}
                      onChange={(e) => setExtScreens(Math.max(1, Number(e.target.value) || 1))}
                      className={inputCls}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-fg-subtle leading-relaxed">
                  "Dias padrão" vale para linhas sem vencimento e para as já vencidas que você marcar. Cada conta usa os créditos do pacote.
                </p>
              </div>
            </div>
          </div>

          {parseInfo && (
            <div className={cardCls}>
              <SectionTitle
                n={3}
                title="Revise e importe"
                hint={parseInfo.headerDetected ? 'Cabeçalho CSV reconhecido.' : undefined}
                right={
                  <div className="flex items-center gap-2">
                    {counts.success + counts.error > 0 && (
                      <button type="button" onClick={exportResults} className={ghostBtn}>
                        <Download className="w-3.5 h-3.5" />
                        Exportar CSV
                      </button>
                    )}
                  </div>
                }
              />

              <div className="p-5 space-y-4">
                {/* Resumo */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-px bg-line border border-line rounded-lg overflow-hidden">
                  {[
                    { k: 'all', label: 'Contas', v: counts.total },
                    { k: 'include', label: 'Para importar', v: counts.include },
                    { k: 'exists', label: 'Já existem', v: counts.exists, dot: counts.exists ? 'bg-warn' : '' },
                    { k: 'success', label: 'Criadas', v: counts.success, dot: counts.success ? 'bg-ok' : '' },
                    { k: 'error', label: 'Com erro', v: counts.error, dot: counts.error ? 'bg-danger' : '' },
                    { k: '', label: 'Ignoradas na leitura', v: parseInfo.invalid + parseInfo.duplicates },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      disabled={!s.k}
                      onClick={() => s.k && setRowFilter(s.k as any)}
                      className={`text-left px-3.5 py-2.5 bg-raised transition-colors ${s.k ? 'cursor-pointer hover:bg-hover' : 'cursor-default'} ${
                        rowFilter === s.k ? 'bg-hover' : ''
                      }`}
                    >
                      <div className="text-[11px] text-fg-subtle flex items-center gap-1.5">
                        {s.dot && <Dot cls={s.dot} />}
                        {s.label}
                      </div>
                      <div className="text-base font-semibold text-fg tabular-nums mt-0.5">{s.v}</div>
                    </button>
                  ))}
                </div>

                {(counts.exists > 0 || counts.expired > 0 || counts.generated > 0 || parseInfo.invalid > 0 || parseInfo.duplicates > 0) && (
                  <div className="space-y-2">
                    {counts.exists > 0 && (
                      <Notice tone="warn">
                        {counts.exists} usuário(s) já existem neste painel e ficaram desmarcados para não dar erro de duplicidade.
                      </Notice>
                    )}
                    {counts.expired > 0 && (
                      <Notice tone="warn">
                        {counts.expired} conta(s) já estavam vencidas na origem e ficaram desmarcadas. Se marcar, entram com {extDefaultDays} dia(s).{' '}
                        <button
                          type="button"
                          onClick={() => setIncludeAll(true, (r) => r.expired && !r.exists)}
                          className="underline underline-offset-2 hover:text-fg cursor-pointer"
                        >
                          marcar vencidas
                        </button>
                      </Notice>
                    )}
                    {counts.generated > 0 && (
                      <Notice tone="muted">{counts.generated} linha(s) vieram sem senha. O painel gerou uma senha de 6 números para elas.</Notice>
                    )}
                    {(parseInfo.invalid > 0 || parseInfo.duplicates > 0) && (
                      <Notice tone="muted">
                        {parseInfo.invalid > 0 && `${parseInfo.invalid} linha(s) sem usuário reconhecível. `}
                        {parseInfo.duplicates > 0 && `${parseInfo.duplicates} usuário(s) repetido(s) na lista foram contados uma vez só.`}
                      </Notice>
                    )}
                  </div>
                )}

                {progress.total > 0 && (
                  <ProgressBar
                    done={progress.done}
                    total={progress.total}
                    label={
                      isImporting
                        ? `Criando contas · ${progress.ok} ok, ${progress.fail} com erro`
                        : `Concluído · ${progress.ok} criada(s), ${progress.fail} com erro${progress.done < progress.total ? ', cancelado' : ''}`
                    }
                  />
                )}

                {/* Ações */}
                <div className="flex flex-wrap items-center gap-2">
                  {!isImporting ? (
                    <>
                      <button type="button" onClick={() => runImport(false)} disabled={!counts.include} className={primaryBtn}>
                        <Upload className="w-3.5 h-3.5" />
                        Importar {counts.include} conta(s)
                      </button>
                      {counts.error > 0 && (
                        <button type="button" onClick={() => runImport(true)} className={ghostBtn}>
                          <RotateCcw className="w-3.5 h-3.5" />
                          Tentar de novo as {counts.error} com erro
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" onClick={() => (cancelRef.current = true)} className={ghostBtn}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Parar depois das atuais
                    </button>
                  )}
                  <div className="ml-auto flex items-center gap-3 text-[11px]">
                    <button type="button" disabled={isImporting} onClick={() => setIncludeAll(true, (r) => !r.exists)} className="text-fg-muted hover:text-fg cursor-pointer disabled:opacity-40">
                      Marcar todas
                    </button>
                    <button type="button" disabled={isImporting} onClick={() => setIncludeAll(false)} className="text-fg-muted hover:text-fg cursor-pointer disabled:opacity-40">
                      Desmarcar todas
                    </button>
                  </div>
                </div>
              </div>

              {/* Tabela */}
              <div className="border-t border-line overflow-x-auto max-h-[560px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-raised z-[1]">
                    <tr className="text-left text-[11px] text-fg-subtle border-b border-line">
                      <th className="pl-5 pr-2 py-2.5 w-8" />
                      <th className="px-2 py-2.5 font-medium">Usuário</th>
                      <th className="px-2 py-2.5 font-medium">Senha</th>
                      <th className="px-2 py-2.5 font-medium w-20">Dias</th>
                      <th className="px-2 py-2.5 font-medium">Notas</th>
                      <th className="px-2 py-2.5 font-medium">Situação</th>
                      <th className="px-2 pr-5 py-2.5 w-16" />
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.map((r) => {
                      const locked = isImporting || r.status === 'success' || r.status === 'running';
                      return (
                        <tr key={r.id} className={`border-b border-line last:border-0 ${r.include || r.status === 'success' ? '' : 'opacity-55'}`}>
                          <td className="pl-5 pr-2 py-1.5">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => updateRow(r.id, { include: !r.include })}
                              className="flex cursor-pointer disabled:cursor-default"
                              aria-label={r.include ? 'Não importar' : 'Importar'}
                            >
                              {r.status === 'success' || r.include ? (
                                <CheckSquare className="w-4 h-4 text-fg" />
                              ) : (
                                <Square className="w-4 h-4 text-fg-subtle" />
                              )}
                            </button>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              value={r.username}
                              disabled={locked}
                              onChange={(e) => {
                                const username = cleanUser(e.target.value);
                                updateRow(r.id, { username, exists: existingUsernames.has(username.toLowerCase()) });
                              }}
                              className="w-full min-w-[120px] bg-transparent border border-transparent hover:border-line focus:border-line-strong rounded px-1.5 py-1 text-fg font-medium outline-none disabled:hover:border-transparent"
                            />
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                value={r.password}
                                disabled={locked}
                                onChange={(e) => updateRow(r.id, { password: e.target.value, generatedPassword: false })}
                                className="w-full min-w-[100px] bg-transparent border border-transparent hover:border-line focus:border-line-strong rounded px-1.5 py-1 font-mono text-fg-muted outline-none disabled:hover:border-transparent"
                              />
                              {r.generatedPassword && <span className="text-[10px] text-fg-subtle shrink-0">gerada</span>}
                            </div>
                          </td>
                          <td className="px-2 py-1.5">
                            <input
                              type="number"
                              min={1}
                              value={r.days}
                              disabled={locked}
                              onChange={(e) => updateRow(r.id, { days: Math.max(1, Number(e.target.value) || 1) })}
                              className="w-16 bg-transparent border border-transparent hover:border-line focus:border-line-strong rounded px-1.5 py-1 text-fg-muted tabular-nums outline-none disabled:hover:border-transparent"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-fg-subtle truncate max-w-[200px]" title={r.notes}>
                            {r.notes}
                          </td>
                          <td className="px-2 py-1.5">
                            {r.status === 'success' ? (
                              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                                <Dot cls="bg-ok" /> Criada
                              </span>
                            ) : r.status === 'running' ? (
                              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                                <Loader2 className="w-3 h-3 animate-spin" /> Criando
                              </span>
                            ) : r.status === 'error' ? (
                              <span className="inline-flex items-start gap-1.5 text-fg-muted max-w-[240px]" title={r.errorMessage}>
                                <Dot cls="bg-danger mt-1.5" />
                                <span className="line-clamp-2">{r.errorMessage}</span>
                              </span>
                            ) : r.exists ? (
                              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                                <Dot cls="bg-warn" /> Já existe
                              </span>
                            ) : r.expired ? (
                              <span className="inline-flex items-center gap-1.5 text-fg-muted">
                                <Dot cls="bg-warn" /> Vencida na origem
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-fg-subtle">
                                <Dot cls="bg-fg-subtle" /> {r.include ? 'Pendente' : 'Ignorada'}
                              </span>
                            )}
                          </td>
                          <td className="px-2 pr-5 py-1.5">
                            <div className="flex items-center justify-end gap-1">
                              {r.m3uUrl && (
                                <button
                                  type="button"
                                  onClick={() => copyM3u(r)}
                                  className="p-1 rounded text-fg-muted hover:text-fg hover:bg-hover cursor-pointer"
                                  title="Copiar M3U"
                                >
                                  {copiedId === r.id ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              )}
                              {r.status !== 'success' && (
                                <button
                                  type="button"
                                  disabled={isImporting}
                                  onClick={() => removeRow(r.id)}
                                  className="p-1 rounded text-fg-subtle hover:text-fg hover:bg-hover cursor-pointer disabled:opacity-40"
                                  title="Tirar da lista"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {shownRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-5 py-10 text-center text-fg-subtle">
                          {parsedClients.length ? 'Nada neste filtro.' : 'Nenhuma conta reconhecida na lista.'}
                        </td>
                      </tr>
                    )}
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

export default CustomersMigration;
