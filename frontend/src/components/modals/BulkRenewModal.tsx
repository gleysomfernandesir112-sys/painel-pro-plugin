import React, { useState } from 'react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { RENEWAL_PLANS } from '../../utils/renewalPlans';
import {
  CalendarPlus,
  X,
  AlertTriangle,
  CheckCircle2,
  Wallet,
  Clock,
  Users,
  ShieldCheck,
  Loader2
} from 'lucide-react';

interface BulkRenewModalProps {
  selectedCustomers: Customer[];
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

const MONTH_OPTIONS = RENEWAL_PLANS.map(p => ({
  value: p.months,
  label: p.label,
  credits: p.credits,
  tag: p.badge || p.discount || ''
}));

export const BulkRenewModal: React.FC<BulkRenewModalProps> = ({
  selectedCustomers,
  isOpen,
  onClose,
  onComplete
}) => {
  const { profile, renewCustomer, refreshLiveData, packages } = useSigmaStore();
  const totalScreens = selectedCustomers.reduce((acc, c) => acc + ((c as any).connections_max || c.max_connections || 1), 0);
  const [months, setMonths] = useState(1);
  const [isExecuting, setIsExecuting] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number; currentUsername: string }>({
    current: 0,
    total: selectedCustomers.length,
    currentUsername: ''
  });
  const [result, setResult] = useState<{
    successCount: number;
    failCount: number;
    errors: { username: string; message: string }[];
  } | null>(null);

  if (!isOpen || selectedCustomers.length === 0) return null;

  const isUnlimited = Boolean(
    profile?.unlimited_credits ||
    profile?.creditos_ilimitados ||
    profile?.credits === 'ilimitado' ||
    profile?.role === 'master' ||
    profile?.role === 'admin'
  );

  const currentCredits = isUnlimited ? Infinity : Number(profile?.credits || 0);

  // Custo por cliente conforme tabela oficial de descontos (1m=1, 3m=2.7, 6m=5.5, 12m=10)
  // Custo por cliente: pacote com a mesma duração (custo x telas / telas do pacote) ou o
  // custo do pacote atual proporcional à duração.
  const totalCost = Math.round(selectedCustomers.reduce((acc, cust: any) => {
    const days = Math.max(1, Math.round(months * 30));
    const screens = Math.max(1, Number(cust.connections_max || cust.max_connections || 1));
    const match = ((packages || []) as any[]).find((p) => Number(p.default_duration_days) === days);
    if (match) {
      const pkgScreens = Math.max(1, Number(match.max_concurrent_sessions || 1));
      return acc + (Number(match.credit_cost_cents ?? 100) / 100) * screens / pkgScreens;
    }
    const base = Number(cust.credit_cost ?? 1);
    const baseDays = Math.max(1, Number(cust.package_default_duration_days || 30));
    const pkgScreens = Math.max(1, Number(cust.package_max_concurrent_sessions || 1));
    const periods = Math.max(1, Math.round(days / baseDays));
    return acc + base * periods * screens / pkgScreens;
  }, 0) * 100) / 100;
  const hasEnoughCredits = isUnlimited || currentCredits >= totalCost;
  const remainingCredits = isUnlimited
    ? '∞ Ilimitado'
    : Math.max(0, Math.round((currentCredits - totalCost) * 10) / 10);

