import React, { useState, useEffect } from 'react';
import { Customer } from '../../types';
import { useSigmaStore } from '../../store/SigmaStore';
import { isPanelMaster } from '../../utils/panelAuth';
interface FastCdnLista { id: string; nome: string; descricao?: string; padrao?: boolean; }
import { APP_CONFIG } from '../../config/appConfig';
import { normalizePhoneNumber, handlePhoneInputChange, handlePhoneInputPaste, handlePhoneInputBlur } from '../../utils/phone';
import {
  UserCheck,
  X,
  Check,
  Eye,
  EyeOff,
  Phone,
  Layers,
  Tv,
  FileText,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  DollarSign,
  ArrowRightLeft,
  Loader2
} from 'lucide-react';

interface EditCustomerModalProps {
  customer: Customer | null;
  isOpen: boolean;
  onClose: () => void;
}

export const EditCustomerModal: React.FC<EditCustomerModalProps> = ({
  customer,
  isOpen,
  onClose
}) => {
  const { profile, updateCustomer, refreshLiveData, packages: storePackages, bouquets: storeBouquets, servers: srvList = [] } = useSigmaStore();
  const isMaster = isPanelMaster(profile?.username, profile);
  const maxAllowedScreens = isMaster ? 9999 : 5;

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [whatsapp, setWhatsapp] = useState('');
  const [newMacInput, setNewMacInput] = useState('');
  const [switchingMac, setSwitchingMac] = useState(false);
  const [switchMacMsg, setSwitchMacMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showSwitchForm, setShowSwitchForm] = useState(false);

  const [connections, setConnections] = useState(1);
  const [selectedBouquet, setSelectedBouquet] = useState(APP_CONFIG.defaultBouquetId);
  const [notes, setNotes] = useState('');
  const [subscriptionValue, setSubscriptionValue] = useState<number>(0);
  const [serverId, setServerId] = useState('');
  const [adjustDays, setAdjustDays] = useState(0);
  const [serverLock, setServerLock] = useState(false);
  const [balanceServerIds, setBalanceServerIds] = useState<string[]>([]);

  const [bouquets, setBouquets] = useState<FastCdnLista[]>([
    { id: 'bq_completo', nome: 'COMPLETO C/ ADULTOS', padrao: true },
    { id: 'bq_sem_adulto', nome: 'COMPLETO S/ ADULTOS', padrao: false }
  ]);

  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ success: boolean; text: string } | null>(null);

  useEffect(() => {
    if (customer) {
      setName(customer.name || customer.username || '');
      setPassword('');
      setWhatsapp(customer.whatsapp || '');
      setConnections(customer.connections_max || customer.max_connections || customer.connections_count || 1);
      setSelectedBouquet((customer as any).bouquet_id ? String((customer as any).bouquet_id) : '');
      setNotes(customer.notes || '');
      setSubscriptionValue(Number((customer as any).subscription_value) || 0);
      setServerId(customer.server_id ? String(customer.server_id) : '');
      setAdjustDays(0);
      setServerLock(customer.server_lock === true);
      setBalanceServerIds(Array.isArray(customer.balance_server_ids) ? customer.balance_server_ids.map(String) : []);
      setStatusMsg(null);
    }
  }, [customer]);

  useEffect(() => {
    // Bouquets do Servidor escolhido (ou globais); sem bouquets, cai para os pacotes.
    Promise.resolve(
      ((storeBouquets.length ? storeBouquets : storePackages) as any[])
        .filter((b) => !serverId || !b.server_id || String(b.server_id) === String(serverId))
        .map(p => ({ id: String(p.id), nome: p.name, descricao: 'Bouquet SSMedia' }))
    ).then((list: FastCdnLista[]) => {
      if (Array.isArray(list) && list.length > 0) {
        setBouquets(list);
      }
    }).catch(() => {});
  }, [serverId, storeBouquets]);

  if (!isOpen || !customer) return null;

  
  const handlePerformSwitchMac = async (oldMacStr: string, appIdNum: number) => {
    if (!newMacInput.trim()) return;
    setSwitchingMac(true);
    setSwitchMacMsg(null);
    try {
      const res = await fetch('/api/ibosol/switch-mac', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: appIdNum,
          old_mac: oldMacStr,
          new_mac: newMacInput.trim()
        })
      });
      const data = await res.json();
      if (res.ok && data.sucesso && data.status) {
        setSwitchMacMsg({ type: 'success', text: data.message || 'MAC migrado com sucesso na IPTV!' });
        if ((customer as any).partnerApp) (customer as any).partnerApp.mac = newMacInput.trim();
        if ((customer as any).partner_app) (customer as any).partner_app.mac = newMacInput.trim();
        (customer as any).mac = newMacInput.trim();
        setNewMacInput('');
        setShowSwitchForm(false);
        refreshLiveData();
      } else {
        setSwitchMacMsg({ type: 'error', text: data.error || data.message || 'Falha ao migrar MAC.' });
      }
    } catch (e: any) {
      setSwitchMacMsg({ type: 'error', text: e.message || 'Erro de conexão.' });
    } finally {
      setSwitchingMac(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatusMsg(null);

    try {
      const srvObj = (srvList as any[]).find((x) => String(x.id) === serverId);
      const updates: Partial<Customer> = {
        name: name.trim(),
        whatsapp: normalizePhoneNumber(whatsapp),
        connections_max: Math.min(maxAllowedScreens, Math.max(1, Number(connections) || 1)),
        max_connections: Math.min(maxAllowedScreens, Math.max(1, Number(connections) || 1)),
        server_id: serverId || null,
        server: srvObj?.name || customer.server,
        server_name: srvObj?.name || customer.server_name,
        bouquet_id: (storeBouquets as any[]).some((b) => String(b.id) === String(selectedBouquet)) ? String(selectedBouquet) : undefined,
        package_id: selectedBouquet,
        package_name: bouquets.find(b => b.id === selectedBouquet)?.nome || selectedBouquet,
        package: selectedBouquet,
        notes: notes.trim(),
        subscription_value: subscriptionValue || 0
      } as any;

      if (isMaster && Number(adjustDays) !== 0) (updates as any).adjust_days = Math.trunc(Number(adjustDays));
      if (isMaster) {
        const nextIds = balanceServerIds.filter((x) => x !== String(serverId || ''));
        const origIds = Array.isArray(customer.balance_server_ids) ? customer.balance_server_ids.map(String) : [];
        if (serverLock !== (customer.server_lock === true)) updates.server_lock = serverLock;
        if ([...nextIds].sort().join() !== [...origIds].sort().join()) updates.balance_server_ids = nextIds;
      }
      if (password && password.trim().length >= 3) {
        updates.password = password.trim();
      }

      const res = await updateCustomer(customer.id, updates);
      setStatusMsg({ success: res.success, text: res.message || 'Atualizado com sucesso!' });

      if (res.success) {
        await refreshLiveData();
        setTimeout(() => {
          onClose();
        }, 1800);
      }
    } catch (err: any) {
      setStatusMsg({ success: false, text: err.message || 'Erro ao salvar alterações.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4 select-none animate-fade-in">
      <div className="bg-[#0b0d10] border border-[#1a1f29] rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-scale-up">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#1a1f29] flex items-center justify-between shrink-0 bg-[#11151c]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#3b82f6]/15 flex items-center justify-center text-[#3b82f6]">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">Editar Cliente</h3>
              <p className="text-[11px] text-[#9aa8bc]">Atualize as credenciais e configurações da conta</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9aa8bc] hover:text-white p-1 rounded-lg hover:bg-[#14181f] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {/* Customer Badge */}
          <div className="bg-[#14181f] border border-[#243041] p-3 rounded-xl flex items-center justify-between text-xs">
            <div>
              <div className="text-[11px] text-[#9aa8bc]">Usuário do Cliente</div>
              <div className="text-white font-mono font-bold text-sm">{customer.username}</div>
            </div>
            <span className="px-2.5 py-1 rounded bg-[#3b82f6]/15 text-[#3b82f6] text-[10px] font-bold border border-[#3b82f6]/30 uppercase">
              {customer.status}
            </span>
          </div>

          {/* Aviso e Ações de App Parceiro Vinculado */}
          {false && (() => {
            const currentMac = ((customer as any).partnerApp || (customer as any).partner_app)?.mac || (customer as any).mac;
            const currentAppName = ((customer as any).partnerApp || (customer as any).partner_app)?.appName || 'IBO Player';
            const appId = 13; // Suporta catálogo ou padrão
            return (
              <div className="bg-[#0b101b] border border-blue-500/30 p-3.5 rounded-xl text-xs space-y-3 animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Tv className="w-4 h-4 text-blue-400 shrink-0" />
                    <div>
                      <span className="text-white font-semibold block">
                        {currentAppName}
                      </span>
                      <span className="text-[#9ca3af] text-[11px] font-mono block">
                        MAC Atual: <strong className="text-white">{currentMac}</strong>
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSwitchForm(!showSwitchForm)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 border border-blue-500/30 text-[11px] font-semibold transition-colors"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    Migrar MAC
                  </button>
                </div>

                {showSwitchForm && (
                  <div className="pt-2 border-t border-[#1e2736] space-y-2">
                    <p className="text-[11px] text-gray-400">
                      Transfira a anuidade e as listas deste cliente para um aparelho novo sem custos adicionais:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Novo MAC (ex: 00:1A:79:XX:YY:ZZ)"
                        value={newMacInput}
                        onChange={(e) => setNewMacInput(e.target.value)}
                        className="flex-1 bg-[#121720] border border-[#2b3547] rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-500 font-mono focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        disabled={switchingMac || !newMacInput.trim()}
                        onClick={() => handlePerformSwitchMac(currentMac, appId)}
                        className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition-colors"
                      >
                        {switchingMac ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirmar'}
                      </button>
                    </div>
                  </div>
                )}

                {switchMacMsg && (
                  <div className={`p-2 rounded-lg text-[11px] flex items-center gap-1.5 ${
                    switchMacMsg?.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-red-500/10 text-red-400 border border-red-500/20'
                  }`}>
                    {switchMacMsg?.type === 'success' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                    {switchMacMsg?.text}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Nome de Exibição */}
          <div>
            <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">
              Nome do Cliente
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: João Silva"
              className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all"
            />
          </div>

          {/* Redefinir Senha */}
          <div>
            <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center justify-between">
              <span>Nova Senha</span>
              <span className="text-[10px] text-[#6b7a90] font-normal">Deixe em branco para manter a atual</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite a nova senha se desejar alterar"
                className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all pr-10 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7a90] hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* WhatsApp & Telas em 2 Colunas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-[#22c55e]" />
                <span>WhatsApp</span>
              </label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => handlePhoneInputChange(e, setWhatsapp)}
                onPaste={(e) => handlePhoneInputPaste(e, setWhatsapp)}
                onBlur={() => handlePhoneInputBlur(whatsapp, setWhatsapp)}
                placeholder="Ex: (51) 99336-1718 ou 5551999998888"
                className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <Tv className="w-3.5 h-3.5 text-[#3b82f6]" />
                  <span>Conexões Simultâneas (Telas)</span>
                </span>
                <span className="text-[10px] text-[#3b82f6] font-mono">
                  Máx: {maxAllowedScreens}
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={maxAllowedScreens}
                value={connections}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  if (!isNaN(v)) setConnections(Math.min(maxAllowedScreens, Math.max(1, v)));
                }}
                className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white focus:outline-none focus:border-[#3b82f6] transition-all font-mono"
              />
              <p className="text-[10px] text-[#6b7a90] mt-1">
                {isMaster ? 'Admin: permitido de 1 até 9999 telas.' : 'Revenda: permitido de 1 até 5 telas.'}
              </p>
            </div>
          </div>

          {/* Servidor */}
          {srvList.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5">Servidor</label>
              <select
                value={serverId}
                onChange={(ev) => {
                  const nextSrv = ev.target.value;
                  setServerId(nextSrv);
                  const bqMatch = (storeBouquets as any[]).find((b) => String(b.server_id || '') === nextSrv);
                  if (bqMatch) setSelectedBouquet(String(bqMatch.id));
                }}
                className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white focus:outline-none focus:border-[#3b82f6]"
              >
                {!serverId && <option value="">Selecionar servidor...</option>}
                {srvList.map((sv: any) => (
                  <option key={sv.id} value={String(sv.id)}>{sv.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Servidor fixo / "Trocar só para" (só admin) */}
          {isMaster && srvList.length > 0 && (
            <div className="p-3 rounded-xl border border-[#243041] bg-[#0b0d10] space-y-2">
              <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
                <span className="flex flex-col">
                  <span className="font-semibold text-[#e8edf5]">Servidor fixo</span>
                  <span className="text-[10px] text-[#6b7a90]">Nunca trocar este cliente de Servidor, mesmo lotado.</span>
                </span>
                <input
                  type="checkbox"
                  checked={serverLock}
                  onChange={(ev) => setServerLock(ev.target.checked)}
                  className="w-4 h-4 accent-[#3b82f6] cursor-pointer"
                />
              </label>
              {!serverLock && (
                <div className="pt-2 border-t border-[#243041] space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#9aa8bc]">Trocar só para</div>
                  <div className="text-[10px] text-[#6b7a90]">Nenhum marcado = qualquer Servidor compatível.</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(srvList as any[])
                      .filter((sv) => String(sv.id) !== String(serverId || '') && !sv.merged_into_server_id)
                      .map((sv) => {
                        const on = balanceServerIds.includes(String(sv.id));
                        return (
                          <button
                            key={sv.id}
                            type="button"
                            onClick={() => setBalanceServerIds((prev) => (on ? prev.filter((x) => x !== String(sv.id)) : [...prev, String(sv.id)]))}
                            className={`px-2.5 py-1 rounded-lg text-[11px] border transition-all ${on ? 'bg-[#3b82f6]/15 border-[#3b82f6] text-white' : 'bg-[#14181f] border-[#243041] text-[#9aa8bc] hover:text-white'}`}
                          >
                            {sv.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Ajustar validade (só admin) */}
          {isMaster && (
            <div className="p-3 rounded-xl border border-[#243041] bg-[#14181f]/60 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#9aa8bc]">Ajustar Validade (dias)</span>
                <span className="text-[11px] text-[#6b7a90] font-mono">Atual: {(customer as any).vencimento || '-'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([[-15, '-15d'], [-5, '-5d'], [-1, '-1d'], [1, '+1d'], [5, '+5d'], [15, '+15d'], [30, '+30d']] as [number, string][]).map(([dVal, dLbl]) => (
                  <button
                    key={dLbl}
                    type="button"
                    onClick={() => setAdjustDays((prev) => Number(prev || 0) + dVal)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-mono cursor-pointer ${dVal < 0 ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'}`}
                  >
                    {dLbl}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={adjustDays}
                  onChange={(ev) => setAdjustDays(parseInt(ev.target.value || '0', 10) || 0)}
                  className="w-28 px-3 py-1.5 bg-[#0b0d10] border border-[#243041] rounded-lg text-xs text-white font-mono focus:outline-none focus:border-[#3b82f6]"
                />
                <span className="text-[11px] text-[#6b7a90]">
                  {adjustDays === 0 ? 'Sem alteração (não altera créditos)' : adjustDays > 0 ? `+${adjustDays} dia(s) sem gastar créditos` : `${adjustDays} dia(s) sem devolver créditos`}
                </span>
              </div>
            </div>
          )}

          {/* Pacote / Bouquet */}
          <div>
            <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Pacote de Conteúdo (Bouquet)</span>
            </label>
            <div className="space-y-1.5">
              {bouquets.map((pkg) => (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedBouquet(pkg.id)}
                  className={`p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                    selectedBouquet === pkg.id
                      ? 'bg-[#3b82f6]/10 border-[#3b82f6] text-white'
                      : 'bg-[#0b0d10] border-[#243041] text-[#9aa8bc] hover:text-white hover:bg-[#14181f]'
                  }`}
                >
                  <div className="text-xs font-semibold">{pkg.nome}</div>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      selectedBouquet === pkg.id
                        ? 'border-[#3b82f6] bg-[#3b82f6] text-white'
                        : 'border-[#243041]'
                    }`}
                  >
                    {selectedBouquet === pkg.id && <Check className="w-3 h-3" />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notas Internas */}
          <div>
            <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-[#9aa8bc]" />
              <span>Observações / Notas Internas</span>
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Dispositivo Smart TV na sala, preferência por canais de esporte..."
              className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all resize-none"
            />
          </div>

          {/* Valor de Assinatura */}
          <div>
            <label className="block text-xs font-semibold text-[#9aa8bc] mb-1.5 flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-[#22c55e]" />
              <span>Valor da Assinatura (R$)</span>
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={subscriptionValue}
              onChange={(e) => setSubscriptionValue(Number(e.target.value))}
              placeholder="0.00"
              className="w-full px-3.5 py-2.5 bg-[#0b0d10] border border-[#243041] rounded-xl text-xs text-white placeholder-[#6b7a90] focus:outline-none focus:border-[#3b82f6] transition-all font-mono"
            />
            <p className="text-[10px] text-[#6b7a90] mt-1">Valor mensal que este cliente paga. Usado no cálculo de receita.</p>
          </div>

          {/* Feedback message */}
          {statusMsg && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                statusMsg.success
                  ? 'bg-[#22c55e]/15 border border-[#22c55e]/30 text-[#22c55e]'
                  : 'bg-[#ef4444]/15 border border-[#ef4444]/30 text-[#ef4444]'
              }`}
            >
              {statusMsg.success ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#1a1f29]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#9aa8bc] hover:text-white bg-[#14181f] hover:bg-[#243041] transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#3b82f6] hover:bg-[#2563eb] shadow-md shadow-blue-500/20 flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Salvar Alterações</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
