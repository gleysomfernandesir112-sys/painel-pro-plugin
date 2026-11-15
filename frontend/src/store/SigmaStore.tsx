import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Customer, Reseller, UserProfile } from '../types';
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
} from '../services/ssmedia';

export interface DeletedCustomerRecord {
  id: string;
  username: string;
  name: string;
  deletedAt: string;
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
  profile: UserProfile | null;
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
  }) => Promise<{ success: boolean; message: string; line?: SSMediaLine }>;
  updateCustomer: (id: string, updates: Partial<Customer>) => Promise<{ success: boolean; message?: string }>;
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
  calculateResellerInvoice?: (resellerUsername: string) => { total_amount: number };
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

  const serverBase = getResolvedDnsBaseUrl();
  const m3uUrl = line.secret_plain
    ? `${serverBase}/get.php?username=${encodeURIComponent(line.username)}&password=${encodeURIComponent(line.secret_plain)}&type=m3u_plus&output=ts`
    : undefined;
  const meta = metaMap[line.username] || {};

  return {
    id: String(line.id),
    username: line.username,
    password: line.secret_plain || '',
    senha_usuario: line.secret_plain || '',
    name: line.customer_name || line.username,
    whatsapp: meta.whatsapp || '',
    status,
    created_at: line.created_at || new Date().toISOString(),
    expires_at: validUntil,
    expiresAt: validUntil,
    expiration: validUntil,
    exp_date: validUntil,
    vencimento: validUntil,
    server: line.server_name || 'Padrão',
    server_id: line.server_id,
    server_name: line.server_name,
    package: line.package_name || 'Padrão',
    package_id: line.package_id,
    package_name: line.package_name,
    max_connections: line.max_connections || 1,
    active_connections: 0,
    reseller_username: ownerUsername,
    dono: ownerUsername,
    notes: meta.notes || line.notes || '',
    is_trial: status === 'TRIAL',
    m3u_url: m3uUrl,
  };
}

function mapResellerItem(r: any): Reseller {
  const balanceCents = Number(r.balance_cents ?? r.wallet_balance_cents ?? 0);
  return {
    id: String(r.id || r.email || r.username),
    username: r.email || r.username || r.display_name || 'revendedor',
    name: r.display_name || r.name || r.email || r.username,
    email: r.email,
    status: String(r.status || 'ACTIVE').toUpperCase() === 'BLOCKED' ? 'BLOCKED' : 'ACTIVE',
    credits: Number((balanceCents / 100).toFixed(2)),
    creditos_ilimitados: Boolean(r.unlimited_credits),
    created_at: r.created_at || new Date().toISOString(),
    subresellers_count: Number(r.subresellers_count || 0),
    customers_count: Number(r.customers_count || 0),
    active_customers_count: Number(r.active_customers_count || 0),
  };
}

export const SigmaStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoadingLive, setIsLoadingLive] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [resellers, setResellers] = useState<Reseller[]>([]);
  const [packages, setPackages] = useState<SSMediaPackage[]>([]);
  const [servers, setServers] = useState<SSMediaServer[]>([]);
  const [bouquets, setBouquets] = useState<SSMediaBouquet[]>([]);
  const [wallets, setWallets] = useState<SSMediaWallet[]>([]);
  const [deletedCustomers, setDeletedCustomers] = useState<DeletedCustomerRecord[]>(() =>
    readJson<DeletedCustomerRecord[]>(DELETED_KEY, [])
  );
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(() =>
    readJson<AnnouncementItem[]>(NOTICES_KEY, [])
  );
  const [whatsappTemplates, setWhatsappTemplates] = useState<WhatsAppTemplates>(() =>
    readJson<WhatsAppTemplates>(TPL_KEY, DEFAULT_TEMPLATES)
  );

  const loadAll = useCallback(async (meUser?: SSMediaUser) => {
    setIsLoadingLive(true);
    setLiveError(null);
    try {
      const me = meUser || (await ssmediaService.me());
      const perms = Array.isArray(me.permissions) ? me.permissions : [];
      const username = me.username || me.email || me.display_name || 'usuario';
      const isMasterUser = username.toLowerCase() === 'andre2056' || username.toLowerCase() === 'admin' || perms.includes('wallets.adjust') || (me as any).role === 'admin' || (me as any).is_admin === true;
      const unlimited = isMasterUser;

      const [lines, srvs, bqs, pkgs, wls, rawResellers] = await Promise.all([
        ssmediaService.listLines().catch(() => []),
        ssmediaService.listServers(),
        ssmediaService.listBouquets(),
        ssmediaService.listPackages(),
        ssmediaService.listWallets(),
        perms.includes('resellers.create') ? ssmediaService.listResellers() : Promise.resolve([]),
      ]);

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
      setCustomers(lines.map((l) => mapLineToCustomer(l, username, metaMap)));
      setServers(srvs);
      setBouquets(bqs);
      setPackages(pkgs);
      setWallets(wls);
      setResellers(Array.isArray(rawResellers) ? rawResellers.map(mapResellerItem) : []);
      setIsAuthenticated(true);
    } catch (err: any) {
      ssmediaService.logout();
      setIsAuthenticated(false);
      setProfile(null);
      setLiveError(extractErrorMessage(err, 'Sessão expirada.'));
    } finally {
      setIsLoadingLive(false);
    }
  }, []);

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
    setProfile(null);
    setCustomers([]);
    setResellers([]);
  };

  const refreshLiveData = async () => {
    if (!ssmediaService.hasToken()) return;
    await loadAll();
  };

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
  }) => {
    try {
      const line = await ssmediaService.createUnifiedLine({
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
      if (line?.username && (payload.whatsapp || payload.notes)) {
        saveCustomerMeta(line.username, { whatsapp: payload.whatsapp, notes: payload.notes });
      }
      await refreshLiveData();
      return { success: true, message: 'Cliente criado com sucesso!', line };
    } catch (err: any) {
      return { success: false, message: extractErrorMessage(err, 'Erro ao criar cliente.') };
    }
  };

  const updateCustomer = async (id: string, updates: Partial<Customer>) => {
    const target = customers.find((c) => c.id === id);
    if (!target) return { success: false, message: 'Cliente não encontrado.' };

    if (updates.notes !== undefined || updates.whatsapp !== undefined) {
      saveCustomerMeta(target.username, {
        notes: updates.notes !== undefined ? updates.notes : target.notes,
        whatsapp: updates.whatsapp !== undefined ? updates.whatsapp : target.whatsapp,
      });
    }

    setCustomers((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
    return { success: true };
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
  }) => {
    try {
      const data = await ssmediaService.createReseller({
        email: payload.email,
        display_name: payload.display_name,
        password: payload.password,
        is_master: true,
        initial_credits_cents: Math.round((Number(payload.initial_credits) || 0) * 100),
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
        createCustomer,
        updateCustomer,
        renewCustomer,
        deleteCustomer,
        bulkRenewCustomers,
        bulkDeleteCustomers,
        createReseller,
        saveCustomerMeta,
        addAnnouncement,
        removeAnnouncement,
        saveWhatsAppTemplates,
        calculateResellerInvoice: () => ({ total_amount: 0 }),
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
