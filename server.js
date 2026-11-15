const OFFICIAL_CREDIT_PACKAGES = [
  { credits: 3, price: 45.0, unit_price: 15.0, label: '3 Créditos' },
  { credits: 5, price: 65.0, unit_price: 13.0, label: '5 Créditos' },
  { credits: 10, price: 130.0, unit_price: 13.0, label: '10 Créditos' },
  { credits: 20, price: 260.0, unit_price: 13.0, label: '20 Créditos' },
  { credits: 30, price: 360.0, unit_price: 12.0, label: '30 Créditos' },
  { credits: 50, price: 600.0, unit_price: 12.0, label: '50 Créditos' },
  { credits: 100, price: 1100.0, unit_price: 11.0, label: '100 Créditos' }
];

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const {
  IBOSOL_PLATFORM_STORES,
  DEFAULT_PRODUCT_CATALOG,
  PANEL_CREDIT_TIER_TABLE,
  PANEL_BILLING_RULES,
  resolveCreditPriceByQuantity,
  groupProductsByPlatform,
  loadConfig,
  saveConfig,
  formatMac,
  resolveProduct,
  calculateBillingForProduct
} = require('./src/config');
const iboClient = require('./src/iboClient');
// ativeAppClient removed
const ibosolDirectClient = require('./src/ibosolDirectClient');
const ibosolKeeperDaemon = require('./src/ibosolKeeperDaemon');

const trialManager = require('./src/trialManager');
const proPanelService = require('./src/proPanelService');

const PUBLIC_DIR = path.join(__dirname, 'public');

// =========================================================================
// SECURITY HEADERS & STRICT CORS RESTRICTION
// =========================================================================
const ALLOWED_ORIGINS = new Set([
  'https://painel-pro.tv-fast.com',
  'http://painel-pro.tv-fast.com',
  'https://tvfast.lat',
  'http://tvfast.lat',
  'https://tv-fast.com',
  'http://tv-fast.com',
  'http://localhost:3600',
  'http://127.0.0.1:3600'
]);

function getSecurityHeaders(req, contentType = 'application/json; charset=utf-8', extraHeaders = {}) {
  const origin = (req && req.headers && req.headers.origin) ? String(req.headers.origin).trim() : '';
  const host = (req && req.headers && req.headers.host) ? String(req.headers.host).toLowerCase().trim() : '';

  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'self';",
    ...extraHeaders
  };

  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const originHost = parsedOrigin.host.toLowerCase();
      const isAllowed = ALLOWED_ORIGINS.has(origin.toLowerCase()) ||
                        originHost === host ||
                        originHost.endsWith('.tv-fast.com') ||
                        originHost.endsWith('.tvfast.lat');
      if (isAllowed) {
        headers['Access-Control-Allow-Origin'] = origin;
        headers['Access-Control-Allow-Credentials'] = 'true';
        headers['Access-Control-Allow-Methods'] = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';
        headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Requested-With, X-Session-Token';
        headers['Vary'] = 'Origin';
      }
    } catch {}
  }

  return headers;
}

function sendJson(arg1, arg2, arg3, data, isHead = false, extraHeaders = {}) {
  let req, res, statusCode;
  if (arg1 && arg1.headers) {
    req = arg1;
    res = arg2;
    statusCode = arg3;
  } else {
    req = null;
    res = arg1;
    statusCode = arg2;
    data = arg3;
    isHead = data === true || isHead;
  }
  const payload = JSON.stringify(data, null, 2);
  const headers = getSecurityHeaders(req, 'application/json; charset=utf-8', {
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders
  });
  res.writeHead(statusCode, headers);
  if (isHead) return res.end();
  res.end(payload);
}

// =========================================================================
// ANTI-BRUTE FORCE RATE LIMITER FOR LOGIN
// =========================================================================
const loginAttempts = new Map(); // key -> { count, firstAttempt, blockedUntil }

function checkLoginRateLimit(ip, username) {
  const now = Date.now();
  const keys = [
    `ip:${ip}`,
    `user:${String(username || '').toLowerCase()}:${ip}`
  ];

  for (const key of keys) {
    const entry = loginAttempts.get(key);
    if (entry) {
      if (entry.blockedUntil && entry.blockedUntil > now) {
        const remainingSeconds = Math.ceil((entry.blockedUntil - now) / 1000);
        return { blocked: true, retryAfter: remainingSeconds };
      }
      if (now - entry.firstAttempt > 60000) {
        loginAttempts.delete(key);
      }
    }
  }
  return { blocked: false };
}

function recordFailedLogin(ip, username) {
  const now = Date.now();
  const keys = [
    `ip:${ip}`,
    `user:${String(username || '').toLowerCase()}:${ip}`
  ];

  for (const key of keys) {
    let entry = loginAttempts.get(key);
    if (!entry || (now - entry.firstAttempt > 60000)) {
      entry = { count: 1, firstAttempt: now, blockedUntil: 0 };
    } else {
      entry.count += 1;
      if (entry.count >= 5) {
        entry.blockedUntil = now + 15 * 60 * 1000; // Bloqueio por 15 minutos após 5 falhas
      }
    }
    loginAttempts.set(key, entry);
  }
}

