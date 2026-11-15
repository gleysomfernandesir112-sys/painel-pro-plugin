// Formatação automática de MAC Address nos inputs
function formatMacString(val) {
  const cleaned = String(val || '').replace(/[^0-9A-Fa-f]/g, '').toUpperCase();
  const groups = cleaned.match(/.{1,2}/g) || [];
  return groups.slice(0, 6).join(':');
}

document.addEventListener('DOMContentLoaded', () => {
  // Tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.tab);
      if (target) target.classList.add('active');
    });
  });

  // MAC inputs auto-format
  document.querySelectorAll('.mac-input').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      e.target.value = formatMacString(e.target.value);
    });
  });

  // Inicializar dados
  initDashboard();
  setInterval(refreshHeaderStatus, 5000);
});

let cachedProductsCatalog = [];

async function initDashboard() {
  await loadConfigAndProducts();
  await loadTrials();
  await verifyAtiveKeySilent();
}

async function loadConfigAndProducts() {
  try {
    const res = await fetch('/api/config');
    const data = await res.json();
    if (data.products) {
      cachedProductsCatalog = data.products;
      renderDownloadsTable('all');
      const cheapApps = data.products.filter((p) => p.price_credits === 0.8);
      const androidApps = data.products.filter(
        (p) => p.price_credits > 0.8 && (p.platforms || []).includes('android')
      );
      const winApps = data.products.filter(
        (p) =>
          p.price_credits > 0.8 &&
          !(p.platforms || []).includes('android') &&
          (p.platforms || []).includes('windows')
      );
      const tvApps = data.products.filter(
        (p) =>
          p.price_credits > 0.8 &&
          !(p.platforms || []).includes('android') &&
          !(p.platforms || []).includes('windows')
      );

      const renderOptions = (arr) =>
        arr
          .map((p) => {
            const plats = (p.platforms || []).map((x) => x.toUpperCase()).join('/');
            return `<option value="${p.ibo_id}">${p.name} — ${p.price_credits} créd. [${plats}]${p.downloader_code ? ' (Code: ' + p.downloader_code + ')' : ''}</option>`;
          })
          .join('');

      document.querySelectorAll('.product-select').forEach((sel) => {
        sel.innerHTML = `
          <optgroup label="⭐ MAIS BARATOS — 0.8 CRÉDITO (Android APK + Smart TVs LG/Samsung)">
            ${renderOptions(cheapApps)}
          </optgroup>
          <optgroup label="📱 ANDROID TV / TV BOX / CELULAR (Com Código Downloader + Smart TVs) — 0.9 Créd.">
            ${renderOptions(androidApps)}
          </optgroup>
          <optgroup label="💻 WINDOWS PC + SMART TVs (LG / Samsung) — 0.9 Créd.">
            ${renderOptions(winApps)}
          </optgroup>
          <optgroup label="📺 EXCLUSIVOS SMART TVs (LG WebOS / Samsung / VIDAA) — 0.9 Créd.">
            ${renderOptions(tvApps)}
          </optgroup>
        `;
      });
    }
    if (data.config) {
      updateLockPill(data.config.safe_credit_lock);
      document.getElementById('cfgSafeLock').value = String(data.config.safe_credit_lock);
      document.getElementById('cfgTrialDays').value = data.config.trial_days_required || 7;
      document.getElementById('cfgDefaultPin').value = data.config.default_pin || '0000';
      document.getElementById('cfgQueueInterval').value = data.config.ibo_queue_interval_ms || 7000;
      document.getElementById('cfgPlaylistName').value = data.config.default_playlist_name || 'TV FAST';
    }
  } catch (err) {
    console.error('Erro ao carregar config:', err);
  }
}

function updateLockPill(isSafe) {
  const pill = document.getElementById('creditLockPill');
  if (isSafe) {
    pill.className = 'pill safe';
    pill.textContent = '🔒 Trava de Créditos: ATIVA';
  } else {
    pill.className = 'pill warn';
    pill.textContent = '🔓 Trava de Créditos: DESATIVADA';
  }
}

