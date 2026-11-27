import React, { useState } from 'react';
import { X, Calendar, CheckCircle2, RefreshCw } from 'lucide-react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { extractErrorMessage } from '../../utils/errors';

interface RenewModalProps {
  isOpen?: boolean;
  onClose: () => void;
  customer: Customer | null;
}

const PLANS = [
  { id: '30d', label: '1 Mês (30 dias)', months: 1, days: 30 },
  { id: '60d', label: '2 Meses (60 dias)', months: 2, days: 60 },
  { id: '90d', label: '3 Meses (90 dias)', months: 3, days: 90 },
  { id: '180d', label: '6 Meses (180 dias)', months: 6, days: 180 },
  { id: '365d', label: '1 Ano (365 dias)', months: 12, days: 365 },
];

export const RenewModal: React.FC<RenewModalProps> = ({ isOpen = true, onClose, customer }) => {
  const { renewCustomer, packages } = useSigmaStore();

  // Créditos da renovação: pacote com a mesma duração (custo x telas / telas do pacote) ou,
  // sem pacote equivalente, o custo do pacote atual proporcional à duração.
  const calcRenewCredits = (days: number) => {
    const c = customer as any;
    const screens = Math.max(1, Number(c?.max_connections || c?.connections_max || 1));
    const match = ((packages || []) as any[]).find((p) => Number(p.default_duration_days) === Number(days));
    if (match) {
      const pkgScreens = Math.max(1, Number(match.max_concurrent_sessions || 1));
      return Math.round(((Number(match.credit_cost_cents ?? 100) / 100) * screens / pkgScreens) * 100) / 100;
    }
    const base = Number(c?.credit_cost ?? 1);
    const baseDays = Math.max(1, Number(c?.package_default_duration_days || 30));
    const pkgScreens = Math.max(1, Number(c?.package_max_concurrent_sessions || 1));
    const periods = Math.max(1, Math.round(days / baseDays));
    return Math.round((base * periods * screens / pkgScreens) * 100) / 100;
  };
  const [selectedDays, setSelectedDays] = useState<number>(30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !customer) return null;

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);
    const months = Math.max(1, Math.round(selectedDays / 30));
    const res = await renewCustomer(customer.id, months, selectedDays);
    setLoading(false);
    if (res.success) {
      onClose();
    } else {
      setError(extractErrorMessage(res.message, 'Erro ao renovar linha.'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-panel border border-line shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-brand" />
            <h3 className="font-semibold text-fg text-base">Renovar Linha</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-raised border border-line text-xs space-y-1">
            <div className="text-fg-muted">
              Cliente: <strong className="text-fg">{customer.name || customer.username}</strong>
            </div>
            <div className="text-fg-muted">
              Usuário: <code className="text-brand">{customer.username}</code>
            </div>
            <div className="text-fg-muted">
              Vencimento atual:{' '}
              <span className="text-fg">
                {new Date(customer.expires_at).toLocaleDateString('pt-BR')}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            {PLANS.map((plan) => {
              const active = selectedDays === plan.days;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedDays(plan.days)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between ${
                    active
                      ? 'bg-brand/15 border-brand text-fg'
                      : 'bg-raised border-line text-fg-muted hover:border-line-strong'
                  }`}
                >
                  <span className="text-xs font-semibold">{plan.label} · {calcRenewCredits(plan.days)} crédito(s)</span>
                  {active && <CheckCircle2 className="w-4 h-4 text-brand" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-line flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-raised text-xs font-semibold text-fg-muted hover:text-fg"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-hover text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
          >
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            Confirmar Renovação
          </button>
        </div>
      </div>
    </div>
  );
};