  const handleStartRenew = async () => {
    if (!hasEnoughCredits && !isUnlimited) return;

    setIsExecuting(true);
    setProgress({ current: 0, total: selectedCustomers.length, currentUsername: selectedCustomers[0]?.username || '' });

    let successCount = 0;
    let failCount = 0;
    const errors: { username: string; message: string }[] = [];

    for (let i = 0; i < selectedCustomers.length; i++) {
      const cust = selectedCustomers[i];
      setProgress({
        current: i + 1,
        total: selectedCustomers.length,
        currentUsername: cust.username
      });

      try {
        const res = await renewCustomer(cust.id, months);
        if (res.success) {
          successCount++;
        } else {
          failCount++;
          errors.push({ username: cust.username, message: res.message || 'Erro desconhecido' });
        }
      } catch (err: any) {
        failCount++;
        errors.push({ username: cust.username, message: err.message || 'Falha de comunicação' });
      }

      // Pequena pausa entre requisições para evitar rate-limiting no servidor
      await new Promise(r => setTimeout(r, 120));
    }

    setResult({ successCount, failCount, errors });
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
            <div className="w-10 h-10 rounded-xl bg-warn/15 border border-warn/30 text-warn flex items-center justify-center">
              <CalendarPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-fg leading-tight">
                Renovação em Massa de Clientes
              </h3>
              <p className="text-xs text-fg-muted">
                Renovando {selectedCustomers.length} {selectedCustomers.length === 1 ? 'cliente selecionado' : 'clientes selecionados'}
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
              <div className={`p-4 rounded-xl border flex items-start gap-3 ${
                result.failCount === 0
                  ? 'bg-ok/10 border-ok/30 text-ok'
                  : 'bg-warn/10 border-warn/30 text-warn'
              }`}>
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-semibold text-sm">
                    {result.failCount === 0
                      ? 'Todos os clientes foram renovados com sucesso!'
                      : 'Operação de renovação concluída parcialmente.'}
                  </div>
                  <div className="mt-1 text-fg">
                    <span className="text-ok font-semibold">{result.successCount}</span> renovados com sucesso
                    {result.failCount > 0 && (
                      <span> • <span className="text-danger font-semibold">{result.failCount}</span> falhas</span>
                    )}
                  </div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div className="p-3 bg-raised border border-line rounded-xl space-y-2">
                  <div className="text-xs font-semibold text-danger">Falhas registradas:</div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-[11px] text-fg-muted font-mono">
                    {result.errors.map((e, idx) => (
                      <div key={idx} className="flex justify-between border-b border-line pb-1">
                        <span className="text-fg font-semibold">{e.username}:</span>
                        <span className="text-danger">{e.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleFinish}
                className="w-full py-3 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-all shadow-md cursor-pointer"
              >
                Concluir e Atualizar Painel
              </button>
            </div>
          ) : isExecuting ? (
            /* Tela de Execução em Progresso */
            <div className="space-y-5 py-6 text-center">
              <div className="w-14 h-14 rounded-2xl bg-warn/15 text-warn border border-warn/30 flex items-center justify-center mx-auto animate-pulse">
                <Loader2 className="w-7 h-7 animate-spin" />
              </div>

              <div>
                <h4 className="text-sm font-semibold text-fg">
                  Renovando clientes no servidor...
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
                Por favor, não feche a página durante o processamento em lote.
              </p>
            </div>
          ) : (
            /* Tela Inicial de Configuração e Resumo de Créditos */
            <>
              {/* Seleção do Período */}
              <div>
                <label className="block text-xs font-semibold text-fg mb-2">
                  Selecione o Período de Renovação:
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MONTH_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMonths(opt.value)}
                      className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                        months === opt.value
                          ? 'bg-warn/15 border-warn text-warn shadow-xs'
                          : 'bg-raised border-line text-fg-muted hover:text-fg hover:border-line-strong'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {opt.tag && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-tint/[0.07] text-fg uppercase font-semibold">
                          {opt.tag}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quadro de Créditos e Resumo Financeiro */}
              <div className="bg-raised border border-line rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-line pb-2.5">
                  <span className="text-fg-muted flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-fg-subtle" /> Clientes selecionados:
                  </span>
                  <span className="font-semibold text-fg font-mono">
                    {selectedCustomers.length} ({totalScreens} {totalScreens === 1 ? 'tela/conexão' : 'telas/conexões'})
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs border-b border-line pb-2.5">
                  <span className="text-fg-muted flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-fg-subtle" /> Período aplicado:
                  </span>
                  <span className="font-semibold text-warn tabular-nums">
                    +{months} {months === 1 ? 'mês' : 'meses'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs border-b border-line pb-2.5">
                  <span className="text-fg-muted flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-fg-subtle" /> Total de créditos necessários:
                  </span>
                  <span className="font-semibold text-warn tabular-nums text-sm">
                    {isUnlimited ? '∞ Gratuito' : `${totalCost} créditos`}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-fg-muted">Seu saldo após a operação:</span>
                  <span className={`font-semibold tabular-nums ${
                    hasEnoughCredits ? 'text-ok' : 'text-danger'
                  }`}>
                    {isUnlimited ? '∞ Ilimitado' : `${remainingCredits} créditos`}
                  </span>
                </div>
              </div>

              {/* Alerta de Saldo Insuficiente */}
              {!hasEnoughCredits && !isUnlimited && (
                <div className="p-3.5 bg-danger/10 border border-danger/30 rounded-xl text-xs text-danger flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Saldo Insuficiente:</strong> Você possui{' '}
                    <span className="font-semibold font-mono">{currentCredits} créditos</span>, mas precisa de{' '}
                    <span className="font-semibold font-mono">{totalCost} créditos</span>. Recarregue seus créditos ou reduza o número de clientes selecionados.
                  </div>
                </div>
              )}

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
                  disabled={!hasEnoughCredits && !isUnlimited}
                  onClick={handleStartRenew}
                  className="flex-1 py-2.5 rounded-xl bg-warn hover:bg-warn/90 disabled:opacity-40 text-white text-xs font-semibold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CalendarPlus className="w-4 h-4" />
                  <span>Confirmar e Renovar ({totalCost} cr)</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
