import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { Copy, Check, X, PencilLine, RotateCcw, Save, FileText, AlertTriangle } from 'lucide-react';
import { CustomerNotesModal } from './CustomerNotesModal';
import { extractErrorMessage } from '../../utils/errors';
import {
  DEFAULT_CLIENT_DETAILS_TEMPLATE,
  AVAILABLE_PLACEHOLDERS,
  PLACEHOLDER_GROUPS,
  TEMPLATE_EVENT,
  buildPlaceholderMap,
  findEmptyTags,
  findUnknownTags,
  loadTemplate,
  readCachedTemplate,
  renderTemplate,
  saveTemplate,
} from '../../utils/clientTemplate';

// Mantidos por compatibilidade com quem importava daqui.
export { DEFAULT_CLIENT_DETAILS_TEMPLATE, AVAILABLE_PLACEHOLDERS };

interface PlaylistModalProps {
  customer: Customer | null;
  isOpen?: boolean;
  onClose: () => void;
}

const STATUS_INFO: Record<string, { label: string; dot: string }> = {
  ACTIVE: { label: 'Ativo', dot: 'bg-ok' },
  TRIAL: { label: 'Teste', dot: 'bg-warn' },
  EXPIRED: { label: 'Vencido', dot: 'bg-danger' },
  BLOCKED: { label: 'Bloqueado', dot: 'bg-danger' },
};

