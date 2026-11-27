import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';
import { PlaylistModal } from '../../components/modals/PlaylistModal';
import { Customer } from '../../types';
import { normalizePhoneNumber, handlePhoneInputChange, handlePhoneInputPaste, handlePhoneInputBlur } from '../../utils/phone';
import { extractErrorMessage } from '../../utils/errors';
import { APP_CONFIG } from '../../config/appConfig';
import { getResolvedDnsBaseUrl } from '../../utils/dns';
import { isPanelMaster } from '../../utils/panelAuth';
import {
  ArrowLeft,
  AlertCircle,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  Tv2
} from 'lucide-react';

const DURATION_OPTIONS = [
  { id: '4h', label: '4 horas', hours: 4, days: 0, isTrial: true },
  { id: '6h', label: '6 horas', hours: 6, days: 0, isTrial: true },
  { id: '24h', label: '24 horas', hours: 24, days: 0, isTrial: true },
  { id: '7d', label: '7 dias', hours: 168, days: 7, isTrial: true },
  { id: '30d', label: '30 dias (Mensal)', hours: 720, days: 30, isTrial: false },
  { id: '90d', label: '90 dias (Trimestral)', hours: 2160, days: 90, isTrial: false },
  { id: '180d', label: '6 Meses (180 dias)', hours: 4320, days: 180, isTrial: false },
  { id: '365d', label: '1 Ano (365 dias)', hours: 8760, days: 365, isTrial: false },
];

