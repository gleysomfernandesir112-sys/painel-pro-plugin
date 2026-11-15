import React from 'react';
import { User, Shield, Wallet, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSigmaStore } from '../store/SigmaStore';

export const AccountSettings: React.FC = () => {
  const { profile, hasUnlimitedCredits, logout } = useSigmaStore();
  const navigate = useNavigate();

  const creditsLabel = hasUnlimitedCredits
    ? 'Ilimitado (Admin)'
    : `${Number(profile?.creditos ?? 0).toFixed(2)} créditos`;

  return (
    <div className="max-w-2xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
          <User className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white">{profile?.name || 'Minha Conta'}</h1>
          <p className="text-xs text-[#6b7280]">{profile?.email}</p>
        </div>
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-[#1E202B]">
          <span className="flex items-center gap-2 text-[#92929F]">
            <Wallet className="w-4 h-4 text-emerald-400" />
            Saldo da Carteira
          </span>
          <span className="font-bold text-emerald-400">{creditsLabel}</span>
        </div>

        <div className="flex items-center justify-between py-2 border-b border-[#1E202B]">
          <span className="flex items-center gap-2 text-[#92929F]">
            <Shield className="w-4 h-4 text-[#009EF7]" />
            Perfil
          </span>
          <span className="font-bold text-white uppercase">{profile?.role || 'reseller'}</span>
        </div>

        <div>
          <div className="text-[#92929F] mb-2">Permissões ativas (SSMedia):</div>
          <div className="flex flex-wrap gap-1.5">
            {(profile?.permissions || []).length === 0 ? (
              <span className="text-[#6b7280]">Permissões padrão de revenda</span>
            ) : (
              (profile?.permissions || []).map((perm) => (
                <span
                  key={perm}
                  className="px-2 py-0.5 rounded-lg bg-[#161822] border border-[#232634] font-mono text-[11px] text-white"
                >
                  {perm}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          onClick={() => {
            logout();
            navigate('/login');
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F1416C]/15 border border-[#F1416C]/30 text-xs font-semibold text-[#F1416C] hover:bg-[#F1416C]/25"
        >
          <LogOut className="w-4 h-4" />
          Encerrar Sessão
        </button>
      </div>
    </div>
  );
};