function daysLeft(v: any): number | null {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(d.getTime())) return null;
  return Math.ceil((d.getTime() - Date.now()) / 86400000);
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({ customer, isOpen, onClose }) => {
  const { profile } = useSigmaStore();
  const [template, setTemplate] = useState<string>(() => readCachedTemplate());
  const [draft, setDraft] = useState<string>(template);
  const [isEditing, setIsEditing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isMaster = profile?.role === 'admin' || profile?.username === 'admin';
  const open = !!customer && isOpen !== false;

  useEffect(() => {
    let alive = true;
    loadTemplate().then(({ template: t }) => {
      if (alive) setTemplate(t);
    });
    const onUpdate = (e: any) => {
      const t = typeof e?.detail === 'string' && e.detail.trim().length > 10 ? e.detail : readCachedTemplate();
      setTemplate(t);
    };
    window.addEventListener(TEMPLATE_EVENT, onUpdate);
    return () => {
      alive = false;
      window.removeEventListener(TEMPLATE_EVENT, onUpdate);
    };
  }, []);

  const showToast = useCallback((kind: 'ok' | 'err', text: string, ms = 2600) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), ms);
  }, []);

  const c = (customer || {}) as any;
  const map = useMemo(() => buildPlaceholderMap(customer, profile), [customer, profile]);
  const rendered = useMemo(() => renderTemplate(template, map), [template, map]);
  const emptyTags = useMemo(() => findEmptyTags(template, map), [template, map]);
  const draftUnknown = useMemo(() => (isEditing ? findUnknownTags(draft) : []), [draft, isEditing]);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
      return true;
    } catch {
      showToast('err', 'Não consegui copiar. Selecione o texto e copie manualmente.', 3500);
      return false;
    }
  };

  const handleCopyAndClose = async () => {
    if (await copy(rendered, 'all')) window.setTimeout(onClose, 350);
  };

  const handleWhatsApp = () => {
    copy(rendered, 'all');
    const phone = String(c.phone || c.whatsapp || c.customer_phone || '').replace(/\D/g, '');
    const text = encodeURIComponent(rendered);
    const url = phone.length >= 8
      ? `https://api.whatsapp.com/send?phone=${phone.startsWith('55') ? phone : '55' + phone}&text=${text}`
      : `https://api.whatsapp.com/send?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const insertTag = (tag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((p) => p + tag);
      return;
    }
    const s = el.selectionStart ?? draft.length;
    const e = el.selectionEnd ?? draft.length;
    setDraft(draft.slice(0, s) + tag + draft.slice(e));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(s + tag.length, s + tag.length);
    }, 0);
  };

  const handleSave = async () => {
    if (!isMaster || isSaving) return;
    setIsSaving(true);
    try {
      await saveTemplate(draft);
      setTemplate(draft.replace(/\s+$/, ''));
      setIsEditing(false);
      showToast('ok', 'Modelo salvo no servidor. Vale para todos os painéis.');
    } catch (err) {
      showToast('err', 'Não salvou: ' + extractErrorMessage(err, 'falha ao gravar no servidor'), 5000);
    } finally {
      setIsSaving(false);
    }
  };

  // Esc fecha (ou sai da edição); Ctrl+S salva na edição.
  useEffect(() => {
    if (!open || notesOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isEditing) {
          setDraft(template);
          setIsEditing(false);
        } else onClose();
      } else if (isEditing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const status = STATUS_INFO[String(c.status || '').toUpperCase()] || null;
  const left = daysLeft(c.expires_at || c.expiresAt || c.expiration || c.exp_date || c.vencimento);
  const hasNotes = !!String(c.notes || c.notas || '').trim();
  const quick: { key: string; label: string; value: string }[] = [
    { key: 'user', label: 'Usuário', value: map['{usuario}'] },
    { key: 'pass', label: 'Senha', value: map['{senha}'] },
    { key: 'dns', label: 'DNS', value: map['{servidor}'] },
    { key: 'm3u', label: 'M3U curto', value: map['{link_curto_m3u}'] },
    { key: 'smart', label: 'Smart TV', value: map['{link_smart_tv}'] },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 md:p-6 animate-fade-in"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !isEditing) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Detalhes do cliente"
    >
      <div className="bg-panel border border-line rounded-2xl w-full max-w-xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-line shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] text-fg-subtle">Detalhes do cliente</div>
            <div className="flex items-center gap-2 mt-0.5">
              <h3 className="text-fg font-semibold text-base truncate tabular-nums">{c.username || '—'}</h3>
              {status && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-fg-muted shrink-0">
                  <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                  {status.label}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-fg-muted">
              <span>{map['{plano}']}</span>
              <span>{map['{conexoes}']} tela(s)</span>
              <span>
                Vence {map['{vencimento}'].split(' ')[0]}
                {left !== null && (
                  <span className={left < 0 ? 'text-danger' : left <= 3 ? 'text-warn' : 'text-fg-subtle'}>
                    {' '}· {left < 0 ? `vencido há ${-left}d` : left === 0 ? 'vence hoje' : `${left}d restantes`}
                  </span>
                )}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isMaster && !isEditing && (
              <button
                type="button"
                onClick={() => { setDraft(template); setIsEditing(true); }}
                className="h-8 px-2.5 rounded-lg text-xs text-fg-muted hover:text-fg hover:bg-hover inline-flex items-center gap-1.5 cursor-pointer"
                title="Editar o modelo da mensagem (vale para todos)"
              >
                <PencilLine className="w-3.5 h-3.5" />
                Editar modelo
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 grid place-items-center rounded-lg text-fg-muted hover:text-fg hover:bg-hover cursor-pointer"
              title="Fechar (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`mx-5 mt-3 px-3 py-2 rounded-lg border text-xs flex items-center gap-2 shrink-0 ${
              toast.kind === 'ok' ? 'border-line bg-raised text-fg' : 'border-danger/40 bg-danger/10 text-fg'
            }`}
            role="status"
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toast.kind === 'ok' ? 'bg-ok' : 'bg-danger'}`} />
            {toast.text}
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {isEditing ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-fg-muted">
                  Clique numa tag para inserir no cursor. Salvar grava no servidor para todos os painéis.
                </p>
                <button
                  type="button"
                  onClick={() => setDraft(DEFAULT_CLIENT_DETAILS_TEMPLATE)}
                  className="text-[11px] text-fg-muted hover:text-fg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Padrão
                </button>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-2 rounded-lg border border-line p-2">
                {PLACEHOLDER_GROUPS.map((g) => (
                  <div key={g} className="flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-fg-subtle w-24 shrink-0">{g}</span>
                    {AVAILABLE_PLACEHOLDERS.filter((p) => p.group === g).map((p) => (
                      <button
                        key={p.tag}
                        type="button"
                        onClick={() => insertTag(p.tag)}
                        title={p.tag}
                        className="px-1.5 py-0.5 rounded text-[10px] bg-raised border border-line text-fg-muted hover:text-fg hover:border-line-strong cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={14}
                spellCheck={false}
                className="w-full rounded-lg p-3 text-xs font-mono text-fg bg-canvas leading-relaxed resize-y border border-line focus:border-line-strong focus:outline-none"
              />
              {draftUnknown.length > 0 && (
                <div className="flex items-start gap-2 text-[11px] text-fg-muted">
                  <AlertTriangle className="w-3.5 h-3.5 text-warn shrink-0 mt-px" />
                  <span>Tags desconhecidas (vão aparecer como texto): <span className="font-mono text-fg">{draftUnknown.join(' ')}</span></span>
                </div>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setDraft(template); setIsEditing(false); }}
                  className="h-9 px-3 rounded-lg text-xs text-fg-muted hover:text-fg hover:bg-hover cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving || draft.trim().length < 10 || draft === template}
                  className="h-9 px-4 rounded-lg text-xs font-semibold bg-brand hover:bg-brand-hover text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Ctrl+S"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Salvando…' : 'Salvar modelo'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Cópia rápida */}
              <div className="flex flex-wrap gap-1.5">
                {quick.map((q) => (
                  <button
                    key={q.key}
                    type="button"
                    disabled={!q.value}
                    onClick={() => copy(q.value, q.key)}
                    title={q.key === 'pass' ? 'Copiar senha' : q.value}
                    className="h-7 px-2.5 rounded-md border border-line bg-raised text-[11px] text-fg-muted hover:text-fg hover:border-line-strong inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    {copiedKey === q.key ? <Check className="w-3 h-3 text-ok" /> : <Copy className="w-3 h-3" />}
                    {copiedKey === q.key ? 'Copiado' : q.label}
                  </button>
                ))}
              </div>

              {/* Notas / códigos de app */}
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-line bg-raised">
                <div className="min-w-0 flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${hasNotes ? 'bg-warn' : 'bg-fg-subtle/50'}`} />
                  <div className="min-w-0">
                    <div className="text-xs text-fg">{hasNotes ? 'Notas e códigos de app salvos' : 'Sem notas ou códigos de app'}</div>
                    {hasNotes && <div className="text-[11px] text-fg-muted truncate">{String(c.notes || c.notas)}</div>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotesOpen(true)}
                  className="h-7 px-2.5 rounded-md text-[11px] text-fg-muted hover:text-fg hover:bg-hover inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {hasNotes ? 'Ver' : 'Adicionar'}
                </button>
              </div>

              {/* Mensagem */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-fg-subtle">Mensagem que será enviada</span>
                  <span className="text-[11px] text-fg-subtle tabular-nums">{rendered.length} caracteres</span>
                </div>
                <div className="rounded-lg p-3.5 text-[12px] font-mono text-fg bg-canvas leading-relaxed max-h-[46vh] overflow-y-auto whitespace-pre-wrap break-words select-text border border-line">
                  {rendered}
                </div>
                {emptyTags.length > 0 && (
                  <div className="mt-2 flex items-start gap-2 text-[11px] text-fg-muted">
                    <AlertTriangle className="w-3.5 h-3.5 text-warn shrink-0 mt-px" />
                    <span>
                      Sem valor configurado (sai em branco): <span className="font-mono text-fg">{emptyTags.join(' ')}</span>
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {!isEditing && (
          <div className="px-5 py-3.5 border-t border-line flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-lg text-xs text-fg-muted hover:text-fg hover:bg-hover cursor-pointer"
            >
              Fechar
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleWhatsApp}
                className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg text-xs font-medium border border-line bg-raised text-fg hover:border-line-strong inline-flex items-center justify-center gap-2 cursor-pointer"
                title="Copia a mensagem e abre o WhatsApp do cliente"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => copy(rendered, 'all')}
                className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg text-xs font-medium border border-line bg-raised text-fg hover:border-line-strong inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedKey === 'all' ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKey === 'all' ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={handleCopyAndClose}
                className="flex-1 sm:flex-initial h-9 px-4 rounded-lg text-xs font-semibold bg-brand hover:bg-brand-hover text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Copiar e fechar
              </button>
            </div>
          </div>
        )}
      </div>

      {notesOpen && <CustomerNotesModal customer={customer} isOpen={notesOpen} onClose={() => setNotesOpen(false)} />}
    </div>
  );
};
