import React, { useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { X, Settings2, DollarSign, Tv, Calendar, Sparkles, CheckCircle2, Smartphone } from 'lucide-react';

interface GlobalBillingSettingsModalProps {
  onClose: () => void;
  onSuccess?: () => void;
}

export const GlobalBillingSettingsModal: React.FC<GlobalBillingSettingsModalProps> = ({
  onClose,
  onSuccess
}) => {
  const { globalBillingSettings, updateGlobalBillingSettings } = useSigmaStore();

  const [defaultPriceClient, setDefaultPriceClient] = useState(globalBillingSettings.default_price_per_client);
  const [defaultScreensPerCredit, setDefaultScreensPerCredit] = useState(globalBillingSettings.default_screens_per_credit ?? 1);
  const [defaultPriceScreen, setDefaultPriceScreen] = useState(globalBillingSettings.default_price_per_extra_screen);
  const [defaultPriceGerenciaApp, setDefaultPriceGerenciaApp] = useState(globalBillingSettings.default_price_per_gerencia_app ?? globalBillingSettings.default_price_per_partner_app ?? 0.00);
  const [defaultPriceMaxPlayerApp, setDefaultPriceMaxPlayerApp] = useState(globalBillingSettings.default_price_per_maxplayer_app ?? globalBillingSettings.default_price_per_partner_app ?? 0.00);
  const [defaultDueDay, setDefaultDueDay] = useState(globalBillingSettings.default_due_day);
  const [pixKey, setPixKey] = useState(globalBillingSettings.pix_key || '');
  const [pixName, setPixName] = useState(globalBillingSettings.pix_name || '');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateGlobalBillingSettings({
      default_price_per_client: Number(defaultPriceClient) || 0,
      default_screens_per_credit: Math.max(1, Number(defaultScreensPerCredit) || 1),
      default_price_per_extra_screen: Number(defaultPriceScreen) || 0,
      default_price_per_gerencia_app: Number(defaultPriceGerenciaApp) || 0,
      default_price_per_maxplayer_app: Number(defaultPriceMaxPlayerApp) || 0,
      default_price_per_partner_app: Number(defaultPriceGerenciaApp) || 0,
      default_due_day: Math.min(31, Math.max(1, Number(defaultDueDay) || 10)),
      pix_key: pixKey.trim(),
      pix_name: pixName.trim()
    });

    setSavedSuccess(true);
    if (onSuccess) onSuccess();
    setTimeout(() => {
      onClose();
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in select-none">
      <div className="bg-panel border border-line w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-line flex items-center justify-between bg-panel">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand">
              <Settings2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-fg">Configurações Gerais de Preço & PIX</h2>
              <p className="text-xs text-fg-muted">
                Valores padrão aplicados a novas revendas ou sem preço personalizado.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-hover transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {savedSuccess && (
            <div className="p-3 bg-ok/10 border border-ok/30 rounded-xl flex items-center gap-2.5 text-xs text-ok font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Configurações gerais salvas com sucesso!</span>
            </div>
          )}

          {/* Grid Clientes e Telas */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Valor Padrão por Cliente */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-ok" />
                <span>Por Cliente (R$)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-semibold text-fg-subtle">R$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={defaultPriceClient}
                  onChange={(e) => setDefaultPriceClient(parseFloat(e.target.value) || 0)}
                  className="w-full bg-raised border border-line rounded-xl pl-8 pr-3 py-2 text-sm text-fg font-mono focus:border-ok focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            {/* Telas Inclusas Padrão */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-brand" />
                <span>Telas no Crédito</span>
              </label>
              <select
                value={defaultScreensPerCredit}
                onChange={(e) => setDefaultScreensPerCredit(parseInt(e.target.value, 10) || 1)}
                className="w-full bg-raised border border-line rounded-xl px-3 py-2 text-sm text-fg font-mono focus:border-brand focus:outline-none transition-colors cursor-pointer"
              >
                <option value={1}>1 crédito = 1 tela (Padrão do Servidor)</option>
              </select>
            </div>

            {/* Valor Padrão por Tela Extra */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <Tv className="w-3.5 h-3.5 text-brand" />
                <span>Tela Extra (R$)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-semibold text-fg-subtle">R$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={defaultPriceScreen}
                  onChange={(e) => setDefaultPriceScreen(parseFloat(e.target.value) || 0)}
                  className="w-full bg-raised border border-line rounded-xl pl-8 pr-3 py-2 text-sm text-fg font-mono focus:border-brand focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>
          </div>

          {/* Tabela Progressiva Oficial TV FAST PRO (1 Crédito por Cliente) */}
          <div className="p-3.5 bg-panel border border-brand/30 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-ok" />
                <span>Tabela Progressiva Oficial • TV FAST PRO (1 Crédito por Cliente)</span>
              </label>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-ok/15 text-ok">Pacotes IPTV Inclusos</span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-raised border border-line">
                <div className="text-[10px] font-semibold text-fg-muted uppercase">1 a 10 Créditos</div>
                <div className="text-sm font-semibold font-mono text-fg mt-0.5">R$ 15,00 <span className="text-[10px] font-normal text-fg-muted">/cr</span></div>
              </div>
              <div className="p-2 rounded-lg bg-raised border border-brand/30">
                <div className="text-[10px] font-semibold text-brand uppercase">11 a 20 Créditos</div>
                <div className="text-sm font-semibold tabular-nums text-brand mt-0.5">R$ 13,00 <span className="text-[10px] font-normal text-fg-muted">/cr</span></div>
              </div>
              <div className="p-2 rounded-lg bg-raised border border-ok/30">
                <div className="text-[10px] font-semibold text-ok uppercase">21 a 50+ Créditos</div>
                <div className="text-sm font-semibold tabular-nums text-ok mt-0.5">R$ 12,00 <span className="text-[10px] font-normal text-fg-muted">/cr</span></div>
              </div>
            </div>
            <p className="text-[11px] text-fg-muted">
              Todos os <strong>bouquets e servidores do painel</strong> já estão embutidos no valor de <strong>1 crédito por cliente</strong> (R$ 0,00 adicional por app).
            </p>
          </div>

          {/* Dia de Vencimento Padrão */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-warn" />
              <span>Dia de Vencimento Padrão</span>
            </label>
            <input
              type="number"
              min="1"
              max="31"
              value={defaultDueDay}
              onChange={(e) => setDefaultDueDay(parseInt(e.target.value) || 10)}
              className="w-full bg-raised border border-line rounded-xl px-3 py-2 text-sm text-fg font-mono focus:border-warn focus:outline-none transition-colors"
            />
          </div>

          {/* Chave PIX Padrão do Sistema */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-fg flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              <span>Chave PIX Geral do Sistema</span>
            </label>
            <input
              type="text"
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              className="w-full bg-raised border border-line rounded-xl px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:border-brand focus:outline-none transition-colors"
              placeholder="Ex: financeiro@suaempresa.com ou celular/CNPJ"
            />
          </div>

          {/* Nome do Titular PIX */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-fg">
              Nome do Titular da Conta PIX (Opcional)
            </label>
            <input
              type="text"
              value={pixName}
              onChange={(e) => setPixName(e.target.value)}
              className="w-full bg-raised border border-line rounded-xl px-3 py-2 text-xs text-fg placeholder-fg-subtle focus:border-brand focus:outline-none transition-colors"
              placeholder="Ex: Painel Streaming Ltda"
            />
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-fg-muted hover:text-fg hover:bg-hover transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savedSuccess}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-brand hover:bg-brand-hover text-white transition-all shadow-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Salvar Padrões</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
