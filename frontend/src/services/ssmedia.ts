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
  bouquet_id?: string;
  max_connections?: number;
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
}

export interface SSMediaWallet {
  id?: string;
  owner_user_id: string;
  balance_cents: number;
}

export interface SSMediaSDK {
  token: () => string | null;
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
      return Boolean(getSDK().token());
    } catch {
      return false;
    }
  },

  async login(username: string, password: string): Promise<SSMediaUser> {
    const sdk = getSDK();
    await sdk.login(username, password);
    return await sdk.me();
  },

  async me(): Promise<SSMediaUser> {
    return await getSDK().me();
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

    const res = await fetch(path, { ...opts, headers });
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

  async deleteLine(id: string): Promise<any> {
    return await this.request(`/api/v1/lines/${encodeURIComponent(id)}`, {
      method: 'DELETE',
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
  }): Promise<any> {
    return await this.request('/api/v1/resellers', {
      method: 'POST',
      body: JSON.stringify({
        is_master: true,
        ...payload,
      }),
    });
  },
};
