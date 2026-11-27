import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';
import { ResellerPassStore } from '../../utils/auth';
import { normalizePhoneNumber, handlePhoneInputChange, handlePhoneInputPaste, handlePhoneInputBlur } from '../../utils/phone';
import {
  ArrowLeft,
  Users,
  Eye,
  EyeOff,
  Coins,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  MessageCircle,
  ExternalLink,
  ShieldCheck,
  Loader2,
  Sparkles
} from 'lucide-react';

const QUICK_CREDIT_OPTIONS = [10, 25, 50, 100, 200];

export const ResellersAdd: React.FC = () => {
  const { profile, addReseller, refreshLiveData } = useSigmaStore();
  const navigate = useNavigate();

  // Form Fields
  const [loginUsuario, setLoginUsuario] = useState('');
  const [senhaUsuario, setSenhaUsuario] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nomeUsuario, setNomeUsuario] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [creditos, setCreditos] = useState<number>(10);
  const [notas, setNotas] = useState('');
  const [billingMode, setBillingMode] = useState<'prepaid' | 'postpaid'>('prepaid');
  const [postpaidPrice, setPostpaidPrice] = useState('10.00');
  const [postpaidScreens, setPostpaidScreens] = useState<1 | 2>(1);

  // States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdSuccess, setCreatedSuccess] = useState<any | null>(null);
  const [copiedAccess, setCopiedAccess] = useState(false);
  const [copiedInstructions, setCopiedInstructions] = useState(false);

  const generateRandomUser = () => {
    const rand = Math.floor(1000 + Math.random() * 9000);
    setLoginUsuario(`revenda${rand}`);
  };

  const generateRandomPass = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    let pass = '';
    for (let i = 0; i < 8; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setSenhaUsuario(pass);
  };

  useEffect(() => {
    generateRandomUser();
    generateRandomPass();
  }, []);

  const isUnlimited =
    profile.unlimited_credits ||
    profile.creditos_ilimitados ||
    profile.credits === 'ilimitado' ||
    profile.role === 'master' ||
    profile.role === 'admin';

  const userCreditsNum = Number(profile.credits) || 0;
  const remainingCredits = isUnlimited ? 'Ilimitado' : Math.max(0, userCreditsNum - creditos);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = loginUsuario.trim();
    const cleanPass = senhaUsuario.trim();

    if (cleanUser.length < 3) {
      setError('O login da revenda deve ter no mínimo 3 caracteres.');
      return;
    }
    if (/\s/.test(cleanUser)) {
      setError('O login não pode conter espaços.');
      return;
    }
    if (cleanPass.length < 6) {
      setError('A senha de acesso deve ter no mínimo 6 caracteres.');
      return;
    }
    if (creditos < 0) {
      setError('A quantidade de créditos não pode ser negativa.');
      return;
    }
    if (billingMode !== 'postpaid' && !isUnlimited && creditos > userCreditsNum) {
      setError(`Saldo insuficiente para transferir ${creditos} créditos (você possui ${userCreditsNum} créditos).`);
      return;
    }

    setLoading(true);

    try {
      const cleanWhatsapp = normalizePhoneNumber(whatsapp);
      const postpaidCents = Math.round((Number(String(postpaidPrice).replace(',', '.')) || 0) * 100);
      const res = await addReseller({
        username: cleanUser,
        password: cleanPass,
        name: nomeUsuario.trim() || cleanUser,
        credits: billingMode === 'postpaid' ? 0 : creditos,
        billing_mode: billingMode,
        postpaid_price_per_screen_cents: postpaidCents,
        billing_screens_included: postpaidScreens === 2 ? 2 : 1,
        whatsapp: cleanWhatsapp,
        notes: notas.trim() || (billingMode === 'postpaid' ? 'Revenda Pós-paga (Mensalista)' : 'Revenda Exclusiva por Créditos')
      });

      if (!res.success) {
        throw new Error(res.message);
      }

      await ResellerPassStore.set(cleanUser, cleanPass);

      setCreatedSuccess({
        username: cleanUser,
        password: cleanPass,
        name: nomeUsuario.trim() || cleanUser,
        credits: creditos,
        whatsapp: cleanWhatsapp
      });

      await refreshLiveData();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.message || 'Erro ao criar revendedor.');
    } finally {
      setLoading(false);
    }
  };

  const copyAccessToClipboard = () => {
    const text = `*DADOS DE ACESSO DA REVENDA:*\nPainel: https://painel-pro.tv-fast.com\nUsuário: ${createdSuccess?.username}\nSenha: ${createdSuccess?.password}\nSaldo Inicial: ${createdSuccess?.credits} créditos`;
    navigator.clipboard?.writeText(text);
    setCopiedAccess(true);
    setTimeout(() => setCopiedAccess(false), 2500);
  };

  const copyInstructionsToClipboard = () => {
    const text = `Olá, ${createdSuccess?.name || 'Parceiro'}! Seu acesso de revendedor foi criado com sucesso.\n\n🌐 *Painel PRO:* https://painel-pro.tv-fast.com\n👤 *Usuário:* ${createdSuccess?.username}\n🔑 *Senha:* ${createdSuccess?.password}\n🪙 *Saldo Inicial:* ${createdSuccess?.credits} créditos\n\n📌 *Regras de Consumo do Painel:*\n• Testes / Criação de cliente: 0 créditos (Gratuito)\n• Renovação com App Smart TV (IPTV): 1 crédito / mês\n• Renovação Somente IPTV: 1 crédito / mês (conforme pacote)\n• Limite de telas: 1 tela por cliente\n\nBoas vendas! Qualquer dúvida, estamos à disposição.`;
    navigator.clipboard?.writeText(text);
    setCopiedInstructions(true);
    setTimeout(() => setCopiedInstructions(false), 2500);
  };

  const openWhatsApp = () => {
    const wa = normalizePhoneNumber(createdSuccess?.whatsapp);
    const text = encodeURIComponent(
      `Olá, ${createdSuccess?.name || 'Parceiro'}! Seu acesso de revendedor foi liberado.\n\n🌐 *Painel:* https://painel-pro.tv-fast.com\n👤 *Usuário:* ${createdSuccess?.username}\n🔑 *Senha:* ${createdSuccess?.password}\n🪙 *Saldo:* ${createdSuccess?.credits} créditos\n\nBoas vendas!`
    );
    if (wa) {
      window.open(`https://wa.me/${wa}?text=${text}`, '_blank');
    } else {
      window.open(`https://wa.me/?text=${text}`, '_blank');
    }
  };

  const resetForm = () => {
    generateRandomUser();
    generateRandomPass();
    setNomeUsuario('');
    setWhatsapp('');
    setCreditos(10);
    setNotas('');
    setCreatedSuccess(null);
    setCopiedAccess(false);
    setCopiedInstructions(false);
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="w-full max-w-[1180px] mx-auto text-[#e8edf5]">
      {/* Page Header */}
      <div className="flex flex-col mb-5">
        <Link
          to="/resellers"
          className="inline-flex items-center gap-1.5 text-xs text-[#9aa8bc] hover:text-[#e8edf5] mb-2 transition-colors w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Lista de Revendas</span>
        </Link>
        <h2 className="text-xl font-semibold tracking-tight text-[#e8edf5]">Cadastrar Revendedor</h2>
        <p className="text-xs sm:text-sm text-[#9aa8bc] mt-1">
          Crie a conta de acesso da revenda. Revendedores operam exclusivamente com créditos pré-pagos.
        </p>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-lg bg-red-950/40 border border-red-800/60 text-red-200 text-xs sm:text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* FORM VIEW */}
      {!createdSuccess ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {/* 1. Acesso da Revenda */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#9aa8bc] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#1a1f29] border border-[#243041] grid place-items-center text-[11px] text-[#6b7a90] font-mono">
                  1
                </span>
                <span>Acesso da Revenda</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">
                    Usuário / Login <span className="text-red-400">*</span>
                  </label>
                  <div className="flex items-center gap-1.5 bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-1.5 focus-within:border-[#3b82f6] focus-within:ring-2 focus-within:ring-[#3b82f6]/20 transition-all">
                    <input
                      type="text"
                      value={loginUsuario}
                      onChange={(e) => setLoginUsuario(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                      placeholder="revenda1001"
                      required
                      autoComplete="off"
                      className="flex-1 bg-transparent border-none outline-hidden text-sm text-[#e8edf5] placeholder-[#6b7a90]"
                    />
                    <button
                      type="button"
                      onClick={generateRandomUser}
                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[#9aa8bc] hover:bg-[#1a1f29] hover:text-[#e8edf5] transition-colors whitespace-nowrap"
                    >
                      Gerar
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">
                    Senha de Acesso <span className="text-red-400">*</span>
                  </label>
                  <div className="flex items-center gap-1.5 bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-1.5 focus-within:border-[#3b82f6] focus-within:ring-2 focus-within:ring-[#3b82f6]/20 transition-all">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={senhaUsuario}
                      onChange={(e) => setSenhaUsuario(e.target.value)}
                      placeholder="senha"
                      required
                      autoComplete="off"
                      className="flex-1 bg-transparent border-none outline-hidden text-sm text-[#e8edf5] placeholder-[#6b7a90]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="text-[#9aa8bc] hover:text-[#e8edf5] p-1"
                      title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={generateRandomPass}
                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[#9aa8bc] hover:bg-[#1a1f29] hover:text-[#e8edf5] transition-colors whitespace-nowrap"
                    >
                      Gerar
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Modalidade de Cobrança */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#9aa8bc] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#1a1f29] border border-[#243041] grid place-items-center text-[11px] text-[#6b7a90] font-mono">
                  ★
                </span>
                <span>Modalidade de Cobrança</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Tipo de Revenda</label>
                  <select
                    value={billingMode}
                    onChange={(ev) => setBillingMode(ev.target.value === 'postpaid' ? 'postpaid' : 'prepaid')}
                    className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] outline-hidden focus:border-[#3b82f6]"
                  >
                    <option value="prepaid">Pré-pago (Créditos)</option>
                    <option value="postpaid">Pós-pago (Mensalista por tela)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Valor Cobrado (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={postpaidPrice}
                    onChange={(ev) => setPostpaidPrice(ev.target.value)}
                    placeholder="10.00"
                    className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] font-mono outline-hidden focus:border-[#3b82f6]"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Regra por Telas</label>
                  <select
                    value={String(postpaidScreens)}
                    onChange={(ev) => setPostpaidScreens(Number(ev.target.value) === 2 ? 2 : 1)}
                    className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] outline-hidden focus:border-[#3b82f6]"
                  >
                    <option value="1">Valor por 1 tela</option>
                    <option value="2">Valor por até 2 telas</option>
                  </select>
                </div>
              </div>
            </section>

            {/* 2. Identificação & Contato */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#9aa8bc] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#1a1f29] border border-[#243041] grid place-items-center text-[11px] text-[#6b7a90] font-mono">
                  2
                </span>
                <span>Identificação & Contato</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Nome / Responsável</label>
                  <input
                    type="text"
                    value={nomeUsuario}
                    onChange={(e) => setNomeUsuario(e.target.value)}
                    placeholder="Ex: Revenda Silva"
                    className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] placeholder-[#6b7a90] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">WhatsApp (com DDD)</label>
                  <input
                    type="text"
                    value={whatsapp}
                    onChange={(e) => handlePhoneInputChange(e, setWhatsapp)}
                    onPaste={(e) => handlePhoneInputPaste(e, setWhatsapp)}
                    onBlur={() => handlePhoneInputBlur(whatsapp, setWhatsapp)}
                    placeholder="55 11 99999-0000"
                    className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] placeholder-[#6b7a90] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mt-3">
                <label className="text-xs font-medium text-[#9aa8bc]">Observações Internas (Opcional)</label>
                <input
                  type="text"
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Anotações sobre a revenda"
                  className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] placeholder-[#6b7a90] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                />
              </div>
            </section>

            {/* 3. Saldo Inicial de Créditos (Principal) */}
            <section className="bg-gradient-to-b from-[#3b82f6]/10 via-[#14181f] to-[#14181f] border border-[#3b82f6]/35 rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#93c5fd] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#3b82f6]/15 border border-[#3b82f6]/35 grid place-items-center text-[11px] text-[#93c5fd] font-mono">
                  3
                </span>
                <span>Saldo Inicial de Créditos (Pré-pago)</span>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-medium text-[#9aa8bc]">Créditos a Transferir</label>
                  <span className="text-[11px] text-[#9aa8bc]">
                    Seu saldo atual:{' '}
                    <strong className="text-[#e8edf5] font-semibold">
                      {isUnlimited ? '∞ Ilimitado' : `${userCreditsNum} créditos`}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min="0"
                      value={creditos}
                      onChange={(e) => setCreditos(Math.max(0, parseInt(e.target.value, 10) || 0))}
                      className="w-full bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-sm text-[#e8edf5] font-mono font-semibold outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                    />
                  </div>
                </div>

                {/* Quick Credit Chips */}
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {QUICK_CREDIT_OPTIONS.map((val) => {
                    const isSelected = creditos === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCreditos(val)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                          isSelected
                            ? 'bg-[#3b82f6] border-[#3b82f6] text-white shadow-xs'
                            : 'bg-[#0b0d10] border-[#243041] text-[#9aa8bc] hover:border-[#324155] hover:text-[#e8edf5]'
                        }`}
                      >
                        +{val} cr
                      </button>
                    );
                  })}
                </div>

                {/* Notice Box: Modelo Exclusivo de Créditos */}
                <div className="mt-3.5 p-3 rounded-lg bg-[#0b0d10] border border-[#243041] flex flex-col gap-1.5 text-xs text-[#9aa8bc] leading-relaxed">
                  <div className="flex items-center gap-1.5 text-[#93c5fd] font-semibold text-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Modelo Exclusivo de Créditos (Sem Mensalidades)</span>
                  </div>
                  <p>
                    Este revendedor operará <strong>exclusivamente via saldo de créditos</strong>. Não há cobrança mensal ou pós-paga: as ativações e renovações dos clientes debitam diretamente dos créditos da revenda.
                  </p>
                  <div className="pt-1 text-[11px] text-[#6b7a90] border-t border-[#243041]/60 flex flex-col sm:flex-row sm:gap-4 gap-1">
                    <span></span>
                    <span>• Somente IPTV (M3U): <strong>1 crédito / mês (conforme pacote)</strong></span>
                  </div>
                </div>
              </div>
            </section>
          </form>

          {/* Sticky Summary Column */}
          <aside className="sticky top-20 bg-[#14181f] border border-[#243041] rounded-[10px] p-4 flex flex-col">
            <h3 className="text-xs font-semibold text-[#9aa8bc] uppercase tracking-wider mb-3.5">
              Resumo
            </h3>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Revenda</span>
              <span className="font-mono font-medium text-[#e8edf5] text-right truncate max-w-[150px]">
                {loginUsuario || '—'}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Modelo</span>
              <span className="font-medium text-[#93c5fd] text-right">
                100% Créditos
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Créditos Iniciais</span>
              <span className="font-semibold text-[#22c55e] text-right">
                {creditos} créditos
              </span>
            </div>

            <div className="flex justify-between items-center py-2 text-xs">
              <span className="text-[#9aa8bc]">Seu Saldo Restante</span>
              <span className="font-medium text-[#e8edf5] text-right">
                {isUnlimited ? '∞ Ilimitado' : `${remainingCredits} cr`}
              </span>
            </div>

            <div className="mt-3 p-2.5 rounded-lg bg-[#0b0d10] border border-[#243041] text-[11px] text-[#9aa8bc] leading-relaxed">
              O saldo transferido será creditado na conta da revenda assim que ela for criada.
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading || (!isUnlimited && creditos > userCreditsNum)}
              className="w-full mt-3.5 py-2.5 px-4 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Cadastrando revenda...</span>
                </>
              ) : (
                <span>Cadastrar Revendedor</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/resellers')}
              className="w-full mt-2 py-2 px-4 rounded-lg border border-[#243041] hover:border-[#324155] text-[#9aa8bc] hover:text-[#e8edf5] text-xs font-medium transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </aside>
        </div>
      ) : (
        /* SUCCESS VIEW */
        <div className="w-full max-w-[840px] flex flex-col gap-5">
          <div className="flex flex-col items-start">
            <div className="w-10 h-10 rounded-[10px] bg-[#22c55e]/15 border border-[#22c55e]/30 grid place-items-center text-[#22c55e] text-lg font-bold mb-3">
              ✓
            </div>
            <h2 className="text-xl font-semibold text-[#e8edf5]">Revenda cadastrada com sucesso</h2>
            <p className="text-xs sm:text-sm text-[#9aa8bc] mt-1">
              Acesso gerado. Envie os dados de login e as instruções de operação por créditos para o revendedor.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Card 1: Credenciais */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#9aa8bc] uppercase tracking-wider mb-2.5">
                  Dados de Acesso
                </div>
                <div className="bg-[#0b0d10] border border-[#243041] rounded-lg p-3 flex flex-col gap-2">
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Painel</span>
                    <code className="font-mono text-xs text-[#93c5fd]">painel-pro.tv-fast.com</code>
                  </div>
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Usuário</span>
                    <code className="font-mono text-xs text-[#e8edf5] font-semibold">{createdSuccess.username}</code>
                  </div>
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Senha</span>
                    <code className="font-mono text-xs text-[#e8edf5] font-semibold">{createdSuccess.password}</code>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[#9aa8bc]">Saldo Inicial</span>
                    <code className="font-mono text-xs text-[#22c55e] font-bold">{createdSuccess.credits} créditos</code>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={copyAccessToClipboard}
                  className="px-3.5 py-2 rounded-lg border border-[#243041] hover:border-[#324155] text-xs font-medium text-[#e8edf5] hover:bg-[#1a1f29] transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedAccess ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                      <span className="text-[#22c55e]">Acesso copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#9aa8bc]" />
                      <span>Copiar dados de acesso</span>
                    </>
                  )}
                </button>
              </div>
            </section>

            {/* Card 2: Instruções & WhatsApp */}
            <section className="bg-gradient-to-b from-[#3b82f6]/10 to-[#14181f] border border-[#3b82f6]/35 rounded-[10px] p-4 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#93c5fd] uppercase tracking-wider mb-2.5">
                  Operação Exclusiva por Créditos
                </div>
                <div className="bg-[#0b0d10] border border-[#243041] rounded-lg p-3 text-xs text-[#9aa8bc] leading-relaxed flex flex-col gap-1.5">
                  <div>
                    A revenda <strong className="text-[#e8edf5] font-medium">{createdSuccess.username}</strong> já pode acessar o painel e iniciar os testes e ativações de clientes.
                  </div>
                  <div className="pt-1 border-t border-[#243041]/60 text-[11px] flex flex-col gap-1">
                    <span>• Testes de clientes: <strong>0 créditos</strong></span>
                    <span>• Renovação com App Smart TV: <strong>1 crédito/mês</strong></span>
                    <span>• Renovação Somente IPTV: <strong>1 crédito/mês (conforme pacote)</strong></span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={copyInstructionsToClipboard}
                  className="px-3.5 py-2 rounded-lg border border-[#243041] hover:border-[#324155] text-xs font-medium text-[#e8edf5] hover:bg-[#1a1f29] transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedInstructions ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#22c55e]" />
                      <span className="text-[#22c55e]">Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#9aa8bc]" />
                      <span>Copiar mensagem completa</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openWhatsApp}
                  className="px-3.5 py-2 rounded-lg bg-[#22c55e] hover:bg-[#16a34a] text-white text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
              </div>
            </section>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="py-2.5 px-4 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Cadastrar outro revendedor
            </button>
            <button
              type="button"
              onClick={() => navigate('/resellers')}
              className="py-2.5 px-4 rounded-lg border border-[#243041] hover:border-[#324155] text-[#9aa8bc] hover:text-[#e8edf5] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              Voltar à lista de revendas
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
