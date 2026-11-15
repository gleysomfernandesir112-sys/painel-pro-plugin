const fs = require('fs');
const path = require('path');
const ibosolDirectClient = require('./ibosolDirectClient');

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

class IbosolKeeperDaemon {
    constructor() {
        this.interval = null;
        this.syncInterval = null;
        this.proUsersPath = path.join(__dirname, '../data/pro_users.json');
    }

    start() {
        console.log('[IbosolKeeper] Iniciando guardião de sessão perpétua e automação de status...');
        
        // Loop de auto-renovação de sessão a cada 20 minutos
        this.interval = setInterval(async () => {
            try {
                if (ibosolDirectClient.token) {
                    console.log('[IbosolKeeper] Auto-renovação de sessão preventiva...');
                    await ibosolDirectClient.getCreditBalance();
                }
            } catch (e) {
                console.error('[IbosolKeeper] Erro no ciclo de auto-renovação:', e.message);
            }
        }, 20 * 60 * 1000);

        // Loop de verificação de clientes vencidos / renovados a cada 2 minutos
        this.syncInterval = setInterval(async () => {
            try {
                await this.syncClientStatuses();
            } catch (e) {
                console.error('[IbosolKeeper] Erro ao sincronizar status de clientes:', e.message);
            }
        }, 2 * 60 * 1000);

        // Executa primeira checagem após 10 segundos
        setTimeout(() => this.syncClientStatuses().catch(() => {}), 10000);
    }

    async syncClientStatuses() {
        if (!fs.existsSync(this.proUsersPath) || !ibosolDirectClient.token) return;
        
        let users = [];
        try {
            users = JSON.parse(fs.readFileSync(this.proUsersPath, 'utf8'));
        } catch (e) {
            return;
        }

        let mutated = false;
        const now = Date.now();

        for (const u of users) {
            if (!u || u.role !== 'client') continue;
            
            const mac = u.partnerApp?.mac || u.partner_app?.mac || (Array.isArray(u.partnerDevices) && u.partnerDevices[0]?.mac);
            if (!mac || mac.length < 12) continue;

            const appKey = u.partnerApp?.appId || u.partner_app?.appId || 'ibo_play';
            const appId = IBOSOL_APP_MAP[appKey] || 1;
            const appName = (u.partnerApp?.appName || 'IBOPLAYER').split(' ')[0].toUpperCase();

            const isExpired = u.expiresAt ? (new Date(u.expiresAt).getTime() < now) : false;
            const isSuspended = u.status === 'suspended';

            // CASO 1: CLIENTE VENCEU OU FOI SUSPENSO -> BLOQUEIA O MAC E APAGA AS PLAYLISTS DA IBOSOL
            if ((isExpired || isSuspended) && u.partnerApp?.ibosolActiveStatus !== 'disabled') {
                console.log(`[IbosolKeeper] Cliente ${u.username} VENCEU (${u.expiresAt}). Bloqueando MAC ${mac} e apagando playlists na IBOSOL...`);
                try {
                    await ibosolDirectClient.removeAllPlaylistsForMac(mac);
                    const res = await ibosolDirectClient.disableDevice(mac, appId, appName);
                    console.log(`[IbosolKeeper] MAC ${mac} BLOQUEADO e Playlists removidas com sucesso na IBOSOL.`);
                    if (!u.partnerApp) u.partnerApp = {};
                    u.partnerApp.ibosolActiveStatus = 'disabled';
                    u.partnerApp.disabledAt = new Date().toISOString();
                    mutated = true;
                } catch (disErr) {
                    console.warn(`[IbosolKeeper] Erro ao desativar MAC ${mac}:`, disErr.message);
                }
            }

            // CASO 2: CLIENTE RENOVADO / ATIVO -> REATIVA O MAC E REINJETA A PLAYLIST NA IBOSOL
            else if (!isExpired && !isSuspended && u.status === 'active' && u.partnerApp?.ibosolActiveStatus === 'disabled') {
                console.log(`[IbosolKeeper] Cliente ${u.username} ATIVO/RENOVADO. Reativando MAC ${mac} e reinjetando playlist na IBOSOL...`);
                try {
                    await ibosolDirectClient.enableDevice(mac, appId, appName);
                    
                    // Reinjeta playlist XC na hora
                    const cleanMac = ibosolDirectClient.formatMac(mac);
                    const streamDns = 'dnspro.tv-fast.com';
                    await ibosolDirectClient._fetch('https://backend-apis.ibosol.com/api/save-playlist', {
                        method: 'POST',
                        headers: ibosolDirectClient.getHeaders({ 'Content-Type': 'application/json' }),
                        body: JSON.stringify({
                            mac_address: cleanMac,
                            app_id: appId,
                            playlist_name: 'TV FAST PRO',
                            playlist_type: 'xc',
                            playlist_url: `http://${streamDns}`,
                            username: u.username,
                            password: u.plainPasswordPreview || u.password,
                            protect: '1',
                            pin: u.partnerApp?.pinCode || '0000',
                            app_platform: appName,
                            app_url: 'https://ibosol.com'
                        })
                    });

                    console.log(`[IbosolKeeper] MAC ${mac} REATIVADO e Playlist reinjetada na hora na IBOSOL.`);
                    u.partnerApp.ibosolActiveStatus = 'active';
                    u.partnerApp.reactivatedAt = new Date().toISOString();
                    mutated = true;
                } catch (enErr) {
                    console.warn(`[IbosolKeeper] Erro ao reativar MAC ${mac} e reinjetar playlist:`, enErr.message);
                }
            }
        }

        if (mutated) {
            try {
                fs.writeFileSync(this.proUsersPath, JSON.stringify(users, null, 2));
            } catch (e) {
                console.error('[IbosolKeeper] Erro ao salvar pro_users.json:', e.message);
            }
        }
    }

    stop() {
        if (this.interval) clearInterval(this.interval);
        if (this.syncInterval) clearInterval(this.syncInterval);
    }
}

module.exports = new IbosolKeeperDaemon();
