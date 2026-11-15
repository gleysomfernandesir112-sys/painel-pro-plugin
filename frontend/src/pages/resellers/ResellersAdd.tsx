import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, ArrowLeft, RefreshCw, CheckCircle2, Wallet } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { extractErrorMessage } from '../../utils/errors';

export const ResellersAdd: React.FC = () => {
  const { createReseller, profile } = useSigmaStore();
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [initialCredits, setInitialCredits] = useState('0');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isUnlimited = profile?.unlimited_credits || profile?.creditos_ilimitados || profile?.credits === 'ilimitado' || profile?.role === 'admin';
  const myCredits = profile?.credits ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    const creditsNum = Math.max(0, Number(initialCredits) || 0);

    const res = await createReseller({
      email: email.trim(),
      display_name: displayName.trim(),
      password,
      initial_credits: creditsNum,
    });

    setLoading(false);
    if (res.success) {
      setSuccessMsg(`Revendedor "${displayName.trim() || email.trim()}" criado com sucesso!`);
      setEmail('');
      setDisplayName('');
      setPassword('');
      setInitialCredits('0');
    } else {
      setError(extractErrorMessage(res.message, 'Erro ao criar revendedor.'));
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      <div className="flex items-center justify-between bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Criar Revendedor</h1>
            <p className="text-xs text-[#6b7280]">Adicione um revendedor com saldo inicial de créditos.</p>
          </div>
        </div>
        <Link
          to="/resellers"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs font-semibold text-white hover:border-[#334155]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Voltar
        </Link>
      </div>

      <form onSubmit={handleSubmit} className="bg-[#111319] border border-[#1E202B] rounded-2xl p-6 space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-[#F1416C]/10 border border-[#F1416C]/30 text-xs text-[#F1416C]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {successMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Usuário / E-mail</label>
          <input
            type="text"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Ex: alyson"
            className="w-full px-4 py-2.5 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white focus:outline-none focus:border-[#009EF7]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Nome de Exibição</label>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Ex: Alyson"
            className="w-full px-4 py-2.5 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white focus:outline-none focus:border-[#009EF7]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Senha</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white focus:outline-none focus:border-[#009EF7]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-semibold text-[#92929F]">Créditos Iniciais</label>
              <span className="text-[10px] text-[#6b7280]">
                {isUnlimited ? '∞ Saldo Ilimitado' : `Disponível: ${myCredits} cr`}
              </span>
            </div>
            <input
              type="number"
              min="0"
              step="1"
              value={initialCredits}
              onChange={(e) => setInitialCredits(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white focus:outline-none focus:border-[#009EF7]"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
          >
            {loading && <RefreshCw className="w-4 h-4 animate-spin" />}
            Criar Revendedor
          </button>
        </div>
      </form>
    </div>
  );
};
