import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Save, RotateCcw, Copy, Check, Search, AlertTriangle, Undo2 } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { extractErrorMessage } from '../../utils/errors';
import {
  DEFAULT_CLIENT_DETAILS_TEMPLATE,
  AVAILABLE_PLACEHOLDERS,
  PLACEHOLDER_GROUPS,
  SAMPLE_CUSTOMER,
  buildPlaceholderMap,
  findEmptyTags,
  findUnknownTags,
  loadTemplate,
  readCachedTemplate,
  renderTemplate,
  saveTemplate,
} from '../../utils/clientTemplate';

const PRESET_TEMPLATES = [
  {
    id: 'clean',
    title: 'Direto',
    desc: 'Usuário, senha, vencimento e as listas principais',
    content: `🎉 *Seus Dados de Acesso:*

👤 *Usuário:* {usuario}
🔑 *Senha:* {senha}
📦 *Plano:* {plano}
📅 *Vencimento:* {vencimento}
📶 *Conexões / Telas:* {conexoes}

🌐 *Servidor / DNS:*
{servidor}

📺 *Lista M3U (Link Curto):*
{link_curto_m3u}

📺 *Lista HLS (Link Curto):*
{link_curto_hls}

📺 *Lista Completa (M3U):*
{link_grande_m3u}`,
  },
  {
    id: 'with_apps',
    title: 'Com aplicativos',
    desc: 'Credenciais e os links dos apps configurados',
    content: `🎉 *Seu Acesso Foi Ativado com Sucesso!*

Seguem seus dados para conexão:
👤 *Usuário:* {usuario}
🔑 *Senha:* {senha}
📦 *Plano:* {plano}
📅 *Vencimento:* {vencimento}
📶 *Telas:* {conexoes}

🌐 *Servidor / DNS:*
{servidor}

📲 *Aplicativo na Google Play Store:*
{link_app_playstore}

📥 *Download Direto (APK Principal):*
{apk_atmos_p}

📺 *Listas de Transmissão:*
• M3U: {link_curto_m3u}
• HLS: {link_curto_hls}

💬 *Suporte:* {whatsapp_suporte}`,
  },
  {
    id: 'complete',
    title: 'Completo',
    desc: 'Boas-vindas, credenciais, apps, listas alternativas e suporte',
    content: `🎉 *BEM-VINDO! Seu Acesso Foi Liberado!*

⏳ *Atenção:* Aguarde cerca de 1 minuto antes do primeiro login para validação no servidor.

🔑 *DADOS DE ACESSO:*
👤 *Usuário:* {usuario}
🔑 *Senha:* {senha}
📦 *Plano:* {plano}
💵 *Valor:* {preco_plano}
📅 *Vencimento:* {vencimento}
📶 *Conexões:* {conexoes}

🌐 *DNS / SERVIDOR:*
{servidor}

📲 *BAIXE NOSSOS APLICATIVOS:*
• Play Store: {link_app_playstore}
• APK Direto: {apk_atmos_p}
• WebPlayer: {webplayer_url}

📺 *LISTAS PARA SMART TV & PLAYERS:*
🟢 Link M3U: {link_curto_m3u}
🟢 Link HLS: {link_curto_hls}
🔴 SSIPTV: {link_ssiptv}

💬 Dúvidas ou suporte? Estamos à sua disposição!`,
  },
  {
    id: 'default',
    title: 'Padrão do painel',
    desc: 'O modelo original, sem emojis',
    content: DEFAULT_CLIENT_DETAILS_TEMPLATE,
  },
];

const card = 'bg-raised border border-line rounded-[10px]';
const ghost =
  'h-8 px-3 rounded-lg border border-line hover:bg-hover text-xs font-medium text-fg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

