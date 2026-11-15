const { DEFAULT_PRODUCT_CATALOG, loadConfig, formatMac, resolveProduct } = require('./config');

const IBO_BASE_URL = 'https://activation.iboplayer.com';
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

class IboClient {
  constructor() {
    // Sessão reutilizável para economizar requisições de GET (CSRF + Cookies)
    this.session = {
      cookies: {},
      csrfToken: null,
      updatedAt: 0,
      ttlMs: 45 * 60 * 1000 // 45 minutos (sessão do Laravel dura 120 min)
    };

    // Cache em memória para /check-mac
    this.macCache = new Map();

    // Fila de requisições para nunca estourar o Rate Limit de 10 req/min da IBO
    this.queue = [];
    this.isProcessingQueue = false;
    this.lastRequestTime = 0;

    // Histórico recente de operações na fila (para monitoramento no painel)
    this.recentJobs = [];

    // Métricas de telemetria
    this.stats = {
      total_queued: 0,
      total_completed: 0,
      total_failed: 0,
      cache_hits: 0,
      rate_limits_429: 0,
      csrf_renewals: 0,
      auto_detections_found: 0
    };
  }

  async _fetchWithTimeout(url, options = {}) {
    const config = loadConfig();
    const timeoutMs = Number(config.http_timeout_ms) || 20000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`Timeout (${timeoutMs}ms) ao conectar em ${url}`);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  clearMacCache(mac_address = null) {
    if (!mac_address) {
      const count = this.macCache.size;
      this.macCache.clear();
      return { cleared: count, mode: 'all' };
    }
    const macFormatted = formatMac(mac_address);
    let cleared = 0;
    for (const key of this.macCache.keys()) {
      if (key.endsWith(`:${macFormatted}`)) {
        this.macCache.delete(key);
        cleared++;
      }
    }
    return { cleared, mac_address: macFormatted, mode: 'single_mac' };
  }

  clearPendingQueue() {
    const cancelledCount = this.queue.length;
    while (this.queue.length > 0) {
      const job = this.queue.shift();
      job.status = 'cancelled';
      job.finishedAt = new Date().toISOString();
      job.error = 'Cancelado manualmente via /api/queue/clear';
      this._recordJob(job);
      job.reject(new Error('Job cancelado manualmente na fila.'));
    }
    return { cancelled_jobs: cancelledCount };
  }