async function refreshHeaderStatus() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    updateLockPill(data.safe_credit_lock);
    const q = data.queue || {};
    document.getElementById('queuePill').textContent = `⏳ Fila IBO: ${q.pendingCount || 0} na fila ${q.isProcessing ? '(Processando...)' : '(Livre)'}`;
  } catch (_) {}
}

async function verifyAtiveKeySilent() {
  try {
    const res = await fetch('/api/ativeapp/verify-key');
    const data = await res.json();
    const balPill = document.getElementById('balancePill');
    if (data.sucesso) {
      balPill.textContent = `💰 Saldo AtiveApp: ${data.latest_known_balance !== null ? data.latest_known_balance + ' créd.' : 'Chave OK'}`;
    } else {
      balPill.textContent = `⚠️ AtiveApp: Erro na Chave`;
    }
  } catch (_) {}
}

// ============================================================================
// ABA 1: CONTROLE 7 DIAS (TRIALS)
// ============================================================================
document.getElementById('formRegisterTrial').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('trialOutput');
  out.textContent = '// Processando registro...';

  const simAge = document.getElementById('trialSimAge').value;
  let customCreatedAt = null;
  if (simAge === '2days') {
    customCreatedAt = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  } else if (simAge === '8days') {
    customCreatedAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  }

  const payload = {
    product: document.getElementById('trialProduct').value,
    mac_address: document.getElementById('trialMac').value,
    device_key: document.getElementById('trialKey').value,
    customer_name: document.getElementById('trialCustomer').value,
    playlist_name: document.getElementById('trialPlaylistName').value,
    pin_code: document.getElementById('trialPin').value || '0000',
    playlist_url: document.getElementById('trialPlaylistUrl').value,
    user_account_active: document.getElementById('trialAccountActive').value === 'true',
    auto_detect_app: document.getElementById('trialAutoDetect').checked,
    inject_playlist_now: document.getElementById('trialInjectNow').checked,
    dry_run: document.getElementById('trialDryRun').checked,
    custom_created_at: customCreatedAt
  };

  try {
    const res = await fetch('/api/trials', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data, null, 2);
    await loadTrials();
  } catch (err) {
    out.textContent = 'Erro: ' + err.message;
  }
});

