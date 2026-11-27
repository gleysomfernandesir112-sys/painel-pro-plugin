import React, { useState } from 'react';
import { HierarchyNode } from '../../services/apiService';
import {
  ChevronRight,
  ChevronDown,
  Users,
  Coins,
  Key,
  Ban,
  ShieldCheck,
  Crown,
  UserCheck,
  Layers,
  DollarSign,
  Receipt,
  Trash2
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSigmaStore } from '../../store/SigmaStore';

interface HierarchyNodeItemProps {
  node: HierarchyNode;
  onTransferCredits: (node: HierarchyNode) => void;
  onManageApiKeys: (node: HierarchyNode) => void;
  onToggleBlock: (node: HierarchyNode) => void;
  onConfigurePricing?: (node: HierarchyNode) => void;
  onViewInvoice?: (node: HierarchyNode) => void;
  onDeleteReseller?: (node: HierarchyNode) => void;
}

export const HierarchyNodeItem: React.FC<HierarchyNodeItemProps> = ({
  node,
  onTransferCredits,
  onManageApiKeys,
  onToggleBlock,
  onConfigurePricing,
  onViewInvoice,
  onDeleteReseller
}) => {
  const { calculateResellerInvoice, profile } = useSigmaStore();
  const [isExpanded, setIsExpanded] = useState(true);

  const hasChildren = Array.isArray(node.sub_revendas) && node.sub_revendas.length > 0;
  const isDirectAdmin = node.nivel === 0 && (node.role === 'admin' || profile?.role === 'master');
  const isSelf = (node.username || '').toLowerCase() === (profile?.username || '').toLowerCase();
  const isMasterAccount = profile?.role === 'master' || (profile?.username || '').toLowerCase() === 'admin';

  const getNivelBadge = (nivel: number) => {
    if (node.role === 'admin') {
      return {
        label: 'Master Admin (Nível 0)',
        bg: 'bg-warn/15 text-warn border-warn/30',
        icon: <Crown className="w-3 h-3 text-warn" />
      };
    }
    if (isSelf) {
      return {
        label: isMasterAccount ? 'Master Admin (Titular)' : 'Sua Conta (Titular)',
        bg: isMasterAccount ? 'bg-warn/15 text-warn border-warn/30' : 'bg-brand/15 text-brand border-brand/30',
        icon: isMasterAccount ? <Crown className="w-3 h-3 text-warn" /> : <UserCheck className="w-3 h-3 text-brand" />
      };
    }
    switch (nivel) {
      case 0:
        return {
          label: isMasterAccount ? 'Master Admin (Nível 0)' : 'Minha Revenda (Raiz)',
          bg: isMasterAccount ? 'bg-warn/15 text-warn border-warn/30' : 'bg-brand/15 text-brand border-brand/30',
          icon: isMasterAccount ? <Crown className="w-3 h-3 text-warn" /> : <UserCheck className="w-3 h-3 text-brand" />
        };
      case 1:
        return {
          label: isMasterAccount ? 'Revenda Direta (Nível 1)' : 'Sub-Revenda Direta (Nível 1)',
          bg: 'bg-brand/15 text-brand border-brand/30',
          icon: <UserCheck className="w-3 h-3 text-brand" />
        };
      case 2:
        return {
          label: 'Sub-Revenda (Nível 2)',
          bg: 'bg-ok/15 text-ok border-ok/30',
          icon: <Layers className="w-3 h-3 text-ok" />
        };
      default:
        return {
          label: `Sub-Revenda (Nível ${nivel})`,
          bg: 'bg-brand/15 text-brand border-brand/30',
          icon: <Layers className="w-3 h-3 text-brand" />
        };
    }
  };

  const badge = getNivelBadge(node.nivel);

  return (
    <div className="relative">
      {/* Node Card */}
      <div className={`p-4 bg-panel border border-line rounded-2xl hover:border-brand/40 transition-all ${
        node.status === 'suspended' || node.status === 'blocked' ? 'opacity-70 bg-panel/70' : ''
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left Info */}
          <div className="flex items-start gap-3 min-w-0">
            {hasChildren ? (
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1.5 rounded-lg bg-raised hover:bg-hover text-fg-muted hover:text-fg transition-all shrink-0 mt-0.5"
                title={isExpanded ? 'Recolher ramos' : 'Expandir ramos'}
              >
                {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            ) : (
              <div className="w-7 h-7 rounded-lg bg-raised flex items-center justify-center text-fg-subtle shrink-0 mt-0.5">
                <span className="text-xs font-mono">•</span>
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-fg font-mono text-sm">{node.username}</span>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border flex items-center gap-1 ${badge.bg}`}>
                  {badge.icon}
                  <span>{badge.label}</span>
                </span>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                  node.status === 'active' || node.status === 'ACTIVE'
                    ? 'bg-ok/15 text-ok border-ok/30'
                    : 'bg-danger/15 text-danger border-danger/30'
                }`}>
                  {node.status === 'active' || node.status === 'ACTIVE' ? 'ATIVO' : 'SUSPENSO'}
                </span>
                {node.creditos_ilimitados && node.role !== 'admin' && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold border bg-brand/15 text-brand border-brand/30 flex items-center gap-1 shadow-sm">
                    <span className="text-xs leading-none">∞</span> Ilimitado
                  </span>
                )}
              </div>

              {node.name && node.name !== node.username && (
                <p className="text-xs text-fg-muted truncate mt-0.5">{node.name}</p>
              )}

              {/* Linhagem */}
              {Array.isArray(node.linhagem) && node.linhagem.length > 1 && (
                <div className="text-[11px] text-fg-subtle font-mono mt-1 flex items-center gap-1 truncate">
                  <span>Linhagem:</span>
                  <span className="text-fg-muted">{node.linhagem.join(' ➔ ')}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Metrics & Quick Actions */}
          <div className="flex items-center gap-2 flex-wrap sm:justify-end">
            {/* Credits Counter */}
            <div className={`px-3 py-1 rounded-xl text-center border ${
              node.creditos_ilimitados
                ? 'bg-brand/10 border-brand/30'
                : 'bg-raised border-line'
            }`}>
              <span className={`text-[9px] block uppercase font-semibold ${
                node.creditos_ilimitados ? 'text-brand' : 'text-fg-muted'
              }`}>Créditos</span>
              <span className={`font-semibold tabular-nums text-xs ${
                node.creditos_ilimitados ? 'text-brand font-semibold' : 'text-ok'
              }`}>
                {node.creditos_ilimitados ? '∞ Ilimitado' : `${node.creditos !== undefined ? node.creditos : 0} cr`}
              </span>
            </div>

            {/* Direct Clients Link */}
            <Link
              to={`/customers?reseller=${encodeURIComponent(node.username)}`}
              className="px-3 py-1 bg-raised hover:bg-brand/15 border border-line hover:border-brand/30 rounded-xl text-center transition-all group/link"
              title="Ver clientes deste revendedor"
            >
              <span className="text-[9px] text-fg-muted block uppercase font-semibold">Clientes</span>
              <span className="text-brand font-semibold tabular-nums text-xs flex items-center justify-center gap-1">
                <Users className="w-3 h-3" />
                <span>{node.total_clientes_diretos !== undefined ? node.total_clientes_diretos : ((node as any).stats?.total_clientes || (node as any).total_clientes || node.clientes_diretos?.length || 0)}</span>
              </span>
            </Link>

            {/* Sub-resellers count badge */}
            {((node.total_sub_revendas !== undefined ? node.total_sub_revendas : ((node as any).stats?.total_sub_revendas || (node as any).sub_revendas_filhas || node.sub_revendas?.length || 0)) > 0) && (
              <div className="px-3 py-1 bg-raised border border-line rounded-xl text-center">
                <span className="text-[9px] text-fg-muted block uppercase font-semibold">Rede</span>
                <span className="text-brand font-semibold tabular-nums text-xs">
                  {node.total_sub_revendas !== undefined ? node.total_sub_revendas : ((node as any).stats?.total_sub_revendas || (node as any).sub_revendas_filhas || node.sub_revendas?.length || 0)} sub
                </span>
              </div>
            )}

            {/* Invoice Pill */}
            {!isDirectAdmin && (() => {
              const inv = calculateResellerInvoice(node.username);
              return (
                <div className="px-3 py-1 bg-raised border border-ok/30 rounded-xl text-center">
                  <span className="text-[9px] text-fg-muted block uppercase font-semibold">Fatura</span>
                  <span className="text-ok font-semibold tabular-nums text-xs">
                    R$ {inv.total_amount.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              );
            })()}

            {/* Action Buttons */}
            {!isDirectAdmin && (
              <div className="flex items-center gap-1.5 ml-1">
                {onViewInvoice && (
                  <button
                    onClick={() => onViewInvoice(node)}
                    className="px-2.5 py-1.5 rounded-xl bg-brand/15 hover:bg-brand text-brand hover:text-fg border border-brand/30 text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                    title="Ver Fatura / Extrato"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Fatura</span>
                  </button>
                )}

                {onConfigurePricing && (
                  <button
                    onClick={() => onConfigurePricing(node)}
                    className="p-1.5 rounded-xl bg-raised hover:bg-hover text-ok hover:text-fg border border-line transition-all cursor-pointer"
                    title="Ajustar Preços e Valores"
                  >
                    <DollarSign className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  onClick={() => onTransferCredits(node)}
                  className="px-2.5 py-1.5 rounded-xl bg-ok/15 hover:bg-ok text-ok hover:text-fg border border-ok/30 text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                  title="Transferir ou estornar créditos"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Créditos</span>
                </button>

                <button
                  onClick={() => onManageApiKeys(node)}
                  className="px-2.5 py-1.5 rounded-xl bg-brand/15 hover:bg-brand text-brand hover:text-fg border border-brand/30 text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                  title="Gerenciar Chaves de API para bots"
                >
                  <Key className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Chaves API</span>
                </button>

                <button
                  onClick={() => onToggleBlock(node)}
                  className="p-1.5 rounded-xl bg-raised hover:bg-hover text-fg-muted hover:text-fg border border-line transition-all cursor-pointer"
                  title={node.status === 'active' || node.status === 'ACTIVE' ? 'Bloquear sub-revenda' : 'Desbloquear sub-revenda'}
                >
                  {node.status === 'active' || node.status === 'ACTIVE' ? (
                    <Ban className="w-3.5 h-3.5 text-warn" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-ok" />
                  )}
                </button>

                {onDeleteReseller && !isSelf && !isDirectAdmin && (
                  <button
                    onClick={() => onDeleteReseller(node)}
                    className="p-1.5 rounded-xl bg-raised hover:bg-danger/20 text-fg-muted hover:text-danger border border-line hover:border-danger/30 transition-all cursor-pointer"
                    title="Excluir revenda permanentemente"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Children Nodes (Recursive Sub-Resellers) */}
      {hasChildren && isExpanded && (
        <div className="pl-4 sm:pl-8 mt-3 space-y-3 border-l-2 border-line/80 ml-3.5 relative">
          {node.sub_revendas!.map((child) => (
            <HierarchyNodeItem
              key={child.id || child.username}
              node={child}
              onTransferCredits={onTransferCredits}
              onManageApiKeys={onManageApiKeys}
              onToggleBlock={onToggleBlock}
              onConfigurePricing={onConfigurePricing}
              onViewInvoice={onViewInvoice}
              onDeleteReseller={onDeleteReseller}
            />
          ))}
        </div>
      )}
    </div>
  );
};
