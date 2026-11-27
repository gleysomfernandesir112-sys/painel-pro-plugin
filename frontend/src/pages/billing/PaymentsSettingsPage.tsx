import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, RefreshCw, ExternalLink } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';

/**
 * PIX & Mercado Pago — tela dedicada da cobrança via Área do Cliente (plugin client-area).
 *
 * Como funciona:
 *  - Com Access Token do Mercado Pago: o cliente gera um PIX com QR dinâmico; a aprovação chega
 *    pelo webhook (ou pela verificação manual abaixo) e a linha é renovada automaticamente.
 *  - Sem token: o cliente recebe um PIX copia-e-cola estático com a sua chave; a renovação é manual.
 */

type Payment = {
  id: string;
  mp_payment_id: string;
  days: number;
  amount_cents: number;
  status: string;
  approved_at: string | null;
  created_at: string;
  description: string;
  payer: string;
};

type TestResult = { ok: boolean; nickname?: string; site_id?: string; is_test?: boolean; error?: string };

const input =
  'w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-brand';
const label = 'block text-xs font-medium text-fg-muted mb-1';
const ghost =
  'px-3 py-1.5 rounded-lg border border-line hover:bg-hover text-xs font-semibold text-fg cursor-pointer disabled:opacity-50 disabled:cursor-default';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const when = (s: string | null) =>
  s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';

const STATUS: Record<string, { text: string; dot: string }> = {
  approved: { text: 'Aprovado', dot: 'bg-ok' },
  pending: { text: 'Aguardando', dot: 'bg-warn' },
  in_process: { text: 'Em análise', dot: 'bg-warn' },
  cancelled: { text: 'Expirado', dot: 'bg-fg-subtle' },
  rejected: { text: 'Recusado', dot: 'bg-danger' },
  refunded: { text: 'Estornado', dot: 'bg-danger' },
  charged_back: { text: 'Contestado', dot: 'bg-danger' },
};