async function loadTrials() {
  const tbody = document.getElementById('trialsTableBody');
  try {
    const res = await fetch('/api/trials');
    const data = await res.json();
    const items = data.items || [];
    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#94a3b8;">Nenhum dispositivo cadastrado ainda. Use o formulário acima para testar!</td></tr>`;
      return;
    }

    tbody.innerHTML = items
      .map((t) => {
        const daysBadge = t.has_completed_trial_period
          ? `<span class="badge green">✅ ${t.elapsed_days} dias (>= ${t.required_days}d)</span>`
          : `<span class="badge yellow">⏳ ${t.elapsed_days} / ${t.required_days} dias</span>`;

        const accBadge = t.user_account_active
          ? `<span class="badge green">Ativa (Retido)</span>`
          : `<span class="badge red">Cancelou/Parou</span>`;

        let statusBadge = `<span class="badge blue">${t.status}</span>`;
        if (t.status === 'activated') statusBadge = `<span class="badge green">Ativado Anual (${t.expiration_date || 'OK'})</span>`;
        if (t.status === 'abandoned') statusBadge = `<span class="badge red">Abandonado (0 Créd. Gasto)</span>`;

        return `
          <tr>
            <td>
              <strong>${t.customer_name || 'Sem nome'}</strong><br/>
              <code>${t.mac_address}</code> (PIN: ${t.pin_code || '0000'})
            </td>
            <td>${t.product_name}</td>
            <td>${daysBadge}</td>
            <td>${accBadge}</td>
            <td>${statusBadge}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn secondary sm" onclick="toggleAccountActive('${t.id}', ${!t.user_account_active})">
                  ${t.user_account_active ? 'Marcar Inativo (Desistiu)' : 'Marcar Conta Ativa'}
                </button>
                <button class="btn danger sm" onclick="removeTrialPlaylist('${t.id}', true)">
                  🗑️ Apagar Lista (Dry-Run)
                </button>
                <button class="btn warning sm" onclick="evaluateTrial('${t.id}', true)">
                  🧪 Testar Regra 7d (Dry-Run)
                </button>
                <button class="btn secondary sm" onclick="deleteTrial('${t.id}')">Excluir</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6">Erro ao carregar: ${err.message}</td></tr>`;
  }
}

async function toggleAccountActive(id, activeState) {
  const out = document.getElementById('trialOutput');
  const res = await fetch(`/api/trials/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_account_active: activeState })
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  await loadTrials();
}

async function evaluateTrial(id, dryRun = true) {
  const out = document.getElementById('trialOutput');
  out.textContent = '// Avaliando regra de 7 dias e status do usuário...';
  const res = await fetch('/api/trials/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, dry_run: dryRun, confirm_spend: false })
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  await loadTrials();
}

async function processAllEligible(dryRun = true) {
  const out = document.getElementById('trialOutput');
  out.textContent = '// Processando todos os dispositivos que completaram 7 dias e continuam ativos...';
  const res = await fetch('/api/trials/process-eligible', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dry_run: dryRun, confirm_spend: false })
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  await loadTrials();
}

async function deleteTrial(id) {
  await fetch(`/api/trials/${encodeURIComponent(id)}`, { method: 'DELETE' });
  await loadTrials();
}

async function removeTrialPlaylist(id, dryRun = true) {
  const out = document.getElementById('trialOutput');
  out.textContent = '// Sobrescrevendo/desativando lista do usuário (/api/trials/remove-playlist)...';
  const res = await fetch('/api/trials/remove-playlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, dry_run: dryRun })
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  await loadTrials();
}

async function removePlaylistDirect() {
  const out = document.getElementById('plOutput');
  out.textContent = '// Sobrescrevendo/desativando lista em /api/remove-playlist...';
  const payload = {
    product: document.getElementById('plProduct').value,
    mac_address: document.getElementById('plMac').value,
    device_key: document.getElementById('plKey').value,
    playlist_name: document.getElementById('plName').value || 'TV FAST',
    protect_pin: document.getElementById('plProtectPin').value === 'true',
    pin_code: document.getElementById('plPin').value || '0000',
    auto_detect_app: document.getElementById('plAutoDetect').checked,
    dry_run: document.getElementById('plDryRun').checked
  };
  try {
    const res = await fetch('/api/remove-playlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data, null, 2);
  } catch (err) {
    out.textContent = 'Erro: ' + err.message;
  }
}

// ============================================================================
// ABA 2: ADD PLAYLIST AUTOMÁTICO (PIN 0000)
// ============================================================================
document.getElementById('formAddPlaylist').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('plOutput');
  out.textContent = '// Enviando para /api/add-playlist...';

  const payload = {
    product: document.getElementById('plProduct').value,
    mac_address: document.getElementById('plMac').value,
    device_key: document.getElementById('plKey').value,
    playlist_name: document.getElementById('plName').value,
    playlist_url: document.getElementById('plUrl').value,
    protect_pin: document.getElementById('plProtectPin').value === 'true',
    pin_code: document.getElementById('plPin').value || '0000',
    auto_detect_app: document.getElementById('plAutoDetect').checked,
    dry_run: document.getElementById('plDryRun').checked
  };

  try {
    const res = await fetch('/api/add-playlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data, null, 2);
    refreshHeaderStatus();
  } catch (err) {
    out.textContent = 'Erro: ' + err.message;
  }
});

// ============================================================================
// ABA 3: FILA /CHECK-MAC
// ============================================================================
document.getElementById('formCheckMac').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = document.getElementById('cmOutput');
  const rawMacs = document.getElementById('cmMacs').value;
  const macList = rawMacs
    .split(/[\n,;]+/)
    .map((s) => formatMacString(s.trim()))
    .filter((s) => s.length === 17);

  if (macList.length === 0) {
    out.textContent = '// Por favor, informe ao menos 1 MAC Address válido (XX:XX:XX:XX:XX:XX).';
    return;
  }

  const product = document.getElementById('cmProduct').value;
  const force_refresh = document.getElementById('cmForceRefresh').checked;

  out.textContent = `// Enfileirando ${macList.length} consulta(s) na fila anti-bloqueio... Aguarde...`;
  refreshHeaderStatus();

  try {
    const endpoint = macList.length === 1 ? '/api/check-mac' : '/api/check-mac/batch';
    const body =
      macList.length === 1
        ? { mac_address: macList[0], product, force_refresh }
        : { mac_addresses: macList, product, force_refresh };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data, null, 2);
    refreshHeaderStatus();
  } catch (err) {
    out.textContent = 'Erro: ' + err.message;
  }
});

