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
// Renovações e meses subsequentes = 0,5 créditos / mês (até fechar a totalidade de 12 meses do app)
export const RENEWAL_PLANS: RenewalPlan[] = [
  {
    months: 1,
    credits: 0.5,
    label: '1 Mês',
    discount: '0,5 crédito / mês'
  },
  {
    months: 3,
    credits: 1.5,
    label: '3 Meses',
    badge: '0,5 cr/mês',
    discount: '1,5 créditos',
    popular: true
  },
  {
    months: 6,
    credits: 3.0,
    label: '6 Meses',
    badge: '0,5 cr/mês',
    discount: '3,0 créditos'
  },
  {
    months: 12,
    credits: 6.0,
    label: '12 Meses (1 Ano)',
    badge: 'Anuidade Completa',
    discount: '6,0 créditos'
  }
];

export function calculateRenewalCredits(months: number): number {
  const m = Math.max(1, Math.round(Number(months) || 1));
  // Cada mês subsequente custa exatamente 0,5 crédito
  return Math.round(m * 0.5 * 10) / 10;
}
