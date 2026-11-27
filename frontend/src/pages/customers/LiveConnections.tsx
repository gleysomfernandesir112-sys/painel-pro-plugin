import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { RefreshCw, Search, Power, X, Check, Square, CheckSquare, MinusSquare, Copy } from 'lucide-react';

/*
 * Conexões ativas.
 * Tudo aqui vem de /api/v1/sessions (id, linha, usuário, conteúdo, tipo, IP, início)
 * cruzado com a linha do cliente (nome, revenda, servidor, limite de telas).
 * Campo que a API não manda aparece como "—"; nunca inventamos valor.
 */

const inputCls =
  'w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg outline-none focus:border-line-strong transition-colors';
const cardCls = 'bg-raised border border-line rounded-[10px]';
const ghostBtn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-xs text-fg-muted hover:text-fg hover:bg-hover transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer';
const dangerBtn =
  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-line text-[11px] text-fg-muted hover:text-danger hover:border-danger/40 transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer';

type TypeFilter = 'all' | 'live' | 'movie' | 'series';
type ViewMode = 'sessions' | 'clients';
type SortMode = 'recent' | 'longest' | 'name';

const AUTO_KEY = 'ppro_live_auto_refresh';
const AUTO_MS = 15_000;

const TYPE_LABEL: Record<string, string> = { live: 'Ao vivo', movie: 'Filme', series: 'Série' };
const normType = (t: any): 'live' | 'movie' | 'series' => (t === 'movie' || t === 'series' ? t : 'live');

function ts(v: any): number | null {
  if (!v) return null;
  const n = new Date(v).getTime();
  return isNaN(n) ? null : n;
}

function fmtDuration(ms: number | null): string {
  if (ms == null || ms < 0) return '—';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${pad(m)}m` : `${pad(m)}:${pad(sec)}`;
}

function fmtClock(v: number | null): string {
  if (v == null) return '—';
  const d = new Date(v);
  const sameDay = new Date().toDateString() === d.toDateString();
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? hm : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hm}`;
}

function fmtAgo(v: number | null, now: number): string {
  if (v == null) return 'carregando';
  const s = Math.max(0, Math.round((now - v) / 1000));
  if (s < 5) return 'agora';
  if (s < 60) return `há ${s}s`;
  return `há ${Math.round(s / 60)} min`;
}

interface Row {
  id: string;
  lineKey: string;
  username: string;
  name: string;
  owner: string;
  server: string;
  title: string;
  type: 'live' | 'movie' | 'series';
  ip: string;
  started: number | null;
  /** null = linha não encontrada na carteira; limite desconhecido */
  max: number | null;
  lineSessions: number;
  lineIps: number;
}

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

const Notice: React.FC<{ tone: 'ok' | 'danger' | 'warn'; children: React.ReactNode; onClose?: () => void }> = ({ tone, children, onClose }) => (
  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-xs text-fg-muted">
    <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${tone === 'ok' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : 'bg-danger'}`} />
    <div className="flex-1 min-w-0 leading-relaxed">{children}</div>
    {onClose && (
      <button type="button" onClick={onClose} className="text-fg-subtle hover:text-fg cursor-pointer" aria-label="Fechar aviso">
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: React.ReactNode; dot?: string; active?: boolean; onClick?: () => void }> = ({
  label,
  value,
  hint,
  dot,
  active,
  onClick,
}) => {
  const Tag: any = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left px-4 py-3 min-w-0 ${onClick ? 'cursor-pointer hover:bg-hover transition-colors' : ''} ${active ? 'bg-hover' : ''}`}
    >
      <div className="flex items-center gap-1.5 text-[11px] text-fg-subtle">
        {dot && <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />}
        {label}
      </div>
      <div className="text-lg font-semibold text-fg tabular-nums mt-0.5">{value}</div>
      {hint && <div className="text-[11px] text-fg-subtle truncate">{hint}</div>}
    </Tag>
  );
};

const TypeTag: React.FC<{ type: string }> = ({ type }) => (
  <span className="px-1.5 py-px rounded border border-line text-[10px] text-fg-muted shrink-0">{TYPE_LABEL[type] || TYPE_LABEL.live}</span>
);

const Dash = () => <span className="text-fg-subtle">—</span>;