async function refreshQueueStatus() {
  const out = document.getElementById('cmOutput');
  const res = await fetch('/api/queue');
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
}

async function autoDetectAppFromUi() {
  const out = document.getElementById('cmOutput');
  const rawMacs = document.getElementById('cmMacs').value;
  const macList = rawMacs
    .split(/[\n,;]+/)
    .map((s) => formatMacString(s.trim()))
    .filter((s) => s.length === 17);

  if (macList.length === 0) {
    out.textContent = '// Digite o MAC Address do cliente para auto-detectar qual aplicativo ele instalou.';
    return;
  }

  const mac_address = macList[0];
  const preferred_product = document.getElementById('cmProduct').value;
  const scope = document.getElementById('cmDetectScope').value;
  const force_refresh = document.getElementById('cmForceRefresh').checked;

  out.textContent = `// 🤖 Auto-detectando qual aplicativo pertence ao MAC ${mac_address}...\n// Testando primeiro o app selecionado e depois os mais usados na fila segura...`;
  refreshHeaderStatus();

  try {
    const res = await fetch('/api/detect-app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mac_address, preferred_product, scope, force_refresh })
    });
    const data = await res.json();
    out.textContent = JSON.stringify(data, null, 2);
    if (data.found && data.detected_product && data.detected_product.ibo_id) {
      document.getElementById('cmProduct').value = data.detected_product.ibo_id;
    }
    refreshHeaderStatus();
  } catch (err) {
    out.textContent = 'Erro: ' + err.message;
  }
}

// ============================================================================
// ABA 3.5: CATÁLOGO DE DOWNLOADS & CÓDIGOS DOWNLOADER SEPARADO POR PLATAFORMAS
// ============================================================================
function filterDownloads(mode) {
  renderDownloadsTable(mode);
}

