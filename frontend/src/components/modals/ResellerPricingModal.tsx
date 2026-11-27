import React, { useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { X, DollarSign, Tv, Calendar, CheckCircle2, ShieldAlert, Sparkles, Layers, Info, Smartphone } from 'lucide-react';

interface ResellerPricingModalProps {
  reseller: {
    username: string;
    name?: string;
    nivel?: number;
  };
  onClose: () => void;
  onSuccess?: () => void;
}

export const ResellerPricingModal: React.FC<ResellerPricingModalProps> = ({
  reseller,
  onClose,
  onSuccess
}) => {
  const {
    resellerPricings,
    globalBillingSettings,
    updateResellerPricing,
    calculateResellerInvoice
  } = useSigmaStore();

  const uKey = (reseller.username || '').toLowerCase();
  const existingPricing = resellerPricings[uKey];

  const [pricePerClient, setPricePerClient] = useState<number>(
    existingPricing?.price_per_client ?? globalBillingSettings.default_price_per_client
  );
  const [screensPerCredit, setScreensPerCredit] = useState<number>(
    existingPricing?.screens_per_credit ?? globalBillingSettings.default_screens_per_credit ?? 1
  );
  const [pricePerScreen, setPricePerScreen] = useState<number>(
    existingPricing?.price_per_extra_screen ?? globalBillingSettings.default_price_per_extra_screen
  );
  const [pricePerGerenciaApp, setPricePerGerenciaApp] = useState<number>(
    existingPricing?.price_per_gerencia_app ?? existingPricing?.price_per_partner_app ?? globalBillingSettings.default_price_per_gerencia_app ?? 0.00
  );
  const [pricePerMaxPlayer, setPricePerMaxPlayer] = useState<number>(
    existingPricing?.price_per_maxplayer_app ?? existingPricing?.price_per_partner_app ?? globalBillingSettings.default_price_per_maxplayer_app ?? 0.00
  );
  const [dueDay, setDueDay] = useState<number>(
    existingPricing?.due_day ?? globalBillingSettings.default_due_day
  );
  const [includeSubresellers, setIncludeSubresellers] = useState<boolean>(
    existingPricing?.include_subreseller_clients ?? true
  );
  const [pixKey, setPixKey] = useState<string>(
    existingPricing?.pix_key ?? ''
  );
  const [notes, setNotes] = useState<string>(
    existingPricing?.notes ?? ''
  );

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Calcula estimativa da fatura atual com os valores inseridos
  const currentSummary = calculateResellerInvoice(reseller.username);
  const simTotalClients = includeSubresellers
    ? currentSummary.direct_clients + currentSummary.subreseller_clients
    : currentSummary.direct_clients;
  const simExtraScreens = currentSummary.total_extra_screens;
  const simGerenciaApps = includeSubresellers
    ? currentSummary.direct_gerencia_apps + currentSummary.subreseller_gerencia_apps
    : currentSummary.direct_gerencia_apps;
  const simMaxPlayerApps = includeSubresellers
    ? currentSummary.direct_maxplayer_apps + currentSummary.subreseller_maxplayer_apps
    : currentSummary.direct_maxplayer_apps;

  const simSubtotalClients = Number((simTotalClients * (pricePerClient || 0)).toFixed(2));
  const simSubtotalScreens = Number((simExtraScreens * (pricePerScreen || 0)).toFixed(2));
  const simSubtotalGerencia = Number((simGerenciaApps * (pricePerGerenciaApp || 0)).toFixed(2));
  const simSubtotalMaxPlayer = Number((simMaxPlayerApps * (pricePerMaxPlayer || 0)).toFixed(2));
  const simSubtotalPartnerApps = Number((simSubtotalGerencia + simSubtotalMaxPlayer).toFixed(2));
  const simTotalAmount = Number((simSubtotalClients + simSubtotalScreens + simSubtotalPartnerApps).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateResellerPricing(reseller.username, {
        reseller_username: reseller.username,
        price_per_client: Number(pricePerClient) || 0,
        screens_per_credit: Math.max(1, Number(screensPerCredit) || 1),
        price_per_extra_screen: Number(pricePerScreen) || 0,
        price_per_gerencia_app: Number(pricePerGerenciaApp) || 0,
        price_per_maxplayer_app: Number(pricePerMaxPlayer) || 0,
        price_per_partner_app: Number(pricePerGerenciaApp) || 0,
        due_day: Math.min(31, Math.max(1, Number(dueDay) || 10)),
        include_subreseller_clients: includeSubresellers,
        pix_key: pixKey.trim() || undefined,
        notes: notes.trim() || undefined
      });

      setSavedSuccess(true);
      if (onSuccess) onSuccess();
      setTimeout(() => {
        onClose();
      }, 1000);
    } catch (err) {
      console.error('Erro ao salvar valores da revenda:', err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in select-none">
      <div className="bg-[#14151C] border border-[#1E202B] w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#1E202B] flex items-center justify-between bg-[#111217]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#50CD89]/10 border border-[#50CD89]/20 flex items-center justify-center text-[#50CD89]">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Personalizar Valores</span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-[#1E202B] text-[#009EF7] font-mono">
                  {reseller.username}
                </span>
              </h2>
              <p className="text-xs text-[#92929F]">
                Defina os valores cobrados por cliente e tela extra para esta revenda.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#92929F] hover:text-white hover:bg-[#1E202B] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {savedSuccess && (
            <div className="p-3 bg-[#50CD89]/10 border border-[#50CD89]/30 rounded-xl flex items-center gap-2.5 text-xs text-[#50CD89] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Valores personalizados salvos com sucesso!</span>
            </div>
          )}

          {/* Grid de Preços: Clientes e Telas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Valor por Cliente */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-[#50CD89]" />
                <span>Por Cliente Ativo (R$)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-[#5E6278]">R$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pricePerClient}
                  onChange={(e) => setPricePerClient(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl pl-8 pr-3 py-2 text-sm text-white font-mono focus:border-[#50CD89] focus:outline-none transition-colors"
                  placeholder="1.00"
                  required
                />
              </div>
              <p className="text-[10px] text-[#5E6278]">
                Por cliente ativo faturável.
              </p>
            </div>

            {/* Telas Inclusas por Crédito / Ativo */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-[#009EF7]" />
                <span>Telas no Crédito</span>
              </label>
              <select
                value={screensPerCredit}
                onChange={(e) => setScreensPerCredit(parseInt(e.target.value, 10) || 1)}
                className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl px-3 py-2 text-sm text-white font-mono focus:border-[#009EF7] focus:outline-none transition-colors cursor-pointer"
              >
                <option value={1}>1 crédito = 1 tela</option>
                <option value={2}>1 crédito = 2 telas (sem custo extra)</option>
                <option value={3}>1 crédito = 3 telas</option>
                <option value={4}>1 crédito = 4 telas</option>
              </select>
              <p className="text-[10px] text-[#92929F]">
                {screensPerCredit > 1 ? `Permite até ${screensPerCredit} telas sem custo adicional.` : 'Apenas 1 conexão inclusa.'}
              </p>
            </div>

            {/* Valor por Tela Extra */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-[#009EF7]" />
                <span>Tela Extra (R$)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-[#5E6278]">R$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pricePerScreen}
                  onChange={(e) => setPricePerScreen(parseFloat(e.target.value) || 0)}
                  className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl pl-8 pr-3 py-2 text-sm text-white font-mono focus:border-[#009EF7] focus:outline-none transition-colors"
                  placeholder="0.50"
                  required
                />
              </div>
              <p className="text-[10px] text-[#5E6278]">
                Cobrado além de {screensPerCredit} tela{screensPerCredit > 1 ? 's' : ''} inclusa{screensPerCredit > 1 ? 's' : ''}.
              </p>
            </div>
          </div>

          {/* Seção da Tabela Progressiva Oficial PAINEL PRO */}
          <div className="p-3.5 bg-[#111217] border border-[#009EF7]/30 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-white flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#50CD89]" />
                <span>Tabela Progressiva Oficial (1 Crédito por Cliente)</span>
              </label>
              <span className="text-[10px] text-[#50CD89] font-bold">25 Pacotes IPTV Inclusos</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPricePerClient(15.00)}
                className={`p-2 rounded-lg border text-center cursor-pointer transition-all ${
                  pricePerClient === 15 ? 'bg-[#009EF7]/15 border-[#009EF7] text-white' : 'bg-[#1A1C24] border-[#232530] text-[#92929F] hover:text-white'
                }`}
              >
                <div className="text-[10px] font-bold uppercase">1 a 10 Créditos</div>
                <div className="text-xs font-black font-mono mt-0.5">R$ 15,00/cr</div>
              </button>
              <button
                type="button"
                onClick={() => setPricePerClient(13.00)}
                className={`p-2 rounded-lg border text-center cursor-pointer transition-all ${
                  pricePerClient === 13 ? 'bg-[#009EF7]/15 border-[#009EF7] text-white' : 'bg-[#1A1C24] border-[#232530] text-[#92929F] hover:text-white'
                }`}
              >
                <div className="text-[10px] font-bold uppercase">11 a 20 Créditos</div>
                <div className="text-xs font-black font-mono mt-0.5">R$ 13,00/cr</div>
              </button>
              <button
                type="button"
                onClick={() => setPricePerClient(12.00)}
                className={`p-2 rounded-lg border text-center cursor-pointer transition-all ${
                  pricePerClient === 12 ? 'bg-[#50CD89]/15 border-[#50CD89] text-white' : 'bg-[#1A1C24] border-[#232530] text-[#92929F] hover:text-white'
                }`}
              >
                <div className="text-[10px] font-bold uppercase">21 a 50+ Créditos</div>
                <div className="text-xs font-black font-mono mt-0.5">R$ 12,00/cr</div>
              </button>
            </div>
            <p className="text-[10px] text-[#92929F]">
              Clique em uma faixa acima ou defina um valor personalizado por cliente (mínimo oficial: R$ 12,00/crédito).
            </p>
          </div>

          {/* Dia de Vencimento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#FFC700]" />
                <span>Dia de Vencimento</span>
              </label>
              <input
                type="number"
                min="1"
                max="31"
                value={dueDay}
                onChange={(e) => setDueDay(parseInt(e.target.value) || 10)}
                className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl px-3 py-2 text-sm text-white font-mono focus:border-[#FFC700] focus:outline-none transition-colors"
                placeholder="10"
              />
              <p className="text-[11px] text-[#5E6278]">
                Dia do mês em que a fatura vence (ex: dia 10).
              </p>
            </div>

            {/* Chave PIX personalizada */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#009EF7]" />
                <span>Chave PIX Específica (Opcional)</span>
              </label>
              <input
                type="text"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl px-3 py-2 text-xs text-white placeholder-[#5E6278] focus:border-[#009EF7] focus:outline-none transition-colors"
                placeholder={globalBillingSettings.pix_key || 'Usa a chave global padrão'}
              />
              <p className="text-[11px] text-[#5E6278]">
                Deixe vazio para usar a Chave PIX Geral do sistema.
              </p>
            </div>
          </div>

          {/* Checkbox: Cobrar sub-revendas subordinadas */}
          <div className="p-3 bg-[#1A1C24] border border-[#232530] rounded-xl space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSubresellers}
                onChange={(e) => setIncludeSubresellers(e.target.checked)}
                className="mt-0.5 rounded border-[#232530] text-[#009EF7] focus:ring-0"
              />
              <div>
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#009EF7]" />
                  <span>Cobrar clientes de sub-revendas na fatura do pai</span>
                </span>
                <p className="text-[11px] text-[#92929F] mt-0.5 leading-relaxed">
                  Quando ativado, os clientes de todas as sub-revendas subordinadas a este revendedor são somados na fatura dele (ex: Anderson tem 5 clientes e a sub-revenda dele tem 10, Anderson paga por 15 clientes totais).
                </p>
              </div>
            </label>
          </div>

          {/* Observações */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-white">
              Observações Financeiras (Opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-[#1A1C24] border border-[#232530] rounded-xl px-3 py-2 text-xs text-white placeholder-[#5E6278] focus:border-[#50CD89] focus:outline-none transition-colors"
              placeholder="Ex: Preço promocional acordado no WhatsApp"
            />
          </div>

          {/* Card de Simulação em Tempo Real */}
          <div className="p-3.5 bg-gradient-to-br from-[#1A1C24] to-[#14151C] border border-[#50CD89]/25 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#50CD89]" />
                <span>Simulação da Fatura Atual</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#50CD89]/15 text-[#50CD89] font-bold text-[10px]">
                Em tempo real
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-1 text-xs">
              <div className="p-2 bg-[#14151C] rounded-lg border border-[#232530]">
                <div className="text-[10px] text-[#92929F]">Clientes Diretos</div>
                <div className="text-white font-mono font-bold mt-0.5">{currentSummary.direct_clients}</div>
              </div>
              <div className="p-2 bg-[#14151C] rounded-lg border border-[#232530]">
                <div className="text-[10px] text-[#92929F]">Sub-Revendas</div>
                <div className="text-white font-mono font-bold mt-0.5">
                  {includeSubresellers ? currentSummary.subreseller_clients : 0}
                </div>
              </div>
              <div className="p-2 bg-[#14151C] rounded-lg border border-[#232530]">
                <div className="text-[10px] text-[#92929F]">Telas Extras</div>
                <div className="text-white font-mono font-bold mt-0.5">{simExtraScreens}</div>
              </div>
              <div className="p-2 bg-[#14151C] rounded-lg border border-[#232530]">
                <div className="text-[10px] text-[#50CD89] font-semibold">Bouquets IPTV</div>
                <div className="text-[#50CD89] font-mono font-bold mt-0.5">
                  {simGerenciaApps + simMaxPlayerApps} (Inclusos)
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 pt-1 border-t border-[#232530]">
              <span className="text-xs text-[#92929F]">
                Total: <strong className="text-white">{simTotalClients}</strong> clientes ({simTotalClients} × R$ {Number(pricePerClient).toFixed(2)})
                {simExtraScreens > 0 && ` + ${simExtraScreens} telas (× R$ ${Number(pricePerScreen).toFixed(2)})`}
              </span>
              <span className="text-base font-black text-[#50CD89] font-mono">
                R$ {simTotalAmount.toFixed(2).replace('.', ',')}
              </span>
            </div>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-[#92929F] hover:text-white hover:bg-[#1E202B] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savedSuccess || isSaving}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-[#50CD89] hover:bg-[#47b87a] text-black transition-all shadow-lg shadow-green-500/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} />
              <span>{isSaving ? 'Salvando...' : savedSuccess ? 'Salvo!' : 'Salvar Valores'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