export const CustomersAdd: React.FC = () => {
  const { profile, packages, servers, bouquets, createCustomer, refreshLiveData } = useSigmaStore();
  const navigate = useNavigate();

  // View state: 'create' | 'success'
  const [view, setView] = useState<'create' | 'success'>('create');

  // Step 1: Acesso
  const [loginUsuario, setLoginUsuario] = useState('');
  const [senhaUsuario, setSenhaUsuario] = useState('');

  const isMaster = isPanelMaster(profile?.username, profile);
  const maxAllowedScreens = isMaster ? 9999 : 5;

  // Step 2: Teste, Telas e Pacote
  const [selectedDurationId, setSelectedDurationId] = useState<string>('4h');
  const [screensCount, setScreensCount] = useState<number>(1);
  const [packageId, setPackageId] = useState<string>('');
  const [serverId, setServerId] = useState<string>('');
  const [bouquetId, setBouquetId] = useState<string>('');

  // Step 3: Dados do Cliente (Opcional - Accordion)
  const [extrasOpen, setExtrasOpen] = useState<boolean>(true);
  const [nomeUsuario, setNomeUsuario] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [notas, setNotas] = useState('');

  // General States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdCustomer, setCreatedCustomer] = useState<Customer | null>(null);
  const [copiedAccess, setCopiedAccess] = useState(false);
  const [copiedInstructions, setCopiedInstructions] = useState(false);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);

  const generateRandomUser = () => {
    const num = Math.floor(1000 + Math.random() * 9000);
    setLoginUsuario(`cliente${num}`);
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

  useEffect(() => {
    if (packages.length > 0 && !packageId) {
      setPackageId(packages[0].id);
    }
  }, [packages, packageId]);

  useEffect(() => {
    if (servers.length > 0 && !serverId) {
      setServerId(servers[0].id);
    }
  }, [servers, serverId]);

  useEffect(() => {
    if (bouquets.length > 0 && !bouquetId) {
      setBouquetId(bouquets[0].id);
    }
  }, [bouquets, bouquetId]);

  const selectedDuration = DURATION_OPTIONS.find((d) => d.id === selectedDurationId) || DURATION_OPTIONS[0];
  const selectedPackage = packages.find((p) => p.id === packageId);
  const selectedPackageName = selectedPackage ? selectedPackage.name : 'Grade Completa PRO';
  const selectedServer = servers.find((s) => s.id === serverId);
  const selectedServerName = selectedServer ? selectedServer.name : 'Servidor Padrão';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUsuario.trim() || !senhaUsuario.trim()) {
      setError('Preencha o usuário e a senha.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const normalizedWa = normalizePhoneNumber(whatsapp);
      const res = await createCustomer({
        customer_name: (nomeUsuario.trim() || loginUsuario.trim()),
        username: loginUsuario.trim(),
        password: senhaUsuario.trim(),
        secret: senhaUsuario.trim(),
        package_id: packageId?.trim() || undefined,
        server_id: serverId?.trim() || undefined,
        bouquet_id: bouquetId?.trim() || undefined,
        whatsapp: normalizedWa || undefined,
        customer_phone: normalizedWa || undefined,
        notes: notas.trim() || undefined,
        duration_days: selectedDuration.days > 0 ? selectedDuration.days : undefined,
        duration_hours: selectedDuration.hours > 0 && selectedDuration.days === 0 ? selectedDuration.hours : undefined,
        hours: selectedDuration.hours,
        is_trial: selectedDuration.isTrial,
        max_connections: Math.min(maxAllowedScreens, Math.max(1, screensCount)),
        max_concurrent_sessions: Math.min(maxAllowedScreens, Math.max(1, screensCount)),
      });

      if (!res.success) {
        throw new Error(res.message || 'Erro ao criar cliente.');
      }

      const line = (res.line as any)?.line || res.line;
      const username = line?.username || loginUsuario.trim();
      const password = (res.line as any)?.initial_secret || line?.secret_plain || senhaUsuario.trim();
      const serverBase =
        String(line?.delivery_base_url || (res.line as any)?.delivery_base_url || '')
          .trim()
          .replace(/\/+$/, '') || getResolvedDnsBaseUrl();
      const expDate = new Date();
      if (selectedDuration.days > 0) {
        expDate.setDate(expDate.getDate() + selectedDuration.days);
      } else {
        expDate.setHours(expDate.getHours() + selectedDuration.hours);
      }
      (window as any).__ssmediaLastCreatedDeliveryDns = serverBase;

      const newCust: Customer = {
        id: line?.id || username,
        delivery_base_url: serverBase,
        username: username,
        password: password,
        senha_usuario: password,
        name: nomeUsuario.trim() || username,
        whatsapp: normalizedWa,
        status: selectedDuration.isTrial ? 'TRIAL' : 'ACTIVE',
        created_at: new Date().toISOString(),
        expires_at: expDate.toISOString(),
        vencimento: expDate.toISOString(),
        max_connections: Math.min(maxAllowedScreens, Math.max(1, screensCount)),
        connections_max: Math.min(maxAllowedScreens, Math.max(1, screensCount)),
        package: selectedPackageName,
        package_name: selectedPackageName,
        server: selectedServerName,
        notes: notas.trim(),
        is_trial: selectedDuration.isTrial,
        m3u_url: `${serverBase}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=ts`,
      };

      setCreatedCustomer(newCust);
      setView('success');
      await refreshLiveData();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(extractErrorMessage(err, 'Erro ao criar cliente.'));
    } finally {
      setLoading(false);
    }
  };

  const copyAccessToClipboard = () => {
    const text = `*DADOS DE ACESSO IPTV:*\nUsuário: ${loginUsuario}\nSenha: ${senhaUsuario}\nValidade: ${selectedDuration.label}\nPacote: ${selectedPackageName}`;
    navigator.clipboard?.writeText(text);
    setCopiedAccess(true);
    setTimeout(() => setCopiedAccess(false), 2500);
  };

  const generateInstructions = () => {
    const serverBase =
      String((window as any).__ssmediaLastCreatedDeliveryDns || '')
        .trim()
        .replace(/\/+$/, '') || getResolvedDnsBaseUrl();
    const m3uLink = `${serverBase}/get.php?username=${loginUsuario}&password=${senhaUsuario}&type=m3u_plus&output=ts`;
    const smartLink = `${serverBase}/p/${loginUsuario}/${senhaUsuario}/smart.m3u8`;

    return (
      `*Seu Acesso TV FAST PRO está pronto!*\n\n` +
      `Olá ${nomeUsuario.trim() || loginUsuario}! Seguem os dados para assistir:\n\n` +
      `*Usuário:* \`${loginUsuario}\`\n` +
      `*Senha:* \`${senhaUsuario}\`\n` +
      `*Plano:* ${selectedPackageName}\n` +
      `*Validade:* ${selectedDuration.label}\n\n` +
      `*Smart TV / App Recomendado:*\n${smartLink}\n\n` +
      `*Link M3U Completo:*\n${m3uLink}\n\n` +
      `Bom entretenimento! Qualquer dúvida, estamos à disposição.`
    );
  };

  const copyInstructionsToClipboard = () => {
    const text = generateInstructions();
    navigator.clipboard?.writeText(text);
    setCopiedInstructions(true);
    setTimeout(() => setCopiedInstructions(false), 2500);
  };

  const openWhatsApp = () => {
    const wa = normalizePhoneNumber(whatsapp);
    const text = encodeURIComponent(generateInstructions());
    if (wa) {
      window.open(`https://wa.me/${wa}?text=${text}`, '_blank');
    } else {
      window.open(`https://wa.me/?text=${text}`, '_blank');
    }
  };

  const resetForm = () => {
    generateRandomUser();
    generateRandomPass();
    setScreensCount(1);
    setNomeUsuario('');
    setWhatsapp('');
    setNotas('');
    setView('create');
    setCopiedAccess(false);
    setCopiedInstructions(false);
    setCreatedCustomer(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="w-full max-w-[1180px] mx-auto text-[#e8edf5]">
      {/* Page Header */}
      <div className="flex flex-col mb-5">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-xs text-[#9aa8bc] hover:text-[#e8edf5] mb-2 transition-colors w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Clientes & Linhas</span>
        </Link>
        <h2 className="text-xl font-semibold tracking-tight text-[#e8edf5]">Novo cliente</h2>
        <p className="text-xs sm:text-sm text-[#9aa8bc] mt-1">
          Crie o acesso IPTV e configure a lista de canais, servidor e validade.
        </p>
      </div>

      {error && (
        <div className="mb-5 p-3.5 rounded-lg bg-red-950/40 border border-red-800/60 text-red-200 text-xs sm:text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* VIEW: CREATE */}
      {view === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
          {/* Main Form Stack */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
            {/* 1. Acesso */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#9aa8bc] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#1a1f29] border border-[#243041] grid place-items-center text-[11px] text-[#6b7a90] font-mono">
                  1
                </span>
                <span>Acesso</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">
                    Usuário <span className="text-red-400">*</span>
                  </label>
                  <div className="flex items-center gap-1.5 bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-1.5 focus-within:border-[#3b82f6] focus-within:ring-2 focus-within:ring-[#3b82f6]/20 transition-all">
                    <input
                      type="text"
                      value={loginUsuario}
                      onChange={(e) => setLoginUsuario(e.target.value)}
                      placeholder="usuario"
                      required
                      autoComplete="off"
                      className="flex-1 bg-transparent border-none outline-hidden text-sm text-[#e8edf5] placeholder-[#6b7a90]"
                    />
                    <button
                      type="button"
                      onClick={generateRandomUser}
                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[#9aa8bc] hover:bg-[#1a1f29] hover:text-[#e8edf5] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Gerar
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">
                    Senha <span className="text-red-400">*</span>
                  </label>
                  <div className="flex items-center gap-1.5 bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-1.5 focus-within:border-[#3b82f6] focus-within:ring-2 focus-within:ring-[#3b82f6]/20 transition-all">
                    <input
                      type="text"
                      value={senhaUsuario}
                      onChange={(e) => setSenhaUsuario(e.target.value)}
                      placeholder="senha"
                      required
                      autoComplete="off"
                      className="flex-1 bg-transparent border-none outline-hidden text-sm text-[#e8edf5] placeholder-[#6b7a90]"
                    />
                    <button
                      type="button"
                      onClick={generateRandomPass}
                      className="px-2 py-1 rounded-md text-[11px] font-medium text-[#9aa8bc] hover:bg-[#1a1f29] hover:text-[#e8edf5] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Gerar
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Teste e Pacote */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 sm:p-5">
              <div className="text-[11px] font-semibold text-[#9aa8bc] tracking-wider uppercase mb-3.5 flex items-center gap-2">
                <span className="w-5 h-5 rounded-[6px] bg-[#1a1f29] border border-[#243041] grid place-items-center text-[11px] text-[#6b7a90] font-mono">
                  2
                </span>
                <span>Teste e pacote</span>
              </div>

              {/* Segmented Duração */}
              <div className="flex flex-col gap-1.5 mb-3.5">
                <label className="text-xs font-medium text-[#9aa8bc]">Duração do acesso</label>
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_OPTIONS.map((opt) => {
                    const isActive = selectedDurationId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedDurationId(opt.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#3b82f6] border-[#3b82f6] text-white shadow-xs'
                            : 'bg-[#0b0d10] border-[#243041] text-[#9aa8bc] hover:border-[#324155] hover:text-[#e8edf5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#6b7a90] mt-1 leading-relaxed">
                  {selectedDuration.isTrial
                    ? 'Teste grátis na criação. Nenhum crédito debitado.'
                    : 'Plano com débito padrão na criação/renovação.'}
                </p>
              </div>

              {/* Quantidade de Telas (Conexões Simultâneas) */}
              <div className="flex flex-col gap-1.5 mb-3.5 pt-2 border-t border-[#243041]/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[#9aa8bc]">
                    Quantidade de Telas (Conexões Simultâneas)
                  </label>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#0b0d10] border border-[#243041] text-[#3b82f6]">
                    {isMaster ? 'Admin: até 9999 telas' : 'Revenda: até 5 telas'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(isMaster ? [1, 2, 3, 4, 5, 10, 50, 100, 9999] : [1, 2, 3, 4, 5]).map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setScreensCount(num)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                        screensCount === num
                          ? 'bg-[#3b82f6] border-[#3b82f6] text-white shadow-xs'
                          : 'bg-[#0b0d10] border-[#243041] text-[#9aa8bc] hover:border-[#324155] hover:text-[#e8edf5]'
                      }`}
                    >
                      {num} {num === 1 ? 'Tela' : 'Telas'}
                    </button>
                  ))}
                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className="text-[11px] text-[#6b7a90]">Personalizado:</span>
                    <input
                      type="number"
                      min={1}
                      max={maxAllowedScreens}
                      value={screensCount}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val)) {
                          setScreensCount(Math.min(maxAllowedScreens, Math.max(1, val)));
                        }
                      }}
                      className="w-24 bg-[#0b0d10] border border-[#243041] rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none focus:border-[#3b82f6]"
                    />
                  </div>
                </div>
              </div>

              {/* Pacote de canais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Pacote de canais</label>
                  <select
                    value={packageId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setPackageId(id);
                      const pk: any = packages.find((p) => p.id === id);
                      if (pk) {
                        const d = Number(pk.default_duration_days || 30);
                        const match = DURATION_OPTIONS.find((o) => !o.isTrial && o.days === d);
                        if (match) setSelectedDurationId(match.id);
                      }
                    }}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all appearance-none cursor-pointer"
                  >
                    {packages.length > 0 ? (
                      packages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id} className="bg-[#14181f] text-[#e8edf5]">
                          {pkg.name} ({(((pkg as any).credit_cost_cents ?? 100) / 100).toFixed(2).replace('.00', '')} créd.)
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="padrao" className="bg-[#14181f] text-[#e8edf5]">Grade completa PRO</option>
                        <option value="sem_adultos" className="bg-[#14181f] text-[#e8edf5]">Grade completa sem adultos</option>
                      </>
                    )}
                  </select>
                </div>

                {/* Servidor */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-medium text-[#9aa8bc]">Servidor</label>
                  <select
                    value={serverId}
                    onChange={(e) => setServerId(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all appearance-none cursor-pointer"
                  >
                    {servers.length > 0 ? (
                      servers.map((srv) => (
                        <option key={srv.id} value={srv.id} className="bg-[#14181f] text-[#e8edf5]">
                          {srv.name}
                        </option>
                      ))
                    ) : (
                      <option value="padrao" className="bg-[#14181f] text-[#e8edf5]">Servidor Padrão</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Bouquet / Categorias */}
              {bouquets.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-3">
                  <label className="text-xs font-medium text-[#9aa8bc]">Bouquet / Grupos</label>
                  <select
                    value={bouquetId}
                    onChange={(e) => setBouquetId(e.target.value)}
                    className="w-full bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all appearance-none cursor-pointer"
                  >
                    <option value="" className="bg-[#14181f] text-[#e8edf5]">Todos os bouquets disponíveis</option>
                    {bouquets.map((b) => (
                      <option key={b.id} value={b.id} className="bg-[#14181f] text-[#e8edf5]">
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>

            {/* 3. Extras (Accordion) */}
            <div className="bg-[#14181f] border border-[#243041] rounded-[10px] overflow-hidden">
              <button
                type="button"
                onClick={() => setExtrasOpen(!extrasOpen)}
                className="w-full flex items-center justify-between p-3.5 text-xs sm:text-sm font-medium text-[#9aa8bc] hover:text-[#e8edf5] hover:bg-white/[0.02] transition-colors cursor-pointer"
              >
                <span>Dados do cliente & Observações (opcional)</span>
                <span className="text-[#6b7a90]">{extrasOpen ? '▲' : '▼'}</span>
              </button>

              {extrasOpen && (
                <div className="p-4 pt-1 border-t border-[#243041] flex flex-col gap-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-medium text-[#9aa8bc]">Nome do cliente</label>
                      <input
                        type="text"
                        value={nomeUsuario}
                        onChange={(e) => setNomeUsuario(e.target.value)}
                        placeholder="Ex: João Silva"
                        className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] placeholder-[#6b7a90] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-medium text-[#9aa8bc]">WhatsApp</label>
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

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-medium text-[#9aa8bc]">Observações & Acessos Remotos</label>
                    <input
                      type="text"
                      value={notas}
                      onChange={(e) => setNotas(e.target.value)}
                      placeholder="Ex: MAC da TV, códigos de ativação, quarto ou sala..."
                      className="bg-[#0b0d10] border border-[#243041] rounded-lg px-3 py-2 text-xs sm:text-sm text-[#e8edf5] placeholder-[#6b7a90] outline-hidden focus:border-[#3b82f6] focus:ring-2 focus:ring-[#3b82f6]/20 transition-all"
                    />
                  </div>
                </div>
              )}
            </div>
          </form>

          {/* Sticky Summary Column */}
          <aside className="sticky top-20 bg-[#14181f] border border-[#243041] rounded-[10px] p-4 flex flex-col">
            <h3 className="text-xs font-semibold text-[#9aa8bc] uppercase tracking-wider mb-3.5">
              Resumo
            </h3>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Tipo</span>
              <span className="font-medium text-[#e8edf5] text-right">
                {selectedDuration.isTrial ? 'Teste' : 'Assinatura'} · {selectedDuration.label}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Pacote</span>
              <span className="font-medium text-[#e8edf5] text-right truncate max-w-[160px]" title={selectedPackageName}>
                {selectedPackageName}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Telas simultâneas</span>
              <span className="font-semibold text-[#3b82f6] text-right font-mono">
                {screensCount} {screensCount === 1 ? 'tela' : 'telas'}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Servidor</span>
              <span className="font-medium text-[#e8edf5] text-right truncate max-w-[160px]" title={selectedServerName}>
                {selectedServerName}
              </span>
            </div>

            <div className="flex justify-between items-center py-2 border-b border-[#243041]/70 text-xs">
              <span className="text-[#9aa8bc]">Custo agora</span>
              <span className={`font-semibold text-right ${selectedDuration.isTrial ? 'text-[#22c55e]' : 'text-[#3b82f6]'}`}>
                {selectedDuration.isTrial
                  ? '0 créditos (Grátis)'
                  : `${
                      Math.round(
                        ((((selectedPackage as any)?.credit_cost_cents ?? 100) / 100) *
                          Math.max(1, Math.round((selectedDuration.days || 30) / ((selectedPackage as any)?.default_duration_days || 30))) *
                          Math.max(1, screensCount)) /
                          Math.max(1, (selectedPackage as any)?.max_concurrent_sessions || 1) *
                          100,
                      ) / 100
                    } crédito(s)`}
              </span>
            </div>

            <div className="mt-3 p-2.5 rounded-lg bg-[#0b0d10] border border-[#243041] text-[11px] text-[#9aa8bc] leading-relaxed">
              <div className="font-semibold text-white mb-1">Regra do Sistema:</div>
              {selectedDuration.isTrial
                ? 'Testes não consomem saldo de créditos. Perfeito para demonstração ao cliente.'
                : 'Planos completos criam linha direta com renovação automática por saldo.'}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
              className="w-full mt-3.5 py-2.5 px-4 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-md shadow-blue-500/20"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Criando cliente...</span>
                </>
              ) : (
                <span>Criar cliente</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="w-full mt-2 py-2 px-4 rounded-lg border border-[#243041] hover:border-[#324155] text-[#9aa8bc] hover:text-[#e8edf5] text-xs font-medium transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </aside>
        </div>
      )}

      {/* VIEW: SUCCESS */}
      {view === 'success' && (
        <div className="w-full max-w-[840px] flex flex-col gap-5">
          {/* Hero */}
          <div className="flex flex-col items-start">
            <div className="w-10 h-10 rounded-[10px] bg-[#22c55e]/15 border border-[#22c55e]/30 grid place-items-center text-[#22c55e] text-lg font-bold mb-3">
              ✓
            </div>
            <h2 className="text-xl font-semibold text-[#e8edf5]">Cliente Criado com Sucesso</h2>
            <p className="text-xs sm:text-sm text-[#9aa8bc] mt-1">
              Acesso IPTV gerado e pronto para envio ao cliente.
            </p>
          </div>

          {/* 2-Column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Card 1: Acesso IPTV */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#9aa8bc] uppercase tracking-wider mb-2.5">
                  Acesso IPTV / Xtream Codes
                </div>
                <div className="bg-[#0b0d10] border border-[#243041] rounded-lg p-3 flex flex-col gap-2">
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Usuário</span>
                    <code className="font-mono text-xs text-[#e8edf5] font-semibold">{loginUsuario}</code>
                  </div>
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Senha</span>
                    <code className="font-mono text-xs text-[#e8edf5] font-semibold">{senhaUsuario}</code>
                  </div>
                  <div className="flex justify-between items-center text-xs pb-1.5 border-b border-[#243041]/60">
                    <span className="text-[#9aa8bc]">Validade</span>
                    <code className="font-mono text-xs text-[#e8edf5]">{selectedDuration.label}</code>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-[#9aa8bc]">Pacote</span>
                    <code className="font-mono text-[11px] text-[#e8edf5] truncate max-w-[170px]" title={selectedPackageName}>
                      {selectedPackageName}
                    </code>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-4">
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
                      <span>Copiar acesso</span>
                    </>
                  )}
                </button>

                {createdCustomer && (
                  <button
                    type="button"
                    onClick={() => setShowPlaylistModal(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-xs font-semibold text-white transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver links M3U / Detalhes</span>
                  </button>
                )}
              </div>
            </section>

            {/* Card 2: Instruções & WhatsApp */}
            <section className="bg-[#14181f] border border-[#243041] rounded-[10px] p-4 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#22c55e] uppercase tracking-wider mb-2.5 flex items-center justify-between">
                  <span>Instruções Prontas para Envio</span>
                  <span className="text-[10px] text-[#22c55e] font-semibold">Mensagem formatada</span>
                </div>
                <div className="bg-[#0b0d10] border border-[#243041] rounded-lg p-3 font-mono text-[11px] text-[#9aa8bc] max-h-36 overflow-y-auto whitespace-pre-wrap">
                  {generateInstructions()}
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
                      <span className="text-[#22c55e]">Instruções copiadas!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#9aa8bc]" />
                      <span>Copiar instruções</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={openWhatsApp}
                  className="px-3.5 py-2 rounded-lg bg-[#22c55e]/15 hover:bg-[#22c55e]/25 text-[#22c55e] border border-[#22c55e]/30 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                  </svg>
                  <span>Abrir WhatsApp</span>
                </button>
              </div>
            </section>
          </div>

          {/* Action Row */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2.5 rounded-lg bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-semibold cursor-pointer transition-colors shadow-sm"
            >
              Criar outro cliente
            </button>
            <button
              type="button"
              onClick={() => navigate('/customers')}
              className="px-4 py-2.5 rounded-lg border border-[#243041] hover:border-[#324155] text-[#9aa8bc] hover:text-[#e8edf5] text-xs font-medium cursor-pointer transition-colors"
            >
              Ir para lista de clientes
            </button>
          </div>
        </div>
      )}

      {/* Playlist / Customer Details Modal */}
      {showPlaylistModal && createdCustomer && (
        <PlaylistModal
          customer={createdCustomer}
          isOpen={showPlaylistModal}
          onClose={() => setShowPlaylistModal(false)}
        />
      )}
    </div>
  );
};