function buildAppRowHtml(p) {
  const d = p.downloads || {};
  const creditBadge =
    p.price_credits === 0.8
      ? `<span class="badge green">⭐ ${p.price_credits} créd. (Mais Barato)</span>`
      : `<span class="badge blue">${p.price_credits} créd.</span>`;

  const platTags = (p.platforms || [])
    .map((plat) => {
      const labels = {
        android: '📱 Android',
        windows: '💻 Windows',
        macos: '🍎 MacOS',
        linux: '🐧 Linux',
        lg: '📺 LG',
        samsung: '📺 Samsung',
        roku: '🟣 Roku',
        ios: '🍎 iOS/AppleTV',
        vidaa: '📺 VIDAA'
      };
      return `<span style="display:inline-block;background:rgba(148,163,184,0.15);border:1px solid rgba(148,163,184,0.25);border-radius:6px;padding:2px 6px;font-size:0.74rem;margin:2px;">${labels[plat] || plat}</span>`;
    })
    .join('');

  let codeHtml = `<span style="color:#64748b">—</span>`;
  if (p.downloader_code) {
    codeHtml = `<code style="font-size:1rem;color:#38bdf8;font-weight:bold;">${p.downloader_code}</code>`;
    if (p.downloader_code_pro) {
      codeHtml += `<br/><small style="color:#94a3b8">Pro: <code>${p.downloader_code_pro}</code> | ProPlayer: <code>${p.downloader_code_pro_player}</code> | Code: <code>${p.downloader_code_login_code}</code></small>`;
    }
  } else if (d.android_apk) {
    codeHtml = `<small style="color:#34d399">Digitar URL no Downloader:</small><br/><code>${d.android_apk}</code>`;
  }

  const androidLinks = [];
  if (d.android_apk) {
    const sizeInfo = d.android_size_mb ? ` (${d.android_size_mb} MB)` : '';
    androidLinks.push(`<a href="${d.android_apk}" target="_blank" style="color:#34d399;font-weight:600;">⬇️ Baixar APK Direto${sizeInfo}</a>`);
  }
  if (d.android_pro_apk) {
    androidLinks.push(`<a href="${d.android_pro_apk}" target="_blank" style="color:#38bdf8;">⬇️ APK Pro</a>`);
  }
  if (d.google_play) {
    androidLinks.push(`<a href="${d.google_play}" target="_blank" style="color:#f59e0b;">▶️ Google Play Store</a>`);
  }
  const androidHtml = androidLinks.length > 0 ? androidLinks.join('<br/>') : `<span style="color:#64748b">Apenas Smart TV / PC</span>`;

  const otherLinks = [];
  if (d.windows_classic_zip) {
    otherLinks.push(`<a href="${d.windows_classic_zip}" target="_blank" style="color:#38bdf8;font-weight:600;">💻 Windows Classic (.zip)</a>`);
  }
  if (d.windows_premium_zip) {
    otherLinks.push(`<a href="${d.windows_premium_zip}" target="_blank" style="color:#38bdf8;font-weight:600;">💻 Windows Premium (.zip)</a>`);
  }
  if (d.windows_zip) {
    otherLinks.push(`<a href="${d.windows_zip}" target="_blank" style="color:#38bdf8;font-weight:600;">💻 Windows (.zip)</a>`);
  }
  if (d.macos_dmg) {
    otherLinks.push(`<a href="${d.macos_dmg}" target="_blank" style="color:#cbd5e1;">🍎 MacOS (.dmg)</a>`);
  }
  if (d.linux_snap) {
    otherLinks.push(`<a href="${d.linux_snap}" target="_blank" style="color:#cbd5e1;">🐧 Linux (.snap)</a>`);
  }
  if (d.lg_webos_store) {
    otherLinks.push(`<a href="${d.lg_webos_store}" target="_blank" style="color:#a78bfa;">📺 LG Content Store</a>`);
  }
  if (d.samsung_usb_zip) {
    otherLinks.push(`<a href="${d.samsung_usb_zip}" target="_blank" style="color:#60a5fa;">📺 Samsung USB (.zip)</a>`);
  }
  if (d.roku_store) {
    otherLinks.push(`<a href="${d.roku_store}" target="_blank" style="color:#c084fc;">🟣 Roku Channel Store</a>`);
  }
  if (d.ios_app_store) {
    otherLinks.push(`<a href="${d.ios_app_store}" target="_blank" style="color:#f472b6;">🍎 iOS / Apple TV</a>`);
  }
  if (d.vidaa_os_store) {
    otherLinks.push(`<a href="${d.vidaa_os_store}" target="_blank" style="color:#2dd4bf;">📺 VIDAA OS Store</a>`);
  }
  if (d.smart_tv_store) {
    otherLinks.push(`<small style="color:#94a3b8">${d.smart_tv_store}</small>`);
  }
  if (d.windows_note) {
    otherLinks.push(`<small style="color:#eab308">${d.windows_note}</small>`);
  }

  const siteHtml = p.official_website
    ? `<a href="${p.official_website}" target="_blank" style="color:#38bdf8">${p.official_website.replace('https://', '')}</a>`
    : '—';

  return `
    <tr>
      <td>
        <strong>${p.name}</strong><br/>
        <div style="margin-top:4px;">${platTags}</div>
      </td>
      <td>${creditBadge}</td>
      <td>${codeHtml}</td>
      <td>${androidHtml}</td>
      <td>${otherLinks.join('<br/>') || '—'}</td>
      <td>${siteHtml}</td>
    </tr>
  `;
}

