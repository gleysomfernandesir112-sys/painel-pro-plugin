import { APP_CONFIG } from '../config/appConfig';

/**
 * Lê diretamente as configurações injetadas pelo SSMedia (`window.SSMedia.site.settings`).
 * Isso garante que qualquer campo alterado na tela de Plugins (Personalizar)
 * tenha efeito imediato sem depender de defaults fixos ou dados antigos do localStorage.
 */
export function getPluginSettings(): Record<string, any> {
  if (typeof window === 'undefined') return {};
  const site = (window as any).SSMedia?.site || {};
  return {
    ...site,
    ...(site.settings || {}),
  };
}

/**
 * Retorna o domínio limpo do servidor Xtream (sem http:// ou caminhos).
 * Exemplo: "dnspro.tv-fast.com"
 */
export function getResolvedDnsDomain(): string {
  const settings = getPluginSettings();
  const dns = (
    settings.dns_server ||
    settings.default_dns ||
    settings.server_dns ||
    APP_CONFIG.defaultDns ||
    ''
  ).trim();

  if (dns) {
    return dns.replace(/^https?:\/\//i, '').replace(/\/+.*$/, '');
  }

  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }

  return 'dnspro.tv-fast.com';
}

/**
 * Retorna a URL base do servidor Xtream com http:// (ou https:// se especificado).
 * Exemplo: "http://dnspro.tv-fast.com"
 */
export function getResolvedDnsBaseUrl(): string {
  const settings = getPluginSettings();
  const dns = (
    settings.dns_server ||
    settings.default_dns ||
    settings.server_dns ||
    APP_CONFIG.defaultDns ||
    ''
  ).trim();

  if (dns) {
    if (dns.startsWith('http://') || dns.startsWith('https://')) {
      return dns.replace(/\/+$/, '');
    }
    return `http://${dns.replace(/\/+$/, '')}`;
  }

  if (
    typeof window !== 'undefined' &&
    window.location &&
    window.location.origin &&
    !window.location.hostname.includes('localhost') &&
    !window.location.hostname.includes('127.0.0.1')
  ) {
    return window.location.origin;
  }

  return 'http://dnspro.tv-fast.com';
}
