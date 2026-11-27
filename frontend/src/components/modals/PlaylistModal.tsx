import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Customer } from '../../types';
import { APP_CONFIG, useBrandConfig, getBrandApiEndpoints, getFranchiseDomain } from '../../config/appConfig';
import { useSigmaStore } from '../../store/SigmaStore';
import {
  Copy, Check, X, Settings, RotateCcw, Eye, Save, Sparkles, CheckCircle2,
  FileText, KeyRound
} from 'lucide-react';
import { CustomerNotesModal } from './CustomerNotesModal';
import { extractErrorMessage } from '../../utils/errors';
import { getResolvedDnsBaseUrl } from '../../utils/dns';

export const DEFAULT_CLIENT_DETAILS_TEMPLATE = `*Dados de Acesso:*

*Usuário:* {usuario}
*Senha:* {senha}
*Plano:* {plano}
*Vencimento:* {vencimento}
*Conexões / Telas:* {conexoes}

*Servidor / DNS:*
{servidor}

*Smart TV / IBO Player / Fire Stick (Recomendado):*
{link_smart_tv}

*Lista M3U (Link Curto):*
{link_curto_m3u}

*Lista HLS (Link Curto):*
{link_curto_hls}

*Lista Completa (M3U):*
{link_grande_m3u}`;

export const AVAILABLE_PLACEHOLDERS = [
  { tag: '{usuario}', label: 'Usuário' },
  { tag: '{senha}', label: 'Senha' },
  { tag: '{plano}', label: 'Plano' },
  { tag: '{preco_plano}', label: 'Preço' },
  { tag: '{link_pagamento}', label: 'Link Pagamento' },
  { tag: '{criado_em}', label: 'Data Criação' },
  { tag: '{vencimento}', label: 'Vencimento' },
  { tag: '{conexoes}', label: 'Conexões / Telas' },
  { tag: '{servidor}', label: 'URL Servidor' },
  { tag: '{link_smart_tv}', label: 'Smart TV (IBO/LG/Samsung/Fire)' },
  { tag: '{link_canais_ao_vivo}', label: 'Apenas Canais Ao Vivo' },
  { tag: '{link_curto_m3u}', label: 'Link Curto M3U' },
  { tag: '{link_curto_hls}', label: 'Link Curto HLS' },
  { tag: '{link_grande_m3u}', label: 'Link Completo M3U' },
  { tag: '{link_grande_hls}', label: 'Link Completo HLS' },
  { tag: '{link_ssiptv}', label: 'Link SSIPTV' },
  { tag: '{url_xciptv}', label: 'URL XCIPTV' },
  { tag: '{url_smarters}', label: 'URL Smarters' },
  { tag: '{dns_stb}', label: 'DNS STB' },
  { tag: '{webplayer_url}', label: 'WebPlayer' },
  { tag: '{whatsapp_suporte}', label: 'WhatsApp Suporte' },
  { tag: '{notas}', label: 'Notas / Acessos Remotos' },
  { tag: '{observacoes}', label: 'Observações' }
];

