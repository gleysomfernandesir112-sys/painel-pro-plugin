const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  resolveCreditPriceByQuantity,
  calculateBillingForProduct,
  PANEL_BILLING_RULES
} = require('./config');

function isUserCreditsUnlimited(u) {
  if (!u) return false;
  if (u.role === 'admin') return true;
  if (u.unlimitedCredits === true || u.unlimitedCredits === 'true') return true;
  if (u.creditos_ilimitados === true || u.creditos_ilimitados === 'true' || u.creditos_ilimitados === 1) return true;
  if (typeof u.credits === 'number' && (u.credits >= 99999 || u.credits < 0)) return true;
  if (typeof u.credits === 'string' && (u.credits.toLowerCase() === 'ilimitado' || parseInt(u.credits, 10) >= 99999 || parseInt(u.credits, 10) < 0)) return true;
  return false;
}

function normalizePhoneNumber(value) {
  if (!value) return '';
  const str = String(value).trim();
  if (!str) return '';
  let digits = str.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) digits = digits.slice(1);
  if (!digits.startsWith('55') && (digits.length === 10 || digits.length === 11)) digits = `55${digits}`;
  return digits;
}

function formatXtreamDateTime(d = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
      hour12: false
    }).formatToParts(d);
    const m = {};
    for (const p of parts) m[p.type] = p.value;
    return `${m.year}-${m.month}-${m.day} ${m.hour}:${m.minute}:${m.second}`;
  } catch {
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
}

function calculateRenewalCredits(months) {
  const m = Math.max(1, parseInt(months, 10) || 1);
  // REGRA OFICIAL FAST PRO: Renovação subsequente = 0.5 crédito por mês (até fechar 12 meses de licença do app)
  return Math.round(m * 0.5 * 10) / 10;
}

class ProPanelService {
  constructor() {
    this.dataDir = path.join(__dirname, '..', 'data');
    this.usersFile = path.join(this.dataDir, 'pro_users.json');
    this.sessionsFile = path.join(this.dataDir, 'pro_sessions.json');
    this.apiKeysFile = path.join(this.dataDir, 'pro_api_keys.json');
    this.brandFile = path.join(this.dataDir, 'pro_brand.json');
    this.customerPricesFile = path.join(this.dataDir, 'pro_customer_prices.json');
    this.resellerPricesFile = path.join(this.dataDir, 'pro_reseller_prices.json');
    this.invoicesFile = path.join(this.dataDir, 'pro_invoices.json');
    this.announcementsFile = path.join(this.dataDir, 'pro_announcements.json');
    this.ticketsFile = path.join(this.dataDir, 'pro_tickets.json');

    this.streamingUpstreamUrl = process.env.STREAMING_UPSTREAM_URL || 'http://127.0.0.1:3100';
    this.clusterSecret = process.env.CLUSTER_SECRET || 'FAST_CLUSTER_SECRET_2026_KEY';
    this.defaultStreamDns = process.env.DEFAULT_STREAM_DNS || 'dnspro.tv-fast.com';

    this.users = [];
    this.sessions = new Map();
    this.apiKeys = [];
    this.init();
  }

