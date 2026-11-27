import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Customer, Reseller, UserProfile, LiveConnection, ResellerPricing, GlobalBillingSettings, ResellerInvoiceSummary } from '../types';
import { apiService, HierarchyResponse } from '../services/apiService';
export type { UserProfile } from '../types';
import { extractErrorMessage } from '../utils/errors';
export { extractErrorMessage };
import { APP_CONFIG } from '../config/appConfig';
import { getResolvedDnsBaseUrl } from '../utils/dns';
import {
  ssmediaService,
  SSMediaUser,
  SSMediaLine,
  SSMediaPackage,
  SSMediaServer,
  SSMediaBouquet,
  SSMediaWallet,
  InstalledPartnerPlugin,
} from '../services/ssmedia';

export interface DeletedCustomerRecord {
  id: string;
  username: string;
  name: string;
  deletedAt: string;
  deleted_at?: string;
  server?: string;
  connections?: number;
  reason: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  createdAt: string;
}

export interface WhatsAppTemplates {
  welcome: string;
  reminder: string;
  renewed: string;
}

const DEFAULT_TEMPLATES: WhatsAppTemplates = {
  welcome:
    'Olá *{cliente}*! Seu acesso foi criado com sucesso.\n\n👤 Usuário: `{usuario}`\n🔑 Senha: `{senha}`\n📅 Validade: {vencimento}\n📺 Lista M3U: {m3u}',
  reminder:
    'Olá *{cliente}*! Passando para lembrar que seu acesso (`{usuario}`) vence em *{vencimento}*. Deseja renovar?',
  renewed:
    'Olá *{cliente}*! Seu acesso (`{usuario}`) foi renovado com sucesso até *{vencimento}*. Bom proveito!',
};

interface SigmaStoreContextType {
  isAuthenticated: boolean;
  isLoadingLive: boolean;
  liveError: string | null;
  profile: UserProfile;
  customers: Customer[];
  resellers: Reseller[];
  packages: SSMediaPackage[];
  servers: SSMediaServer[];
  bouquets: SSMediaBouquet[];
  wallets: SSMediaWallet[];
  deletedCustomers: DeletedCustomerRecord[];
  announcements: AnnouncementItem[];
  whatsappTemplates: WhatsAppTemplates;
  canCreateReseller: boolean;
  hasUnlimitedCredits: boolean;
  loginWithCredentials: (username: string, password: string, remember?: boolean) => Promise<{ success: boolean; message: string }>;
  logout: () => void;
  refreshLiveData: () => Promise<void>;
  refreshSessions: () => Promise<void>;
  sessionsUpdatedAt: number | null;
  createCustomer: (payload: {
    customer_name: string;
    package_id?: string;
    server_id?: string;
    bouquet_id?: string;
    whatsapp?: string;
    customer_phone?: string;
    notes?: string;
    username?: string;
    password?: string;
    secret?: string;
    duration_days?: number;
    duration_hours?: number;
    hours?: number;
    is_trial?: boolean;
    price_cents?: number;
    max_connections?: number;
    max_concurrent_sessions?: number;
  }) => Promise<{ success: boolean; message: string; line?: SSMediaLine }>;
  updateCustomer: (id: string, updates: Partial<Customer>) => Promise<{ success: boolean; message?: string }>;
  toggleBlockCustomer: (id: string) => Promise<{ success: boolean; message?: string }>;
  addCourtesyDays: (id: string, days?: number) => Promise<{ success: boolean; message?: string }>;
  createQuickTest: (type?: string, packageId?: string | number) => Promise<Customer | null>;
  renewCustomer: (id: string, months: number, days?: number) => Promise<{ success: boolean; message: string }>;
  deleteCustomer: (id: string, reason?: string) => Promise<{ success: boolean; message: string }>;
  bulkRenewCustomers: (ids: string[], days: number) => Promise<{ ok: number; fail: number }>;
  bulkDeleteCustomers: (ids: string[]) => Promise<{ ok: number; fail: number }>;
  createReseller: (payload: {
    email: string;
    display_name: string;
    password: string;
    initial_credits?: number;
  }) => Promise<{ success: boolean; message: string; data?: any }>;
  saveCustomerMeta: (username: string, meta: { whatsapp?: string; notes?: string }) => void;
  addAnnouncement: (item: Omit<AnnouncementItem, 'id' | 'createdAt'>) => void;
  removeAnnouncement: (id: string) => void;
  saveWhatsAppTemplates: (tpl: WhatsAppTemplates) => void;
  liveConnections: LiveConnection[];
  hierarchyData: HierarchyResponse | null;
  fetchHierarchy: () => Promise<HierarchyResponse | null>;
  disconnectLiveConnection: (id: string, username: string) => Promise<{ success: boolean; message: string }>;
  restoreCustomer: (id: string) => void;
  addReseller: (res: any) => Promise<{ success: boolean; message: string }>;
  deleteReseller: (idOrUsername: string) => Promise<{ success: boolean; message: string }>;
  addCreditsToReseller: (resellerId: string, amount: number, notes?: string) => Promise<{ success: boolean; message: string }>;
  toggleBlockReseller: (id: string) => Promise<{ success: boolean; message: string }>;
  setTwoFactor: (enabled: boolean) => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  isDemo: boolean;
  resellerPricings: Record<string, ResellerPricing>;
  globalBillingSettings: GlobalBillingSettings;
  invoicePayments: Record<string, { status: 'PENDING' | 'PAID'; paid_at?: string }>;
  updateResellerPricing: (username: string, pricing: Partial<ResellerPricing>) => Promise<void> | void;
  updateGlobalBillingSettings: (settings: Partial<GlobalBillingSettings>) => void;
  calculateResellerInvoice: (resellerUsername: string, monthKey?: string) => ResellerInvoiceSummary;
  toggleInvoicePaid: (resellerUsername: string, monthKey?: string) => void;
  saveCustomerPrice: (username: string, price: number) => Promise<void>;
  installedPlugins: InstalledPartnerPlugin[];
  hasMaxPlayerPlugin: boolean;
  hasGerenciaAppPlugin: boolean;
  hasIbosolPlaylistPlugin: boolean;
  hasAnyPartnerPlugin: boolean;
}