  _updateCookies(setCookieHeaders = []) {
    for (const raw of setCookieHeaders) {
      const firstPart = raw.split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx > 0) {
        const name = firstPart.slice(0, eqIdx).trim();
        const val = firstPart.slice(eqIdx + 1).trim();
        this.session.cookies[name] = val;
      }
    }
  }

  _getCookieHeader() {
    return Object.entries(this.session.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async _waitRateLimitSlot() {
    const config = loadConfig();
    const minInterval = Number(config.ibo_queue_interval_ms) || 7000;
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed < minInterval) {
      const waitMs = minInterval - elapsed;
      await new Promise((r) => setTimeout(r, waitMs));
    }
    this.lastRequestTime = Date.now();
  }

  /**
   * Enfileira qualquer tarefa que precise conversar com activation.iboplayer.com
   * @param {string} type
   * @param {object} meta
   * @param {Function} taskFn
   * @param {boolean} highPriority - Se true, entra na frente da fila!
   */
  enqueue(type, meta, taskFn, highPriority = false) {
    return new Promise((resolve, reject) => {
      this.stats.total_queued++;
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const job = {
        id: jobId,
        type,
        meta,
        priority: highPriority ? 'high' : 'normal',
        status: 'queued',
        queuedAt: new Date().toISOString(),
        startedAt: null,
        finishedAt: null,
        taskFn,
        resolve,
        reject
      };
      if (highPriority) {
        this.queue.unshift(job);
      } else {
        this.queue.push(job);
      }
      this._recordJob(job);
      this._processQueue();
    });
  }

  _recordJob(job) {
    const summary = {
      id: job.id,
      type: job.type,
      meta: job.meta,
      status: job.status,
      queuedAt: job.queuedAt,
      startedAt: job.startedAt,
      finishedAt: job.finishedAt,
      resultSummary: job.resultSummary || null,
      error: job.error || null
    };
    const existingIdx = this.recentJobs.findIndex((j) => j.id === job.id);
    if (existingIdx >= 0) {
      this.recentJobs[existingIdx] = summary;
    } else {
      this.recentJobs.unshift(summary);
      if (this.recentJobs.length > 50) {
        this.recentJobs.pop();
      }
    }
  }

  async _processQueue() {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift();
      job.status = 'processing';
      job.startedAt = new Date().toISOString();
      this._recordJob(job);

      try {
        const result = await job.taskFn();
        job.status = 'completed';
        job.finishedAt = new Date().toISOString();
        job.resultSummary = result?.message || result?.status || 'OK';
        this.stats.total_completed++;
        this._recordJob(job);
        job.resolve(result);
      } catch (err) {
        job.status = 'failed';
        job.finishedAt = new Date().toISOString();
        job.error = err.message;
        this.stats.total_failed++;
        this._recordJob(job);
        job.reject(err);
      }
    }

    this.isProcessingQueue = false;
  }

  getQueueStatus() {
    const config = loadConfig();
    return {
      isProcessing: this.isProcessingQueue,
      pendingCount: this.queue.length,
      intervalMs: Number(config.ibo_queue_interval_ms) || 7000,
      hasActiveSession: Boolean(
        this.session.csrfToken && Date.now() - this.session.updatedAt < this.session.ttlMs
      ),
      sessionAgeSec: this.session.updatedAt
        ? Math.floor((Date.now() - this.session.updatedAt) / 1000)
        : null,
      cacheCount: this.macCache.size,
      stats: this.stats,
      pendingJobs: this.queue.map((j, idx) => ({
        position: idx + 1,
        id: j.id,
        type: j.type,
        priority: j.priority || 'normal',
        meta: j.meta,
        queuedAt: j.queuedAt
      })),
      recentJobs: this.recentJobs.slice(0, 25)
    };
  }

  async _ensureSession(forceRefresh = false) {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.session.csrfToken &&
      Object.keys(this.session.cookies).length > 0 &&
      now - this.session.updatedAt < this.session.ttlMs
    ) {
      return this.session.csrfToken;
    }

    await this._waitRateLimitSlot();
    this.stats.csrf_renewals++;
    const res = await this._fetchWithTimeout(`${IBO_BASE_URL}/check-mac`, {
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];
    this._updateCookies(setCookies);

    const html = await res.text();
    const tokenMatch = html.match(/name="_token"\s+value="([^"]+)"/);
    if (!tokenMatch) {
      throw new Error('Não foi possível obter o token CSRF de activation.iboplayer.com');
    }

    this.session.csrfToken = tokenMatch[1];
    this.session.updatedAt = Date.now();
    return this.session.csrfToken;
  }

  _parseCheckMacHtml(html, macFormatted, productObj) {
    // Extrair área pós-</form>
    const afterForm = html.split('</form>')[1] || html;
    const sectionContent = afterForm.split('</section>')[0] || afterForm;

    // Capturar mensagem
    let message = null;
    const msgMatch = sectionContent.match(
      /<div[^>]*>\s*Message\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/i
    );
    if (msgMatch) {
      message = msgMatch[1].replace(/<[^>]+>/g, '').trim();
    }

    // Capturar erros de validação caso existam
    if (!message) {
      const errMatch = html.match(/class="[^"]*text-red-[^"]*"[^>]*>([\s\S]*?)<\/p>/i);
      if (errMatch) {
        message = errMatch[1].replace(/<[^>]+>/g, '').trim();
      }
    }

    // Capturar Expiration Date
    let expirationDate = null;
    const expMatch = sectionContent.match(
      /<div[^>]*>\s*Expiration Date\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/i
    );
    if (expMatch) {
      expirationDate = expMatch[1].replace(/<[^>]+>/g, '').trim();
    } else if (message) {
      const dateInMsg = message.match(/(\d{4}-\d{2}-\d{2})/);
      if (dateInMsg) expirationDate = dateInMsg[1];
    }

    const msgLower = (message || '').toLowerCase();
    const exists = !msgLower.includes('does not exist') && !msgLower.includes('not found');
    const isActivated =
      exists && (msgLower.includes('activated') || Boolean(expirationDate));

    let daysRemaining = null;
    let isExpired = false;
    if (expirationDate) {
      const expTime = new Date(`${expirationDate}T23:59:59Z`).getTime();
      if (!Number.isNaN(expTime)) {
        daysRemaining = Math.ceil((expTime - Date.now()) / (1000 * 60 * 60 * 24));
        isExpired = daysRemaining < 0;
      }
    }

    return {
      success: true,
      mac_address: macFormatted,
      product: {
        name: productObj.name,
        ibo_id: productObj.ibo_id,
        ativeapp_id: productObj.ativeapp_id
      },
      exists,
      is_activated: isActivated && !isExpired,
      is_expired: isExpired,
      expiration_date: expirationDate,
      days_remaining: daysRemaining,
      message: message || 'Resposta recebida sem mensagem explícita',
      checked_at: new Date().toISOString()
    };
  }

  /**
   * Consulta o status de um MAC no site oficial usando a fila anti-bloqueio
   */
  async checkMac({ mac_address, product, force_refresh = false }) {
    const config = loadConfig();
    const macFormatted = formatMac(mac_address);
    if (!macFormatted || macFormatted.length < 17) {
      throw new Error('MAC Address inválido. Use o formato XX:XX:XX:XX:XX:XX');
    }

    const productObj = resolveProduct(product || config.default_product);
    const cacheKey = `${productObj.ibo_id}:${macFormatted}`;
    const cacheTtlMs = (Number(config.check_mac_cache_ttl_sec) || 300) * 1000;

    if (!force_refresh && this.macCache.has(cacheKey)) {
      const cached = this.macCache.get(cacheKey);
      if (Date.now() - cached.timestamp < cacheTtlMs) {
        this.stats.cache_hits++;
        return { ...cached.data, from_cache: true };
      }
    }

    return this.enqueue(
      'check-mac',
      { mac_address: macFormatted, product: productObj.name },
      async () => {
        let token = await this._ensureSession(false);

        const doPost = async (csrf) => {
          await this._waitRateLimitSlot();
          const body = new URLSearchParams({
            _token: csrf,
            _method: 'POST',
            product: productObj.ibo_id,
            mac_address: macFormatted
          });

          const res = await this._fetchWithTimeout(`${IBO_BASE_URL}/check-mac`, {
            method: 'POST',
            headers: {
              'User-Agent': USER_AGENT,
              'Content-Type': 'application/x-www-form-urlencoded',
              Cookie: this._getCookieHeader(),
              Origin: IBO_BASE_URL,
              Referer: `${IBO_BASE_URL}/check-mac`
            },
            body: body.toString(),
            redirect: 'manual'
          });

          const setCookies =
            typeof res.headers.getSetCookie === 'function'
              ? res.headers.getSetCookie()
              : [];
          this._updateCookies(setCookies);

          // Se for redirect (302), seguir o redirect mantendo cookies
          if (res.status === 301 || res.status === 302) {
            const loc = res.headers.get('location') || `${IBO_BASE_URL}/check-mac`;
            const redirectUrl = loc.startsWith('http') ? loc : `${IBO_BASE_URL}${loc}`;
            await this._waitRateLimitSlot();
            const resFollow = await this._fetchWithTimeout(redirectUrl, {
              method: 'GET',
              headers: {
                'User-Agent': USER_AGENT,
                Cookie: this._getCookieHeader(),
                Referer: `${IBO_BASE_URL}/check-mac`
              }
            });
            this._updateCookies(
              typeof resFollow.headers.getSetCookie === 'function'
                ? resFollow.headers.getSetCookie()
                : []
            );
            return { status: resFollow.status, html: await resFollow.text(), headers: resFollow.headers };
          }

          return { status: res.status, html: await res.text(), headers: res.headers };
        };

        let response = await doPost(token);

        // Se sessão expirou (419 Page Expired), renova sessão e tenta 1 vez
        if (response.status === 419) {
          token = await this._ensureSession(true);
          response = await doPost(token);
        }

        // Auto-retry inteligente se tomar 429
        if (response.status === 429) {
          this.stats.rate_limits_429++;
          console.warn('[IboClient] 429 detectado em /check-mac. Aguardando 15s para auto-retry...');
          await new Promise((r) => setTimeout(r, 15000));
          response = await doPost(token);
        }

        if (response.status === 429) {
          throw new Error('Rate limit atingido no site IBO Player (429). Tente novamente em 1 minuto.');
        }

        // Atualizar token se presente no novo HTML
        const newTokenMatch = response.html.match(/name="_token"\s+value="([^"]+)"/);
        if (newTokenMatch) {
          this.session.csrfToken = newTokenMatch[1];
          this.session.updatedAt = Date.now();
        }

        const parsed = this._parseCheckMacHtml(response.html, macFormatted, productObj);
        this.macCache.set(cacheKey, { timestamp: Date.now(), data: parsed });
        return { ...parsed, from_cache: false };
      }
    );
  }

  /**
   * Preenche TODOS os campos de /add-play-list automaticamente (incluindo PIN padrão 0000).
   * Se auto_detect_app === true, verifica primeiro se o MAC existe no app selecionado e,
   * caso o usuário tenha selecionado o app errado, descobre automaticamente o app correto antes de injetar!
   */
  async addPlaylist({
    mac_address,
    product,
    device_key = '',
    playlist_name,
    playlist_url,
    protect_pin,
    pin_code,
    auto_detect_app = false,
    auto_detect_scope = 'popular',
    dry_run = false
  }) {
    const config = loadConfig();
    const macFormatted = formatMac(mac_address);
    if (!macFormatted || macFormatted.length < 17) {
      throw new Error('MAC Address inválido. Use o formato XX:XX:XX:XX:XX:XX');
    }

    let productObj = resolveProduct(product || config.default_product);
    let autoDetectionInfo = null;

    if (auto_detect_app && !dry_run) {
      const detection = await this.detectAppForMac({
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
      // Auto-switch desativado para garantir que o app escolhido pelo revendedor seja preservado
      // if (detection.found && detection.detected_product) { productObj = detection.detected_product; }
    }
    const finalPlaylistName = (playlist_name || config.default_playlist_name || 'TV FAST').trim();
    const finalPlaylistUrl = (playlist_url || config.default_playlist_url || '').trim();

    if (!finalPlaylistUrl) {
      throw new Error('O campo playlist_url (Host/M3U da Playlist) é obrigatório.');
    }

    const usePin =
      protect_pin !== undefined ? Boolean(protect_pin) : Boolean(config.default_protect_pin ?? true);
    const finalPin = String(pin_code || config.default_pin || '0000').replace(/[^0-9]/g, '') || '0000';

    if (finalPin.length < 4) {
      throw new Error('O código PIN precisa ter no mínimo 4 dígitos numéricos.');
    }

    const formPayload = {
      type: '',
      _method: 'POST',
      product: productObj.ibo_id,
      mac_address: macFormatted,
      device_key: String(device_key || '').trim(),
      playlist_name: finalPlaylistName,
      playlist_url: finalPlaylistUrl
    };

    if (usePin) {
      formPayload.protect_pin = '1';
      formPayload.pin_code = finalPin;
      formPayload.pin_code_confirmation = finalPin;
    }

    if (dry_run) {
      return {
        success: true,
        dry_run: true,
        message: 'Simulação (Dry-Run): Todos os campos foram preenchidos e validados, sem enviar ao servidor.',
        submitted_fields: {
          ...formPayload,
          product_name: productObj.name
        }
      };
    }

    return this.enqueue(
      'add-playlist',
      {
        mac_address: macFormatted,
        product: productObj.name,
        playlist_name: finalPlaylistName,
        pin: usePin ? finalPin : 'disabled'
      },
      async () => {
        let token = await this._ensureSession(false);

        const doPost = async (csrf) => {
          await this._waitRateLimitSlot();
          const bodyParams = new URLSearchParams({
            _token: csrf,
            ...formPayload
          });

          const res = await this._fetchWithTimeout(`${IBO_BASE_URL}/add-play-list`, {
            method: 'POST',
            headers: {
              'User-Agent': USER_AGENT,
              'Content-Type': 'application/x-www-form-urlencoded',
              Cookie: this._getCookieHeader(),
              Origin: IBO_BASE_URL,
              Referer: `${IBO_BASE_URL}/add-play-list`
            },
            body: bodyParams.toString(),
            redirect: 'manual'
          });

          this._updateCookies(
            typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
          );

          if (res.status === 301 || res.status === 302) {
            const loc = res.headers.get('location') || `${IBO_BASE_URL}/add-play-list`;
            const redirectUrl = loc.startsWith('http') ? loc : `${IBO_BASE_URL}${loc}`;
            await this._waitRateLimitSlot();
            const resFollow = await this._fetchWithTimeout(redirectUrl, {
              method: 'GET',
              headers: {
                'User-Agent': USER_AGENT,
                Cookie: this._getCookieHeader(),
                Referer: `${IBO_BASE_URL}/add-play-list`
              }
            });
            this._updateCookies(
              typeof resFollow.headers.getSetCookie === 'function'
                ? resFollow.headers.getSetCookie()
                : []
            );
            return { status: resFollow.status, html: await resFollow.text() };
          }

          return { status: res.status, html: await res.text() };
        };

        let response = await doPost(token);
        if (response.status === 419) {
          token = await this._ensureSession(true);
          response = await doPost(token);
        }

        if (response.status === 429) {
          this.stats.rate_limits_429++;
          console.warn('[IboClient] 429 detectado em /add-play-list. Aguardando 15s para auto-retry...');
          await new Promise((r) => setTimeout(r, 15000));
          response = await doPost(token);
        }

        if (response.status === 429) {
          throw new Error('Rate limit atingido no site IBO Player (429). Aguarde 1 minuto.');
        }

        const html = response.html;
        const newTokenMatch = html.match(/name="_token"\s+value="([^"]+)"/);
        if (newTokenMatch) {
          this.session.csrfToken = newTokenMatch[1];
          this.session.updatedAt = Date.now();
        }

        // Extrair alertas de sucesso ou erro na página
        let alertMessage = null;
        let isError = false;

        // Procura mensagens de alerta ou texto de retorno no <main>
        const mainPart = (html.split('<main')[1] || html).split('</main>')[0] || html;
        const redMatches = [...mainPart.matchAll(/class="[^"]*(?:text-red|bg-red|alert-danger)[^"]*"[^>]*>([\s\S]*?)<\//gi)];
        const greenMatches = [
          ...mainPart.matchAll(/class="[^"]*(?:text-green|bg-green|text-success|bg-success|alert-success)[^"]*"[^>]*>([\s\S]*?)<\//gi)
        ];

        for (const m of redMatches) {
          const txt = m[1].replace(/<[^>]+>/g, '').trim();
          if (txt && txt !== 'PIN codes do not match.') {
            alertMessage = txt;
            isError = true;
            break;
          }
        }

        if (!alertMessage) {
          for (const m of greenMatches) {
            const txt = m[1].replace(/<[^>]+>/g, '').trim();
            if (txt) {
              alertMessage = txt;
              isError = false;
              break;
            }
          }
        }

        // Também checa estrutura de Message padrão igual ao check-mac
        if (!alertMessage) {
          const msgBlock = mainPart.match(/<div[^>]*>\s*Message\s*<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/i);
          if (msgBlock) {
            alertMessage = msgBlock[1].replace(/<[^>]+>/g, '').trim();
            const low = alertMessage.toLowerCase();
            isError = low.includes('error') || low.includes('not exist') || low.includes('invalid') || low.includes('fail');
          }
        }

        return {
          success: !isError && response.status < 400,
          http_status: response.status,
          message: alertMessage || (response.status === 200 ? 'Formulário enviado com sucesso!' : 'Status HTTP ' + response.status),
          auto_detection: autoDetectionInfo,
          submitted_fields: {
            product: productObj.ibo_id,
            product_name: productObj.name,
            mac_address: macFormatted,
            device_key: formPayload.device_key,
            playlist_name: finalPlaylistName,
            playlist_url: finalPlaylistUrl,
            protect_pin: usePin,
            pin_code: usePin ? finalPin : null
          },
          processed_at: new Date().toISOString()
        };
      }
    );
  }

  /**
   * Remove / Inutiliza a playlist do usuário sobrescrevendo o mesmo playlist_name
   * pelo /add-play-list com uma URL desativada/bloqueada e PIN 0000 (Opção 1).
   */
  async removePlaylist({
    mac_address,
    product,
    device_key = '',
    playlist_name,
    blocked_url = 'http://bloqueado.inativo.local/lista-removida.m3u',
    pin_code,
    protect_pin = true,
    dry_run = false
  }) {
    const config = loadConfig();
    const finalName = (playlist_name || config.default_playlist_name || 'TV FAST').trim();
    const finalBlockedUrl = (
      blocked_url ||
      config.default_blocked_playlist_url ||
      'http://bloqueado.inativo.local/lista-removida.m3u'
    ).trim();

    const res = await this.addPlaylist({
      mac_address,
      product,
      device_key,
      playlist_name: finalName,
      playlist_url: finalBlockedUrl,
      protect_pin,
      pin_code: pin_code || config.default_pin || '0000',
      dry_run
    });

    return {
      ...res,
      action: 'remove_playlist_overwrite',
      message: dry_run
        ? `Simulação (Dry-Run): A playlist "${finalName}" seria sobrescrita/desativada com URL de bloqueio.`
        : `Playlist "${finalName}" sobrescrita/desativada com sucesso! (${res.message})`
    };
  }

  /**
   * Auto-Detecta em qual aplicativo da família IBOSOL o MAC Address está instalado!
   * Se o usuário selecionou o app errado (ex: selecionou IBO Play mas instalou IBO Player ou BOB Player),
   * testa primeiro o app selecionado e, se não existir nele, varre os candidatos automaticamente
   * na fila segura, parando assim que encontrar (`exists === true`).
   */
  async detectAppForMac({
    mac_address,
    preferred_product = null,
    scope = 'popular', // 'popular' (Top 8 mais usados) | 'cheap' (0.8 créd.) | 'all' (Todos os 25)
    custom_candidates = null,
    force_refresh = false
  }) {
    const macFormatted = formatMac(mac_address);
    if (!macFormatted || macFormatted.length < 17) {
      throw new Error('MAC Address inválido. Use o formato XX:XX:XX:XX:XX:XX');
    }

    // 1. Verifica primeiro se já existe no cache em memória de qualquer produto!
    if (!force_refresh) {
      for (const [cacheKey, entry] of this.macCache.entries()) {
        if (cacheKey.endsWith(`:${macFormatted}`) && entry.data && entry.data.exists === true) {
          const cachedProd = resolveProduct(entry.data.product.ibo_id);
          return {
            sucesso: true,
            found: true,
            from_cache: true,
            mac_address: macFormatted,
            detected_product: cachedProd,
            check_result: entry.data,
            attempts_count: 0,
            tested_apps: [cachedProd.name],
            message: `App identificado instantaneamente via cache: ${cachedProd.name} (${entry.data.message})`
          };
        }
      }
    }

    // 2. Montar lista ordenada de candidatos para testar
    const popularKeys = [
      'ibo_play',
      'ibo_player',
      'cr_player',
      'bob_player',
      'iboxx_player',
      'iboss_player',
      'king4k_player',
      'ibo_stb'
    ];

    let baseList = [];
    if (Array.isArray(custom_candidates) && custom_candidates.length > 0) {
      baseList = custom_candidates.map((c) => resolveProduct(c)).filter((p) => p && p.key !== 'custom');
    } else if (scope === 'cheap') {
      baseList = DEFAULT_PRODUCT_CATALOG.filter((p) => p.price_credits === 0.8);
    } else if (scope === 'all') {
      const top = popularKeys.map((k) => resolveProduct(k));
      const rest = DEFAULT_PRODUCT_CATALOG.filter((p) => !popularKeys.includes(p.key));
      baseList = [...top, ...rest];
    } else {
      // 'popular' (default): os 8 aplicativos que representam 99% das instalações reais
      baseList = popularKeys.map((k) => resolveProduct(k));
    }

    // Se o usuário informou um preferred_product, coloca ele em 1º lugar da fila de teste!
    const candidates = [];
    const seenIds = new Set();
    if (preferred_product) {
      const pref = resolveProduct(preferred_product);
      if (pref && pref.ibo_id) {
        candidates.push(pref);
        seenIds.add(pref.ibo_id);
      }
    }
    for (const item of baseList) {
      if (item && item.ibo_id && !seenIds.has(item.ibo_id)) {
        candidates.push(item);
        seenIds.add(item.ibo_id);
      }
    }

    const testedApps = [];
    for (const candidate of candidates) {
      testedApps.push(candidate.name);
      const check = await this.checkMac({
        mac_address: macFormatted,
        product: candidate.ibo_id,
        force_refresh
      });

      if (check.exists) {
        this.stats.auto_detections_found++;
        const prefObj = preferred_product ? resolveProduct(preferred_product) : null;
        const wasWrongAppSelected = Boolean(prefObj && prefObj.ibo_id !== candidate.ibo_id);
        return {
          sucesso: true,
          found: true,
          from_cache: Boolean(check.from_cache),
          mac_address: macFormatted,
          was_wrong_app_selected: wasWrongAppSelected,
          selected_product: prefObj ? { name: prefObj.name, key: prefObj.key, ibo_id: prefObj.ibo_id } : null,
          detected_product: candidate,
          check_result: check,
          attempts_count: testedApps.length,
          tested_apps: testedApps,
          message: wasWrongAppSelected
            ? `⚠️ O usuário selecionou "${prefObj.name}", mas o MAC pertence na verdade ao app "${candidate.name}" (${candidate.price_credits} créd.)!`
            : `✅ Confirmado! O MAC pertence ao aplicativo "${candidate.name}" (${candidate.price_credits} créd.).`
        };
      }
    }

    return {
      sucesso: true,
      found: false,
      mac_address: macFormatted,
      detected_product: null,
      attempts_count: testedApps.length,
      tested_apps: testedApps,
      message: `O MAC ${macFormatted} não foi encontrado nos ${testedApps.length} aplicativos verificados (${testedApps.join(', ')}). Verifique se o cliente já abriu o aplicativo na TV conectado à internet ou se digitou algum caractere errado.`
    };
  }
}

module.exports = new IboClient();
