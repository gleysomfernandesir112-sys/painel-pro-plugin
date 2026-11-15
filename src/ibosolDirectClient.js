const fs = require('fs');
const path = require('path');

const IBOSOL_API_URL = 'https://backend-apis.ibosol.com';
const TOKEN_FILE_PATH = path.join(__dirname, '../data/ibosol_active_token.json');
const DEFAULT_TIMEOUT_MS = 20000;

const IBOSOL_APP_MAP = {
  'iboxx_player': 13,
  'ibo_play': 22,
  'ibo_pro': 1,
  'bob_player': 3,
  'bob_pro': 15,
  'mac_player': 4,
  'all_player': 6,
  'virginia': 5,
  'hush_play': 7,
  'ktn_player': 8,
  'family_player': 9,
  'iboss_player': 10,
  'king4k_player': 11,
  'ibo_stb': 12,
  'bob_premium': 16,
  'flixnet': 18,
  'smartone_pro': 19,
  'cr_player': 21,
  'hq_player': 24,
  'messi_tv': 25,
  'ibosol_player': 17,
  'ibo_vpn': 20,
  'duplex': 14
};

function resolveAppId(appId) {
    if (typeof appId === 'number' && !isNaN(appId)) return appId;
    if (typeof appId === 'string') {
        const parsed = parseInt(appId, 10);
        if (!isNaN(parsed) && String(parsed) === appId.trim()) return parsed;
        const key = appId.toLowerCase().trim();
        if (IBOSOL_APP_MAP[key]) return IBOSOL_APP_MAP[key];
    }
    return 13;
}



const IBOSOL_APP_PLATFORM_MAP = {
  1: 'IBOPLAYER',
  2: 'ABEPlayerTV',
  3: 'BOBPLAYER',
  4: 'MACPLAYER',
  5: 'VIRGINIA',
  6: 'AllPlayer',
  7: 'HUSHPLAY',
  8: 'KTNPLAYER',
  9: 'FAMILYPLAYER',
  10: 'IBOSSPLAYER',
  11: 'KING4KPLAYER',
  12: 'IBOSTB',
  13: 'IBOXXPLAYER',
  14: 'DUPLEX',
  15: 'BOBPRO',
  16: 'BOBPREMIUM',
  17: 'IBOSOLPlayer',
  18: 'FLIXNET',
  19: 'SMARTONEPRO',
  20: 'IBO VPN Player',
  21: 'CR Player',
  22: 'IBO Play',
  24: 'HQ Player',
  25: 'MessiTV'
};

function resolveAppPlatform(appId, fallbackName) {
    const numId = resolveAppId(appId);
    if (IBOSOL_APP_PLATFORM_MAP[numId]) return IBOSOL_APP_PLATFORM_MAP[numId];
    if (fallbackName) return String(fallbackName).split(' ')[0].toUpperCase();
    return 'IBOXXPLAYER';
}

class IbosolDirectClient {
    resolveAppPlatform(appId, fallbackName) {
        return resolveAppPlatform(appId, fallbackName);
    }

    resolveAppId(appId) {
        return resolveAppId(appId);
    }

    constructor() {
        this.token = this.loadToken();
    }

    loadToken() {
        try {
            if (fs.existsSync(TOKEN_FILE_PATH)) {
                const data = JSON.parse(fs.readFileSync(TOKEN_FILE_PATH, 'utf-8'));
                if (data && data.token) {
                    this.token = data.token;
                    return data.token;
                }
            }
        } catch (e) {
            console.error('[IbosolDirectClient] Erro ao carregar token salvo:', e.message);
        }
        return null;
    }

    saveToken(token, meta = {}) {
        this.token = token;
        try {
            const data = {
                token,
                updatedAt: new Date().toISOString(),
                ...meta
            };
            const dir = path.dirname(TOKEN_FILE_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(TOKEN_FILE_PATH, JSON.stringify(data, null, 2));
            console.log('[IbosolDirectClient] Token IBOSOL salvo com sucesso em', TOKEN_FILE_PATH);
        } catch (e) {
            console.error('[IbosolDirectClient] Erro ao salvar token:', e.message);
        }
    }

    getHeaders(extra = {}) {
        return {
            'Authorization': 'Bearer ' + (this.token || ''),
            'Accept': 'application/json, text/plain, */*',
            'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Origin': 'https://ibosol.com',
            'Referer': 'https://ibosol.com/',
            ...extra
        };
    }

    formatMac(mac) {
        if (!mac) return '';
        const clean = String(mac).toLowerCase().replace(/[^a-f0-9]/g, '');
        if (clean.length !== 12) return mac;
        return clean.match(/.{1,2}/g).join(':');
    }

    async _fetch(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(url, {
                ...options,
                signal: controller.signal
            });
            const text = await res.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (_) {
                data = { raw: text };
            }
            if (!res.ok) {
                const errMsg = (data && data.msg) || (data && data.message) || `HTTP ${res.status}`;
                const err = new Error(errMsg);
                err.status = res.status;
                err.data = data;
                throw err;
            }
            return data;
        } finally {
            clearTimeout(timer);
        }
    }

