export interface RenewalPlan {
  months: number;
  credits: number;
  label: string;
  badge?: string;
  discount?: string;
  popular?: boolean;
}

// REGRA OFICIAL FAST PRO:
// Criação com App Parceiro = 1 crédito (inclui 1º mês + app parceiro) ou 0,5 crédito se MAC já ativo
// Renovações = 1 crédito / mês por padrão; o custo real vem do pacote da linha (BulkRenewModal).
export const RENEWAL_PLANS: RenewalPlan[] = [
  {
    months: 1,
    credits: 1,
    label: '1 Mês',
    discount: '1 crédito / mês'
  },
  {
    months: 3,
    credits: 3,
    label: '3 Meses',
    badge: '1 cr/mês',
    discount: '3,0 créditos',
    popular: true
  },
  {
    months: 6,
    credits: 6,
    label: '6 Meses',
    badge: '1 cr/mês',
    discount: '6,0 créditos'
  },
  {
    months: 12,
    credits: 12,
    label: '12 Meses (1 Ano)',
    badge: 'Anuidade Completa',
    discount: '12,0 créditos'
  }
];

export function calculateRenewalCredits(months: number, perMonth = 1): number {
  const m = Math.max(1, Math.round(Number(months) || 1));
  return Math.round(m * perMonth * 100) / 100;
}
