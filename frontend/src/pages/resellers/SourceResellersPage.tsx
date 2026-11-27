import React, { useEffect, useMemo, useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';

/** Linhas com 50+ conexões: revendedores-fonte cobrados pelo pico de conexões do mês. */
const MIN_SOURCE_SCREENS = 50;
const DAY_MS = 86_400_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SourceStatus = 'active' | 'expiring' | 'expired' | 'blocked';
type StatusFilter = 'all' | SourceStatus;

/** Data ISO de vencimento (expires_at/exp_date são strings já formatadas para exibição). */
const expiryOf = (x: any): string | null => x.expiresAt || x.valid_until || null;

const daysLeftOf = (x: any): number | null => {
  const exp = expiryOf(x);
  if (!exp) return null;
  const t = new Date(exp).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.ceil((t - Date.now()) / DAY_MS);
};

const statusOf = (x: any): SourceStatus => {
  const st = String(x.status || '').toUpperCase();
  if (st === 'BLOCKED') return 'blocked';
  const d = daysLeftOf(x);
  if (st === 'EXPIRED' || (d != null && d <= 0)) return 'expired';
  if (d != null && d <= 5) return 'expiring';
  return 'active';
};

const STATUS_META: Record<SourceStatus, { label: string; dot: string; text: string }> = {
  active: { label: 'Ativo', dot: 'bg-ok', text: 'text-ok' },
  expiring: { label: 'Vence logo', dot: 'bg-warn', text: 'text-warn' },
  expired: { label: 'Vencido', dot: 'bg-danger', text: 'text-danger' },
  blocked: { label: 'Bloqueado', dot: 'bg-neutral-500', text: 'text-fg-muted' },
};

const unitPrice = (x: any, fallback = 0): number =>
  x.unit_price_cents != null ? Number(x.unit_price_cents) / 100 : fallback;

const limitOf = (x: any): number => Number(x.connections_max || x.max_connections || 0);

const fmt = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const monthLabel = () => new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

const toCents = (v: string) => Math.max(0, Math.round((Number(String(v).replace(',', '.')) || 0) * 100));

const inputCls =
  'bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle outline-hidden focus:border-brand';
const btnGhost =
  'px-2.5 py-1 rounded-md border border-line hover:border-line-strong hover:bg-raised text-fg text-[11px] whitespace-nowrap cursor-pointer disabled:opacity-50';

const Field: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <div className="flex flex-col gap-1">
    <label className="text-[11px] text-fg-muted">{label}</label>
    {children}
    {hint && <span className="text-[10px] text-fg-subtle">{hint}</span>}
  </div>
);

