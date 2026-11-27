import React, { useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { apiService } from '../../services/apiService';
import { X, Coins, ArrowUpRight, ArrowDownLeft, CheckCircle2, AlertCircle } from 'lucide-react';

interface TransferCreditsModalProps {
  reseller: {
    id?: string;
    username: string;
    name?: string;
    credits?: number;
    creditos?: number;
  };
  onClose: () => void;
  onSuccess?: () => void;
}

export const TransferCreditsModal: React.FC<TransferCreditsModalProps> = ({
  reseller,
  onClose,
  onSuccess
}) => {
  const { profile, refreshLiveData } = useSigmaStore();
  const [mode, setMode] = useState<'add' | 'recall'>('add');
  const [amount, setAmount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ success: boolean; text: string } | null>(null);

  const subCredits = reseller.creditos !== undefined ? reseller.creditos : (reseller.credits || 0);
  const parentCredits = profile.credits;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0) return;

    setLoading(true);
    setStatusMsg(null);

    const delta = mode === 'add' ? amount : -amount;

    try {
      const res = await apiService.transferCredits(reseller.username, delta);
      setStatusMsg({
        success: true,
        text: res.message || (mode === 'add'
          ? `Sucesso: ${amount} crédito(s) transferido(s) para ${reseller.username}!`
          : `Sucesso: ${amount} crédito(s) recolhido(s) de ${reseller.username}!`)
      });

      await refreshLiveData();
      if (onSuccess) onSuccess();

      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setStatusMsg({
        success: false,
        text: err.message || 'Erro ao processar transferência de créditos.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-fade-in select-none">
      <div className="bg-raised border border-line rounded-2xl w-full max-w-md shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              mode === 'add' ? 'bg-ok/15 text-ok' : 'bg-warn/15 text-warn'
            }`}>
              <Coins className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-fg text-sm">Transferência & Estorno de Créditos</h3>
              <p className="text-[11px] text-fg-muted">Sub-Revenda: <span className="text-fg font-mono">{reseller.username}</span></p>
            </div>
          </div>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {/* Operation Mode Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-raised rounded-xl border border-line">
            <button
              type="button"
              onClick={() => setMode('add')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'add'
                  ? 'bg-ok text-white shadow-md'
                  : 'text-fg-muted hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Transferir (+)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('recall')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'recall'
                  ? 'bg-warn text-black shadow-md'
                  : 'text-fg-muted hover:text-white'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Estornar / Recolher (-)</span>
            </button>
          </div>

          {/* Balances Comparison */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-raised p-3 rounded-xl border border-line text-center">
              <span className="text-[10px] text-fg-muted block uppercase font-semibold">Seu Saldo Disponível</span>
              <span className="text-fg font-semibold font-mono text-sm">
                {profile.unlimited_credits || profile.creditos_ilimitados || profile.credits === 'ilimitado'
                  ? '∞ Ilimitado'
                  : `${parentCredits} cr`}
              </span>
            </div>
            <div className="bg-raised p-3 rounded-xl border border-line text-center">
              <span className="text-[10px] text-fg-muted block uppercase font-semibold">Saldo do Parceiro</span>
              <span className="text-ok font-semibold tabular-nums text-sm">{subCredits} cr</span>
            </div>
          </div>

          {/* Amount Input */}
          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5 uppercase tracking-wider">
              {mode === 'add' ? 'Quantidade a Transferir' : 'Quantidade a Recolher'}
            </label>
            <input
              type="number"
              min="1"
              max={mode === 'add' ? (profile.unlimited_credits || profile.creditos_ilimitados || profile.credits === 'ilimitado' ? 99999 : Number(parentCredits)) : subCredits}
              value={amount}
              onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 0))}
              className="w-full bg-raised border border-line rounded-xl px-3.5 py-2.5 text-fg font-mono font-semibold text-sm focus:outline-none focus:border-brand"
            />
          </div>

          {/* Quick presets */}
          <div className="flex gap-2">
            {[5, 10, 25, 50].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className="flex-1 py-1.5 rounded-lg bg-raised hover:bg-hover border border-line text-xs font-mono text-fg-muted hover:text-fg transition-all"
              >
                +{preset}
              </button>
            ))}
          </div>

          {/* Status Message */}
          {statusMsg && (
            <div className={`p-3 rounded-xl flex items-center gap-2 text-xs font-medium animate-fade-in ${
              statusMsg.success
                ? 'bg-ok/10 border border-ok/30 text-ok'
                : 'bg-danger/10 border border-danger/30 text-danger'
            }`}>
              {statusMsg.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-raised hover:bg-hover text-fg-muted hover:text-fg border border-line text-xs font-semibold transition-all"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || (mode === 'add' && !(profile.unlimited_credits || profile.creditos_ilimitados || profile.credits === 'ilimitado') && amount > Number(parentCredits)) || (mode === 'recall' && amount > subCredits)}
              className={`flex-1 py-2.5 rounded-xl text-xs font-semibold text-white transition-all disabled:opacity-50 cursor-pointer shadow-lg ${
                mode === 'add'
                  ? 'bg-ok hover:bg-ok'
                  : 'bg-warn hover:bg-warn/90 text-black'
              }`}
            >
              {loading ? 'Processando...' : mode === 'add' ? `Confirmar (+${amount} cr)` : `Recolher (-${amount} cr)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
