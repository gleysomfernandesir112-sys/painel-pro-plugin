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
  const explicit = (
    settings.dns_server ||
    settings.default_dns ||
    settings.server_dns ||
    ''
  ).trim();

  if (explicit && !explicit.includes('fastcdn.fit')) {
    return explicit.replace(/^https?:\/\//i, '').replace(/\/+.*$/, '');
  }

  if (
    typeof window !== 'undefined' &&
    window.location?.hostname &&
    !window.location.hostname.includes('localhost') &&
    !window.location.hostname.includes('127.0.0.1')
  ) {
    return window.location.hostname;
  }

  const fallback = (APP_CONFIG.defaultDns || '').trim();
  if (fallback && !fallback.includes('fastcdn.fit')) {
    return fallback.replace(/^https?:\/\//i, '').replace(/\/+.*$/, '');
  }

  return 'dnspro.tv-fast.com';
}

/**
 * Retorna a URL base do servidor Xtream com http:// (ou https:// se especificado).
 * Exemplo: "http://dnspro.tv-fast.com"
 */
export function getResolvedDnsBaseUrl(): string {
  const settings = getPluginSettings();
  const explicit = (
    settings.dns_server ||
    settings.default_dns ||
    settings.server_dns ||
    ''
  ).trim();

  if (explicit && !explicit.includes('fastcdn.fit')) {
    if (explicit.startsWith('http://') || explicit.startsWith('https://')) {
      return explicit.replace(/\/+$/, '');
    }
    return `http://${explicit.replace(/\/+$/, '')}`;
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

  const fallback = (APP_CONFIG.defaultDns || '').trim();
  if (fallback && !fallback.includes('fastcdn.fit')) {
    if (fallback.startsWith('http://') || fallback.startsWith('https://')) {
      return fallback.replace(/\/+$/, '');
    }
    return `http://${fallback.replace(/\/+$/, '')}`;
  }

  return 'http://dnspro.tv-fast.com';
}
