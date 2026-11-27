/**
 * Modelo da mensagem de entrega (modal "Detalhes do Cliente" + WhatsApp).
 *
 * Fonte única de verdade:
 *  - o texto fica salvo no servidor, em `settings.client_details_template` do plugin
 *    (PATCH /api/v1/runtime-plugins/painel-pro, só admin) e é lido de
 *    /p/painel-pro/site-config.json, então vale para todos os navegadores e revendas;
 *  - o localStorage é só cache para abrir o modal instantaneamente.
 */
import { APP_CONFIG } from '../config/appConfig';
import { getResolvedDnsBaseUrl } from './dns';
import { ssmediaService } from '../services/ssmedia';

export const TEMPLATE_CACHE_KEY = 'sigma_client_details_template';
export const TEMPLATE_EVENT = 'client_details_template_updated';
const PLUGIN_ID = 'painel-pro';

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

export type PlaceholderGroup = 'Acesso' | 'Plano' | 'Listas' | 'Apps & DNS' | 'Suporte & notas';

export interface Placeholder {
  tag: string;
  label: string;
  group: PlaceholderGroup;
}

export const PLACEHOLDER_GROUPS: PlaceholderGroup[] = ['Acesso', 'Plano', 'Listas', 'Apps & DNS', 'Suporte & notas'];

export const AVAILABLE_PLACEHOLDERS: Placeholder[] = [
  { tag: '{usuario}', label: 'Usuário', group: 'Acesso' },
  { tag: '{senha}', label: 'Senha', group: 'Acesso' },
  { tag: '{servidor}', label: 'URL do servidor', group: 'Acesso' },
  { tag: '{conexoes}', label: 'Conexões / telas', group: 'Acesso' },
  { tag: '{plano}', label: 'Plano', group: 'Plano' },
  { tag: '{preco_plano}', label: 'Preço', group: 'Plano' },
  { tag: '{vencimento}', label: 'Vencimento', group: 'Plano' },
  { tag: '{criado_em}', label: 'Data de criação', group: 'Plano' },
  { tag: '{link_pagamento}', label: 'Link de pagamento', group: 'Plano' },
  { tag: '{link_smart_tv}', label: 'Smart TV (IBO/LG/Samsung/Fire)', group: 'Listas' },
  { tag: '{link_canais_ao_vivo}', label: 'Só canais ao vivo', group: 'Listas' },
  { tag: '{link_curto_m3u}', label: 'M3U curto', group: 'Listas' },
  { tag: '{link_curto_hls}', label: 'HLS curto', group: 'Listas' },
  { tag: '{link_grande_m3u}', label: 'M3U completo', group: 'Listas' },
  { tag: '{link_grande_hls}', label: 'HLS completo', group: 'Listas' },
  { tag: '{link_ssiptv}', label: 'SSIPTV', group: 'Listas' },
  { tag: '{url_xciptv}', label: 'URL XCIPTV', group: 'Apps & DNS' },
  { tag: '{url_smarters}', label: 'URL Smarters', group: 'Apps & DNS' },
  { tag: '{dns_stb}', label: 'DNS STB', group: 'Apps & DNS' },
  { tag: '{webplayer_url}', label: 'WebPlayer', group: 'Apps & DNS' },
  { tag: '{link_app_playstore}', label: 'App na Play Store', group: 'Apps & DNS' },
  { tag: '{loja_app_url}', label: 'Loja de apps', group: 'Apps & DNS' },
  { tag: '{apk_atmos_p}', label: 'APK principal', group: 'Apps & DNS' },
  { tag: '{apk_atmos_ibo}', label: 'APK secundário', group: 'Apps & DNS' },
  { tag: '{whatsapp_suporte}', label: 'WhatsApp do suporte', group: 'Suporte & notas' },
  { tag: '{notas}', label: 'Notas / acessos remotos', group: 'Suporte & notas' },
  { tag: '{observacoes}', label: 'Observações', group: 'Suporte & notas' },
];

/** Tags aceitas, inclusive as antigas que não aparecem mais na lista. */
const KNOWN_TAGS = new Set([...AVAILABLE_PLACEHOLDERS.map((p) => p.tag), '{link_cloudy}']);

const LEGACY_MARKERS = ['atmos', 'IBOCONTROL'];
const isUsable = (t: unknown): t is string =>
  typeof t === 'string' && t.trim().length > 10 && !LEGACY_MARKERS.some((m) => t.includes(m) && !t.includes('{apk_atmos'));

export function readCachedTemplate(): string {
  try {
    const local = localStorage.getItem(TEMPLATE_CACHE_KEY);
    if (isUsable(local)) return local;
  } catch {}
  return DEFAULT_CLIENT_DETAILS_TEMPLATE;
}

function cacheAndBroadcast(tpl: string) {
  try {
    localStorage.setItem(TEMPLATE_CACHE_KEY, tpl);
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent(TEMPLATE_EVENT, { detail: tpl }));
  } catch {}
}

let inflight: Promise<{ template: string; fromServer: boolean }> | null = null;

/** Lê o modelo salvo no servidor (com cache em memória para várias aberturas do modal). */
export function loadTemplate(force = false): Promise<{ template: string; fromServer: boolean }> {
  if (inflight && !force) return inflight;
  inflight = (async () => {
    try {
      const res = await fetch(`/p/${PLUGIN_ID}/site-config.json`, { cache: 'no-store' });
      if (res.ok) {
        const cfg = await res.json();
        const remote = cfg?.settings?.client_details_template;
        if (isUsable(remote)) {
          cacheAndBroadcast(remote);
          return { template: remote, fromServer: true };
        }
      }
    } catch {}
    return { template: readCachedTemplate(), fromServer: false };
  })();
  return inflight;
}

