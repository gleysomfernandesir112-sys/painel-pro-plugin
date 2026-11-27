import { ssmediaService } from './ssmedia';

export interface HierarchyNode {
  id: string;
  username: string;
  name?: string;
  role: string;
  nivel: number;
  status: string;
  creditos: number | string;
  creditos_ilimitados?: boolean;
  whatsapp?: string;
  pai_username?: string;
  linhagem: string[];
  total_clientes_diretos: number;
  clientes_ativos_diretos?: number;
  total_sub_revendas: number;
  clientes_diretos?: any[];
  sub_revendas?: HierarchyNode[];
  botAccess?: boolean;
  bot_access?: boolean;
  botMonthlyCredits?: number;
  bot_monthly_credits?: number;
}

export interface HierarchyResponse {
  ator: {
    id?: string;
    username: string;
    name?: string;
    role: string;
    nivel: number;
    linhagem: string[];
  };
  stats_globais?: {
    total_revendas: number;
    total_clientes: number;
    clientes_ativos: number;
  };
  arvore: HierarchyNode;
}

export interface SubresellerApiKey {
  id: string;
  key: string;
  name: string;
  created_at: string;
  last_used_at?: string;
  allowed_ips?: string[];
  status: 'active' | 'revoked';
}

export function normalizeHierarchyResponse(raw: any, fallbackUser = 'admin'): HierarchyResponse {
  if (!raw) {
    return {
      ator: { id: 'admin', username: fallbackUser, name: fallbackUser, role: 'admin', nivel: 0, linhagem: [fallbackUser] },
      stats_globais: { total_revendas: 0, total_clientes: 0, clientes_ativos: 0 },
      arvore: {
        id: 'admin',
        username: fallbackUser,
        name: fallbackUser,
        role: 'admin',
        nivel: 0,
        status: 'active',
        creditos: 999999,
        creditos_ilimitados: true,
        linhagem: [fallbackUser],
        total_clientes_diretos: 0,
        clientes_ativos_diretos: 0,
        total_sub_revendas: 0,
        sub_revendas: []
      }
    };
  }

  const h = raw.hierarquia || raw;
  const ator = h.ator || {
    id: 'admin',
    username: fallbackUser,
    name: fallbackUser,
    role: 'admin',
    nivel: 0,
    linhagem: [fallbackUser]
  };

  const rawChildren = Array.isArray(h.arvore)
    ? h.arvore
    : Array.isArray(h.revendas)
    ? h.revendas
    : Array.isArray(raw.subrevendas)
    ? raw.subrevendas
    : [];

  const mapNode = (item: any, defaultLevel = 1): HierarchyNode => {
    const username = item.username || item.login_usuario || item.id || 'revenda';
    const children = Array.isArray(item.sub_revendas)
      ? item.sub_revendas.map((c: any) => mapNode(c, (item.nivel || defaultLevel) + 1))
      : Array.isArray(item.filhos)
      ? item.filhos.map((c: any) => mapNode(c, (item.nivel || defaultLevel) + 1))
      : [];

    const totalClients = item.stats?.total_clientes ?? item.total_clientes ?? item.clientes_diretos?.length ?? item.clientes_count ?? 0;
    const activeClients = item.stats?.clientes_ativos ?? item.clientes_ativos ?? 0;
    const totalSubs = item.stats?.total_sub_revendas ?? item.total_sub_revendas ?? item.sub_revendas_filhas ?? children.length;

    return {
      id: item.id || `usr_${username}`,
      username,
      name: item.name || item.nome_usuario || username,
      role: item.role || 'reseller',
      status: (item.status === 'blocked' || item.status === 'suspended') ? 'suspended' : 'active',
      nivel: item.nivel !== undefined ? item.nivel : defaultLevel,
      creditos: item.creditos !== undefined ? item.creditos : (item.credits || 0),
      creditos_ilimitados: !!item.creditos_ilimitados,
      whatsapp: item.whatsapp || '',
      linhagem: Array.isArray(item.linhagem) ? item.linhagem : [ator.username, username],
      pai_username: item.pai_username || ator.username,
      total_clientes_diretos: totalClients,
      clientes_ativos_diretos: activeClients,
      total_sub_revendas: totalSubs,
      clientes_diretos: item.clientes_diretos || [],
      sub_revendas: children
    };
  };

  if (h.minha_estrutura && (h.minha_estrutura.username || h.minha_estrutura.id)) {
    const root = mapNode(h.minha_estrutura, 0);
    return {
      ator: {
        id: root.id,
        username: root.username,
        name: root.name,
        role: root.role,
        nivel: 0,
        linhagem: root.linhagem
      },
      stats_globais: {
        total_revendas: (root.sub_revendas || []).length,
        total_clientes: root.total_clientes_diretos || 0,
        clientes_ativos: root.clientes_ativos_diretos || 0
      },
      arvore: root
    };
  }

  if (rawChildren.length === 1 && (rawChildren[0].username || '').toLowerCase() === (ator.username || fallbackUser).toLowerCase()) {
    const root = mapNode(rawChildren[0], 0);
    return {
      ator: {
        id: root.id,
        username: root.username,
        name: root.name,
        role: root.role,
        nivel: 0,
        linhagem: root.linhagem
      },
      stats_globais: {
        total_revendas: (root.sub_revendas || []).length,
        total_clientes: root.total_clientes_diretos || 0,
        clientes_ativos: root.clientes_ativos_diretos || 0
      },
      arvore: root
    };
  }

  if (h.arvore && !Array.isArray(h.arvore) && (h.arvore.username || h.arvore.ator)) {
    return {
      ator: {
        id: ator.id || 'admin',
        username: ator.username || fallbackUser,
        name: ator.name || ator.username || fallbackUser,
        role: ator.role || 'admin',
        nivel: 0,
        linhagem: ator.linhagem || [ator.username || fallbackUser]
      },
      stats_globais: {
        total_revendas: h.stats_globais?.total_revendas_geral ?? h.stats_globais?.total_revendas_diretas ?? rawChildren.length,
        total_clientes: h.stats_globais?.total_clientes_geral ?? 0,
        clientes_ativos: h.stats_globais?.clientes_ativos_admin ?? 0
      },
      arvore: mapNode(h.arvore, 0)
    };
  }

  const childrenNodes = rawChildren.map((c: any) => mapNode(c, 1));
  const totalClientsAdmin = h.stats_globais?.clientes_diretos_admin ?? (h.clientes_diretos_admin?.length || 0);
  const activeClientsAdmin = h.stats_globais?.clientes_ativos_admin ?? 0;

  const rootNode: HierarchyNode = {
    id: ator.id || 'admin',
    username: ator.username || fallbackUser,
    name: ator.name || ator.username || fallbackUser,
    role: ator.role || 'admin',
    nivel: 0,
    status: 'active',
    creditos: ator.creditos !== undefined ? ator.creditos : 999999,
    creditos_ilimitados: ator.creditos_ilimitados !== undefined ? ator.creditos_ilimitados : true,
    linhagem: [ator.username || fallbackUser],
    total_clientes_diretos: totalClientsAdmin,
    clientes_ativos_diretos: activeClientsAdmin,
    total_sub_revendas: childrenNodes.length,
    clientes_diretos: h.clientes_diretos_admin || [],
    sub_revendas: childrenNodes
  };

  return {
    ator: {
      id: ator.id || 'admin',
      username: ator.username || fallbackUser,
      name: ator.name || ator.username || fallbackUser,
      role: ator.role || 'admin',
      nivel: 0,
      linhagem: [ator.username || fallbackUser]
    },
    stats_globais: {
      total_revendas: h.stats_globais?.total_revendas_geral ?? childrenNodes.length,
      total_clientes: h.stats_globais?.total_clientes_geral ?? 0,
      clientes_ativos: h.stats_globais?.clientes_ativos_admin ?? 0
    },
    arvore: rootNode
  };
}