const Dot: React.FC<{ cls: string }> = ({ cls }) => <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cls}`} />;

const Section: React.FC<{ title: string; hint?: string; right?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  hint,
  right,
  children,
}) => (
  <section className="bg-raised border border-line rounded-[10px]">
    <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-line">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-fg">{title}</h2>
        {hint && <p className="text-[11px] text-fg-subtle mt-0.5 leading-relaxed">{hint}</p>}
      </div>
      {right}
    </header>
    <div className="p-5">{children}</div>
  </section>
);

export const PaymentsSettingsPage: React.FC = () => {
  const { profile } = useSigmaStore();
  const userKey = (profile?.username || '').toLowerCase();

  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState(true);

  // Configuração
  const [pixKey, setPixKey] = useState('');
  const [pixName, setPixName] = useState('');
  const [pixCity, setPixCity] = useState('SAO PAULO');
  const [brand, setBrand] = useState('');
  const [p30, setP30] = useState('30.00');
  const [p90, setP90] = useState('80.00');
  const [hasMp, setHasMp] = useState(false);
  const [mpHint, setMpHint] = useState('');
  const [mpIsTest, setMpIsTest] = useState(false);
  const [newToken, setNewToken] = useState('');
  const [editingToken, setEditingToken] = useState(false);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);

  // Histórico
  const [payments, setPayments] = useState<Payment[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [copied, setCopied] = useState('');

  const origin = window.location.origin;
  const clientLink = `${origin}/p/client-area`;
  const webhookUrl = `${origin}/p/client-area/api/mp-webhook`;
  const webhookOk = window.location.protocol === 'https:' && !/^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(window.location.hostname);

  const loadConfig = useCallback(async () => {
    try {
      const c = await ssmediaService.request<any>('/api/v1/p/client-area/my-config');
      setPixKey(c.pix_key || '');
      setPixName(c.pix_name || '');
      setPixCity(c.pix_city || 'SAO PAULO');
      setBrand(c.brand_name || '');
      if (Array.isArray(c.plans)) {
        if (c.plans[0]?.price_cents != null) setP30((Number(c.plans[0].price_cents) / 100).toFixed(2));
        if (c.plans[1]?.price_cents != null) setP90((Number(c.plans[1].price_cents) / 100).toFixed(2));
      }
      // Backend novo nunca devolve o token; o antigo devolvia — tratamos os dois.
      const legacy = typeof c.mp_access_token === 'string' ? c.mp_access_token.trim() : '';
      setHasMp(Boolean(c.has_mp ?? legacy));
      setMpHint(c.mp_token_hint || (legacy ? `${legacy.slice(0, 8)}••••${legacy.slice(-4)}` : ''));
      setMpIsTest(Boolean(c.mp_is_test ?? legacy.startsWith('TEST-')));
    } catch {
      setAvailable(false);
    } finally {
      setLoaded(true);
    }
  }, []);

  const loadPayments = useCallback(async () => {
    try {
      const r = await ssmediaService.request<{ items: Payment[] }>('/api/v1/p/client-area/payments');
      setPayments(Array.isArray(r?.items) ? r.items : []);
    } catch {
      setPayments([]);
    }
  }, []);

  useEffect(() => {
    loadConfig();
    loadPayments();
  }, [loadConfig, loadPayments]);

  const mode: 'auto' | 'manual' | 'off' = hasMp ? 'auto' : pixKey.trim() ? 'manual' : 'off';

  const cents = (v: string, fb: number) => Math.max(100, Math.round((Number(String(v).replace(',', '.')) || fb) * 100));

  const save = async (extra: Record<string, unknown> = {}) => {
    setSaving(true);
    setMsg(null);
    try {
      const body: Record<string, unknown> = {
        brand_name: brand.trim(),
        pix_key: pixKey.trim(),
        pix_name: pixName.trim(),
        pix_city: pixCity.trim() || 'SAO PAULO',
        plans: [
          { label: '1 Mês (30 dias)', days: 30, price_cents: cents(p30, 30) },
          { label: '3 Meses (90 dias)', days: 90, price_cents: cents(p90, 80) },
        ],
        ...extra,
      };
      if (newToken.trim()) body.mp_access_token = newToken.trim();
      await ssmediaService.request('/api/v1/p/client-area/my-config', { method: 'POST', body: JSON.stringify(body) });
      if (userKey) {
        // Compatibilidade: faturas de revenda leem a chave PIX daqui.
        localStorage.setItem(`sigma_pix_key_${userKey}`, pixKey.trim());
        localStorage.setItem(`sigma_pix_name_${userKey}`, pixName.trim());
      }
      setNewToken('');
      setEditingToken(false);
      await loadConfig();
      setMsg({ ok: true, text: 'Configuração salva.' });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Não foi possível salvar.' });
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const r = await ssmediaService.request<TestResult>('/api/v1/p/client-area/mp/test', {
        method: 'POST',
        body: JSON.stringify({ access_token: newToken.trim() || undefined }),
      });
      setTest(r);
    } catch (e: any) {
      setTest({ ok: false, error: e?.status === 404 ? 'Teste indisponível nesta versão do servidor.' : e?.message || 'Falha ao testar.' });
    } finally {
      setTesting(false);
    }
  };

  const removeToken = async () => {
    if (!window.confirm('Remover o Access Token? A Área do Cliente volta a usar PIX manual (sem renovação automática).')) return;
    setNewToken('');
    setTest(null);
    await save({ mp_clear: true, mp_access_token: '' });
  };

  const sync = async () => {
    setSyncing(true);
    setSyncMsg('');
    try {
      const r = await ssmediaService.request<{ checked: number; approved: number }>('/api/v1/p/client-area/payments/sync', { method: 'POST' });
      setSyncMsg(
        r.checked === 0
          ? 'Nenhum PIX pendente nos últimos 7 dias.'
          : `${r.checked} verificado(s), ${r.approved} aprovado(s).`,
      );
      await loadPayments();
    } catch (e: any) {
      setSyncMsg(e?.message || 'Falha ao verificar.');
    } finally {
      setSyncing(false);
    }
  };

  const copy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(''), 2000);
  };

  const totals = useMemo(() => {
    const since = Date.now() - 30 * 86400000;
    const recent = payments.filter((p) => new Date(p.created_at).getTime() >= since);
    const ok = recent.filter((p) => p.status === 'approved');
    return {
      received: ok.reduce((s, p) => s + p.amount_cents, 0),
      approved: ok.length,
      pending: recent.filter((p) => p.status === 'pending' || p.status === 'in_process').length,
    };
  }, [payments]);

  const modeInfo = {
    auto: { dot: 'bg-ok', title: 'PIX automático (Mercado Pago)', text: 'O cliente paga pelo QR Code e a linha é renovada sozinha quando o pagamento é aprovado.' },
    manual: { dot: 'bg-warn', title: 'PIX manual', text: 'O cliente recebe um PIX copia-e-cola com a sua chave. Você confere o pagamento e renova a linha manualmente.' },
    off: { dot: 'bg-danger', title: 'Recebimento desativado', text: 'Sem chave PIX e sem Mercado Pago, a Área do Cliente não mostra a opção de pagar.' },
  }[mode];

  if (loaded && !available) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="text-xl font-semibold text-fg">PIX & Mercado Pago</h1>
        <div className="bg-raised border border-line rounded-[10px] p-5 text-xs text-fg-muted">
          O plugin Área do Cliente não está ativo neste servidor, então não há onde receber pagamentos.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-4 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-fg">PIX & Mercado Pago</h1>
          <p className="text-xs text-fg-subtle mt-1">Como seus clientes pagam pela Área do Cliente e como as linhas são renovadas.</p>
        </div>
        <a href={clientLink} target="_blank" rel="noreferrer" className={`${ghost} inline-flex items-center gap-1.5 self-start sm:self-auto`}>
          <ExternalLink className="w-3.5 h-3.5 text-fg-subtle" /> Abrir Área do Cliente
        </a>
      </div>

      {/* Status */}
      <div className="bg-raised border border-line rounded-[10px] p-5 grid gap-4 md:grid-cols-[1fr_auto_auto_auto] md:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-fg">
            <Dot cls={loaded ? modeInfo.dot : 'bg-fg-subtle'} />
            {loaded ? modeInfo.title : 'Carregando…'}
            {loaded && mode === 'auto' && mpIsTest && (
              <span className="text-[10px] font-semibold text-warn border border-line rounded px-1.5 py-0.5">TOKEN DE TESTE</span>
            )}
          </div>
          {loaded && <p className="text-[11px] text-fg-subtle mt-1 leading-relaxed">{modeInfo.text}</p>}
        </div>
        {[
          { k: 'Recebido (30 dias)', v: brl(totals.received) },
          { k: 'Aprovados', v: String(totals.approved) },
          { k: 'Aguardando', v: String(totals.pending) },
        ].map((s) => (
          <div key={s.k} className="md:border-l md:border-line md:pl-5">
            <div className="text-[11px] text-fg-subtle">{s.k}</div>
            <div className="text-base font-semibold text-fg tabular-nums">{s.v}</div>
          </div>
        ))}
      </div>

      {msg && (
        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-raised text-xs ${msg.ok ? 'text-fg' : 'text-danger'}`}>
          <Dot cls={msg.ok ? 'bg-ok' : 'bg-danger'} />
          {msg.text}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Mercado Pago */}
        <Section
          title="Mercado Pago"
          hint="Gera PIX com QR Code próprio para cada cobrança e confirma o pagamento sozinho."
        >
          <div className="space-y-3.5">
            {hasMp && !editingToken ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-canvas border border-line">
                <div className="min-w-0">
                  <div className="text-[11px] text-fg-subtle">Access Token salvo</div>
                  <div className="text-xs font-mono text-fg truncate">{mpHint || '••••••••'}</div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" className={ghost} onClick={() => { setEditingToken(true); setTest(null); }}>Trocar</button>
                  <button type="button" className={ghost} disabled={saving} onClick={removeToken}>Remover</button>
                </div>
              </div>
            ) : (
              <div>
                <label className={label}>Access Token de produção</label>
                <input
                  type="password"
                  autoComplete="off"
                  value={newToken}
                  onChange={(e) => { setNewToken(e.target.value); setTest(null); }}
                  placeholder="APP_USR-…"
                  className={`${input} font-mono`}
                />
                <p className="text-[11px] text-fg-subtle mt-1.5 leading-relaxed">
                  No Mercado Pago: Seu negócio → Configurações → Credenciais (ou developers → Suas integrações →
                  Credenciais de produção). Copie o <span className="text-fg-muted">Access Token</span>, não a Public Key.
                </p>
                {hasMp && (
                  <button type="button" className="text-[11px] text-fg-subtle hover:text-fg mt-1 cursor-pointer" onClick={() => { setEditingToken(false); setNewToken(''); setTest(null); }}>
                    Cancelar troca
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={ghost} disabled={testing || (!hasMp && !newToken.trim())} onClick={runTest}>
                {testing ? 'Testando…' : 'Testar conexão'}
              </button>
              {newToken.trim() && (
                <button type="button" disabled={saving} onClick={() => save()} className="px-3 py-1.5 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer disabled:opacity-50">
                  Salvar token
                </button>
              )}
              {test && (
                <span className={`flex items-center gap-1.5 text-[11px] ${test.ok ? 'text-fg-muted' : 'text-danger'}`}>
                  <Dot cls={test.ok ? 'bg-ok' : 'bg-danger'} />
                  {test.ok
                    ? `Conectado${test.nickname ? ` como ${test.nickname}` : ''}${test.is_test ? ' (token de teste)' : ''}`
                    : test.error}
                </span>
              )}
            </div>

            <div className="pt-3 border-t border-line">
              <div className="text-[11px] font-semibold text-fg mb-1">Confirmação automática (webhook)</div>
              {webhookOk ? (
                <p className="text-[11px] text-fg-subtle leading-relaxed">
                  Cada PIX já é criado avisando o Mercado Pago para notificar este endereço, então a linha é renovada mesmo
                  se o cliente fechar a página depois de pagar. Não precisa configurar nada.
                </p>
              ) : (
                <p className="text-[11px] text-warn leading-relaxed">
                  O painel não está em um domínio com HTTPS, então o Mercado Pago não consegue avisar a aprovação. A renovação
                  só acontece enquanto o cliente está com a página aberta ou quando você clica em “Verificar pendentes”.
                </p>
              )}
              <div className="mt-2 flex items-center gap-2 p-2 rounded-lg bg-canvas border border-line">
                <code className="text-[11px] text-fg-muted truncate flex-1">{webhookUrl}</code>
                <button type="button" className="p-1 rounded hover:bg-hover cursor-pointer" aria-label="Copiar URL do webhook" onClick={() => copy('wh', webhookUrl)}>
                  {copied === 'wh' ? <span className="text-[11px] text-fg-muted px-1">Copiado</span> : <Copy className="w-3.5 h-3.5 text-fg-subtle" />}
                </button>
              </div>
            </div>
          </div>
        </Section>

        {/* PIX manual */}
        <Section
          title="Chave PIX"
          hint={hasMp ? 'Usada nas faturas de revenda. Na Área do Cliente o Mercado Pago tem prioridade.' : 'Usada no PIX copia-e-cola da Área do Cliente e nas faturas de revenda.'}
        >
          <form
            className="space-y-3.5"
            onSubmit={(e) => { e.preventDefault(); save(); }}
          >
            <div>
              <label className={label}>Chave PIX</label>
              <input value={pixKey} onChange={(e) => setPixKey(e.target.value)} placeholder="CPF, CNPJ, e-mail, telefone ou aleatória" className={`${input} font-mono`} />
            </div>
            <div className="grid grid-cols-[1fr_9rem] gap-2">
              <div>
                <label className={label}>Nome do titular</label>
                <input value={pixName} onChange={(e) => setPixName(e.target.value)} placeholder="Como aparece no banco" className={input} />
              </div>
              <div>
                <label className={label}>Cidade</label>
                <input value={pixCity} onChange={(e) => setPixCity(e.target.value)} placeholder="SAO PAULO" className={input} />
              </div>
            </div>
            <p className="text-[11px] text-fg-subtle leading-relaxed">
              No PIX manual o código vai com nome e cidade sem acento (padrão do Banco Central). O pagamento não é
              confirmado sozinho: renove a linha depois de conferir no banco.
            </p>
            <button type="submit" disabled={saving} className="px-3.5 py-2 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer disabled:opacity-50">
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </form>
        </Section>
      </div>

      {/* Área do cliente */}
      <Section title="Área do Cliente" hint="Link que você manda para o cliente renovar sozinho, e os valores que aparecem lá.">
        <form className="space-y-3.5" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <label className={label}>Nome da marca</label>
              <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Ex: Minha TV" className={input} />
            </div>
            <div>
              <label className={label}>Plano 30 dias (R$)</label>
              <input type="number" step="0.01" min="1" value={p30} onChange={(e) => setP30(e.target.value)} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Plano 90 dias (R$)</label>
              <input type="number" step="0.01" min="1" value={p90} onChange={(e) => setP90(e.target.value)} className={`${input} font-mono`} />
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1 flex items-center gap-2 p-2 rounded-lg bg-canvas border border-line min-w-0">
              <code className="text-[11px] text-fg-muted truncate flex-1">{clientLink}</code>
              <button type="button" className="p-1 rounded hover:bg-hover cursor-pointer" aria-label="Copiar link" onClick={() => copy('link', clientLink)}>
                {copied === 'link' ? <span className="text-[11px] text-fg-muted px-1">Copiado</span> : <Copy className="w-3.5 h-3.5 text-fg-subtle" />}
              </button>
            </div>
            <button type="submit" disabled={saving} className="px-3.5 py-2 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer disabled:opacity-50 shrink-0">
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
          <p className="text-[11px] text-fg-subtle leading-relaxed">
            Linhas de Revendedor-Fonte e revendas pós-pagas não usam esses planos: pagam o valor da fatura do ciclo.
          </p>
        </form>
      </Section>

      {/* Histórico */}
      <Section
        title="Pagamentos pelo Mercado Pago"
        hint="Últimos 100 PIX gerados pela Área do Cliente. PIX manual não aparece aqui."
        right={
          <button type="button" className={`${ghost} inline-flex items-center gap-1.5 shrink-0`} disabled={syncing || !hasMp} onClick={sync}>
            <RefreshCw className={`w-3.5 h-3.5 text-fg-subtle ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Verificando…' : 'Verificar pendentes'}
          </button>
        }
      >
        {syncMsg && <div className="text-[11px] text-fg-muted mb-3">{syncMsg}</div>}
        {payments.length === 0 ? (
          <div className="text-xs text-fg-subtle py-6 text-center">
            {hasMp ? 'Nenhum PIX gerado ainda.' : 'Configure o Mercado Pago para ver os pagamentos aqui.'}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-fg-subtle border-b border-line">
                  <th className="font-medium px-5 py-2">Criado</th>
                  <th className="font-medium px-3 py-2">Cliente</th>
                  <th className="font-medium px-3 py-2">Descrição</th>
                  <th className="font-medium px-3 py-2 text-right">Valor</th>
                  <th className="font-medium px-3 py-2">Status</th>
                  <th className="font-medium px-5 py-2">Aprovado</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const st = STATUS[p.status] || { text: p.status, dot: 'bg-fg-subtle' };
                  return (
                    <tr key={p.id} className="border-b border-line last:border-0 hover:bg-hover">
                      <td className="px-5 py-2 tabular-nums text-fg-muted whitespace-nowrap">{when(p.created_at)}</td>
                      <td className="px-3 py-2 text-fg font-mono truncate max-w-[10rem]">{p.payer || '—'}</td>
                      <td className="px-3 py-2 text-fg-muted truncate max-w-[16rem]">{p.description || `${p.days} dias`}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-fg">{brl(p.amount_cents)}</td>
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-1.5 text-fg-muted"><Dot cls={st.dot} />{st.text}</span>
                      </td>
                      <td className="px-5 py-2 tabular-nums text-fg-muted whitespace-nowrap">{when(p.approved_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
};

export default PaymentsSettingsPage;
