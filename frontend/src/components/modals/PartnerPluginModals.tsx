import React, { useState, useEffect } from 'react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';
import { getResolvedDnsDomain } from '../../utils/dns';
import {
  Tv2,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Send,
  Sparkles,
  ShieldCheck,
  Smartphone
} from 'lucide-react';

type PartnerApp = { id: number | string; name: string };

interface PartnerPluginModalProps {
  customer: Customer | null;
  isOpen: boolean;
  initialPlugin?: 'ibosol-playlist' | 'gerenciaapp' | 'maxplayer';
  onClose: () => void;
}

export const PartnerPluginModal: React.FC<PartnerPluginModalProps> = ({
  customer,
  isOpen,
  initialPlugin,
  onClose
}) => {
  const {
    hasMaxPlayerPlugin,
    hasGerenciaAppPlugin,
    hasIbosolPlaylistPlugin,
    installedPlugins,
    updateCustomer
  } = useSigmaStore();

  const availableTabs = [
    hasIbosolPlaylistPlugin && { id: 'ibosol-playlist' as const, label: 'IBOSOL (Enviar Playlist)' },
    hasGerenciaAppPlugin && { id: 'gerenciaapp' as const, label: 'GerenciaApp (Ativar MAC)' },
    hasMaxPlayerPlugin && { id: 'maxplayer' as const, label: 'Max Player (Ativar Conta)' }
  ].filter(Boolean) as Array<{ id: 'ibosol-playlist' | 'gerenciaapp' | 'maxplayer'; label: string }>;

  const [activeTab, setActiveTab] = useState<'ibosol-playlist' | 'gerenciaapp' | 'maxplayer'>('ibosol-playlist');

  useEffect(() => {
    if (initialPlugin && availableTabs.some((t) => t.id === initialPlugin)) {
      setActiveTab(initialPlugin);
    } else if (availableTabs.length > 0) {
      setActiveTab(availableTabs[0].id);
    }
  }, [initialPlugin, hasIbosolPlaylistPlugin, hasGerenciaAppPlugin, hasMaxPlayerPlugin, isOpen]);

  const defaultDns = getResolvedDnsDomain() || window.location.host;

  // Common MAC state
  const existingMac =
    (customer as any)?.partnerApp?.mac ||
    (customer as any)?.partner_app?.mac ||
    (customer as any)?.mac ||
    '';
  const [mac, setMac] = useState(existingMac);

  // IBOSOL Playlist state
  const [iboAppId, setIboAppId] = useState<number>(13);
  const [iboApps, setIboApps] = useState<PartnerApp[]>([]);
  const [iboAppsLoading, setIboAppsLoading] = useState(false);
  const [iboAppsError, setIboAppsError] = useState<string | null>(null);
  const [iboPlaylistName, setIboPlaylistName] = useState<string>('TV FAST PRO');
  const [iboPlaylistType, setIboPlaylistType] = useState<'xc' | 'url'>('xc');
  const [iboDns, setIboDns] = useState<string>(`http://${defaultDns}`);
  const [iboPin, setIboPin] = useState<string>('0000');
  const [detectingMac, setDetectingMac] = useState(false);

  // GerenciaApp state
  const [gerAppId, setGerAppId] = useState<string>('');
  const [gerApps, setGerApps] = useState<PartnerApp[]>([]);
  const [gerAppsLoading, setGerAppsLoading] = useState(false);
  const [gerAppsError, setGerAppsError] = useState<string | null>(null);
  const [gerDns, setGerDns] = useState<string>(`http://${defaultDns}`);
  const [gerListTitle, setGerListTitle] = useState<string>('FAST TV');
  const [gerExpiresAt, setGerExpiresAt] = useState<string>(() => {
    const d = new Date(Date.now() + 365 * 86400 * 1000);
    return d.toISOString().split('T')[0];
  });

  // MaxPlayer state
  const [mpDurationDays, setMpDurationDays] = useState<number>(30);
  const [mpConnections, setMpConnections] = useState<number>(customer?.max_connections || 1);
  const [mpDns, setMpDns] = useState<string>(defaultDns);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Catálogos de apps vêm dos próprios plugins (sem lista fixa no painel).
  useEffect(() => {
    if (!isOpen || !hasIbosolPlaylistPlugin || activeTab !== 'ibosol-playlist') return;
    let cancelled = false;
    setIboAppsLoading(true);
    setIboAppsError(null);
    ssmediaService
      .callPlugin('ibosol-playlist', 'catalog', {})
      .then((r: any) => {
        if (cancelled) return;
        const list: PartnerApp[] = Array.isArray(r?.apps) ? r.apps : [];
        setIboApps(list);
        if (list.length > 0 && !list.some((x) => Number(x.id) === Number(iboAppId))) setIboAppId(Number(list[0].id));
      })
      .catch((err: any) => {
        if (cancelled) return;
        setIboApps([]);
        setIboAppsError(err?.message || 'Falha ao carregar aplicativos IBOSOL.');
      })
      .finally(() => {
        if (!cancelled) setIboAppsLoading(false);
      });
    return () => { cancelled = true; };
  }, [isOpen, hasIbosolPlaylistPlugin, activeTab]);

  useEffect(() => {
    if (!isOpen || !hasGerenciaAppPlugin || activeTab !== 'gerenciaapp') return;
    let cancelled = false;
    setGerAppsLoading(true);
    setGerAppsError(null);
    ssmediaService
      .callPlugin('gerenciaapp', 'apps', {})
      .then((r: any) => {
        if (cancelled) return;
        const list: PartnerApp[] = Array.isArray(r?.apps) ? r.apps : [];
        setGerApps(list);
        if (list.length > 0 && !list.some((x) => String(x.id) === String(gerAppId))) setGerAppId(String(list[0].id));
      })
      .catch((err: any) => {
        if (cancelled) return;
        setGerApps([]);
        setGerAppsError(err?.message || 'Falha ao carregar aplicativos do GerenciaApp.');
      })
      .finally(() => {
        if (!cancelled) setGerAppsLoading(false);
      });
    return () => { cancelled = true; };
  }, [isOpen, hasGerenciaAppPlugin, activeTab]);

  useEffect(() => {
    if (!customer) return;
    setFeedback(null);
    const savedMac =
      (customer as any)?.partnerApp?.mac ||
      (customer as any)?.partner_app?.mac ||
      (customer as any)?.mac ||
      '';
    setMac(savedMac);
    setMpConnections(customer.max_connections || 1);

    const iboPlugin = installedPlugins.find((p) => p.id === 'ibosol-playlist');
    if (iboPlugin?.public_settings) {
      if (iboPlugin.public_settings.default_dns) setIboDns(iboPlugin.public_settings.default_dns);
      if (iboPlugin.public_settings.default_playlist_name) setIboPlaylistName(iboPlugin.public_settings.default_playlist_name);
      if (iboPlugin.public_settings.default_pin) setIboPin(iboPlugin.public_settings.default_pin);
    }

    const gerPlugin = installedPlugins.find((p) => p.id === 'gerenciaapp');
    if (gerPlugin?.public_settings) {
      if (gerPlugin.public_settings.default_dns) setGerDns(gerPlugin.public_settings.default_dns);
      if (gerPlugin.public_settings.default_list_title) setGerListTitle(gerPlugin.public_settings.default_list_title);
    }

    const mpPlugin = installedPlugins.find((p) => p.id === 'maxplayer');
    if (mpPlugin?.public_settings?.default_domain) {
      setMpDns(mpPlugin.public_settings.default_domain);
    }
  }, [customer, installedPlugins, isOpen]);

  if (!isOpen || !customer) return null;

  const formatMacInput = (raw: string) => {
    const hex = raw.replace(/[^a-fA-F0-9]/g, '').toUpperCase().slice(0, 12);
    const pairs = hex.match(/.{1,2}/g) || [];
    return pairs.join(':');
  };

  const handleDetectIbosolApp = async () => {
    if (!mac.trim()) {
      setFeedback({ ok: false, text: 'Informe o endereço MAC da TV antes de detectar o aplicativo.' });
      return;
    }
    setDetectingMac(true);
    setFeedback(null);
    try {
      const res = await ssmediaService.callPlugin('ibosol-playlist', 'detect_app', { mac });
      const arr = res?.responseDataArray || res?.all || [];
      const found =
        res?.detected ||
        (Array.isArray(arr)
          ? arr.find((item: any) => item && (item.device_key || (item.status && item.status !== 'not_found' && item.status !== 'unregistered')))
          : null);
      if (found && found.app_id) {
        setIboAppId(Number(found.app_id));
        const appObj = iboApps.find((a) => Number(a.id) === Number(found.app_id));
        setFeedback({
          ok: true,
          text: `Aplicativo detectado: ${appObj?.name || `App #${found.app_id}`} (Status: ${found.status || 'Registrado'})`
        });
      } else {
        setFeedback({
          ok: false,
          text: 'MAC não localizado automaticamente nos 24 apps. Selecione o aplicativo manualmente abaixo.'
        });
      }
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Erro ao consultar detecção automática de MAC.' });
    } finally {
      setDetectingMac(false);
    }
  };

  const handleSendIbosolPlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mac.trim()) {
      setFeedback({ ok: false, text: 'Informe o endereço MAC da TV do cliente.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const cleanBase = iboDns.replace(/\/+$/, '');
      const finalUrl =
        iboPlaylistType === 'url'
          ? `${cleanBase}/get.php?username=${encodeURIComponent(customer.username)}&password=${encodeURIComponent(customer.password || '')}&type=m3u_plus&output=ts`
          : cleanBase;

      await ssmediaService.callPlugin('ibosol-playlist', 'save_playlist', {
        mac,
        appId: iboAppId,
        playlistName: iboPlaylistName,
        playlistType: iboPlaylistType,
        playlistUrl: finalUrl,
        username: customer.username,
        password: customer.password || '',
        pin: iboPin
      });

      const appName = iboApps.find((a) => Number(a.id) === Number(iboAppId))?.name || 'IBOSOL';
      await updateCustomer(customer.id, {
        partnerApp: { appId: String(iboAppId), appName, mac } as any,
        partner_app: { appId: String(iboAppId), appName, mac } as any
      });

      setFeedback({
        ok: true,
        text: `Playlist "${iboPlaylistName}" enviada com sucesso para o MAC ${mac} (${appName}) com PIN ${iboPin}!`
      });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Falha ao enviar playlist para a TV.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateGerenciaApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gerAppId !== 'megatv' && !mac.trim()) {
      setFeedback({ ok: false, text: 'Informe o endereço MAC do dispositivo.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await ssmediaService.callPlugin('gerenciaapp', 'activate', {
        mac,
        appId: gerAppId,
        username: customer.username,
        password: customer.password || '',
        expiresAt: gerExpiresAt,
        dns: gerDns,
        listTitle: gerListTitle
      });

      const appName = gerApps.find((a) => String(a.id) === String(gerAppId))?.name || 'GerenciaApp';
      await updateCustomer(customer.id, {
        partnerApp: { appId: gerAppId, appName, mac } as any,
        partner_app: { appId: gerAppId, appName, mac } as any
      });

      setFeedback({
        ok: true,
        text: `Dispositivo ${mac} ativado e sincronizado no ${appName} com sucesso!`
      });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Falha ao ativar no GerenciaApp.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateMaxPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await ssmediaService.callPlugin('maxplayer', 'activate', {
        username: customer.username,
        password: customer.password || '',
        iptv_user: customer.username,
        iptv_pass: customer.password || '',
        duration_days: mpDurationDays,
        max_connections: mpConnections,
        dns: mpDns
      });

      await updateCustomer(customer.id, {
        partnerApp: { appId: 'maxplayer', appName: 'Max Player', mac: `ID:${res?.user_id || customer.username}` } as any,
        partner_app: { appId: 'maxplayer', appName: 'Max Player', mac: `ID:${res?.user_id || customer.username}` } as any
      });

      setFeedback({
        ok: true,
        text: `Usuário "${customer.username}" ativado no Max Player por ${mpDurationDays} dias!`
      });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Falha ao ativar no Max Player.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-fade-in">
      <div className="bg-[#14181f] border border-[#243041] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#243041] bg-[#0b0d10]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#3b82f6]/15 border border-[#3b82f6]/30 flex items-center justify-center text-[#3b82f6]">
              <Tv2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Apps Parceiros & Envio de Playlist p/ TV</h2>
              <p className="text-[11px] text-[#9aa8bc]">
                Cliente: <strong className="text-white font-mono">{customer.username}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9aa8bc] hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seletor de Plugin Parceiro Ativo */}
        {availableTabs.length > 1 && (
          <div className="px-5 pt-3 bg-[#0b0d10]/60 border-b border-[#243041] flex gap-1.5 overflow-x-auto pb-3">
            {availableTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                  activeTab === t.id
                    ? 'bg-[#3b82f6] text-white shadow-xs'
                    : 'bg-[#14181f] text-[#9aa8bc] hover:text-white border border-[#243041]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-[#9aa8bc]">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2 ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* ABA 1: IBOSOL — APENAS ENVIO DE PLAYLIST */}
          {activeTab === 'ibosol-playlist' && hasIbosolPlaylistPlugin && (
            <form onSubmit={handleSendIbosolPlaylist} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#0b0d10] border border-[#243041] flex items-center gap-2 text-[11px] text-[#93c5fd]">
                <ShieldCheck className="w-4 h-4 text-[#3b82f6] shrink-0" />
                <span>
                  <strong>Modo Somente Playlist:</strong> envia a lista para a Smart TV do cliente com proteção por PIN (não realiza ativação de licença).
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white mb-1">
                  Endereço MAC da TV do Cliente
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={mac}
                    onChange={(e) => setMac(formatMacInput(e.target.value))}
                    placeholder="00:1A:79:AB:CD:EF"
                    className="flex-1 bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                  />
                  <button
                    type="button"
                    onClick={handleDetectIbosolApp}
                    disabled={detectingMac}
                    className="px-3 py-2 rounded-xl bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {detectingMac ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                    <span>Detectar App</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Aplicativo na Smart TV (24 Apps)
                  </label>
                  <select
                    value={iboAppId}
                    disabled={iboAppsLoading || iboApps.length === 0}
                    onChange={(e) => setIboAppId(Number(e.target.value))}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6] disabled:opacity-60"
                  >
                    {iboAppsLoading ? (
                      <option value="">Carregando aplicativos...</option>
                    ) : iboApps.length === 0 ? (
                      <option value="">Nenhum aplicativo disponível</option>
                    ) : (
                      iboApps.map((app) => (
                        <option key={app.id} value={app.id}>
                          {app.name}
                        </option>
                      ))
                    )}
                  </select>
                  {iboAppsError && <p className="mt-1 text-[10px] text-amber-400">{iboAppsError}</p>}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Formato de Injeção
                  </label>
                  <select
                    value={iboPlaylistType}
                    onChange={(e) => setIboPlaylistType(e.target.value as 'xc' | 'url')}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  >
                    <option value="xc">Xtream Codes (XC: DNS + User + Pass)</option>
                    <option value="url">URL M3U Completa (get.php)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Nome da Lista na TV
                  </label>
                  <input
                    type="text"
                    value={iboPlaylistName}
                    onChange={(e) => setIboPlaylistName(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    PIN de Proteção
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={iboPin}
                    onChange={(e) => setIboPin(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white mb-1">
                  DNS do Servidor
                </label>
                <input
                  type="text"
                  value={iboDns}
                  onChange={(e) => setIboDns(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#0b0d10] border border-[#243041] text-xs text-[#9aa8bc] hover:text-white cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Enviar Playlist para a TV</span>
                </button>
              </div>
            </form>
          )}

          {/* ABA 2: GERENCIAAPP */}
          {activeTab === 'gerenciaapp' && hasGerenciaAppPlugin && (
            <form onSubmit={handleActivateGerenciaApp} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Aplicativo GerenciaApp
                  </label>
                  <select
                    value={gerAppId}
                    disabled={gerAppsLoading || gerApps.length === 0}
                    onChange={(e) => setGerAppId(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6] disabled:opacity-60"
                  >
                    {gerAppsLoading ? (
                      <option value="">Carregando aplicativos...</option>
                    ) : gerApps.length === 0 ? (
                      <option value="">Nenhum aplicativo disponível</option>
                    ) : (
                      gerApps.map((app) => (
                        <option key={String(app.id)} value={String(app.id)}>
                          {app.name}
                        </option>
                      ))
                    )}
                  </select>
                  {gerAppsError && <p className="mt-1 text-[10px] text-amber-400">{gerAppsError}</p>}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Endereço MAC do Dispositivo
                  </label>
                  <input
                    type="text"
                    value={mac}
                    onChange={(e) => setMac(formatMacInput(e.target.value))}
                    placeholder="00:1A:79:AB:CD:EF"
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Validade do App
                  </label>
                  <input
                    type="date"
                    value={gerExpiresAt}
                    onChange={(e) => setGerExpiresAt(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Título da Lista na TV
                  </label>
                  <input
                    type="text"
                    value={gerListTitle}
                    onChange={(e) => setGerListTitle(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white mb-1">
                  DNS do Servidor
                </label>
                <input
                  type="text"
                  value={gerDns}
                  onChange={(e) => setGerDns(e.target.value)}
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#0b0d10] border border-[#243041] text-xs text-[#9aa8bc] hover:text-white cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Ativar & Enviar Lista (GerenciaApp)</span>
                </button>
              </div>
            </form>
          )}

          {/* ABA 3: MAX PLAYER */}
          {activeTab === 'maxplayer' && hasMaxPlayerPlugin && (
            <form onSubmit={handleActivateMaxPlayer} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#0b0d10] border border-[#243041] space-y-1">
                <div className="text-white font-bold flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Credenciais vinculadas ao Max Player</span>
                </div>
                <div className="font-mono text-[11px] text-[#9aa8bc]">
                  Usuário: <strong className="text-white">{customer.username}</strong> • Senha:{' '}
                  <strong className="text-white">{customer.password || '••••'}</strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Duração no Max Player (Dias)
                  </label>
                  <select
                    value={mpDurationDays}
                    onChange={(e) => setMpDurationDays(Number(e.target.value))}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  >
                    <option value={3}>3 Dias (Teste Grátis)</option>
                    <option value={30}>30 Dias (Mensal)</option>
                    <option value={90}>90 Dias (Trimestral)</option>
                    <option value={180}>180 Dias (Semestral)</option>
                    <option value={365}>365 Dias (Anual)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-white mb-1">
                    Limite de Conexões
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={mpConnections}
                    onChange={(e) => setMpConnections(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#3b82f6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-white mb-1">
                  Domínio DNS Registrado no Max Player
                </label>
                <input
                  type="text"
                  value={mpDns}
                  onChange={(e) => setMpDns(e.target.value)}
                  placeholder="fastcdn.fit"
                  className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#0b0d10] border border-[#243041] text-xs text-[#9aa8bc] hover:text-white cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Ativar Conta no Max Player</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