interface PlaylistModalProps {
  customer: Customer | null;
  isOpen?: boolean;
  onClose: () => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({ customer, isOpen, onClose }) => {
  const { profile } = useSigmaStore();
  const [template, setTemplate] = useState<string>(DEFAULT_CLIENT_DETAILS_TEMPLATE);
  const [draftTemplate, setDraftTemplate] = useState<string>(DEFAULT_CLIENT_DETAILS_TEMPLATE);
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isMaster = profile?.role === 'admin' || profile?.username === 'admin';

  useEffect(() => {
    let localSaved = '';
    try {
      localSaved = localStorage.getItem('sigma_client_details_template') || '';
    } catch {}

    if (localSaved && localSaved.trim().length > 10) {
      setTemplate(localSaved);
      setDraftTemplate(localSaved);
    }

    const handleTemplateUpdate = (event: any) => {
      if (event?.detail && typeof event.detail === 'string' && event.detail.trim().length > 10) {
        setTemplate(event.detail);
        setDraftTemplate(event.detail);
      } else {
        try {
          const updated = localStorage.getItem('sigma_client_details_template');
          if (updated && updated.trim().length > 10) {
            setTemplate(updated);
            setDraftTemplate(updated);
          }
        } catch {}
      }
    };

    window.addEventListener('client_details_template_updated', handleTemplateUpdate);
    window.addEventListener('storage', handleTemplateUpdate);

    return () => {
      window.removeEventListener('client_details_template_updated', handleTemplateUpdate);
      window.removeEventListener('storage', handleTemplateUpdate);
    };
  }, []);

  const brand = useBrandConfig();
  const serverUrl = (
    (customer as any)?.delivery_base_url ||
    ((customer as any)?.m3u_url && (() => { try { return new URL((customer as any).m3u_url).origin; } catch { return ''; } })()) ||
    getResolvedDnsBaseUrl()
  ).replace(/\/+$/, '');

  const cleanServerDomain = (() => {
    try {
      return new URL(serverUrl).host;
    } catch {
      return serverUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'dnspro.tv-fast.com';
    }
  })();

  const shortBase = serverUrl;

  const customerAny = (customer || {}) as any;
  const username = customer?.username || '';
  const password = customer?.password || customerAny.senha_usuario || '';

  const formatDateTime = (dateVal: any) => {
    if (!dateVal) {
      const now = new Date();
      return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    }
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return String(dateVal);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    } catch {
      return String(dateVal);
    }
  };

