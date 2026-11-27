import React, { useState, useMemo } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { Reseller } from '../../types';
import { isCustomerActive } from '../../utils/customerMetrics';
import { Link } from 'react-router-dom';
import {
  Users,
  Plus,
  Search,
  Coins,
  Ban,
  ShieldCheck,
  MoreVertical,
  Key,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  RotateCw,
  LayoutGrid,
  List,
  Network,
  Phone,
  DollarSign,
  Receipt,
  Trash2,
  Tv2,
  X
} from 'lucide-react';
import { TransferCreditsModal } from '../../components/modals/TransferCreditsModal';
import { SubresellerApiKeysModal } from '../../components/modals/SubresellerApiKeysModal';
import { ResellerPricingModal } from '../../components/modals/ResellerPricingModal';
import { ResellerInvoiceModal } from '../../components/modals/ResellerInvoiceModal';
import { BulkResellerCreditsModal } from '../../components/modals/BulkResellerCreditsModal';
import { HierarchyTree } from '../../components/hierarchy/HierarchyTree';
import { fastCdnApi } from '../../services/fastcdn';
import { ssmediaService } from '../../services/ssmedia';
import { useBrandConfig, getThemeStyle } from '../../config/appConfig';

export const isResellerUnlimited = (r: any): boolean => {
  if (!r) return false;
  if (r.creditos_ilimitados === true || r.creditos_ilimitados === 'true' || r.creditos_ilimitados === 1) return true;
  if (r.unlimitedCredits === true || r.unlimitedCredits === 'true') return true;
  if (r.unlimited_credits === true || r.unlimited_credits === 'true') return true;
  if (typeof r.creditos === 'string' && (r.creditos.toLowerCase() === 'ilimitado' || r.creditos.toLowerCase() === 'unlimited')) return true;
  if (typeof r.credits === 'string' && (r.credits.toLowerCase() === 'ilimitado' || r.credits.toLowerCase() === 'unlimited')) return true;
  const numCredits = Number(r.creditos !== undefined ? r.creditos : r.credits);
  if (!isNaN(numCredits) && (numCredits >= 99999 || numCredits < 0)) return true;
  return false;
};

export type ResellerBillingFilter = 'all' | 'prepaid' | 'postpaid';

