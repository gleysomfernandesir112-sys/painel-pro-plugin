import React, { useState } from 'react';
import { Customer } from '../../types';
import { Tv, X, Check, Loader2, Users, AlertCircle } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { useBrandConfig } from '../../config/appConfig';

interface BulkChangeScreensModalProps {
  selectedCustomers: Customer[];
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

const SCREEN_OPTIONS = [
  { value: 1, label: '1 Tela', desc: '1 conexão simultânea' },
  { value: 2, label: '2 Telas', desc: '2 conexões simultâneas' },
  { value: 3, label: '3 Telas', desc: '3 conexões simultâneas' },
  { value: 4, label: '4 Telas', desc: '4 conexões simultâneas' },
  { value: 5, label: '5 Telas', desc: '5 conexões simultâneas (máx. revenda)' }
];

export const BulkChangeScreensModal: React.FC<BulkChangeScreensModalProps> = ({
  selectedCustomers,
  isOpen,
  onClose,
  onComplete
}) => {
  const { updateCustomer, refreshLiveData } = useSigmaStore();
  const brand = useBrandConfig();
  const franchisePrimary = brand.primaryColor || '#009EF7';

  const [selectedScreens, setSelectedScreens] = useState<number>(1);
  const [isExecuting, setIsExecuting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentUsername: string }>({
    current: 0,
    total: selectedCustomers.length,
    currentUsername: ''
  });
  const [result, setResult] = useState<{ successCount: number; failCount: number } | null>(null);

  if (!isOpen || selectedCustomers.length === 0) return null;

  const handleStartUpdate = async () => {
    setIsExecuting(true);
    setProgress({ current: 0, total: selectedCustomers.length, currentUsername: selectedCustomers[0]?.username || '' });

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < selectedCustomers.length; i++) {
      const cust = selectedCustomers[i];
      setProgress({
        current: i + 1,
        total: selectedCustomers.length,
        currentUsername: cust.username
      });

      try {
        const res = await updateCustomer(cust.id, {
          connections_max: selectedScreens,
          max_connections: selectedScreens
        } as any);

        if (res.success) {
          successCount++;
        } else {
          failCount++;
        }
      } catch {
        failCount++;
      }
    }

    await refreshLiveData();
    setIsExecuting(false);
    setResult({ successCount, failCount });
  };

  const handleClose = () => {
    if (isExecuting) return;
    setResult(null);
    onClose();
    if (result) onComplete();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-in fade-in select-none">
      <div className="bg-raised border border-line rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0 bg-panel">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-brand/15 text-brand">
              <Tv className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-fg">Alterar Telas / Conexões em Massa</h3>
              <p className="text-[11px] text-fg-muted">
                {selectedCustomers.length} cliente{selectedCustomers.length > 1 ? 's' : ''} selecionado{selectedCustomers.length > 1 ? 's' : ''}
              </p>
            </div>
          </div>
          {!isExecuting && (
            <button onClick={handleClose} className="p-1 rounded-lg text-fg-subtle hover:text-fg cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {!result && !isExecuting && (
            <>
              <div className="bg-raised p-3 rounded-xl border border-line text-xs text-fg flex items-center gap-2">
                <Users className="w-4 h-4 text-brand shrink-0" />
                <span>
                  O limite de conexões simultâneas será aplicado aos <strong>{selectedCustomers.length}</strong> clientes selecionados.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-fg mb-2">
                  Quantidade de Telas / Conexões:
                </label>
                <div className="space-y-2">
                  {SCREEN_OPTIONS.map((opt) => {
                    const isSelected = selectedScreens === opt.value;
                    return (
                      <div
                        key={opt.value}
                        onClick={() => setSelectedScreens(opt.value)}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all text-xs ${
                          isSelected
                            ? 'text-white shadow-xs'
                            : 'bg-raised border-line text-fg-muted hover:text-white hover:bg-hover'
                        }`}
                        style={isSelected ? {
                          backgroundColor: `${franchisePrimary}18`,
                          borderColor: franchisePrimary
                        } : {}}
                      >
                        <div className="flex items-center gap-2.5">
                          <Tv className="w-4 h-4" style={{ color: isSelected ? franchisePrimary : '#5E6278' }} />
                          <div>
                            <div className="font-semibold text-fg">{opt.label}</div>
                            <div className="text-[11px] text-fg-muted">{opt.desc}</div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4" style={{ color: franchisePrimary }} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Executing Progress */}
          {isExecuting && (
            <div className="py-6 text-center space-y-4">
              <Loader2 className="w-10 h-10 text-brand animate-spin mx-auto" />
              <div>
                <h4 className="text-sm font-semibold text-fg">Atualizando telas em lote...</h4>
                <p className="text-xs text-fg-muted mt-1 font-mono">
                  Processando ({progress.current}/{progress.total}): <span className="text-fg font-semibold">{progress.currentUsername}</span>
                </p>
              </div>
              <div className="w-full bg-raised rounded-full h-2 overflow-hidden border border-line">
                <div
                  className="bg-brand h-2 transition-all duration-200"
                  style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Result */}
          {result && (
            <div className="py-4 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-ok/15 text-ok flex items-center justify-center mx-auto">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
              <h4 className="text-sm font-semibold text-fg">Telas atualizadas com sucesso!</h4>
              <p className="text-xs text-fg">
                <strong>{result.successCount}</strong> cliente(s) configurado(s) para {selectedScreens} tela(s).
                {result.failCount > 0 && (
                  <span className="text-danger block mt-1">({result.failCount} falha(s))</span>
                )}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-panel border-t border-line flex items-center justify-end gap-3 shrink-0">
          {!result && !isExecuting ? (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl bg-hover hover:bg-hover text-fg text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleStartUpdate}
                className="px-4 py-2 rounded-xl text-white text-xs font-semibold transition-all shadow-md cursor-pointer"
                style={{ backgroundColor: franchisePrimary }}
              >
                Definir {selectedScreens} Tela(s) para {selectedCustomers.length} Clientes
              </button>
            </>
          ) : result ? (
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2 rounded-xl bg-ok hover:bg-ok/90 text-white text-xs font-semibold cursor-pointer"
            >
              Concluir
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