export const getSavedCustomerPrice = (username: string): number => {
  try {
    const map = JSON.parse(localStorage.getItem('sigma_customer_prices') || '{}');
    return Number(map[(username || '').toLowerCase()]) || 35;
  } catch { return 35; }
};

export const setSavedCustomerPrice = (username: string, price: number) => {
  try {
    const map = JSON.parse(localStorage.getItem('sigma_customer_prices') || '{}');
    map[(username || '').toLowerCase()] = Number(price) || 0;
    localStorage.setItem('sigma_customer_prices', JSON.stringify(map));
  } catch {}
};

const SigmaStoreContext = createContext<SigmaStoreContextType | undefined>(undefined);

const META_KEY = 'ssmedia_pro_customer_meta';
const DELETED_KEY = 'ssmedia_pro_deleted_lines';
const NOTICES_KEY = 'ssmedia_pro_announcements';
const TPL_KEY = 'ssmedia_pro_whatsapp_tpl';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatExpiryDisplay(raw?: string): string {
  if (!raw) return '—';
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(raw)) return raw;
  const d = new Date(raw);
  if (isNaN(d.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function mapLineToCustomer(
  line: SSMediaLine,
  ownerUsername: string,
  metaMap: Record<string, { whatsapp?: string; notes?: string }>
): Customer {
  const rawStatus = String(line.status || 'ACTIVE').toUpperCase();
  const validUntil = line.valid_until || new Date().toISOString();
  const isExpired = new Date(validUntil).getTime() < Date.now();
  let status: Customer['status'] = 'ACTIVE';
  if (rawStatus === 'BLOCKED' || rawStatus === 'SUSPENDED' || rawStatus === 'DISABLED') {
    status = 'BLOCKED';
  } else if (rawStatus === 'TRIAL') {
    status = isExpired ? 'EXPIRED' : 'TRIAL';
  } else if (rawStatus === 'EXPIRED' || isExpired) {
    status = 'EXPIRED';
  }

  const rawDelivery = (line.delivery_base_url || '').trim();
  const serverBase = rawDelivery
    ? (/^https?:\/\//i.test(rawDelivery) ? rawDelivery.replace(/\/+$/, '') : `http://${rawDelivery.replace(/\/+$/, '')}`)
    : getResolvedDnsBaseUrl();
  const m3uUrl = line.secret_plain
    ? `${serverBase}/get.php?username=${encodeURIComponent(line.username)}&password=${encodeURIComponent(line.secret_plain)}&type=m3u_plus&output=ts`
    : undefined;
  const meta = metaMap[line.username] || {};

  const resolvedOwner = (line as any).owner_name || (line as any).owner_email || ownerUsername;
  const formattedExpiry = formatExpiryDisplay(validUntil);

  return {
    id: String(line.id),
    delivery_base_url: serverBase,
    username: line.username,
    password: line.secret_plain || '',
    senha_usuario: line.secret_plain || '',
    name: line.customer_name || (meta as any).name || line.username,
    whatsapp: (line as any).customer_phone || meta.whatsapp || '',
    phone: (line as any).customer_phone || (meta as any).phone || meta.whatsapp || '',
    status,
    created_at: line.created_at || '',
    expires_at: formattedExpiry,
    expiresAt: validUntil,
    expiration: formattedExpiry,
    exp_date: formattedExpiry,
    vencimento: formattedExpiry,
    server: line.server_name || '',
    server_id: line.server_id,
    server_name: line.server_name,
    server_lock: (line as any).server_lock === true,
    balance_server_ids: Array.isArray((line as any).balance_server_ids) ? (line as any).balance_server_ids.map(String) : [],
    bouquet_id: (line as any).bouquet_id,
    bouquet_name: (line as any).bouquet_name,
    package: line.package_name || '',
    package_id: line.package_id,
    package_name: line.package_name,
    packageName: line.package_name || '',
    credit_cost: (line as any).package_credit_cost_cents != null ? Number((line as any).package_credit_cost_cents) / 100 : 1,
    package_default_duration_days: Number((line as any).package_default_duration_days || 30),
    package_max_concurrent_sessions: Number((line as any).package_max_concurrent_sessions || 1),
    max_connections: Number((line as any).max_concurrent_sessions ?? line.max_connections ?? (meta as any).max_connections ?? 1),
    connections: Number((line as any).max_concurrent_sessions ?? line.max_connections ?? (meta as any).max_connections ?? 1),
    connections_max: Number((line as any).max_concurrent_sessions ?? line.max_connections ?? (meta as any).max_connections ?? 1),
    unit_price_cents: (line as any).unit_price_cents != null ? Number((line as any).unit_price_cents) : null,
    is_source_billing: Boolean((line as any).is_source_billing || Number((line as any).max_concurrent_sessions ?? line.max_connections ?? 1) >= 50),
    current_month_peak_connections: Number((line as any).current_month_peak_connections || 0),
    active_connections: Number((line as any).active_connections || 0),
    connections_count: Number((line as any).active_connections || 0),
    reseller_id: String((line as any).owner_user_id || 'self'),
    reseller_username: resolvedOwner,
    dono: resolvedOwner,
    owner_user_id: (line as any).owner_user_id,
    owner_name: (line as any).owner_name,
    owner_email: (line as any).owner_email,
    owner_is_reseller: Boolean((line as any).owner_is_reseller),
    notes: meta.notes || line.notes || '',
    is_trial: status === 'TRIAL',
    isTrial: status === 'TRIAL',
    m3u_url: m3uUrl,
    server_dns: serverBase,
    price: (line as any).price_cents ? Number((line as any).price_cents) / 100 : ((meta as any).price ?? 35),
    partnerApp: (meta as any).partnerApp || (meta as any).partner_app,
    partner_app: (meta as any).partner_app || (meta as any).partnerApp,
  } as any;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapResellerItem(r: any): Reseller {
  const balanceCents = Number(r.balance_cents ?? r.wallet_balance_cents ?? 0);
  const creditsVal = Number((balanceCents / 100).toFixed(2));
  const uname = r.display_name || r.username || r.email || 'revendedor';
  return {
    id: String(r.id || r.email || r.username),
    username: uname,
    name: r.display_name || r.name || r.email || r.username,
    email: r.email || uname,
    status: String(r.status || 'ACTIVE').toUpperCase() === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE',
    credits: creditsVal,
    creditos: creditsVal,
    creditos_ilimitados: Boolean(r.unlimited_credits),
    unlimited_credits: Boolean(r.unlimited_credits),
    user_id: r.user_id ? String(r.user_id) : undefined,
    billing_mode: r.billing_mode || 'prepaid',
    postpaid_price_per_screen_cents: Number(r.postpaid_price_per_screen_cents || 0),
    billing_screens_included: Number(r.billing_screens_included) === 2 ? 2 : 1,
    active_billable_amount_cents: Number(r.active_billable_amount_cents || 0),
    active_screens_count: Number(r.active_screens_count || 0),
    created_at: r.created_at || new Date().toISOString(),
    subresellers_count: Number(r.subresellers_count || 0),
    customers_count: Number(r.customers_count || r.lines_count || 0),
    active_customers_count: Number(r.active_customers_count || r.active_lines_count || 0),
    clients_count: Number(r.customers_count || r.lines_count || 0),
    active_clients_count: Number(r.active_customers_count || r.active_lines_count || 0),
    nivel: 1,
    direto: true,
  } as any;
}

export const SigmaStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => ssmediaService.hasToken());
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(() => ssmediaService.hasToken());
  const [liveError, setLiveError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile>(() => {

    const savedUser = typeof window !== 'undefined' ? (localStorage.getItem('sigma_session_user') || '') : '';
    return {
      id: 'session',
      username: savedUser,
      name: savedUser,
      email: '',
      role: '',
      status: 'active',
      nivel: 0,
      creditos: 0,
      credits: 0,
      creditos_ilimitados: false,
      unlimited_credits: false,
      is_master: false,
      is_franchise_master: false,
      permissions: [],
    };
  });
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [packages, setPackages] = useState<SSMediaPackage[]>([]);
  const [servers, setServers] = useState<SSMediaServer[]>([]);
  const [bouquets, setBouquets] = useState<SSMediaBouquet[]>([]);
  const [wallets, setWallets] = useState<SSMediaWallet[]>([]);
  const [installedPlugins, setInstalledPlugins] = useState<InstalledPartnerPlugin[]>([]);
  const [deletedCustomers, setDeletedCustomers] = useState<DeletedCustomerRecord[]>(() =>
    readJson<DeletedCustomerRecord[]>(DELETED_KEY, [])
  );
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(() =>
    readJson<AnnouncementItem[]>(NOTICES_KEY, [])
  );
  const [whatsappTemplates, setWhatsappTemplates] = useState<WhatsAppTemplates>(() =>
    readJson<WhatsAppTemplates>(TPL_KEY, DEFAULT_TEMPLATES)
  );
  const [liveConnections, setLiveConnections] = useState<LiveConnection[]>([]);
  const [hierarchyData, setHierarchyData] = useState<HierarchyResponse | null>(null);
  const [resellerPricings, setResellerPricings] = useState<Record<string, ResellerPricing>>(() =>
    readJson<Record<string, ResellerPricing>>('sigma_reseller_pricings', {})
  );
  const [globalBillingSettings, setGlobalBillingSettings] = useState<GlobalBillingSettings>(() =>
    readJson<GlobalBillingSettings>('sigma_global_billing', {
      default_price_per_client: 6,
      default_price_per_extra_screen: 3,
      default_due_day: 10,
      pix_key: '',
      pix_holder_name: '',
      billing_whatsapp_template: 'Olá *{revenda}*! Sua fatura mensal está fechada em *R$ {valor}* referente a *{clientes} clientes ativos*.',
    } as any)
  );
  const [invoicePayments, setInvoicePayments] = useState<Record<string, { status: 'PENDING' | 'PAID'; paid_at?: string }>>(() =>
    readJson<Record<string, { status: 'PENDING' | 'PAID'; paid_at?: string }>>('sigma_invoice_payments', {})
  );

  const [sessionsUpdatedAt, setSessionsUpdatedAt] = useState<number | null>(null);
  const fetchSessions = useCallback(async () => {
    const sessData = await ssmediaService.request<any>('/api/v1/sessions');
    const items = Array.isArray(sessData) ? sessData : (Array.isArray(sessData?.items) ? sessData.items : []);
    setLiveConnections(
      items
        .filter((s: any) => !s.status || s.status === 'active')
        .map((s: any) => {
          const title = s.stream_name || s.channel_name || s.title || '';
          const ip = s.client_ip || s.ip || '';
          const started = s.started_at || s.created_at || '';
          return {
            id: String(s.id || s.session_id || Math.random()),
            line_id: s.line_id ? String(s.line_id) : undefined,
            username: s.username || s.line_username || '',
            channel_name: title,
            stream_title: title,
            type: s.content_type || s.item_type || 'live',
            ip: ip === '—' ? '' : ip,
            ip_address: ip === '—' ? '' : ip,
            started_at: started,
            connected_at: started,
            last_heartbeat_at: s.last_heartbeat_at || '',
            protocol: s.protocol || '',
            bytes_sent: Number(s.bytes_sent || 0),
            user_agent: s.user_agent || '',
            country: s.country || '',
          } as any;
        })
    );
    setSessionsUpdatedAt(Date.now());
  }, []);

  const refreshSessions = useCallback(async () => {
    if (!ssmediaService.hasToken()) return;
    await fetchSessions();
  }, [fetchSessions]);

  const loadAll = useCallback(async (meUser?: SSMediaUser) => {
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      const me = meUser || (await ssmediaService.me());
      const perms = Array.isArray(me.permissions) ? me.permissions : [];
      const roles = Array.isArray((me as any).roles) ? (me as any).roles : [];
      const username = me.username || me.display_name || me.email || 'usuario';
      try { localStorage.setItem('sigma_session_user', username); } catch {}
      const isMasterUser =
        username.toLowerCase() === 'andre2056' ||
        username.toLowerCase() === 'admin' ||
        perms.includes('wallets.adjust') ||
        roles.some((r: string) => /admin|master|owner/i.test(String(r))) ||
        (me as any).role === 'admin' ||
        (me as any).is_admin === true;
      const unlimited = isMasterUser;

      const [lines, srvs, bqs, pkgs, wls, rawResellers, rtPlugins] = await Promise.all([
        ssmediaService.listLines().catch(() => []),
        ssmediaService.listServers(),
        ssmediaService.listBouquets(),
        ssmediaService.listPackages(),
        ssmediaService.listWallets(),
        perms.includes('resellers.create') ? ssmediaService.listResellers() : Promise.resolve([]),
        ssmediaService.listInstalledPlugins().catch(() => []),
      ]);
      setInstalledPlugins(rtPlugins);

      const myWallet = wls.find((w) => w.owner_user_id === me.id);
      const credits = unlimited ? 999999 : Number(((myWallet?.balance_cents || 0) / 100).toFixed(2));
      const metaMap = readJson<Record<string, { whatsapp?: string; notes?: string }>>(META_KEY, {});

      setProfile({
        id: me.id,
        username,
        name: me.display_name || username,
        email: me.email || username,
        role: unlimited ? 'admin' : perms.includes('resellers.create') ? 'reseller' : 'subreseller',
        status: 'active',
        nivel: unlimited ? 0 : 1,
        creditos: credits,
        creditos_ilimitados: unlimited,
        unlimited_credits: unlimited,
        credits: unlimited ? 'ilimitado' : String(credits),
        is_master: unlimited,
        is_franchise_master: unlimited,
        permissions: perms,
      });
      const mappedCustomers = lines.map((l) => mapLineToCustomer(l, username, metaMap));
      setCustomers(mappedCustomers);
      setServers(srvs);
      setBouquets(bqs);
      setPackages(pkgs);
      setWallets(wls);
      const mappedResellers = (Array.isArray(rawResellers) ? rawResellers : []).map((r: any) => {
        const base = mapResellerItem(r);
        const rLines = mappedCustomers.filter((c: any) =>
          String(c.owner_user_id || '') === String(r.id) ||
          (c.dono || '').toLowerCase() === (base.username || '').toLowerCase() ||
          (c.dono || '').toLowerCase() === (base.email || '').toLowerCase()
        );
        const activeCount = rLines.filter((c) => c.status === 'ACTIVE' || c.status === 'TRIAL').length;
        return {
          ...base,
          customers_count: rLines.length || base.customers_count,
          active_customers_count: activeCount || base.active_customers_count,
          clients_count: rLines.length || base.customers_count,
          active_clients_count: activeCount || base.active_customers_count,
        };
      });
      setResellers(mappedResellers);
      fetchSessions().catch(() => {});
      setIsAuthenticated(true);
    } catch (err: any) {
      const status = err?.status || 0;
      const msg = extractErrorMessage(err, 'Sessão expirada.');
      if (status === 401 || /401|unauthorized|invalid token|expired/i.test(msg)) {
        ssmediaService.logout();
        setIsAuthenticated(false);
  
      }
      setLiveError(msg);
    } finally {
      setIsLoadingLive(false);
    }
  }, [fetchSessions]);

  useEffect(() => {
    if (ssmediaService.hasToken()) {
      loadAll();
    }
  }, [loadAll]);

  const loginWithCredentials = async (username: string, password: string) => {
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      const me = await ssmediaService.login(username, password);
      await loadAll(me);
      return { success: true, message: 'Login realizado com sucesso.' };
    } catch (err: any) {
      const msg = extractErrorMessage(err, 'Usuário ou senha inválidos.');
      setLiveError(msg);
      return { success: false, message: msg };
    } finally {
      setIsLoadingLive(false);
    }
  };

  const logout = () => {
    ssmediaService.logout();
    setIsAuthenticated(false);
    setCustomers([]);
    setResellers([]);
  };

  const refreshLiveData = useCallback(async () => {
    if (!ssmediaService.hasToken()) return;
    await loadAll();
  }, [loadAll]);

  const saveCustomerMeta = (username: string, meta: { whatsapp?: string; notes?: string }) => {
    const current = readJson<Record<string, { whatsapp?: string; notes?: string }>>(META_KEY, {});
    current[username] = { ...(current[username] || {}), ...meta };
    localStorage.setItem(META_KEY, JSON.stringify(current));
    setCustomers((prev) =>
      prev.map((c) => (c.username === username ? { ...c, whatsapp: current[username].whatsapp ?? c.whatsapp, notes: current[username].notes ?? c.notes } : c))
    );
  };

  const createCustomer = async (payload: {
    customer_name: string;
    package_id?: string;
    server_id?: string;
    bouquet_id?: string;
    whatsapp?: string;
    customer_phone?: string;
    notes?: string;
    username?: string;
    password?: string;
    secret?: string;
    duration_days?: number;
    duration_hours?: number;
    hours?: number;
    is_trial?: boolean;
    price_cents?: number;
    max_connections?: number;
    max_concurrent_sessions?: number;
  }) => {
    try {
      const maxConn = Number(payload.max_concurrent_sessions ?? payload.max_connections ?? 1);
      const line = await ssmediaService.createUnifiedLine({
        max_connections: maxConn,
        max_concurrent_sessions: maxConn,
        customer_name: payload.customer_name,
        package_id: payload.package_id,
        server_id: payload.server_id,
        bouquet_id: payload.bouquet_id,
        username: payload.username,
        password: payload.password,
        secret: payload.secret,
        duration_days: payload.duration_days,
        duration_hours: payload.duration_hours,
        hours: payload.hours,
        is_trial: payload.is_trial,
        customer_phone: payload.customer_phone || payload.whatsapp,
        whatsapp: payload.whatsapp,
        notes: payload.notes,
        price_cents: payload.price_cents,
      });
      if (line?.username) {
        const currentMeta = readJson<Record<string, any>>(META_KEY, {});
        currentMeta[line.username] = {
          ...(currentMeta[line.username] || {}),
          whatsapp: payload.whatsapp,
          notes: payload.notes,
          max_connections: maxConn,
          connections_max: maxConn,
        };
        localStorage.setItem(META_KEY, JSON.stringify(currentMeta));
      }
      await refreshLiveData();
      return { success: true, message: 'Cliente criado com sucesso!', line };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao criar cliente.') };
    }
  };

  const updateCustomer = async (id: string, updates: Partial<Customer>) => {
    const target = customers.find((c) => String(c.id) === String(id));
    if (!target) return { success: false, message: 'Cliente não encontrado.' };

    // Campos que o SSMedia guarda na linha vão para a API; o erro dela volta para a tela
    // (antes era engolido e a tela dizia "sucesso" mesmo sem salvar nada).
    const patchPayload: Record<string, any> = {};
    if (updates.notes !== undefined) patchPayload.notes = updates.notes;
    if (updates.status !== undefined) patchPayload.status = updates.status;
    if (updates.max_connections !== undefined || (updates as any).connections_max !== undefined) {
      patchPayload.max_concurrent_sessions = Number((updates as any).connections_max ?? updates.max_connections ?? 1);
    }
    if (updates.password !== undefined && String(updates.password).trim().length >= 3) {
      patchPayload.secret = String(updates.password).trim();
    }
    if ((updates as any).server_id !== undefined) patchPayload.server_id = (updates as any).server_id || null;
    const bouquetId = (updates as any).bouquet_id;
    if (bouquetId !== undefined && (!bouquetId || UUID_RE.test(String(bouquetId)))) {
      patchPayload.bouquet_id = bouquetId || null;
    }
    if (updates.server_lock !== undefined) patchPayload.server_lock = Boolean(updates.server_lock);
    if (updates.balance_server_ids !== undefined) {
      patchPayload.balance_server_ids = patchPayload.server_lock ? [] : Array.from(new Set(updates.balance_server_ids));
    }
    const adjustDays = Number((updates as any).adjust_days || 0);
    if (adjustDays !== 0) patchPayload.adjust_days = adjustDays;
    if ((updates as any).valid_until) patchPayload.valid_until = (updates as any).valid_until;

    if (Object.keys(patchPayload).length > 0) {
      try {
        await ssmediaService.updateLine(String(id), patchPayload);
      } catch (err) {
        return { success: false, message: extractErrorMessage(err, 'O SSMedia recusou a alteração.') };
      }
    }

    // Metadados locais (nome, WhatsApp, valor cobrado...). Nunca guardar senha no navegador.
    const { password: _pw, senha_usuario: _su, ...localUpdates } = updates as any;
    const currentMeta = readJson<Record<string, any>>(META_KEY, {});
    currentMeta[target.username] = {
      ...(currentMeta[target.username] || {}),
      ...localUpdates,
      notes: updates.notes !== undefined ? updates.notes : target.notes,
      whatsapp: updates.whatsapp !== undefined ? updates.whatsapp : ((updates as any).phone !== undefined ? (updates as any).phone : target.whatsapp),
    };
    delete currentMeta[target.username].password;
    delete currentMeta[target.username].senha_usuario;
    localStorage.setItem(META_KEY, JSON.stringify(currentMeta));

    setCustomers((prev) =>
      prev.map((c) => (String(c.id) === String(id) ? { ...c, ...updates } : c))
    );
    return { success: true };
  };

  const toggleBlockCustomer = async (id: string) => {
    const target = customers.find((c) => String(c.id) === String(id));
    if (!target) return { success: false, message: 'Cliente não encontrado.' };
    const nextStatus = String(target.status).toUpperCase() === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    return await updateCustomer(id, { status: nextStatus as any });
  };

  const addCourtesyDays = async (id: string, days = 2) => {
    try {
      await ssmediaService.renewLine(String(id), days);
      await refreshLiveData();
      return { success: true, message: `${days} dias de cortesia adicionados!` };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao adicionar cortesia.') };
    }
  };

  const createQuickTest = async (type?: string, packageId?: string | number): Promise<Customer | null> => {
    const selectedPkg = packageId ? packages.find((p) => String(p.id) === String(packageId)) : undefined;
    const defaultPkg = selectedPkg || packages[0];
    const randSuffix = Math.floor(100000 + Math.random() * 900000);
    const username = `teste${randSuffix}`;
    const password = String(Math.floor(100000 + Math.random() * 900000));
    const res = await createCustomer({
      customer_name: `Teste ${randSuffix}`,
      username,
      password,
      package_id: defaultPkg?.id,
      duration_hours: 4,
      hours: 4,
      is_trial: true,
      notes: type ? `Teste Rápido (${type})` : 'Teste Rápido (4h)',
    });
    if (res.success && res.line) {
      const metaMap = readJson<Record<string, any>>(META_KEY, {});
      return mapLineToCustomer(res.line, profile?.username || 'Admin', metaMap);
    }
    return null;
  };

  const renewCustomer = async (id: string, months: number, days?: number) => {
    const durationDays = days && days > 0 ? days : Math.max(1, Math.round(months * 30));
    try {
      await ssmediaService.renewLine(id, durationDays);
      await refreshLiveData();
      return { success: true, message: `Renovado por ${durationDays} dias com sucesso!` };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao renovar cliente.') };
    }
  };

  const deleteCustomer = async (id: string, reason = 'Excluído pelo painel') => {
    const target = customers.find((c) => c.id === id);
    try {
      await ssmediaService.deleteLine(id);
      if (target) {
        const next: DeletedCustomerRecord[] = [
          {
            id: target.id,
            username: target.username,
            name: target.name || target.username,
            deletedAt: new Date().toISOString(),
            deleted_at: new Date().toLocaleString('pt-BR'),
            server: target.server || '',
            connections: target.max_connections || 1,
            reason,
          },
          ...deletedCustomers,
        ].slice(0, 200);
        setDeletedCustomers(next);
        localStorage.setItem(DELETED_KEY, JSON.stringify(next));
      }
      await refreshLiveData();
      return { success: true, message: 'Cliente excluído com sucesso.' };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao excluir cliente.') };
    }
  };

  const bulkRenewCustomers = async (ids: string[], days: number) => {
    let ok = 0;
    let fail = 0;
    for (const id of ids) {
      try {
        await ssmediaService.renewLine(id, days);
        ok++;
      } catch {
        fail++;
      }
    }
    await refreshLiveData();
    return { ok, fail };
  };

  const bulkDeleteCustomers = async (ids: string[]) => {
    let ok = 0;
    let fail = 0;
    for (const id of ids) {
      try {
        await ssmediaService.deleteLine(id);
        ok++;
      } catch {
        fail++;
      }
    }
    await refreshLiveData();
    return { ok, fail };
  };

  const createReseller = async (payload: {
    email: string;
    display_name: string;
    password: string;
    initial_credits?: number;
    billing_mode?: 'prepaid' | 'postpaid';
    postpaid_price_per_screen_cents?: number;
    billing_screens_included?: number;
  }) => {
    try {
      const data = await ssmediaService.createReseller({
        email: payload.email,
        display_name: payload.display_name,
        password: payload.password,
        is_master: true,
        initial_credits_cents: payload.billing_mode === 'postpaid' ? 0 : Math.round((Number(payload.initial_credits) || 0) * 100),
        billing_mode: payload.billing_mode || 'prepaid',
        postpaid_price_per_screen_cents: Number(payload.postpaid_price_per_screen_cents || 0),
        billing_screens_included: Number(payload.billing_screens_included) === 2 ? 2 : 1,
      });
      await refreshLiveData();
      return { success: true, message: 'Revendedor criado com sucesso!', data };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao criar revendedor.') };
    }
  };

  const addAnnouncement = (item: Omit<AnnouncementItem, 'id' | 'createdAt'>) => {
    const next: AnnouncementItem[] = [
      { ...item, id: String(Date.now()), createdAt: new Date().toISOString() },
      ...announcements,
    ];
    setAnnouncements(next);
    localStorage.setItem(NOTICES_KEY, JSON.stringify(next));
  };

  const removeAnnouncement = (id: string) => {
    const next = announcements.filter((a) => a.id !== id);
    setAnnouncements(next);
    localStorage.setItem(NOTICES_KEY, JSON.stringify(next));
  };

  const saveWhatsAppTemplates = (tpl: WhatsAppTemplates) => {
    setWhatsappTemplates(tpl);
    localStorage.setItem(TPL_KEY, JSON.stringify(tpl));
  };

  const restoreCustomer = async (id: string) => {
    const rec = deletedCustomers.find((d) => String(d.id) === String(id));
    if (rec) {
      await createCustomer({
        customer_name: rec.name || rec.username,
        username: rec.username,
        duration_days: 30,
      });
      const next = deletedCustomers.filter((d) => String(d.id) !== String(id));
      setDeletedCustomers(next);
      localStorage.setItem(DELETED_KEY, JSON.stringify(next));
    }
  };

  const fetchHierarchy = useCallback(async (): Promise<HierarchyResponse | null> => {
    const rootUser = profile?.username || '';
    const directClients = customers.filter((c: any) => !c.owner_is_reseller);
    const activeDirect = directClients.filter((c) => c.status === 'ACTIVE' || c.status === 'TRIAL');
    const sub_revendas = resellers.map((r: any) => {
      const rClients = customers.filter((c: any) =>
        String(c.owner_user_id || '') === String(r.id) ||
        (c.dono || '').toLowerCase() === (r.username || '').toLowerCase()
      );
      const rActive = rClients.filter((c) => c.status === 'ACTIVE' || c.status === 'TRIAL');
      return {
        id: String(r.id),
        username: r.username,
        name: r.name || r.username,
        role: 'reseller',
        nivel: 1,
        status: (r.status || 'ACTIVE').toLowerCase(),
        creditos: r.creditos_ilimitados ? 'ilimitado' : Number(r.credits || 0),
        creditos_ilimitados: Boolean(r.creditos_ilimitados),
        pai_username: rootUser,
        linhagem: [rootUser, r.username],
        total_clientes_diretos: rClients.length,
        clientes_ativos_diretos: rActive.length,
        total_sub_revendas: 0,
        clientes_diretos: rClients,
        sub_revendas: [],
      };
    });
    const activeTotal = customers.filter((c) => c.status === 'ACTIVE' || c.status === 'TRIAL').length;
    const h: HierarchyResponse = {
      ator: {
        id: profile?.id || 'admin',
        username: rootUser,
        name: profile?.name || rootUser,
        role: 'admin',
        nivel: 0,
        linhagem: [rootUser],
      },
      stats_globais: {
        total_revendas: resellers.length,
        total_clientes: customers.length,
        clientes_ativos: activeTotal,
      },
      arvore: {
        id: profile?.id || 'admin',
        username: rootUser,
        name: profile?.name || rootUser,
        role: 'admin',
        nivel: 0,
        status: 'active',
        creditos: 'ilimitado',
        creditos_ilimitados: true,
        linhagem: [rootUser],
        total_clientes_diretos: directClients.length,
        clientes_ativos_diretos: activeDirect.length,
        total_sub_revendas: resellers.length,
        clientes_diretos: directClients,
        sub_revendas,
      },
    };
    setHierarchyData(h);
    return h;
  }, [profile, customers, resellers]);

  const disconnectLiveConnection = async (id: string, _username: string) => {
    await ssmediaService.request(`/api/v1/sessions/${encodeURIComponent(id)}/terminate`, { method: 'POST' });
    setLiveConnections((prev) => prev.filter((c) => String(c.id) !== String(id)));
    return { success: true, message: 'Conexão encerrada com sucesso.' };
  };

  const addReseller = async (resPayload: any) => {
    const email = (resPayload.email || resPayload.username || resPayload.login_usuario || '').trim();
    const display_name = (resPayload.name || resPayload.nome_usuario || email).trim();
    const password = resPayload.password || resPayload.senha_usuario || '123456';
    const initial_credits = Number(resPayload.credits ?? resPayload.creditos ?? 0);
    return await createReseller({
      email: email.includes('@') ? email : `${email}@revenda.local`,
      display_name,
      password,
      initial_credits,
      billing_mode: resPayload.billing_mode || 'prepaid',
      postpaid_price_per_screen_cents: Number(resPayload.postpaid_price_per_screen_cents || 0),
    });
  };

  const deleteReseller = async (idOrUsername: string) => {
    const target = resellers.find((r) => r.id === idOrUsername || r.username === idOrUsername);
    const id = target?.id || idOrUsername;
    try {
      await ssmediaService.request(`/api/v1/resellers/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'DISABLED' }),
      });
      await refreshLiveData();
      return { success: true, message: 'Revendedor desativado com sucesso.' };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao remover revendedor.') };
    }
  };

  const toggleBlockReseller = async (idOrUsername: string) => {
    const target = resellers.find((r) => r.id === idOrUsername || r.username === idOrUsername);
    if (!target) return { success: false, message: 'Revendedor não encontrado.' };
    const nextStatus = String(target.status).toUpperCase() === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    try {
      await ssmediaService.request(`/api/v1/resellers/${encodeURIComponent(target.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await refreshLiveData();
      return { success: true, message: `Status alterado para ${nextStatus}.` };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao alterar status.') };
    }
  };

  const addCreditsToReseller = async (resellerId: string, amount: number, _notes?: string) => {
    return await apiService.transferCredits(resellerId, amount);
  };

  const setTwoFactor = (enabled: boolean) => {
    localStorage.setItem('sigma_2fa', enabled ? 'true' : 'false');
    setProfile((prev) => (prev ? { ...prev, two_factor_enabled: enabled } : prev));
  };

  const updateProfile = (updates: Partial<UserProfile>) => {
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  const updateResellerPricing = (username: string, pricing: Partial<ResellerPricing>) => {
    const key = username.toLowerCase();
    const next = {
      ...resellerPricings,
      [key]: { ...(resellerPricings[key] || {}), ...pricing, reseller_username: username } as ResellerPricing,
    };
    setResellerPricings(next);
    localStorage.setItem('sigma_reseller_pricings', JSON.stringify(next));
  };

  const updateGlobalBillingSettings = (settings: Partial<GlobalBillingSettings>) => {
    const next = { ...globalBillingSettings, ...settings };
    setGlobalBillingSettings(next);
    localStorage.setItem('sigma_global_billing', JSON.stringify(next));
  };

  const toggleInvoicePaid = (resellerUsername: string, monthKey?: string) => {
    const now = new Date();
    const mKey = monthKey || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const pKey = `${mKey}_${resellerUsername.toLowerCase()}`;
    const current = invoicePayments[pKey]?.status === 'PAID';
    const next = {
      ...invoicePayments,
      [pKey]: {
        status: (current ? 'PENDING' : 'PAID') as 'PENDING' | 'PAID',
        paid_at: current ? undefined : new Date().toISOString(),
      },
    };
    setInvoicePayments(next);
    localStorage.setItem('sigma_invoice_payments', JSON.stringify(next));
  };

  const saveCustomerPrice = async (username: string, price: number) => {
    const map = readJson<Record<string, number>>('sigma_customer_prices', {});
    map[username.toLowerCase()] = Number(price) || 0;
    localStorage.setItem('sigma_customer_prices', JSON.stringify(map));
    const numVal = Number(price) || 0;
    const unitCents = Math.max(0, Math.round(numVal * 100));
    const targetLine = customers.find((c) => (c.username || '').toLowerCase() === username.toLowerCase());
    if (targetLine?.id) {
      ssmediaService
        .request(`/api/v1/lines/${encodeURIComponent(targetLine.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ unit_price_cents: unitCents }),
        })
        .catch(() => {});
    }
    setCustomers((prev) =>
      prev.map((c) =>
        c.username.toLowerCase() === username.toLowerCase()
          ? ({ ...c, subscription_value: numVal, price: numVal, unit_price_cents: unitCents } as any)
          : c
      )
    );
  };

  const calculateResellerInvoice = useCallback((resellerUsername = '', monthKey?: string): ResellerInvoiceSummary => {
    const now = new Date();
    const mKey = monthKey || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const uKey = (resellerUsername || '').toLowerCase();
    const reseller = resellers.find((r) => r.username.toLowerCase() === uKey || (r.email || '').toLowerCase() === uKey);
    const pricing = resellerPricings[uKey] || {
      reseller_username: resellerUsername,
      price_per_client: globalBillingSettings.default_price_per_client || 6,
      price_per_extra_screen: globalBillingSettings.default_price_per_extra_screen || 3,
      due_day: globalBillingSettings.default_due_day || 10,
    };
    const r = reseller as any;
    const activeClients = customers
      .filter((c: any) =>
        (r && String(c.owner_user_id || '') === String(r.user_id || r.id)) ||
        (c.dono || '').toLowerCase() === uKey
      )
      .filter((c: any) =>
        (c.status === 'ACTIVE' || c.status === 'active') &&
        (!c.valid_until || new Date(c.valid_until).getTime() > Date.now())
      );
    const directClientsCount = activeClients.length;
    const hasScreenPrice = Boolean(r && Number(r.postpaid_price_per_screen_cents || 0) > 0);
    const screensIncluded = r && Number(r.billing_screens_included) === 2 ? 2 : 1;
    const pricePerClient = hasScreenPrice ? Number(r.postpaid_price_per_screen_cents) / 100 : Number(pricing.price_per_client || 6);
    const subtotalClients = hasScreenPrice
      ? (r.active_billable_amount_cents > 0
        ? Number((Number(r.active_billable_amount_cents) / 100).toFixed(2))
        : Number(activeClients.reduce((acc: number, c: any) => {
          const screens = Math.max(1, Number(c.connections_max || c.max_connections || 1));
          const units = screensIncluded === 2 ? Math.ceil(screens / 2) : screens;
          return acc + units * pricePerClient;
        }, 0).toFixed(2)))
      : Number((directClientsCount * pricePerClient).toFixed(2));
    const paymentKey = `${mKey}_${uKey}`;
    const payment = invoicePayments[paymentKey];
    return {
      reseller_username: resellerUsername,
      reseller_name: reseller?.name || resellerUsername,
      whatsapp: (reseller as any)?.whatsapp || '',
      status: (reseller?.status as any) || 'ACTIVE',
      nivel: 1,
      direct_clients: directClientsCount,
      subreseller_clients: 0,
      total_clients: directClientsCount,
      screens_per_credit: 1,
      direct_extra_screens: 0,
      subreseller_extra_screens: 0,
      total_extra_screens: 0,
      direct_partner_apps: 0,
      subreseller_partner_apps: 0,
      total_partner_apps: 0,
      price_per_client: pricePerClient,
      price_per_extra_screen: Number(pricing.price_per_extra_screen || 3),
      price_per_partner_app: 0,
      due_day: Number(pricing.due_day || 10),
      subtotal_clients: subtotalClients,
      subtotal_screens: 0,
      subtotal_partner_apps: 0,
      total_amount: subtotalClients,
      partner_apps_detail: [],
      subresellers_detail: [],
      is_paid: payment?.status === 'PAID',
      paid_at: payment?.paid_at,
      month_key: mKey,
    } as any;
  }, [resellers, customers, resellerPricings, globalBillingSettings, invoicePayments]);

  const hasMaxPlayerPlugin = installedPlugins.some((p) => p.id === 'maxplayer' && p.enabled);
  const hasGerenciaAppPlugin = installedPlugins.some((p) => p.id === 'gerenciaapp' && p.enabled);
  const hasIbosolPlaylistPlugin = installedPlugins.some((p) => p.id === 'ibosol-playlist' && p.enabled);
  const hasAnyPartnerPlugin = hasMaxPlayerPlugin || hasGerenciaAppPlugin || hasIbosolPlaylistPlugin;

  const permissions = profile?.permissions || [];
  const canCreateReseller = permissions.includes('resellers.create');
  const hasUnlimitedCredits = permissions.includes('wallets.adjust');

  return (
    <SigmaStoreContext.Provider
      value={{
        isAuthenticated,
        isLoadingLive,
        liveError,
        profile,
        customers,
        resellers,
        packages,
        servers,
        bouquets,
        wallets,
        deletedCustomers,
        announcements,
        whatsappTemplates,
        canCreateReseller,
        hasUnlimitedCredits,
        loginWithCredentials,
        logout,
        refreshLiveData,
        refreshSessions,
        sessionsUpdatedAt,
        createCustomer,
        createQuickTest,
        updateCustomer,
        toggleBlockCustomer,
        addCourtesyDays,
        renewCustomer,
        deleteCustomer,
        bulkRenewCustomers,
        bulkDeleteCustomers,
        createReseller,
        saveCustomerMeta,
        addAnnouncement,
        removeAnnouncement,
        saveWhatsAppTemplates,
        liveConnections,
        hierarchyData,
        fetchHierarchy,
        disconnectLiveConnection,
        restoreCustomer,
        addReseller,
        deleteReseller,
        addCreditsToReseller,
        toggleBlockReseller,
        setTwoFactor,
        updateProfile,
        isDemo: false,
        resellerPricings,
        globalBillingSettings,
        invoicePayments,
        updateResellerPricing,
        updateGlobalBillingSettings,
        calculateResellerInvoice,
        toggleInvoicePaid,
        saveCustomerPrice,
        installedPlugins,
        hasMaxPlayerPlugin,
        hasGerenciaAppPlugin,
        hasIbosolPlaylistPlugin,
        hasAnyPartnerPlugin,
      }}
    >
      {children}
    </SigmaStoreContext.Provider>
  );
};

export const useSigmaStore = () => {
  const ctx = useContext(SigmaStoreContext);
  if (!ctx) {
    throw new Error('useSigmaStore must be used within a SigmaStoreProvider');
  }
  return ctx;
};