/** Renderiza *negrito*, _itálico_, ~riscado~ e ```mono``` como o WhatsApp mostra. */
function WhatsAppText({ text }: { text: string }) {
  const parts = useMemo(() => {
    const out: React.ReactNode[] = [];
    // Como no WhatsApp: o marcador só vale fora de palavras (cliente_exemplo e m3u_plus ficam intactos).
    const re = /```([\s\S]+?)```|(?<![\p{L}\p{N}])\*(\S(?:[^*\n]*?\S)?)\*(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])_(\S(?:[^_\n]*?\S)?)_(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])~(\S(?:[^~\n]*?\S)?)~(?![\p{L}\p{N}])/gu;
    let last = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(text.slice(last, m.index));
      if (m[1] !== undefined) out.push(<code key={i++} className="font-mono">{m[1]}</code>);
      else if (m[2] !== undefined) out.push(<strong key={i++} className="font-semibold">{m[2]}</strong>);
      else if (m[3] !== undefined) out.push(<em key={i++}>{m[3]}</em>);
      else if (m[4] !== undefined) out.push(<s key={i++}>{m[4]}</s>);
      last = re.lastIndex;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }, [text]);
  return <>{parts}</>;
}

export const ClientModalTemplateEditor: React.FC = () => {
  const { profile, customers } = useSigmaStore();
  const [saved, setSaved] = useState<string>(() => readCachedTemplate());
  const [template, setTemplate] = useState<string>(saved);
  const [source, setSource] = useState<'loading' | 'server' | 'default'>('loading');
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tagQuery, setTagQuery] = useState('');
  const [previewMode, setPreviewMode] = useState<'whatsapp' | 'plain'>('whatsapp');
  const [previewId, setPreviewId] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initialRef = useRef(saved);

  const isAdmin = profile?.role === 'admin' || profile?.username === 'admin';
  const dirty = template !== saved;

  useEffect(() => {
    let alive = true;
    loadTemplate(true).then(({ template: t, fromServer }) => {
      if (!alive) return;
      setSaved(t);
      // Só troca o texto se o usuário ainda não começou a editar.
      setTemplate((cur) => (cur === initialRef.current ? t : cur));
      setSource(fromServer ? 'server' : 'default');
    });
    return () => {
      alive = false;
    };
  }, []);

  // Aviso ao fechar a aba com alterações não salvas.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const flash = (ok: boolean, text: string, ms = 3500) => {
    setMsg({ ok, text });
    window.setTimeout(() => setMsg(null), ms);
  };

  const handleSave = useCallback(async () => {
    if (!isAdmin || saving || !dirty) return;
    if (template.trim().length < 10) {
      flash(false, 'O modelo está vazio demais para salvar.');
      return;
    }
    setSaving(true);
    try {
      await saveTemplate(template);
      const clean = template.replace(/\s+$/, '');
      setSaved(clean);
      setTemplate(clean);
      setSource('server');
      flash(true, 'Salvo no servidor. Todos os painéis e revendas já usam este modelo.');
    } catch (err) {
      flash(false, 'Não salvou no servidor: ' + extractErrorMessage(err, 'erro desconhecido'), 6000);
    } finally {
      setSaving(false);
    }
  }, [isAdmin, saving, dirty, template]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSave]);

  const insertTag = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setTemplate((p) => p + tag);
      return;
    }
    const s = el.selectionStart ?? template.length;
    const e = el.selectionEnd ?? template.length;
    setTemplate(template.slice(0, s) + tag + template.slice(e));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(s + tag.length, s + tag.length);
    }, 0);
  };

  const applyPreset = (content: string) => {
    if (dirty && template !== content && !window.confirm('Substituir o texto atual pelo modelo pronto? As alterações não salvas serão perdidas.')) return;
    setTemplate(content);
  };

  const previewCustomer = useMemo(() => {
    if (!previewId) return SAMPLE_CUSTOMER;
    return (customers || []).find((c: any) => String(c.id) === previewId) || SAMPLE_CUSTOMER;
  }, [previewId, customers]);
  const map = useMemo(() => buildPlaceholderMap(previewCustomer, profile), [previewCustomer, profile]);
  const rendered = useMemo(() => renderTemplate(template, map), [template, map]);
  const unknown = useMemo(() => findUnknownTags(template), [template]);
  const empty = useMemo(() => findEmptyTags(template, map), [template, map]);
  const usedCount = useMemo(() => AVAILABLE_PLACEHOLDERS.filter((p) => template.includes(p.tag)).length, [template]);

  const q = tagQuery.trim().toLowerCase();
  const filteredTags = AVAILABLE_PLACEHOLDERS.filter(
    (p) => !q || p.tag.toLowerCase().includes(q) || p.label.toLowerCase().includes(q),
  );

  const copyPreview = async () => {
    try {
      await navigator.clipboard.writeText(rendered);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      flash(false, 'Não consegui copiar a prévia.');
    }
  };

  if (!isAdmin) {
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="text-xl font-semibold text-fg">Tela de Ativação / Modal</h1>
        <div className={`${card} p-5 text-xs text-fg-muted`}>Só o administrador pode editar o modelo da mensagem de ativação.</div>
      </div>
    );
  }

  const sourceInfo =
    source === 'loading'
      ? { dot: 'bg-fg-subtle', text: 'Carregando…' }
      : dirty
        ? { dot: 'bg-warn', text: 'Alterações não salvas' }
        : source === 'server'
          ? { dot: 'bg-ok', text: 'Salvo no servidor' }
          : { dot: 'bg-fg-subtle', text: 'Usando o modelo padrão' };

  return (
    <div className="max-w-6xl mx-auto space-y-4 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-fg">Tela de Ativação / Modal</h1>
          <p className="text-xs text-fg-subtle mt-1">
            O texto que aparece em "Detalhes do Cliente" e vai pelo WhatsApp depois de criar ou renovar uma linha.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted mr-1">
            <span className={`w-1.5 h-1.5 rounded-full ${sourceInfo.dot}`} />
            {sourceInfo.text}
          </span>
          <button type="button" className={ghost} disabled={!dirty || saving} onClick={() => setTemplate(saved)} title="Voltar ao que está salvo">
            <Undo2 className="w-3.5 h-3.5 text-fg-subtle" />
            Descartar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty || saving}
            className="h-8 px-4 rounded-lg text-xs font-semibold bg-brand hover:bg-brand-hover text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="Ctrl+S"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>

      {msg && (
        <div className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line bg-raised text-xs ${msg.ok ? 'text-fg' : 'text-danger'}`} role="status">
          <span className={`w-1.5 h-1.5 rounded-full ${msg.ok ? 'bg-ok' : 'bg-danger'}`} />
          {msg.text}
        </div>
      )}

      {/* Modelos prontos */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PRESET_TEMPLATES.map((p) => {
          const active = template === p.content;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.content)}
              className={`${card} text-left px-4 py-3 cursor-pointer transition-colors ${active ? 'border-fg-muted' : 'hover:border-line-strong'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-fg">{p.title}</span>
                {active && <Check className="w-3.5 h-3.5 text-fg" />}
              </div>
              <div className="text-[11px] text-fg-subtle mt-0.5 leading-snug">{p.desc}</div>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Editor */}
        <div className="space-y-4 min-w-0">
          <div className={`${card} overflow-hidden`}>
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-line">
              <span className="text-xs font-semibold text-fg">Texto do modelo</span>
              <div className="flex items-center gap-3 text-[11px] text-fg-subtle tabular-nums">
                <span>{template.length} caracteres</span>
                <button
                  type="button"
                  onClick={() => applyPreset(DEFAULT_CLIENT_DETAILS_TEMPLATE)}
                  className="inline-flex items-center gap-1 hover:text-fg cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Padrão
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
              rows={20}
              spellCheck={false}
              className="block w-full bg-canvas px-4 py-3 text-xs font-mono text-fg leading-relaxed resize-y focus:outline-none min-h-[22rem]"
              placeholder="Escreva a mensagem. Use as tags abaixo para os dados do cliente."
            />
            {(unknown.length > 0 || empty.length > 0) && (
              <div className="border-t border-line px-4 py-2.5 space-y-1.5 text-[11px] text-fg-muted">
                {unknown.length > 0 && (
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-warn shrink-0 mt-px" />
                    <span>
                      Tags que o painel não conhece (vão sair como texto):{' '}
                      <span className="font-mono text-fg">{unknown.join(' ')}</span>
                    </span>
                  </div>
                )}
                {empty.length > 0 && (
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-fg-subtle shrink-0 mt-px" />
                    <span>
                      Sem valor configurado na marca (saem em branco):{' '}
                      <span className="font-mono text-fg">{empty.join(' ')}</span>
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tags */}
          <div className={card}>
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-line">
              <span className="text-xs font-semibold text-fg">
                Tags <span className="text-fg-subtle font-normal">· {usedCount} de {AVAILABLE_PLACEHOLDERS.length} em uso</span>
              </span>
              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  placeholder="Buscar tag"
                  className="w-full h-7 bg-canvas border border-line rounded-md pl-8 pr-2 text-[11px] text-fg placeholder-fg-subtle focus:outline-none focus:border-line-strong"
                />
              </div>
            </div>
            <div className="p-4 space-y-3">
              {PLACEHOLDER_GROUPS.map((g) => {
                const items = filteredTags.filter((p) => p.group === g);
                if (!items.length) return null;
                return (
                  <div key={g}>
                    <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-1.5">{g}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map((p) => {
                        const used = template.includes(p.tag);
                        return (
                          <button
                            key={p.tag}
                            type="button"
                            onClick={() => insertTag(p.tag)}
                            title={`Inserir ${p.tag}`}
                            className={`h-7 px-2 rounded-md border text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              used ? 'border-line-strong text-fg bg-hover' : 'border-line text-fg-muted hover:text-fg hover:border-line-strong'
                            }`}
                          >
                            {p.label}
                            <span className="font-mono text-[10px] text-fg-subtle">{p.tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {!filteredTags.length && <div className="text-[11px] text-fg-subtle">Nenhuma tag com "{tagQuery}".</div>}
            </div>
          </div>
        </div>

        {/* Prévia */}
        <div className="min-w-0">
          <div className={`${card} overflow-hidden lg:sticky lg:top-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-line">
              <span className="text-xs font-semibold text-fg">Prévia</span>
              <div className="flex items-center gap-2">
                <select
                  value={previewId}
                  onChange={(e) => setPreviewId(e.target.value)}
                  className="h-7 max-w-[11rem] bg-canvas border border-line rounded-md px-2 text-[11px] text-fg focus:outline-none focus:border-line-strong"
                  title="Cliente usado na prévia"
                >
                  <option value="">Cliente de exemplo</option>
                  {(customers || []).slice(0, 200).map((c: any) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.username}
                    </option>
                  ))}
                </select>
                <div className="flex h-7 rounded-md border border-line overflow-hidden text-[11px]">
                  {(['whatsapp', 'plain'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPreviewMode(m)}
                      className={`px-2 cursor-pointer ${previewMode === m ? 'bg-hover text-fg' : 'text-fg-muted hover:text-fg'}`}
                    >
                      {m === 'whatsapp' ? 'WhatsApp' : 'Texto'}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={copyPreview} className={`${ghost} h-7 px-2`} title="Copiar prévia">
                  {copied ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5 text-fg-subtle" />}
                </button>
              </div>
            </div>
            <div className="p-4 bg-canvas max-h-[70vh] overflow-y-auto">
              <div
                className={`text-fg leading-relaxed whitespace-pre-wrap break-words ${
                  previewMode === 'plain' ? 'font-mono text-[12px]' : 'text-[12.5px] rounded-lg border border-line bg-raised px-3.5 py-3 max-w-[30rem]'
                }`}
              >
                {previewMode === 'whatsapp' ? <WhatsAppText text={rendered} /> : rendered}
              </div>
            </div>
            <div className="px-4 py-2.5 border-t border-line text-[11px] text-fg-subtle">
              {previewId ? 'Dados reais do cliente escolhido. Nada é enviado.' : 'Dados fictícios. Escolha um cliente para ver com dados reais.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