  const formatDateOnly = (dateVal: any) => {
    if (!dateVal) return 'Em breve';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) {
        const str = String(dateVal);
        return str.includes(':') ? str : `${str} 23:59:59`;
      }
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} 23:59:59`;
    } catch {
      return String(dateVal);
    }
  };

  const rawPrice = Number(customerAny.price ?? customerAny.subscription_value ?? customerAny.monthly_cost ?? 0);
  const formattedPrice = `R$ ${rawPrice.toFixed(2).replace('.', ',')}`;

  const planoName = customerAny.package_name || customerAny.packageName || customerAny.plano || customer?.package || 'PLANO COMPLETO (1 Tela)';
  const conexoes = String(customerAny.connections || customerAny.max_connections || customerAny.conexoes || 1);
  const dataCriacao = formatDateTime(customerAny.created_at || customerAny.criado_em);
  const dataVencimento = formatDateOnly(customerAny.vencimento || customerAny.expires_at || customerAny.expiresAt || customerAny.expiration || customerAny.exp_date);

  const paymentLink = customerAny.payment_link || customerAny.checkout_url || (customer?.id ? `${serverUrl}/checkout/${customer.id}` : `${serverUrl}/checkout`);

  const placeholderMap: Record<string, string> = {
    '{usuario}': username,
    '{senha}': password,
    '{plano}': planoName,
    '{preco_plano}': formattedPrice,
    '{link_pagamento}': paymentLink,
    '{criado_em}': dataCriacao,
    '{vencimento}': dataVencimento,
    '{conexoes}': conexoes,
    '{servidor}': serverUrl,
    '{url_xciptv}': serverUrl,
    '{url_smarters}': serverUrl,
    '{dns_stb}': APP_CONFIG.dnsStb || cleanServerDomain,
    '{link_app_playstore}': APP_CONFIG.playStoreUrl || '',
    '{link_smart_tv}': `${shortBase}/p/${username}/${password}/smart.m3u8`,
    '{link_canais_ao_vivo}': `${shortBase}/p/${username}/${password}/live.m3u8`,
    '{link_grande_m3u}': `${serverUrl}/get.php?username=${username}&password=${password}&type=m3u_plus&output=mpegts`,
    '{link_grande_hls}': `${serverUrl}/get.php?username=${username}&password=${password}&type=m3u_plus&output=hls`,
    '{link_curto_m3u}': `${shortBase}/p/${username}/${password}/m3u`,
    '{link_curto_hls}': `${shortBase}/p/${username}/${password}/hls`,
    '{link_ssiptv}': `${shortBase}/p/${username}/${password}/ssiptv`,
    '{link_cloudy}': `${serverUrl}/get.php?username=${username}&password=${password}&type=m3u_plus&output=hls`,
    '{webplayer_url}': APP_CONFIG.webPlayerUrl || `${serverUrl}/webplayer`,
    '{loja_app_url}': APP_CONFIG.appStoreUrl || '',
    '{apk_atmos_p}': APP_CONFIG.primaryApkUrl || '',
    '{apk_atmos_ibo}': APP_CONFIG.secondaryApkUrl || '',
    '{whatsapp_suporte}': (profile as any)?.whatsapp || (profile as any)?.phone || APP_CONFIG.supportWhatsApp || '',
    '{notas}': customer?.notes || customerAny.notas || '',
    '{observacoes}': customer?.notes || customerAny.notas || ''
  };

  const renderedContent = useMemo(() => {
    let result = template;
    for (const [tag, val] of Object.entries(placeholderMap)) {
      result = result.split(tag).join(val);
    }
    return result;
  }, [template, placeholderMap]);

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(renderedContent);
      setCopied(true);
      setStatusMessage('Copiado com sucesso para a área de transferência!');
      setTimeout(() => {
        setCopied(false);
        setStatusMessage(null);
      }, 2500);
      return true;
    } catch {
      setStatusMessage('Falha ao copiar. Selecione o texto manualmente.');
      setTimeout(() => setStatusMessage(null), 3000);
      return false;
    }
  };

  const handleCopyAndClose = async () => {
    await handleCopyText();
    setTimeout(() => {
      onClose();
    }, 400);
  };

  const handleOpenWhatsApp = () => {
    handleCopyText();
    const phone = String(customerAny.phone || customerAny.whatsapp || '').replace(/\D/g, '');
    const encoded = encodeURIComponent(renderedContent);
    const targetUrl = phone.length >= 8
      ? `https://api.whatsapp.com/send?phone=${phone.startsWith('55') ? phone : ('55' + phone)}&text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;

    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const insertPlaceholder = (tag: string) => {
    if (!textareaRef.current) {
      setDraftTemplate((prev) => prev + ' ' + tag);
      return;
    }
    const el = textareaRef.current;
    const start = el.selectionStart || 0;
    const end = el.selectionEnd || 0;
    const current = draftTemplate;
    const updated = current.substring(0, start) + tag + current.substring(end);
    setDraftTemplate(updated);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + tag.length, start + tag.length);
    }, 50);
  };

  const handleSaveTemplate = async () => {
    if (!isMaster) return;
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const finalSaved = draftTemplate.trim();
      setTemplate(finalSaved);
      try {
        localStorage.setItem('sigma_client_details_template', finalSaved);
        window.dispatchEvent(new CustomEvent('client_details_template_updated', { detail: finalSaved }));
      } catch {}

      setStatusMessage('Modelo salvo com sucesso!');
      setIsEditing(false);
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      setStatusMessage('Erro ao salvar modelo: ' + extractErrorMessage(err, 'Falha ao salvar'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToDefault = () => {
    if (confirm('Deseja restaurar o modelo padrão de fábrica para os detalhes do cliente?')) {
      setDraftTemplate(DEFAULT_CLIENT_DETAILS_TEMPLATE);
      setTemplate(DEFAULT_CLIENT_DETAILS_TEMPLATE);
      try {
        localStorage.setItem('sigma_client_details_template', DEFAULT_CLIENT_DETAILS_TEMPLATE);
        window.dispatchEvent(new CustomEvent('client_details_template_updated', { detail: DEFAULT_CLIENT_DETAILS_TEMPLATE }));
      } catch {}
      setStatusMessage('Modelo padrão restaurado com sucesso!');
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  if (!customer || isOpen === false) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 md:p-6 animate-fade-in select-none">
      <div className="bg-[#12131A] border border-[#243041] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        
        {/* Cabeçalho */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#243041] shrink-0 bg-[#161722]">
          <div className="flex items-center gap-2">
            <h3 className="text-white font-bold text-sm tracking-wide">
              Detalhes do Cliente
            </h3>
            {isMaster && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#3b82f6]/15 text-[#3b82f6] font-semibold border border-[#3b82f6]/30">
                Master Admin
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isMaster && (
              <button
                onClick={() => {
                  if (isEditing) {
                    setDraftTemplate(template);
                  }
                  setIsEditing(!isEditing);
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  isEditing
                    ? 'bg-[#3b82f6] text-white shadow-md'
                    : 'bg-[#1F212D] text-[#9aa8bc] hover:text-white hover:bg-[#2A2C3C]'
                }`}
                title="Personalizar texto e placeholders do modelo"
              >
                {isEditing ? <Eye className="w-3.5 h-3.5" /> : <Settings className="w-3.5 h-3.5 text-[#3b82f6]" />}
                <span>{isEditing ? 'Ver Prévia' : 'Personalizar Modelo'}</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1 rounded-lg text-[#9aa8bc] hover:text-white hover:bg-[#1F212D] transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notificação Toast */}
        {statusMessage && (
          <div className="mx-4 mt-3 px-3.5 py-2 bg-[#14181f] border border-[#3b82f6]/40 rounded-xl text-xs text-[#38bdf8] flex items-center gap-2 animate-fade-in shrink-0">
            <CheckCircle2 className="w-4 h-4 text-[#22c55e] shrink-0" />
            <span className="font-medium">{statusMessage}</span>
          </div>
        )}

        {/* Conteúdo Central */}
        <div className="p-4 md:p-5 overflow-y-auto space-y-4 flex-1">
          {isEditing ? (
            /* Modo de Edição Exclusivo Master */
            <div className="space-y-3 animate-fade-in">
              <div className="p-3 bg-[#161722] rounded-xl border border-[#243041] text-[11px] text-[#9aa8bc] space-y-1.5">
                <div className="flex items-center justify-between text-white font-semibold">
                  <span className="flex items-center gap-1.5 text-[#3b82f6]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Editor de Template de Mensagem (Master)
                  </span>
                  <button
                    onClick={handleResetToDefault}
                    className="text-[10px] text-[#ef4444] hover:underline flex items-center gap-1 cursor-pointer"
                    title="Voltar ao modelo original"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restaurar Padrão
                  </button>
                </div>
                <p>
                  Insira as tags abaixo no texto. Ao abrir os detalhes de qualquer cliente, as tags serão substituídas automaticamente pelos dados reais.
                </p>

                {/* Chips de Placeholders */}
                <div className="pt-2">
                  <div className="text-[10px] font-bold text-[#6b7a90] uppercase mb-1">
                    Tags Disponíveis (Clique para inserir no texto):
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1 bg-[#0E1017] rounded-lg border border-[#1a1f29]">
                    {AVAILABLE_PLACEHOLDERS.map((item) => (
                      <button
                        key={item.tag}
                        type="button"
                        onClick={() => insertPlaceholder(item.tag)}
                        className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#14181f] hover:bg-[#3b82f6] text-[#38bdf8] hover:text-white border border-[#262838] transition-all cursor-pointer"
                        title={`Inserir ${item.tag}`}
                      >
                        {item.tag} <span className="opacity-70 text-[9px]">({item.label})</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Textarea do Template */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#9aa8bc] uppercase">
                  Texto do Modelo com Placeholders:
                </label>
                <textarea
                  ref={textareaRef}
                  value={draftTemplate}
                  onChange={(e) => setDraftTemplate(e.target.value)}
                  rows={14}
                  className="w-full rounded-xl p-3 text-xs font-mono text-[#E1E3EA] focus:outline-none leading-relaxed resize-y border border-[#282B38] focus:border-[#3b82f6]"
                  style={{ backgroundColor: '#14181f', color: '#E1E3EA' }}
                  placeholder="Escreva aqui o modelo de dados do cliente..."
                />
              </div>

              {/* Botões do Editor */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1F212D] text-[#9aa8bc] hover:text-white transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveTemplate}
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-[#3b82f6] hover:bg-[#0086D1] text-white flex items-center gap-1.5 transition-all shadow-md cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSaving ? 'Salvando...' : 'Salvar Modelo'}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Modo de Visualização */
            <div className="space-y-4">
              {/* Card de Acessos Remotos & Notas (IBO Player, Roku, MAC) */}
              {((customer?.notes && customer.notes.trim().length > 0) || (customerAny.notas && customerAny.notas.trim().length > 0)) ? (
                <div className="p-3 bg-[#FFB800]/10 border border-[#FFB800]/30 rounded-xl flex items-center justify-between gap-3 animate-fade-in">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#FFB800]/20 flex items-center justify-center text-[#FFB800] shrink-0 border border-[#FFB800]/40">
                      <KeyRound className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>Acessos Remotos / Notas Salvas</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#FFB800]/20 text-[#FFB800] font-semibold">
                          IBO / Roku / Apps
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9aa8bc] truncate">
                        Códigos de ativação e dados internos cadastrados para este cliente
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNotesOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#FFB800] hover:bg-[#FFB800]/90 text-black font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-md transition-all cursor-pointer hover:scale-105"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Ver Códigos</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between px-3 py-2 bg-[#161722] border border-[#243041] rounded-xl text-xs text-[#9aa8bc]">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#6b7a90]" />
                    <span>Nenhum código remoto cadastrado para este cliente</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotesOpen(true)}
                    className="text-[11px] font-bold text-[#FFB800] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    + Adicionar Códigos (IBO/Roku)
                  </button>
                </div>
              )}

              {/* Caixa de Detalhes do Cliente */}
              <div
                className="rounded-xl p-4 text-[12px] font-mono text-[#E1E3EA] leading-relaxed max-h-[56vh] overflow-y-auto whitespace-pre-wrap select-text border border-[#282B38] shadow-inner"
                style={{ backgroundColor: '#14181f', color: '#E1E3EA' }}
              >
                {renderedContent}
              </div>

              {/* Botões de Ação Inferiores */}
              <div className="pt-2 border-t border-[#243041]/80 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#14181f] hover:bg-[#1e293b] text-[#9aa8bc] hover:text-white border border-[#243041] hover:border-[#334155] transition-all cursor-pointer shadow-xs order-3 sm:order-1 text-center"
                >
                  Fechar
                </button>

                <div className="flex items-center gap-2 order-1 sm:order-2 flex-1 sm:justify-end">
                  {/* WhatsApp */}
                  <button
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#22c55e] hover:text-emerald-300 font-bold text-xs rounded-xl border border-[#22c55e]/30 hover:border-[#22c55e]/50 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-xs"
                    title="Copiar dados e abrir WhatsApp do cliente"
                  >
                    <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                      <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                    </svg>
                    <span>WhatsApp</span>
                  </button>

                  {/* Copiar Texto */}
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="flex-1 sm:flex-initial px-4 py-2.5 bg-[#1e293b] hover:bg-[#334155] text-white font-bold text-xs rounded-xl border border-[#334155] hover:border-[#475569] flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-xs"
                    title="Copiar texto para área de transferência"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-[#94a3b8]" />}
                    <span>{copied ? 'Copiado!' : 'Copiar Texto'}</span>
                  </button>

                  {/* Copiar e Fechar */}
                  <button
                    type="button"
                    onClick={handleCopyAndClose}
                    className="flex-1 sm:flex-initial px-5 py-2.5 bg-[#3b82f6] hover:bg-[#2563eb] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 shadow-md shadow-blue-500/20"
                    title="Copiar texto e fechar modal"
                  >
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>Copiar e Fechar</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {notesOpen && (
        <CustomerNotesModal
          customer={customer}
          isOpen={notesOpen}
          onClose={() => setNotesOpen(false)}
        />
      )}
    </div>
  );
};
