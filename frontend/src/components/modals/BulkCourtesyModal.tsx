import React, { useState } from 'react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import {
  CalendarClock,
  X,
  CheckCircle2,
  Clock,
  Users,
  Loader2,
  Gift
} from 'lucide-react';

interface BulkCourtesyModalProps {
  selectedCustomers: Customer[];
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

const PRESET_DAYS = [1, 2, 3, 5, 7, 15, 30];

export const BulkCourtesyModal: React.FC<BulkCourtesyModalProps> = ({
  selectedCustomers,
  isOpen,
  onClose,
  onComplete
}) => {
  const { addCourtesyDays, refreshLiveData } = useSigmaStore();
  const [days, setDays] = useState(3);
  const [reason, setReason] = useState('Prazo extra de pagamento');
  const [isExecuting, setIsExecuting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentUsername: string }>({
    current: 0,
    total: selectedCustomers.length,
    currentUsername: ''
  });
  const [result, setResult] = useState<{ successCount: number } | null>(null);

  if (!isOpen || selectedCustomers.length === 0) return null;

  const handleStartCourtesy = async () => {
    setIsExecuting(true);
    setProgress({ current: 0, total: selectedCustomers.length, currentUsername: selectedCustomers[0]?.username || '' });

    let successCount = 0;

    for (let i = 0; i < selectedCustomers.length; i++) {
      const cust = selectedCustomers[i];
      setProgress({
        current: i + 1,
        total: selectedCustomers.length,
        currentUsername: cust.username
      });

      try {
        if (addCourtesyDays) {
          await addCourtesyDays(cust.id, days);
        }
        successCount++;
      } catch (err) {
        console.warn('Erro ao estender cliente:', err);
      }

      await new Promise(r => setTimeout(r, 100));
    }

    setResult({ successCount });
    setIsExecuting(false);
    await refreshLiveData();
  };

  const handleFinish = () => {
    onComplete();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs animate-fade-in select-none">
      <div className="bg-raised border border-line rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-line flex items-center justify-between bg-raised shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand/15 border border-brand/30 text-brand flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-fg leading-tight">
                Estender Prazo / Cortesia em Massa
              </h3>
              <p className="text-xs text-fg-muted">
                Adicionando dias extras para {selectedCustomers.length} clientes selecionados
              </p>
            </div>
          </div>
          {!isExecuting && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-tint/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Tela de Resultado Final */}
          {result ? (
            <div className="space-y-4 py-2">
              <div className="p-4 rounded-xl border bg-ok/10 border-ok/30 text-ok flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-semibold text-sm">
                    Dias adicionados com sucesso!
                  </div>
                  <div className="mt-1 text-fg">
                    <span className="text-ok font-semibold">{result.successCount}</span> clientes receberam <span className="text-brand font-semibold">+{days} dias</span> de cortesia.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleFinish}
                className="w-full py-3 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-all shadow-md cursor-pointer"
              >
                Concluir e Atualizar Lista
              </button>
            </div>
          ) : isExecuting ? (
            /* Tela de Execução em Progresso */
            <div className="space-y-5 py-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-brand/15 text-brand border border-brand/30 flex items-center justify-center mx-auto animate-pulse">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>

              <div>
                <h4 className="text-sm font-semibold text-fg">
                  Estendendo vencimentos no servidor...
                </h4>
                <p className="text-xs text-fg-muted mt-1">
                  Processando <strong className="text-fg font-mono">{progress.currentUsername}</strong> ({progress.current} de {progress.total})
                </p>
              </div>

              {/* Barra de Progresso */}
              <div className="w-full bg-raised rounded-full h-3 border border-line overflow-hidden">
                <div
                  className="bg-brand h-full transition-all duration-300"
                  style={{ width: `${Math.round((progress.current / progress.total) * 100)}%` }}
                />
              </div>

              <p className="text-[11px] text-fg-subtle">
                Por favor, aguarde o envio das atualizações.
              </p>
            </div>
          ) : (
            /* Tela Inicial de Configuração */
            <>
              {/* Presets de Dias */}
              <div>
                <label className="block text-xs font-semibold text-fg mb-2">
                  Quantidade de Dias Gratuitos a Adicionar:
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_DAYS.map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`p-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        days === d
                          ? 'bg-brand/20 border-brand text-brand shadow-xs'
                          : 'bg-raised border-line text-fg-muted hover:text-fg hover:border-line-strong'
                      }`}
                    >
                      +{d} {d === 1 ? 'dia' : 'dias'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Motivo */}
              <div>
                <label className="block text-xs font-semibold text-fg mb-1.5">
                  Motivo da Prorrogação:
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex: Aguardando PIX, Bonificação, Instabilidade temporária"
                  className="w-full bg-raised border border-line rounded-xl px-3.5 py-2.5 text-xs text-fg placeholder-gray-500 focus:outline-none focus:border-brand"
                />
              </div>

              {/* Quadro de Resumo */}
              <div className="bg-raised border border-line rounded-xl p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between text-fg-muted border-b border-line pb-2">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-fg-subtle" /> Clientes selecionados:
                  </span>
                  <span className="font-semibold text-fg font-mono">{selectedCustomers.length}</span>
                </div>

                <div className="flex items-center justify-between text-fg-muted border-b border-line pb-2">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-fg-subtle" /> Prorrogação:
                  </span>
                  <span className="font-semibold text-brand tabular-nums">+{days} dias adicionados</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-ok font-semibold">
                    <Gift className="w-3.5 h-3.5" /> Custo em créditos:
                  </span>
                  <span className="font-semibold text-ok tabular-nums">
                    0 créditos (Gratuito)
                  </span>
                </div>
              </div>

              {/* Botões de Ação */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 rounded-xl bg-raised hover:bg-hover text-fg hover:text-fg text-xs font-semibold border border-line transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleStartCourtesy}
                  className="flex-1 py-2.5 rounded-xl bg-brand/90 hover:bg-brand text-white text-xs font-semibold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Confirmar +{days} Dias</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
