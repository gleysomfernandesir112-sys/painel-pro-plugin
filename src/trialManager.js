const fs = require('fs');
const path = require('path');
const {
  DATA_DIR,
  loadConfig,
  formatMac,
  resolveProduct,
  resolveCreditPriceByQuantity,
  calculateBillingForProduct
} = require('./config');
const iboClient = require('./iboClient');
const ibosolDirectClient = require('./ibosolDirectClient');

const TRIALS_FILE = path.join(DATA_DIR, 'trials.json');
const WEBHOOK_LOGS_FILE = path.join(DATA_DIR, 'webhook_logs.json');

class TrialManager {
  constructor() {
    this.trials = this._loadTrials();
    this.webhookLogs = this._loadWebhookLogs();
    this.schedulerTimer = null;
    this.schedulerState = {
      running: false,
      last_run_at: null,
      last_result: null,
      runs_count: 0
    };
  }

  _loadTrials() {
    try {
      if (fs.existsSync(TRIALS_FILE)) {
        return JSON.parse(fs.readFileSync(TRIALS_FILE, 'utf8'));
      }
    } catch (err) {
      console.error('[TrialManager] Erro ao carregar trials.json:', err.message);
    }
    return [];
  }

  _saveTrials() {
    const tmpFile = `${TRIALS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.trials, null, 2), 'utf8');
    fs.renameSync(tmpFile, TRIALS_FILE);
  }

  _loadWebhookLogs() {
    try {
      if (fs.existsSync(WEBHOOK_LOGS_FILE)) {
        return JSON.parse(fs.readFileSync(WEBHOOK_LOGS_FILE, 'utf8'));
      }
    } catch (err) {
      console.error('[TrialManager] Erro ao carregar webhook_logs.json:', err.message);
    }
    return [];
  }

  _saveWebhookLogs() {
    const tmpFile = `${WEBHOOK_LOGS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.webhookLogs, null, 2), 'utf8');
    fs.renameSync(tmpFile, WEBHOOK_LOGS_FILE);
  }

  _decorateTrial(t) {
    const config = loadConfig();
    const requiredDays = Number(t.trial_days_required || config.trial_days_required || 7);
    const createdMs = new Date(t.created_at).getTime();
    const elapsedDays = Math.max(0, (Date.now() - createdMs) / (1000 * 60 * 60 * 24));
    const eligibleAtMs = createdMs + requiredDays * 24 * 60 * 60 * 1000;
    const isSevenDaysComplete = Date.now() >= eligibleAtMs;

    const resellerPriceBrl = Math.max(
      12.0,
      Number(t.reseller_credit_price_brl || config.reseller_monthly_fee_per_active_brl || 15.0)
    );
    const billing = calculateBillingForProduct(
      t.product_key || t.ibo_product_id,
      config,
      resellerPriceBrl
    );
    const mOfficial = billing.reseller_billing_models.official_1_credit_per_client;
    const isFreeTrialPeriod = t.status === 'trialing' && !isSevenDaysComplete;

    return {
      ...t,
      elapsed_days: Number(elapsedDays.toFixed(2)),
      required_days: requiredDays,
      eligible_for_paid_activation_at: new Date(eligibleAtMs).toISOString(),
      has_completed_trial_period: isSevenDaysComplete,
      can_activate_without_wasting_credits:
        isSevenDaysComplete && t.user_account_active === true && t.status !== 'activated',
      // Nova Precificação Oficial: 1 CRÉDITO POR CLIENTE (R$ 15 / R$ 13 / R$ 12)
      billing_summary: {
        ativeapp_credits_cost: billing.ativeapp_credits_cost,
        your_real_cost_brl: billing.your_real_cost_brl,
        reseller_credit_price_brl: resellerPriceBrl,
        panel_credits_to_charge_this_month: !t.user_account_active || isFreeTrialPeriod ? 0 : 1,
        amount_brl_to_charge_this_month:
          !t.user_account_active || isFreeTrialPeriod ? 0 : mOfficial.activation_month_charge_brl,
        active_pricing: billing.active_pricing
      }
    };
  }

  listTrials({ status, mac, reseller_id } = {}) {
    let list = this.trials.map((t) => this._decorateTrial(t));
    if (status) {
      list = list.filter((t) => t.status === status);
    }
    if (mac) {
      const m = formatMac(mac);
      list = list.filter((t) => t.mac_address === m);
    }
    if (reseller_id) {
      const r = String(reseller_id).trim().toLowerCase();
      list = list.filter((t) => String(t.reseller_id || '').toLowerCase() === r);
    }
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  /**
   * Calcula o fechamento mensal de cobrança dos revendedores aplicando a nova regra:
   * - 1 Crédito por Cliente Ativo
   * - Tabela progressiva automática: 1 a 10 cr = R$ 15 | 11 a 20 cr = R$ 13 | 21 a 50+ cr = R$ 12
   */
  getResellerMonthlyBilling({ reseller_id = null, reseller_credit_price_brl = null } = {}) {
    const config = loadConfig();
    const all = this.listTrials({ reseller_id });
    const activeClients = all.filter((t) => t.user_account_active);

    const byReseller = {};
    for (const c of activeClients) {
      const rKey = c.reseller_id || 'revendedor_padrao';
      if (!byReseller[rKey]) {
        byReseller[rKey] = {
          reseller_id: rKey,
          total_active_clients: 0,
          in_7day_free_trial_count: 0,
          billable_clients_count: 0,
          first_activation_count: 0,
          renewal_count: 0,
          total_panel_credits_to_charge: 0,
          applied_tier_label: '',
          unit_credit_price_brl: 15.0,
          total_amount_brl_to_charge: 0,
          your_total_ativeapp_cost_brl: 0,
          net_profit_this_month_brl: 0,
          clients: []
        };
      }
      byReseller[rKey]._rawClients = byReseller[rKey]._rawClients || [];
      byReseller[rKey]._rawClients.push(c);
    }

    for (const rKey of Object.keys(byReseller)) {
      const group = byReseller[rKey];
      const rawList = group._rawClients;
      delete group._rawClients;

      // Conta quantos clientes já passaram dos 7 dias (cada um vale 1 crédito)
      const billableCount = rawList.filter((c) => !(c.status === 'trialing' && !c.has_completed_trial_period)).length;
      const tierInfo = resolveCreditPriceByQuantity(billableCount || 1);
      const unitPrice = reseller_credit_price_brl
        ? Math.max(12.0, Number(reseller_credit_price_brl))
        : tierInfo.unit_price_brl;

      group.applied_tier_label = tierInfo.tier_label;
      group.unit_credit_price_brl = unitPrice;

      for (const c of rawList) {
        group.total_active_clients += 1;
        const isTrialing = c.status === 'trialing' && !c.has_completed_trial_period;
        const isAppActivationMonth =
          (c.status === 'activated' || c.status === 'activation_requested' || c.can_activate_without_wasting_credits) &&
          !c.first_activation_month_billed;

        const billing = calculateBillingForProduct(c.product_key || c.ibo_product_id, config, unitPrice);

        if (isTrialing) {
          group.in_7day_free_trial_count += 1;
        } else {
          group.billable_clients_count += 1;
          group.total_panel_credits_to_charge += 1; // Sempre 1 crédito por cliente!
          group.total_amount_brl_to_charge = Number((group.total_amount_brl_to_charge + unitPrice).toFixed(2));

          if (isAppActivationMonth) {
            group.first_activation_count += 1;
            group.your_total_ativeapp_cost_brl = Number(
              (group.your_total_ativeapp_cost_brl + billing.your_real_cost_brl).toFixed(2)
            );
          } else {
            group.renewal_count += 1;
          }
        }

        group.clients.push({
          mac_address: c.mac_address,
          customer_name: c.customer_name,
          product_name: c.product_name,
          status: c.status,
          billing_stage: isTrialing
            ? 'TESTE_7_DIAS_GRATIS_0_CREDITO'
            : isAppActivationMonth
              ? '1_CREDITO_COM_ATIVACAO_ANUAL_APP_INCLUSA'
              : '1_CREDITO_RENOVACAO_MENSAL_LIVRE',
          panel_credits_to_charge: isTrialing ? 0 : 1,
          charge_brl: isTrialing ? 0 : unitPrice,
          your_ativeapp_cost_brl: !isTrialing && isAppActivationMonth ? billing.your_real_cost_brl : 0,
          your_net_profit_on_this_client_brl: isTrialing
            ? 0
            : isAppActivationMonth
              ? Number((unitPrice - billing.your_real_cost_brl).toFixed(2))
              : unitPrice
        });
      }

      group.net_profit_this_month_brl = Number(
        (group.total_amount_brl_to_charge - group.your_total_ativeapp_cost_brl).toFixed(2)
      );
    }

    return {
      official_rule:
        '1 CRÉDITO POR CLIENTE | 1 a 10 créditos = R$ 15,00 | 11 a 20 créditos = R$ 13,00 | 21 a 50+ créditos = R$ 12,00 (Mínimo)',
      pricing_parameters: {
        credit_cost_brl: config.credit_cost_brl,
        cost_08_credit_app_brl: Number((0.8 * config.credit_cost_brl).toFixed(2)),
        cost_09_credit_app_brl: Number((0.9 * config.credit_cost_brl).toFixed(2)),
        tiers: config.panel_credit_tiers
      },
      resellers: Object.values(byReseller)
    };
  }

  getTrialById(id) {
    const t = this.trials.find((item) => item.id === id || item.mac_address === formatMac(id));
    return t ? this._decorateTrial(t) : null;
  }

  /**
   * Retorna métricas consolidadas do sistema de 7 dias e economia de créditos
   */
  getDashboardStats() {
    const all = this.listTrials();
    const trialing = all.filter((t) => t.status === 'trialing' && t.user_account_active);
    const abandoned = all.filter((t) => t.status === 'abandoned' || !t.user_account_active);
    const activated = all.filter((t) => t.status === 'activated');
    const activationRequested = all.filter((t) => t.status === 'activation_requested');
    const activationError = all.filter((t) => t.status === 'activation_error');
    const eligibleNow = all.filter((t) => t.can_activate_without_wasting_credits);

    const estimatedCreditsSaved = Number(
      abandoned.reduce((sum, t) => sum + (Number(t.estimated_credits) || 0.8), 0).toFixed(2)
    );
    const estimatedCreditsPending = Number(
      eligibleNow.reduce((sum, t) => sum + (Number(t.estimated_credits) || 0.8), 0).toFixed(2)
    );

    return {
      total_registered: all.length,
      active_trials_count: trialing.length,
      abandoned_count: abandoned.length,
      eligible_for_activation_now_count: eligibleNow.length,
      activated_count: activated.length,
      activation_requested_count: activationRequested.length,
      activation_error_count: activationError.length,
      estimated_credits_saved_from_abandoned: estimatedCreditsSaved,
      estimated_credits_for_eligible_now: estimatedCreditsPending,
      scheduler: this.getSchedulerStatus()
    };
  }

  /**
   * Registra um novo usuário em período de teste grátis (7 dias)
   * e opcionalmente já injeta a playlist com PIN 0000 no app (0 créditos gastos!).
   */
  async registerTrial({
    mac_address,
    device_key = '',
    product,
    playlist_name,
    playlist_url,
    pin_code,
    protect_pin,
    customer_name = '',
    customer_id = '',
    reseller_id = '',
    reseller_credit_price_brl = null,
    user_account_active = true,
    inject_playlist_now = true,
    auto_detect_app = false,
    auto_detect_scope = 'popular',
    dry_run = false,
    custom_created_at = null // útil para testar/simular um cliente que já tem 7+ dias
  }) {
    const config = loadConfig();
    const macFormatted = formatMac(mac_address);
    if (!macFormatted || macFormatted.length < 17) {
      throw new Error('MAC Address inválido. Use o formato XX:XX:XX:XX:XX:XX');
    }

    let productObj = resolveProduct(product || config.default_product);
    let autoDetectionInfo = null;

    if (auto_detect_app && !dry_run) {
      const detection = await iboClient.detectAppForMac({
        mac_address: macFormatted,
        preferred_product: productObj.ibo_id,
        scope: auto_detect_scope
      });
      autoDetectionInfo = {
        found: detection.found,
        was_wrong_app_selected: detection.was_wrong_app_selected || false,
        original_selected_app: productObj.name,
        detected_app: detection.detected_product ? detection.detected_product.name : null,
        attempts_count: detection.attempts_count,
        message: detection.message
      };
      // Auto-switch desativado para garantir que o app escolhido seja preservado
      // if (detection.found && detection.detected_product) { productObj = detection.detected_product; }
    }

    const finalPlaylistName = (playlist_name || config.default_playlist_name || 'TV FAST').trim();
    const finalPlaylistUrl = (playlist_url || config.default_playlist_url || '').trim();
    const finalPin = String(pin_code || config.default_pin || '0000').replace(/[^0-9]/g, '') || '0000';
    const usePin =
      protect_pin !== undefined ? Boolean(protect_pin) : Boolean(config.default_protect_pin ?? true);

    let playlistResult = null;
    if (inject_playlist_now && finalPlaylistUrl) {
      playlistResult = await iboClient.addPlaylist({
        mac_address: macFormatted,
        product: productObj.ibo_id,
        device_key,
        playlist_name: finalPlaylistName,
        playlist_url: finalPlaylistUrl,
        protect_pin: usePin,
        pin_code: finalPin,
        auto_detect_app: false, // já detectado acima se auto_detect_app=true
        dry_run
      });
    }

    // Verifica se já existe registro para esse MAC
    let existing = this.trials.find((t) => t.mac_address === macFormatted);
    const nowIso = custom_created_at ? new Date(custom_created_at).toISOString() : new Date().toISOString();

    if (existing) {
      existing.product_key = productObj.key;
      existing.product_name = productObj.name;
      existing.ibo_product_id = productObj.ibo_id;
      existing.ativeapp_product_id = productObj.ativeapp_id;
      existing.estimated_credits = productObj.price_credits;
      existing.device_key = device_key || existing.device_key;
      existing.playlist_name = finalPlaylistName;
      existing.playlist_url = finalPlaylistUrl || existing.playlist_url;
      existing.pin_code = finalPin;
      existing.protect_pin = usePin;
      if (customer_name) existing.customer_name = customer_name;
      if (customer_id) existing.customer_id = customer_id;
      if (reseller_id) existing.reseller_id = String(reseller_id).trim();
      if (reseller_credit_price_brl !== null && reseller_credit_price_brl !== undefined) {
        existing.reseller_credit_price_brl = Number(reseller_credit_price_brl);
      }
      existing.user_account_active = Boolean(user_account_active);
      if (existing.user_account_active && existing.status === 'abandoned') {
        existing.status = 'trialing';
      }
      if (custom_created_at) existing.created_at = nowIso;
      existing.updated_at = new Date().toISOString();
      if (playlistResult) {
        existing.playlist_injected = Boolean(playlistResult.success);
        existing.last_playlist_result = playlistResult;
      }
      this._saveTrials();
      return {
        trial: this._decorateTrial(existing),
        auto_detection: autoDetectionInfo,
        playlist_result: playlistResult,
        credits_spent: 0
      };
    }

    const newTrial = {
      id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mac_address: macFormatted,
      device_key: String(device_key || '').trim(),
      product_key: productObj.key,
      product_name: productObj.name,
      ibo_product_id: productObj.ibo_id,
      ativeapp_product_id: productObj.ativeapp_id,
      estimated_credits: productObj.price_credits,
      playlist_name: finalPlaylistName,
      playlist_url: finalPlaylistUrl,
      protect_pin: usePin,
      pin_code: finalPin,
      customer_name: String(customer_name || '').trim(),
      customer_id: String(customer_id || '').trim(),
      reseller_id: String(reseller_id || '').trim(),
      reseller_credit_price_brl:
        reseller_credit_price_brl !== null && reseller_credit_price_brl !== undefined
          ? Number(reseller_credit_price_brl)
          : Number(config.reseller_monthly_fee_per_active_brl || 7.0),
      first_activation_month_billed: false,
      // Se a conta do usuário no seu painel IPTV continua ativa
      user_account_active: Boolean(user_account_active),
      trial_days_required: Number(config.trial_days_required) || 7,
      // Status: 'trialing' | 'abandoned' | 'activation_requested' | 'activated' | 'activation_error'
      status: Boolean(user_account_active) ? 'trialing' : 'abandoned',
      playlist_injected: playlistResult ? Boolean(playlistResult.success) : false,
      last_playlist_result: playlistResult,
      ativeapp_historico_id: null,
      ativeapp_last_response: null,
      expiration_date: null,
      created_at: nowIso,
      updated_at: new Date().toISOString()
    };

    this.trials.push(newTrial);
    this._saveTrials();

    return {
      trial: this._decorateTrial(newTrial),
      auto_detection: autoDetectionInfo,
      playlist_result: playlistResult,
      credits_spent: 0
    };
  }

  /**
   * Atualiza o status da conta do usuário (ex: se ele cancelou/abandonou no dia 1 ou 2, ou renovou)
   */
  updateTrialStatus(
    idOrMac,
    {
      user_account_active,
      customer_name,
      reseller_id,
      first_activation_month_billed,
      created_at,
      playlist_url,
      playlist_name,
      pin_code,
      product
    }
  ) {
    const t = this.trials.find(
      (item) => item.id === idOrMac || item.mac_address === formatMac(idOrMac) || item.customer_id === idOrMac
    );
    if (!t) throw new Error('Registro de Trial/MAC não encontrado.');

    if (product) {
      const prodObj = resolveProduct(product);
      t.product_key = prodObj.key;
      t.product_name = prodObj.name;
      t.ibo_product_id = prodObj.ibo_id;
      t.ativeapp_product_id = prodObj.ativeapp_id;
      t.estimated_credits = prodObj.price_credits;
    }

    if (user_account_active !== undefined) {
      t.user_account_active = Boolean(user_account_active);
      if (!t.user_account_active && t.status === 'trialing') {
        t.status = 'abandoned';
      } else if (t.user_account_active && t.status === 'abandoned') {
        t.status = 'trialing';
      }
    }
    if (customer_name !== undefined) t.customer_name = customer_name;
    if (reseller_id !== undefined) t.reseller_id = String(reseller_id).trim();
    if (first_activation_month_billed !== undefined) {
      t.first_activation_month_billed = Boolean(first_activation_month_billed);
    }
    if (created_at) t.created_at = new Date(created_at).toISOString();
    if (playlist_url !== undefined) t.playlist_url = playlist_url;
    if (playlist_name !== undefined) t.playlist_name = playlist_name;
    if (pin_code !== undefined) t.pin_code = String(pin_code);

    t.updated_at = new Date().toISOString();
    this._saveTrials();
    return this._decorateTrial(t);
  }

  deleteTrial(idOrMac) {
    const idx = this.trials.findIndex(
      (item) => item.id === idOrMac || item.mac_address === formatMac(idOrMac) || item.customer_id === idOrMac
    );
    if (idx === -1) throw new Error('Registro não encontrado.');
    const removed = this.trials.splice(idx, 1)[0];
    this._saveTrials();
    return removed;
  }

  /**
   * Remove/Desativa a playlist do usuário via sobrescrita no /add-play-list (Opção 1)
   * e já marca a conta como inativa/abandonada para não gastar créditos da AtiveApp!
   */
  async removeTrialPlaylist(idOrMac, { dry_run = false, blocked_url } = {}) {
    const rawTrial = this.trials.find(
      (item) => item.id === idOrMac || item.mac_address === formatMac(idOrMac) || item.customer_id === idOrMac
    );
    if (!rawTrial) {
      throw new Error('Dispositivo não encontrado na lista de controle.');
    }

    const res = await iboClient.removePlaylist({
      mac_address: rawTrial.mac_address,
      product: rawTrial.ibo_product_id,
      device_key: rawTrial.device_key,
      playlist_name: rawTrial.playlist_name,
      blocked_url,
      pin_code: rawTrial.pin_code || '0000',
      protect_pin: true,
      dry_run
    });

    if (!dry_run) {
      rawTrial.user_account_active = false;
      rawTrial.playlist_injected = false;
      if (rawTrial.status === 'trialing') {
        rawTrial.status = 'abandoned';
      }
      rawTrial.last_playlist_result = res;
      rawTrial.updated_at = new Date().toISOString();
      this._saveTrials();
    }

    return {
      sucesso: true,
      dry_run,
      credits_saved: true,
      remove_result: res,
      trial: this._decorateTrial(rawTrial)
    };
  }

  /**
   * Reativa um cliente que estava bloqueado/inativo:
   * 1. Marca `user_account_active = true`
   * 2. Reinjeta a lista M3U ativa no app da TV com PIN 0000
   */
  async reactivateCustomer(
    idOrMac,
    { playlist_url, playlist_name, pin_code, protect_pin = true, dry_run = false } = {}
  ) {
    const rawTrial = this.trials.find(
      (item) => item.id === idOrMac || item.mac_address === formatMac(idOrMac) || item.customer_id === idOrMac
    );
    if (!rawTrial) {
      throw new Error('Cliente/MAC não encontrado na base de controle.');
    }

    const config = loadConfig();
    const targetUrl = (playlist_url || rawTrial.playlist_url || config.default_playlist_url || '').trim();
    if (!targetUrl || targetUrl.includes('bloqueado.inativo.local')) {
      throw new Error('Informe uma playlist_url válida para reativar o cliente.');
    }

    const targetName = (playlist_name || rawTrial.playlist_name || config.default_playlist_name || 'TV FAST').trim();
    const targetPin = String(pin_code || rawTrial.pin_code || config.default_pin || '0000');

    const playlistRes = await iboClient.addPlaylist({
      mac_address: rawTrial.mac_address,
      product: rawTrial.ibo_product_id,
      device_key: rawTrial.device_key,
      playlist_name: targetName,
      playlist_url: targetUrl,
      protect_pin: Boolean(protect_pin),
      pin_code: targetPin,
      dry_run
    });

    if (!dry_run) {
      rawTrial.user_account_active = true;
      rawTrial.playlist_url = targetUrl;
      rawTrial.playlist_name = targetName;
      rawTrial.pin_code = targetPin;
      rawTrial.playlist_injected = Boolean(playlistRes.success);
      rawTrial.last_playlist_result = playlistRes;
      if (rawTrial.status === 'abandoned') {
        rawTrial.status = 'trialing';
      }
      rawTrial.updated_at = new Date().toISOString();
      this._saveTrials();
    }

    return {
      sucesso: Boolean(playlistRes.success),
      dry_run,
      playlist_result: playlistRes,
      trial: this._decorateTrial(rawTrial)
    };
  }

  /**
   * Troca em massa de DNS / URL de Playlist para todos os clientes ativos
   * (Ideal para quando um domínio/DNS IPTV sofre bloqueio de operadora e precisa atualizar todas as TVs).
   * Usa a fila anti-bloqueio do iboClient!
   */
  async bulkChangeDns({
    old_dns = '',
    new_dns = '',
    new_full_url = '',
    only_active = true,
    dry_run = false
  } = {}) {
    if (!new_dns && !new_full_url) {
      throw new Error('Informe "new_dns" (para substituir o domínio na URL atual) ou "new_full_url".');
    }

    const candidates = this.trials.filter((t) => {
      if (only_active && !t.user_account_active) return false;
      if (old_dns && (!t.playlist_url || !t.playlist_url.includes(old_dns))) return false;
      return true;
    });

    const results = [];
    for (const t of candidates) {
      let updatedUrl = new_full_url;
      if (!updatedUrl && old_dns && new_dns) {
        updatedUrl = (t.playlist_url || '').replace(old_dns, new_dns);
      } else if (!updatedUrl && new_dns) {
        try {
          const parsed = new URL(t.playlist_url);
          const newParsed = new URL(new_dns.startsWith('http') ? new_dns : `http://${new_dns}`);
          parsed.protocol = newParsed.protocol;
          parsed.host = newParsed.host;
          updatedUrl = parsed.toString();
        } catch (_e) {
          updatedUrl = t.playlist_url;
        }
      }

      try {
        const res = await iboClient.addPlaylist({
          mac_address: t.mac_address,
          product: t.ibo_product_id,
          device_key: t.device_key,
          playlist_name: t.playlist_name,
          playlist_url: updatedUrl,
          protect_pin: t.protect_pin ?? true,
          pin_code: t.pin_code || '0000',
          dry_run
        });

        if (!dry_run && res.success) {
          t.playlist_url = updatedUrl;
          t.last_playlist_result = res;
          t.updated_at = new Date().toISOString();
        }

        results.push({
          mac_address: t.mac_address,
          product_name: t.product_name,
          new_playlist_url: updatedUrl,
          success: Boolean(res.success),
          message: res.message
        });
      } catch (err) {
        results.push({
          mac_address: t.mac_address,
          product_name: t.product_name,
          new_playlist_url: updatedUrl,
          success: false,
          error: err.message
        });
      }
    }

    if (!dry_run && results.length > 0) {
      this._saveTrials();
    }

    return {
      sucesso: true,
      dry_run,
      total_matched: candidates.length,
      updated_count: results.filter((r) => r.success).length,
      results
    };
  }

  /**
   * Avalia e ativa um usuário SOMENTE SE:
   * 1. Já completou os 7 dias de teste grátis (`has_completed_trial_period === true` ou `force_before_7_days === true`)
   * 2. A conta do usuário continua ativa (`user_account_active === true`)
   * 3. Ainda não foi ativado
   */
  async evaluateAndActivateTrial(
    idOrMac,
    {
      force_before_7_days = false,
      dry_run = false,
      confirm_spend = false,
      cashback = false,
      product = null,
      device_key = '',
      customer_name = '',
      playlist_name = '',
      playlist_url = '',
      pin_code = '0000'
    } = {}
  ) {
    let rawTrial = this.trials.find(
      (item) => item.id === idOrMac || item.mac_address === formatMac(idOrMac) || item.customer_id === idOrMac
    );

    // Se o cliente não estava registrado no Trial, mas force_before_7_days = true (ativação direta na API 2),
    // cria o registro automaticamente para manter o histórico completo!
    if (!rawTrial && force_before_7_days) {
      const reg = await this.registerTrial({
        mac_address: idOrMac,
        device_key,
        product,
        playlist_name,
        playlist_url,
        pin_code,
        customer_name,
        user_account_active: true,
        inject_playlist_now: Boolean(playlist_url),
        dry_run
      });
      rawTrial = this.trials.find((item) => item.id === reg.trial.id);
    }

    if (!rawTrial) {
      throw new Error(
        'Dispositivo não encontrado na lista de controle de 7 dias. Cadastre primeiro na API 1 (acao: "criar_teste") ou envie "force_before_7_days": true.'
      );
    }

    const decorated = this._decorateTrial(rawTrial);

    // Regra 1: Se o usuário abandonou no 1º ou 2º dia (conta inativa), bloqueia gasto de créditos!
    if (!decorated.user_account_active) {
      rawTrial.status = 'abandoned';
      rawTrial.updated_at = new Date().toISOString();
      this._saveTrials();
      return {
        activated: false,
        credits_saved: true,
        reason:
          'ECONOMIA DE CRÉDITO: A conta deste usuário está marcada como INATIVA/ABANDONADA. Nenhum crédito da AtiveApp foi gasto.',
        trial: this._decorateTrial(rawTrial)
      };
    }

    // Regra 2: Verificar se já se passaram os 7 dias de teste grátis
    if (!decorated.has_completed_trial_period && !force_before_7_days) {
      return {
        activated: false,
        credits_saved: true,
        reason: `AGUARDANDO FIM DO TESTE GRÁTIS: O usuário está no dia ${decorated.elapsed_days} de ${decorated.required_days}. A ativação anual só será paga após ${decorated.eligible_for_paid_activation_at} se a conta continuar ativa.`,
        trial: decorated
      };
    }

    if (rawTrial.status === 'activated') {
      return {
        activated: true,
        already_activated: true,
        reason: 'Este dispositivo já consta como ativado.',
        trial: decorated
      };
    }

    // Consulta o /check-mac na fila antes de pagar para garantir que ainda não está ativo por outro meio
    // e para confirmar se o aplicativo selecionado realmente existe!
    let macCheck = null;
    if (!dry_run) {
      try {
        macCheck = await iboClient.checkMac({
          mac_address: rawTrial.mac_address,
          product: rawTrial.ibo_product_id
        });
        // Se o MAC não existir no app selecionado, tenta auto-detectar o app correto antes de gastar crédito na AtiveApp!
        if (macCheck.exists === false) {
          const detection = await iboClient.detectAppForMac({
            mac_address: rawTrial.mac_address,
            preferred_product: rawTrial.ibo_product_id,
            scope: 'popular'
          });
          // Auto-switch desativado para manter app original escolhido
          /*
          if (detection.found && detection.detected_product) {
            rawTrial.product_key = detection.detected_product.key;
            rawTrial.product_name = detection.detected_product.name;
            rawTrial.ibo_product_id = detection.detected_product.ibo_id;
            rawTrial.ativeapp_product_id = detection.detected_product.ativeapp_id;
            rawTrial.estimated_credits = detection.detected_product.price_credits;
            macCheck = detection.check_mac;
            this._saveTrials();
          }
          */
        }
        // Se já tem mais de 30 dias de validade lá no site da IBO, nem precisa gastar crédito!
        if (macCheck && macCheck.is_activated && macCheck.days_remaining > 30) {
          rawTrial.status = 'activated';
          rawTrial.expiration_date = macCheck.expiration_date;
          rawTrial.updated_at = new Date().toISOString();
          this._saveTrials();
          return {
            activated: true,
            credits_saved: true,
            reason: `ECONOMIA DE CRÉDITO: O /check-mac detectou que o MAC já está ativado até ${macCheck.expiration_date} (${macCheck.days_remaining} dias restantes). Nenhum crédito foi gasto!`,
            mac_check: macCheck,
            trial: this._decorateTrial(rawTrial)
          };
        }
      } catch (err) {
        console.warn('[TrialManager] Aviso ao checar MAC antes da ativação:', err.message);
      }
    }

        // Solicita a ativação anual oficial diretamente na API da IBOSOL
    if (dry_run) {
      return {
        activated: false,
        dry_run: true,
        reason: 'Simulação (dry_run) - Nenhuma ativação oficial executada',
        mac_check: macCheck,
        trial: this._decorateTrial(rawTrial)
      };
    }

    const cleanMac = ibosolDirectClient.formatMac(rawTrial.mac_address);
    const targetAppId = ibosolDirectClient.resolveAppId(rawTrial.product_key || rawTrial.app_id || rawTrial.ibo_product_id || 13);
    let activationRes;
    try {
      activationRes = await ibosolDirectClient.activateApp(cleanMac, targetAppId);
      console.log(`[TrialManager] Ativação anual oficial realizada com sucesso na IBOSOL para ${cleanMac} (App ID ${targetAppId}):`, JSON.stringify(activationRes));
    } catch (actErr) {
      console.error(`[TrialManager] Erro ao ativar aplicativo na IBOSOL para ${cleanMac}:`, actErr.message);
      return {
        activated: false,
        dry_run: false,
        error: actErr.message,
        mac_check: macCheck,
        trial: this._decorateTrial(rawTrial)
      };
    }

    const isSuccess = Boolean(activationRes && (
      activationRes.status === true ||
      activationRes.status === 'active' ||
      activationRes.success ||
      activationRes.msg === 'App Activated' ||
      activationRes.code === 200 ||
      activationRes.statusCode === 200 ||
      (activationRes.data && activationRes.data.status === true)
    ));

    if (isSuccess) {
      rawTrial.status = 'activated';
      rawTrial.ibosol_activation_response = activationRes;
      rawTrial.expiration_date = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      rawTrial.updated_at = new Date().toISOString();
      this._saveTrials();

      if (rawTrial.playlist_url) {
        try {
          const appPlatformName = ibosolDirectClient.resolveAppPlatform(targetAppId, rawTrial.product_name);
          await ibosolDirectClient._fetch('https://backend-apis.ibosol.com/api/save-playlist', {
            method: 'POST',
            headers: ibosolDirectClient.getHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              mac_address: cleanMac,
              app_id: targetAppId,
              playlist_name: rawTrial.playlist_name || 'TV FAST PRO',
              playlist_type: 'm3u',
              playlist_url: rawTrial.playlist_url,
              protect: '1',
              pin: rawTrial.pin_code || '0000',
              app_platform: appPlatformName,
              app_url: 'https://ibosol.com'
            })
          });
        } catch (pErr) {
          console.warn(`[TrialManager] Aviso ao sincronizar playlist na IBOSOL:`, pErr.message);
        }
      }
    }

    return {
      activated: isSuccess,
      dry_run: false,
      activation_result: activationRes,
      mac_check: macCheck,
      trial: this._decorateTrial(rawTrial)
    };
  }

  /**
   * Processa todos os trials que já completaram 7 dias e continuam com a conta ativa
   */
  async processAllEligibleTrials({ dry_run = true, confirm_spend = false } = {}) {
    const all = this.listTrials();
    const eligible = all.filter((t) => t.can_activate_without_wasting_credits);
    const results = [];

    for (const t of eligible) {
      try {
        const res = await this.evaluateAndActivateTrial(t.id, {
          dry_run,
          confirm_spend
        });
        results.push({ mac_address: t.mac_address, success: true, ...res });
      } catch (err) {
        results.push({ mac_address: t.mac_address, success: false, error: err.message });
      }
    }

    return {
      total_trials: all.length,
      eligible_count: eligible.length,
      dry_run,
      results
    };
  }

  /**
   * Processa o Webhook recebido da AtiveApp (POST /api/webhook/ativeapp)
   * Inclui Auto-Diagnóstico quando o status vem "Incorreto" (descobre qual é o app real do MAC!).
   */
  async handleAtiveAppWebhook(payload) {
    const config = loadConfig();
    const entry = {
      id: `wh_${Date.now()}`,
      received_at: new Date().toISOString(),
      payload,
      auto_diagnosis: null
    };

    const macFormatted = formatMac(payload?.mac_app);
    const histId = payload?.id;

    const trial = this.trials.find(
      (t) =>
        (histId && t.ativeapp_historico_id === histId) ||
        (macFormatted && t.mac_address === macFormatted)
    );

    if (trial) {
      if (payload.status === 'Ativado') {
        trial.status = 'activated';
        trial.expiration_date = payload.data_expiracao || trial.expiration_date;
      } else if (payload.status === 'Incorreto') {
        trial.status = 'activation_error';
      }
      trial.ativeapp_last_webhook = payload;
      trial.updated_at = new Date().toISOString();
      this._saveTrials();
    }

    // Se a ativação deu "Incorreto" e temos o MAC, roda o detector em background/fila para já deixar pronto o reenvio!
    if (payload?.status === 'Incorreto' && macFormatted && config.auto_fix_wrong_app_on_webhook !== false) {
      try {
        const detection = await iboClient.detectAppForMac({
          mac_address: macFormatted,
          preferred_product: trial ? trial.ibo_product_id : null,
          scope: 'popular'
        });
        entry.auto_diagnosis = {
          detected: detection.found,
          correct_app_name: detection.detected_product ? detection.detected_product.name : null,
          correct_ativeapp_id: detection.detected_product ? detection.detected_product.ativeapp_id : null,
          recommended_resend_payload:
            detection.found && detection.detected_product && histId
              ? {
                  historico_id: histId,
                  app_id: detection.detected_product.ativeapp_id,
                  mac_app: macFormatted,
                  obs: `Correção automática de app para ${detection.detected_product.name}`
                }
              : null
        };
        if (trial && detection.found && detection.detected_product) {
          trial.product_key = detection.detected_product.key;
          trial.product_name = detection.detected_product.name;
          trial.ibo_product_id = detection.detected_product.ibo_id;
          trial.ativeapp_product_id = detection.detected_product.ativeapp_id;
          trial.recommended_resend = entry.auto_diagnosis.recommended_resend_payload;
          this._saveTrials();
        }
      } catch (err) {
        entry.auto_diagnosis = { error: err.message };
      }
    }

    this.webhookLogs.unshift(entry);
    if (this.webhookLogs.length > 100) this.webhookLogs.pop();
    this._saveWebhookLogs();

    return {
      matched_trial: trial ? this._decorateTrial(trial) : null,
      auto_diagnosis: entry.auto_diagnosis,
      logged: true
    };
  }

  getWebhookLogs() {
    return this.webhookLogs;
  }

  /**
   * Agendador opcional em background para verificar trials que completaram 7 dias
   */
  startScheduler(intervalMinutes = 60) {
    this.stopScheduler();
    const ms = Math.max(5, Number(intervalMinutes) || 60) * 60 * 1000;
    this.schedulerState.running = true;
    this.schedulerState.interval_minutes = Math.round(ms / 60000);

    this.schedulerTimer = setInterval(async () => {
      const cfg = loadConfig();
      const dryRun = Boolean(cfg.safe_credit_lock);
      try {
        const res = await this.processAllEligibleTrials({
          dry_run: dryRun,
          confirm_spend: !dryRun
        });
        this.schedulerState.last_run_at = new Date().toISOString();
        this.schedulerState.last_result = {
          eligible_count: res.eligible_count,
          dry_run: res.dry_run
        };
        this.schedulerState.runs_count += 1;
      } catch (err) {
        this.schedulerState.last_run_at = new Date().toISOString();
        this.schedulerState.last_result = { error: err.message };
      }
    }, ms);

    return this.getSchedulerStatus();
  }

  stopScheduler() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.schedulerState.running = false;
    return this.getSchedulerStatus();
  }

  getSchedulerStatus() {
    return { ...this.schedulerState };
  }
}

module.exports = new TrialManager();
