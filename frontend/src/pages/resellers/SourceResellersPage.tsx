import React, { useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';

/** Linhas com 50+ conexões: revendedores-fonte cobrados pelo pico de conexões do mês. */
const MIN_SOURCE_SCREENS = 50;

const expiryOf = (x: any): string | null => x.valid_until || x.expires_at || x.expiresAt || x.exp_date || null;

const isSourceActive = (x: any): boolean => {
  const st = x.status === 'ACTIVE' || x.status === 'active';
  const exp = expiryOf(x);
  return st && (!exp || new Date(exp).getTime() > Date.now());
};

const unitPrice = (x: any, fallback = 0): number =>
  x.unit_price_cents != null ? Number(x.unit_price_cents) / 100 : Number(x.subscription_value || x.price || fallback);

const fmt = (v: number) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

const inputCls = 'bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs text-white';

export const SourceResellersPage: React.FC = () => {
  const { profile, customers, servers, bouquets, refreshLiveData, renewCustomer, isLoadingLive } = useSigmaStore();
  const perms: string[] = (profile as any)?.permissions || [];
  const isAdmin =
    perms.includes('admins.view') ||
    perms.includes('plugins.manage') ||
    perms.includes('credits.adjust') ||
    (profile as any)?.role === 'admin';

  const [editTarget, setEditTarget] = useState<any | null>(null);
  const [editCx, setEditCx] = useState('50');
  const [editPrice, setEditPrice] = useState('1.50');
  const [editSaving, setEditSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3000);
  };

  const list = (customers || []).filter(
    (x: any) => Number(x.connections_max || x.max_connections || 1) >= MIN_SOURCE_SCREENS,
  );
  const totalMonth = list.reduce((acc: number, x: any) => {
    if (!isSourceActive(x)) return acc;
    return acc + Number(x.current_month_peak_connections || 0) * unitPrice(x);
  }, 0);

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
      const cx = Math.max(MIN_SOURCE_SCREENS, parseInt(crCx, 10) || MIN_SOURCE_SCREENS);
      const cents = Math.max(0, Math.round((Number(String(crPrice).replace(',', '.')) || 0) * 100));
      const days = Math.max(1, parseInt(crDays, 10) || 30);
      await ssmediaService.request('/api/v1/lines/unified', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: crName.trim(),
          username: crUser.trim() || undefined,
          secret: crPass.trim() || undefined,
          server_id: crSrv || undefined,
          bouquet_id: crBq || undefined,
          max_concurrent_sessions: cx,
          unit_price_cents: cents,
          duration_days: days,
        }),
      });
      setCrOpen(false);
      await refreshLiveData();
      flash('Revendedor-Fonte criado com sucesso!');
    } catch (err: any) {
      setNotice(err?.message || 'Erro ao criar fonte');
    } finally {
      setCrBusy(false);
    }
  };

  const openEdit = (x: any) => {
    setEditTarget(x);
    setEditCx(String(x.connections_max || x.max_connections || 50));
    setEditPrice(unitPrice(x, 1.5).toFixed(2));
  };

  const saveEdit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!editTarget) return;
    setEditSaving(true);
    try {
      const cx = Math.max(MIN_SOURCE_SCREENS, parseInt(editCx, 10) || MIN_SOURCE_SCREENS);
      const cents = Math.max(0, Math.round((Number(String(editPrice).replace(',', '.')) || 0) * 100));
      await ssmediaService.request(`/api/v1/lines/${encodeURIComponent(editTarget.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ max_concurrent_sessions: cx, unit_price_cents: cents }),
      });
      setEditTarget(null);
      await refreshLiveData();
      flash('Fonte atualizada com sucesso!');
    } catch (err: any) {
      setNotice(err?.message || 'Erro ao salvar fonte');
    } finally {
      setEditSaving(false);
    }
  };

  const renew30 = async (x: any) => {
    // renewCustomer(id, meses, dias): dias explícitos = exatamente 30 dias.
    const res = await renewCustomer(x.id, 1, 30);
    flash(res.message);
  };

  const delSource = async (x: any) => {
    if (!window.confirm(`Excluir permanentemente a fonte ${x.username}?`)) return;
    try {
      await ssmediaService.request(`/api/v1/lines/${encodeURIComponent(x.id)}`, { method: 'DELETE' });
      await refreshLiveData();
      flash('Fonte excluída com sucesso!');
    } catch (err: any) {
      setNotice(err?.message || 'Erro ao excluir fonte');
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
        Acesso restrito: apenas administradores podem visualizar ou gerenciar revendedores-fonte.
      </div>
    );
  }

  const availBqs = crSrv
    ? ((bouquets as any[]) || []).filter((b) => String(b.server_id) === String(crSrv))
    : (bouquets as any[]) || [];

  return (
    <div className="space-y-5 text-[#9aa8bc]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Revendedor-Fonte (≥ 50 conexões)</h1>
          <p className="text-xs text-[#6b7a90]">
            {list.length} fonte(s) · Previsão do mês: {fmt(totalMonth)}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => refreshLiveData()}
            disabled={isLoadingLive}
            className="px-3 py-2 rounded-xl bg-[#14181f] border border-[#243041] text-xs text-white hover:bg-[#1a1f29]"
          >
            {isLoadingLive ? 'Atualizando...' : 'Atualizar'}
          </button>
          <button
            onClick={openCreate}
            className="px-3.5 py-2 rounded-xl bg-[#3b82f6] text-xs font-bold text-white hover:bg-[#2563eb]"
          >
            + Nova Fonte
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-[#0b0d10] text-[11px] uppercase text-[#6b7a90] border-b border-[#1E202B]">
            <tr>
              <th className="px-4 py-3">Fonte / Login</th>
              <th className="px-4 py-3">Pico Mês / Limite</th>
              <th className="px-4 py-3">Valor / Conexão</th>
              <th className="px-4 py-3">Total do Mês</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1E202B]">
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-[#6b7a90]">
                  Nenhuma linha com 50 ou mais conexões encontrada.
                </td>
              </tr>
            ) : (
              list.map((x: any) => {
                const peak = Number(x.current_month_peak_connections || 0);
                const price = unitPrice(x);
                const active = isSourceActive(x);
                const total = active ? peak * price : 0;
                const exp = expiryOf(x);
                return (
                  <tr key={x.id} className="hover:bg-[#14181f]/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{x.name || x.username}</div>
                      <div className="font-mono text-[11px] text-[#6b7a90]">{x.username}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-400">
                      {peak} / {x.connections_max || x.max_connections} cx
                    </td>
                    <td className="px-4 py-3 font-mono">{fmt(price)} / cx</td>
                    <td className="px-4 py-3 font-mono font-bold text-emerald-400">{fmt(total)}</td>
                    <td className="px-4 py-3 font-mono">{exp ? new Date(exp).toLocaleDateString('pt-BR') : '—'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                        }`}
                      >
                        {active ? 'Ativo' : 'Vencido'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEdit(x)}
                          className="px-2.5 py-1 rounded-lg bg-[#1a1f29] hover:bg-[#243041] text-white text-[11px]"
                        >
                          Valor / Conexões
                        </button>
                        <button
                          onClick={() => renew30(x)}
                          className="px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 text-[11px]"
                        >
                          +30d
                        </button>
                        <button
                          onClick={() => delSource(x)}
                          className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-[11px]"
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {crOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setCrOpen(false)}>
          <form
            onSubmit={submitCreate}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-md bg-[#111319] border border-[#243041] rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-white">Novo Revendedor-Fonte (≥ 50 conexões)</h3>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-[#9aa8bc]">Nome da Fonte</label>
              <input required placeholder="Ex: Infortek" value={crName} onChange={(ev) => setCrName(ev.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Usuário (opcional)</label>
                <input value={crUser} onChange={(ev) => setCrUser(ev.target.value)} className={inputCls} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Senha (opcional)</label>
                <input value={crPass} onChange={(ev) => setCrPass(ev.target.value)} className={inputCls} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Servidor</label>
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
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Bouquet (opcional)</label>
                <select value={crBq} onChange={(ev) => setCrBq(ev.target.value)} className={inputCls}>
                  <option value="">Todo o catálogo</option>
                  {availBqs.map((b: any) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Limite (cx)</label>
                <input type="number" min={50} required value={crCx} onChange={(ev) => setCrCx(ev.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Valor/cx (R$)</label>
                <input type="number" step="0.01" min="0" required value={crPrice} onChange={(ev) => setCrPrice(ev.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-[#9aa8bc]">Dias</label>
                <input type="number" min={1} required value={crDays} onChange={(ev) => setCrDays(ev.target.value)} className={`${inputCls} font-mono`} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCrOpen(false)} className="px-3 py-2 text-xs rounded-lg bg-[#1a1f29] text-[#9aa8bc]">
                Cancelar
              </button>
              <button type="submit" disabled={crBusy} className="px-4 py-2 text-xs font-bold rounded-lg bg-[#3b82f6] text-white disabled:opacity-50">
                {crBusy ? 'Criando...' : 'Criar Fonte'}
              </button>
            </div>
          </form>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setEditTarget(null)}>
          <form
            onSubmit={saveEdit}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-md bg-[#111319] border border-[#243041] rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-white">Configurar Fonte — {editTarget.username}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-[#9aa8bc]">Limite de Conexões</label>
                <input type="number" min={50} required value={editCx} onChange={(ev) => setEditCx(ev.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-[#9aa8bc]">Valor por Conexão (R$)</label>
                <input type="number" step="0.01" min="0" required value={editPrice} onChange={(ev) => setEditPrice(ev.target.value)} className={`${inputCls} font-mono`} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditTarget(null)} className="px-3 py-2 text-xs rounded-lg bg-[#1a1f29] text-[#9aa8bc]">
                Cancelar
              </button>
              <button type="submit" disabled={editSaving} className="px-4 py-2 text-xs font-bold rounded-lg bg-[#3b82f6] text-white disabled:opacity-50">
                {editSaving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