    // Consulta de Saldo de Créditos do Revendedor
    async getCreditBalance() {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        return await this._fetch(IBOSOL_API_URL + '/api/get-resellers/credit-points', {
            method: 'GET',
            headers: this.getHeaders()
        });
    }

    // Catálogo de Aplicativos Permitidos
    async getCatalog() {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        return await this._fetch(IBOSOL_API_URL + '/api/fetch-allowed-applications', {
            method: 'GET',
            headers: this.getHeaders()
        });
    }

    // Conferir MAC / Status do Dispositivo
    async checkDeviceStatus(macAddress, appId) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        return await this._fetch(IBOSOL_API_URL + '/api/check-device-status', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                macAddress: cleanMac,
                app_id: resolveAppId(appId)
            })
        });
    }

    // Migrar / Trocar MAC de Dispositivo (Switch MAC)
    async switchMac(appId, oldMac, newMac) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanOldMac = this.formatMac(oldMac);
        const cleanNewMac = this.formatMac(newMac);
        if (cleanOldMac === cleanNewMac) {
            throw new Error('MAC antigo e novo não podem ser idênticos.');
        }

        return await this._fetch(IBOSOL_API_URL + '/api/switch-mac', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                application: resolveAppId(appId),
                old_mac: cleanOldMac,
                new_mac: cleanNewMac
            })
        });
    }

    // Bloquear / Desativar MAC (Disable Device)
    async disableDevice(macAddress, appId, moduleName) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];

        return await this._fetch(IBOSOL_API_URL + '/api/disable-device', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                mac_address: cleanMac,
                module: moduleName ? [moduleName] : [],
                app_id: resolveAppId(appId),
                is_trial: 0,
                email: 'andre.l.r2056@gmail.com',
                expire_date: yesterday
            })
        });
    }

    // Reativar / Desbloquear MAC (Enable Device)
    async enableDevice(macAddress, appId, moduleName) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        const today = new Date().toISOString().split('T')[0];

        return await this._fetch(IBOSOL_API_URL + '/api/enable-device', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                mac_address: cleanMac,
                module: moduleName ? [moduleName] : [],
                app_id: resolveAppId(appId),
                is_trial: 2,
                email: 'andre.l.r2056@gmail.com',
                expire_date: today
            })
        });
    }

    // Ativação Anual Oficial
    async activateApp(macAddress, appId, email = 'andre.l.r2056@gmail.com') {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        const payload = {
            multiAppList: {
                app_1: {
                    mac_address: cleanMac,
                    type: 'single-app',
                    email: email,
                    creditPoints: 1,
                    isConfirmed: true,
                    app_id: resolveAppId(appId)
                }
            }
        };

        return await this._fetch(IBOSOL_API_URL + '/api/get-multi-app-activate', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });
    }

    // Injeção de Playlist XC/M3U com Proteção por PIN (0000)
    async savePlaylist(macOrOpts, appId, playlistName, playlistUrl, pin = '0000') {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const opts = (macOrOpts && typeof macOrOpts === 'object')
            ? macOrOpts
            : { macAddress: macOrOpts, appId, playlistName, playlistUrl, pin };

        const cleanMac = this.formatMac(opts.macAddress || opts.mac_address || '');
        const targetAppId = resolveAppId(opts.appId ?? opts.app_id);
        const appPlatform = opts.appPlatform || opts.app_platform || resolveAppPlatform(targetAppId, opts.appName);
        const targetType = opts.playlistType || opts.playlist_type || (opts.username ? 'xc' : 'url');

        const payload = {
            mac_address: cleanMac,
            app_id: targetAppId,
            playlist_name: opts.playlistName || opts.playlist_name || 'TV FAST PRO',
            playlist_type: targetType,
            playlist_url: opts.playlistUrl || opts.playlist_url || '',
            protect: String(opts.protect ?? opts.is_protect ?? '1'),
            pin: String(opts.pin || '0000'),
            app_platform: appPlatform,
            app_url: opts.appUrl || opts.app_url || 'https://ibosol.com'
        };
        if (targetType === 'xc' || opts.username) {
            payload.username = opts.username || '';
            payload.password = opts.password || '';
        }

        return await this._fetch(IBOSOL_API_URL + '/api/save-playlist', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });
    }


    // Buscar playlists cadastradas de um MAC
    async getPlaylistsForMac(macAddress) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        return await this._fetch(IBOSOL_API_URL + '/api/playlists-table', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                requestData: {
                    pageNumber: 1,
                    pageSize: 50,
                    keyword: cleanMac
                }
            })
        });
    }

    // Excluir / Remover uma playlist por ID da IBOSOL
    async deletePlaylist(playlistId) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        return await this._fetch(IBOSOL_API_URL + `/api/playlists-table/${playlistId}`, {
            method: 'DELETE',
            headers: this.getHeaders()
        });
    }

    // Remover todas as playlists de um MAC (ao vencer ou suspender)
    async removeAllPlaylistsForMac(macAddress) {
        try {
            const data = await this.getPlaylistsForMac(macAddress);
            const list = (data && data.data && data.data.data) || [];
            const cleanMac = this.formatMac(macAddress).toLowerCase();
            let count = 0;
            for (const item of list) {
                if (item.mac_address && item.mac_address.toLowerCase() === cleanMac && item.id) {
                    await this.deletePlaylist(item.id);
                    count++;
                }
            }
            console.log(`[IbosolDirectClient] ${count} playlist(s) removida(s) da IBOSOL para o MAC ${cleanMac}`);
            return { success: true, removedCount: count };
        } catch (e) {
            console.error(`[IbosolDirectClient] Erro ao remover playlists do MAC ${macAddress}:`, e.message);
            return { success: false, error: e.message };
        }
    }


    // Ativação Oficial de Teste Gratuito de 2 Dias na IBOSOL
    async activateTrial(macAddress, appId, moduleName) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        const payload = {
            module: [moduleName || 'IBOPLAYER'],
            requestData: {
                is_trial: 1,
                macAddress: cleanMac,
                appType: 'multi-app',
                email: 'andre.l.r2056@gmail.com',
                creditPoints: 0,
                isConfirmed: true,
                comment: 'Teste 2 Dias via Painel PRO',
                app_id: resolveAppId(appId)
            }
        };

        return await this._fetch(IBOSOL_API_URL + '/api/get-trial-activate', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });
    }

    // Consultar Cota de Testes Disponíveis
    async getTrialQuota() {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        return await this._fetch(IBOSOL_API_URL + '/api/trial-quota', {
            method: 'GET',
            headers: this.getHeaders()
        });
    }

    // Detectar automaticamente em qual dos 24 apps o MAC pertence
    async detectAppForMac(macAddress) {
        if (!this.token) throw new Error('Token IBOSOL não configurado.');
        const cleanMac = this.formatMac(macAddress);
        // Lista completa dos 24 IDs de aplicativos IBOSOL
        const appIds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25];
        
        const payload = {
            macAddress: cleanMac,
            app_id: appIds
        };

        const res = await this._fetch(IBOSOL_API_URL + '/api/check-device-status-multi-app', {
            method: 'POST',
            headers: this.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        });

        // Resposta esperada: { responseDataArray: [ { app_id, device_key, status, expire_date, ... } ] }
        if (res && Array.isArray(res.responseDataArray)) {
            // Procura o app onde o MAC realmente foi encontrado/registrado (que tenha device_key ou status relevante)
            const found = res.responseDataArray.find(item => item && (item.device_key || (item.status && item.status !== 'not_found' && item.status !== 'unregistered')));
            if (found) {
                return {
                    success: true,
                    found: true,
                    detected: found,
                    all: res.responseDataArray
                };
            }
            return {
                success: true,
                found: false,
                message: 'MAC não localizado automaticamente nos 24 apps.',
                all: res.responseDataArray
            };
        }

        return { success: false, found: false, raw: res };
    }

}

module.exports = new IbosolDirectClient();
