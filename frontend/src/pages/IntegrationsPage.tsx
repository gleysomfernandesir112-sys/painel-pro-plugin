import React, { useState, useEffect } from 'react';
import { useSigmaStore } from '../store/SigmaStore';
import { ssmediaService } from '../services/ssmedia';
import {
  LayoutGrid,
  CheckCircle2,
  AlertCircle,
  Key,
  Lock,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  Tv2,
  Sparkles,
  Globe,
  ShieldCheck
} from 'lucide-react';

const GITHUB_URLS = {
  maxplayer: 'https://raw.githubusercontent.com/gleysomfernandesir112-sys/painel-pro-plugin/main/maxplayer-plugin.json',
  gerenciaapp: 'https://raw.githubusercontent.com/gleysomfernandesir112-sys/painel-pro-plugin/main/gerenciaapp-plugin.json',
  'ibosol-playlist': 'https://raw.githubusercontent.com/gleysomfernandesir112-sys/painel-pro-plugin/main/ibosol-playlist-plugin.json'
};

export const IntegrationsPage: React.FC = () => {
  const {
    installedPlugins,
    hasMaxPlayerPlugin,
    hasGerenciaAppPlugin,
    hasIbosolPlaylistPlugin,
    refreshLiveData,
    isLoadingLive
  } = useSigmaStore();

  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // Max Player fields
  const [mpApiKey, setMpApiKey] = useState('');
  const [mpDefaultDomain, setMpDefaultDomain] = useState('fastcdn.fit');
  const [mpKeyPreview, setMpKeyPreview] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [mpMsg, setMpMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // GerenciaApp fields
  const [gerBaseUrl, setGerBaseUrl] = useState('https://gerenciaapp.top');
  const [gerEmail, setGerEmail] = useState('');
  const [gerPassword, setGerPassword] = useState('');
  const [gerDns, setGerDns] = useState('http://fastcdn.fit');
  const [gerListTitle, setGerListTitle] = useState('FAST TV');
  const [gerBusy, setGerBusy] = useState(false);
  const [gerMsg, setGerMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // IBOSOL Playlist fields
  const [iboToken, setIboToken] = useState('');
  const [iboBridgeUrl, setIboBridgeUrl] = useState('http://137.131.166.160:3456');
  const [iboDns, setIboDns] = useState('http://fastcdn.fit');
  const [iboPlaylistName, setIboPlaylistName] = useState('TV FAST PRO');
  const [iboPin, setIboPin] = useState('0000');
  const [iboKeyPreview, setIboKeyPreview] = useState<string | null>(null);
  const [iboBusy, setIboBusy] = useState(false);
  const [iboMsg, setIboMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (hasMaxPlayerPlugin) {
      ssmediaService
        .callPlugin('maxplayer', 'status')
        .then((st) => {
          if (st?.default_domain) setMpDefaultDomain(st.default_domain);
          if (st?.keyPreview) setMpKeyPreview(st.keyPreview);
        })
        .catch(() => {});
    }
    if (hasGerenciaAppPlugin) {
      ssmediaService
        .callPlugin('gerenciaapp', 'status')
        .then((st) => {
          if (st?.base_url) setGerBaseUrl(st.base_url);
          if (st?.email) setGerEmail(st.email);
          if (st?.default_dns) setGerDns(st.default_dns);
          if (st?.default_list_title) setGerListTitle(st.default_list_title);
        })
        .catch(() => {});
    }
    if (hasIbosolPlaylistPlugin) {
      ssmediaService
        .callPlugin('ibosol-playlist', 'status')
        .then((st) => {
          if (st?.bridge_url) setIboBridgeUrl(st.bridge_url);
          if (st?.default_dns) setIboDns(st.default_dns);
          if (st?.default_playlist_name) setIboPlaylistName(st.default_playlist_name);
          if (st?.default_pin) setIboPin(st.default_pin);
          if (st?.keyPreview) setIboKeyPreview(st.keyPreview);
        })
        .catch(() => {});
    }
  }, [hasMaxPlayerPlugin, hasGerenciaAppPlugin, hasIbosolPlaylistPlugin, installedPlugins]);

  const copyUrl = (key: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(key);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const handleSaveMaxPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setMpBusy(true);
    setMpMsg(null);
    try {
      const settings: Record<string, any> = { default_domain: mpDefaultDomain.trim() };
      if (mpApiKey.trim()) settings.api_key = mpApiKey.trim();
      await ssmediaService.callPlugin('maxplayer', 'save_credentials', { settings });
      if (mpApiKey.trim()) {
        setMpKeyPreview(`••••••••${mpApiKey.trim().slice(-4)}`);
        setMpApiKey('');
      }
      await refreshLiveData();
      setMpMsg({ ok: true, text: 'Credenciais do Max Player salvas com sucesso!' });
    } catch (err: any) {
      setMpMsg({ ok: false, text: err?.message || 'Erro ao salvar credenciais do Max Player.' });
    } finally {
      setMpBusy(false);
    }
  };

  const handleTestMaxPlayer = async () => {
    setMpBusy(true);
    setMpMsg(null);
    try {
      const res = await ssmediaService.callPlugin('maxplayer', 'test', mpApiKey.trim() ? { api_key: mpApiKey.trim() } : {});
      setMpMsg({
        ok: true,
        text: `Conexão validada! ${res?.name || 'Max Player conectado com sucesso.'}`
      });
    } catch (err: any) {
      setMpMsg({ ok: false, text: err?.message || 'Falha ao testar conexão com Max Player.' });
    } finally {
      setMpBusy(false);
    }
  };

  const handleSaveGerenciaApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setGerBusy(true);
    setGerMsg(null);
    try {
      const settings: Record<string, any> = {
        base_url: gerBaseUrl.trim() || 'https://gerenciaapp.top',
        email: gerEmail.trim(),
        default_dns: gerDns.trim(),
        default_list_title: gerListTitle.trim()
      };
      if (gerPassword.trim()) settings.password = gerPassword.trim();
      await ssmediaService.callPlugin('gerenciaapp', 'save_credentials', { settings });
      setGerPassword('');
      await refreshLiveData();
      setGerMsg({ ok: true, text: 'Credenciais do GerenciaApp salvas com sucesso!' });
    } catch (err: any) {
      setGerMsg({ ok: false, text: err?.message || 'Erro ao salvar credenciais do GerenciaApp.' });
    } finally {
      setGerBusy(false);
    }
  };

  const handleTestGerenciaApp = async () => {
    setGerBusy(true);
    setGerMsg(null);
    try {
      if (gerEmail.trim() && gerPassword.trim()) {
        await ssmediaService.callPlugin('gerenciaapp', 'save_credentials', {
          settings: {
            base_url: gerBaseUrl.trim() || 'https://gerenciaapp.top',
            email: gerEmail.trim(),
            password: gerPassword.trim(),
            default_dns: gerDns.trim(),
            default_list_title: gerListTitle.trim()
          }
        });
      }
      const res = await ssmediaService.callPlugin('gerenciaapp', 'test');
      setGerMsg({ ok: true, text: res?.message || 'Login Inertia.js no GerenciaApp testado com sucesso!' });
    } catch (err: any) {
      setGerMsg({ ok: false, text: err?.message || 'Falha no login Inertia.js do GerenciaApp.' });
    } finally {
      setGerBusy(false);
    }
  };

  const handleSaveIbosol = async (e: React.FormEvent) => {
    e.preventDefault();
    setIboBusy(true);
    setIboMsg(null);
    try {
      const settings: Record<string, any> = {
        bridge_url: iboBridgeUrl.trim(),
        default_dns: iboDns.trim(),
        default_playlist_name: iboPlaylistName.trim(),
        default_pin: iboPin.trim() || '0000'
      };
      if (iboToken.trim()) settings.api_token = iboToken.trim();
      await ssmediaService.callPlugin('ibosol-playlist', 'save_credentials', { settings });
      if (iboToken.trim()) {
        setIboKeyPreview(`Bearer ••••••••${iboToken.trim().slice(-6)}`);
        setIboToken('');
      }
      await refreshLiveData();
      setIboMsg({ ok: true, text: 'Configurações de Envio de Playlist IBOSOL salvas com sucesso!' });
    } catch (err: any) {
      setIboMsg({ ok: false, text: err?.message || 'Erro ao salvar configurações IBOSOL.' });
    } finally {
      setIboBusy(false);
    }
  };

  return (
    <div className="space-y-6 text-fg-muted font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-raised border border-line rounded-2xl p-5">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand shrink-0">
            <LayoutGrid className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-fg tracking-tight">
              Plugins de Parceria & Apps Smart TV
            </h1>
            <p className="text-xs text-fg-muted mt-1">
              Configure suas próprias chaves de API ou login/senha para cada integração instalada no SSMedia. Cada usuário/painel opera de forma isolada com suas próprias credenciais.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => refreshLiveData()}
          className="px-3.5 py-2 rounded-xl bg-canvas hover:bg-raised border border-line text-xs font-semibold text-fg flex items-center gap-2 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLive ? 'animate-spin text-brand' : ''}`} />
          <span>Sincronizar Plugins</span>
        </button>
      </div>

      {/* Links de Instalação via GitHub no SSMedia */}
      <div className="bg-raised border border-line rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-fg uppercase tracking-wider">
          <Globe className="w-4 h-4 text-brand" />
          <span>Links Oficiais do GitHub para Instalação no SSMedia (Aba Plugins → Importar via URL)</span>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
          {[
            { id: 'ibosol-playlist', title: 'IBOSOL (Somente Playlist)', active: hasIbosolPlaylistPlugin, url: GITHUB_URLS['ibosol-playlist'] },
            { id: 'gerenciaapp', title: 'GerenciaApp (Multi-Apps)', active: hasGerenciaAppPlugin, url: GITHUB_URLS.gerenciaapp },
            { id: 'maxplayer', title: 'Max Player (API Oficial)', active: hasMaxPlayerPlugin, url: GITHUB_URLS.maxplayer }
          ].map((item) => (
            <div key={item.id} className="p-3.5 rounded-xl bg-canvas border border-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-fg">{item.title}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                    item.active
                      ? 'bg-ok/15 text-ok border border-ok/30'
                      : 'bg-zinc-500/15 text-fg-muted border border-zinc-500/30'
                  }`}
                >
                  {item.active ? 'Instalado & Ativo' : 'Não Instalado'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={item.url}
                  className="flex-1 bg-raised border border-line rounded-lg px-2.5 py-1.5 text-[10px] text-fg-muted tabular-nums outline-none"
                />
                <button
                  type="button"
                  onClick={() => copyUrl(item.id, item.url)}
                  className="px-2.5 py-1.5 rounded-lg bg-hover hover:bg-[#334155] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedUrl === item.id ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copiar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* CARD 1: IBOSOL — ENVIO DE PLAYLIST (SEM ATIVAÇÃO) */}
        <div className="bg-raised border border-line rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand">
                  <Tv2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-fg">IBOSOL — Envio de Playlist</h2>
                  <p className="text-[11px] text-fg-muted">Envia lista p/ 24 apps (sem ativação)</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  hasIbosolPlaylistPlugin
                    ? 'bg-ok/15 text-ok border border-ok/30'
                    : 'bg-danger/15 text-danger border border-danger/30'
                }`}
              >
                {hasIbosolPlaylistPlugin ? 'Ativo' : 'Inativo'}
              </span>
            </div>

            {iboMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  iboMsg.ok
                    ? 'bg-ok/10 border-ok/30 text-ok'
                    : 'bg-danger/10 border-danger/30 text-danger'
                }`}
              >
                {iboMsg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{iboMsg.text}</span>
              </div>
            )}

            <form id="ibo-form" onSubmit={handleSaveIbosol} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">
                  Seu Token Bearer IBOSOL {iboKeyPreview && <span className="text-ok tabular-nums">({iboKeyPreview})</span>}
                </label>
                <input
                  type="password"
                  value={iboToken}
                  onChange={(e) => setIboToken(e.target.value)}
                  placeholder="Cole seu Token Bearer IBOSOL (isolado por conta)"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">
                  URL do Bridge IBOSOL (Opcional)
                </label>
                <input
                  type="url"
                  value={iboBridgeUrl}
                  onChange={(e) => setIboBridgeUrl(e.target.value)}
                  placeholder="http://137.131.166.160:3456"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-fg mb-1">Nome da Lista</label>
                  <input
                    type="text"
                    value={iboPlaylistName}
                    onChange={(e) => setIboPlaylistName(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-fg mb-1">PIN Padrão</label>
                  <input
                    type="text"
                    value={iboPin}
                    onChange={(e) => setIboPin(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">DNS Padrão da Lista</label>
                <input
                  type="text"
                  value={iboDns}
                  onChange={(e) => setIboDns(e.target.value)}
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>
            </form>
          </div>

          <button
            type="submit"
            form="ibo-form"
            disabled={iboBusy || !hasIbosolPlaylistPlugin}
            className="w-full py-2.5 rounded-xl bg-brand hover:bg-brand disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {iboBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>Salvar Configurações IBOSOL</span>
          </button>
        </div>

        {/* CARD 2: GERENCIAAPP (LOGIN E SENHA — INERTIA.JS) */}
        <div className="bg-raised border border-line rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-ok/15 border border-ok/30 flex items-center justify-center text-ok">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-fg">GerenciaApp (Multi-Apps)</h2>
                  <p className="text-[11px] text-fg-muted">Autenticação via Login e Senha</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  hasGerenciaAppPlugin
                    ? 'bg-ok/15 text-ok border border-ok/30'
                    : 'bg-danger/15 text-danger border border-danger/30'
                }`}
              >
                {hasGerenciaAppPlugin ? 'Ativo' : 'Inativo'}
              </span>
            </div>

            {gerMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  gerMsg.ok
                    ? 'bg-ok/10 border-ok/30 text-ok'
                    : 'bg-danger/10 border-danger/30 text-danger'
                }`}
              >
                {gerMsg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{gerMsg.text}</span>
              </div>
            )}

            <form id="ger-form" onSubmit={handleSaveGerenciaApp} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">URL do Painel GerenciaApp</label>
                <input
                  type="url"
                  value={gerBaseUrl}
                  onChange={(e) => setGerBaseUrl(e.target.value)}
                  placeholder="https://gerenciaapp.top"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">E-mail (Login) no GerenciaApp</label>
                <input
                  type="email"
                  value={gerEmail}
                  onChange={(e) => setGerEmail(e.target.value)}
                  placeholder="suporte@seudominio.com"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">Senha no GerenciaApp</label>
                <input
                  type="password"
                  value={gerPassword}
                  onChange={(e) => setGerPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg outline-none focus:border-brand"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-fg mb-1">DNS Padrão</label>
                  <input
                    type="text"
                    value={gerDns}
                    onChange={(e) => setGerDns(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-fg mb-1">Título da Lista</label>
                  <input
                    type="text"
                    value={gerListTitle}
                    onChange={(e) => setGerListTitle(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg outline-none focus:border-brand"
                  />
                </div>
              </div>
            </form>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleTestGerenciaApp}
              disabled={gerBusy || !hasGerenciaAppPlugin}
              className="flex-1 py-2.5 rounded-xl bg-canvas hover:bg-raised border border-line text-fg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Testar Login
            </button>
            <button
              type="submit"
              form="ger-form"
              disabled={gerBusy || !hasGerenciaAppPlugin}
              className="flex-1 py-2.5 rounded-xl bg-ok/90 hover:bg-ok disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {gerBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Salvar Login</span>
            </button>
          </div>
        </div>

        {/* CARD 3: MAX PLAYER (CHAVE DE API) */}
        <div className="bg-raised border border-line rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-warn/15 border border-warn/30 flex items-center justify-center text-warn">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-fg">Max Player Oficial</h2>
                  <p className="text-[11px] text-fg-muted">Autenticação via Chave de API</p>
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                  hasMaxPlayerPlugin
                    ? 'bg-ok/15 text-ok border border-ok/30'
                    : 'bg-danger/15 text-danger border border-danger/30'
                }`}
              >
                {hasMaxPlayerPlugin ? 'Ativo' : 'Inativo'}
              </span>
            </div>

            {mpMsg && (
              <div
                className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                  mpMsg.ok
                    ? 'bg-ok/10 border-ok/30 text-ok'
                    : 'bg-danger/10 border-danger/30 text-danger'
                }`}
              >
                {mpMsg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{mpMsg.text}</span>
              </div>
            )}

            <form id="mp-form" onSubmit={handleSaveMaxPlayer} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">
                  Chave de API (Api-Token) {mpKeyPreview && <span className="text-ok tabular-nums">({mpKeyPreview})</span>}
                </label>
                <input
                  type="password"
                  value={mpApiKey}
                  onChange={(e) => setMpApiKey(e.target.value)}
                  placeholder="Cole sua Api-Token do Max Player"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-fg mb-1">
                  Domínio DNS Registrado no Max Player
                </label>
                <input
                  type="text"
                  value={mpDefaultDomain}
                  onChange={(e) => setMpDefaultDomain(e.target.value)}
                  placeholder="fastcdn.fit"
                  className="w-full bg-canvas border border-line rounded-xl px-3 py-2 text-xs text-fg font-mono outline-none focus:border-brand"
                />
              </div>
            </form>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleTestMaxPlayer}
              disabled={mpBusy || !hasMaxPlayerPlugin}
              className="flex-1 py-2.5 rounded-xl bg-canvas hover:bg-raised border border-line text-fg text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Testar API
            </button>
            <button
              type="submit"
              form="mp-form"
              disabled={mpBusy || !hasMaxPlayerPlugin}
              className="flex-1 py-2.5 rounded-xl bg-warn/90 hover:bg-warn disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {mpBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>Salvar Chave</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