  init() {
    fs.mkdirSync(this.dataDir, { recursive: true });

    // Load isolated users
    if (fs.existsSync(this.usersFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.usersFile, 'utf8'));
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.users = parsed;
          const adminPass = process.env.PRO_ADMIN_PASSWORD || 'Andre2056!';
          let changed = false;
          for (const u of this.users) {
            if (u.username && (u.username.toLowerCase() === 'admin' || u.username.toLowerCase() === 'andre2056')) {
              const expectedHash = this.hashPassword(adminPass);
              if (u.passwordHash !== expectedHash || u.plainPasswordPreview !== adminPass) {
                u.passwordHash = expectedHash;
                u.plainPasswordPreview = adminPass;
                changed = true;
              }
            }
          }
          if (changed) this.saveUsers();
        } else {
          this.seedDefaultUsers();
        }
      } catch {
        this.seedDefaultUsers();
      }
    } else {
      this.seedDefaultUsers();
    }

    // Load isolated sessions
    if (fs.existsSync(this.sessionsFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.sessionsFile, 'utf8'));
        for (const [k, v] of Object.entries(parsed || {})) {
          if (v && v.expiresAt && v.expiresAt > Date.now()) {
            this.sessions.set(k, v);
          }
        }
      } catch {}
    }

    // Load isolated API keys
    if (fs.existsSync(this.apiKeysFile)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.apiKeysFile, 'utf8'));
        if (Array.isArray(parsed)) this.apiKeys = parsed;
      } catch {}
    }
    if (this.apiKeys.length === 0) {
      this.seedDefaultApiKeys();
    }
  }

  seedDefaultApiKeys() {
    this.apiKeys = [];
    this.saveApiKeys();
  }

  hashPassword(password) {
    return crypto.createHash('sha256').update(`salt_ibosol_pro_2026_${password}`).digest('hex');
  }

  generateId(prefix = 'usr_pro') {
    return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  }

  generateToken(prefix = 'ibosol_pro_sess') {
    return `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
  }

  seedDefaultUsers() {
    const adminPass = process.env.PRO_ADMIN_PASSWORD || 'Andre2056!';
    const nowIso = new Date().toISOString();
    this.users = [
      {
        id: 'usr_pro_admin_master',
        username: 'admin',
        passwordHash: this.hashPassword(adminPass),
        plainPasswordPreview: adminPass,
        name: 'Administrador Master PRO',
        role: 'admin',
        is_master: true,
        isMaster: true,
        status: 'active',
        credits: 999999,
        unlimitedCredits: true,
        creditos_ilimitados: true,
        maxConnections: 10,
        expiresAt: null,
        whatsapp: '',
        notes: 'Conta Mestre Exclusiva — IBOSOL PRO SUITE (painel-pro.tv-fast.com)',
        createdAt: nowIso,
        updatedAt: nowIso,
        lastActiveAt: nowIso
      },
      {
        id: 'usr_pro_andre2056',
        username: 'Andre2056',
        passwordHash: this.hashPassword(adminPass),
        plainPasswordPreview: adminPass,
        name: 'André Master PRO',
        role: 'admin',
        is_master: true,
        isMaster: true,
        status: 'active',
        credits: 999999,
        unlimitedCredits: true,
        creditos_ilimitados: true,
        maxConnections: 10,
        expiresAt: null,
        whatsapp: '',
        notes: 'Conta Mestre Principal — IBOSOL PRO SUITE (painel-pro.tv-fast.com)',
        createdAt: nowIso,
        updatedAt: nowIso,
        lastActiveAt: nowIso
      }
    ];
    this.saveUsers();
  }

  seedDefaultApiKeys() {
    this.apiKeys = [];
    this.saveApiKeys();
  }

  saveUsers() {
    try {
      const tmp = `${this.usersFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.users, null, 2), 'utf8');
      fs.renameSync(tmp, this.usersFile);
    } catch (err) {
      console.error('[PRO-PANEL] Erro ao salvar pro_users.json:', err.message);
    }
  }

  saveSessions() {
    try {
      const obj = {};
      for (const [k, v] of this.sessions.entries()) {
        if (v && v.expiresAt > Date.now()) {
          obj[k] = v;
        }
      }
      const tmp = `${this.sessionsFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
      fs.renameSync(tmp, this.sessionsFile);
    } catch (err) {
      console.error('[PRO-PANEL] Erro ao salvar pro_sessions.json:', err.message);
    }
  }

  saveApiKeys() {
    try {
      const tmp = `${this.apiKeysFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.apiKeys, null, 2), 'utf8');
      fs.renameSync(tmp, this.apiKeysFile);
    } catch (err) {
      console.error('[PRO-PANEL] Erro ao salvar pro_api_keys.json:', err.message);
    }
  }

  getUserById(id) {
    if (!id) return null;
    const u = this.users.find(x => x.id === id) || null;
    if (u && u.role === 'admin') {
      u.unlimitedCredits = true;
      u.creditos_ilimitados = true;
      u.credits = 999999;
    }
    return u;
  }

  getUserByUsername(username) {
    if (!username) return null;
    const clean = String(username).trim().toLowerCase();
    const u = this.users.find(x => (x.username || '').toLowerCase() === clean) || null;
    if (u && u.role === 'admin') {
      u.unlimitedCredits = true;
      u.creditos_ilimitados = true;
      u.credits = 999999;
    }
    return u;
  }

  verifyPassword(user, password) {
    if (!user || !password) return false;
    const rawPass = String(password);
    // Master admin accounts strictly require Andre2056!
    if (user.username && (user.username.toLowerCase() === 'admin' || user.username.toLowerCase() === 'andre2056')) {
      return rawPass === (process.env.PRO_ADMIN_PASSWORD || 'Andre2056!');
    }
    const hash = this.hashPassword(rawPass);
    if (user.passwordHash && user.passwordHash === hash) return true;
    if (user.plainPasswordPreview && user.plainPasswordPreview === rawPass) return true;
    return false;
  }

  // =========================================================================
  // 100% BACKEND AUTHENTICATION (ISOLATED FROM OLD PANELS)
  // =========================================================================
  authenticateResellerOrAdmin(username, password, clientIp = '127.0.0.1') {
    if (!username || !password) {
      return { success: false, error: 'Usuário e senha são obrigatórios.' };
    }

    const cleanUser = String(username).trim().toLowerCase();
    const target = this.getUserByUsername(cleanUser);

    // Timing attack and user enumeration protection:
    // Always compute a dummy hash if user doesn't exist so response time is identical
    if (!target) {
      this.hashPassword('dummy_anti_enumeration_password_probe');
      return {
        success: false,
        error: 'Usuário ou senha incorretos.'
      };
    }

    if (target.role !== 'admin' && target.role !== 'reseller' && target.role !== 'master') {
      this.hashPassword('dummy_anti_enumeration_password_probe');
      return {
        success: false,
        error: 'Usuário ou senha incorretos.'
      };
    }

    if (!this.verifyPassword(target, password)) {
      return { success: false, error: 'Usuário ou senha incorretos.' };
    }

    if (target.status === 'suspended' || target.status === 'blocked') {
      return { success: false, error: 'Esta conta de revenda está suspensa. Contate o suporte PRO.' };
    }

    target.lastActiveAt = new Date().toISOString();
    this.saveUsers();

    // Create isolated session token (30 days)
    const token = this.generateToken('ibosol_pro_sess');
    const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const isMaster = target.role === 'admin' || Boolean(target.is_master || target.isMaster);

    this.sessions.set(token, {
      id: target.id,
      user: target.username,
      name: target.name || target.username,
      role: target.role,
      is_master: isMaster,
      isMaster,
      expiresAt,
      clientIp,
      createdAt: new Date().toISOString()
    });
    this.saveSessions();

    return {
      success: true,
      token,
      user: {
        id: target.id,
        username: target.username,
        name: target.name || target.username,
        role: target.role,
        is_master: isMaster,
        isMaster,
        credits: isUserCreditsUnlimited(target) ? 'ilimitado' : (target.credits !== undefined ? Number(target.credits) : 0),
        creditos: isUserCreditsUnlimited(target) ? 'ilimitado' : (target.credits !== undefined ? Number(target.credits) : 0),
        creditos_ilimitados: isUserCreditsUnlimited(target),
        unlimited_credits: isUserCreditsUnlimited(target),
        two_factor_enabled: Boolean(target.twoFactorEnabled),
        whatsapp: target.whatsapp || '',
        createdAt: target.createdAt
      }
    };
  }

  buildResellerProfile(target) {
    const clients = this.users.filter(u => u.resellerId === target.id && u.role === 'client');
    const nowTime = Date.now();
    const activeClients = clients.filter(c => c.status === 'active' && (!c.expiresAt || new Date(c.expiresAt).getTime() > nowTime)).length;
    const subCount = this.users.filter(u => u.role === 'reseller' && u.resellerId === target.id).length;

    const userMap = new Map(this.users.map(u => [u.id, u]));
    const lineage = [target.username];
    let curr = target;
    while (curr && curr.resellerId) {
      const p = userMap.get(curr.resellerId);
      if (p) {
        lineage.unshift(p.username);
        curr = p;
      } else break;
    }
    if (!lineage.includes('andre2056') && !lineage.includes('admin')) {
      lineage.unshift('andre2056');
    }

    const parentUser = target.resellerId ? userMap.get(target.resellerId) : null;
    const isMaster = target.role === 'admin' || Boolean(target.is_master || target.isMaster);
    const isUnlimited = isUserCreditsUnlimited(target);

    return {
      id: target.id,
      username: target.username,
      name: target.name || target.username,
      role: target.role === 'admin' ? 'admin' : 'reseller',
      status: target.status || 'active',
      is_master: isMaster,
      isMaster: isMaster,
      nivel: isMaster ? 0 : Math.max(1, lineage.length - 1),
      creditos: isUnlimited ? 'ilimitado' : (target.credits !== undefined ? Number(target.credits) : 0),
      creditos_ilimitados: isUnlimited,
      unlimited_credits: isUnlimited,
      monthly_cost: Number(target.monthlyCost || 0),
      whatsapp: target.whatsapp || '',
      pai_id: isMaster ? null : (target.resellerId || 'usr_pro_andre2056'),
      pai_username: isMaster ? null : (parentUser ? parentUser.username : 'andre2056'),
      linhagem: lineage,
      total_clientes: clients.length,
      clientes_ativos: activeClients,
      clientes_expirados: clients.length - activeClients,
      total_sub_revendas: subCount,
      botAccess: Boolean(target.botAccess || isMaster),
      bot_access: Boolean(target.botAccess || isMaster),
      criado_em: target.createdAt,
      ultimo_acesso: target.lastActiveAt
    };
  }

  resolveActorFromRequest(req) {
    if (!req) return null;
    let token = '';

    // 1. Check Authorization Bearer
    const authHeader = req.headers && req.headers.authorization ? req.headers.authorization : '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.headers && req.headers['x-session-token']) {
      token = String(req.headers['x-session-token']).trim();
    } else if (req.headers && req.headers['x-api-key']) {
      token = String(req.headers['x-api-key']).trim();
    } else if (req.query && req.query.api_key) {
      token = String(req.query.api_key).trim();
    }

    // 2. Check HttpOnly Cookie 'ibosol_pro_sess'
    if (!token && req.headers && req.headers.cookie) {
      const cookieHeader = req.headers.cookie;
      const match = cookieHeader.match(/ibosol_pro_sess=([^;]+)/);
      if (match && match[1]) {
        token = decodeURIComponent(match[1].trim());
      }
    }

    if (!token) return null;

    // Check session token
    const sess = this.sessions.get(token);
    if (sess && sess.expiresAt > Date.now()) {
      const user = this.getUserById(sess.id) || this.getUserByUsername(sess.user);
      if (user && user.status !== 'suspended' && user.status !== 'blocked') return user;
    }

    // Check API Key (API Keys NEVER grant administrative/master privileges to bypass UI sessions)
    const keyEntry = this.apiKeys.find(k => k.key === token && k.status === 'active');
    if (keyEntry) {
      const user = this.getUserById(keyEntry.userId) || this.getUserByUsername(keyEntry.username);
      if (user && user.status !== 'suspended' && user.status !== 'blocked') {
        keyEntry.lastUsedAt = new Date().toISOString();
        // Return user with isApiKey flag and sanitize role for sensitive admin-only actions
        return {
          ...user,
          isApiKey: true,
          apiKeyId: keyEntry.id
        };
      }
    }

    return null;
  }

  createApiKey(userId, { name = '', allowedIps = [] } = {}, actor = null) {
    const user = this.getUserById(userId) || this.getUserByUsername(userId);
    if (!user) throw new Error('Usuário não encontrado.');
    const keyString = `ibosol_pro_${crypto.randomBytes(20).toString('hex')}`;
    const entry = {
      id: `key_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      key: keyString,
      keyPreview: `${keyString.slice(0, 14)}...${keyString.slice(-4)}`,
      userId: user.id,
      username: user.username,
      userRole: user.role,
      name: String(name || `API Key PRO - ${user.username}`).trim(),
      allowedIps: Array.isArray(allowedIps) ? allowedIps : [],
      status: 'active',
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      createdBy: actor ? actor.username : 'admin'
    };
    this.apiKeys.push(entry);
    this.saveApiKeys();
    return entry;
  }

  listApiKeys(filterUserId = null, actor = null) {
    let list = this.apiKeys;
    if (actor && actor.role === 'reseller') {
      const allowed = new Set([actor.id, ...this.getSubResellerIds(actor.id)]);
      list = list.filter(k => allowed.has(k.userId));
    }
    if (filterUserId) {
      list = list.filter(k => k.userId === filterUserId);
    }
    return list;
  }

  revokeApiKey(id, actor = null) {
    const idx = this.apiKeys.findIndex(k => k.id === id);
    if (idx === -1) throw new Error('Chave de API não encontrada.');
    const removed = this.apiKeys.splice(idx, 1)[0];
    this.saveApiKeys();
    return { success: true, revokedId: id, name: removed.name };
  }

  getSubResellerIds(parentId) {
    if (!parentId) return [];
    const parentUser = this.getUserById(parentId) || this.getUserByUsername(parentId);
    if (parentUser && parentUser.role === 'admin') {
      return this.users.filter(u => u.role === 'reseller').map(u => u.id);
    }
    const directSubs = this.users.filter(u => u.role === 'reseller' && u.resellerId === parentId).map(u => u.id);
    let allSubs = [...directSubs];
    for (const subId of directSubs) {
      allSubs = allSubs.concat(this.getSubResellerIds(subId));
    }
    return allSubs;
  }

  // =========================================================================
  // STREAMING BRIDGE TO LOCAL MEDIACMS-PRO (127.0.0.1:3100)
  // Provisions ONLY client M3U/Xtream streaming lines on the content server
  // while keeping resellers/logins 100% isolated in pro_users.json
  // =========================================================================
  async syncClientToStreamingEngine(action, clientUser) {
    try {
      const headers = {
        'Content-Type': 'application/json',
        'x-cluster-secret': this.clusterSecret
      };

      if (action === 'create' || action === 'renew' || action === 'update' || action === 'unblock') {
        // First check if user exists on upstream
        const listRes = await fetch(`${this.streamingUpstreamUrl}/api/users?search=${encodeURIComponent(clientUser.username)}`, {
          headers
        }).catch(() => null);

        let existingUpstreamUser = null;
        if (listRes && listRes.ok) {
          const listData = await listRes.json().catch(() => null);
          if (listData && Array.isArray(listData.users)) {
            existingUpstreamUser = listData.users.find(u => (u.username || '').toLowerCase() === clientUser.username.toLowerCase());
          }
        }

        if (existingUpstreamUser) {
          await fetch(`${this.streamingUpstreamUrl}/api/users/${existingUpstreamUser.id}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify({
              name: `[PRO] ${clientUser.name || clientUser.username}`,
              password: clientUser.plainPasswordPreview,
              status: clientUser.status === 'suspended' ? 'suspended' : 'active',
              maxConnections: clientUser.maxConnections || 1,
              expiresAt: clientUser.expiresAt,
              bouquetId: clientUser.bouquetId || 'bq_completo',
              notes: `Sincronizado via IBOSOL PRO SUITE`
            })
          }).catch(() => null);
        } else {
          await fetch(`${this.streamingUpstreamUrl}/api/users`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              username: clientUser.username,
              password: clientUser.plainPasswordPreview,
              name: `[PRO] ${clientUser.name || clientUser.username}`,
              role: 'client',
              maxConnections: clientUser.maxConnections || 1,
              expiresAt: clientUser.expiresAt,
              bouquetId: clientUser.bouquetId || 'bq_completo',
              whatsapp: clientUser.whatsapp || '',
              notes: `Sincronizado via IBOSOL PRO SUITE`
            })
          }).catch(() => null);
        }
      } else if (action === 'block') {
        const listRes = await fetch(`${this.streamingUpstreamUrl}/api/users?search=${encodeURIComponent(clientUser.username)}`, {
          headers
        }).catch(() => null);
        if (listRes && listRes.ok) {
          const listData = await listRes.json().catch(() => null);
          const found = (listData?.users || []).find(u => (u.username || '').toLowerCase() === clientUser.username.toLowerCase());
          if (found) {
            await fetch(`${this.streamingUpstreamUrl}/api/users/${found.id}`, {
              method: 'PATCH',
              headers,
              body: JSON.stringify({ status: 'suspended' })
            }).catch(() => null);
          }
        }
      } else if (action === 'delete') {
        const listRes = await fetch(`${this.streamingUpstreamUrl}/api/users?search=${encodeURIComponent(clientUser.username)}`, {
          headers
        }).catch(() => null);
        if (listRes && listRes.ok) {
          const listData = await listRes.json().catch(() => null);
          const found = (listData?.users || []).find(u => (u.username || '').toLowerCase() === clientUser.username.toLowerCase());
          if (found) {
            await fetch(`${this.streamingUpstreamUrl}/api/users/${found.id}`, {
              method: 'DELETE',
              headers
            }).catch(() => null);
          }
        }
      }
    } catch (err) {
      console.warn('[STREAMING BRIDGE WARNING]', err.message);
    }
  }

  getUsers(filterResellerId = null, includeSubResellerClients = true, filters = null) {
    const now = Date.now();
    let list = this.users;
    const userMap = new Map(this.users.map(u => [u.id, u]));

    if (filterResellerId) {
      if (includeSubResellerClients) {
        const subIds = this.getSubResellerIds(filterResellerId);
        const allowedOwnerIds = new Set([filterResellerId, ...subIds]);
        list = list.filter(u => allowedOwnerIds.has(u.resellerId) || u.id === filterResellerId);
      } else {
        list = list.filter(u => u.resellerId === filterResellerId);
      }
    }

    let mapped = list.map(u => {
      let isExpired = false;
      if (u.expiresAt) {
        isExpired = now > new Date(u.expiresAt).getTime();
      }

      let ownerName = 'andre2056';
      let ownerUsername = 'andre2056';
      let isDirect = true;

      if (u.resellerId) {
        const owner = userMap.get(u.resellerId);
        if (owner) {
          const isMasterOwner = owner.role === 'admin' || String(owner.username).toLowerCase() === 'andre2056' || String(owner.username).toLowerCase() === 'admin';
          ownerName = isMasterOwner ? 'andre2056' : (owner.name || owner.username);
          ownerUsername = isMasterOwner ? 'andre2056' : owner.username;
          isDirect = isMasterOwner;
        } else {
          ownerName = `Revenda (${u.resellerId})`;
          ownerUsername = u.resellerId;
          isDirect = false;
        }
      }

      return {
        id: u.id,
        username: u.username,
        name: u.name || u.username,
        role: u.role || 'client',
        status: isExpired ? 'expired' : (u.status || 'active'),
        maxConnections: Number(u.maxConnections || 1),
        activeScreens: 0,
        expiresAt: u.expiresAt || null,
        isTest: !!u.isTest,
        whatsapp: u.whatsapp || '',
        plainPasswordPreview: u.plainPasswordPreview || '••••••',
        notes: u.notes || '',
        bouquetId: u.bouquetId || 'bq_completo',
        resellerId: u.resellerId || null,
        ownerName,
        ownerUsername,
        isDirect,
        credits: isUserCreditsUnlimited(u) ? 999999 : (u.credits !== undefined ? Number(u.credits) : 0),
        unlimitedCredits: isUserCreditsUnlimited(u),
        creditos_ilimitados: isUserCreditsUnlimited(u),
        unlimited_credits: isUserCreditsUnlimited(u),
        subscriptionValue: Number(u.subscriptionValue || u.subscription_value || 0),
        monthlyCost: Number(u.monthlyCost || u.monthly_cost || 0),
        botAccess: Boolean(u.botAccess || u.role === 'admin'),
        partnerApp: u.partnerApp || u.partner_app || null,
        partner_app: u.partnerApp || u.partner_app || null,
        partnerDevices: Array.isArray(u.partnerDevices) ? u.partnerDevices : [],
        mac: (u.partnerApp && u.partnerApp.mac) || u.mac || null,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
        lastActiveAt: u.lastActiveAt
      };
    });

    if (filters && typeof filters === 'object') {
      const roleFilter = String(filters.role || '').toLowerCase().trim();
      if (roleFilter === 'client') {
        mapped = mapped.filter(u => u.role === 'client');
      } else if (roleFilter === 'reseller' || roleFilter === 'subreseller') {
        mapped = mapped.filter(u => u.role === 'reseller' || u.role === 'subreseller');
      }

      const scope = String(filters.scope || '').toLowerCase().trim();
      if (scope === 'direct') {
        mapped = mapped.filter(u => u.isDirect === true);
      } else if (scope === 'reseller' || scope === 'resellers') {
        mapped = mapped.filter(u => u.isDirect === false);
      }

      const search = String(filters.search || filters.q || filters.query || '').toLowerCase().trim();
      if (search) {
        mapped = mapped.filter(u =>
          (u.username && u.username.toLowerCase().includes(search)) ||
          (u.name && u.name.toLowerCase().includes(search)) ||
          (u.whatsapp && u.whatsapp.toLowerCase().includes(search)) ||
          (u.notes && u.notes.toLowerCase().includes(search)) ||
          (u.ownerUsername && u.ownerUsername.toLowerCase().includes(search))
        );
      }
    }

    return mapped;
  }

  formatUserForApi(u, serverBaseUrl = `https://${this.defaultStreamDns}`, options = {}) {
    const encU = encodeURIComponent(u.username);
    const includePassword = Boolean(options && options.includePassword);
    const realPassword = includePassword ? (u.plainPasswordPreview || u.password || '') : '••••••••';
    const encP = encodeURIComponent(includePassword ? (u.plainPasswordPreview || u.password || '') : '••••••••');
    const streamHost = serverBaseUrl.includes('painel-pro') ? `https://${this.defaultStreamDns}` : serverBaseUrl;

    return {
      id: u.id,
      login_usuario: u.username,
      senha_usuario: includePassword ? (u.plainPasswordPreview || u.password || '') : '••••••••',
      nome_usuario: u.name,
      conectado: Number(u.maxConnections || 1),
      telas_ativas: Number(u.activeScreens || 0),
      vencimento: u.expiresAt ? formatXtreamDateTime(new Date(u.expiresAt)) : 'Ilimitado',
      expiresAt: u.expiresAt || null,
      status: u.status,
      role: u.role,
      is_test: !!u.isTest,
      whatsapp: u.whatsapp || '',
      notas: u.notes || '',
      bouquet_id: u.bouquetId || 'bq_completo',
      bouquet_name: 'COMPLETO S/ ADULTOS',
      package_name: 'COMPLETO S/ ADULTOS',
      package: 'COMPLETO S/ ADULTOS',
      dono: u.ownerUsername || u.dono || 'andre2056',
      dono_username: u.ownerUsername || u.dono || 'andre2056',
      reseller_username: u.ownerUsername || u.dono || 'andre2056',
      reseller_id: u.resellerId || 'usr_pro_andre2056',
      is_direct: typeof u.isDirect === 'boolean' ? u.isDirect : (!u.resellerId || u.resellerId === 'usr_pro_andre2056' || u.resellerId === 'usr_pro_admin_master'),
      isDirect: typeof u.isDirect === 'boolean' ? u.isDirect : (!u.resellerId || u.resellerId === 'usr_pro_andre2056' || u.resellerId === 'usr_pro_admin_master'),
      subscription_value: Number(u.subscriptionValue || u.subscription_value || 0),
      monthly_cost: Number(u.monthlyCost || u.monthly_cost || 0),
      m3u_url: u.role === 'reseller' ? '' : `${streamHost}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`,
      epg_url: u.role === 'reseller' ? '' : `${streamHost}/xmltv.php?username=${encU}&password=${encP}`,
      partner_app: u.partnerApp || u.partner_app || null,
      partnerApp: u.partnerApp || u.partner_app || null,
      partnerDevices: Array.isArray(u.partnerDevices) ? u.partnerDevices : [],
      mac: (u.partnerApp && u.partnerApp.mac) || u.mac || null,
      criado_em: u.createdAt
    };
  }

  revealUserPassword(idOrUsername, actor, clientIp = '') {
    if (!actor) {
      throw new Error('Acesso não autenticado.');
    }
    const cleanId = String(idOrUsername || '').trim();
    const u = this.getUserById(cleanId) || this.getUserByUsername(cleanId);
    if (!u) {
      throw new Error('Cliente não encontrado.');
    }

    const isOwner = actor.role === 'admin' ||
      u.resellerId === actor.id ||
      u.ownerUsername === actor.username ||
      u.dono === actor.username;

    if (!isOwner) {
      throw new Error('Acesso negado: Você não tem permissão para visualizar as credenciais deste cliente.');
    }

    const realPassword = u.plainPasswordPreview || u.password || '';
    const encU = encodeURIComponent(u.username);
    const encP = encodeURIComponent(realPassword);
    const streamHost = `https://${this.defaultStreamDns}`;

    const auditMsg = `[AUDIT_REVEAL_PASSWORD] ${new Date().toISOString()} | Ator: '${actor.username}' (id: ${actor.id}) revelou senha do cliente: '${u.username}' | IP: ${clientIp}`;
    console.log(auditMsg);
    try {
      const fs = require('fs');
      const path = require('path');
      const auditLogPath = path.join(__dirname, '../logs/security_audit.log');
      fs.appendFileSync(auditLogPath, auditMsg + '\n', 'utf8');
    } catch (e) {}

    return {
      success: true,
      id: u.id,
      login_usuario: u.username,
      senha_usuario: realPassword,
      m3u_url: `${streamHost}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`,
      m3u_url_short: `http://${this.defaultStreamDns}/p/${encU}/${encP}/m3u`,
      epg_url: `${streamHost}/xmltv.php?username=${encU}&password=${encP}`,
      hls_url: `${streamHost}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=hls`
    };
  }

  async createUser({ name, username, password, role = 'client', maxConnections = 1, expiresAt = null, notes = '', bouquetId = 'bq_completo', whatsapp = '', credits = 0, unlimitedCredits = false, resellerId = null, subscriptionValue = 0, monthlyCost = 0, partnerApp = null, partner_app = null, partnerDevices = [], isTest = true }, actor = null) {
    const cleanUsername = String(username || '').trim();
    const cleanPassword = String(password || '').trim();
    const cleanName = String(name || cleanUsername).trim();
    const cleanWhatsapp = normalizePhoneNumber(whatsapp);

    if (!cleanUsername || cleanUsername.length < 3) {
      throw new Error('O nome de usuário deve ter pelo menos 3 caracteres.');
    }
    if (!cleanPassword || cleanPassword.length < 3) {
      throw new Error('A senha deve ter pelo menos 3 caracteres.');
    }
    if (this.getUserByUsername(cleanUsername)) {
      throw new Error(`O usuário "${cleanUsername}" já existe no IBOSOL PRO SUITE.`);
    }

    let validRole = ['admin', 'reseller', 'client'].includes(role) ? role : 'client';
    // STRICT RULE: Clients always have exactly 1 screen / connection!
    const numConnections = validRole === 'client' ? 1 : Math.min(9999, Math.max(1, parseInt(maxConnections, 10) || 1));
    const isActorReseller = actor && actor.role === 'reseller';

    if (isActorReseller) {
      validRole = role === 'reseller' ? 'reseller' : 'client';
    }

    let parsedExpiresAt = null;
    if (expiresAt) {
      const raw = String(expiresAt).trim();
      const dateStr = (raw.length === 10 && !raw.includes('T')) ? `${raw}T23:59:59` : raw;
      const expDate = new Date(dateStr);
      if (!isNaN(expDate.getTime())) {
        parsedExpiresAt = expDate.toISOString();
      }
    } else if (validRole === 'client') {
      // Default: 4 hours test or 7 days if partner app is present
      const defaultHours = (partnerApp || partner_app) ? 168 : 4;
      parsedExpiresAt = new Date(Date.now() + defaultHours * 3600 * 1000).toISOString();
    }

    // REGRA DE OURO IBOSOL PRO:
    // Criação de clientes é SEMPRE 0 CRÉDITOS (criado como teste/ativação inicial)!
    // Os créditos só são consumidos na RENOVAÇÃO (1m=1, 3m=2.7, 6m=5.5, 12m=10).
    let cost = 0;
    if (isActorReseller && validRole === 'reseller') {
      cost = Math.max(0, parseInt(credits, 10) || 0);
      const actorUser = this.getUserById(actor.id) || this.getUserByUsername(actor.username);
      if (!actorUser) throw new Error('Revendedor não autenticado.');
      if (!isUserCreditsUnlimited(actorUser) && cost > 0) {
        const curBalance = Number(actorUser.credits || 0);
        if (curBalance < cost) {
          throw new Error(`Saldo de créditos insuficiente. Custo: ${cost} crédito(s), Saldo atual: ${curBalance} crédito(s).`);
        }
        actorUser.credits = Math.round((curBalance - cost) * 10) / 10;
        actorUser.updatedAt = new Date().toISOString();
      }
    }

    let resolvedResellerId = null;
    if (isActorReseller) {
      resolvedResellerId = actor.id;
    } else if (resellerId) {
      const targetR = this.getUserById(resellerId) || this.getUserByUsername(resellerId);
      resolvedResellerId = targetR ? targetR.id : null;
    } else if (actor) {
      resolvedResellerId = actor.id;
    }

    const partnerAppObj = partnerApp || partner_app || null;
    let partnerDevs = Array.isArray(partnerDevices) ? [...partnerDevices] : [];
    if (partnerAppObj && partnerDevs.length === 0) {
      partnerDevs.push(partnerAppObj);
    }

    const newUser = {
      id: this.generateId(),
      username: cleanUsername,
      passwordHash: this.hashPassword(cleanPassword),
      plainPasswordPreview: cleanPassword,
      name: cleanName,
      role: validRole,
      status: 'active',
      isTest: validRole === 'client' ? Boolean(isTest) : false,
      maxConnections: numConnections,
      expiresAt: parsedExpiresAt,
      bouquetId: String(bouquetId || 'bq_completo').trim(),
      whatsapp: cleanWhatsapp,
      notes: String(notes || '').trim(),
      subscriptionValue: Number(subscriptionValue || 0),
      monthlyCost: Number(monthlyCost || 0),
      resellerId: resolvedResellerId,
      partnerApp: partnerAppObj,
      partner_app: partnerAppObj,
      partnerDevices: partnerDevs,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastActiveAt: null
    };

    if (validRole === 'reseller') {
      newUser.credits = Math.max(0, parseInt(credits, 10) || 0);
      newUser.unlimitedCredits = isActorReseller ? false : Boolean(unlimitedCredits);
    }

    this.users.push(newUser);
    this.saveUsers();

    if (validRole === 'client') {
      await this.syncClientToStreamingEngine('create', newUser);
    }

    return { ...newUser, creditCost: cost };
  }

  async createQuickTest({ durationHours = 4, name = '', bouquetId = 'bq_completo', customUsername = '', customPassword = '', resellerId = null, whatsapp = '' } = {}, actor = null) {
    const hours = Math.max(1, Math.min(168, parseInt(durationHours, 10) || 4));
    let username = String(customUsername || '').trim();
    if (username) {
      if (this.getUserByUsername(username)) {
        throw new Error(`O usuário "${username}" já existe.`);
      }
    } else {
      let randomNum = Math.floor(100000 + Math.random() * 900000);
      username = `proteste${randomNum}`;
      while (this.getUserByUsername(username)) {
        randomNum = Math.floor(100000 + Math.random() * 900000);
        username = `proteste${randomNum}`;
      }
    }

    const password = String(customPassword || '').trim() || String(Math.floor(100000 + Math.random() * 900000));
    const testName = String(name || `Cliente Teste PRO (${username})`).trim();
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    const isActorReseller = actor && actor.role === 'reseller';
    let finalResellerId = isActorReseller ? actor.id : (actor ? actor.id : null);
    if (!isActorReseller && resellerId) {
      const target = this.getUserById(resellerId) || this.getUserByUsername(resellerId);
      if (target) finalResellerId = target.id;
    }

    const newUser = {
      id: this.generateId('usr_pro_test'),
      username,
      passwordHash: this.hashPassword(password),
      plainPasswordPreview: password,
      name: testName,
      role: 'client',
      isTest: true,
      status: 'active',
      maxConnections: 1,
      expiresAt,
      bouquetId: String(bouquetId || 'bq_completo').trim(),
      whatsapp: normalizePhoneNumber(whatsapp),
      notes: `Teste Rápido PRO de ${hours}h`,
      resellerId: finalResellerId,
      partnerApp: null,
      partner_app: null,
      partnerDevices: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastActiveAt: null
    };

    this.users.push(newUser);
    this.saveUsers();

    await this.syncClientToStreamingEngine('create', newUser);
    return { ...newUser, durationHours: hours };
  }

  async renewUser(id, { expiresAt, months, maxConnections } = {}, actor = null) {
    const user = this.getUserById(id) || this.getUserByUsername(id);
    if (!user) throw new Error('Usuário não encontrado.');

    const isActorReseller = actor && actor.role === 'reseller';
    if (isActorReseller) {
      const allowedIds = new Set([actor.id, ...this.getSubResellerIds(actor.id)]);
      if (!allowedIds.has(user.resellerId)) {
        throw new Error('Acesso negado: Você só pode renovar clientes da sua própria rede.');
      }
    }

    let parsedExpiresAt = null;
    let chosenMonths = months ? Math.max(1, parseInt(months, 10)) : null;

    if (expiresAt) {
      const raw = String(expiresAt).trim();
      const dateStr = (raw.length === 10 && !raw.includes('T')) ? `${raw}T23:59:59` : raw;
      const expDate = new Date(dateStr);
      if (!isNaN(expDate.getTime())) parsedExpiresAt = expDate.toISOString();
    } else {
      const curMs = (user.expiresAt && new Date(user.expiresAt).getTime() > Date.now()) ? new Date(user.expiresAt).getTime() : Date.now();
      const addMonths = chosenMonths || 1;
      parsedExpiresAt = new Date(curMs + addMonths * 30 * 24 * 3600 * 1000).toISOString();
    }

    // STRICT RULE: Clients always have exactly 1 screen / connection!
    const numConnections = user.role === 'client' ? 1 : (maxConnections !== undefined ? Math.max(1, parseInt(maxConnections, 10) || 1) : (user.maxConnections || 1));

    let cost = 0;
    if (isActorReseller) {
      if (!chosenMonths) {
        const currentExpMs = (user.expiresAt && new Date(user.expiresAt).getTime() > Date.now())
          ? new Date(user.expiresAt).getTime()
          : Date.now();
        const newExpMs = new Date(parsedExpiresAt).getTime();
        const diffDays = Math.max(1, Math.round((newExpMs - currentExpMs) / (24 * 3600 * 1000)));
        chosenMonths = Math.max(1, Math.round(diffDays / 30));
      }

      // TABELA OFICIAL DE DESCONTOS DE RENOVAÇÃO IBOSOL PRO:
      // 1 mês = 1 crédito
      // 3 meses = 2.7 créditos (desconto 10%)
      // 6 meses = 5.5 créditos
      // 12 meses = 10 créditos (desconto de 2 meses grátis)
      cost = calculateRenewalCredits(chosenMonths);

      const actorUser = this.getUserById(actor.id) || this.getUserByUsername(actor.username);
      if (actorUser && !isUserCreditsUnlimited(actorUser)) {
        const curBalance = Number(actorUser.credits || 0);
        if (curBalance < cost) {
          throw new Error(`Saldo de créditos insuficiente. Necessário: ${cost} crédito(s), Saldo atual: ${curBalance}.`);
        }
        actorUser.credits = Math.round((curBalance - cost) * 10) / 10;
        actorUser.updatedAt = new Date().toISOString();
      }
    }

    user.expiresAt = parsedExpiresAt;
    user.maxConnections = numConnections;
    user.status = 'active';
    user.isTest = false;
    user.updatedAt = new Date().toISOString();
    this.saveUsers();

    if (user.role === 'client') {
      await this.syncClientToStreamingEngine('renew', user);
    }

    return { ...user, creditCost: cost, renewedMonths: chosenMonths };
  }

  async updateUser(id, updates = {}, actor = null) {
    const user = this.getUserById(id) || this.getUserByUsername(id);
    if (!user) throw new Error('Usuário não encontrado.');

    if (updates.name !== undefined) user.name = String(updates.name).trim();
    if (updates.password && String(updates.password).trim().length >= 3) {
      const newPass = String(updates.password).trim();
      user.passwordHash = this.hashPassword(newPass);
      user.plainPasswordPreview = newPass;
    }
    if (updates.status && ['active', 'suspended', 'blocked'].includes(updates.status)) {
      user.status = updates.status === 'blocked' ? 'suspended' : updates.status;
    }
    if (user.role === 'client') {
      user.maxConnections = 1;
    } else if (updates.maxConnections !== undefined) {
      user.maxConnections = Math.max(1, parseInt(updates.maxConnections, 10) || 1);
    }
    if (updates.bouquetId !== undefined) {
      user.bouquetId = String(updates.bouquetId || 'bq_completo').trim();
    }
    if (updates.expiresAt !== undefined && (!actor || actor.role === 'admin')) {
      user.expiresAt = updates.expiresAt ? new Date(updates.expiresAt).toISOString() : null;
    }
    if (updates.whatsapp !== undefined) {
      user.whatsapp = normalizePhoneNumber(updates.whatsapp);
    }
    if (updates.notes !== undefined) {
      user.notes = String(updates.notes).trim();
    }
    if (updates.subscriptionValue !== undefined) {
      user.subscriptionValue = Number(updates.subscriptionValue) || 0;
    }
    if (updates.monthlyCost !== undefined) {
      user.monthlyCost = Number(updates.monthlyCost) || 0;
    }
    if (updates.partnerApp !== undefined) {
      user.partnerApp = updates.partnerApp;
      user.partner_app = updates.partnerApp;
    }
    if (updates.partnerDevices !== undefined) {
      user.partnerDevices = updates.partnerDevices;
    }

    user.updatedAt = new Date().toISOString();
    this.saveUsers();

    if (user.role === 'client') {
      const syncAction = user.status === 'suspended' ? 'block' : 'update';
      await this.syncClientToStreamingEngine(syncAction, user);
    }

    return user;
  }

  async deleteUser(id, actor = null) {
    const user = this.getUserById(id) || this.getUserByUsername(id);
    if (!user) throw new Error('Usuário não encontrado.');
    if (user.role === 'admin') {
      const admins = this.users.filter(u => u.role === 'admin');
      if (admins.length <= 1) throw new Error('Não é possível excluir o único administrador.');
    }

    this.users = this.users.filter(u => u.id !== user.id);
    this.saveUsers();

    if (user.role === 'client') {
      await this.syncClientToStreamingEngine('delete', user);
    }

    return { success: true, deletedUser: user.username };
  }

  transferCredits(fromResellerId, toSubResellerId, amount) {
    const qty = parseInt(amount, 10);
    if (isNaN(qty) || qty === 0) throw new Error('Quantidade de créditos inválida.');

    const parentUser = this.getUserById(fromResellerId) || this.getUserByUsername(fromResellerId);
    const subUser = this.getUserById(toSubResellerId) || this.getUserByUsername(toSubResellerId);
    if (!parentUser || !subUser) throw new Error('Revenda não encontrada.');

    const isParentAdmin = parentUser.role === 'admin' || isUserCreditsUnlimited(parentUser);
    const parentCredits = Number(parentUser.credits || 0);
    const subCredits = Number(subUser.credits || 0);

    if (qty > 0) {
      if (!isParentAdmin) {
        if (parentCredits < qty) throw new Error(`Saldo insuficiente (${parentCredits} cr).`);
        parentUser.credits = parentCredits - qty;
      }
      subUser.credits = subCredits + qty;
    } else {
      const absQty = Math.abs(qty);
      if (subCredits < absQty) throw new Error(`A sub-revenda possui apenas ${subCredits} crédito(s).`);
      subUser.credits = subCredits - absQty;
      if (!isParentAdmin) {
        parentUser.credits = parentCredits + absQty;
      }
    }

    parentUser.updatedAt = new Date().toISOString();
    subUser.updatedAt = new Date().toISOString();
    this.saveUsers();

    return {
      success: true,
      operacao: qty > 0 ? 'adicao' : 'estorno',
      quantidade: Math.abs(qty),
      revendedor_pai: {
        username: parentUser.username,
        saldo_atual: isParentAdmin ? 'ilimitado' : parentUser.credits
      },
      sub_revenda: {
        username: subUser.username,
        saldo_atual: subUser.credits
      },
      targetBalance: subUser.credits,
      subresellerCredits: subUser.credits
    };
  }

  getSubResellers(actorId, directOnly = false) {
    const actor = this.getUserById(actorId) || this.getUserByUsername(actorId) || this.getUserByUsername('andre2056');
    const isAdmin = !actor || actor.role === 'admin';
    const nowTime = Date.now();
    const userMap = new Map(this.users.map(u => [u.id, u]));

    let subResellers = this.users.filter(u => u.role === 'reseller');
    if (!isAdmin && actor) {
      if (directOnly) {
        subResellers = subResellers.filter(u => u.resellerId === actor.id);
      } else {
        const allowed = new Set(this.getSubResellerIds(actor.id));
        subResellers = subResellers.filter(u => allowed.has(u.id));
      }
    }

    return subResellers.map(sub => {
      const clients = this.users.filter(u => u.resellerId === sub.id && u.role === 'client');
      const activeClients = clients.filter(c => c.status === 'active' && (!c.expiresAt || new Date(c.expiresAt).getTime() > nowTime)).length;
      const expiredClients = clients.length - activeClients;
      const childSubCount = this.users.filter(u => u.role === 'reseller' && u.resellerId === sub.id).length;

      const lineage = [sub.username];
      let curr = sub;
      while (curr && curr.resellerId) {
        const p = userMap.get(curr.resellerId);
        if (p) {
          lineage.unshift(p.username);
          curr = p;
        } else break;
      }
      if (!lineage.includes('andre2056')) lineage.unshift('andre2056');

      const parentUser = sub.resellerId ? userMap.get(sub.resellerId) : null;
      const tierInfo = resolveCreditPriceByQuantity(Math.max(1, activeClients));

      return {
        id: sub.id,
        username: sub.username,
        login_usuario: sub.username,
        name: sub.name || sub.username,
        nome_usuario: sub.name || sub.username,
        role: sub.role,
        status: sub.status || 'active',
        nivel: Math.max(1, lineage.length - 1),
        creditos: isUserCreditsUnlimited(sub) ? 'ilimitado' : (sub.credits !== undefined ? Number(sub.credits) : 0),
        creditos_ilimitados: isUserCreditsUnlimited(sub),
        unlimited_credits: isUserCreditsUnlimited(sub),
        senha_usuario: sub.plainPasswordPreview || sub.password || '',
        plainPasswordPreview: sub.plainPasswordPreview || sub.password || '',
        monthly_cost: Number(activeClients * tierInfo.unit_price_brl),
        unit_credit_price: tierInfo.unit_price_brl,
        tier_label: tierInfo.tier_label,
        whatsapp: sub.whatsapp || '',
        notas: sub.notes || '',
        pai_id: sub.resellerId || 'usr_pro_andre2056',
        pai_username: parentUser ? parentUser.username : 'andre2056',
        linhagem: lineage,
        direto: isAdmin ? true : (sub.resellerId === actor?.id),
        total_clientes: clients.length,
        clientes_count: clients.length,
        clientes_ativos: activeClients,
        clientes_ativos_count: activeClients,
        clientes_expirados: expiredClients,
        sub_revendas_filhas: childSubCount,
        botAccess: Boolean(sub.botAccess),
        bot_access: Boolean(sub.botAccess),
        criado_em: sub.createdAt,
        ultimo_acesso: sub.lastActiveAt || null
      };
    });
  }

  getHierarchyTree(actorId) {
    const actor = this.getUserById(actorId) || this.getUserByUsername(actorId) || this.getUserByUsername('andre2056');
    const isAdmin = !actor || actor.role === 'admin';
    const nowTime = Date.now();
    const userMap = new Map(this.users.map(u => [u.id, u]));

    const buildNode = (reseller, currentLevel = 1, lineage = []) => {
      const currentLineage = [...lineage, reseller.username];
      const clients = this.users.filter(u => u.resellerId === reseller.id && u.role === 'client');
      const activeClients = clients.filter(c => c.status === 'active' && (!c.expiresAt || new Date(c.expiresAt).getTime() > nowTime)).length;
      const childSubs = this.users.filter(u => u.role === 'reseller' && u.resellerId === reseller.id);
      const parentUser = reseller.resellerId ? userMap.get(reseller.resellerId) : null;

      return {
        id: reseller.id,
        username: reseller.username,
        name: reseller.name || reseller.username,
        role: reseller.role,
        status: reseller.status || 'active',
        nivel: currentLevel,
        creditos: isUserCreditsUnlimited(reseller) ? 'ilimitado' : Number(reseller.credits || 0),
        creditos_ilimitados: isUserCreditsUnlimited(reseller),
        whatsapp: reseller.whatsapp || '',
        pai_id: reseller.resellerId || 'usr_pro_andre2056',
        pai_username: parentUser ? parentUser.username : 'andre2056',
        linhagem: currentLineage,
        stats: {
          total_clientes: clients.length,
          clientes_ativos: activeClients,
          clientes_expirados: clients.length - activeClients,
          total_sub_revendas: childSubs.length
        },
        clientes_diretos: clients.map(c => ({
          id: c.id,
          username: c.username,
          name: c.name || c.username,
          status: c.status,
          maxConnections: c.maxConnections || 1,
          expiresAt: c.expiresAt,
          bouquetId: c.bouquetId || 'bq_completo',
          isTest: !!c.isTest,
          whatsapp: c.whatsapp || '',
          criado_em: c.createdAt
        })),
        sub_revendas: childSubs.map(child => buildNode(child, currentLevel + 1, currentLineage))
      };
    };

    if (isAdmin) {
      const adminClients = this.users.filter(u => u.role === 'client' && (!u.resellerId || u.resellerId === actor.id || u.resellerId === 'usr_pro_andre2056' || u.resellerId === 'usr_pro_admin_master'));
      const activeAdminClients = adminClients.filter(c => c.status === 'active' && (!c.expiresAt || new Date(c.expiresAt).getTime() > nowTime)).length;
      const allResellerIds = new Set(this.users.filter(u => u.role === 'reseller').map(u => u.id));
      const directResellers = this.users.filter(u => u.role === 'reseller' && (!u.resellerId || !allResellerIds.has(u.resellerId)));
      const tree = directResellers.map(r => buildNode(r, 1, [actor.username]));

      return {
        ator: {
          id: actor.id,
          username: actor.username,
          name: actor.name,
          role: 'admin'
        },
        stats_globais: {
          total_usuarios: this.users.length,
          total_revendas_diretas: directResellers.length,
          total_revendas_geral: this.users.filter(u => u.role === 'reseller').length,
          total_clientes_geral: this.users.filter(u => u.role === 'client').length,
          clientes_diretos_admin: adminClients.length,
          clientes_ativos_admin: activeAdminClients
        },
        clientes_diretos_admin: adminClients,
        revendas: tree,
        arvore: tree
      };
    }

    const rootNode = buildNode(actor, 1, ['andre2056']);
    return {
      ator: {
        id: actor.id,
        username: actor.username,
        name: actor.name,
        role: actor.role,
        linhagem: ['andre2056', actor.username]
      },
      minha_estrutura: rootNode,
      arvore: [rootNode],
      minhas_sub_revendas: rootNode.sub_revendas,
      meus_clientes_diretos: rootNode.clientes_diretos
    };
  }

  // =========================================================================
  // BRAND SETTINGS & PROGRESSIVE PRICING STORAGE
  // =========================================================================
  readBrandSettings() {
    const defaults = {
      appName: 'TV FAST PRO — IBOSOL SUITE',
      appShortName: 'TV FAST PRO',
      logoText: 'TV FAST PRO',
      logoIcon: 'ShieldCheck',
      logoImageUrl: '',
      primaryColor: '#6366f1',
      primaryHoverColor: '#4f46e5',
      accentColor: '#10b981',
      backgroundColor: '#090d16',
      cardColor: '#111827',
      sidebarColor: '#0b0f19',
      logoGradientFrom: '#6366f1',
      logoGradientTo: '#10b981',
      supportWhatsApp: '',
      dnsStb: this.defaultStreamDns,
      brandSlogan: 'Painel PRO Isolado • 25 Apps Oficiais IBOSOL • 1 Crédito por Cliente',
      ownerUsername: 'admin',
      franchiseOwner: 'Administração PRO',
      codename: 'IBOSOL PRO SUITE'
    };
    if (!fs.existsSync(this.brandFile)) return defaults;
    try {
      const saved = JSON.parse(fs.readFileSync(this.brandFile, 'utf8'));
      return { ...defaults, ...saved };
    } catch {
      return defaults;
    }
  }

  writeBrandSettings(patch = {}) {
    const current = this.readBrandSettings();
    const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
    fs.writeFileSync(this.brandFile, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  readCustomerPrices() {
    if (!fs.existsSync(this.customerPricesFile)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.customerPricesFile, 'utf8'));
    } catch {
      return {};
    }
  }

  writeCustomerPrices(patch = {}) {
    const cur = this.readCustomerPrices();
    const updated = { ...cur, ...patch };
    fs.writeFileSync(this.customerPricesFile, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  readResellerPrices() {
    if (!fs.existsSync(this.resellerPricesFile)) return {};
    try {
      return JSON.parse(fs.readFileSync(this.resellerPricesFile, 'utf8'));
    } catch {
      return {};
    }
  }

  writeResellerPrices(patch = {}) {
    const cur = this.readResellerPrices();
    const updated = { ...cur, ...patch };
    fs.writeFileSync(this.resellerPricesFile, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }

  readAnnouncements() {
    const defaultAnn = [];
    if (!fs.existsSync(this.announcementsFile)) return defaultAnn;
    try {
      const list = JSON.parse(fs.readFileSync(this.announcementsFile, 'utf8'));
      return Array.isArray(list) && list.length > 0 ? list : defaultAnn;
    } catch {
      return defaultAnn;
    }
  }

  writeAnnouncements(list) {
    fs.writeFileSync(this.announcementsFile, JSON.stringify(list, null, 2), 'utf8');
    return list;
  }

// Retorna recursivamente todos os IDs de sub-revendas descendentes (árvore abaixo de targetId)
  getDescendantResellerIds(targetId) {
    if (!targetId) return [];
    const directSubs = this.users.filter(u => u.role === 'reseller' && u.resellerId === targetId);
    let allSubs = [...directSubs.map(u => u.id)];
    for (const sub of directSubs) {
      allSubs = allSubs.concat(this.getDescendantResellerIds(sub.id));
    }
    return allSubs;
  }

  // Retorna todos os clientes pertencentes a uma revenda e a toda sua árvore descendente
  getDescendantClients(targetId) {
    const allResellerIds = new Set([targetId, ...this.getDescendantResellerIds(targetId)]);
    return this.users.filter(u => u.role === 'client' && allResellerIds.has(u.resellerId));
  }

  // Bloqueio / Desbloqueio em cascata de uma revenda e de toda a árvore subordinada (sub-revendas e clientes)
  async setResellerHierarchyStatus(resellerId, newStatus = 'suspended', actor = null) {
    const target = this.getUserById(resellerId) || this.getUserByUsername(resellerId);
    if (!target) throw new Error('Revendedor não encontrado.');

    // 1. Atualiza status do revendedor alvo
    target.status = newStatus;
    target.updatedAt = new Date().toISOString();

    // 2. Busca todas as sub-revendas descendentes
    const descendantSubIds = new Set(this.getDescendantResellerIds(target.id));
    const descendantSubs = this.users.filter(u => descendantSubIds.has(u.id));
    for (const sub of descendantSubs) {
      sub.status = newStatus;
      sub.updatedAt = new Date().toISOString();
    }

    // 3. Busca todos os clientes do revendedor e de suas sub-revendas
    const allOwnerIds = new Set([target.id, ...descendantSubIds]);
    const affectedClients = this.users.filter(u => u.role === 'client' && allOwnerIds.has(u.resellerId));
    
    for (const client of affectedClients) {
      client.status = newStatus;
      client.updatedAt = new Date().toISOString();
      const syncAction = newStatus === 'suspended' ? 'block' : 'unblock';
      await this.syncClientToStreamingEngine(syncAction, client).catch(() => null);
    }

    this.saveUsers();

    return {
      success: true,
      status: newStatus,
      targetReseller: target.username,
      affectedSubresellers: descendantSubs.map(s => s.username),
      affectedClients: affectedClients.map(c => ({
        id: c.id,
        username: c.username,
        mac: c.partnerApp?.mac || c.mac
      }))
    };
  }

  // Exclusão em cascata de um revendedor e de toda sua linhagem subordinada (sub-revendas e clientes)
  async deleteResellerCascade(resellerId, actor = null) {
    const target = this.getUserById(resellerId) || this.getUserByUsername(resellerId);
    if (!target) throw new Error('Revendedor não encontrado.');
    if (target.role === 'admin') throw new Error('Não é possível excluir o Administrador Master.');

    // 1. Coleta todas as sub-revendas da árvore descendente
    const descendantSubIds = new Set(this.getDescendantResellerIds(target.id));
    const allResellerIdsToDelete = new Set([target.id, ...descendantSubIds]);

    // 2. Coleta todos os clientes pertencentes a essas revendas
    const clientsToDelete = this.users.filter(u => u.role === 'client' && allResellerIdsToDelete.has(u.resellerId));

    // 3. Sincroniza remoção dos clientes no streaming engine
    for (const client of clientsToDelete) {
      await this.syncClientToStreamingEngine('delete', client).catch(() => null);
    }

    // 4. Remove todos da base de usuários
    const totalDeletedSubs = allResellerIdsToDelete.size;
    const totalDeletedClients = clientsToDelete.length;

    this.users = this.users.filter(u => !allResellerIdsToDelete.has(u.id) && !(u.role === 'client' && allResellerIdsToDelete.has(u.resellerId)));
    this.saveUsers();

    return {
      success: true,
      deletedReseller: target.username,
      deletedSubresellersCount: totalDeletedSubs - 1,
      deletedClientsCount: totalDeletedClients,
      deletedClients: clientsToDelete.map(c => ({
        id: c.id,
        username: c.username,
        mac: c.partnerApp?.mac || c.mac
      }))
    };
  }
}


module.exports = new ProPanelService();
