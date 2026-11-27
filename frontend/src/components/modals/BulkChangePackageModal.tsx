import React, { useState, useEffect } from 'react';
import { Customer } from '../../types';
interface FastCdnLista { id: string; nome: string; descricao?: string; padrao?: boolean; }
import { Package, X, Check, Loader2, Users, AlertCircle } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { useBrandConfig } from '../../config/appConfig';

interface BulkChangePackageModalProps {
  selectedCustomers: Customer[];
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export const BulkChangePackageModal: React.FC<BulkChangePackageModalProps> = ({
  selectedCustomers,
  isOpen,
  onClose,
  onComplete
}) => {
  const { updateCustomer, refreshLiveData, packages: storePackages, bouquets: storeBouquets } = useSigmaStore();
  const brand = useBrandConfig();
  const franchisePrimary = brand.primaryColor || '#009EF7';

  const [selectedPackage, setSelectedPackage] = useState('COMPLETO C/ ADULTOS');
  const [packages, setPackages] = useState<FastCdnLista[]>([
    { id: 'bq_completo', nome: 'COMPLETO C/ ADULTOS', padrao: true },
    { id: 'bq_sem_adulto', nome: 'COMPLETO S/ ADULTOS', padrao: false }
  ]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentUsername: string }>({
    current: 0,
    total: selectedCustomers.length,
    currentUsername: ''
  });
  const [result, setResult] = useState<{ successCount: number; failCount: number } | null>(null);

  useEffect(() => {
    Promise.resolve((storePackages.length ? storePackages : storeBouquets).map(p => ({ id: String(p.id), nome: p.name, descricao: 'Bouquet SSMedia' }))).then((list: FastCdnLista[]) => {
      if (Array.isArray(list) && list.length > 0) {
        setPackages(list);
      }
    }).catch(() => {});
  }, [storePackages, storeBouquets]);

  if (!isOpen || selectedCustomers.length === 0) return null;

  const handleStartUpdate = async () => {
    setIsExecuting(true);
    setProgress({ current: 0, total: selectedCustomers.length, currentUsername: selectedCustomers[0]?.username || '' });

    const pkgObj = packages.find(p => p.nome === selectedPackage || p.id === selectedPackage);
    const bouquetId = pkgObj ? pkgObj.id : selectedPackage;
    const bouquetName = pkgObj ? pkgObj.nome : selectedPackage;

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
          package_id: bouquetId,
          package_name: bouquetName,
          package: bouquetName,
          bouquet_id: bouquetId,
          id_lista: bouquetId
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
      <div className="bg-raised border border-line rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0 bg-panel">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-warn/15 text-warn">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-fg">Alterar Pacote em Massa</h3>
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
                  O pacote escolhido abaixo será atribuído simultaneamente para todos os <strong>{selectedCustomers.length}</strong> clientes marcados.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-fg mb-2">
                  Selecione o Novo Pacote / Bouquet:
                </label>
                <div className="space-y-2">
                  {packages.map((pkg) => {
                    const isSelected = selectedPackage === pkg.nome || selectedPackage === pkg.id;
                    return (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedPackage(pkg.nome)}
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
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4" style={{ color: isSelected ? franchisePrimary : '#5E6278' }} />
                          <span className="font-semibold">{pkg.nome}</span>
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
              <Loader2 className="w-10 h-10 text-warn animate-spin mx-auto" />
              <div>
                <h4 className="text-sm font-semibold text-fg">Atualizando pacotes em lote...</h4>
                <p className="text-xs text-fg-muted mt-1 font-mono">
                  Processando ({progress.current}/{progress.total}): <span className="text-fg font-semibold">{progress.currentUsername}</span>
                </p>
              </div>
              <div className="w-full bg-raised rounded-full h-2 overflow-hidden border border-line">
                <div
                  className="bg-warn h-2 transition-all duration-200"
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
              <h4 className="text-sm font-semibold text-fg">Alteração em massa concluída!</h4>
              <p className="text-xs text-fg">
                <strong>{result.successCount}</strong> cliente(s) atualizado(s) com sucesso.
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
                Aplicar Pacote a {selectedCustomers.length} Clientes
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
