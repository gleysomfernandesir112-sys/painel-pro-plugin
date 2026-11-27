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
  const { renewCustomer } = useSigmaStore();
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
      <div className="w-full max-w-md rounded-2xl bg-[#111319] border border-[#232634] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1E202B]">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-5 h-5 text-[#009EF7]" />
            <h3 className="font-bold text-white text-base">Renovar Linha</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-[#92929F] hover:text-white hover:bg-[#1E202B]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-[#161822] border border-[#232634] text-xs space-y-1">
            <div className="text-[#92929F]">
              Cliente: <strong className="text-white">{customer.name || customer.username}</strong>
            </div>
            <div className="text-[#92929F]">
              Usuário: <code className="text-[#009EF7]">{customer.username}</code>
            </div>
            <div className="text-[#92929F]">
              Vencimento atual:{' '}
              <span className="text-white">
                {new Date(customer.expires_at).toLocaleDateString('pt-BR')}
              </span>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#F1416C]/10 border border-[#F1416C]/30 text-xs text-[#F1416C]">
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
                      ? 'bg-[#009EF7]/15 border-[#009EF7] text-white'
                      : 'bg-[#161822] border-[#232634] text-[#9aa8bc] hover:border-[#334155]'
                  }`}
                >
                  <span className="text-xs font-semibold">{plan.label}</span>
                  {active && <CheckCircle2 className="w-4 h-4 text-[#009EF7]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-[#1E202B] flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#1B1D24] text-xs font-semibold text-[#92929F] hover:text-white"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleConfirm}
            className="px-4 py-2 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
          >
            {loading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
            Confirmar Renovação
          </button>
        </div>
      </div>
    </div>
  );
};