function clearLoginAttempts(ip, username) {
  loginAttempts.delete(`ip:${ip}`);
  loginAttempts.delete(`user:${String(username || '').toLowerCase()}:${ip}`);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 10 * 1024 * 1024) {
        reject(new Error('Payload muito grande'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_err) {
        reject(new Error('JSON inválido no corpo da requisição'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  if (pathname === '/api-console' || pathname === '/ibosol-console') {
    relPath = '/api-console.html';
  }
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for React Router routes when not an /api or /fastcdn-api call
    if (!pathname.startsWith('/api') && !pathname.startsWith('/fastcdn-api') && !path.extname(pathname)) {
      const spaIndex = path.join(PUBLIC_DIR, 'index.html');
      if (fs.existsSync(spaIndex)) {
        filePath = spaIndex;
      } else {
        return false;
      }
    } else {
      return false;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
  };

  const headers = getSecurityHeaders(req, mimeTypes[ext] || 'application/octet-stream', {
    'Cache-Control': ext === '.html' ? 'no-cache, no-store, must-revalidate' : 'public, no-cache, no-store, must-revalidate'
  });
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function buildOpenApiSpec(host) {
  return {
    openapi: '3.0.3',
    info: {
      title: 'IBOSOL PRO SUITE — Fused Panel & IBOSOL/Engine API v2.0',
      version: '2.0.0',
      description:
        'Suite Fundida (Painel PRO + API IBOSOL/AtiveApp v2.0) 100% isolada em Docker para painel-pro.tv-fast.com. Suporta os 25 apps oficiais IBOSOL (destaque 0.8 créditos: IBO Play, CR7, SmartOne Pro, Messi Player, HQ Player, Zero Player), Teste Grátis de 7 Dias com injeção M3U + PIN 0000 (API 1) e Ativação Anual Definitiva (API 2), com precificação de 1 crédito por cliente (R$ 15 / R$ 13 / R$ 12).'
    },
    servers: [{ url: `https://${host}`, description: 'Servidor Oficial IBOSOL PRO SUITE' }],
    paths: {
      '/api/health': { get: { summary: 'Healthcheck do IBOSOL PRO SUITE', tags: ['Sistema'] } },
      '/api/cliente': {
        post: {
          summary: 'Endpoint Unificado 2-em-1: API 1 (criar_teste 7 dias + M3U PIN 0000) e API 2 (ativacao_final 1 ano)',
          tags: ['IBOSOL API Unificada']
        }
      },
      '/api/downloads': { get: { summary: 'Catálogo de 25 Apps IBOSOL, códigos Downloader e lojas oficiais', tags: ['Catálogo IBOSOL'] } },
      '/api/precificacao': { get: { summary: 'Tabela progressiva (1-10: R$15, 11-20: R$13, 21-50+: R$12 — 1 crédito/cliente)', tags: ['Precificação PRO'] } }
    }
  };
}

// Helper: Format IBOSOL catalog for the Pro Panel Partner Apps Modal
function getIbosolAppsForPanel() {
  return DEFAULT_PRODUCT_CATALOG.map((p) => ({
    id: p.key,
    key: p.key,
    ibo_id: p.ibo_id,
    name: p.name,
    rawName: p.name,
    price_credits: 1.0,
    tier_badge: 'Homologado',
    downloader_code: p.downloader_code || '',
    downloader_url: p.downloader_url || '',
    platforms: p.platforms || [],
    downloads: p.downloads || {},
    portal: p.portal || '',
    requires_device_key: true
  }));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    const headers = getSecurityHeaders(req, 'text/plain', {
      'Content-Length': '0'
    });
    res.writeHead(204, headers);
    return res.end();
  }

  const isGetOrHead = req.method === 'GET' || req.method === 'HEAD';
  const isHead = req.method === 'HEAD';
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  // Normalize /fastcdn-api prefix used by sigma-frontend so it hits the local fused backend directly!
  const rawPathname = parsedUrl.pathname;
  const pathname = rawPathname.replace(/^\/fastcdn-api/, '') || '/';
  const query = Object.fromEntries(parsedUrl.searchParams.entries());

  try {
    const cfg = loadConfig();

    // =========================================================================
    // 0. PAINEL PRO ISOLADO — AUTH & MANAGEMENT ROUTES (/api/v1/* & /api/*)
    // =========================================================================

    // =========================================================================
    // PUBLIC CLIENT RENEWAL API (SEM LOGIN / LINK PÚBLICO)
    // /renew/:username -> PublicRenewPage.tsx
    // =========================================================================
    if (pathname.startsWith('/api/v1/public/renew/')) {
      const subPath = pathname.substring('/api/v1/public/renew/'.length);
      const parts = subPath.split('/');
      const rawUsername = decodeURIComponent(parts[0] || '').trim().toLowerCase();
      const subAction = parts[1] || ''; // 'pix', 'status'
      const extraParam = parts[2] || ''; // txId

      const user = proPanelService.getUserByUsername(rawUsername);
      if (!user) {
        return sendJson(req, res, 404, {
          success: false,
          canRenew: false,
          error: 'Cliente não encontrado. Verifique o link ou contate seu suporte.'
        }, isHead);
      }

      // Buscar revendedor responsável
      const resellerUser = (user.resellerId ? (proPanelService.getUserById(user.resellerId) || proPanelService.getUserByUsername(user.resellerId)) : null) || null;
      const brand = proPanelService.readBrandSettings() || {};
      const resellerPrices = proPanelService.readResellerPrices() || {};
      const resellerConfig = resellerUser ? (resellerPrices[resellerUser.username.toLowerCase()] || {}) : {};

      const monthlyPrice = Number(user.subscriptionValue || (resellerUser && resellerUser.defaultSubscriptionValue) || 35);
      const resellerWhatsapp = (resellerUser && resellerUser.whatsapp) || brand.supportWhatsApp || '';
      const resellerName = (resellerUser && (resellerUser.name || resellerUser.username)) || brand.appName || 'TV FAST';
      const pixKey = (resellerUser && resellerUser.pixKey) || resellerConfig.pix_key || brand.pixKey || '';
      const pixType = (resellerUser && resellerUser.pixType) || 'Chave PIX';
      const pixBeneficiary = (resellerUser && resellerUser.pixBeneficiary) || resellerName;

      // 1. GET /api/v1/public/renew/:username/status/:txId
      if (subAction === 'status' && isGetOrHead) {
        const isPaid = user.expiresAt && (new Date(user.expiresAt).getTime() > Date.now());
        return sendJson(req, res, 200, {
          success: true,
          isPaid: Boolean(isPaid),
          status: isPaid ? 'PAID' : 'PENDING'
        }, isHead);
      }

      // 2. POST /api/v1/public/renew/:username/pix
      if (subAction === 'pix' && req.method === 'POST') {
        const body = await readJsonBody(req).catch(() => ({}));
        const months = Number(body.months) || 1;
        const totalAmount = monthlyPrice * months;
        const txId = 'tx_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);

        return sendJson(req, res, 200, {
          success: true,
          transaction: {
            txId,
            paymentId: txId,
            status: 'PENDING',
            isManual: true,
            pixKey: pixKey || '',
            pixType: pixType || 'Chave PIX',
            pixBeneficiary: pixBeneficiary || resellerName,
            contactWhatsapp: resellerWhatsapp,
            amount: totalAmount,
            months,
            expiresAt: new Date(Date.now() + 3600 * 1000).toISOString()
          }
        });
      }

      // 3. GET /api/v1/public/renew/:username
      if (isGetOrHead && !subAction) {
        const hasPaymentMethod = Boolean(pixKey);
        return sendJson(req, res, 200, {
          success: true,
          canRenew: hasPaymentMethod,
          reason: hasPaymentMethod ? undefined : 'NO_PAYMENT_METHOD',
          message: hasPaymentMethod ? undefined : 'A chave PIX de recebimento ainda não foi cadastrada pela sua revenda. Por favor, clique abaixo para falar diretamente no WhatsApp.',
          customer: {
            username: user.username,
            name: user.name || user.username,
            expiresAt: user.expiresAt || undefined,
            maxConnections: 1,
            monthlyPrice: monthlyPrice
          },
          reseller: {
            name: resellerName,
            contactWhatsapp: resellerWhatsapp
          },
          gateway: 'pix_manual',
          manualPix: hasPaymentMethod ? {
            key: pixKey,
            type: pixType,
            beneficiary: pixBeneficiary,
            contactWhatsapp: resellerWhatsapp
          } : undefined,
          activePromotion: null
        }, isHead);
      }
    }

    // Public Brand Settings for Login & Whitelabel
    if ((pathname === '/api/v1/brand-settings' || pathname === '/api/brand-settings') && isGetOrHead) {
      const fullBrand = proPanelService.readBrandSettings() || {};
      const PUBLIC_BRAND_KEYS = [
        'appName', 'appShortName', 'logoText', 'logoIcon', 'logoImageUrl',
        'primaryColor', 'primaryHoverColor', 'accentColor',
        'backgroundColor', 'cardColor', 'sidebarColor',
        'themeStyle', 'sidebarStyle', 'sidebarLayout', 'loginTheme',
        'activePresetId', 'xtreamMode', 'sigmaMode', 'updatedAt'
      ];
      const sanitizedBrand = {};
      for (const k of PUBLIC_BRAND_KEYS) {
        if (fullBrand[k] !== undefined) {
          sanitizedBrand[k] = fullBrand[k];
        }
      }
      return sendJson(req, res, 200, {
        success: true,
        brand: sanitizedBrand
      }, isHead);
    }

    if ((pathname === '/api/v1/brand-settings' || pathname === '/api/brand-settings') && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor || actor.role !== 'admin') {
        return sendJson(req, res, 403, { success: false, message: 'Apenas o Administrador Master PRO pode alterar a marca.' });
      }
      const body = await readJsonBody(req);
      const updated = proPanelService.writeBrandSettings(body);
      return sendJson(req, res, 200, { success: true, brand: updated, message: 'Marca PRO atualizada com sucesso!' });
    }

    // Isolated Backend-Only Login (Reseller & Admin)
    if (
      (pathname === '/api/v1/auth/reseller-login' ||
        pathname === '/api/auth/reseller-login' ||
        pathname === '/api/v1/subresellers/login' ||
        pathname === '/api/v1/resellers/auth' ||
        pathname === '/api/auth/login') &&
      req.method === 'POST'
    ) {
      const body = await readJsonBody(req);
      const username = body.username || body.login_usuario;
      const password = body.password || body.senha_usuario;
      const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
      const clientIp = String(rawIp).split(',')[0].trim();

      // Rate limit check
      const rateCheck = checkLoginRateLimit(clientIp, username);
      if (rateCheck.blocked) {
        return sendJson(req, res, 429, {
          success: false,
          status: 'error',
          message: `Muitas tentativas de login incorretas. Tente novamente em ${Math.ceil(rateCheck.retryAfter / 60)} minuto(s).`,
          error: 'Rate limit excedido. Conta bloqueada temporariamente para proteção contra força bruta.'
        }, false, { 'Retry-After': String(rateCheck.retryAfter) });
      }

      const authRes = proPanelService.authenticateResellerOrAdmin(username, password, clientIp);
      if (!authRes.success) {
        recordFailedLogin(clientIp, username);
        return sendJson(req, res, 401, {
          success: false,
          status: 'error',
          message: authRes.error,
          error: authRes.error
        });
      }

      // Login success: clear attempts
      clearLoginAttempts(clientIp, username);

      // Set secure HttpOnly cookie
      const isHttps = (req.headers['x-forwarded-proto'] === 'https') || req.socket.encrypted;
      const cookieFlags = `Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${isHttps ? '; Secure' : ''}`;

      return sendJson(req, res, 200, authRes, false, {
        'Set-Cookie': `ibosol_pro_sess=${authRes.token}; ${cookieFlags}`
      });
    }

    // Logout endpoint
    if ((pathname === '/api/v1/auth/logout' || pathname === '/api/auth/logout') && (req.method === 'POST' || isGetOrHead)) {
      const isHttps = (req.headers['x-forwarded-proto'] === 'https') || req.socket.encrypted;
      return sendJson(req, res, 200, { success: true, message: 'Sessão encerrada com sucesso.' }, false, {
        'Set-Cookie': `ibosol_pro_sess=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`
      });
    }

    // 2FA Toggle Endpoint (Stores state in backend securely)
    if ((pathname === '/api/v1/account/2fa' || pathname === '/api/v1/user/2fa') && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' });
      const body = await readJsonBody(req);
      const enabled = Boolean(body.enabled !== undefined ? body.enabled : body.two_factor_enabled);
      actor.twoFactorEnabled = enabled;
      proPanelService.saveUsers();
      return sendJson(req, res, 200, {
        success: true,
        two_factor_enabled: enabled,
        message: `Autenticação em duas etapas ${enabled ? 'ativada' : 'desativada'} com sucesso no servidor.`
      });
    }

    // Session Validation (/api/v1/me & /api/auth/me)
    if ((pathname === '/api/v1/me' || pathname === '/api/auth/me') && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) {
        return sendJson(req, res, 401, { success: false, authenticated: false, error: 'Sessão inválida ou expirada.' }, isHead);
      }
      const isReseller = actor.role === 'reseller';
      const myUsers = proPanelService.getUsers(isReseller ? actor.id : null, true, { role: 'client' });
      const nowTime = Date.now();
      const activeCount = myUsers.filter(u => u.status === 'active' && (!u.expiresAt || new Date(u.expiresAt).getTime() > nowTime)).length;
      const expiredCount = myUsers.length - activeCount;
      const isUnlimited = actor.role === 'admin' || Boolean(actor.unlimitedCredits);

      return sendJson(req, res, 200, {
        success: true,
        authenticated: true,
        user: {
          id: actor.id,
          username: actor.username,
          name: actor.name,
          role: actor.role,
          creditos: isUnlimited ? 'ilimitado' : Number(actor.credits || 0),
          creditos_ilimitados: isUnlimited
        },
        resumo: {
          total_clientes: myUsers.length,
          ativos: activeCount,
          expirados: expiredCount
        }
      }, isHead);
    }

    // Account Self-Profile
    if ((pathname === '/api/v1/account' || pathname === '/api/account' || pathname === '/api/v1/profile') && (isGetOrHead || req.method === 'POST')) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { error: 'Autenticação necessária.' }, isHead);

      if (isGetOrHead) {
        return sendJson(req, res, 200, {
          success: true,
          profile: {
            id: actor.id,
            username: actor.username,
            name: actor.name || '',
            role: actor.role,
            whatsapp: actor.whatsapp || '',
            credits: actor.role === 'admin' || actor.unlimitedCredits ? 'ilimitado' : Number(actor.credits || 0),
            unlimitedCredits: Boolean(actor.role === 'admin' || actor.unlimitedCredits),
            creditos_ilimitados: Boolean(actor.role === 'admin' || actor.unlimitedCredits),
            createdAt: actor.createdAt
          }
        }, isHead);
      }

      const body = await readJsonBody(req);
      const targetNew = body.newPassword || body.nova_senha;
      const updates = {};
      if (body.name !== undefined) updates.name = body.name;
      if (body.whatsapp !== undefined) updates.whatsapp = body.whatsapp;
      if (body.notes !== undefined) updates.notes = body.notes;
      if (targetNew) updates.password = targetNew;

      const updated = await proPanelService.updateUser(actor.id, updates, actor);
      return sendJson(req, res, 200, {
        success: true,
        message: 'Dados da conta PRO atualizados com sucesso!',
        profile: {
          id: updated.id,
          username: updated.username,
          name: updated.name,
          role: updated.role,
          whatsapp: updated.whatsapp
        }
      });
    }

    // Hierarchy Tree
    if ((pathname === '/api/v1/hierarchy' || pathname === '/api/hierarchy') && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { error: 'Autenticação necessária.' }, isHead);
      const tree = proPanelService.getHierarchyTree(actor.id);
      return sendJson(req, res, 200, { success: true, hierarquia: tree }, isHead);
    }

    // Subresellers REST
    if (pathname === '/api/v1/subresellers' && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { error: 'Autenticação necessária.' }, isHead);
      const directOnly = query.direct === 'true';
      const list = proPanelService.getSubResellers(actor.id, directOnly);
      return sendJson(req, res, 200, { success: true, total: list.length, subresellers: list }, isHead);
    }

    // Customer & Reseller Prices (with Progressive Tiers Default)
    if ((pathname === '/api/v1/customer-prices' || pathname === '/api/customer-prices') && (isGetOrHead || req.method === 'POST')) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' }, isHead);
      if (isGetOrHead) {
        return sendJson(req, res, 200, { success: true, prices: proPanelService.readCustomerPrices() }, isHead);
      }
      const body = await readJsonBody(req);
      const patch = body.prices || (body.username ? { [String(body.username).toLowerCase()]: Number(body.price) || 0 } : {});
      const updated = proPanelService.writeCustomerPrices(patch);
      return sendJson(req, res, 200, { success: true, prices: updated });
    }

    if ((pathname === '/api/v1/reseller-prices' || pathname === '/api/reseller-prices') && (isGetOrHead || req.method === 'POST')) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' }, isHead);
      if (isGetOrHead) {
        return sendJson(req, res, 200, {
          success: true,
          prices: proPanelService.readResellerPrices(),
          official_tiers: PANEL_CREDIT_TIER_TABLE,
          billing_rules: PANEL_BILLING_RULES
        }, isHead);
      }
      const body = await readJsonBody(req);
      const patch = {};
      if (body.prices && typeof body.prices === 'object') {
        Object.assign(patch, body.prices);
      }
      if (body.username || body.reseller_username) {
        const u = String(body.username || body.reseller_username).toLowerCase();
        patch[u] = {
          reseller_username: body.reseller_username || body.username,
          price_per_client: Number(body.price_per_client) || 15,
          screens_per_credit: 1,
          price_per_extra_screen: Number(body.price_per_extra_screen) || 0,
          price_per_partner_app: 0, // Embutido no crédito!
          price_per_gerencia_app: 0,
          price_per_maxplayer_app: 0,
          due_day: Number(body.due_day) || 10,
          include_subreseller_clients: body.include_subreseller_clients !== false,
          pix_key: body.pix_key || undefined,
          notes: body.notes || undefined,
          updated_at: new Date().toISOString()
        };
      }
      const updated = proPanelService.writeResellerPrices(patch);
      return sendJson(req, res, 200, { success: true, prices: updated });
    }

    // Announcements & Tickets
    if ((pathname === '/api/v1/announcements' || pathname === '/api/announcements') && (isGetOrHead || req.method === 'POST')) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' }, isHead);

      if (isGetOrHead) {
        const rawAnn = proPanelService.readAnnouncements();
        const sanitized = rawAnn.map(a => ({
          ...a,
          author: 'Administração PRO'
        }));
        return sendJson(req, res, 200, { success: true, announcements: sanitized }, isHead);
      }
      if (actor.role !== 'admin') return sendJson(req, res, 403, { error: 'Apenas Admin Master pode gerenciar avisos.' });
      const body = await readJsonBody(req);
      let list = proPanelService.readAnnouncements();
      if (body.action === 'delete') {
        list = list.filter(a => a.id !== body.id);
      } else {
        list.unshift({
          id: 'ann_' + Date.now(),
          title: body.title || 'Comunicado PRO',
          body: body.message || body.body || '',
          type: body.type || 'info',
          pinned: !!body.pinned,
          created_at: new Date().toLocaleDateString('pt-BR'),
          author: 'Administração PRO'
        });
      }
      proPanelService.writeAnnouncements(list);
      return sendJson(req, res, 200, { success: true, announcements: list });
    }

    if ((pathname === '/api/v1/tickets' || pathname === '/api/tickets') && isGetOrHead) {
      return sendJson(req, res, 200, { success: true, tickets: [] }, isHead);
    }

    if ((pathname === '/api/v1/live-connections' || pathname === '/api/v1/connections') && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' }, isHead);
      return sendJson(req, res, 200, { status: 'success', total: 0, conexoes: [] }, isHead);
    }

    if ((pathname === '/api/v1/gamification/ranking' || pathname === '/api/v1/franchise/ranking') && isGetOrHead) {
      return sendJson(req, res, 200, { success: true, ranking: [], totalParticipants: 0 }, isHead);
    }

    // =========================================================================
    // EXCLUSIVE IBOSOL PARTNER APPS ENDPOINTS FOR PAINEL-PRO.TV-FAST.COM
    // (No MaxPlayer, No MegaTV, No GerenciaApp — 100% IBOSOL 25 Apps!)
    // =========================================================================
    if ((pathname === '/api/v1/partner-apps' || pathname === '/api/partner-apps') && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) {
        return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' }, isHead);
      }
      const apps = getIbosolAppsForPanel();
      return sendJson(req, res, 200, {
        success: true,
        total: apps.length,
        apps,
        platform_stores: IBOSOL_PLATFORM_STORES
      }, isHead);
    }

    // Disable MaxPlayer & GerenciaApp endpoints in Pro Suite (returns empty/disabled so UI never shows them)
    if (pathname.includes('/maxplayer') || pathname.includes('/gerenciaapp')) {
      return sendJson(req, res, 200, {
        success: true,
        enabled: false,
        total: 0,
        users: [],
        activeMap: {},
        resellerCounts: {},
        message: 'Painel PRO exclusivo para aplicativos oficiais IBOSOL.'
      }, isHead);
    }

    // Activate IBOSOL Partner App from Panel Modal (Supports API 1: 7-day Trial + M3U PIN 0000, and API 2: 1-Year Final Activation)
    if ((pathname === '/api/v1/partner-apps/activate' || pathname === '/api/partner-apps/activate') && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' });
      if (actor.isApiKey) {
        return sendJson(req, res, 403, { success: false, error: 'A ativação direta de aplicativos exige sessão autenticada de usuário/revendedor no painel.' });
      }
      const body = await readJsonBody(req);
      const mac = formatMac(body.mac || body.mac_device || body.mac_address || '');
      const deviceKey = String(body.device_key || body.key || body.appPassword || body.pairingCode || '').trim();
      const productKey = String(body.appId || body.product || body.app_id || 'ibo_play').trim();
      const actionStage = String(body.acao || body.stage || (body.finalActivation ? 'ativacao_final' : 'criar_teste')).toLowerCase();
      const autoDetect = false; // Auto-detect desativado para garantir escolha do revendedor

      if (!mac || mac.length < 12) {
        return sendJson(req, res, 400, { error: 'Endereço MAC válido do dispositivo é obrigatório.' });
      }

      const searchLogin = String(body.login_usuario || body.username || body.id || body.customerId || '').trim().toLowerCase();
      const targetUser = searchLogin
        ? (proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin))
        : null;

      const streamDns = proPanelService.defaultStreamDns;
      const encU = encodeURIComponent(targetUser ? targetUser.username : (searchLogin || 'cliente'));
      const encP = encodeURIComponent(targetUser ? (targetUser.plainPasswordPreview || targetUser.username) : (body.password || '123456'));
      const m3uUrl = body.playlist_url || `http://${streamDns}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`;
      const pinCode = String(body.pin_code || body.pin || '0000').trim();

      let prod = resolveProduct(productKey) || resolveProduct('ibo_play');

      // Stage 2: Final 1-Year Activation on Official IBOSOL API
      if (actionStage === 'ativacao_final' || actionStage === 'api2' || body.finalActivation === true) {
        let evalResult;
        try {
          const act = await ibosolDirectClient.activateApp(mac, prod.key);
          console.log(`[FinalActivation] Ativação anual oficial IBOSOL para ${mac}:`, JSON.stringify(act));
          evalResult = { activated: true, activation_result: act };
        } catch (actErr) {
          console.error(`[FinalActivation] Erro na ativação anual IBOSOL para ${mac}:`, actErr.message);
          evalResult = { activated: false, error: actErr.message };
        }

        const exp1Year = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
        const deviceRecord = {
          mac,
          deviceKey,
          appId: prod.key,
          appName: `${prod.name} (Anual)`,
          priceCredits: prod.price_credits,
          pinCode,
          stage: 'ACTIVE_1_YEAR',
          status: 'active',
          activatedAt: new Date().toISOString(),
          expiresAt: exp1Year
        };

        if (targetUser) {
          const devices = Array.isArray(targetUser.partnerDevices) ? [...targetUser.partnerDevices] : [];
          const idx = devices.findIndex(d => formatMac(d.mac || '') === mac);
          if (idx >= 0) devices[idx] = deviceRecord;
          else devices.push(deviceRecord);
          await proPanelService.updateUser(targetUser.id, {
            partnerApp: deviceRecord,
            partnerDevices: devices
          }, actor);
        }

        return sendJson(req, res, 200, {
          success: true,
          api_executada: 'API_2_ATIVACAO_FINAL',
          message: `Ativação Anual (1 Ano) processada para ${prod.name} no MAC ${mac}!`,
          activation: deviceRecord,
          details: evalResult
        });
      }

      // Stage 1 (Default): API 1 — Inject M3U Playlist with PIN 0000 + Start 7-Day Free Trial (0 AtiveApp credits spent!)
      const trialResult = await trialManager.registerTrial({
        mac_address: mac,
        device_key: deviceKey,
        product: prod.key,
        playlist_name: body.playlist_name || 'TV FAST PRO',
        playlist_url: m3uUrl,
        pin_code: pinCode,
        protect_pin: true,
        customer_name: targetUser ? targetUser.name : (body.customer_name || searchLogin),
        customer_id: targetUser ? targetUser.username : searchLogin,
        reseller_id: actor.username || 'andre2056',
        user_account_active: true,
        inject_playlist_now: true,
        auto_detect_app: autoDetect,
        dry_run: Boolean(body.dry_run)
      });

      if (trialResult.trial && trialResult.trial.product) {
        prod = resolveProduct(trialResult.trial.product) || prod;
      }

      const exp7Days = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      const deviceRecord = {
        mac,
        deviceKey,
        appId: prod.key,
        appName: `${prod.name} (Trial 7d • PIN ${pinCode})`,
        priceCredits: prod.price_credits,
        pinCode,
        stage: 'TRIAL_7_DAYS',
        status: 'active',
        isTrial: true,
        activatedAt: new Date().toISOString(),
        expiresAt: exp7Days
      };

      if (targetUser) {
        const devices = Array.isArray(targetUser.partnerDevices) ? [...targetUser.partnerDevices] : [];
        const idx = devices.findIndex(d => formatMac(d.mac || '') === mac);
        if (idx >= 0) devices[idx] = deviceRecord;
        else devices.push(deviceRecord);
        await proPanelService.updateUser(targetUser.id, {
          partnerApp: deviceRecord,
          partnerDevices: devices
        }, actor);
      }

      return sendJson(req, res, 200, {
        success: true,
        api_executada: 'API_1_CRIAR_CLIENTE_TESTE_7_DIAS',
        message: `Lista M3U injetada com PIN ${pinCode} no ${prod.name} (${mac}) + Controle de 7 Dias iniciado com sucesso!`,
        activation: deviceRecord,
        trial: trialResult.trial,
        playlist_injection: trialResult.playlist_injection
      });
    }

    // Revoke / Remove IBOSOL Partner App from Client (Also wipes M3U from TV with PIN 0000!)
    if ((pathname === '/api/v1/partner-apps/revoke' || pathname === '/api/v1/partner-apps/remove') && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticação necessária.' });
      const body = await readJsonBody(req);
      const searchLogin = String(body.username || body.login_usuario || body.customerId || '').trim().toLowerCase();
      const targetUser = searchLogin
        ? (proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin))
        : null;

      const mac = formatMac(body.mac || targetUser?.partnerApp?.mac || '');
      if (mac && mac.length >= 12) {
        await trialManager.removeTrialPlaylist(mac, { dry_run: Boolean(body.dry_run) }).catch(() => null);
      }

      if (targetUser) {
        let devices = Array.isArray(targetUser.partnerDevices) ? [...targetUser.partnerDevices] : [];
        if (mac) {
          devices = devices.filter(d => formatMac(d.mac || '') !== mac);
        } else {
          devices = [];
        }
        await proPanelService.updateUser(targetUser.id, {
          partnerApp: devices[0] || null,
          partnerDevices: devices
        }, actor);
      }

      return sendJson(req, res, 200, {
        success: true,
        message: `Dispositivo IBOSOL (${mac || searchLogin}) desvinculado e playlist removida da TV com sucesso!`
      });
    }

    // =========================================================================
    // UNIVERSAL PANEL DISPATCHER: POST /api/v1/user.php
    // =========================================================================
    if ((pathname === '/api/v1/user.php' || pathname === '/api/create_user.php' || pathname === '/api/v1/user') && req.method === 'POST') {
      const body = await readJsonBody(req);
      const action = String(body.action || 'resumo').toLowerCase().trim();

      // Action 20: Authenticate Reseller via user.php (with Rate Limit protection)
      if (action === 'validar_revenda' || action === 'login_revenda' || action === 'auth_reseller' || action === 'autenticar_revenda') {
        const username = body.login_usuario || body.username;
        const password = body.senha_usuario || body.password;
        const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
        const clientIp = String(rawIp).split(',')[0].trim();

        const rateCheck = checkLoginRateLimit(clientIp, username);
        if (rateCheck.blocked) {
          return sendJson(req, res, 429, {
            status: 'error',
            message: `Muitas tentativas de login incorretas. Tente novamente em ${Math.ceil(rateCheck.retryAfter / 60)} minuto(s).`,
            error: 'Rate limit excedido. Conta bloqueada temporariamente para proteção contra força bruta.'
          }, false, { 'Retry-After': String(rateCheck.retryAfter) });
        }

        const authRes = proPanelService.authenticateResellerOrAdmin(username, password, clientIp);
        if (!authRes.success) {
          recordFailedLogin(clientIp, username);
          return sendJson(req, res, 401, { status: 'error', message: authRes.error });
        }
        clearLoginAttempts(clientIp, username);
        return sendJson(req, res, 200, {
          status: 'success',
          ...authRes
        });
      }

      // REVELAR SENHA SOB DEMANDA (AUDITADO)
      if (action === 'revelar_senha' || action === 'obter_acesso' || action === 'reveal_password') {
        const actor = proPanelService.resolveActorFromRequest(req);
        if (!actor) {
          return sendJson(req, res, 401, { status: 'error', message: 'Sessão inválida. Faça login novamente.' });
        }
        const targetId = body.id || body.login_usuario || body.username;
        const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
        const clientIp = String(rawIp).split(',')[0].trim();
        try {
          const revealed = proPanelService.revealUserPassword(targetId, actor, clientIp);
          return sendJson(req, res, 200, { status: 'success', ...revealed });
        } catch (err) {
          return sendJson(req, res, 403, { status: 'error', message: err.message });
        }
      }

      // All other user.php actions require an authenticated Pro session or Pro API key
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) {
        return sendJson(req, res, 401, {
          status: 'error',
          message: 'Sessão inválida ou expirada no IBOSOL PRO SUITE. Faça login novamente.'
        });
      }

      // 1. RESUMO
      if (action === 'resumo' || action === 'status' || action === 'me') {
        const isFiltered = actor.role !== 'admin';
        const myUsers = proPanelService.getUsers(isFiltered ? actor.id : null, true, { role: 'client' });
        const nowTime = Date.now();
        const activeCount = myUsers.filter(u => u.status === 'active' && (!u.expiresAt || new Date(u.expiresAt).getTime() > nowTime)).length;
        const isUnlimited = actor.role === 'admin' || Boolean(actor.unlimitedCredits);
        const tierInfo = resolveCreditPriceByQuantity(Math.max(1, activeCount));

        return sendJson(req, res, 200, {
          status: 'success',
          codename: 'IBOSOL PRO SUITE',
          usuario: actor.username,
          role: actor.role,
          is_admin: actor.role === 'admin',
          is_master: actor.role === 'admin' || Boolean(actor.is_master),
          is_franchise_master: actor.role === 'admin' || Boolean(actor.is_master),
          franchise_owner: 'Administração PRO',
          creditos: isUnlimited ? 'ilimitado' : Number(actor.credits || 0),
          creditos_ilimitados: isUnlimited,
          unlimited_credits: isUnlimited,
          monthly_cost: Number(activeCount * tierInfo.unit_price_brl),
          unit_credit_price: tierInfo.unit_price_brl,
          total_clientes: myUsers.length,
          clientes_ativos: activeCount
        });
      }

      // 2. LISTAR LISTAS / BOUQUETS
      if (action === 'listar_listas' || action === 'listas') {
        return sendJson(req, res, 200, {
          status: 'success',
          listas: [
            { id: 'bq_completo', nome: 'GRADE COMPLETA PRO (CANAIS + VOD + SÉRIES)', padrao: true },
            { id: 'bq_sem_adultos', nome: 'COMPLETO SEM ADULTOS', padrao: false }
          ]
        });
      }

      // 3. CONEXÕES ATIVAS
      if (action === 'conexoes' || action === 'conexoes_ativas' || action === 'live_connections') {
        return sendJson(req, res, 200, { status: 'success', total: 0, conexoes: [] });
      }

      // 4. LISTAR CLIENTES
      if (action === 'listar' || action === 'list' || action === 'listar_clientes' || action === 'clientes') {
        const isFiltered = actor.role !== 'admin';
        const filters = {
          role: body.role || 'client',
          scope: body.scope,
          search: body.search || body.busca || body.q,
          status: body.status
        };
        const users = proPanelService.getUsers(isFiltered ? actor.id : null, true, filters);
        return sendJson(req, res, 200, {
          status: 'success',
          total: users.length,
          usuarios: users.map(u => proPanelService.formatUserForApi(u))
        });
      }

      // 5. BUSCAR CLIENTE
      if (action === 'buscar' || action === 'find') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const u = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!u) return sendJson(req, res, 404, { status: 'error', message: 'Cliente não encontrado.' });
        return sendJson(req, res, 200, { status: 'success', usuario: proPanelService.formatUserForApi(u) });
      }

      // 6. CRIAR CLIENTE
      // 6. CRIAR CLIENTE / TESTE (SEMPRE 0 CRÉDITOS NA CRIAÇÃO!)
      if (action === 'criar' || action === 'create') {
        const username = body.login_usuario || body.username;
        const password = body.senha_usuario || body.password;
        const name = body.nome_usuario || body.name || username;
        // STRICT RULE: Telas maximas por cliente = 1
        const maxConnections = 1;
        const whatsapp = body.whatsapp || body.telefone || '';
        const notes = body.notas || body.notes || 'Criado no IBOSOL PRO SUITE';
        const bouquetId = body.id_lista || body.bouquet_id || 'bq_completo';

        // Suporte a vinculação direta de App Parceiro IBOSOL na criação
        const rawMac = body.mac || body.mac_address || (body.partner_app && body.partner_app.mac) || (body.partnerApp && body.partnerApp.mac) || '';
        const formattedMac = formatMac(rawMac);
        const hasPartnerApp = formattedMac && formattedMac.length >= 12;

        let expiresAt = body.vencimento || body.expiresAt;
        if (!expiresAt && body.horas) {
          expiresAt = new Date(Date.now() + parseInt(body.horas, 10) * 3600 * 1000).toISOString();
        } else if (!expiresAt && body.dias) {
          expiresAt = new Date(Date.now() + parseInt(body.dias, 10) * 24 * 3600 * 1000).toISOString();
        } else if (!expiresAt) {
          // Se tiver app parceiro vinculado, 7 dias grátis de teste do app; senão 4 horas (teste padrão)
          const defaultHours = hasPartnerApp ? 168 : 4;
          expiresAt = new Date(Date.now() + defaultHours * 3600 * 1000).toISOString();
        }

        let partnerAppRecord = null;
        if (hasPartnerApp) {
          const deviceKey = String(body.device_key || body.deviceKey || (body.partner_app && body.partner_app.deviceKey) || '').trim();
          const productKey = String(body.app_id || body.appId || (body.partner_app && body.partner_app.appId) || 'ibo_play').trim();
          const pinCode = String(body.pin || body.pin_code || '0000').trim();
          const prod = resolveProduct(productKey) || resolveProduct('ibo_play');

          const streamDns = proPanelService.defaultStreamDns;
          const encU = encodeURIComponent(username);
          const encP = encodeURIComponent(password);
          const m3uUrl = `http://${streamDns}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`;

          const ibosolAppMap = {
            'iboxx_player': 13, 'ibo_play': 22, 'ibo_pro': 1, 'bob_player': 3, 'bob_pro': 15,
            'mac_player': 4, 'all_player': 6, 'virginia': 5, 'hush_play': 7, 'ktn_player': 8,
            'family_player': 9, 'iboss_player': 10, 'king4k_player': 11, 'ibo_stb': 12,
            'bob_premium': 16, 'flixnet': 18, 'smartone_pro': 19, 'cr_player': 21,
            'hq_player': 24, 'messi_tv': 25, 'ibosol_player': 17, 'ibo_vpn': 20, 'duplex': 14
          };
          const targetAppId = ibosolAppMap[prod.key] || 1;
          const appPlatformName = prod.name.split(' ')[0].toUpperCase();

          let appStatus = 'unknown';
          let appExpireDate = null;
          let daysRemaining = 0;
          let trial2DaysActivated = false;

          try {
            const checkData = await ibosolDirectClient.checkDeviceStatus(formattedMac, targetAppId);
            if (checkData && checkData.device) {
              appStatus = checkData.status || 'unknown';
              appExpireDate = checkData.device.expire_date;
              if (appExpireDate) {
                const expMs = new Date(appExpireDate).getTime();
                daysRemaining = Math.max(0, Math.ceil((expMs - Date.now()) / (24 * 3600 * 1000)));
              }
            }

            // REGRA INTELIGENTE IBOSOL:
            // Se o MAC está vencido/expirado (ou sem dias restantes), ativa automaticamente o teste de 2 dias da IBOSOL
            if (daysRemaining <= 0 || appStatus === 'expired') {
              console.log(`[SmartTrial] MAC ${formattedMac} está expirado/sem teste ativo no app. Tentando teste oficial de 2 dias...`);
              try {
                const trialRes = await ibosolDirectClient.activateTrial(formattedMac, targetAppId, appPlatformName);
                if (trialRes && trialRes.status) {
                  trial2DaysActivated = true;
                  daysRemaining = 2;
                  appStatus = 'trial_2_days';
                  console.log(`[SmartTrial] Teste oficial de 2 dias ativado com sucesso para o MAC ${formattedMac}!`);
                }
              } catch (tErr) {
                console.warn(`[SmartTrial] Não foi possível ativar 2 dias (pode já ter usado):`, tErr.message);
              }
            } else {
              console.log(`[SmartTrial] MAC ${formattedMac} já possui teste/ativação ativa (${daysRemaining} dias restantes). Aproveitando período existente.`);
            }
          } catch (chkErr) {
            console.warn(`[SmartTrial] Aviso ao consultar MAC na IBOSOL:`, chkErr.message);
          }

          // Injeção direta e imediata da Playlist XC na IBOSOL Oficial
          try {
            await ibosolDirectClient._fetch('https://backend-apis.ibosol.com/api/save-playlist', {
              method: 'POST',
              headers: ibosolDirectClient.getHeaders({ 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                mac_address: formattedMac,
                app_id: targetAppId,
                playlist_name: 'TV FAST PRO',
                playlist_type: 'xc',
                playlist_url: `http://${streamDns}`,
                username: username,
                password: password,
                protect: '1',
                pin: pinCode || '0000',
                app_platform: appPlatformName,
                app_url: 'https://ibosol.com'
              })
            });
            console.log(`[IBOSOL-PRO] Playlist XC injetada com sucesso na IBOSOL para MAC ${formattedMac}`);
          } catch(ibErr) {
            console.warn(`[IBOSOL-PRO] Erro ao injetar na IBOSOL Oficial:`, ibErr.message);
          }

          partnerAppRecord = {
            mac: formattedMac,
            deviceKey,
            appId: prod.key,
            appName: prod.name,
            priceCredits: (daysRemaining > 330) ? 0.5 : 1.0,
            pinCode,
            alreadyActive: daysRemaining > 330,
            daysRemaining: daysRemaining,
            trialType: trial2DaysActivated ? 'TRIAL_2_DAYS_IBOSOL' : (daysRemaining > 0 ? 'TRIAL_APP_BUILTIN' : 'EXPIRED'),
            stage: daysRemaining > 330 ? 'ACTIVE_PREVIOUS' : (trial2DaysActivated ? 'TRIAL_2_DAYS' : 'TRIAL_7_DAYS'),
            status: 'active',
            activatedAt: new Date().toISOString()
          };

        }

        const finalPartnerApp = partnerAppRecord || (body.partner_app || body.partnerApp || null);
        const newUser = await proPanelService.createUser({
          username,
          password,
          name,
          role: 'client',
          isTest: true,
          maxConnections,
          expiresAt,
          whatsapp,
          notes,
          bouquetId,
          partnerApp: finalPartnerApp,
          partner_app: finalPartnerApp,
          partnerDevices: partnerAppRecord ? [partnerAppRecord] : (finalPartnerApp ? [finalPartnerApp] : []),
          resellerId: body.reseller_id || body.reseller_username || actor.id,
          subscriptionValue: Number(body.subscription_value || body.subscriptionValue || 35)
        }, actor);

        
        const freshActor = proPanelService.getUserById(actor.id) || actor;
        return sendJson(req, res, 201, {
          status: 'success',
          message: hasPartnerApp
            ? 'Cliente PRO criado com sucesso (0 créditos) e Aplicativo Parceiro IBOSOL vinculado com lista M3U injetada!'
            : 'Cliente PRO criado com sucesso (0 créditos utilizados - Teste Inicial)!',
          creditos_debitados: 0,
          creditos_restantes: freshActor.role === 'admin' || freshActor.unlimitedCredits ? 'ilimitado' : freshActor.credits,
          partner_app: partnerAppRecord || finalPartnerApp,
          usuario: proPanelService.formatUserForApi(newUser)
        });
      }

      // 7. TESTE RÁPIDO
      if (action === 'teste' || action === 'quick_test') {
        const durationHours = parseInt(body.horas || body.durationHours || '4', 10);
        const testUser = await proPanelService.createQuickTest({
          durationHours,
          name: body.nome_usuario || body.name || 'Cliente Teste PRO',
          customUsername: body.login_usuario || body.username || '',
          customPassword: body.senha_usuario || body.password || '',
          bouquetId: body.id_lista || body.bouquet_id || 'bq_completo',
          resellerId: body.reseller_id || body.reseller_username || actor.id,
          whatsapp: body.whatsapp || ''
        }, actor);

        return sendJson(req, res, 201, {
          status: 'success',
          message: `Teste PRO de ${durationHours} horas gerado com sucesso (0 créditos)!`,
          creditos_debitados: 0,
          usuario: proPanelService.formatUserForApi(testUser)
        });
      }

      // 8. RENOVAR CLIENTE (COM TABELA OFICIAL DE DESCONTOS)
      if (action === 'renovar' || action === 'renew') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!user) return sendJson(req, res, 404, { status: 'error', message: 'Cliente não encontrado.' });

        const reqMonths = body.meses ? parseInt(body.meses, 10) : (body.dias ? Math.max(1, Math.round(parseInt(body.dias, 10) / 30)) : 1);
        let expiresAt = body.vencimento || body.expiresAt;
        if (!expiresAt) {
          const curMs = (user.expiresAt && new Date(user.expiresAt).getTime() > Date.now()) ? new Date(user.expiresAt).getTime() : Date.now();
          const addDays = body.dias ? parseInt(body.dias, 10) : (reqMonths * 30);
          expiresAt = new Date(curMs + addDays * 24 * 3600 * 1000).toISOString();
        }

        const updated = await proPanelService.renewUser(user.id, {
          expiresAt,
          months: reqMonths,
          // STRICT RULE: Telas maximas por cliente = 1
          maxConnections: 1
        }, actor);

        // =========================================================================
        // REGRA OFICIAL DE RENOVAÇÃO DO APP PARCEIRO:
        // Se o cliente possui um app parceiro e o app for vencer em menos de 30 dias
        // (ex: teste de 2/7 dias, ou menos de 30 dias restantes), renova o app durante 1 ANO (365 dias)!
        // =========================================================================
        let finalPartnerApp = updated.partnerApp || updated.partner_app || user.partnerApp || user.partner_app || null;
        if (finalPartnerApp && finalPartnerApp.mac) {
          const formattedMac = formatMac(finalPartnerApp.mac);
          const currentDaysRemaining = finalPartnerApp.daysRemaining !== undefined
            ? Number(finalPartnerApp.daysRemaining)
            : (finalPartnerApp.expiresAt
                ? Math.ceil((new Date(finalPartnerApp.expiresAt).getTime() - Date.now()) / (24 * 3600 * 1000))
                : 0);

          // Se faltam 30 dias ou menos (ou se já expirou / teste inicial)
          if (currentDaysRemaining <= 30 || finalPartnerApp.stage !== 'ACTIVE_1_YEAR' || !finalPartnerApp.alreadyActive) {
            console.log(`[RenewPartnerApp] App ${finalPartnerApp.appName || finalPartnerApp.appId} (${formattedMac}) do cliente ${user.username} tem ${currentDaysRemaining} dias restantes (<= 30 dias). Renovando aplicativo durante 1 ANO...`);

            const prod = resolveProduct(finalPartnerApp.appId || finalPartnerApp.appName) || resolveProduct('ibo_play');
            const pinCode = String(finalPartnerApp.pinCode || finalPartnerApp.pin || '0000').trim();
            const deviceKey = String(finalPartnerApp.deviceKey || finalPartnerApp.key || '').trim();
            const streamDns = proPanelService.defaultStreamDns;
            const encU = encodeURIComponent(user.username);
            const encP = encodeURIComponent(user.plainPasswordPreview || user.password || '123456');
            const m3uUrl = `http://${streamDns}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`;

            try {
              const ibosolRes = await ibosolDirectClient.activateApp(formattedMac, prod.key);
              console.log(`[RenewPartnerApp] Ativação anual oficial realizada com sucesso na IBOSOL para ${formattedMac}:`, JSON.stringify(ibosolRes));
            } catch (actErr) {
              console.warn(`[RenewPartnerApp] Erro na ativação de 1 ano IBOSOL:`, actErr.message);
            }

            const exp1Year = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
            const newDeviceRecord = {
              ...finalPartnerApp,
              mac: formattedMac,
              deviceKey,
              appId: prod.key,
              appName: prod.name.includes('(Anual)') ? prod.name : `${prod.name} (Anual)`,
              priceCredits: prod.price_credits || 1.0,
              pinCode,
              stage: 'ACTIVE_1_YEAR',
              status: 'active',
              alreadyActive: true,
              daysRemaining: 365,
              activatedAt: new Date().toISOString(),
              expiresAt: exp1Year
            };

            const devices = Array.isArray(user.partnerDevices) ? [...user.partnerDevices] : [];
            const idx = devices.findIndex(d => formatMac(d.mac || '') === formattedMac);
            if (idx >= 0) devices[idx] = newDeviceRecord;
            else devices.push(newDeviceRecord);

            await proPanelService.updateUser(user.id, {
              partnerApp: newDeviceRecord,
              partnerDevices: devices
            }, actor);

            finalPartnerApp = newDeviceRecord;
            updated.partnerApp = newDeviceRecord;
            updated.partner_app = newDeviceRecord;
            updated.partnerDevices = devices;

            // Injetar / sincronizar playlist XC no app oficial IBOSOL
            try {
              const ibosolAppMap = {
                'iboxx_player': 13, 'ibo_play': 22, 'ibo_pro': 1, 'bob_player': 3, 'bob_pro': 15,
                'mac_player': 4, 'all_player': 6, 'virginia': 5, 'hush_play': 7, 'ktn_player': 8,
                'family_player': 9, 'iboss_player': 10, 'king4k_player': 11, 'ibo_stb': 12,
                'bob_premium': 16, 'flixnet': 18, 'smartone_pro': 19, 'cr_player': 21,
                'hq_player': 24, 'messi_tv': 25, 'ibosol_player': 17, 'ibo_vpn': 20, 'duplex': 14
              };
              const targetAppId = ibosolAppMap[prod.key] || 1;
              await ibosolDirectClient._fetch('https://backend-apis.ibosol.com/api/save-playlist', {
                method: 'POST',
                headers: ibosolDirectClient.getHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                  mac_address: formattedMac,
                  app_id: targetAppId,
                  playlist_name: 'TV FAST PRO',
                  playlist_type: 'xc',
                  playlist_url: `http://${streamDns}`,
                  username: user.username,
                  password: user.plainPasswordPreview || user.password,
                  protect: '1',
                  pin: pinCode || '0000',
                  app_platform: (prod.name || 'IBO').split(' ')[0].toUpperCase(),
                  app_url: 'https://ibosol.com',
                  active: '1'
                })
              });
            } catch (plErr) {
              console.warn('[RenewPartnerApp] Aviso ao sincronizar playlist no app:', plErr.message);
            }
          }
        }


        
        const freshActor = proPanelService.getUserById(actor.id) || actor;
        const appRenewNote = (finalPartnerApp && finalPartnerApp.stage === 'ACTIVE_1_YEAR' && finalPartnerApp.daysRemaining >= 330) ? ' + App Parceiro renovado por 1 Ano!' : '';
        return sendJson(req, res, 200, {
          status: 'success',
          message: `Cliente PRO renovado por ${updated.renewedMonths || reqMonths} mês(es) com sucesso (${updated.creditCost} crédito(s) utilizado(s))${appRenewNote}!`,
          creditos_utilizados: updated.creditCost,
          creditos_restantes: freshActor.role === 'admin' || freshActor.unlimitedCredits ? 'ilimitado' : freshActor.credits,
          partner_app: finalPartnerApp,
          usuario: proPanelService.formatUserForApi(updated)
        });
      }

      // 9. EDITAR CLIENTE (Atualiza dados e REENVIA a lista atualizada para o app parceiro ativo)
      if (action === 'editar' || action === 'editar_usuario' || action === 'update') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!user) return sendJson(req, res, 404, { status: 'error', message: 'Cliente não encontrado.' });

        const updated = await proPanelService.updateUser(user.id, {
          name: body.nome_usuario !== undefined ? body.nome_usuario : body.name,
          password: body.senha_usuario || body.password,
          // STRICT RULE: Telas maximas por cliente = 1
          maxConnections: 1,
          bouquetId: body.bouquet_id || body.id_lista,
          whatsapp: body.whatsapp,
          notes: body.notas !== undefined ? body.notas : body.notes,
          subscriptionValue: body.subscription_value !== undefined ? body.subscription_value : body.subscriptionValue
        }, actor);

        // Se o cliente possui app parceiro ativo, REENVIA a lista atualizada
        const partner = updated.partnerApp || updated.partner_app || (Array.isArray(updated.partnerDevices) && updated.partnerDevices[0]) || null;
        const linkedMac = partner?.mac || updated.mac || user.mac;
        let partnerResent = false;
        let partnerMessage = '';

        if (linkedMac) {
          const streamDns = proPanelService.defaultStreamDns || 'dnspro.tv-fast.com';
          const currentPass = updated.plainPasswordPreview || user.plainPasswordPreview || user.password;
          const encU = encodeURIComponent(updated.username);
          const encP = encodeURIComponent(currentPass);
          const updatedM3uUrl = `http://${streamDns}/get.php?username=${encU}&password=${encP}&type=m3u_plus&output=ts`;
          const prodKey = partner?.appId || partner?.product || 'iboplayer';
          const deviceKey = partner?.deviceKey || partner?.key || '';
          const pinCode = partner?.pinCode || '0000';

          try {
            console.log(`[IBOSOL-PRO] Reenviando lista M3U atualizada para app parceiro ${prodKey} (MAC: ${linkedMac}) do cliente ${updated.username}...`);
            const iboRes = await iboClient.addPlaylist({
              mac_address: linkedMac,
              product: prodKey,
              device_key: deviceKey,
              playlist_name: 'TV FAST PRO',
              playlist_url: updatedM3uUrl,
              protect_pin: true,
              pin_code: pinCode,
              auto_detect_app: false
            });
            partnerResent = true;
            partnerMessage = ` Lista M3U reenviada e sincronizada no app parceiro (${linkedMac})!`;
            console.log(`[IBOSOL-PRO] Lista reenviada com sucesso para ${linkedMac}:`, iboRes?.message || 'OK');
          } catch (appErr) {
            console.warn(`[IBOSOL-PRO] Aviso ao reenviar lista para app parceiro ${linkedMac}:`, appErr.message);
          }

          try {
            await trialManager.reactivateCustomer(linkedMac, {
              playlist_url: updatedM3uUrl,
              playlist_name: 'TV FAST PRO',
              pin_code: pinCode
            }).catch(() => null);
          } catch (tErr) {}

          if (updated.partnerApp) {
            updated.partnerApp.lastResentAt = new Date().toISOString();
            updated.partnerApp.playlistUrl = updatedM3uUrl;
            proPanelService.saveUsers();
          }
        }

        return sendJson(req, res, 200, {
          status: 'success',
          message: `Cliente atualizado com sucesso!${partnerMessage}`,
          partner_app_resent: partnerResent,
          usuario: proPanelService.formatUserForApi(updated)
        });
      }

      // 10. BLOQUEAR CLIENTE OU REVENDEDOR EM CASCATA
      if (action === 'bloquear' || action === 'block' || action === 'bloquear_subrevenda') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!user) return sendJson(req, res, 404, { status: 'error', message: 'Usuário não encontrado.' });

        if (user.role === 'reseller') {
          // Bloqueia revendedor, sub-revendas e todos os clientes da árvore
          const cascadeRes = await proPanelService.setResellerHierarchyStatus(user.id, 'suspended', actor);
          // Remove playlists IBOSOL de todos os clientes afetados
          for (const c of cascadeRes.affectedClients) {
            if (c.mac) {
              await trialManager.removeTrialPlaylist(c.mac, {}).catch(() => null);
            }
          }
          return sendJson(req, res, 200, {
            status: 'success',
            message: `Revenda ${user.username}, ${cascadeRes.affectedSubresellers.length} sub-revenda(s) e ${cascadeRes.affectedClients.length} cliente(s) bloqueados com sucesso!`,
            status_usuario: 'suspended',
            cascade: cascadeRes
          });
        }

        const updated = await proPanelService.updateUser(user.id, { status: 'suspended' }, actor);
        const linkedMac = updated.partnerApp?.mac || updated.mac;
        if (linkedMac) {
          await trialManager.removeTrialPlaylist(linkedMac, {}).catch(() => null);
        }
        return sendJson(req, res, 200, { status: 'success', message: 'Usuário bloqueado com sucesso.', status_usuario: updated.status });
      }

      // 11. DESBLOQUEAR CLIENTE OU REVENDEDOR EM CASCATA
      if (action === 'desbloquear' || action === 'unblock' || action === 'desbloquear_subrevenda') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!user) return sendJson(req, res, 404, { status: 'error', message: 'Usuário não encontrado.' });

        if (user.role === 'reseller') {
          // Desbloqueia revendedor, sub-revendas e todos os clientes da árvore
          const cascadeRes = await proPanelService.setResellerHierarchyStatus(user.id, 'active', actor);
          // Re-injeta playlists IBOSOL de todos os clientes afetados
          for (const c of cascadeRes.affectedClients) {
            if (c.mac) {
              const fullClient = proPanelService.getUserById(c.id);
              if (fullClient) {
                const formatted = proPanelService.formatUserForApi(fullClient);
                await trialManager.reactivateCustomer(c.mac, {
                  playlist_url: formatted.m3u_url,
                  playlist_name: 'TV FAST PRO',
                  pin_code: '0000'
                }).catch(() => null);
              }
            }
          }
          return sendJson(req, res, 200, {
            status: 'success',
            message: `Revenda ${user.username}, ${cascadeRes.affectedSubresellers.length} sub-revenda(s) e ${cascadeRes.affectedClients.length} cliente(s) desbloqueados com sucesso!`,
            status_usuario: 'active',
            cascade: cascadeRes
          });
        }

        const updated = await proPanelService.updateUser(user.id, { status: 'active' }, actor);
        const linkedMac = updated.partnerApp?.mac || updated.mac;
        if (linkedMac) {
          const formatted = proPanelService.formatUserForApi(updated);
          await trialManager.reactivateCustomer(linkedMac, {
            playlist_url: formatted.m3u_url,
            playlist_name: 'TV FAST PRO',
            pin_code: '0000'
          }).catch(() => null);
        }
        return sendJson(req, res, 200, {
          status: 'success',
          message: 'Usuário desbloqueado e reativado com sucesso!',
          status_usuario: updated.status,
          usuario: proPanelService.formatUserForApi(updated)
        });
      }

      // 12. DELETAR USUÁRIO OU SUB-REVENDA EM CASCATA
      if (action === 'deletar' || action === 'excluir' || action === 'delete' || action === 'deletar_subrevenda') {
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (!user) return sendJson(req, res, 404, { status: 'error', message: 'Usuário não encontrado.' });

        if (user.role === 'reseller') {
          // Exclusão completa em cascata de todas as sub-revendas e clientes subordinados
          const cascadeRes = await proPanelService.deleteResellerCascade(user.id, actor);
          for (const c of cascadeRes.deletedClients) {
            if (c.mac) {
              await trialManager.removeTrialPlaylist(c.mac, {}).catch(() => null);
            }
          }
          return sendJson(req, res, 200, {
            status: 'success',
            message: `Revenda ${user.username}, ${cascadeRes.deletedSubresellersCount} sub-revenda(s) e ${cascadeRes.deletedClientsCount} cliente(s) foram excluídos permanentemente.`,
            cascade: cascadeRes
          });
        }

        const linkedMac = user.partnerApp?.mac || user.mac;
        if (linkedMac) {
          await trialManager.removeTrialPlaylist(linkedMac, {}).catch(() => null);
        }
        const result = await proPanelService.deleteUser(user.id, actor);
        return sendJson(req, res, 200, { status: 'success', message: `Usuário ${result.deletedUser} removido com sucesso.` });
      }

      // 13. SUB-REVENDAS: LISTAR, CRIAR, TRANSFERIR CRÉDITOS, HIERARQUIA, CHAVES API
      if (action === 'listar_subrevendas' || action === 'list_subresellers') {
        const directOnly = body.direto_apenas === true || body.direct_only === true;
        const list = proPanelService.getSubResellers(actor.id, directOnly);
        return sendJson(req, res, 200, { status: 'success', total: list.length, subrevendas: list });
      }

      if (action === 'criar_subrevenda' || action === 'create_subreseller') {
        const newSub = await proPanelService.createUser({
          username: body.login_usuario || body.username,
          password: body.senha_usuario || body.password,
          name: body.nome_usuario || body.name || body.login_usuario,
          role: 'reseller',
          credits: parseInt(body.creditos || '0', 10),
          whatsapp: body.whatsapp || '',
          notes: body.notas || body.notes || 'Revenda PRO'
        }, actor);

        
        const freshActor = proPanelService.getUserById(actor.id) || actor;
        return sendJson(req, res, 201, {
          status: 'success',
          message: 'Revenda PRO criada com sucesso!',
          creditos_restantes: freshActor.role === 'admin' || freshActor.unlimitedCredits ? 'ilimitado' : freshActor.credits,
          subrevenda: {
            id: newSub.id,
            login_usuario: newSub.username,
            nome_usuario: newSub.name,
            creditos: newSub.credits,
            whatsapp: newSub.whatsapp,
            status: newSub.status,
            criado_em: newSub.createdAt
          }
        });
      }

      if (action === 'creditos_subrevenda' || action === 'transferir_creditos') {
        if (actor.isApiKey) {
          return sendJson(req, res, 403, { status: 'error', message: 'Transferência de créditos não permitida via API Key. Requer sessão autenticada.' });
        }
        const searchLogin = String(body.login_usuario || body.username || body.id || '').trim().toLowerCase();
        const targetObj = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
        if (targetObj && targetObj.id === actor.id) {
          return sendJson(req, res, 400, { status: 'error', message: 'Não é permitido transferir créditos para si mesmo.' });
        }
        const amount = parseInt(body.quantidade !== undefined ? body.quantidade : body.creditos, 10);
        const result = proPanelService.transferCredits(actor.id, searchLogin, amount);
        return sendJson(req, res, 200, {
          status: 'success',
          message: amount > 0 ? `${amount} crédito(s) transferido(s) com sucesso!` : `${Math.abs(amount)} crédito(s) recolhido(s) com sucesso!`,
          ...result
        });
      }

      if (action === 'hierarquia' || action === 'hierarchy' || action === 'tree') {
        const tree = proPanelService.getHierarchyTree(actor.id);
        return sendJson(req, res, 200, { status: 'success', hierarquia: tree });
      }

      if (action === 'listar_apps_parceiros' || action === 'partner_apps') {
        const apps = getIbosolAppsForPanel();
        return sendJson(req, res, 200, { status: 'success', total: apps.length, apps });
      }

      if (action === 'gerar_chave_subrevenda') {
        const searchLogin = String(body.login_usuario || body.username || actor.id).trim();
        const key = proPanelService.createApiKey(searchLogin, { name: body.nome_chave || 'Chave API PRO' }, actor);
        return sendJson(req, res, 201, { status: 'success', chave: key });
      }

      if (action === 'listar_chaves_subrevenda') {
        const keys = proPanelService.listApiKeys(null, actor);
        return sendJson(req, res, 200, { status: 'success', total: keys.length, chaves: keys });
      }

      if (action === 'revogar_chave_subrevenda') {
        const resRevoke = proPanelService.revokeApiKey(body.id_chave || body.id, actor);
        return sendJson(req, res, 200, { status: 'success', ...resRevoke });
      }

      return sendJson(req, res, 400, { status: 'error', message: `Ação '${action}' não reconhecida no IBOSOL PRO SUITE.` });
    }

    // =========================================================================
    // 1. STATUS GERAL, TELEMETRIA, OPENAPI E CONFIGURAÇÕES (IBOSOL API v2.0)
    // =========================================================================
    if (pathname === '/api/health' && isGetOrHead) {
      return sendJson(
        req,
        res,
        200,
        {
          status: 'online',
          service: 'ibosol-pro-suite',
          timestamp: new Date().toISOString()
        },
        isHead
      );
    }

    if (pathname === '/api/stats' && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor || actor.role !== 'admin') return sendJson(req, res, 401, { success: false, error: 'Acesso restrito ao Administrador Master.' }, isHead);
      const balanceInfo = await ibosolDirectClient.getCreditBalance().catch((err) => ({ error: err.message }));

      return sendJson(req, res,
        200,
        {
          sucesso: true,
          codename: 'IBOSOL PRO SUITE',
          timestamp: new Date().toISOString(),
          safe_credit_lock: cfg.safe_credit_lock,
          ibo_queue_and_telemetry: iboClient.getQueueStatus(),
          trials_and_credit_savings: trialManager.getDashboardStats(),
          ibosol_account: balanceInfo,
          catalog_summary: {
            total_apps: DEFAULT_PRODUCT_CATALOG.length,
            apps_08_credits_count: DEFAULT_PRODUCT_CATALOG.filter((p) => p.price_credits === 0.8).length,
            apps_09_credits_count: DEFAULT_PRODUCT_CATALOG.filter((p) => p.price_credits === 0.9).length
          }
        },
        isHead
      );
    }

    if (pathname === '/api/openapi.json' && isGetOrHead) {
      return sendJson(req, res, 200, buildOpenApiSpec(req.headers.host || 'painel-pro.tv-fast.com'), isHead);
    }

    if (pathname === '/api/config' && isGetOrHead) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor || actor.role !== 'admin') return sendJson(req, res, 401, { success: false, error: 'Acesso restrito ao Administrador Master.' }, isHead);
      return sendJson(req, res,
        200,
        {
          sucesso: true,
          config: {
            ...cfg,
            ativeapp_api_key_masked: cfg.ativeapp_api_key
              ? `${cfg.ativeapp_api_key.slice(0, 12)}...${cfg.ativeapp_api_key.slice(-6)}`
              : ''
          },
          products: DEFAULT_PRODUCT_CATALOG
        },
        isHead
      );
    }

    if (pathname === '/api/config' && (req.method === 'POST' || req.method === 'PUT')) {
      const body = await readJsonBody(req);
      const current = loadConfig();
      const updated = saveConfig({
        ...current,
        ...body
      });
      return sendJson(req, res, 200, {
        sucesso: true,
        message: 'Configurações salvas com sucesso!',
        config: updated
      });
    }

    if (pathname === '/api/products' && isGetOrHead) {
      return sendJson(req, res,
        200,
        {
          sucesso: true,
          total: DEFAULT_PRODUCT_CATALOG.length,
          platform_stores: IBOSOL_PLATFORM_STORES,
          by_platform: groupProductsByPlatform(DEFAULT_PRODUCT_CATALOG),
          items: DEFAULT_PRODUCT_CATALOG
        },
        isHead
      );
    }

    if (pathname === '/api/downloads' && isGetOrHead) {
      let items = [...DEFAULT_PRODUCT_CATALOG];
      if (query.app || query.product) {
        const q = String(query.app || query.product).toLowerCase();
        items = items.filter(
          (p) =>
            p.key.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            p.ibo_id.toLowerCase() === q ||
            (p.downloader_code && p.downloader_code === q)
        );
      }
      if (query.platform) {
        const plat = String(query.platform).toLowerCase();
        items = items.filter((p) => (p.platforms || []).includes(plat));
      }
      if (query.max_credits) {
        const maxC = parseFloat(query.max_credits);
        if (!Number.isNaN(maxC)) {
          items = items.filter((p) => p.price_credits !== null && p.price_credits <= maxC);
        }
      }
      return sendJson(req, res,
        200,
        {
          sucesso: true,
          total: items.length,
          platform_stores: IBOSOL_PLATFORM_STORES,
          recommended_08_credits: DEFAULT_PRODUCT_CATALOG.filter((p) => p.price_credits === 0.8),
          by_platform: groupProductsByPlatform(items),
          items
        },
        isHead
      );
    }

    if ((pathname.startsWith('/api/download/') || pathname.startsWith('/baixar/')) && isGetOrHead) {
      const targetKey = decodeURIComponent(
        pathname.replace(/^\/(api\/download|baixar)\//, '')
      )
        .trim()
        .toLowerCase();

      const directShortcuts = {
        iboplay: 'https://ibodesk.com/iboplay.apk',
        ibo_play: 'https://ibodesk.com/iboplay.apk',
        playibo: 'https://ibodesk.com/iboplay.apk',
        cr7: 'https://ibodesk.com/cr7.apk',
        cr_player: 'https://ibodesk.com/cr7.apk',
        crplayer: 'https://ibodesk.com/cr7.apk',
        ibo: 'https://ibodesk.com/iboupdate.apk',
        ibo_player: 'https://ibodesk.com/iboupdate.apk',
        ibopro: 'https://ibodesk.com/iboplayerpro.apk',
        bob: 'https://ibodesk.com/bob.apk',
        bob_player: 'https://ibodesk.com/bob.apk',
        ibox: 'https://ibodesk.com/iboxplayer.apk',
        iboxx_player: 'https://ibodesk.com/iboxplayer.apk',
        king4k: 'https://ibodesk.com/king4k.apk',
        king4k_player: 'https://ibodesk.com/king4k.apk',
        iboss: 'https://ibodesk.com/iboss.apk',
        iboss_player: 'https://ibodesk.com/iboss.apk',
        windows: 'https://ibodesk.com/iboplayerwindows.zip',
        windows_premium: 'https://ibodesk.com/ibopremiumwindows.zip',
        mac: 'https://ibodesk.com/iboplayer.dmg',
        macos: 'https://ibodesk.com/iboplayer.dmg',
        linux: 'https://ibodesk.com/ibolinux.snap',
        samsung: 'https://ibodesk.com/samsung.zip'
      };

      const prod = resolveProduct(targetKey);
      const redirectUrl =
        directShortcuts[targetKey] ||
        (prod && prod.downloader_url) ||
        (prod && prod.downloads && prod.downloads.android_apk) ||
        null;

      if (!redirectUrl) {
        return sendJson(req, res,
          404,
          {
            sucesso: false,
            error: `Link direto não encontrado para '${targetKey}'. Consulte /api/downloads para ver todos os links.`
          },
          isHead
        );
      }

      res.writeHead(302, { Location: redirectUrl });
      return res.end();
    }

    // =========================================================================
    // 2. IBO PLAYER: FILA /CHECK-MAC, AUTO-DETECÇÃO E /ADD-PLAY-LIST (PIN 0000)
    // =========================================================================
    if (pathname === '/api/queue' && isGetOrHead) {
      return sendJson(req, res, 200, { sucesso: true, ...iboClient.getQueueStatus() }, isHead);
    }

    if (pathname === '/api/queue/clear' && req.method === 'POST') {
      return sendJson(req, res, 200, { sucesso: true, ...iboClient.clearPendingQueue() });
    }

    if (pathname === '/api/cache/clear' && req.method === 'POST') {
      const body = await readJsonBody(req);
      return sendJson(req, res, 200, { sucesso: true, ...iboClient.clearMacCache(body.mac_address || body.mac) });
    }

    if (pathname === '/api/detect-app' && (req.method === 'POST' || isGetOrHead)) {
      const body = req.method === 'POST' ? await readJsonBody(req) : query;
      const mac_address = body.mac_address || body.mac || query.mac_address || query.mac;
      const preferred_product = body.preferred_product || body.product || query.preferred_product || query.product || null;
      const scope = body.scope || query.scope || 'popular';
      const custom_candidates = Array.isArray(body.candidates) ? body.candidates : null;
      const force_refresh = body.force_refresh === true || body.force_refresh === 'true' || query.force_refresh === 'true';

      const result = await iboClient.detectAppForMac({
        mac_address,
        preferred_product,
        scope,
        custom_candidates,
        force_refresh
      });
      return sendJson(req, res, 200, result, isHead);
    }

    if (pathname === '/api/check-mac' && (req.method === 'POST' || isGetOrHead)) {
      const body = req.method === 'POST' ? await readJsonBody(req) : query;
      const mac_address = body.mac_address || body.mac || query.mac_address || query.mac;
      const product = body.product || query.product;
      const force_refresh = body.force_refresh === true || body.force_refresh === 'true' || query.force_refresh === 'true';

      const result = await iboClient.checkMac({ mac_address, product, force_refresh });
      return sendJson(req, res, 200, result, isHead);
    }

    if (pathname === '/api/add-playlist' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = await iboClient.addPlaylist({
        mac_address: body.mac_address || body.mac,
        product: body.product,
        device_key: body.device_key || body.key || '',
        playlist_name: body.playlist_name,
        playlist_url: body.playlist_url || body.host,
        protect_pin: body.protect_pin,
        pin_code: body.pin_code || body.pin,
        auto_detect_app: false,
        auto_detect_scope: body.auto_detect_scope || 'popular',
        dry_run: Boolean(body.dry_run)
      });
      return sendJson(req, res, 200, result);
    }

    if ((pathname === '/api/remove-playlist' || pathname === '/api/playlist') && (req.method === 'POST' || req.method === 'DELETE')) {
      const body = await readJsonBody(req);
      const result = await iboClient.removePlaylist({
        mac_address: body.mac_address || body.mac,
        product: body.product,
        device_key: body.device_key || body.key || '',
        playlist_name: body.playlist_name,
        blocked_url: body.blocked_url,
        protect_pin: body.protect_pin !== undefined ? Boolean(body.protect_pin) : true,
        pin_code: body.pin_code || body.pin,
        dry_run: Boolean(body.dry_run)
      });
      return sendJson(req, res, 200, result);
    }

    // =========================================================================
    // 3. ENDPOINT UNIFICADO 2-EM-1 (/api/cliente): API 1 (Teste 7d) + API 2 (Ativação Final)
    // =========================================================================
    if (
      (pathname === '/api/cliente' ||
        pathname === '/api/clientes' ||
        pathname === '/api/api1-criar-teste' ||
        pathname === '/api/api2-ativacao-final') &&
      req.method === 'POST'
    ) {
      const body = await readJsonBody(req);
      const rawAction = String(
        body.acao || body.action || body.etapa || body.step || body.api || query.acao || query.action || query.api || ''
      ).trim().toLowerCase();

      const isApi2FinalActivation =
        pathname === '/api/api2-ativacao-final' ||
        ['2', 'api2', 'api_2', 'ativar', 'ativacao', 'ativacao_final', 'ativar_final', 'activate', 'final_activation'].includes(rawAction) ||
        (rawAction === '' && !body.playlist_url && !body.host && (body.confirm_spend !== undefined || body.force_before_7_days !== undefined));

      const isBloquear = ['bloquear', 'cancelar', 'remover', 'block', 'cancel'].includes(rawAction);
      const isReativar = ['reativar', 'desbloquear', 'reactivate'].includes(rawAction);

      if (isBloquear) {
        const idOrMac = body.id || body.mac_address || body.mac || body.customer_id;
        if (!idOrMac) return sendJson(req, res, 400, { sucesso: false, error: 'Informe id, customer_id ou mac_address.' });
        const result = await trialManager.removeTrialPlaylist(idOrMac, {
          dry_run: Boolean(body.dry_run),
          blocked_url: body.blocked_url
        });
        return sendJson(req, res, 200, { api_executada: 'BLOQUEIO_CLIENTE', ...result });
      }

      if (isReativar) {
        const idOrMac = body.id || body.mac_address || body.mac || body.customer_id;
        if (!idOrMac) return sendJson(req, res, 400, { sucesso: false, error: 'Informe id, customer_id ou mac_address.' });
        const result = await trialManager.reactivateCustomer(idOrMac, {
          playlist_url: body.playlist_url || body.host,
          playlist_name: body.playlist_name,
          pin_code: body.pin_code || body.pin,
          protect_pin: body.protect_pin !== undefined ? Boolean(body.protect_pin) : true,
          dry_run: Boolean(body.dry_run)
        });
        return sendJson(req, res, 200, { api_executada: 'REATIVACAO_CLIENTE', ...result });
      }

      if (isApi2FinalActivation) {
        const idOrMac = body.id || body.mac_address || body.mac || body.customer_id;
        if (!idOrMac) {
          return sendJson(req, res, 400, {
            sucesso: false,
            api_executada: 'API_2_ATIVACAO_FINAL',
            error: 'Informe id, customer_id ou mac_address para a ativação final.'
          });
        }
        const result = await trialManager.evaluateAndActivateTrial(idOrMac, {
          force_before_7_days: Boolean(body.force_before_7_days || body.forcar_antes_7_dias),
          dry_run: Boolean(body.dry_run),
          confirm_spend: Boolean(body.confirm_spend),
          cashback: Boolean(body.cashback),
          product: body.product,
          device_key: body.device_key || body.key || '',
          customer_name: body.customer_name || body.nome || '',
          playlist_name: body.playlist_name || '',
          playlist_url: body.playlist_url || body.host || '',
          pin_code: body.pin_code || body.pin || '0000'
        });
        return sendJson(req, res, 200, {
          sucesso: true,
          api_executada: 'API_2_ATIVACAO_FINAL',
          endpoint_unificado: pathname,
          ...result
        });
      }

      const result = await trialManager.registerTrial({
        mac_address: body.mac_address || body.mac,
        device_key: body.device_key || body.key || '',
        product: body.product,
        playlist_name: body.playlist_name,
        playlist_url: body.playlist_url || body.host,
        pin_code: body.pin_code || body.pin,
        protect_pin: body.protect_pin,
        customer_name: body.customer_name || body.nome,
        customer_id: body.customer_id,
        reseller_id: body.reseller_id || body.revendedor_id || body.revendedor || '',
        reseller_credit_price_brl: body.reseller_credit_price_brl || body.valor_credito_revendedor || null,
        user_account_active: body.user_account_active !== undefined ? Boolean(body.user_account_active) : true,
        inject_playlist_now: body.inject_playlist_now !== undefined ? Boolean(body.inject_playlist_now) : true,
        auto_detect_app: body.auto_detect_app !== undefined ? Boolean(body.auto_detect_app) : false,
        auto_detect_scope: body.auto_detect_scope || 'popular',
        dry_run: Boolean(body.dry_run),
        custom_created_at: body.custom_created_at || null
      });
      return sendJson(req, res, 201, {
        sucesso: true,
        api_executada: 'API_1_CRIAR_CLIENTE_TESTE_7_DIAS',
        endpoint_unificado: pathname,
        message: 'API 1 concluída: Cliente criado, playlist configurada com PIN 0000 e teste de 7 dias iniciado (0 créditos gastos)!',
        ...result
      });
    }

    // =========================================================================
    // MOTOR DE PRECIFICAÇÃO PROGRESSIVA (/api/precificacao)
    // =========================================================================
    if ((pathname === '/api/precificacao' || pathname === '/api/billing') && (req.method === 'POST' || isGetOrHead)) {
      const body = req.method === 'POST' ? await readJsonBody(req) : query;
      const customCfg = {
        ...cfg,
        credit_cost_brl: Number(body.credit_cost_brl || query.credit_cost_brl || cfg.credit_cost_brl || 11.0),
        reseller_monthly_fee_per_active_brl: Number(
          body.reseller_monthly_fee_per_active_brl || query.reseller_monthly_fee_per_active_brl || cfg.reseller_monthly_fee_per_active_brl || 15.0
        ),
        panel_credits_per_monthly_active: 1,
        panel_credits_on_app_activation_month: 1,
        zero_loss_protection: true
      };

      const creditsQty = body.quantidade_creditos || body.credits_quantity || body.quantidade || query.quantidade_creditos || query.credits_quantity || query.quantidade || null;
      const unitResellerPrice = body.reseller_credit_price_brl || body.valor_credito_revendedor || query.reseller_credit_price_brl || query.valor_credito_revendedor || null;

      const productSimulation = calculateBillingForProduct(body.product || query.product || 'ibo_play', customCfg, unitResellerPrice, creditsQty);
      const simulation09 = calculateBillingForProduct('ibo_player', customCfg, unitResellerPrice, creditsQty);
      const resellerBilling = trialManager.getResellerMonthlyBilling({
        reseller_id: body.reseller_id || query.reseller_id || null,
        reseller_credit_price_brl: unitResellerPrice
      });

      return sendJson(req, res,
        200,
        {
          sucesso: true,
          dns_oficial: 'dnspro.tv-fast.com',
          pacotes_oficiais: OFFICIAL_CREDIT_PACKAGES,
          simulation_08_credit_app: productSimulation,
          simulation_09_credit_app: simulation09,
          active_resellers_closing: resellerBilling
        },
        isHead
      );
    }

    if ((pathname === '/api/trials' || pathname === '/api/clientes' || pathname === '/api/cliente') && isGetOrHead) {
      const items = trialManager.listTrials({
        status: query.status,
        mac: query.mac || query.mac_address,
        reseller_id: query.reseller_id || query.revendedor_id
      });
      return sendJson(req, res, 200, { sucesso: true, stats: trialManager.getDashboardStats(), total: items.length, items }, isHead);
    }

    
    if (pathname === '/api/ibosol/set-token' && req.method === 'POST') {
      const body = await readJsonBody(req);
      if (!body.token) return sendJson(req, res, 400, { sucesso: false, error: 'Token obrigatório' });
      ibosolDirectClient.saveToken(body.token);
      let balance = null;
      try { balance = await ibosolDirectClient.getCreditBalance(); } catch(e){ balance = { error: e.message }; }
      return sendJson(req, res, 200, { sucesso: true, message: 'Token configurado!', balance });
    }

    if (pathname === '/api/ibosol/status' && isGetOrHead) {
      const hasToken = Boolean(ibosolDirectClient.token);
      let balance = null;
      if (hasToken) {
        try {
          const resBal = await ibosolDirectClient.getCreditBalance();
          balance = resBal.credit_point !== undefined ? resBal.credit_point : (resBal.data ? resBal.data.total_credit_points : 0);
        } catch(e){ balance = { error: e.message }; }
      }
      return sendJson(req, res, 200, { sucesso: true, connected: hasToken, credit_points: balance }, isHead);
    }

    
    
    // === DIAGNOSTICO SIMPLIFICADO DE CLIENTE ===
    if (pathname === '/api/v1/customers/diagnose' && (req.method === 'POST' || isGetOrHead)) {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticacao necessaria.' }, isHead);
      
      const params = req.method === 'POST' ? await readJsonBody(req) : query;
      const searchLogin = String(params.username || params.login_usuario || params.id || '').trim().toLowerCase();
      const user = proPanelService.getUserByUsername(searchLogin) || proPanelService.getUserById(searchLogin);
      if (!user) return sendJson(req, res, 404, { success: false, error: 'Cliente nao encontrado.' }, isHead);

      const mac = (user.partnerApp?.mac || user.mac || '').trim();
      const result = {
        username: user.username,
        mac: mac || null,
        app: user.partnerApp?.appName || null,
        licenca: { status: 'desconhecido', detalhe: 'Sem app vinculado' },
        lista: { status: 'desconhecido', detalhe: 'Nao verificado' },
        streaming: { status: 'desconhecido', latencia_ms: 0, detalhe: '' },
        uso: { conectado: false, detalhe: 'Desconectado' }
      };

      // 1. Checar Licenca IBOSOL e Playlist no app se houver MAC
      if (mac && mac.length >= 12) {
        try {
          const appId = ibosolDirectClient.resolveAppId ? ibosolDirectClient.resolveAppId(user.partnerApp?.appId) : (user.partnerApp?.appId || 13);
          const checkRes = await ibosolDirectClient.checkDeviceStatus(mac, appId);
          const dev = checkRes?.device || checkRes?.data?.device;
          const status = checkRes?.status || checkRes?.data?.status || 'desconhecido';
          const exp = dev?.expire_date || user.partnerApp?.expiresAt;
          
          if (status === 'active' || status === 'trial') {
            const isTrial = dev?.is_trial === 1 || status === 'trial';
            result.licenca = {
              status: 'ok',
              detalhe: `${isTrial ? 'Teste ativo' : 'Ativa'} ate ${exp ? exp.slice(0, 10).split('-').reverse().join('/') : 'indefinido'}`
            };
          } else if (status === 'expired') {
            result.licenca = {
              status: 'erro',
              detalhe: `Vencida em ${exp ? exp.slice(0, 10).split('-').reverse().join('/') : ''}`
            };
          } else {
            result.licenca = { status: 'aviso', detalhe: checkRes?.message || checkRes?.data?.message || 'Nao localizado' };
          }
        } catch (e) {
          result.licenca = { status: 'erro', detalhe: e.message.includes('Unauthenticated') ? 'Sessao IBOSOL desconectada' : e.message };
        }

        try {
          const pls = await ibosolDirectClient.getPlaylistsForMac(mac);
          const list = pls?.data?.data || [];
          const cleanMac = ibosolDirectClient.formatMac(mac).toLowerCase();
          const hasPl = list.some(p => p.mac_address && p.mac_address.toLowerCase() === cleanMac);
          if (hasPl) {
            result.lista = { status: 'ok', detalhe: 'Injetada (PIN 0000)' };
          } else {
            result.lista = { status: 'aviso', detalhe: 'Nenhuma lista encontrada no app' };
          }
        } catch (e) {
          result.lista = { status: 'erro', detalhe: e.message.includes('Unauthenticated') ? 'Sessao IBOSOL desconectada' : e.message };
        }
      }

      // 2. Checar Autenticacao Xtream (127.0.0.1:3500)
      const t0 = Date.now();
      try {
        const pass = user.plainPasswordPreview || user.password || '';
        const xtreamCheck = await new Promise((resolve) => {
          const http = require('http');
          const testReq = http.request(`http://127.0.0.1:3500/player_api.php?username=${encodeURIComponent(user.username)}&password=${encodeURIComponent(pass)}`, {
            method: 'GET',
            timeout: 2000
          }, (testRes) => {
            let data = '';
            testRes.on('data', chunk => data += chunk);
            testRes.on('end', () => {
              const latency = Date.now() - t0;
              try {
                const json = JSON.parse(data);
                const auth = json.user_info?.auth;
                if (auth === 1) {
                  resolve({ status: 'ok', latencia_ms: latency, detalhe: `Ativo (${latency}ms)` });
                } else {
                  resolve({ status: 'erro', latencia_ms: latency, detalhe: 'Falha de autenticacao' });
                }
              } catch (_) {
                resolve({ status: testRes.statusCode === 200 ? 'ok' : 'erro', latencia_ms: latency, detalhe: `HTTP ${testRes.statusCode}` });
              }
            });
          });
          testReq.on('error', (err) => resolve({ status: 'erro', latencia_ms: Date.now() - t0, detalhe: err.message }));
          testReq.on('timeout', () => { testReq.destroy(); resolve({ status: 'erro', latencia_ms: 2000, detalhe: 'Timeout' }); });
          testReq.end();
        });
        result.streaming = xtreamCheck;
      } catch (e) {
        result.streaming = { status: 'erro', latencia_ms: Date.now() - t0, detalhe: e.message };
      }

      // 3. Checar Conexao Ativa / Player
      try {
        const conns = await new Promise((resolve) => {
          const http = require('http');
          http.get('http://127.0.0.1:3500/api/connections', { timeout: 1500 }, (r) => {
            let d = '';
            r.on('data', c => d += c);
            r.on('end', () => {
              try {
                const j = JSON.parse(d);
                resolve(j.connections || j.active_connections || []);
              } catch (_) { resolve([]); }
            });
          }).on('error', () => resolve([])).on('timeout', () => resolve([]));
        });

        const myConn = conns.find(c => String(c.username || '').toLowerCase() === user.username.toLowerCase());
        if (myConn) {
          result.uso = {
            conectado: true,
            status: 'online',
            detalhe: `Conectado (${myConn.stream_title || 'Canal Ao Vivo'})`
          };
        } else {
          result.uso = {
            conectado: false,
            status: 'offline',
            detalhe: 'Desconectado'
          };
        }
      } catch (e) {
        result.uso = { conectado: false, status: 'offline', detalhe: 'Desconectado' };
      }

      // Status Geral Sintetico
      let statusGeral = 'Normal';
      if (result.licenca.status === 'erro' || result.streaming.status === 'erro') {
        statusGeral = 'Falha';
      } else if (result.licenca.status === 'aviso' || result.lista.status === 'aviso') {
        statusGeral = 'Atencao';
      }

      return sendJson(req, res, 200, {
        success: true,
        status_geral: statusGeral,
        diagnostico: result
      }, isHead);
    }

    // === ACOES RAPIDAS DO DIAGNOSTICO: DESCONECTAR / DERRUBAR CONEXAO ===
    if (pathname === '/api/v1/customers/kill-connection' && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticacao necessaria.' });
      const body = await readJsonBody(req);
      const targetUser = String(body.username || body.login_usuario || '').trim();
      if (!targetUser) return sendJson(req, res, 400, { success: false, error: 'Usuario obrigatorio.' });

      try {
        const http = require('http');
        const killReq = http.request('http://127.0.0.1:3500/api/connections/kill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' }
        }, (kRes) => {
          let kd = '';
          kRes.on('data', c => kd += c);
          kRes.on('end', () => {
            return sendJson(req, res, 200, { success: true, message: 'Conexao desconectada com sucesso.' });
          });
        });
        killReq.on('error', (e) => sendJson(req, res, 500, { success: false, error: e.message }));
        killReq.write(JSON.stringify({ username: targetUser }));
        killReq.end();
      } catch (err) {
        return sendJson(req, res, 500, { success: false, error: err.message });
      }
      return;
    }

    // === ACOES RAPIDAS DO DIAGNOSTICO: RE-SINCRONIZAR PLAYLIST ===
    if (pathname === '/api/v1/customers/resync-playlist' && req.method === 'POST') {
      const actor = proPanelService.resolveActorFromRequest(req);
      if (!actor) return sendJson(req, res, 401, { success: false, error: 'Autenticacao necessaria.' });
      const body = await readJsonBody(req);
      const targetUser = String(body.username || body.login_usuario || '').trim();
      const user = proPanelService.getUserByUsername(targetUser) || proPanelService.getUserById(targetUser);
      if (!user) return sendJson(req, res, 404, { success: false, error: 'Cliente nao encontrado.' });

      const mac = user.partnerApp?.mac || user.mac;
      if (!mac) return sendJson(req, res, 400, { success: false, error: 'Cliente nao possui MAC vinculado.' });

      const streamDns = proPanelService.defaultStreamDns || 'dnspro.tv-fast.com';
      const rawPassword = user.plainPasswordPreview || user.password || '';
      const appId = ibosolDirectClient.resolveAppId(user.partnerApp?.appId);
      const appPlatform = ibosolDirectClient.resolveAppPlatform(appId, user.partnerApp?.appName);

      try {
        // Remove listas antigas TV FAST do mesmo MAC para evitar duplicidade ao sincronizar
        try {
          const existing = await ibosolDirectClient.getPlaylistsForMac(mac);
          const list = existing?.data?.data || [];
          const cleanMacLower = ibosolDirectClient.formatMac(mac).toLowerCase();
          for (const pl of list) {
            if (pl.mac_address && pl.mac_address.toLowerCase() === cleanMacLower && pl.id && String(pl.playlist_name || '').toUpperCase().startsWith('TV FAST')) {
              await ibosolDirectClient.deletePlaylist(pl.id);
            }
          }
        } catch (_) {}

        const syncRes = await ibosolDirectClient.savePlaylist({
          macAddress: mac,
          appId: appId,
          appPlatform: appPlatform,
          playlistName: 'TV FAST PRO',
          playlistUrl: `http://${streamDns}`,
          username: user.username,
          password: rawPassword,
          pin: user.partnerApp?.pinCode || '0000',
          protect: '1',
          playlistType: 'xc'
        });
        return sendJson(req, res, 200, { success: true, message: 'Lista sincronizada com sucesso no aplicativo.', result: syncRes });
      } catch (err) {
        return sendJson(req, res, 500, { success: false, error: err.message });
      }
    }

    // === IBOSOL OFICIAL: CONFERIR MAC ===
    
    // === IBOSOL OFICIAL: DETECÇÃO AUTOMÁTICA EM TODOS OS 24 APPS ===
    if (pathname === '/api/ibosol/detect-app' && (req.method === 'POST' || isGetOrHead)) {
      const params = req.method === 'POST' ? await readJsonBody(req) : query;
      const mac = params.mac || params.mac_address;
      if (!mac) return sendJson(req, res, 400, { sucesso: false, error: 'MAC obrigatório' }, isHead);
      try {
        const cat = await ibosolDirectClient.getCatalog();
        const allApps = (cat.data && cat.data.ApplicationList) || [];
        const allAppIds = allApps.map(a => a.id);
        
        const cleanMac = ibosolDirectClient.formatMac(mac);
        const resCheck = await ibosolDirectClient._fetch('https://backend-apis.ibosol.com/api/check-device-status-multi-app', {
          method: 'POST',
          headers: ibosolDirectClient.getHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ macAddress: cleanMac, app_id: allAppIds })
        });

        const array = (resCheck && resCheck.data && resCheck.data.responseDataArray) || {};
        let matchedApp = null;
        let matchedInfo = null;

        for (const [id, info] of Object.entries(array)) {
          if (info.status !== 'error' && info.status !== 'not_found' && !String(info.message || '').toLowerCase().includes('not found')) {
            const foundObj = allApps.find(a => a.id == id);
            matchedApp = foundObj;
            matchedInfo = info;
            break;
          }
        }

        if (matchedApp) {
          return sendJson(req, res, 200, {
            sucesso: true,
            found: true,
            app_id: matchedApp.id,
            app_name: matchedApp.app_name,
            app_disp_name: matchedApp.app_disp_name || matchedApp.app_name,
            device: matchedInfo.device || null,
            status: matchedInfo.status,
            message: matchedInfo.message
          }, isHead);
        }

        return sendJson(req, res, 200, { sucesso: true, found: false, message: 'MAC não encontrado em nenhum app registrado ainda.' }, isHead);
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message }, isHead);
      }
    }

    if (pathname === '/api/ibosol/check-mac' && (req.method === 'POST' || isGetOrHead)) {
      const params = req.method === 'POST' ? await readJsonBody(req) : query;
      const mac = params.mac || params.mac_address;
      const appId = params.app_id || params.appId || 1; // Default IBOPLAYER
      if (!mac) return sendJson(req, res, 400, { sucesso: false, error: 'MAC obrigatório' }, isHead);
      try {
        const result = await ibosolDirectClient.checkDeviceStatus(mac, appId);
        return sendJson(req, res, 200, { sucesso: true, ...result }, isHead);
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message }, isHead);
      }
    }

    // === IBOSOL OFICIAL: MIGRAR / TROCAR MAC ===
    
    // === IBOSOL OFICIAL: ATIVAR TESTE DE 2 DIAS ===
    if (pathname === '/api/ibosol/activate-trial' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const mac = body.mac || body.mac_address;
      const appId = body.app_id;
      const moduleName = body.module_name || body.module;
      if (!mac || !appId) {
        return sendJson(req, res, 400, { sucesso: false, error: 'Campos mac e app_id são obrigatórios' });
      }
      try {
        const result = await ibosolDirectClient.activateTrial(mac, appId, moduleName);
        return sendJson(req, res, 200, { sucesso: true, ...result });
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message });
      }
    }

    // === IBOSOL OFICIAL: COTA DE TESTES ===
    if (pathname === '/api/ibosol/trial-quota' && isGetOrHead) {
      try {
        const result = await ibosolDirectClient.getTrialQuota();
        return sendJson(req, res, 200, { sucesso: true, ...result }, isHead);
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message }, isHead);
      }
    }

    if (pathname === '/api/ibosol/switch-mac' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const appId = body.app_id || body.application;
      const oldMac = body.old_mac || body.oldMac;
      const newMac = body.new_mac || body.newMac;
      if (!appId || !oldMac || !newMac) {
        return sendJson(req, res, 400, { sucesso: false, error: 'Campos app_id, old_mac e new_mac são obrigatórios' });
      }
      try {
        const result = await ibosolDirectClient.switchMac(appId, oldMac, newMac);
        return sendJson(req, res, 200, { sucesso: true, ...result });
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message });
      }
    }

    // === IBOSOL OFICIAL: BLOQUEAR / DESATIVAR MAC ===
    if (pathname === '/api/ibosol/disable-mac' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const mac = body.mac || body.mac_address;
      const appId = body.app_id;
      const moduleName = body.module_name || body.module;
      if (!mac || !appId) {
        return sendJson(req, res, 400, { sucesso: false, error: 'Campos mac e app_id são obrigatórios' });
      }
      try {
        const result = await ibosolDirectClient.disableDevice(mac, appId, moduleName);
        return sendJson(req, res, 200, { sucesso: true, ...result });
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message });
      }
    }

    // === IBOSOL OFICIAL: REATIVAR / DESBLOQUEAR MAC ===
    if (pathname === '/api/ibosol/enable-mac' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const mac = body.mac || body.mac_address;
      const appId = body.app_id;
      const moduleName = body.module_name || body.module;
      if (!mac || !appId) {
        return sendJson(req, res, 400, { sucesso: false, error: 'Campos mac e app_id são obrigatórios' });
      }
      try {
        const result = await ibosolDirectClient.enableDevice(mac, appId, moduleName);
        return sendJson(req, res, 200, { sucesso: true, ...result });
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message });
      }
    }

    // === IBOSOL OFICIAL: LISTA DE APLICATIVOS (CATÁLOGO) ===
    if (pathname === '/api/ibosol/apps' && isGetOrHead) {
      try {
        const result = await ibosolDirectClient.getCatalog();
        return sendJson(req, res, 200, { sucesso: true, ...result }, isHead);
      } catch (err) {
        return sendJson(req, res, 400, { sucesso: false, error: err.message }, isHead);
      }
    }

    if (pathname.startsWith('/api/ativeapp/')) {
      return sendJson(req, res, 410, {
        sucesso: false,
        error: 'AtiveApps foi 100% descontinuado e removido. Todas as ativações são processadas diretamente na API Oficial da IBOSOL.',
        provider: 'IBOSOL'
      }, isHead);
    }

    if (pathname === '/api/webhook/ativeapp' && req.method === 'POST') {
      return sendJson(req, res, 200, { sucesso: true, message: 'AtiveApp webhook desativado. O sistema opera exclusivamente com a API Oficial da IBOSOL.' });
    }

    // Serve static files & React SPA
    if (isGetOrHead && serveStatic(req, res, pathname)) {
      return;
    }

    return sendJson(req, res, 404, { sucesso: false, error: `Rota não encontrada: ${req.method} ${pathname}` }, isHead);
  } catch (err) {
    console.error(`[PRO-SUITE Error] ${req.method} ${pathname}:`, err.message);
    return sendJson(req, res, 400, { sucesso: false, error: err.message }, isHead);
  }
});

const config = loadConfig();
const PORT = process.env.PORT || 3600;
const HOST = process.env.HOST || '127.0.0.1';

server.listen(PORT, HOST, () => {
  ibosolKeeperDaemon.start();
  console.log(`=============================================================`);
  console.log(`🚀 IBOSOL PRO SUITE (painel-pro.tv-fast.com) rodando na porta ${PORT}`);
  console.log(`🔒 Container 100% Isolado | Autenticação 100% Backend`);
  console.log(`💎 Parceria Exclusiva: 25 Apps Oficiais IBOSOL (PIN ${config.default_pin})`);
  console.log(`💰 Precificação Oficial: 1 a 10 cr = R$15 | 11 a 20 cr = R$13 | 21 a 50+ cr = R$12`);
  console.log(`=============================================================`);
});
