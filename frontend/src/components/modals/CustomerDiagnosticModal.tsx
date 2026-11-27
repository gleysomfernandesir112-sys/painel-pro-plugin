import React, { useState, useEffect } from 'react';
import { ssmediaService } from '../../services/ssmedia';
import { RefreshCw, X } from 'lucide-react';
import { Customer } from '../../types';

interface CustomerDiagnosticModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
}

export const CustomerDiagnosticModal: React.FC<CustomerDiagnosticModalProps> = ({
  isOpen,
  onClose,
  customer
}) => {
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [data, setData] = useState<any | null>(null);

  const fetchDiagnosis = async () => {
    if (!customer?.username) return;
    setLoading(true);
    setMessage(null);
    try {
      const json: any = await ssmediaService.request('/api/v1/customers/diagnose', {
        method: 'POST',
        body: JSON.stringify({ username: customer.username })
      });
      if (json.success) {
        setData(json);
      } else {
        setMessage(json.error || 'Erro ao consultar');
      }
    } catch (err: any) {
      setMessage(err.message || 'Falha de comunicacao');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && customer) {
      fetchDiagnosis();
    } else {
      setData(null);
      setMessage(null);
    }
  }, [isOpen, customer]);

  if (!isOpen || !customer) return null;

  const handleResync = async () => {
    setActionLoading('resync');
    setMessage(null);
    try {
      const json: any = await ssmediaService.request('/api/v1/customers/resync-playlist', {
        method: 'POST',
        body: JSON.stringify({ username: customer.username })
      });
      if (json.success) {
        setMessage('Lista sincronizada com sucesso');
        fetchDiagnosis();
      } else {
        setMessage(json.error || 'Erro ao sincronizar');
      }
    } catch (err: any) {
      setMessage(err.message || 'Falha ao sincronizar');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDisconnect = async () => {
    setActionLoading('disconnect');
    setMessage(null);
    try {
      const json: any = await ssmediaService.request('/api/v1/customers/kill-connection', {
        method: 'POST',
        body: JSON.stringify({ username: customer.username })
      });
      if (json.success) {
        setMessage('Conexao finalizada com sucesso');
        fetchDiagnosis();
      } else {
        setMessage(json.error || 'Erro ao desconectar');
      }
    } catch (err: any) {
      setMessage(err.message || 'Falha ao desconectar');
    } finally {
      setActionLoading(null);
    }
  };

  const diag = data?.diagnostico;
  const statusGeral = data?.status_geral || 'Normal';
  const hasMac = Boolean(customer.partnerApp?.mac || (customer as any).mac);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md bg-panel border border-line rounded-lg shadow-xl overflow-hidden text-fg">
        {/* Top Header */}
        <div className="px-4 py-3 border-b border-line flex items-center justify-between bg-raised">
          <div>
            <div className="text-xs font-semibold text-fg tracking-wide">
              Diagnostico: {customer.username}
            </div>
            {hasMac && (
              <div className="text-[11px] text-fg-subtle font-mono">
                {customer.partnerApp?.mac || (customer as any).mac}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-fg-subtle hover:text-fg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-3 text-xs">
          {loading && !data && (
            <div className="py-6 text-center text-fg-subtle flex items-center justify-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Verificando...</span>
            </div>
          )}

          {data && (
            <>
              {/* Status Header */}
              <div className="flex items-center justify-between pb-2 border-b border-line">
                <span className="text-fg-muted">Status Geral:</span>
                <span
                  className={`font-semibold tabular-nums uppercase text-[11px] px-2 py-0.5 rounded ${
                    statusGeral === 'Normal'
                      ? 'bg-[#14532d]/30 text-ok'
                      : statusGeral === 'Atencao'
                      ? 'bg-[#78350f]/30 text-warn'
                      : 'bg-[#7f1d1d]/30 text-danger'
                  }`}
                >
                  {statusGeral}
                </span>
              </div>

              {/* Items List */}
              <div className="space-y-2 pt-1 font-mono text-[11px]">
                <div className="flex justify-between items-center py-1 border-b border-line/60">
                  <span className="text-fg-muted">Licenca App:</span>
                  <span className={diag?.licenca?.status === 'ok' ? 'text-fg' : 'text-danger'}>
                    {diag?.licenca?.detalhe || 'Nao vinculada'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-line/60">
                  <span className="text-fg-muted">Lista no App:</span>
                  <span className={diag?.lista?.status === 'ok' ? 'text-fg' : 'text-danger'}>
                    {diag?.lista?.detalhe || 'Nao localizada'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-line/60">
                  <span className="text-fg-muted">Streaming:</span>
                  <span className={diag?.streaming?.status === 'ok' ? 'text-fg' : 'text-danger'}>
                    {diag?.streaming?.detalhe || 'Desconhecido'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1">
                  <span className="text-fg-muted">Uso Atual:</span>
                  <span className={diag?.uso?.conectado ? 'text-ok' : 'text-fg-subtle'}>
                    {diag?.uso?.detalhe || 'Desconectado'}
                  </span>
                </div>
              </div>

              {message && (
                <div className="p-2 bg-raised rounded text-[11px] text-fg border border-line">
                  {message}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-raised border-t border-line flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {hasMac && (
              <button
                type="button"
                onClick={handleResync}
                disabled={actionLoading !== null}
                className="px-3 py-1.5 rounded bg-hover hover:bg-[#334155] text-white text-xs font-medium transition-colors disabled:opacity-50"
              >
                {actionLoading === 'resync' ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            )}

            {diag?.uso?.conectado && (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={actionLoading !== null}
                className="px-3 py-1.5 rounded bg-[#7f1d1d]/40 hover:bg-[#7f1d1d]/70 text-danger border border-danger/40 text-xs font-medium transition-colors disabled:opacity-50"
              >
                {actionLoading === 'disconnect' ? 'Desconectando...' : 'Desconectar'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-hover hover:bg-[#334155] text-fg-muted hover:text-white text-xs transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
