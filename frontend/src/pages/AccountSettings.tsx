import React, { useState, useEffect } from 'react';
import { useSigmaStore } from '../store/SigmaStore';
import { useBrandConfig } from '../config/appConfig';
import { apiService } from '../services/apiService';
import { ssmediaService } from '../services/ssmedia';
import { APP_CONFIG } from '../config/appConfig';
import { isPanelMaster } from '../utils/panelAuth';
import { normalizePhoneNumber, handlePhoneInputChange, handlePhoneInputPaste, handlePhoneInputBlur } from '../utils/phone';
import {
  User,
  Lock,
  MessageSquare,
  Globe,
  Save,
  CheckCircle2,
  DollarSign,
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  Wallet,
  Smartphone
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const AccountSettings: React.FC = () => {
  const { profile, updateProfile, isDemo } = useSigmaStore();
  const brand = useBrandConfig();
  const franchisePrimary = brand.primaryColor || APP_CONFIG.primaryColor || '#3b82f6';

  // Estados de dados pessoais
  const [name, setName] = useState(profile.name || '');
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Estados de alteração de senha
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Estados de PIX e templates
  const myUserKey = (profile?.username || '').toLowerCase();
  const [pixKey, setPixKey] = useState(() => localStorage.getItem(`sigma_pix_key_${myUserKey}`) || '');
  const [pixName, setPixName] = useState(() => localStorage.getItem(`sigma_pix_name_${myUserKey}`) || '');
  const [resellerTemplate, setResellerTemplate] = useState(() => {
    return localStorage.getItem('sigma_reseller_template') ||
      `Olá revenda,\n\n*AVISO DE RECARGA DE CRÉDITOS*\n\nSeu login: *${profile.username}*\nSaldo atual: *${profile.credits} créditos*\n\nEvite o bloqueio dos seus clientes mantendo seu saldo em dia.`;
  });
  const [savingPix, setSavingPix] = useState(false);
  const [pixSuccess, setPixSuccess] = useState(false);

  // Feedback de link copiado
  const [copiedLink, setCopiedLink] = useState(false);

  // Área do Cliente (plugin client-area): marca, PIX, planos e apps
  const [caBrand, setCaBrand] = useState('');
  const [caCity, setCaCity] = useState('SAO PAULO');
  const [caMp, setCaMp] = useState('');
  const [caP30, setCaP30] = useState('30.00');
  const [caP90, setCaP90] = useState('80.00');
  const [caCopied, setCaCopied] = useState(false);
  const [caApps, setCaApps] = useState<any[]>([]);
  const [appName, setAppName] = useState('');
  const [appPlat, setAppPlat] = useState('Android / TV Box');
  const [appCode, setAppCode] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [appDesc, setAppDesc] = useState('');
  const [appBusy, setAppBusy] = useState(false);

  const clientAreaLink = `${window.location.origin}/p/client-area`;

  const addCaApp = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!appName.trim()) return;
    setAppBusy(true);
    try {
      const created = await ssmediaService.request('/api/v1/p/client-area/apps', {
        method: 'POST',
        body: JSON.stringify({
          name: appName.trim(),
          platform: appPlat.trim(),
          downloader_code: appCode.trim(),
          download_url: appUrl.trim(),
          description: appDesc.trim(),
        }),
      });
      setCaApps((prev) => [...prev, created]);
      setAppName('');
      setAppCode('');
      setAppUrl('');
      setAppDesc('');
    } catch {
      // mantém o formulário preenchido para nova tentativa
    } finally {
      setAppBusy(false);
    }
  };

  const delCaApp = async (id: string) => {
    try {
      await ssmediaService.request(`/api/v1/p/client-area/apps/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setCaApps((prev) => prev.filter((x) => x.id !== id));
    } catch {
      // ignora: app continua listado
    }
  };

  // Sincroniza dados iniciais com o perfil atual
  useEffect(() => {
    if (profile) {
      if (profile.name) setName(profile.name);
      if (profile.whatsapp) setWhatsapp(profile.whatsapp);
    }
  }, [profile]);

  // Carrega dados frescos da conta via API ao abrir a tela
  useEffect(() => {
    let isMounted = true;
    apiService.getAccount().then((acc) => {
      if (isMounted && acc) {
        if (acc.name) setName(acc.name);
        if (acc.whatsapp) setWhatsapp(acc.whatsapp);
        updateProfile({
          name: acc.name || profile.name,
          whatsapp: acc.whatsapp || profile.whatsapp
        });
      }
    }).catch(() => {});
    ssmediaService.request<any[]>('/api/v1/p/client-area/apps').then((apps) => {
      if (isMounted && Array.isArray(apps)) setCaApps(apps);
    }).catch(() => {});
    ssmediaService.request<any>('/api/v1/p/client-area/my-config').then((c) => {
      if (!isMounted || !c) return;
      if (c.pix_key) setPixKey(c.pix_key);
      if (c.pix_name) setPixName(c.pix_name);
      if (c.pix_city) setCaCity(c.pix_city);
      if (c.brand_name) setCaBrand(c.brand_name);
      if (c.mp_access_token) setCaMp(c.mp_access_token);
      if (c.whatsapp && !whatsapp) setWhatsapp(c.whatsapp);
      if (Array.isArray(c.plans)) {
        if (c.plans[0]?.price_cents != null) setCaP30((Number(c.plans[0].price_cents) / 100).toFixed(2));
        if (c.plans[1]?.price_cents != null) setCaP90((Number(c.plans[1].price_cents) / 100).toFixed(2));
      }
    }).catch(() => {});
    return () => { isMounted = false; };
  }, []);

  const referralLink = `${window.location.origin}/p/client-area?ref=${encodeURIComponent(profile.username || 'revendedor')}`;

  const handleCopyReferral = () => {
    navigator.clipboard.writeText(referralLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // Salvar dados do perfil
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setSavingProfile(true);

    try {
      const cleanWa = normalizePhoneNumber(whatsapp);
      if (isDemo) {
        updateProfile({ name, whatsapp: cleanWa });
        setProfileSuccess('Dados do perfil salvos com sucesso (Modo Demonstração)!');
        setSavingProfile(false);
        setTimeout(() => setProfileSuccess(null), 4000);
        return;
      }

      const res = await apiService.updateAccount({
        name: name.trim(),
        whatsapp: cleanWa
      });

      if (res && res.success) {
        updateProfile({
          name: name.trim(),
          whatsapp: cleanWa
        });
        setProfileSuccess('Dados cadastrais atualizados com sucesso no servidor!');
      } else {
        setProfileError(res.message || 'Erro ao salvar alterações no servidor.');
      }
    } catch (err: any) {
      setProfileError(err.message || 'Falha na comunicação com o servidor.');
    } finally {
      setSavingProfile(false);
      setTimeout(() => setProfileSuccess(null), 4000);
    }
  };

  // Salvar alteração de senha
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!newPassword || newPassword.trim().length < 3) {
      setPasswordError('A nova senha deve ter no mínimo 3 caracteres.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('A confirmação da nova senha não confere.');
      return;
    }

    setSavingPassword(true);

    try {
      if (isDemo) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordSuccess('Senha alterada com sucesso (Modo Demonstração)!');
        setSavingPassword(false);
        setTimeout(() => setPasswordSuccess(null), 4000);
        return;
      }

      const res = await apiService.updateAccount({
        currentPassword: currentPassword.trim(),
        newPassword: newPassword.trim()
      });

      if (res && res.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordSuccess('Sua senha de acesso foi atualizada com sucesso!');
      } else {
        setPasswordError(res.message || 'Senha atual incorreta ou erro ao atualizar.');
      }
    } catch (err: any) {
      setPasswordError(err.message || 'Falha na comunicação com o servidor.');
    } finally {
      setSavingPassword(false);
      setTimeout(() => setPasswordSuccess(null), 4000);
    }
  };

  // Salvar preferências de PIX e modelos
  const handleSavePix = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPix(true);
    localStorage.setItem('sigma_reseller_template', resellerTemplate);
    if (myUserKey) {
      localStorage.setItem(`sigma_pix_key_${myUserKey}`, pixKey.trim());
      localStorage.setItem(`sigma_pix_name_${myUserKey}`, pixName.trim());
    }
    const planCents = (v: string, fallback: number) =>
      Math.max(100, Math.round((Number(String(v).replace(',', '.')) || fallback) * 100));
    try {
      await ssmediaService.request('/api/v1/p/client-area/my-config', {
        method: 'POST',
        body: JSON.stringify({
          brand_name: caBrand.trim() || name.trim(),
          whatsapp: normalizePhoneNumber(whatsapp),
          pix_key: pixKey.trim(),
          pix_name: pixName.trim(),
          pix_city: caCity.trim() || 'SAO PAULO',
          mp_access_token: caMp.trim(),
          plans: [
            { label: '1 Mês (30 dias)', days: 30, price_cents: planCents(caP30, 30) },
            { label: '3 Meses (90 dias)', days: 90, price_cents: planCents(caP90, 80) },
          ],
        }),
      });
    } catch {
      // plugin client-area ausente: mantém só o salvamento local
    }
    setSavingPix(false);
    setPixSuccess(true);
    setTimeout(() => setPixSuccess(false), 3000);
  };

  const isMaster = isPanelMaster(profile.username, profile);

  return (
    <div className="space-y-6 select-none max-w-7xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <User className="w-5 h-5" style={{ color: franchisePrimary }} />
            Minha Conta & Perfil
          </h1>
          <p className="text-xs text-[#9aa8bc] mt-1">
            Gerencie seus dados de acesso, nome público, alteração de senha e preferências de cobrança.
          </p>
        </div>

        {/* Status Pill */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className={`px-2.5 py-1 rounded-xl text-xs font-bold uppercase tracking-wider border ${
            isMaster
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
          }`}>
            {isMaster ? 'Master Geral' : 'Revendedor'}
          </span>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold font-mono">
            <Wallet className="w-3.5 h-3.5" />
            <span>
              {profile.unlimited_credits || profile.creditos_ilimitados || profile.credits === 'ilimitado'
                ? '∞ Ilimitado'
                : `${profile.credits ?? 0} cr`}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* COLUNA 1: DADOS DO PERFIL & INFORMAÇÕES */}
        <div className="lg:col-span-2 space-y-6">
          {/* Card: Dados Cadastrais */}
          <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#1a1f29] pb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#14181f] border border-[#262833]">
                  <User className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Dados Pessoais & Cadastrais</h2>
                  <p className="text-[11px] text-[#9aa8bc]">Informações exibidas para a sua rede e no painel</p>
                </div>
              </div>
            </div>

            {profileSuccess && (
              <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{profileSuccess}</span>
              </div>
            )}

            {profileError && (
              <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-400 flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Usuário (Fixo) */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Nome de Usuário (Login)
                  </label>
                  <input
                    type="text"
                    value={profile.username}
                    disabled
                    className="w-full bg-[#14181f] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-gray-300 font-mono font-bold cursor-not-allowed select-none opacity-80"
                  />
                  <span className="text-[10px] text-[#6b7a90] mt-1 block">O identificador de login é fixo no sistema.</span>
                </div>

                {/* Cargo */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Tipo de Acesso / Nível
                  </label>
                  <input
                    type="text"
                    value={isMaster ? 'Administrador Master' : 'Revendedor Oficial'}
                    disabled
                    className="w-full bg-[#14181f] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-amber-300 font-bold cursor-not-allowed select-none opacity-80"
                  />
                  <span className="text-[10px] text-[#6b7a90] mt-1 block">Hierarquia da sua conta no servidor.</span>
                </div>

                {/* Nome de Exibição (Editável) */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Nome de Exibição / Nome Completo
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Carlos Silva ou Minha Revenda"
                    className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all"
                  />
                </div>

                {/* WhatsApp de Contato (Editável) */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    WhatsApp Comercial / Contato
                  </label>
                  <input
                    type="text"
                    value={whatsapp}
                    onChange={(e) => handlePhoneInputChange(e, setWhatsapp)}
                    onPaste={(e) => handlePhoneInputPaste(e, setWhatsapp)}
                    onBlur={() => handlePhoneInputBlur(whatsapp, setWhatsapp)}
                    placeholder="Ex: (51) 99336-1718 ou 5551999998888"
                    className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] focus:outline-none transition-all font-mono"
                  />
                </div>
              </div>

              {/* Link de Assinatura Clientes */}
              <div className="pt-2 border-t border-[#1a1f29]">
                <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                  Seu Link de Cadastro / Assinatura de Clientes
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={referralLink}
                    className="w-full bg-[#14181f] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-[#3b82f6] font-mono select-all truncate"
                  />
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="px-4 py-2.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95"
                    style={{
                      backgroundColor: `${franchisePrimary}20`,
                      borderColor: `${franchisePrimary}50`,
                      color: franchisePrimary
                    }}
                    title="Copiar link de indicação"
                  >
                    {copiedLink ? <Check className="w-4 h-4 stroke-[3]" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedLink ? 'Copiado!' : 'Copiar'}</span>
                  </button>
                </div>
                <span className="text-[10px] text-[#6b7a90] mt-1 block">
                  Clientes que se cadastrarem através deste link serão vinculados à sua revenda.
                </span>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-md active:scale-95"
                  style={{ backgroundColor: franchisePrimary }}
                >
                  {savingProfile ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>Salvar Dados do Perfil</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Card: Alteração de Senha */}
          <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#1a1f29] pb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-amber-500/10 border border-amber-500/25">
                  <KeyRound className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Alterar Senha de Acesso</h2>
                  <p className="text-[11px] text-[#9aa8bc]">Mantenha sua conta protegida com uma senha forte</p>
                </div>
              </div>
            </div>

            {passwordSuccess && (
              <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{passwordSuccess}</span>
              </div>
            )}

            {passwordError && (
              <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 rounded-xl text-xs text-rose-400 flex items-center gap-2 animate-fade-in">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleSavePassword} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Senha Atual */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Senha Atual
                  </label>
                  <div className="relative">
                    <input
                      type={showCurrentPass ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Sua senha atual"
                      className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] focus:outline-none transition-all pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPass(!showCurrentPass)}
                      className="absolute right-3 top-2.5 text-[#6b7a90] hover:text-white transition-colors"
                      tabIndex={-1}
                    >
                      {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Nova Senha */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Nova Senha
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mínimo 3 caracteres"
                      className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] focus:outline-none transition-all pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(!showNewPass)}
                      className="absolute right-3 top-2.5 text-[#6b7a90] hover:text-white transition-colors"
                      tabIndex={-1}
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirmar Nova Senha */}
                <div>
                  <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
                    Confirmar Nova Senha
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a nova senha"
                    className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingPassword || !newPassword}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-md active:scale-95"
                >
                  {savingPassword ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Atualizando Senha...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Atualizar Senha de Acesso</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* COLUNA 2: TEMPLATES WHATSAPP, PIX & ATALHOS DE SEGURANÇA */}
        <div className="space-y-6">
          {/* Card: Configuração de PIX e Modelos */}
          <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#1a1f29] pb-3">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Recebimento PIX & Cobrança</h2>
            </div>

            {pixSuccess && (
              <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Preferências de PIX salvas!</span>
              </div>
            )}

            <form onSubmit={handleSavePix} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#9aa8bc] mb-1">
                  Chave PIX para Faturas
                </label>
                <input
                  type="text"
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Ex: CPF, CNPJ, E-mail ou Telefone"
                  className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#9aa8bc] mb-1">
                  Nome do Titular da Conta PIX
                </label>
                <input
                  type="text"
                  value={pixName}
                  onChange={(e) => setPixName(e.target.value)}
                  placeholder="Ex: João da Silva"
                  className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6]"
                />
              </div>

              <div className="pt-2 space-y-3.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#9aa8bc] mb-1">Nome da Marca (Área Cliente)</label>
                    <input type="text" value={caBrand} onChange={(e) => setCaBrand(e.target.value)} placeholder="Ex: Minha TV" className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9aa8bc] mb-1">Cidade PIX</label>
                    <input type="text" value={caCity} onChange={(e) => setCaCity(e.target.value)} placeholder="SAO PAULO" className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#9aa8bc] mb-1">Plano 30 dias (R$)</label>
                    <input type="number" step="0.01" min="1" value={caP30} onChange={(e) => setCaP30(e.target.value)} className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9aa8bc] mb-1">Plano 90 dias (R$)</label>
                    <input type="number" step="0.01" min="1" value={caP90} onChange={(e) => setCaP90(e.target.value)} className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#9aa8bc] mb-1">Access Token Mercado Pago (Opcional — PIX automático)</label>
                  <input type="password" value={caMp} onChange={(e) => setCaMp(e.target.value)} placeholder="APP_USR-... (deixe vazio para PIX manual)" className="w-full bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono" />
                </div>
                <div className="p-3 rounded-xl bg-[#0F1014] border border-[#243041] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-white">Link Único da Área do Cliente</div>
                    <div className="text-[11px] font-mono text-blue-400 truncate">{clientAreaLink}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(clientAreaLink);
                      setCaCopied(true);
                      setTimeout(() => setCaCopied(false), 2500);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#1e293b] text-xs font-semibold text-white shrink-0"
                  >
                    {caCopied ? 'Copiado!' : 'Copiar Link'}
                  </button>
                </div>
                <div>
                <label className="block text-xs font-medium text-[#9aa8bc] mb-1">
                  Modelo de Notificação WhatsApp
                </label>
                <textarea
                  rows={4}
                  value={resellerTemplate}
                  onChange={(e) => setResellerTemplate(e.target.value)}
                  className="w-full bg-[#0F1014] border border-[#243041] rounded-xl p-3 text-[11px] text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] font-mono leading-relaxed resize-none"
                />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPix}
                className="w-full py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-md active:scale-95"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Salvar Dados de Cobrança</span>
              </button>
            </form>
          </div>

          {/* Card: Central de Segurança & Sessões */}
          <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Segurança & Auditoria
            </h2>
            <p className="text-[11px] text-[#9aa8bc] leading-relaxed">
              Monitore os acessos simultâneos e gerencie as chaves de verificação em duas etapas (2FA).
            </p>

            <div className="space-y-2 pt-2">
              <Link
                to="/account-security"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#14181f] hover:bg-[#243041] border border-[#262833] text-xs font-semibold text-white flex items-center justify-between transition-all group"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                  Segurança da Conta & 2FA
                </span>
                <span className="text-[11px] text-[#9aa8bc] group-hover:translate-x-0.5 transition-transform">➔</span>
              </Link>

              <Link
                to="/active-sessions"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#14181f] hover:bg-[#243041] border border-[#262833] text-xs font-semibold text-white flex items-center justify-between transition-all group"
              >
                <span className="flex items-center gap-2">
                  <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                  Sessões Ativas & Conexões
                </span>
                <span className="text-[11px] text-[#9aa8bc] group-hover:translate-x-0.5 transition-transform">➔</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {isMaster && (
        <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">Apps da Área do Cliente (Apenas Admin)</h3>
            <p className="text-xs text-[#6b7a90]">
              Cadastre aqui os aplicativos que aparecerão para os clientes de todos os revendedores na Área do Cliente.
            </p>
          </div>
          <form onSubmit={addCaApp} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input required placeholder="Nome do App" value={appName} onChange={(e) => setAppName(e.target.value)} className="bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white" />
            <input placeholder="Plataforma (ex: Android)" value={appPlat} onChange={(e) => setAppPlat(e.target.value)} className="bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white" />
            <input placeholder="Código Downloader" value={appCode} onChange={(e) => setAppCode(e.target.value)} className="bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white font-mono" />
            <input placeholder="Link de Download (URL)" value={appUrl} onChange={(e) => setAppUrl(e.target.value)} className="bg-[#0F1014] border border-[#243041] rounded-xl px-3 py-2 text-xs text-white" />
            <button type="submit" disabled={appBusy} className="px-3 py-2 rounded-xl bg-[#3b82f6] text-xs font-bold text-white disabled:opacity-50">
              {appBusy ? 'Salvando...' : '+ Adicionar App'}
            </button>
          </form>
          {caApps.length > 0 && (
            <div className="divide-y divide-[#1a1f29]">
              {caApps.map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-white">{a.name}</span>{' '}
                    <span className="text-[#6b7a90]">{`(${a.platform})`}</span>
                    {a.downloader_code && <span className="ml-2 font-mono text-emerald-400">Cód: {a.downloader_code}</span>}
                  </div>
                  <button type="button" onClick={() => delCaApp(a.id)} className="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-400 text-[11px]">
                    Remover
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
