import React, { useState } from 'react';
import { Reseller } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { X, Coins, CheckCircle2, AlertCircle } from 'lucide-react';

interface AddCreditsModalProps {
  reseller: Reseller | null;
  onClose: () => void;
}

export const AddCreditsModal: React.FC<AddCreditsModalProps> = ({ reseller, onClose }) => {
  const { profile, addCreditsToReseller } = useSigmaStore();
  const [amount, setAmount] = useState(5);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ success: boolean; text: string } | null>(null);

  if (!reseller) return null;

  const handleTransfer = async () => {
    const res = await addCreditsToReseller(reseller.id, amount, notes);
    setStatusMsg({ success: res.success, text: res.message });
    if (res.success) {
      setTimeout(() => {
        onClose();
      }, 1400);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-hover border border-line rounded-xl w-full max-w-md overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-150 max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-raised shrink-0">
          <div className="flex items-center gap-2">
            <Coins className="w-5 h-5 text-warn" />
            <h3 className="font-semibold text-fg text-base">Transferir Créditos</h3>
          </div>
          <button onClick={onClose} className="text-fg-muted hover:text-fg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <div className="bg-raised border border-line p-3 rounded-lg flex justify-between items-center text-xs">
            <div>
              <span className="text-fg-muted block text-[10px] uppercase">Destinatário</span>
              <span className="text-fg font-semibold text-sm">{reseller.username}</span>
            </div>
            <div className="text-right">
              <span className="text-fg-muted block text-[10px] uppercase">Saldo Atual</span>
              <span className="text-ok font-semibold">{reseller.credits} cr</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5 uppercase">
              Quantidade de Créditos (Disponível: {profile.credits})
            </label>
            <input
              type="number"
              min="1"
              max={profile.credits}
              value={amount}
              onChange={e => setAmount(Number(e.target.value))}
              className="w-full bg-raised border border-line rounded-lg px-3 py-2 text-fg font-semibold text-sm focus:outline-none focus:border-brand"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-muted mb-1.5 uppercase">
              Observação (Opcional)
            </label>
            <input
              type="text"
              placeholder="Ex: Recarga via PIX comprovante #4928"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full bg-raised border border-line rounded-lg px-3 py-2 text-fg text-xs focus:outline-none focus:border-brand"
            />
          </div>

          {statusMsg && (
            <div className={`p-3 rounded-lg flex items-center gap-2 text-xs font-medium ${
              statusMsg.success ? 'bg-ok/10 border border-ok/30 text-ok' : 'bg-danger/10 border border-danger/30 text-danger'
            }`}>
              {statusMsg.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-line flex justify-end gap-3 bg-raised">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-hover hover:bg-[#32324D] text-fg-muted hover:text-white transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleTransfer}
            className="px-5 py-2 text-xs font-semibold rounded-lg bg-warn hover:bg-warn/90 text-black shadow-lg transition-colors"
          >
            Transferir {amount} Créditos
          </button>
        </div>
      </div>
    </div>
  );
};