/** Derrubar com confirmação em dois cliques (sem window.confirm). */
const DropButton: React.FC<{ busy: boolean; label?: string; onConfirm: () => void }> = ({ busy, label = 'Derrubar', onConfirm }) => {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  if (busy) {
    return (
      <span className={dangerBtn}>
        <RefreshCw className="w-3 h-3 animate-spin" />
        Encerrando
      </span>
    );
  }
  if (armed) {
    return (
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          onClick={() => {
            setArmed(false);
            onConfirm();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-danger text-white text-[11px] font-semibold cursor-pointer"
        >
          <Check className="w-3 h-3" />
          Confirmar
        </button>
        <button type="button" onClick={() => setArmed(false)} className="p-1 text-fg-subtle hover:text-fg cursor-pointer" aria-label="Cancelar">
          <X className="w-3.5 h-3.5" />
        </button>
      </span>
    );
  }
  return (
    <button type="button" onClick={() => setArmed(true)} className={dangerBtn}>
      <Power className="w-3 h-3" />
      {label}
    </button>
  );
};

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export const LiveConnections: React.FC = () => {
  const { liveConnections, customers, refreshSessions, sessionsUpdatedAt, disconnectLiveConnection } = useSigmaStore();

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [view, setView] = useState<ViewMode>('sessions');
  const [sort, setSort] = useState<SortMode>('recent');
  const [query, setQuery] = useState('');
  const [serverFilter, setServerFilter] = useState('ALL');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [flagFilter, setFlagFilter] = useState<'none' | 'over' | 'ips'>('none');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'danger' | 'warn' } | null>(null);
  const [auto, setAuto] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const [now, setNow] = useState(() => Date.now());

  const flash = (text: string, tone: 'ok' | 'danger' | 'warn' = 'ok') => {
    setNotice({ text, tone });
    setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), 5000);
  };

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshSessions();
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e?.message || 'Não consegui ler as conexões agora.');
    } finally {
      setRefreshing(false);
    }
  }, [refreshSessions]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    try {
      localStorage.setItem(AUTO_KEY, auto ? '1' : '0');
    } catch {}
    if (!auto) return;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      refreshSessions()
        .then(() => setLoadError(null))
        .catch((e: any) => setLoadError(e?.message || 'Não consegui ler as conexões agora.'));
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [auto, refreshSessions]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  /* ---------------- Cruza sessão com a linha do cliente ---------------- */

  const custById = useMemo(() => {
    const m = new Map<string, any>();
    for (const c of customers as any[]) if (c.id) m.set(String(c.id), c);
    return m;
  }, [customers]);
  const custByUser = useMemo(() => {
    const m = new Map<string, any>();
    for (const c of customers as any[]) if (c.username) m.set(String(c.username).toLowerCase(), c);
    return m;
  }, [customers]);

  const rows: Row[] = useMemo(() => {
    const base: Row[] = (liveConnections as any[]).map((s) => {
      const cust = (s.line_id && custById.get(String(s.line_id))) || custByUser.get(String(s.username || '').toLowerCase());
      const maxRaw = Number(cust?.max_connections);
      return {
        id: String(s.id),
        lineKey: String(s.line_id || cust?.id || s.username),
        username: String(s.username || cust?.username || ''),
        name: String(cust?.name || ''),
        owner: String(cust?.dono || ''),
        server: String(cust?.server_name || ''),
        title: String(s.stream_title || s.channel_name || ''),
        type: normType(s.type),
        ip: String(s.ip_address || s.ip || ''),
        started: ts(s.started_at || s.connected_at),
        max: cust && maxRaw > 0 ? maxRaw : null,
        lineSessions: 0,
        lineIps: 0,
      };
    });
    const perLine = new Map<string, { n: number; ips: Set<string> }>();
    for (const r of base) {
      const g = perLine.get(r.lineKey) || { n: 0, ips: new Set<string>() };
      g.n += 1;
      if (r.ip) g.ips.add(r.ip);
      perLine.set(r.lineKey, g);
    }
    for (const r of base) {
      const g = perLine.get(r.lineKey)!;
      r.lineSessions = g.n;
      r.lineIps = g.ips.size;
    }
    return base;
  }, [liveConnections, custById, custByUser]);

  const counts = useMemo(() => {
    const c = { all: rows.length, live: 0, movie: 0, series: 0 };
    for (const r of rows) c[r.type] += 1;
    return c;
  }, [rows]);

  const lines = useMemo(() => new Set(rows.map((r) => r.lineKey)), [rows]);
  const overLines = useMemo(() => new Set(rows.filter((r) => r.max != null && r.lineSessions > r.max).map((r) => r.lineKey)), [rows]);
  const ipLines = useMemo(() => new Set(rows.filter((r) => r.lineIps > 1).map((r) => r.lineKey)), [rows]);

  const serverOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.server).filter(Boolean))).sort(), [rows]);
  const ownerOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.owner).filter(Boolean))).sort(), [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (serverFilter !== 'ALL' && r.server !== serverFilter) return false;
      if (ownerFilter !== 'ALL' && r.owner !== ownerFilter) return false;
      if (flagFilter === 'over' && !overLines.has(r.lineKey)) return false;
      if (flagFilter === 'ips' && !ipLines.has(r.lineKey)) return false;
      if (q && ![r.username, r.name, r.title, r.ip, r.owner, r.server].some((v) => v.toLowerCase().includes(q))) return false;
      return true;
    });
    if (sort === 'recent') list.sort((a, b) => (b.started ?? 0) - (a.started ?? 0));
    else if (sort === 'longest') list.sort((a, b) => (a.started ?? Infinity) - (b.started ?? Infinity));
    else list.sort((a, b) => (a.name || a.username).localeCompare(b.name || b.username, 'pt-BR'));
    return list;
  }, [rows, typeFilter, serverFilter, ownerFilter, flagFilter, query, sort, overLines, ipLines]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of filtered) {
      const g = m.get(r.lineKey) || [];
      g.push(r);
      m.set(r.lineKey, g);
    }
    return Array.from(m.values());
  }, [filtered]);

  useEffect(() => {
    setSelected((prev) => {
      const alive = new Set(rows.map((r) => r.id));
      const next = new Set(Array.from(prev).filter((id) => alive.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [rows]);

  /* ---------------- Ações ---------------- */

  const dropMany = async (targets: Row[]) => {
    if (!targets.length) return;
    setBusy((b) => new Set([...Array.from(b), ...targets.map((t) => t.id)]));
    let ok = 0;
    let fail = 0;
    let lastErr = '';
    for (const t of targets) {
      try {
        await disconnectLiveConnection(t.id, t.username);
        ok += 1;
      } catch (e: any) {
        fail += 1;
        lastErr = e?.message || '';
      }
    }
    setBusy((b) => {
      const n = new Set(b);
      targets.forEach((t) => n.delete(t.id));
      return n;
    });
    setSelected((s) => {
      const n = new Set(s);
      targets.forEach((t) => n.delete(t.id));
      return n;
    });
    if (fail === 0) flash(ok === 1 ? `Conexão de @${targets[0].username} encerrada.` : `${ok} conexões encerradas.`);
    else flash(`${ok} encerrada(s), ${fail} não encerrada(s)${lastErr ? `: ${lastErr}` : ''}.`, 'danger');
    refreshSessions().catch(() => {});
  };

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => flash(`IP ${text} copiado.`),
      () => {}
    );
  };

  const filteredIds = filtered.map((r) => r.id);
  const selInFilter = filteredIds.filter((id) => selected.has(id)).length;
  const allSel = filteredIds.length > 0 && selInFilter === filteredIds.length;
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allSel) filteredIds.forEach((id) => n.delete(id));
      else filteredIds.forEach((id) => n.add(id));
      return n;
    });
  const toggleOne = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const hasFilters = typeFilter !== 'all' || serverFilter !== 'ALL' || ownerFilter !== 'ALL' || flagFilter !== 'none' || query.trim() !== '';
  const clearFilters = () => {
    setTypeFilter('all');
    setServerFilter('ALL');
    setOwnerFilter('ALL');
    setFlagFilter('none');
    setQuery('');
  };

  const loaded = sessionsUpdatedAt != null;
  const stale = loaded && now - (sessionsUpdatedAt as number) > AUTO_MS * 3;

  /* ---------------- Render ---------------- */

  const typeBtn = (key: TypeFilter, label: string, n: number) => (
    <button
      key={key}
      type="button"
      onClick={() => setTypeFilter(key)}
      className={`px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
        typeFilter === key ? 'bg-hover text-fg' : 'text-fg-muted hover:text-fg'
      }`}
    >
      {label}
      <span className="text-[10px] text-fg-subtle tabular-nums">{n}</span>
    </button>
  );

  const clientCell = (r: Row) => {
    const hasName = r.name && r.name !== r.username;
    return (
      <div className="min-w-0">
        <div className="text-xs text-fg truncate">{hasName ? r.name : r.username ? `@${r.username}` : '—'}</div>
        {(hasName || r.owner) && (
          <div className="text-[11px] text-fg-subtle truncate">
            {hasName && <span className="font-mono">@{r.username}</span>}
            {hasName && r.owner && ' · '}
            {r.owner}
          </div>
        )}
      </div>
    );
  };

  const screensCell = (r: Row) => {
    if (r.max == null) {
      return (
        <span className="tabular-nums text-xs text-fg-muted" title="Linha fora da sua carteira: limite de telas desconhecido">
          {r.lineSessions}
        </span>
      );
    }
    const over = r.lineSessions > r.max;
    return (
      <span
        className={`inline-flex items-center gap-1.5 tabular-nums text-xs ${over ? 'text-warn' : 'text-fg-muted'}`}
        title={over ? `Usando ${r.lineSessions} telas com limite de ${r.max}` : `${r.lineSessions} de ${r.max} tela(s)`}
      >
        {over && <span className="w-1.5 h-1.5 rounded-full bg-warn" />}
        {r.lineSessions}/{r.max}
      </span>
    );
  };

  const ipCell = (r: Row) =>
    r.ip ? (
      <button
        type="button"
        onClick={() => copy(r.ip)}
        className="group inline-flex items-center gap-1.5 font-mono text-[11px] text-fg-muted hover:text-fg cursor-pointer"
        title={r.lineIps > 1 ? `Esta linha está em ${r.lineIps} IPs diferentes agora` : 'Copiar IP'}
      >
        {r.lineIps > 1 && <span className="w-1.5 h-1.5 rounded-full bg-warn shrink-0" />}
        {r.ip}
        <Copy className="w-3 h-3 opacity-0 group-hover:opacity-60" />
      </button>
    ) : (
      <Dash />
    );

  const titleCell = (r: Row) => (r.title ? <span className="text-fg truncate" title={r.title}>{r.title}</span> : <Dash />);

  return (
    <div className="space-y-5 text-fg-muted">
      {/* Cabeçalho */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-fg">Conexões ativas</h1>
          <p className="text-xs text-fg-muted mt-1 max-w-2xl">
            Quem está assistindo agora, o quê e de onde. Derrube conexões e ache linhas acima do limite de telas ou abertas em vários IPs.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-subtle tabular-nums" title="Última leitura das conexões">
            <span className={`w-1.5 h-1.5 rounded-full ${loadError || stale ? 'bg-warn' : auto && loaded ? 'bg-ok' : 'bg-fg-subtle'}`} />
            {fmtAgo(sessionsUpdatedAt, now)}
          </span>
          <button
            type="button"
            onClick={() => setAuto((a) => !a)}
            className={`${ghostBtn} ${auto ? 'text-fg' : ''}`}
            title={auto ? 'Atualizando a cada 15s. Clique para pausar.' : 'Atualização automática pausada'}
          >
            {auto ? 'Auto 15s' : 'Auto pausado'}
          </button>
          <button type="button" onClick={refresh} disabled={refreshing} className={ghostBtn}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {loadError && <Notice tone="danger">Falha ao ler as conexões: {loadError}</Notice>}
      {notice && (
        <Notice tone={notice.tone} onClose={() => setNotice(null)}>
          {notice.text}
        </Notice>
      )}

      {/* Resumo */}
      <div className={`${cardCls} grid grid-cols-2 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-line overflow-hidden`}>
        <Stat label="Conexões" value={loaded ? counts.all : '—'} hint={`${lines.size} cliente(s)`} dot={counts.all ? 'bg-ok' : undefined} />
        <Stat label="Ao vivo" value={loaded ? counts.live : '—'} active={typeFilter === 'live'} onClick={() => setTypeFilter(typeFilter === 'live' ? 'all' : 'live')} />
        <Stat
          label="Filmes e séries"
          value={loaded ? counts.movie + counts.series : '—'}
          hint={`${counts.movie} filme(s) · ${counts.series} série(s)`}
          active={typeFilter === 'movie' || typeFilter === 'series'}
          onClick={() => setTypeFilter(typeFilter === 'movie' ? 'series' : typeFilter === 'series' ? 'all' : 'movie')}
        />
        <Stat
          label="Acima do limite"
          value={loaded ? overLines.size : '—'}
          hint="linhas com mais telas que o plano"
          dot={overLines.size ? 'bg-warn' : undefined}
          active={flagFilter === 'over'}
          onClick={() => setFlagFilter(flagFilter === 'over' ? 'none' : 'over')}
        />
        <Stat
          label="Vários IPs"
          value={loaded ? ipLines.size : '—'}
          hint="mesma linha em IPs diferentes"
          dot={ipLines.size ? 'bg-warn' : undefined}
          active={flagFilter === 'ips'}
          onClick={() => setFlagFilter(flagFilter === 'ips' ? 'none' : 'ips')}
        />
      </div>

      {/* Lista */}
      <div className={`${cardCls} min-w-0`}>
        <div className="flex flex-col xl:flex-row xl:items-center gap-3 px-4 py-3 border-b border-line">
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg border border-line bg-canvas self-start max-w-full overflow-x-auto">
            {typeBtn('all', 'Todos', counts.all)}
            {typeBtn('live', 'Ao vivo', counts.live)}
            {typeBtn('movie', 'Filmes', counts.movie)}
            {typeBtn('series', 'Séries', counts.series)}
          </div>
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar cliente, canal, IP ou revenda"
              className={`${inputCls} pl-8`}
            />
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            {serverOptions.length > 1 && (
              <select value={serverFilter} onChange={(e) => setServerFilter(e.target.value)} className={`${inputCls} sm:w-auto`}>
                <option value="ALL">Todos os servidores</option>
                {serverOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
            {ownerOptions.length > 1 && (
              <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className={`${inputCls} sm:w-auto`}>
                <option value="ALL">Toda a rede</option>
                {ownerOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} className={`${inputCls} sm:w-auto`}>
              <option value="recent">Mais recentes</option>
              <option value="longest">Mais tempo assistindo</option>
              <option value="name">Cliente A–Z</option>
            </select>
            <div className="flex items-center gap-0.5 p-0.5 rounded-lg border border-line bg-canvas">
              {(['sessions', 'clients'] as ViewMode[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`px-2.5 py-1 rounded-md text-xs cursor-pointer whitespace-nowrap ${view === v ? 'bg-hover text-fg' : 'text-fg-muted hover:text-fg'}`}
                >
                  {v === 'sessions' ? 'Por conexão' : 'Por cliente'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {(selected.size > 0 || hasFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-line text-[11px]">
            <div className="flex items-center gap-3">
              {hasFilters && (
                <>
                  <span className="text-fg-subtle tabular-nums">
                    {filtered.length} de {rows.length} conexão(ões)
                  </span>
                  <button type="button" onClick={clearFilters} className="text-fg-muted hover:text-fg hover:underline underline-offset-2 cursor-pointer">
                    Limpar filtros
                  </button>
                </>
              )}
            </div>
            {selected.size > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-fg tabular-nums">{selected.size} selecionada(s)</span>
                <button type="button" onClick={() => setSelected(new Set())} className="text-fg-muted hover:text-fg cursor-pointer">
                  Limpar
                </button>
                <DropButton
                  busy={rows.some((r) => selected.has(r.id) && busy.has(r.id))}
                  label={`Derrubar ${selected.size}`}
                  onConfirm={() => dropMany(rows.filter((r) => selected.has(r.id)))}
                />
              </div>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-2">
            <div className="w-2 h-2 rounded-full bg-fg-subtle/50 mx-auto" />
            <div className="text-sm text-fg">
              {!loaded ? 'Lendo conexões…' : rows.length === 0 ? 'Ninguém assistindo agora' : 'Nada com esses filtros'}
            </div>
            {loaded && (
              <p className="text-xs text-fg-subtle max-w-sm mx-auto">
                {rows.length === 0
                  ? 'Assim que um cliente abrir um canal, filme ou série, a conexão aparece aqui.'
                  : 'Ajuste a busca ou limpe os filtros para ver todas as conexões.'}
              </p>
            )}
            {loaded && rows.length > 0 && (
              <div className="pt-2">
                <button type="button" onClick={clearFilters} className={ghostBtn}>
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        ) : view === 'sessions' ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-fg-subtle border-b border-line">
                  <tr>
                    <th className="w-10 pl-4 py-2.5">
                      <button type="button" onClick={toggleAll} className="text-fg-subtle hover:text-fg cursor-pointer align-middle" aria-label="Selecionar todas">
                        {allSel ? <CheckSquare className="w-3.5 h-3.5" /> : selInFilter > 0 ? <MinusSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                      </button>
                    </th>
                    <th className="py-2.5 pr-4 font-medium">Cliente</th>
                    <th className="py-2.5 pr-4 font-medium">Assistindo</th>
                    <th className="py-2.5 pr-4 font-medium hidden xl:table-cell">Servidor</th>
                    <th className="py-2.5 pr-4 font-medium">IP</th>
                    <th className="py-2.5 pr-4 font-medium">Telas</th>
                    <th className="py-2.5 pr-4 font-medium">Tempo</th>
                    <th className="py-2.5 pr-4" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((r) => {
                    const sel = selected.has(r.id);
                    return (
                      <tr key={r.id} className={`transition-colors ${sel ? 'bg-hover' : 'hover:bg-hover/60'}`}>
                        <td className="pl-4 py-2.5">
                          <button type="button" onClick={() => toggleOne(r.id)} className={`cursor-pointer align-middle ${sel ? 'text-fg' : 'text-fg-subtle hover:text-fg'}`} aria-label="Selecionar">
                            {sel ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="py-2.5 pr-4 max-w-[220px]">{clientCell(r)}</td>
                        <td className="py-2.5 pr-4 max-w-[320px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <TypeTag type={r.type} />
                            {titleCell(r)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 hidden xl:table-cell text-fg-muted truncate max-w-[160px]">{r.server || <Dash />}</td>
                        <td className="py-2.5 pr-4">{ipCell(r)}</td>
                        <td className="py-2.5 pr-4">{screensCell(r)}</td>
                        <td className="py-2.5 pr-4">
                          <div className="text-fg tabular-nums">{fmtDuration(r.started != null ? now - r.started : null)}</div>
                          <div className="text-[11px] text-fg-subtle tabular-nums">{r.started != null ? `desde ${fmtClock(r.started)}` : ''}</div>
                        </td>
                        <td className="py-2.5 pr-4 text-right whitespace-nowrap">
                          <DropButton busy={busy.has(r.id)} onConfirm={() => dropMany([r])} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-line">
              {filtered.map((r) => (
                <div key={r.id} className="px-4 py-3 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    {clientCell(r)}
                    <div className="text-right shrink-0">
                      <div className="text-xs text-fg tabular-nums">{fmtDuration(r.started != null ? now - r.started : null)}</div>
                      <div className="text-[11px]">{screensCell(r)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <TypeTag type={r.type} />
                    {titleCell(r)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {ipCell(r)}
                    <DropButton busy={busy.has(r.id)} onConfirm={() => dropMany([r])} />
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="divide-y divide-line">
            {groups.map((g) => {
              const head = g[0];
              const ips = Array.from(new Set(g.map((r) => r.ip).filter(Boolean)));
              return (
                <div key={head.lineKey} className="px-4 py-3 grid grid-cols-1 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto] gap-3 md:items-center">
                  <div className="flex items-start justify-between gap-3 md:block">
                    {clientCell(head)}
                    <div className="md:mt-1 flex items-center gap-3 text-[11px]">
                      {screensCell(head)}
                      {head.server && <span className="text-fg-subtle truncate">{head.server}</span>}
                    </div>
                  </div>
                  <div className="space-y-1 min-w-0">
                    {g.map((r) => (
                      <div key={r.id} className="flex items-center gap-2 min-w-0 text-xs">
                        <TypeTag type={r.type} />
                        {titleCell(r)}
                        {r.ip && <span className="text-fg-subtle font-mono text-[11px] shrink-0 hidden sm:inline">{r.ip}</span>}
                        <span className="text-fg-subtle tabular-nums text-[11px] shrink-0 ml-auto">{fmtDuration(r.started != null ? now - r.started : null)}</span>
                      </div>
                    ))}
                    {ips.length > 1 && (
                      <div className="flex items-center gap-1.5 text-[11px] text-warn">
                        <span className="w-1.5 h-1.5 rounded-full bg-warn" />
                        {ips.length} IPs diferentes ao mesmo tempo
                      </div>
                    )}
                  </div>
                  <div className="flex justify-end">
                    <DropButton busy={g.some((r) => busy.has(r.id))} label={g.length > 1 ? `Derrubar ${g.length}` : 'Derrubar'} onConfirm={() => dropMany(g)} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