export const SourceResellersPage: React.FC = () => {
  const {
    profile,
    customers,
    servers,
    bouquets,
    refreshLiveData,
    renewCustomer,
    toggleBlockCustomer,
    deleteCustomer,
    isLoadingLive,
  } = useSigmaStore();
  const perms: string[] = (profile as any)?.permissions || [];
  const isAdmin =
    perms.includes('admins.view') ||
    perms.includes('plugins.manage') ||
    perms.includes('credits.adjust') ||
    (profile as any)?.role === 'admin';

  const [notice, setNotice] = useState<{ ok: boolean; msg: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  // Posição do menu "⋯" na tela: fica fixed para não ser cortado pela tabela (overflow-x-auto).
  const [menuPos, setMenuPos] = useState<{ top: number; right: number }>({ top: 0, right: 0 });
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [openMenu]);

  // Editar
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [edCx, setEdCx] = useState('50');
  const [edPrice, setEdPrice] = useState('1.50');
  const [edSrv, setEdSrv] = useState('');
  const [edBq, setEdBq] = useState('');
  const [edNotes, setEdNotes] = useState('');
  const [edPass, setEdPass] = useState('');
  const [edSaving, setEdSaving] = useState(false);

  // Renovar
  const [renewTarget, setRenewTarget] = useState<any | null>(null);
  const [renewDays, setRenewDays] = useState('30');

  // Criar
  const [crOpen, setCrOpen] = useState(false);
  const [crName, setCrName] = useState('');
  const [crUser, setCrUser] = useState('');
  const [crPass, setCrPass] = useState('');
  const [crSrv, setCrSrv] = useState('');
  const [crBq, setCrBq] = useState('');
  const [crCx, setCrCx] = useState('50');
  const [crPrice, setCrPrice] = useState('1.50');
  const [crDays, setCrDays] = useState('30');
  const [crBusy, setCrBusy] = useState(false);

  const flash = (msg: string, ok = true) => {
    setNotice({ ok, msg });
    setTimeout(() => setNotice(null), 3500);
  };

  const all = useMemo(
    () => (customers || []).filter((x: any) => limitOf(x) >= MIN_SOURCE_SCREENS),
    [customers],
  );

  const stats = useMemo(() => {
    let active = 0;
    let attention = 0;
    let liveNow = 0;
    let forecast = 0;
    for (const x of all as any[]) {
      const st = statusOf(x);
      if (st === 'active' || st === 'expiring') {
        active += 1;
        forecast += Number(x.current_month_peak_connections || 0) * unitPrice(x);
      }
      if (st !== 'active') attention += 1;
      liveNow += Number(x.active_connections || 0);
    }
    return { total: all.length, active, attention, liveNow, forecast };
  }, [all]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all as any[])
      .filter((x) => statusFilter === 'all' || statusOf(x) === statusFilter)
      .filter(
        (x) =>
          !q ||
          String(x.name || '').toLowerCase().includes(q) ||
          String(x.username || '').toLowerCase().includes(q) ||
          String(x.server_name || '').toLowerCase().includes(q),
      )
      .sort((a, b) => (daysLeftOf(a) ?? 99999) - (daysLeftOf(b) ?? 99999));
  }, [all, search, statusFilter]);

  const bqsFor = (srv: string) =>
    srv ? ((bouquets as any[]) || []).filter((b) => String(b.server_id) === String(srv)) : (bouquets as any[]) || [];

  // ---------- Ações ----------
  const openCreate = () => {
    setCrSrv((servers as any)?.[0]?.id || '');
    setCrBq('');
    setCrName('');
    setCrUser('');
    setCrPass('');
    setCrCx('50');
    setCrPrice('1.50');
    setCrDays('30');
    setCrOpen(true);
  };

  const submitCreate = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setCrBusy(true);
    try {
      await ssmediaService.request('/api/v1/lines/unified', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: crName.trim(),
          username: crUser.trim() || undefined,
          secret: crPass.trim() || undefined,
          server_id: crSrv || undefined,
          bouquet_id: crBq || undefined,
          max_concurrent_sessions: Math.max(MIN_SOURCE_SCREENS, parseInt(crCx, 10) || MIN_SOURCE_SCREENS),
          unit_price_cents: toCents(crPrice),
          duration_days: Math.max(1, parseInt(crDays, 10) || 30),
        }),
      });
      setCrOpen(false);
      await refreshLiveData();
      flash('Revendedor-Fonte criado.');
    } catch (err: any) {
      flash(err?.message || 'Erro ao criar fonte', false);
    } finally {
      setCrBusy(false);
    }
  };

  const openEdit = (x: any) => {
    setEditTarget(x);
    setEdCx(String(limitOf(x) || 50));
    setEdPrice(unitPrice(x, 1.5).toFixed(2));
    setEdSrv(x.server_id ? String(x.server_id) : '');
    setEdBq(x.bouquet_id ? String(x.bouquet_id) : '');
    setEdNotes(x.notes || '');
    setEdPass('');
  };

  const saveEdit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editTarget) return;
    const pass = edPass.trim();
    if (pass && pass.length < 3) {
      flash('A nova senha precisa de pelo menos 3 caracteres.', false);
      return;
    }
    setEdSaving(true);
    try {
      const body: Record<string, any> = {
        max_concurrent_sessions: Math.max(MIN_SOURCE_SCREENS, parseInt(edCx, 10) || MIN_SOURCE_SCREENS),
        unit_price_cents: toCents(edPrice),
        notes: edNotes,
      };
      if (edSrv && edSrv !== String(editTarget.server_id || '')) body.server_id = edSrv;
      if (edBq !== String(editTarget.bouquet_id || '') && (!edBq || UUID_RE.test(edBq))) body.bouquet_id = edBq || null;
      if (pass) body.secret = pass;
      await ssmediaService.request(`/api/v1/lines/${encodeURIComponent(editTarget.id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setEditTarget(null);
      await refreshLiveData();
      flash('Fonte atualizada.');
    } catch (err: any) {
      flash(err?.message || 'Erro ao salvar fonte', false);
    } finally {
      setEdSaving(false);
    }
  };

  const doRenew = async (ev?: React.FormEvent) => {
    ev?.preventDefault();
    if (!renewTarget) return;
    const days = Math.max(1, parseInt(renewDays, 10) || 30);
    setBusyId(renewTarget.id);
    // renewCustomer(id, meses, dias): dias explícitos = exatamente esses dias.
    const res = await renewCustomer(renewTarget.id, 1, days);
    setBusyId(null);
    setRenewTarget(null);
    flash(res.message, res.success);
  };

  const doToggleBlock = async (x: any) => {
    const blocking = statusOf(x) !== 'blocked';
    if (blocking && !window.confirm(`Bloquear a fonte ${x.username}? As conexões dela param até desbloquear.`)) return;
    setBusyId(x.id);
    const res = await toggleBlockCustomer(x.id);
    await refreshLiveData();
    setBusyId(null);
    flash(res.success ? (blocking ? 'Fonte bloqueada.' : 'Fonte desbloqueada.') : res.message || 'Erro', res.success);
  };

  const doDelete = async (x: any) => {
    if (!window.confirm(`Excluir a fonte ${x.username}? Ela vai para a lixeira de clientes.`)) return;
    setBusyId(x.id);
    const res = await deleteCustomer(x.id, 'Revendedor-Fonte excluído pelo painel');
    setBusyId(null);
    flash(res.message, res.success);
  };

  const copy = (text: string, msg: string) => {
    navigator.clipboard?.writeText(text).then(
      () => flash(msg),
      () => flash('Não foi possível copiar.', false),
    );
  };

  const copyAccess = (x: any) => {
    const lines = [
      `*ACESSO REVENDEDOR-FONTE*`,
      `Nome: ${x.name || x.username}`,
      `Usuário: ${x.username}`,
      x.password ? `Senha: ${x.password}` : null,
      x.delivery_base_url ? `DNS: ${x.delivery_base_url}` : null,
      x.m3u_url ? `M3U: ${x.m3u_url}` : null,
      `Conexões: até ${limitOf(x)}`,
    ].filter(Boolean);
    copy(lines.join('\n'), 'Acesso copiado.');
  };

  const copyInvoice = (x: any) => {
    const peak = Number(x.current_month_peak_connections || 0);
    const price = unitPrice(x);
    const exp = expiryOf(x);
    const text = [
      `*Fatura Revendedor-Fonte - ${monthLabel()}*`,
      `Fonte: ${x.name || x.username} (${x.username})`,
      `Pico de conexões no mês: ${peak}`,
      `Valor por conexão: ${fmt(price)}`,
      `*Total: ${fmt(peak * price)}*`,
      exp ? `Vencimento: ${new Date(exp).toLocaleDateString('pt-BR')}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    copy(text, 'Fatura copiada.');
  };

  if (!isAdmin) {
    return (
      <div className="p-6 rounded-[10px] bg-danger/10 border border-danger/30 text-sm text-danger">
        Acesso restrito: apenas administradores podem visualizar ou gerenciar revendedores-fonte.
      </div>
    );
  }

  const filterBtns: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Todas' },
    { id: 'active', label: 'Ativas' },
    { id: 'expiring', label: 'Vencem em 5 dias' },
    { id: 'expired', label: 'Vencidas' },
    { id: 'blocked', label: 'Bloqueadas' },
  ];

  return (
    <div className="space-y-4 text-fg-muted" onClick={() => setOpenMenu(null)}>
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-fg">Revendedor-Fonte</h1>
          <p className="text-xs text-fg-subtle mt-1">
            Linhas com {MIN_SOURCE_SCREENS}+ conexões. Cobrança pelo pico de conexões do mês × valor por conexão.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refreshLiveData()} disabled={isLoadingLive} className={`${btnGhost} px-3 py-2 text-xs`}>
            {isLoadingLive ? 'Atualizando...' : 'Atualizar'}
          </button>
          <button
            onClick={openCreate}
            className="px-3.5 py-2 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand cursor-pointer"
          >
            + Nova Fonte
          </button>
        </div>
      </div>

      {/* Resumo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Fontes', value: String(stats.total), sub: `${stats.active} ativas` },
          { label: 'Precisam de atenção', value: String(stats.attention), sub: 'vencendo, vencidas ou bloqueadas' },
          { label: 'Conexões agora', value: String(stats.liveNow), sub: 'somando todas as fontes' },
          { label: `Previsão ${monthLabel()}`, value: fmt(stats.forecast), sub: 'pico do mês × valor (ativas)' },
        ].map((c) => (
          <div key={c.label} className="bg-raised border border-line rounded-[10px] p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-fg-subtle">{c.label}</div>
            <div className="text-lg font-semibold text-fg tabular-nums mt-1">{c.value}</div>
            <div className="text-[11px] text-fg-subtle mt-0.5">{c.sub}</div>
          </div>
        ))}
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs ${
            notice.ok ? 'bg-ok/10 border-ok/30 text-ok' : 'bg-danger/10 border-danger/30 text-danger'
          }`}
        >
          {notice.msg}
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-col md:flex-row md:items-center gap-2.5">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, usuário ou servidor"
          className={`${inputCls} md:w-72`}
        />
        <div className="flex flex-wrap gap-1.5">
          {filterBtns.map((f) => (
            <button
              key={f.id}
              onClick={() => setStatusFilter(f.id)}
              className={`px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer ${
                statusFilter === f.id
                  ? 'border-brand bg-brand/10 text-fg'
                  : 'border-line text-fg-muted hover:border-line-strong'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tabela */}
      <div className="bg-raised border border-line rounded-[10px] overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-canvas text-[11px] uppercase text-fg-subtle border-b border-line">
            <tr>
              <th className="px-4 py-3">Fonte</th>
              <th className="px-4 py-3">Servidor / Bouquet</th>
              <th className="px-4 py-3">Uso agora</th>
              <th className="px-4 py-3">Pico do mês</th>
              <th className="px-4 py-3">Fatura do mês</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {list.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-fg-subtle">
                  {all.length === 0
                    ? `Nenhuma linha com ${MIN_SOURCE_SCREENS} ou mais conexões. Use "+ Nova Fonte" para criar.`
                    : 'Nenhuma fonte com esse filtro.'}
                </td>
              </tr>
            ) : (
              list.map((x: any) => {
                const limit = limitOf(x);
                const now = Number(x.active_connections || 0);
                const peak = Number(x.current_month_peak_connections || 0);
                const price = unitPrice(x);
                const st = statusOf(x);
                const meta = STATUS_META[st];
                const billable = st === 'active' || st === 'expiring';
                const exp = expiryOf(x);
                const d = daysLeftOf(x);
                const pct = limit > 0 ? Math.min(100, Math.round((now / limit) * 100)) : 0;
                const busy = busyId === x.id;
                return (
                  <tr key={x.id} className="hover:bg-raised/50 align-top">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-fg">{x.name || x.username}</div>
                      <div className="font-mono text-[11px] text-fg-subtle">{x.username}</div>
                      {x.notes && <div className="text-[11px] text-fg-subtle mt-0.5 max-w-[200px] truncate" title={x.notes}>{x.notes}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-fg">{x.server_name || '—'}</div>
                      <div className="text-[11px] text-fg-subtle">{x.bouquet_name || 'Todo o catálogo'}</div>
                    </td>
                    <td className="px-4 py-3 min-w-[130px]">
                      <div className="font-mono text-fg">
                        {now} <span className="text-fg-subtle">/ {limit}</span>
                      </div>
                      <div className="h-1 mt-1.5 rounded-full bg-canvas border border-line overflow-hidden">
                        <div
                          className={`h-full ${pct >= 90 ? 'bg-warn' : 'bg-[#9aa8bc]'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-fg">{peak} cx</td>
                    <td className="px-4 py-3">
                      <div className={`font-mono font-semibold ${billable ? 'text-fg' : 'text-fg-subtle line-through'}`}>
                        {fmt(peak * price)}
                      </div>
                      <div className="text-[11px] text-fg-subtle font-mono">{fmt(price)} / cx</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-fg">{exp ? new Date(exp).toLocaleDateString('pt-BR') : '—'}</div>
                      {d != null && (
                        <div className={`text-[11px] ${d <= 0 ? 'text-danger' : d <= 5 ? 'text-warn' : 'text-fg-subtle'}`}>
                          {d <= 0 ? `venceu há ${Math.abs(d)} dia(s)` : `faltam ${d} dia(s)`}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 text-[11px] ${meta.text}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5 relative">
                        <button onClick={() => openEdit(x)} disabled={busy} className={btnGhost}>
                          Editar
                        </button>
                        <button
                          onClick={() => {
                            setRenewTarget(x);
                            setRenewDays('30');
                          }}
                          disabled={busy}
                          className={btnGhost}
                        >
                          Renovar
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const r = e.currentTarget.getBoundingClientRect();
                            setMenuPos({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) });
                            setOpenMenu(openMenu === x.id ? null : x.id);
                          }}
                          disabled={busy}
                          className={btnGhost}
                          aria-label="Mais ações"
                        >
                          {busy ? '...' : '⋯'}
                        </button>
                        {openMenu === x.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            style={{ top: menuPos.top, right: menuPos.right }}
                            className="fixed z-50 w-44 bg-canvas border border-line rounded-lg py-1 text-left"
                          >
                            {[
                              { label: 'Copiar acesso', fn: () => copyAccess(x) },
                              { label: 'Copiar fatura do mês', fn: () => copyInvoice(x) },
                              { label: st === 'blocked' ? 'Desbloquear' : 'Bloquear', fn: () => doToggleBlock(x) },
                              { label: 'Excluir', fn: () => doDelete(x), danger: true },
                            ].map((it) => (
                              <button
                                key={it.label}
                                onClick={() => {
                                  setOpenMenu(null);
                                  it.fn();
                                }}
                                className={`block w-full text-left px-3 py-1.5 text-[11px] hover:bg-raised cursor-pointer ${
                                  (it as any).danger ? 'text-danger' : 'text-fg'
                                }`}
                              >
                                {it.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Nova fonte */}
      {crOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setCrOpen(false)}>
          <form
            onSubmit={submitCreate}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-md bg-raised border border-line rounded-[10px] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-fg">Novo Revendedor-Fonte</h3>
            <Field label="Nome da fonte">
              <input required placeholder="Ex: Revenda Parceira" value={crName} onChange={(ev) => setCrName(ev.target.value)} className={inputCls} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Usuário (opcional)">
                <input value={crUser} onChange={(ev) => setCrUser(ev.target.value)} className={inputCls} autoComplete="off" />
              </Field>
              <Field label="Senha (opcional)">
                <input value={crPass} onChange={(ev) => setCrPass(ev.target.value)} className={inputCls} autoComplete="off" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Servidor">
                <select
                  required
                  value={crSrv}
                  onChange={(ev) => {
                    setCrSrv(ev.target.value);
                    setCrBq('');
                  }}
                  className={inputCls}
                >
                  {((servers as any[]) || []).map((sv) => (
                    <option key={sv.id} value={sv.id}>
                      {sv.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Bouquet (opcional)">
                <select value={crBq} onChange={(ev) => setCrBq(ev.target.value)} className={inputCls}>
                  <option value="">Todo o catálogo</option>
                  {bqsFor(crSrv).map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Limite (cx)">
                <input type="number" min={MIN_SOURCE_SCREENS} required value={crCx} onChange={(ev) => setCrCx(ev.target.value)} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Valor/cx (R$)">
                <input type="number" step="0.01" min="0" required value={crPrice} onChange={(ev) => setCrPrice(ev.target.value)} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Dias">
                <input type="number" min={1} required value={crDays} onChange={(ev) => setCrDays(ev.target.value)} className={`${inputCls} font-mono`} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCrOpen(false)} className={`${btnGhost} px-3 py-2 text-xs`}>
                Cancelar
              </button>
              <button type="submit" disabled={crBusy} className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-white disabled:opacity-50 cursor-pointer">
                {crBusy ? 'Criando...' : 'Criar Fonte'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Editar */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setEditTarget(null)}>
          <form
            onSubmit={saveEdit}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-md bg-raised border border-line rounded-[10px] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-fg">
              Editar fonte <span className="font-mono text-fg-muted">{editTarget.username}</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Limite de conexões" hint={`Mínimo ${MIN_SOURCE_SCREENS}`}>
                <input type="number" min={MIN_SOURCE_SCREENS} required value={edCx} onChange={(ev) => setEdCx(ev.target.value)} className={`${inputCls} font-mono`} />
              </Field>
              <Field label="Valor por conexão (R$)">
                <input type="number" step="0.01" min="0" required value={edPrice} onChange={(ev) => setEdPrice(ev.target.value)} className={`${inputCls} font-mono`} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Servidor">
                <select
                  value={edSrv}
                  onChange={(ev) => {
                    setEdSrv(ev.target.value);
                    setEdBq('');
                  }}
                  className={inputCls}
                >
                  {!edSrv && <option value="">—</option>}
                  {((servers as any[]) || []).map((sv) => (
                    <option key={sv.id} value={sv.id}>
                      {sv.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Bouquet">
                <select value={edBq} onChange={(ev) => setEdBq(ev.target.value)} className={inputCls}>
                  <option value="">Todo o catálogo</option>
                  {bqsFor(edSrv).map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Nova senha (opcional)" hint="Deixe vazio para manter a senha atual.">
              <input value={edPass} onChange={(ev) => setEdPass(ev.target.value)} className={inputCls} autoComplete="off" />
            </Field>
            <Field label="Observações">
              <input value={edNotes} onChange={(ev) => setEdNotes(ev.target.value)} className={inputCls} placeholder="Contato, combinado de pagamento..." />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className={`${btnGhost} px-3 py-2 text-xs`}>
                Cancelar
              </button>
              <button type="submit" disabled={edSaving} className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-white disabled:opacity-50 cursor-pointer">
                {edSaving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Renovar */}
      {renewTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setRenewTarget(null)}>
          <form
            onSubmit={doRenew}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-sm bg-raised border border-line rounded-[10px] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold text-fg">
              Renovar <span className="font-mono text-fg-muted">{renewTarget.username}</span>
            </h3>
            <div className="text-[11px] text-fg-subtle">
              Vence em{' '}
              {expiryOf(renewTarget) ? new Date(expiryOf(renewTarget) as string).toLocaleDateString('pt-BR') : '—'}. Os dias
              são somados ao vencimento.
            </div>
            <div className="flex gap-1.5">
              {['30', '60', '90'].map((dd) => (
                <button
                  key={dd}
                  type="button"
                  onClick={() => setRenewDays(dd)}
                  className={`flex-1 py-1.5 rounded-md border text-xs cursor-pointer ${
                    renewDays === dd ? 'border-brand bg-brand/10 text-fg' : 'border-line text-fg-muted'
                  }`}
                >
                  {dd} dias
                </button>
              ))}
            </div>
            <Field label="Ou quantos dias">
              <input type="number" min={1} value={renewDays} onChange={(ev) => setRenewDays(ev.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRenewTarget(null)} className={`${btnGhost} px-3 py-2 text-xs`}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyId === renewTarget.id}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-white disabled:opacity-50 cursor-pointer"
              >
                {busyId === renewTarget.id ? 'Renovando...' : `Renovar ${Math.max(1, parseInt(renewDays, 10) || 30)} dias`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
