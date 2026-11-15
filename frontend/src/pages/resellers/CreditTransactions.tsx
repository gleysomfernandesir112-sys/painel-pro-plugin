import React from 'react';
import { Coins, Package, Wallet } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const CreditTransactions: React.FC = () => {
  const { profile, wallets, packages, hasUnlimitedCredits } = useSigmaStore();

  return (
    <div className="space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
          <Coins className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Carteiras & Tabela de Créditos</h1>
          <p className="text-xs text-[#6b7280]">Saldo atual e custo em créditos dos pacotes SSMedia.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            Sua Carteira
          </h2>
          <div className="p-4 rounded-xl bg-[#161822] border border-[#232634]">
            <div className="text-xs text-[#6b7280]">Saldo Disponível</div>
            <div className="text-2xl font-bold text-emerald-400 mt-1">
              {hasUnlimitedCredits ? 'Ilimitado (Admin)' : `${Number(profile?.creditos ?? 0).toFixed(2)} créditos`}
            </div>
          </div>

          {wallets.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-semibold text-white">Carteiras Visíveis ({wallets.length})</div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
                {wallets.map((w, idx) => (
                  <div
                    key={w.id || idx}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[#161822] border border-[#232634]"
                  >
                    <span className="font-mono text-[#9aa8bc] truncate">{w.owner_user_id}</span>
                    <span className="font-bold text-amber-400">
                      {(Number(w.balance_cents || 0) / 100).toFixed(2)} créd.
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-[#009EF7]" />
            Custo por Pacote
          </h2>
          <div className="space-y-2 text-xs">
            {packages.length === 0 ? (
              <div className="text-[#6b7280]">Nenhum pacote encontrado.</div>
            ) : (
              packages.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#161822] border border-[#232634]"
                >
                  <div>
                    <div className="font-semibold text-white">{p.name}</div>
                    <div className="text-[11px] text-[#6b7280]">Duração: {p.default_duration_days} dias</div>
                  </div>
                  <span className="font-bold text-[#009EF7]">
                    {(p.credit_cost_cents / 100).toFixed(2)} créd.
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
