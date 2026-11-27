/**
 * Versões antigas guardavam senhas em texto puro no localStorage
 * (login salvo e metadados de clientes). Remove na carga do painel.
 */
export function purgeLegacySecrets(): void {
  try {
    const creds = JSON.parse(localStorage.getItem('ssmedia_saved_creds') || 'null');
    if (creds && creds.p !== undefined) {
      localStorage.setItem('ssmedia_saved_creds', JSON.stringify({ u: creds.u || '' }));
    }
    const meta = JSON.parse(localStorage.getItem('ssmedia_pro_customer_meta') || 'null');
    if (meta && typeof meta === 'object') {
      let changed = false;
      for (const k of Object.keys(meta)) {
        if (meta[k] && ('password' in meta[k] || 'senha_usuario' in meta[k])) {
          delete meta[k].password;
          delete meta[k].senha_usuario;
          changed = true;
        }
      }
      if (changed) localStorage.setItem('ssmedia_pro_customer_meta', JSON.stringify(meta));
    }
  } catch {}
}