function buildPlatformSectionHtml(title, subtitle, borderColor, items) {
  if (!items || items.length === 0) return '';
  return `
    <div style="margin-bottom: 24px; border: 1px solid ${borderColor}; border-radius: 12px; overflow: hidden; background: rgba(15, 23, 42, 0.5);">
      <div style="padding: 14px 18px; background: rgba(30, 41, 59, 0.7); border-bottom: 1px solid ${borderColor};">
        <h3 style="margin: 0; font-size: 1.05rem; color: #f8fafc;">${title} <span style="font-size:0.85rem;color:#94a3b8;font-weight:normal;">(${items.length} apps)</span></h3>
        <p style="margin: 4px 0 0 0; font-size: 0.85rem; color: #94a3b8;">${subtitle}</p>
      </div>
      <div class="table-wrap" style="margin: 0;">
        <table>
          <thead>
            <tr>
              <th>Aplicativo & Plataformas</th>
              <th>Custo AtiveApp</th>
              <th>Código Downloader / URL</th>
              <th>Android (APK / Play Store)</th>
              <th>Windows / Mac / Smart TVs</th>
              <th>Site Oficial</th>
            </tr>
          </thead>
          <tbody>
            ${items.map(buildAppRowHtml).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function renderDownloadsTable(mode = 'all') {
  const container = document.getElementById('downloadsPlatformContainer');
  if (!container) return;

  const all = [...cachedProductsCatalog];
  const cheap08 = all.filter((p) => p.price_credits === 0.8);
  const androidApps = all.filter((p) => (p.platforms || []).includes('android'));
  const desktopApps = all.filter((p) =>
    (p.platforms || []).some((plat) => ['windows', 'macos', 'linux'].includes(plat))
  );
  const smartTvOnly = all.filter(
    (p) =>
      !(p.platforms || []).includes('android') &&
      !(p.platforms || []).includes('windows') &&
      (p.platforms || []).some((plat) => ['lg', 'samsung', 'roku', 'vidaa', 'ios'].includes(plat))
  );
  const allSmartTv = all.filter((p) =>
    (p.platforms || []).some((plat) => ['lg', 'samsung', 'roku', 'vidaa', 'ios'].includes(plat))
  );

  let html = '';

  if (mode === '0.8') {
    html += buildPlatformSectionHtml(
      '⭐ Aplicativos Mais Baratos — 0.8 Crédito na AtiveApp',
      'IBO Play e CR Player possuem APK Android direto + Smart TVs. SmartOne Pro, Messi, HQ e Zero Player são de Smart TVs (LG Content Store / Samsung Apps).',
      'rgba(16, 185, 129, 0.4)',
      cheap08
    );
  } else if (mode === 'android') {
    html += buildPlatformSectionHtml(
      '📱 Android TV, TV Box, Fire Stick e Celular (APKs Diretos & Códigos Downloader)',
      'Quem tem código numérico do Downloader ou APK direto para Android (inclui IBO Play e CR7 a 0.8 crédito no topo!).',
      'rgba(56, 189, 248, 0.4)',
      androidApps
    );
  } else if (mode === 'windows') {
    html += buildPlatformSectionHtml(
      '💻 Computadores: Windows PC (.zip/.exe), MacOS (.dmg) e Linux (.snap)',
      'Aplicativos com instalador oficial para computador desktop/notebook.',
      'rgba(96, 165, 250, 0.4)',
      desktopApps
    );
  } else if (mode === 'tv') {
    html += buildPlatformSectionHtml(
      '📺 Todos os Aplicativos para Smart TVs (LG WebOS, Samsung Tizen, Roku, VIDAA e Apple TV)',
      'Ordenados com os de 0.8 crédito no topo!',
      'rgba(167, 139, 250, 0.4)',
      allSmartTv
    );
  } else {
    // Visão completa separada por seções de plataforma + preço
    html += buildPlatformSectionHtml(
      '⭐ 1. Mais Baratos (0.8 Crédito) — Android APK & Smart TVs (LG / Samsung)',
      'Priorize estes 6 aplicativos sempre que possível para economizar créditos na AtiveApp (0.8 créd. vs 0.9 créd.).',
      'rgba(16, 185, 129, 0.45)',
      cheap08
    );
    html += buildPlatformSectionHtml(
      '📱 2. Android TV / TV Box / Fire Stick (Com Código Downloader & APK Direto)',
      'Aplicativos que possuem código numérico para digitar direto no app Downloader ou link .apk.',
      'rgba(56, 189, 248, 0.35)',
      androidApps
    );
    html += buildPlatformSectionHtml(
      '💻 3. Windows PC, MacOS e Linux (Instaladores Desktop)',
      'Aplicativos que possuem arquivo .zip/.exe para Windows, .dmg para MacOS e .snap para Linux.',
      'rgba(96, 165, 250, 0.35)',
      desktopApps
    );
    html += buildPlatformSectionHtml(
      '📺 4. Exclusivos de Smart TVs (LG Content Store / Samsung Apps / VIDAA)',
      'Aplicativos de 0.9 crédito instalados diretamente pela loja oficial das TVs LG e Samsung.',
      'rgba(167, 139, 250, 0.35)',
      smartTvOnly
    );
  }

  container.innerHTML = html;
}

// ============================================================================
// ABA 4: ATIVEAPP & CONFIGURAÇÕES
// ============================================================================
async function saveApiConfig() {
  const out = document.getElementById('ativeOutput');
  const payload = {
    safe_credit_lock: document.getElementById('cfgSafeLock').value === 'true',
    trial_days_required: Number(document.getElementById('cfgTrialDays').value) || 7,
    default_pin: document.getElementById('cfgDefaultPin').value || '0000',
    ibo_queue_interval_ms: Number(document.getElementById('cfgQueueInterval').value) || 7000,
    default_playlist_name: document.getElementById('cfgPlaylistName').value || 'TV FAST'
  };
  const res = await fetch('/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  refreshHeaderStatus();
}

async function verifyAtiveKey() {
  const out = document.getElementById('ativeOutput');
  out.textContent = '// Verificando chave AtiveApp (somente leitura)...';
  const res = await fetch('/api/ativeapp/verify-key');
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  verifyAtiveKeySilent();
}

async function loadAtiveHistory() {
  const out = document.getElementById('ativeOutput');
  out.textContent = '// Carregando histórico recente da AtiveApp (somente leitura)...';
  const res = await fetch('/api/ativeapp/history?page=1&limit=10');
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
}

async function simulateWebhook() {
  const out = document.getElementById('ativeOutput');
  const mac_app = document.getElementById('whMac').value;
  const status = document.getElementById('whStatus').value;
  const payload = {
    id: 'sim_webhook_' + Date.now(),
    status,
    mac_app,
    key_app: null,
    nome_app: 'IBO PLAYER',
    obs: status === 'Ativado' ? 'Ativado com sucesso!' : 'Mac ou app incorreto',
    data_expiracao: '09/11/2027 15:00'
  };
  const res = await fetch('/api/webhook/ativeapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  out.textContent = JSON.stringify(data, null, 2);
  await loadTrials();
}
