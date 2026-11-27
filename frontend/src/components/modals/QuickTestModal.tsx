import React, { useState, useEffect } from 'react';
import { X, Zap, RefreshCw, Copy, Check } from 'lucide-react';
import { bouquetsForServer } from '../../utils/bouquets';
import { useSigmaStore } from '../../store/SigmaStore';
import { APP_CONFIG } from '../../config/appConfig';
import { extractErrorMessage } from '../../utils/errors';
import { getResolvedDnsBaseUrl } from '../../utils/dns';

interface QuickTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (newCust: any) => void;
}

export const QuickTestModal: React.FC<QuickTestModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const { packages, servers, bouquets, createCustomer } = useSigmaStore();
  const [customerName, setCustomerName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [serverId, setServerId] = useState('');
  const [bouquetId, setBouquetId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdM3u, setCreatedM3u] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (packages.length > 0 && !packageId) {
      setPackageId(packages[0].id);
    }
  }, [packages, packageId]);

  const serverBouquets = bouquetsForServer(bouquets, serverId);
  useEffect(() => {
    // Ao trocar de Servidor, solta o bouquet que não pertence a ele.
    if (bouquetId && !bouquetsForServer(bouquets, serverId).some((b) => String(b.id) === String(bouquetId))) setBouquetId('');
  }, [bouquets, serverId, bouquetId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      setError('Informe o nome do cliente.');
      return;
    }
    setLoading(true);
    setError(null);
    setCreatedM3u(null);

    const res = await createCustomer({
      customer_name: customerName.trim(),
      package_id: packageId?.trim() || undefined,
      server_id: serverId?.trim() || undefined,
      bouquet_id: bouquetId?.trim() || undefined,
      duration_hours: 4,
      hours: 4,
      is_trial: true,
    });

    setLoading(false);
    if (res.success && res.line) {
      const lineObj = (res.line as any)?.line || res.line;
      const username = lineObj.username || '';
      const password = (res.line as any)?.initial_secret || lineObj.secret_plain || lineObj.password || '';
      const serverBase = String(lineObj.delivery_base_url || '').trim().replace(/\/+$/, '') || getResolvedDnsBaseUrl();
      const m3u = `${serverBase}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=ts`;
      setCreatedM3u(m3u);
      setCustomerName('');
    } else {
      setError(extractErrorMessage(res.message, 'Erro ao criar linha.'));
    }
  };

  const handleCopy = () => {
    if (!createdM3u) return;
    navigator.clipboard.writeText(createdM3u);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-panel border border-line shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <Zap className="w-5 h-5 text-brand" />
            <h3 className="font-semibold text-fg text-base">Criar Cliente / Teste Rápido</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          {createdM3u && (
            <div className="p-3 rounded-xl bg-ok/10 border border-ok/30 text-xs space-y-2">
              <div className="font-semibold text-ok">Linha criada com sucesso!</div>
              <div className="font-mono text-[11px] text-fg break-all">{createdM3u}</div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ok/20 text-ok font-semibold"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copiado!' : 'Copiar M3U'}
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5">Nome do Cliente</label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Ex: João Silva"
              className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5">Pacote</label>
            <select
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.default_duration_days}d · {(p.credit_cost_cents / 100).toFixed(2)} créd.)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5">Servidor</label>
            <select
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
            >
              <option value="">Padrão</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5">Bouquet</label>
            <select
              value={bouquetId}
              onChange={(e) => setBouquetId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
            >
              <option value="">Sem bouquet</option>
              {serverBouquets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}{!b.server_id ? ' (global)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-raised text-xs font-semibold text-fg-muted hover:text-fg"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
            >
              {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              Gerar Linha
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
