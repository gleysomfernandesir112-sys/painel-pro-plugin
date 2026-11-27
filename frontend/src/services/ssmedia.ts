import { extractErrorMessage } from '../utils/errors';

export interface SSMediaUser {
  id: string;
  email?: string;
  username?: string;
  display_name?: string;
  role?: string;
  permissions?: string[];
}

export interface SSMediaLine {
  id: string;
  customer_name: string;
  username: string;
  secret_plain?: string;
  status: string;
  valid_until: string;
  created_at?: string;
  package_id?: string;
  package_name?: string;
  server_id?: string;
  server_name?: string;
  delivery_base_url?: string;
  bouquet_id?: string;
  max_connections?: number;
  max_concurrent_sessions?: number;
  notes?: string;
}

export interface SSMediaPackage {
  id: string;
  name: string;
  default_duration_days: number;
  credit_cost_cents: number;
}

export interface SSMediaServer {
  id: string;
  name: string;
}

export interface SSMediaBouquet {
  id: string;
  name: string;
  server_id?: string | null;
  server_name?: string | null;
  status?: string;
}

export interface InstalledPartnerPlugin {
  id: string;
  name: string;
  version: string;
  description?: string;
  enabled: boolean;
  configured: boolean;
  using_personal_credentials?: boolean;
  public_settings?: Record<string, any>;
}

export interface SSMediaWallet {
  id?: string;
  owner_user_id: string;
  balance_cents: number;
}

export interface SSMediaSDK {
  token: () => string | null;
  /** Devolve o refresh token salvo (string), não renova. */
  refreshToken?: () => string | null;
  setToken?: (token: string) => void;
  setRefreshToken?: (token: string) => void;
  login: (username: string, password: string) => Promise<any>;
  me: () => Promise<SSMediaUser>;
  logout: () => void;
  request: <T = any>(path: string, opts?: RequestInit) => Promise<T>;
}

function getSDK(): SSMediaSDK {
  const sdk = (window as any).SSMedia as SSMediaSDK | undefined;
  if (!sdk) {
    throw new Error('SDK window.SSMedia não encontrado. Este painel deve ser executado como plugin no SSMedia.');
  }
  return sdk;
}

