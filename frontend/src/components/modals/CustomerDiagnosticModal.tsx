import React, { useState, useEffect } from 'react';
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
      const token = localStorage.getItem('sigma_session_token') || '';
      const res = await fetch('/api/v1/customers/diagnose', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ username: customer.username })
      });
      const json = await res.json();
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
      const token = localStorage.getItem('sigma_session_token') || '';
      const res = await fetch('/api/v1/customers/resync-playlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ username: customer.username })
      });
      const json = await res.json();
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
      const token = localStorage.getItem('sigma_session_token') || '';
      const res = await fetch('/api/v1/customers/kill-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ username: customer.username })
      });
      const json = await res.json();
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
      <div className="w-full max-w-md bg-[#0e1217] border border-[#232b36] rounded-lg shadow-xl overflow-hidden text-[#d1d5db]">
        {/* Top Header */}
        <div className="px-4 py-3 border-b border-[#232b36] flex items-center justify-between bg-[#131821]">
          <div>
            <div className="text-xs font-semibold text-white tracking-wide">
              Diagnostico: {customer.username}
            </div>
            {hasMac && (
              <div className="text-[11px] text-[#64748b] font-mono">
                {customer.partnerApp?.mac || (customer as any).mac}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-[#64748b] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-3 text-xs">
          {loading && !data && (
            <div className="py-6 text-center text-[#64748b] flex items-center justify-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Verificando...</span>
            </div>
          )}

          {data && (
            <>
              {/* Status Header */}
              <div className="flex items-center justify-between pb-2 border-b border-[#1b222c]">
                <span className="text-[#94a3b8]">Status Geral:</span>
                <span
                  className={`font-semibold font-mono uppercase text-[11px] px-2 py-0.5 rounded ${
                    statusGeral === 'Normal'
                      ? 'bg-[#14532d]/30 text-[#4ade80]'
                      : statusGeral === 'Atencao'
                      ? 'bg-[#78350f]/30 text-[#fcd34d]'
                      : 'bg-[#7f1d1d]/30 text-[#f87171]'
                  }`}
                >
                  {statusGeral}
                </span>
              </div>

              {/* Items List */}
              <div className="space-y-2 pt-1 font-mono text-[11px]">
                <div className="flex justify-between items-center py-1 border-b border-[#1b222c]/60">
                  <span className="text-[#94a3b8]">Licenca App:</span>
                  <span className={diag?.licenca?.status === 'ok' ? 'text-[#e2e8f0]' : 'text-[#f87171]'}>
                    {diag?.licenca?.detalhe || 'Nao vinculada'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-[#1b222c]/60">
                  <span className="text-[#94a3b8]">Lista no App:</span>
                  <span className={diag?.lista?.status === 'ok' ? 'text-[#e2e8f0]' : 'text-[#f87171]'}>
                    {diag?.lista?.detalhe || 'Nao localizada'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-[#1b222c]/60">
                  <span className="text-[#94a3b8]">Streaming:</span>
                  <span className={diag?.streaming?.status === 'ok' ? 'text-[#e2e8f0]' : 'text-[#f87171]'}>
                    {diag?.streaming?.detalhe || 'Desconhecido'}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1">
                  <span className="text-[#94a3b8]">Uso Atual:</span>
                  <span className={diag?.uso?.conectado ? 'text-[#4ade80]' : 'text-[#64748b]'}>
                    {diag?.uso?.detalhe || 'Desconectado'}
                  </span>
                </div>
              </div>

              {message && (
                <div className="p-2 bg-[#1b222c] rounded text-[11px] text-[#cbd5e1] border border-[#2a3442]">
                  {message}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 bg-[#131821] border-t border-[#232b36] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {hasMac && (
              <button
                type="button"
                onClick={handleResync}
                disabled={actionLoading !== null}
                className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-white text-xs font-medium transition-colors disabled:opacity-50"
              >
                {actionLoading === 'resync' ? 'Sincronizando...' : 'Sincronizar'}
              </button>
            )}

            {diag?.uso?.conectado && (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={actionLoading !== null}
                className="px-3 py-1.5 rounded bg-[#7f1d1d]/40 hover:bg-[#7f1d1d]/70 text-[#fca5a5] border border-[#991b1b]/40 text-xs font-medium transition-colors disabled:opacity-50"
              >
                {actionLoading === 'disconnect' ? 'Desconectando...' : 'Desconectar'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-[#334155] text-[#94a3b8] hover:text-white text-xs transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
