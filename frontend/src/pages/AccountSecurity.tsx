import React from 'react';
import { ShieldCheck, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSigmaStore } from '../store/SigmaStore';
import { ssmediaService } from '../services/ssmedia';

export const AccountSecurity: React.FC = () => {
  const { profile, logout } = useSigmaStore();
  const navigate = useNavigate();

  return (
    <div className="max-w-2xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Segurança & Sessão SSMedia</h1>
          <p className="text-xs text-[#6b7280]">Autenticação gerenciada diretamente pelo SDK window.SSMedia.</p>
        </div>
      </div>

      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-3 text-xs">
        <div className="flex items-center justify-between py-2 border-b border-[#1E202B]">
          <span className="flex items-center gap-2 text-[#92929F]">
            <KeyRound className="w-4 h-4 text-[#009EF7]" />
            Token de Sessão Ativo
          </span>
          <span className="font-bold text-emerald-400">
            {ssmediaService.hasToken() ? 'Conectado' : 'Desconectado'}
          </span>
        </div>
        <div className="flex items-center justify-between py-2">
          <span className="text-[#92929F]">Usuário Autenticado</span>
          <span className="font-mono text-white">{profile?.email || profile?.username}</span>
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
          Encerrar Sessão Agora
        </button>
      </div>
    </div>
  );
};