export const ssmediaService = {
  hasToken(): boolean {
    try {
      if (getSDK().token()) return true;
    } catch {}
    try {
      return Boolean(
        localStorage.getItem('ssmedia.token') ||
        localStorage.getItem('ssmedia_jwt') ||
        localStorage.getItem('ssmedia.refresh_token') ||
        localStorage.getItem('ssmedia_plugin_refresh')
      );
    } catch {
      return false;
    }
  },

  /**
   * Renova o access token com o refresh token do SDK (POST /api/v1/auth/refresh).
   * Uma renovação por vez, compartilhada entre chamadas paralelas (window.__ppRf).
   * Não usa senha salva: o painel não guarda senha no navegador.
   */
  async tryRecoverSession(): Promise<boolean> {
    let sdk: SSMediaSDK;
    try {
      sdk = getSDK();
    } catch {
      return false;
    }
    if (typeof sdk.refreshToken !== 'function') return false;
    const before = sdk.token();
    const w = window as any;
    if (!w.__ppRf) {
      w.__ppRf = (async () => {
        const rf = sdk.refreshToken!();
        if (!rf) return false;
        const rs = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: rf }),
        }).catch(() => null);
        if (rs && rs.ok) {
          const d = await rs.json().catch(() => ({}));
          if (d && d.access_token) {
            sdk.setToken?.(d.access_token);
            if (d.refresh_token) sdk.setRefreshToken?.(d.refresh_token);
            return true;
          }
        }
        // Outra aba pode ter girado o refresh token nesse meio tempo.
        return sdk.refreshToken!() !== rf && !!sdk.token();
      })()
        .catch(() => false)
        .finally(() => {
          w.__ppRf = null;
        });
    }
    if (await w.__ppRf) return true;
    const after = sdk.token();
    return !!after && after !== before;
  },

  async login(username: string, password: string): Promise<SSMediaUser> {
    const sdk = getSDK();
    await sdk.login(username, password);
    return await sdk.me();
  },

  async me(): Promise<SSMediaUser> {
    try {
      if (!getSDK().token()) {
        await this.tryRecoverSession();
      }
      return await getSDK().me();
    } catch (err) {
      if (await this.tryRecoverSession()) {
        return await getSDK().me();
      }
      throw err;
    }
  },

  logout(): void {
    try {
      getSDK().logout();
    } catch {
      // ignore
    }
  },

  async request<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
    const sdk = getSDK();
    const token = sdk.token();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((opts.headers as Record<string, string>) || {}),
    };
    if (token) {
      headers['Authorization'] = 'Bearer ' + token;
    }

    let res = await fetch(path, { ...opts, headers });
    if (res.status === 401 && !(opts as any)._retried) {
      if (await this.tryRecoverSession()) {
        const newTok = getSDK().token();
        if (newTok) headers['Authorization'] = 'Bearer ' + newTok;
        res = await fetch(path, { ...opts, headers, _retried: true } as any);
      }
    }
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const msg = extractErrorMessage(data, `Erro na requisição (HTTP ${res.status})`);
      const error: any = new Error(msg);
      error.status = res.status;
      error.data = data;
      throw error;
    }

    return data as T;
  },

  async listLines(): Promise<SSMediaLine[]> {
    const res = await this.request<any>('/api/v1/lines');
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async createUnifiedLine(payload: {
    customer_name: string;
    package_id?: string;
    server_id?: string;
    bouquet_id?: string;
    username?: string;
    password?: string;
    secret?: string;
    duration_days?: number;
    duration_hours?: number;
    hours?: number;
    is_trial?: boolean;
    customer_phone?: string;
    whatsapp?: string;
    notes?: string;
    price_cents?: number;
    max_connections?: number;
    max_concurrent_sessions?: number;
  }): Promise<SSMediaLine> {
    const body: Record<string, any> = {
      customer_name: payload.customer_name.trim(),
    };

    if (payload.package_id && payload.package_id.trim()) {
      body.package_id = payload.package_id.trim();
    }
    if (payload.server_id && payload.server_id.trim()) {
      body.server_id = payload.server_id.trim();
    }
    if (payload.bouquet_id && payload.bouquet_id.trim()) {
      body.bouquet_id = payload.bouquet_id.trim();
    }
    if (payload.username && payload.username.trim()) {
      body.username = payload.username.trim();
    }
    const secret = payload.secret || payload.password;
    if (secret && secret.trim()) {
      body.secret = secret.trim();
    }

    const isTrial = Boolean(
      payload.is_trial ??
      ((payload.hours && payload.hours < 24) || (payload.duration_hours && payload.duration_hours < 24))
    );
    body.is_trial = isTrial;

    const hours = payload.duration_hours ?? payload.hours;
    if (hours && hours > 0 && (!payload.duration_days || payload.duration_days === 0)) {
      body.duration_hours = hours;
    } else if (payload.duration_days && payload.duration_days > 0) {
      body.duration_days = payload.duration_days;
    }

    const phone = payload.customer_phone || payload.whatsapp;
    if (phone && phone.trim()) {
      body.customer_phone = phone.trim();
    }
    if (payload.notes && payload.notes.trim()) {
      body.notes = payload.notes.trim();
    }
    if (payload.price_cents !== undefined) {
      body.price_cents = payload.price_cents;
    }
    const maxConn = payload.max_concurrent_sessions ?? payload.max_connections;
    if (maxConn !== undefined && Number(maxConn) > 0) {
      body.max_concurrent_sessions = Math.max(1, Math.round(Number(maxConn)));
    }

    const data = await this.request<any>('/api/v1/lines/unified', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    // O backend Rust retorna CreatedLineView: { line: LineView, initial_secret: String }
    const lineObj = data?.line || data;
    const initialSecret = data?.initial_secret || lineObj?.secret_plain || secret || '';

    return {
      ...lineObj,
      username: lineObj?.username || payload.username || '',
      secret_plain: initialSecret,
      password: initialSecret,
    } as SSMediaLine;
  },

  async renewLine(id: string, duration_days: number): Promise<any> {
    return await this.request(`/api/v1/lines/${encodeURIComponent(id)}/renew`, {
      method: 'POST',
      body: JSON.stringify({ duration_days }),
    });
  },

  async bulkMigrateLines(payload: {
    line_ids: string[];
    server_id?: string;
    bouquet_id?: string;
    status?: string;
  }): Promise<{ migrated: number }> {
    return await this.request('/api/v1/lines/bulk-migrate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteLine(id: string): Promise<any> {
    return await this.request(`/api/v1/lines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async updateLine(id: string, payload: Record<string, any>): Promise<any> {
    const body = { ...payload };
    if (body.max_connections !== undefined) {
      if (body.max_concurrent_sessions === undefined) {
        body.max_concurrent_sessions = Number(body.max_connections);
      }
      delete body.max_connections;
    }
    return await this.request(`/api/v1/lines/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async listPackages(): Promise<SSMediaPackage[]> {
    const res = await this.request<any>('/api/v1/packages').catch(() => []);
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async listServers(): Promise<SSMediaServer[]> {
    const res = await this.request<any>('/api/v1/account-servers').catch(() => []);
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async listBouquets(): Promise<SSMediaBouquet[]> {
    const res = await this.request<any>('/api/v1/bouquets').catch(() => []);
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async listInstalledPlugins(): Promise<InstalledPartnerPlugin[]> {
    try {
      const res = await this.request<any>('/api/v1/runtime-plugins/summary');
      if (Array.isArray(res)) return res;
    } catch {}
    try {
      const pubRes = await this.request<any>('/api/v1/runtime-plugins/public');
      if (Array.isArray(pubRes)) {
        return pubRes.map((p: any) => ({
          id: p.id,
          name: p.name,
          version: p.version,
          description: p.description,
          enabled: Boolean(p.enabled),
          configured: true,
          public_settings: p.manifest?.settings || {},
        }));
      }
    } catch {}
    return [];
  },

  async callPlugin<T = any>(pluginId: string, action: string, payload: Record<string, any> = {}): Promise<T> {
    return await this.request<T>(`/api/v1/runtime-plugins/${encodeURIComponent(pluginId)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, payload }),
    });
  },

  async listWallets(): Promise<SSMediaWallet[]> {
    const res = await this.request<any>('/api/v1/wallets').catch(() => []);
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async listResellers(): Promise<any[]> {
    const res = await this.request<any>('/api/v1/resellers').catch(() => []);
    return Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
  },

  async createReseller(payload: {
    email: string;
    display_name: string;
    password: string;
    is_master?: boolean;
    initial_credits_cents?: number;
    [key: string]: any;
  }): Promise<any> {
    return await this.request('/api/v1/resellers', {
      method: 'POST',
      body: JSON.stringify({
        is_master: true,
        ...payload,
      }),
    });
  },

  async updateResellerBilling(id: string, payload: Record<string, any>): Promise<any> {
    return await this.request(`/api/v1/resellers/${encodeURIComponent(id)}/billing`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