const TICKETS_KEY = 'ssmedia_support_tickets_v1';
const API_KEYS_KEY = 'ssmedia_subreseller_keys_v1';
const ACCOUNT_META_KEY = 'ssmedia_account_meta_v1';
const ANNOUNCE_KEY = 'ssmedia_announcements_v2';

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export const apiService = {
  getAuthHeaders(): Record<string, string> {
    const tok = (window as any).SSMedia?.token?.() || localStorage.getItem('ssmedia.token') || '';
    return tok ? { Authorization: `Bearer ${tok}` } : {};
  },
  async transferCredits(loginOrId: string, delta: number): Promise<{ success: boolean; status?: string; message: string }> {
    try {
      const [resellers, wallets] = await Promise.all([
        ssmediaService.listResellers(),
        ssmediaService.listWallets(),
      ]);
      const targetKey = loginOrId.toLowerCase().trim();
      const targetReseller = resellers.find((r: any) =>
        String(r.id).toLowerCase() === targetKey ||
        String(r.email || '').toLowerCase() === targetKey ||
        String(r.display_name || '').toLowerCase() === targetKey ||
        String(r.username || '').toLowerCase() === targetKey
      );
      const wallet = wallets.find((w: any) =>
        (targetReseller && String(w.owner_user_id) === String(targetReseller.id)) ||
        String(w.owner_email || '').toLowerCase() === targetKey ||
        String(w.owner_name || '').toLowerCase() === targetKey ||
        String(w.owner_user_id).toLowerCase() === targetKey
      );
      if (!wallet || !wallet.id) {
        return { success: false, message: 'Carteira do revendedor não localizada no SSMedia.' };
      }
      await ssmediaService.request(`/api/v1/wallets/${encodeURIComponent(wallet.id)}/adjust`, {
        method: 'POST',
        body: JSON.stringify({
          amount_cents: Math.round(Number(delta) * 100),
          entry_type: delta >= 0 ? 'CREDIT' : 'DEBIT',
          reason: delta >= 0 ? 'Transferência manual de créditos' : 'Estorno manual de créditos',
          idempotency_key: `adj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      return { success: true, message: 'Créditos atualizados com sucesso!' };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Erro ao transferir créditos.' };
    }
  },

  async listSubresellerApiKeys(username?: string): Promise<SubresellerApiKey[]> {
    const map = readLocal<Record<string, SubresellerApiKey[]>>(API_KEYS_KEY, {});
    return map[username || 'default'] || [];
  },

  async generateSubresellerApiKey(username: string, name = 'Chave Principal'): Promise<{ success: boolean; apiKey?: SubresellerApiKey; fullKey?: string; chave_api?: string; key?: string; token?: string; message?: string }> {
    const map = readLocal<Record<string, SubresellerApiKey[]>>(API_KEYS_KEY, {});
    const fullKey = `ssm_live_${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
    const item: SubresellerApiKey = {
      id: `key_${Date.now()}`,
      name,
      key: fullKey,
      created_at: new Date().toISOString(),
      status: 'active',
    };
    map[username] = [item, ...(map[username] || [])];
    localStorage.setItem(API_KEYS_KEY, JSON.stringify(map));
    return { success: true, apiKey: item, fullKey, chave_api: fullKey, key: fullKey, token: fullKey };
  },

  async revokeSubresellerApiKey(keyId: string): Promise<{ success: boolean }> {
    const map = readLocal<Record<string, SubresellerApiKey[]>>(API_KEYS_KEY, {});
    for (const k of Object.keys(map)) {
      map[k] = map[k].filter(item => item.id !== keyId);
    }
    localStorage.setItem(API_KEYS_KEY, JSON.stringify(map));
    return { success: true };
  },

  async getTickets(): Promise<any[]> {
    return readLocal<any[]>(TICKETS_KEY, []);
  },

  async checkTicketContent(title: string, _type: string): Promise<{ success: boolean; exists: boolean; item?: any }> {
    return { success: true, exists: false, item: { title } };
  },

  async createTicket(params: any): Promise<{ success: boolean; ticket?: any; alreadyAvailable?: boolean; item?: any; message?: string }> {
    const list = readLocal<any[]>(TICKETS_KEY, []);
    const ticket = {
      id: `tkt_${Date.now()}`,
      ...params,
      status: 'open',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const next = [ticket, ...list];
    localStorage.setItem(TICKETS_KEY, JSON.stringify(next));
    return { success: true, ticket, message: 'Ticket aberto com sucesso!' };
  },

  async updateTicket(id: string, params: { status?: string; adminReply?: string }): Promise<{ success: boolean; ticket?: any; message?: string }> {
    const list = readLocal<any[]>(TICKETS_KEY, []);
    let updated: any = null;
    const next = list.map(t => {
      if (String(t.id) === String(id)) {
        updated = {
          ...t,
          status: params.status || t.status,
          admin_reply: params.adminReply !== undefined ? params.adminReply : t.admin_reply,
          adminReply: params.adminReply !== undefined ? params.adminReply : t.adminReply,
          updated_at: new Date().toISOString(),
        };
        return updated;
      }
      return t;
    });
    localStorage.setItem(TICKETS_KEY, JSON.stringify(next));
    return { success: true, ticket: updated, message: 'Ticket atualizado com sucesso!' };
  },

  async deleteTicket(id: string): Promise<{ success: boolean; message?: string }> {
    const list = readLocal<any[]>(TICKETS_KEY, []);
    localStorage.setItem(TICKETS_KEY, JSON.stringify(list.filter(t => String(t.id) !== String(id))));
    return { success: true, message: 'Ticket removido.' };
  },

  async getAnnouncements(): Promise<any[]> {
    try {
      const res = await fetch('/p/painel-pro/site-config.json', { cache: 'no-store' });
      if (res.ok) {
        const cfg = await res.json();
        const remoteList = cfg?.settings?.announcements;
        if (Array.isArray(remoteList)) {
          localStorage.setItem(ANNOUNCE_KEY, JSON.stringify(remoteList));
          return remoteList;
        }
      }
    } catch {}
    return readLocal<any[]>(ANNOUNCE_KEY, []);
  },

  async createAnnouncement(params: { title: string; body: string; type: string; pinned?: boolean; author?: string }): Promise<{ success: boolean; announcement?: any; announcements?: any[] }> {
    const current = await this.getAnnouncements();
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const item = {
      id: `ann_${Date.now()}`,
      title: params.title,
      body: params.body,
      type: params.type || 'info',
      pinned: Boolean(params.pinned),
      author: params.author || 'Admin',
      created_at: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    };
    const nextList = [item, ...current];
    localStorage.setItem(ANNOUNCE_KEY, JSON.stringify(nextList));
    try {
      await ssmediaService.request('/api/v1/runtime-plugins/painel-pro', {
        method: 'PATCH',
        body: JSON.stringify({
          settings: { announcements: nextList },
        }),
      });
    } catch {}
    return { success: true, announcement: item, announcements: nextList };
  },

  async deleteAnnouncement(id: string): Promise<{ success: boolean; announcements?: any[] }> {
    const current = await this.getAnnouncements();
    const nextList = current.filter((a: any) => String(a.id) !== String(id));
    localStorage.setItem(ANNOUNCE_KEY, JSON.stringify(nextList));
    try {
      await ssmediaService.request('/api/v1/runtime-plugins/painel-pro', {
        method: 'PATCH',
        body: JSON.stringify({
          settings: { announcements: nextList },
        }),
      });
    } catch {}
    return { success: true, announcements: nextList };
  },

  async getAccount(): Promise<any> {
    const me = await ssmediaService.me().catch(() => null);
    const meta = readLocal<Record<string, any>>(ACCOUNT_META_KEY, {});
    return {
      success: true,
      account: {
        username: me?.username || me?.email || 'Andre2056',
        name: meta.name || me?.display_name || me?.username || 'Andre2056',
        email: meta.email || me?.email || '',
        whatsapp: meta.whatsapp || '',
        pix_key: meta.pix_key || '',
        pixKey: meta.pix_key || '',
      },
    };
  },

  async updateAccount(params: Record<string, any>): Promise<{ success: boolean; message?: string }> {
    const meta = readLocal<Record<string, any>>(ACCOUNT_META_KEY, {});
    localStorage.setItem(ACCOUNT_META_KEY, JSON.stringify({ ...meta, ...params }));
    return { success: true, message: 'Dados da conta atualizados com sucesso!' };
  },
};