export const ResellersListing: React.FC<{ billingFilter?: ResellerBillingFilter }> = ({ billingFilter = 'all' }) => {
  const {
    resellers: rawResellers,
    customers,
    profile,
    hierarchyData,
    fetchHierarchy,
    toggleBlockReseller,
    deleteReseller,
    refreshLiveData,
    isLoadingLive,
    calculateResellerInvoice
  } = useSigmaStore();
  const resellers = useMemo(
    () =>
      (rawResellers || []).filter((r: any) =>
        billingFilter === 'postpaid'
          ? r.billing_mode === 'postpaid'
          : billingFilter === 'prepaid'
            ? r.billing_mode !== 'postpaid'
            : true,
      ),
    [rawResellers, billingFilter],
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [creditFilter, setCreditFilter] = useState<'ALL' | 'UNLIMITED' | 'WITH_CREDITS' | 'ZERO_CREDITS'>('ALL');
  const [creditTarget, setCreditTarget] = useState<any | null>(null);
  const [apiKeysTarget, setApiKeysTarget] = useState<any | null>(null);
  const [pricingTarget, setPricingTarget] = useState<any | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Reseller | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionMenuOpenId, setActionMenuOpenId] = useState<string | null>(null);
  const brand = useBrandConfig();
  const isXtream = brand.themeStyle === 'xtream-classic';

  const [viewMode, setViewMode] = useState<'tree' | 'cards' | 'table'>(() => {
    const saved = localStorage.getItem('sigma_reseller_view_mode');
    const activeTheme = getThemeStyle();
    if (activeTheme === 'xtream-classic') {
      return saved === 'table' ? 'table' : 'cards';
    }
    return (saved as any) || 'tree';
  });

  // Sincroniza a árvore de hierarquia ao abrir a tela (sem loop infinito)
  React.useEffect(() => {
    fetchHierarchy();
  }, []);

  // Se o tema ativo for Xtream Classic e estiver em modo árvore, chaveia automaticamente para Cards
  React.useEffect(() => {
    if (isXtream && viewMode === 'tree') {
      setViewMode('cards');
    }
  }, [isXtream]);

  const handleSetViewMode = (mode: 'tree' | 'cards' | 'table') => {
    setViewMode(mode);
    localStorage.setItem('sigma_reseller_view_mode', mode);
  };

  // API Key Generator State
  const [generatedKey, setGeneratedKey] = useState<{ reseller: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedLoginId, setCopiedLoginId] = useState<string | null>(null);

  const copyResellerLoginData = (r: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const pass = r.senha_usuario || r.password || '••••••••';
    const text = `*DADOS DE ACESSO DA REVENDA:*\nPainel: https://painel-pro.tv-fast.com\nUsuário: ${r.username}\nSenha: ${pass}\nSaldo: ${isResellerUnlimited(r) ? 'Ilimitado' : (r.credits ?? 0)} créditos`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    setCopiedLoginId(r.id);
    showToast(`Dados de acesso de ${r.username} copiados!`);
    setTimeout(() => setCopiedLoginId(null), 2500);
  };

  // Seleção e Ações em Massa de Revendas
  const [selectedResellerIds, setSelectedResellerIds] = useState<Set<string>>(new Set());
  const [bulkCreditsOpen, setBulkCreditsOpen] = useState(false);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Valores / Modalidade (pré-pago x pós-pago) da revenda
  const [billEdit, setBillEdit] = useState<any | null>(null);
  const [billMode, setBillMode] = useState<'prepaid' | 'postpaid'>('prepaid');
  const [billPrice, setBillPrice] = useState('10.00');
  const [billScreens, setBillScreens] = useState<1 | 2>(1);
  const [billSaving, setBillSaving] = useState(false);

  const openBillEdit = (r: any) => {
    setBillEdit(r);
    setBillMode(r.billing_mode === 'postpaid' ? 'postpaid' : 'prepaid');
    setBillPrice((Number(r.postpaid_price_per_screen_cents || 0) / 100).toFixed(2));
    setBillScreens(Number(r.billing_screens_included) === 2 ? 2 : 1);
  };

  const copyInvoice = (r: any, ev?: React.MouseEvent) => {
    if (ev) ev.stopPropagation();
    const inv: any = calculateResellerInvoice(r.username || r.id);
    const activeClients = Number(r.active_clients_count ?? inv.total_clients ?? 0);
    const unit =
      Number(r.postpaid_price_per_screen_cents || 0) > 0
        ? Number(r.postpaid_price_per_screen_cents) / 100
        : Number(inv.price_per_client || 0);
    const total =
      Number(r.active_billable_amount_cents || 0) > 0
        ? Number(r.active_billable_amount_cents) / 100
        : Number(inv.total_amount || 0);
    const rule = Number(r.billing_screens_included) === 2 ? 'até 2 telas' : '1 tela';
    const owner = String(profile?.username || '').toLowerCase();
    const pixKey = localStorage.getItem(`sigma_pix_key_${owner}`) || '';
    const pixName = localStorage.getItem(`sigma_pix_name_${owner}`) || '';
    const text =
      `*FATURA — ${r.name || r.username}*\n\n` +
      `👥 *Clientes ativos:* ${activeClients}\n` +
      `💰 *Valor:* R$ ${unit.toFixed(2).replace('.', ',')} (${rule})\n` +
      `🧾 *TOTAL A PAGAR:* *R$ ${total.toFixed(2).replace('.', ',')}*` +
      (pixKey ? `\n\n🔑 *Chave PIX:* ${pixKey}${pixName ? ` (${pixName})` : ''}` : '') +
      `\n\nEnvie o comprovante após o pagamento!`;
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text);
    showToast(`Fatura de ${r.name || r.username} copiada!`);
  };

  const saveBillEdit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!billEdit) return;
    setBillSaving(true);
    try {
      await ssmediaService.updateResellerBilling(billEdit.id, {
        billing_mode: billMode,
        postpaid_price_per_screen_cents: Math.round((Number(String(billPrice).replace(',', '.')) || 0) * 100),
        billing_screens_included: billScreens === 2 ? 2 : 1,
      });
      setBillEdit(null);
      await refreshLiveData();
      showToast('Valores da revenda atualizados!');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao atualizar valores');
    } finally {
      setBillSaving(false);
    }
  };

  // Contagens para filtros rápidos
  const unlimitedCount = resellers.filter(isResellerUnlimited).length;
  const withCreditsCount = resellers.filter(r => !isResellerUnlimited(r) && Number(r.credits) > 0).length;
  const zeroCreditsCount = resellers.filter(r => !isResellerUnlimited(r) && Number(r.credits) <= 0).length;

  const filtered = resellers.filter((r) => {
    const matchSearch =
      (r.username || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.name && r.name.toLowerCase().includes(searchTerm.toLowerCase()));
    if (!matchSearch) return false;

    if (creditFilter === 'UNLIMITED') return isResellerUnlimited(r);
    if (creditFilter === 'WITH_CREDITS') return !isResellerUnlimited(r) && Number(r.credits) > 0;
    if (creditFilter === 'ZERO_CREDITS') return !isResellerUnlimited(r) && Number(r.credits) <= 0;
    return true;
  });

  const selectedResellersList = useMemo(() => {
    return filtered.filter(r => selectedResellerIds.has(r.id));
  }, [filtered, selectedResellerIds]);

  const toggleSelectAll = () => {
    if (selectedResellerIds.size === filtered.length) {
      setSelectedResellerIds(new Set());
    } else {
      setSelectedResellerIds(new Set(filtered.map(r => r.id)));
    }
  };

  const handleBulkBlock = async () => {
    if (selectedResellerIds.size === 0) return;
    if (!window.confirm(`Deseja bloquear as ${selectedResellerIds.size} revendas selecionadas?`)) return;
    setBulkActionLoading(true);
    let count = 0;
    for (const r of selectedResellersList) {
      if (r.status === 'ACTIVE') {
        const res = await toggleBlockReseller(r.id);
        if (res.success) count++;
      }
    }
    await refreshLiveData();
    setBulkActionLoading(false);
    setSelectedResellerIds(new Set());
    showToast(`${count} revenda(s) bloqueada(s) com sucesso!`);
  };

  const handleBulkUnblock = async () => {
    if (selectedResellerIds.size === 0) return;
    setBulkActionLoading(true);
    let count = 0;
    for (const r of selectedResellersList) {
      if (r.status !== 'ACTIVE') {
        const res = await toggleBlockReseller(r.id);
        if (res.success) count++;
      }
    }
    await refreshLiveData();
    setBulkActionLoading(false);
    setSelectedResellerIds(new Set());
    showToast(`${count} revenda(s) desbloqueada(s) com sucesso!`);
  };

  const handleBulkCopyZap = async () => {
    if (selectedResellersList.length === 0) return;
    const lines = [
      `📋 *REDE DE REVENDAS (${selectedResellersList.length})*`,
      `📅 *Data:* ${new Date().toLocaleDateString('pt-BR')}`,
      ''
    ];
    selectedResellersList.forEach((r, idx) => {
      const phone = r.whatsapp ? r.whatsapp.replace(/\D/g, '') : 'Sem WhatsApp';
      lines.push(`${idx + 1}. *${r.username}* (${r.name || 'Sem nome'}) - WhatsApp: ${phone}`);
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast(`Lista de ${selectedResellersList.length} revendas copiada!`);
    } catch {
      showToast('Erro ao copiar para a área de transferência.');
    }
  };

  const handleGenerateApiKey = async (reseller: Reseller) => {
    try {
      const res = await fastCdnApi.gerarChaveSubRevenda(reseller.username);
      setGeneratedKey({
        reseller: reseller.username,
        key: res.chave_api || res.token || `fcdn_live_${Math.random().toString(36).substring(2, 15)}`
      });
      setActionMenuOpenId(null);
    } catch (err: any) {
      alert(err.message || 'Erro ao gerar chave de API para a sub-revenda.');
    }
  };

  const copyKey = () => {
    if (!generatedKey) return;
    navigator.clipboard.writeText(generatedKey.key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6 select-none" onClick={() => setActionMenuOpenId(null)}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-fg tracking-tight">{billingFilter === 'postpaid' ? 'Revendas Pós-pagas' : billingFilter === 'prepaid' ? 'Revendas Pré-pagas' : 'Revendas & Sub-Painéis'}</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            {billingFilter === 'postpaid'
              ? 'Mensalistas: não usam créditos e pagam no fim do mês por cliente ativo.'
              : billingFilter === 'prepaid'
                ? 'Compram créditos antes: cada ativação ou renovação desconta do saldo.'
                : 'Gestão de revendedores subordinados, transferência de créditos e emissão de chaves de API.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => { refreshLiveData(); fetchHierarchy(); }}
            disabled={isLoadingLive}
            className="p-2 bg-canvas hover:bg-raised border border-line rounded-xl text-fg-muted hover:text-fg transition-all disabled:opacity-50"
            title="Atualizar lista"
          >
            <RotateCw className={`w-4 h-4 ${isLoadingLive ? 'animate-spin text-brand' : ''}`} />
          </button>

          {/* View mode toggle - Tree, Cards, Table */}
          <div className="flex items-center border border-line rounded-xl overflow-hidden bg-canvas">
            <button
              onClick={() => handleSetViewMode('tree')}
              className={`p-2 text-xs transition-all flex items-center gap-1 cursor-pointer ${
                viewMode === 'tree' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
              }`}
              title="Árvore Hierárquica Multinível"
            >
              <Network className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px] font-semibold">Árvore</span>
            </button>
            <button
              onClick={() => handleSetViewMode('cards')}
              className={`p-2 text-xs transition-all flex items-center gap-1 cursor-pointer ${
                viewMode === 'cards' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
              }`}
              title="Visualização em Cards"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px] font-semibold">Cards ({resellers.length})</span>
            </button>
            <button
              onClick={() => handleSetViewMode('table')}
              className={`p-2 text-xs transition-all flex items-center gap-1 cursor-pointer ${
                viewMode === 'table' ? 'bg-tint/[0.08] text-fg' : 'text-fg-muted hover:text-fg'
              }`}
              title="Visualização em Tabela"
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px] font-semibold">Tabela ({resellers.length})</span>
            </button>
          </div>

          <Link
            to={billingFilter === 'postpaid' ? '/resellers/add?modo=pos' : '/resellers/add'}
            className="px-4 py-2 bg-brand hover:bg-brand text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-md transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>+ Nova Revenda</span>
          </Link>
        </div>
      </div>

      {/* API Key Notification Banner */}
      {generatedKey && (
        <div className="p-4 bg-brand/10 border border-brand/30 rounded-2xl space-y-2 animate-fade-in">
          <div className="flex items-center justify-between text-xs font-semibold text-brand">
            <span className="flex items-center gap-2">
              <Key className="w-4 h-4" />
              <span>Chave de API gerada para {generatedKey.reseller}</span>
            </span>
            <button onClick={() => setGeneratedKey(null)} className="text-fg-muted hover:text-fg">
              Fechar
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={generatedKey.key}
              className="flex-1 bg-canvas border border-line rounded-xl px-3 py-1.5 text-xs text-fg font-mono"
            />
            <button
              onClick={copyKey}
              className="px-3 py-1.5 bg-brand text-white text-xs font-semibold rounded-xl flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado!' : 'Copiar'}</span>
            </button>
          </div>
          <p className="text-[11px] text-fg-muted">
            Envie esta chave para seu parceiro configurar no WhatsAuto, WhatsApp Bot ou sistema de cobrança.
          </p>
        </div>
      )}

      {/* View Content: Tree vs Cards vs Table */}
      {viewMode === 'tree' ? (
        <HierarchyTree
          data={(() => {
            const h: any = hierarchyData;
            if (!h || !h.arvore || billingFilter === 'all') return hierarchyData;
            const ids = new Set(resellers.map((x: any) => String(x.id)));
            const names = new Set(resellers.map((x: any) => String(x.username || '').toLowerCase()));
            return {
              ...h,
              arvore: {
                ...h.arvore,
                sub_revendas: (h.arvore.sub_revendas || []).filter(
                  (sr: any) => ids.has(String(sr.id)) || names.has(String(sr.username || '').toLowerCase()),
                ),
              },
            };
          })()}
          fallbackResellers={resellers}
          fallbackProfile={profile}
          isLoading={isLoadingLive}
          onRefresh={() => { refreshLiveData(); fetchHierarchy(); }}
          onTransferCredits={(node) => setCreditTarget(node)}
          onManageApiKeys={(node) => setApiKeysTarget(node)}
          onToggleBlock={(node) => toggleBlockReseller(node.id || node.username)}
          onConfigurePricing={(node) => setPricingTarget({ username: node.username, name: node.name })}
          onViewInvoice={(node) => setInvoiceTarget(node.username)}
          onDeleteReseller={(node) => {
            const found = resellers.find(r => r.username.toLowerCase() === node.username.toLowerCase());
            setDeleteTarget(found || {
              id: node.id,
              username: node.username,
              name: node.name,
              credits: Number(node.creditos) || 0,
              status: 'ACTIVE',
              subresellers_count: 0,
              customers_count: 0,
              created_at: ''
            });
          }}
        />
      ) : (
        <>
          {/* Filter Toolbar */}
          <div className="bg-canvas border border-line rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="w-3.5 h-3.5 text-fg-subtle absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar revenda por login ou nome..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-raised border border-line rounded-lg pl-8 pr-3 py-1.5 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-brand"
              />
            </div>

            {/* Quick Credit Filters */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <button
                onClick={() => setCreditFilter('ALL')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  creditFilter === 'ALL'
                    ? 'bg-tint/[0.08] text-fg'
                    : 'bg-raised text-fg-muted hover:text-fg border border-line'
                }`}
              >
                Todas ({resellers.length})
              </button>
              <button
                onClick={() => setCreditFilter('UNLIMITED')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                  creditFilter === 'UNLIMITED'
                    ? 'bg-brand/90 text-white shadow-md'
                    : 'bg-brand/10 text-brand hover:bg-brand/20 border border-brand/30'
                }`}
              >
                <span>∞ Ilimitadas</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-brand/30">{unlimitedCount}</span>
              </button>
              <button
                onClick={() => setCreditFilter('WITH_CREDITS')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  creditFilter === 'WITH_CREDITS'
                    ? 'bg-ok text-white shadow-md'
                    : 'bg-raised text-fg-muted hover:text-white border border-line'
                }`}
              >
                Com Saldo ({withCreditsCount})
              </button>
              <button
                onClick={() => setCreditFilter('ZERO_CREDITS')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  creditFilter === 'ZERO_CREDITS'
                    ? 'bg-danger text-white'
                    : 'bg-raised text-fg-muted hover:text-white border border-line'
                }`}
              >
                Zeradas ({zeroCreditsCount})
              </button>
            </div>
          </div>

          {/* Empty State */}
          {filtered.length === 0 ? (
            <div className="bg-canvas border border-line rounded-2xl p-10 text-center max-w-md mx-auto my-6 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-raised border border-line flex items-center justify-center mx-auto text-fg-muted">
                <Users className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-semibold text-fg">Nenhuma revenda encontrada</p>
                <p className="text-xs text-fg-muted mt-1 leading-relaxed">
                  {isLoadingLive
                    ? 'Sincronizando revendas com o servidor...'
                    : 'Expanda sua rede criando revendedores com controle de créditos e clientes.'}
                </p>
              </div>
              {!isLoadingLive && (
                <div className="pt-2">
                  <Link
                    to={billingFilter === 'postpaid' ? '/resellers/add?modo=pos' : '/resellers/add'}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white transition-all shadow-lg cursor-pointer hover:opacity-90 active:scale-95 bg-brand"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Criar Primeira Revenda</span>
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Barra de Seleção / Contagem */}
              <div className="flex items-center justify-between px-1 py-1 mb-2 bg-canvas border border-line rounded-xl px-3 py-2">
                <label className="flex items-center gap-2 text-xs text-fg-muted hover:text-fg cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && selectedResellerIds.size === filtered.length}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-line-strong bg-raised text-brand focus:ring-0 cursor-pointer"
                  />
                  <span>Selecionar todas as revendas ({filtered.length})</span>
                </label>
                {selectedResellerIds.size > 0 && (
                  <span className="text-xs text-warn font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-warn animate-pulse" />
                    {selectedResellerIds.size} selecionada(s)
                  </span>
                )}
              </div>

              {/* CARDS VIEW (Mobile default & Desktop option) */}
              {(viewMode === 'cards' || window.innerWidth < 768) && (
                <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 ${viewMode === 'table' ? 'md:hidden' : ''}`}>
                  {filtered.map((r) => {
                    const totalClients = customers.filter(c => (c.reseller_username || '').toLowerCase() === r.username.toLowerCase()).length || r.customers_count || 0;
                    const activeClients = customers.filter(c => (c.reseller_username || '').toLowerCase() === r.username.toLowerCase() && isCustomerActive(c) && !c.is_trial).length || r.active_customers_count || Math.max(0, totalClients - (r.clientes_expirados || 0));
                    const partnerAppsCount = customers.filter(c => {
                      if ((c.reseller_username || '').toLowerCase() !== r.username.toLowerCase()) return false;
                      const p = (c.partnerApp || c.partner_app) as any;
                      return Boolean(p && (p.status === 'active' || p.appName || p.app_name));
                    }).length;
                    const isSelected = selectedResellerIds.has(r.id);
                    return (
                      <div
                        key={r.id}
                        className={`bg-canvas border rounded-xl p-4 transition-all group relative ${
                          isSelected ? 'border-warn/50 bg-panel' : 'border-line hover:border-brand/30'
                        }`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* Header: Username & Status */}
                        <div className="flex items-start justify-between mb-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  setSelectedResellerIds(prev => {
                                    const next = new Set(prev);
                                    if (next.has(r.id)) next.delete(r.id);
                                    else next.add(r.id);
                                    return next;
                                  });
                                }}
                                className="w-4 h-4 rounded border-line-strong bg-raised text-brand focus:ring-0 cursor-pointer shrink-0"
                              />
                              <span className="font-semibold text-fg font-mono text-sm truncate">{r.username}</span>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                r.status === 'ACTIVE'
                                  ? 'bg-ok/15 text-ok border-ok/30'
                                  : 'bg-danger/15 text-danger border-danger/30'
                              }`}>
                                {r.status === 'ACTIVE' ? 'ATIVO' : 'BLOQUEADO'}
                              </span>
                              {isResellerUnlimited(r) && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-brand/15 text-brand border-brand/30 flex items-center gap-1 shadow-sm font-sans">
                                  <span className="text-xs leading-none">∞</span> Ilimitado
                                </span>
                              )}
                            </div>
                            {r.name && <p className="text-xs text-fg-muted truncate mt-0.5">{r.name}</p>}
                            {r.linhagem && r.linhagem.length > 1 && (
                              <div className="text-[10px] text-brand tabular-nums mt-1 flex items-center gap-1 truncate" title={r.linhagem.join(' ➔ ')}>
                                <span className="text-[9px] bg-brand/15 px-1.5 py-0.2 rounded border border-brand/30">Linhagem</span>
                                <span className="truncate">{r.linhagem.join(' ➔ ')}</span>
                              </div>
                            )}
                            {r.whatsapp && (
                              <a
                                href={`https://wa.me/${r.whatsapp}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-ok flex items-center gap-1 mt-1 hover:underline"
                              >
                                <Phone className="w-3 h-3" /> {r.whatsapp}
                              </a>
                            )}
                          </div>

                          {/* Action Menu */}
                          <div className="relative shrink-0 ml-2">
                            <button
                              onClick={(e) => { e.stopPropagation(); setActionMenuOpenId(actionMenuOpenId === r.id ? null : r.id); }}
                              className="p-1.5 rounded-lg text-fg-muted hover:text-fg hover:bg-raised transition-all"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {actionMenuOpenId === r.id && (
                              <div className="absolute right-0 top-8 w-52 bg-canvas border border-line rounded-xl shadow-2xl z-50 py-1.5 text-left animate-fade-in">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    copyResellerLoginData(r, e);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer border-b border-line/40"
                                >
                                  <Copy className="w-3.5 h-3.5 text-brand" />
                                  <span>Copiar Dados de Acesso</span>
                                </button>
                                <Link
                                  to={`/customers?reseller=${encodeURIComponent(r.username)}`}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                >
                                  <Users className="w-3.5 h-3.5 text-brand" />
                                  <span>Ver Clientes ({totalClients})</span>
                                </Link>
                                <button
                                  onClick={() => {
                                    setApiKeysTarget(r);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                >
                                  <Key className="w-3.5 h-3.5 text-ok" />
                                  <span>Gerenciar Chaves API</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setCreditTarget(r);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                >
                                  <Coins className="w-3.5 h-3.5 text-warn" />
                                  <span>Recarregar Créditos</span>
                                </button>
                                <button
                                  onClick={() => {
                                    openBillEdit(r);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                >
                                  <DollarSign className="w-3.5 h-3.5 text-ok" />
                                  <span>Valores / Modalidade</span>
                                </button>
                                
                                
                                <button
                                  onClick={() => {
                                    toggleBlockReseller(r.id);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5 text-warn" />
                                  <span>{r.status === 'BLOCKED' ? 'Desbloquear' : 'Bloquear'}</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setDeleteTarget(r);
                                    setActionMenuOpenId(null);
                                  }}
                                  className="w-full px-3 py-2 text-xs text-danger hover:bg-danger/15 flex items-center gap-2 cursor-pointer border-t border-line/60 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-danger" />
                                  <span>Excluir Revenda</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Stats */}
                        <div className="grid grid-cols-2 gap-2 my-3">
                          {isResellerUnlimited(r) ? (
                            <div className="bg-raised p-2.5 rounded-xl border border-brand/30 bg-brand/5 text-center">
                              <span className="text-[10px] text-brand block uppercase font-semibold">Créditos</span>
                              <span className="text-brand font-semibold tabular-nums text-sm inline-flex items-center gap-1">
                                <span className="text-base leading-none">∞</span> Ilimitado
                              </span>
                            </div>
                          ) : (
                            <div className="bg-raised p-2.5 rounded-xl border border-line text-center">
                              <span className="text-[10px] text-fg-muted block uppercase font-semibold">Créditos</span>
                              <span className="text-ok font-semibold tabular-nums text-sm">{r.credits}</span>
                            </div>
                          )}
                          <Link
                            to={`/customers?reseller=${encodeURIComponent(r.username)}`}
                            className="bg-raised hover:bg-raised p-2.5 rounded-xl border border-line text-center transition-all group/stat"
                          >
                            <span className="text-[10px] text-fg-muted block uppercase font-semibold">Clientes Ativos</span>
                            <span className="text-brand font-semibold tabular-nums text-sm">{activeClients}</span>
                            {partnerAppsCount > 0 && (
                              <span className="text-[10px] text-brand font-semibold block mt-0.5">
                                ⚡ {partnerAppsCount} app{partnerAppsCount > 1 ? 's' : ''}
                              </span>
                            )}
                            {totalClients !== activeClients && (
                              <span className="text-[9px] text-fg-muted block font-sans">({totalClients} total)</span>
                            )}
                          </Link>
                        </div>

                        {/* Financial Invoice Pill */}
                        {(() => {
                          const inv = calculateResellerInvoice(r.username);
                          return (
                            <div className="p-2.5 bg-raised border border-line rounded-xl flex items-center justify-between mb-3 text-xs">
                              <div>
                                <div className="text-[10px] text-fg-muted uppercase font-semibold flex items-center gap-1">
                                  <DollarSign className="w-3 h-3 text-ok" />
                                  <span>Fatura Estimada</span>
                                </div>
                                <div className="text-sm font-semibold text-ok tabular-nums mt-0.5">
                                  R$ {inv.total_amount.toFixed(2).replace('.', ',')}
                                  <span className="text-[10px] font-normal text-fg-muted ml-1 font-sans">
                                    ({inv.total_clients} ativos @ R$ {inv.price_per_client.toFixed(2)})
                                  </span>
                                  {inv.total_partner_apps > 0 && (
                                    <div className="text-[10px] text-brand font-semibold mt-0.5">
                                      +{inv.total_partner_apps} app(s) (R$ {inv.subtotal_partner_apps.toFixed(2).replace('.', ',')})
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                
                                
                              </div>
                            </div>
                          );
                        })()}

                        {/* Quick Actions */}
                        <div className="pt-2 border-t border-line flex gap-2">
                          <button
                            type="button"
                            onClick={(e) => copyResellerLoginData(r, e)}
                            className="py-1.5 px-2.5 rounded-lg bg-brand/15 text-brand hover:bg-brand hover:text-fg border border-brand/30 text-[11px] font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                            title="Copiar dados de login da revenda"
                          >
                            {copiedLoginId === r.id ? (
                              <>
                                <Check className="w-3 h-3 text-ok" />
                                <span className="text-ok">Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar Login</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(ev) => copyInvoice(r, ev)}
                            className="px-2.5 py-1.5 rounded-lg bg-ok/15 hover:bg-ok/25 text-ok border border-ok/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            title="Copiar fatura para WhatsApp"
                          >
                            <DollarSign className="w-3 h-3" />
                            <span>Copiar Fatura</span>
                          </button>
                          <button
                            onClick={() => setCreditTarget(r)}
                            className="flex-1 py-1.5 rounded-lg bg-ok/15 text-ok hover:bg-ok hover:text-fg border border-ok/30 text-[11px] font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Coins className="w-3 h-3" />
                            <span>Créditos</span>
                          </button>
                          <button
                            onClick={() => setApiKeysTarget(r)}
                            className="flex-1 py-1.5 rounded-lg bg-brand/15 text-brand hover:bg-brand hover:text-fg border border-brand/30 text-[11px] font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Key className="w-3 h-3" />
                            <span>Chaves API</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TABLE VIEW (Desktop only) */}
              <div className={`bg-canvas border border-line rounded-xl overflow-visible ${viewMode === 'cards' ? 'hidden' : 'hidden md:block'}`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-line text-fg-muted text-[11px] uppercase tracking-wider bg-canvas">
                        <th className="py-3 px-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={filtered.length > 0 && selectedResellerIds.size === filtered.length}
                            onChange={toggleSelectAll}
                            className="w-4 h-4 rounded border-line-strong bg-raised text-brand focus:ring-0 cursor-pointer"
                          />
                        </th>
                        <th className="py-3 px-4 font-semibold">Revendedor / Usuário</th>
                        <th className="py-3 px-4 font-semibold text-center">Créditos</th>
                        <th className="py-3 px-4 font-semibold text-center">Clientes Ativos</th>
                        <th className="py-3 px-4 font-semibold text-center">Fatura Estimada</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60">
                      {filtered.map((r) => {
                        const totalClients = customers.filter(c => (c.reseller_username || '').toLowerCase() === r.username.toLowerCase()).length || r.customers_count || 0;
                        const activeClients = customers.filter(c => (c.reseller_username || '').toLowerCase() === r.username.toLowerCase() && isCustomerActive(c) && !c.is_trial).length || r.active_customers_count || Math.max(0, totalClients - (r.clientes_expirados || 0));
                        const partnerAppsCount = customers.filter(c => {
                          if ((c.reseller_username || '').toLowerCase() !== r.username.toLowerCase()) return false;
                          const p = (c.partnerApp || c.partner_app) as any;
                          return Boolean(p && (p.status === 'active' || p.appName || p.app_name));
                        }).length;
                        const inv = calculateResellerInvoice(r.username);
                        const isSelected = selectedResellerIds.has(r.id);
                        return (
                          <tr key={r.id} className={`hover:bg-raised/50 transition-colors group ${isSelected ? 'bg-raised' : ''}`}>
                            <td className="py-3.5 px-3 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  e.stopPropagation();
                                  setSelectedResellerIds(prev => {
                                    const next = new Set(prev);
                                    if (next.has(r.id)) next.delete(r.id);
                                    else next.add(r.id);
                                    return next;
                                  });
                                }}
                                className="w-4 h-4 rounded border-line-strong bg-raised text-brand focus:ring-0 cursor-pointer"
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-fg font-mono">{r.username}</div>
                              {r.name && <div className="text-[11px] text-fg-muted">{r.name}</div>}
                              {r.linhagem && r.linhagem.length > 1 && (
                                <div className="text-[10px] text-brand tabular-nums mt-0.5 flex items-center gap-1">
                                  <span className="text-[9px] bg-brand/15 px-1 rounded">Rede:</span>
                                  <span>{r.linhagem.join(' ➔ ')}</span>
                                </div>
                              )}
                              {r.whatsapp && <div className="text-[10px] text-ok">{r.whatsapp}</div>}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              {isResellerUnlimited(r) ? (
                                <span className="px-2.5 py-1 rounded-md bg-brand/15 text-brand border border-brand/30 font-semibold tabular-nums text-xs inline-flex items-center gap-1 shadow-xs">
                                  <span className="text-sm leading-none">∞</span> Ilimitado
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-md bg-ok/15 text-ok border border-ok/30 font-semibold tabular-nums text-xs">
                                  {r.credits} Créditos
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <Link
                                to={`/customers?reseller=${encodeURIComponent(r.username)}`}
                                className="px-2.5 py-1 bg-raised hover:bg-brand/15 text-fg hover:text-brand rounded text-[11px] tabular-nums border border-line hover:border-brand/30 transition-all inline-flex items-center gap-1.5"
                                title="Clique para ver os clientes desta revenda"
                              >
                                <Users className="w-3 h-3 text-brand" />
                                <span>{activeClients} ativos</span>
                              </Link>
                              {partnerAppsCount > 0 && (
                                <div className="mt-1">
                                  <span className="px-2 py-0.5 rounded bg-brand/15 text-brand border border-brand/30 text-[10px] font-semibold inline-flex items-center gap-1 shadow-xs" title={`${partnerAppsCount} aplicativo(s) parceiro(s) ativo(s) nesta revenda`}>
                                    <Tv2 className="w-2.5 h-2.5 text-brand" />
                                    <span>{partnerAppsCount} app{partnerAppsCount > 1 ? 's' : ''}</span>
                                  </span>
                                </div>
                              )}
                              {totalClients !== activeClients && (
                                <div className="text-[10px] text-fg-muted mt-0.5">
                                  {totalClients} no total
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <div>
                                <span className="tabular-nums font-semibold text-xs text-ok">
                                  R$ {inv.total_amount.toFixed(2).replace('.', ',')}
                                </span>
                                <div className="text-[10px] text-fg-muted">
                                  {inv.total_clients} ativos @ R$ {inv.price_per_client.toFixed(2)}
                                </div>
                                {inv.total_partner_apps > 0 && (
                                  <div className="text-[10px] text-brand font-semibold mt-0.5">
                                    +{inv.total_partner_apps} app(s) (R$ {inv.subtotal_partner_apps.toFixed(2).replace('.', ',')})
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                r.status === 'ACTIVE'
                                  ? 'bg-ok/15 text-ok border-ok/30'
                                  : 'bg-danger/15 text-danger border-danger/30'
                              }`}>
                                {r.status === 'ACTIVE' ? 'ATIVO' : 'BLOQUEADO'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right relative">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={(e) => copyResellerLoginData(r, e)}
                                  className="px-2 py-1 rounded bg-brand/15 text-brand hover:bg-brand hover:text-fg border border-brand/30 text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
                                  title="Copiar dados de acesso do revendedor"
                                >
                                  {copiedLoginId === r.id ? (
                                    <>
                                      <Check className="w-3 h-3 text-ok" />
                                      <span className="text-ok">Copiado!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>Copiar Login</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(ev) => copyInvoice(r, ev)}
                                  className="px-2.5 py-1.5 rounded-lg bg-ok/15 hover:bg-ok/25 text-ok border border-ok/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  title="Copiar fatura para WhatsApp"
                                >
                                  <DollarSign className="w-3 h-3" />
                                  <span>Copiar Fatura</span>
                                </button>
                                

                                

                                <button
                                  onClick={() => setCreditTarget(r)}
                                  className="px-2 py-1 rounded bg-raised text-fg-muted hover:text-fg border border-line text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
                                  title="Transferir ou recolher créditos"
                                >
                                  <Coins className="w-3 h-3 text-ok" />
                                  <span>Créditos</span>
                                </button>

                                <button
                                  onClick={() => setApiKeysTarget(r)}
                                  className="px-2.5 py-1 rounded bg-brand/15 text-brand hover:bg-brand hover:text-fg border border-brand/30 text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer"
                                  title="Chaves de API para Bots"
                                >
                                  <Key className="w-3 h-3" />
                                  <span>Chaves API</span>
                                </button>

                                <button
                                  onClick={() => setDeleteTarget(r)}
                                  className="p-1.5 rounded bg-raised hover:bg-danger/15 text-fg-muted hover:text-danger border border-line hover:border-danger/30 text-[11px] font-semibold transition-all flex items-center cursor-pointer"
                                  title="Excluir revenda permanentemente"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>

                                <div className="relative">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); setActionMenuOpenId(actionMenuOpenId === r.id ? null : r.id); }}
                                    className="p-1 rounded text-fg-muted hover:text-fg hover:bg-raised transition-all"
                                  >
                                    <MoreVertical className="w-4 h-4" />
                                  </button>

                                  {actionMenuOpenId === r.id && (
                                    <div className="absolute right-0 top-7 w-48 bg-canvas border border-line rounded-xl shadow-2xl z-50 py-1.5 animate-fade-in text-left">
                                      <Link
                                        to={`/customers?reseller=${encodeURIComponent(r.username)}`}
                                        className="w-full px-3 py-1.5 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                      >
                                        <Users className="w-3.5 h-3.5 text-brand" />
                                        <span>Ver Clientes ({totalClients})</span>
                                      </Link>

                                      <button
                                        onClick={() => {
                                          setApiKeysTarget(r);
                                          setActionMenuOpenId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                      >
                                        <Key className="w-3.5 h-3.5 text-brand" />
                                        <span>Chaves de API Bots</span>
                                      </button>

                                      <button
                                        onClick={() => {
                                          openBillEdit(r);
                                          setActionMenuOpenId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                      >
                                        <DollarSign className="w-3.5 h-3.5 text-ok" />
                                        <span>Valores / Modalidade</span>
                                      </button>

                                      <button
                                        onClick={() => {
                                          toggleBlockReseller(r.id);
                                          setActionMenuOpenId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-fg-muted hover:text-fg hover:bg-raised flex items-center gap-2 cursor-pointer"
                                      >
                                        <Ban className="w-3.5 h-3.5 text-warn" />
                                        <span>{r.status === 'BLOCKED' ? 'Desbloquear' : 'Bloquear'}</span>
                                      </button>

                                      <button
                                        onClick={() => {
                                          setDeleteTarget(r);
                                          setActionMenuOpenId(null);
                                        }}
                                        className="w-full px-3 py-1.5 text-xs text-danger hover:bg-danger/15 flex items-center gap-2 cursor-pointer border-t border-line/60 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 text-danger" />
                                        <span>Excluir Revenda</span>
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {/* Modals */}
      {creditTarget && (
        <TransferCreditsModal
          reseller={creditTarget}
          onClose={() => setCreditTarget(null)}
          onSuccess={() => { refreshLiveData(); fetchHierarchy(); }}
        />
      )}

      {apiKeysTarget && (
        <SubresellerApiKeysModal
          reseller={apiKeysTarget}
          onClose={() => setApiKeysTarget(null)}
        />
      )}

      {pricingTarget && (
        <ResellerPricingModal
          reseller={pricingTarget}
          onClose={() => setPricingTarget(null)}
          onSuccess={() => { refreshLiveData(); fetchHierarchy(); }}
        />
      )}

      {invoiceTarget && (
        <ResellerInvoiceModal
          resellerUsername={invoiceTarget}
          onClose={() => setInvoiceTarget(null)}
          onOpenPricing={() => {
            const target = invoiceTarget;
            setInvoiceTarget(null);
            setPricingTarget({ username: target });
          }}
        />
      )}

      {/* Modal de Confirmação para Exclusão de Revenda */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-fade-in select-none" onClick={() => { if (!isDeleting) setDeleteTarget(null); }}>
          <div className="bg-canvas border border-line rounded-2xl w-full max-w-md shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="px-6 py-4 border-b border-line flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-fg text-sm">Excluir Revendedor</h3>
                  <p className="text-[11px] text-fg-muted">Confirmação de exclusão permanente</p>
                </div>
              </div>
              <button
                onClick={() => { setDeleteTarget(null); setDeleteError(null); }}
                className="text-fg-subtle hover:text-fg p-1 rounded-lg transition-colors cursor-pointer"
                disabled={isDeleting}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              <p className="text-xs text-fg-muted leading-relaxed">
                Tem certeza que deseja excluir permanentemente o revendedor <span className="font-mono font-semibold text-fg bg-raised px-1.5 py-0.5 rounded border border-line">{deleteTarget.username}</span>?
              </p>

              <div className="p-3.5 bg-danger/10 border border-danger/20 rounded-xl space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-danger">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>Atenção: Ação irreversível</span>
                </div>
                <p className="text-[11px] text-fg-muted pl-6">
                  Esta revenda perderá o acesso ao painel imediatamente, seus créditos serão revogados e todas as credenciais de API associadas deixarão de funcionar.
                </p>
              </div>

              {deleteError && (
                <div className="p-3 bg-danger/10 border border-danger/30 rounded-xl text-xs text-danger">
                  {deleteError}
                </div>
              )}

              {/* Actions */}
              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => { setDeleteTarget(null); setDeleteError(null); }}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 rounded-xl bg-raised hover:bg-hover text-fg-muted hover:text-fg border border-line text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setIsDeleting(true);
                    setDeleteError(null);
                    const res = await deleteReseller(deleteTarget.username);
                    setIsDeleting(false);
                    if (res.success) {
                      setDeleteTarget(null);
                    } else {
                      setDeleteError(res.message);
                    }
                  }}
                  disabled={isDeleting}
                  className="flex-1 py-2.5 rounded-xl bg-danger hover:bg-danger text-white text-xs font-semibold transition-all shadow-lg disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isDeleting ? 'Excluindo...' : 'Sim, Excluir Revenda'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Floating Bulk Action Bar para Revendas */}
      {selectedResellerIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-panel/95 border border-line-strong backdrop-blur-md rounded-2xl px-5 py-3 shadow-2xl flex items-center gap-3.5 flex-wrap animate-in fade-in slide-in-from-bottom-3 max-w-[95vw]">
          <div className="text-xs text-fg font-medium flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-warn animate-pulse"></span>
            <span><strong className="text-fg font-semibold">{selectedResellerIds.size}</strong> revenda(s) selecionada(s)</span>
          </div>
          <div className="h-4 w-px bg-tint/10 hidden sm:block" />
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setBulkCreditsOpen(true)}
              disabled={bulkActionLoading}
              className="px-3.5 py-1.5 rounded-xl bg-warn hover:bg-warn/90 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md cursor-pointer disabled:opacity-50"
            >
              <Coins className="w-4 h-4" />
              <span>Recarregar Créditos</span>
            </button>

            <button
              type="button"
              onClick={handleBulkCopyZap}
              className="px-3 py-1.5 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 text-[#25D366] border border-[#25D366]/40 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Copiar Zap</span>
            </button>

            <button
              type="button"
              onClick={handleBulkBlock}
              disabled={bulkActionLoading}
              className="px-3 py-1.5 rounded-xl bg-brand/20 hover:bg-brand/30 text-brand border border-brand/40 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Bloquear</span>
            </button>

            <button
              type="button"
              onClick={handleBulkUnblock}
              disabled={bulkActionLoading}
              className="px-3 py-1.5 rounded-xl bg-ok/20 hover:bg-ok/30 text-ok border border-ok/40 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Desbloquear</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedResellerIds(new Set())}
              className="px-2.5 py-1.5 rounded-xl bg-raised hover:bg-[#324155] text-fg-muted hover:text-white text-xs font-semibold transition-all cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>
      )}

      {/* Global Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 bg-canvas border border-warn/40 text-fg rounded-xl shadow-2xl animate-in fade-in slide-in-from-bottom-2">
          <div className="w-6 h-6 rounded-lg bg-warn/20 text-warn flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 stroke-[3]" />
          </div>
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Modal de Recarga em Massa de Revendas */}
      <BulkResellerCreditsModal
        isOpen={bulkCreditsOpen}
        selectedResellers={selectedResellersList}
        onClose={() => setBulkCreditsOpen(false)}
        onComplete={() => {
          setSelectedResellerIds(new Set());
          showToast('Recarga em massa finalizada com sucesso!');
        }}
      />
      {billEdit && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setBillEdit(null)}>
          <form
            onSubmit={saveBillEdit}
            onClick={(ev) => ev.stopPropagation()}
            className="w-full max-w-md bg-panel border border-line rounded-2xl p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold text-fg">Valores &amp; Modalidade — {billEdit.name || billEdit.username}</h3>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-fg-muted">Modalidade</label>
              <select
                value={billMode}
                onChange={(ev) => setBillMode(ev.target.value === 'postpaid' ? 'postpaid' : 'prepaid')}
                className="bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg"
              >
                <option value="prepaid">Pré-pago (Créditos)</option>
                <option value="postpaid">Pós-pago (Mensalista)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-fg-muted">Valor Cobrado (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={billPrice}
                  onChange={(ev) => setBillPrice(ev.target.value)}
                  className="bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg font-mono"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-fg-muted">Regra por Telas</label>
                <select
                  value={String(billScreens)}
                  onChange={(ev) => setBillScreens(Number(ev.target.value) === 2 ? 2 : 1)}
                  className="bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-fg"
                >
                  <option value="1">Valor por 1 tela</option>
                  <option value="2">Valor por até 2 telas</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBillEdit(null)} className="px-3 py-2 text-xs rounded-lg bg-raised text-fg-muted">
                Cancelar
              </button>
              <button type="submit" disabled={billSaving} className="px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-white disabled:opacity-50">
                {billSaving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