/** Grava no servidor. Lança erro com mensagem legível se falhar. */
export async function saveTemplate(tpl: string): Promise<void> {
  const clean = tpl.replace(/\s+$/, '');
  await ssmediaService.request(`/api/v1/runtime-plugins/${PLUGIN_ID}`, {
    method: 'PATCH',
    body: JSON.stringify({ settings: { client_details_template: clean } }),
  });
  inflight = Promise.resolve({ template: clean, fromServer: true });
  cacheAndBroadcast(clean);
}

/** Tags `{...}` no texto que o painel não conhece (provável erro de digitação). */
export function findUnknownTags(tpl: string): string[] {
  const found = new Set<string>();
  for (const m of tpl.matchAll(/\{[a-z0-9_]+\}/gi)) {
    if (!KNOWN_TAGS.has(m[0])) found.add(m[0]);
  }
  return Array.from(found);
}

export function renderTemplate(tpl: string, map: Record<string, string>): string {
  let res = tpl;
  for (const [tag, val] of Object.entries(map)) res = res.split(tag).join(val ?? '');
  return res;
}

/** Tags usadas no texto cujo valor está vazio (ex.: APK não configurado). */
export function findEmptyTags(tpl: string, map: Record<string, string>): string[] {
  return Object.keys(map).filter((t) => tpl.includes(t) && !String(map[t] || '').trim());
}

const pad = (n: number) => String(n).padStart(2, '0');

function fmtDateTime(v: any): string {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) return String(v);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function fmtExpiry(v: any): string {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d.getTime())) {
    const s = String(v);
    return s.includes(':') ? s : `${s} 23:59:59`;
  }
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} 23:59:59`;
}

/** Base de entrega do cliente (DNS da linha, da M3U ou o padrão da franquia). */
export function customerServerUrl(customer: any): string {
  const c = customer || {};
  return (
    c.delivery_base_url ||
    (c.m3u_url && (() => { try { return new URL(c.m3u_url).origin; } catch { return ''; } })()) ||
    getResolvedDnsBaseUrl()
  ).replace(/\/+$/, '');
}

/** Valores de todas as tags para um cliente. */
export function buildPlaceholderMap(customer: any, profile?: any): Record<string, string> {
  const c = customer || {};
  const serverUrl = customerServerUrl(c);
  const host = (() => {
    try { return new URL(serverUrl).host; } catch { return serverUrl.replace(/^https?:\/\//, '').replace(/\/.*$/, ''); }
  })();
  const u = c.username || '';
  const p = c.password || c.senha_usuario || c.secret_plain || '';
  const rawPrice = c.price ?? c.subscription_value ?? c.monthly_cost;
  const price = rawPrice === undefined || rawPrice === null || rawPrice === '' ? NaN : Number(rawPrice);
  const notes = c.notes || c.notas || '';
  const full = (out: string) => `${serverUrl}/get.php?username=${u}&password=${p}&type=m3u_plus&output=${out}`;
  return {
    '{usuario}': u,
    '{senha}': p,
    '{plano}': c.package_name || c.packageName || c.plano || c.package || '',
    '{preco_plano}': Number.isFinite(price) ? `R$ ${price.toFixed(2).replace('.', ',')}` : '',
    '{link_pagamento}': c.payment_link || c.checkout_url || '',
    '{criado_em}': fmtDateTime(c.created_at || c.criado_em),
    '{vencimento}': fmtExpiry(c.vencimento || c.expires_at || c.expiresAt || c.expiration || c.exp_date),
    '{conexoes}': String(c.connections || c.max_connections || c.conexoes || ''),
    '{servidor}': serverUrl,
    '{url_xciptv}': serverUrl,
    '{url_smarters}': serverUrl,
    '{dns_stb}': APP_CONFIG.dnsStb || host,
    '{link_app_playstore}': APP_CONFIG.playStoreUrl || '',
    '{link_smart_tv}': `${serverUrl}/p/${u}/${p}/smart.m3u8`,
    '{link_canais_ao_vivo}': `${serverUrl}/p/${u}/${p}/live.m3u8`,
    '{link_grande_m3u}': full('mpegts'),
    '{link_grande_hls}': full('hls'),
    '{link_curto_m3u}': `${serverUrl}/p/${u}/${p}/m3u`,
    '{link_curto_hls}': `${serverUrl}/p/${u}/${p}/hls`,
    '{link_ssiptv}': `${serverUrl}/p/${u}/${p}/ssiptv`,
    '{link_cloudy}': full('hls'),
    '{webplayer_url}': APP_CONFIG.webPlayerUrl || '',
    '{loja_app_url}': APP_CONFIG.appStoreUrl || '',
    '{apk_atmos_p}': APP_CONFIG.primaryApkUrl || '',
    '{apk_atmos_ibo}': APP_CONFIG.secondaryApkUrl || '',
    '{whatsapp_suporte}': profile?.whatsapp || profile?.phone || APP_CONFIG.supportWhatsApp || '',
    '{notas}': notes,
    '{observacoes}': notes,
  };
}

/** Cliente fictício usado nas prévias. */
export const SAMPLE_CUSTOMER = {
  id: '98231',
  username: 'cliente_exemplo',
  password: 'senha123456',
  package_name: 'PLANO COMPLETO (3 Telas)',
  price: 35,
  connections: 3,
  created_at: '2026-09-20T16:30:00',
  expires_at: '2026-10-20T12:00:00',
  notes: 'IBO Player MAC 00:1A:79:XX:XX:XX',
};
