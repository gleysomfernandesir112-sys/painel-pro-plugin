/**
 * Extrai de forma robusta e segura a mensagem real de erro enviada pelo backend.
 * Elimina completamente a ocorrência de "[object Object]" na interface.
 */
export function extractErrorMessage(err: any, fallback = 'Erro na operação.'): string {
  if (!err) return fallback;

  // 1. String direta
  if (typeof err === 'string') {
    const trimmed = err.trim();
    if (!trimmed || trimmed === '[object Object]') return fallback;
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        return extractErrorMessage(parsed, fallback);
      } catch {}
    }
    return trimmed;
  }

  // 2. Objeto de erro
  if (typeof err === 'object') {
    // 2.1 Padrão Axum / SSMedia ApiError: { error: { code: '...', message: '...' } }
    if (err.error && typeof err.error === 'object') {
      const msg = err.error.message || err.error.code || err.error.detail;
      if (typeof msg === 'string' && msg.trim() && msg !== '[object Object]') {
        return msg.trim();
      }
    }

    // 2.2 Padrão { error: 'mensagem string' }
    if (typeof err.error === 'string' && err.error.trim() && err.error !== '[object Object]') {
      return err.error.trim();
    }

    // 2.3 Resposta Axios ou payload com response.data
    if (err.response?.data) {
      return extractErrorMessage(err.response.data, fallback);
    }
    if (err.data) {
      return extractErrorMessage(err.data, fallback);
    }

    // 2.4 Padrão { message: '...' }
    if (typeof err.message === 'string') {
      const msg = err.message.trim();
      if (msg && msg !== '[object Object]') {
        // Se a mensagem vier como "Error: [object Object]" ou contiver a expressão
        if (msg.includes('[object Object]')) {
          if (err.status) return `Erro HTTP ${err.status}: Verifique os dados informados.`;
          return fallback;
        }
        return msg;
      }
    }

    // 2.5 Campos alternativos comuns em APIs REST
    const alt = err.detail || err.reason || err.msg || err.code;
    if (typeof alt === 'string' && alt.trim() && alt !== '[object Object]') {
      return alt.trim();
    }

    try {
      const json = JSON.stringify(err);
      if (json && json !== '{}' && json !== '[]') return json;
    } catch {}
  }

  return fallback;
}
