import React, { useEffect, useMemo, useState } from 'react';
import { useSigmaStore } from '../../store/SigmaStore';
import { ssmediaService } from '../../services/ssmedia';

type FinTab = 'all' | 'postpaid' | 'prepaid' | 'clients';

const fmt = (v: number) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

const cfgInputCls = 'w-full px-2.5 py-1.5 rounded-lg bg-[#0b0d10] border border-[#243041] text-white font-mono';

/**
 * Previsão de lucro e faturamento: revendas pós-pagas (mensalistas), revendas
 * pré-pagas (créditos) e clientes diretos. Os parâmetros de custo/preço ficam no
 * localStorage do navegador.
 */
export const MonthlyBillingPage: React.FC = () => {
  const { customers, resellers: rList = [] } = useSigmaStore();
  const [ticketVal, setTicketVal] = useState(() => localStorage.getItem('ssmedia_pro_ticket') || '35');
  const [costClientVal, setCostClientVal] = useState(() => localStorage.getItem('ssmedia_pro_cost_client') || '10');
  const [creditPriceVal, setCreditPriceVal] = useState(() => localStorage.getItem('ssmedia_pro_credit_price') || '15');
  const [creditCostVal, setCreditCostVal] = useState(() => localStorage.getItem('ssmedia_pro_credit_cost') || '5');
  const [ppData, setPpData] = useState<any | null>(null);
  const [tabFin, setTabFin] = useState<FinTab>('all');
  const [qCli, setQCli] = useState('');

  useEffect(() => {
    ssmediaService
      .request('/api/v1/billing/postpaid')
      .then((d) => setPpData(d))
      .catch(() => setPpData(null));
  }, []);

  const saveCfg = (key: string, setter: (v: string) => void, value: string) => {
    setter(value);
    localStorage.setItem(key, value);
  };

  const calc = useMemo(() => {
    const tkt = Number(ticketVal) || 0;
    const cCli = Number(costClientVal) || 0;
    const cPr = Number(creditPriceVal) || 0;
    const cCo = Number(creditCostVal) || 0;

    const activeDirect = ((customers || []) as any[]).filter((c) => c.status === 'ACTIVE' || c.status === 'active');
    const cliRows = activeDirect.map((c) => {
      const screens = Math.max(1, Number(c.connections_max || c.max_connections || 1));
      const isSource = Boolean(c.is_source_billing || screens >= 50);
      const dbPrice = c.unit_price_cents != null && Number(c.unit_price_cents) > 0 ? Number(c.unit_price_cents) / 100 : 0;
      const price = dbPrice > 0 ? dbPrice : Number(c.subscription_value || c.price || 0);
      const peak = Number(c.current_month_peak_connections || 0);
      const usedTicket = isSource ? price : price > 0 ? price : tkt;
      const totalPrice = isSource ? Number((peak * usedTicket).toFixed(2)) : usedTicket;
      const cost = isSource ? cCli * peak : cCli * screens;
      return {
        id: c.id,
        name: c.name || c.username,
        username: c.username,
        screens,
        isSource,
        peak,
        unitPrice: usedTicket,
        price: totalPrice,
        hasCustomPrice: price > 0,
        cost,
        profit: totalPrice - cost,
      };
    });
    const directRev = cliRows.reduce((s, x) => s + x.price, 0);
    const directCost = cliRows.reduce((s, x) => s + x.cost, 0);
    const directProfit = directRev - directCost;

    const apiPp: any[] = ppData?.resellers || [];
    const ppRows =
      apiPp.length > 0
        ? apiPp.map((r) => ({
            id: r.user_id,
            name: r.display_name || r.email,
            screens: Number(r.total_screens ?? r.screens_count ?? 0),
            clients: Number(r.clients_count || 0),
            pricePerScreen: Number(r.price_per_screen_cents || 0) / 100,
            screensIncluded: Number(r.billing_screens_included) === 2 ? 2 : 1,
            total: Number(r.total_amount_cents ?? r.total_cents ?? 0) / 100,
          }))
        : (rList as any[])
            .filter((r) => r.billing_mode === 'postpaid')
            .map((r) => ({
              id: r.id,
              name: r.display_name || r.username,
              screens: Number(r.active_screens_count || 0),
              clients: Number(r.active_clients_count || 0),
              pricePerScreen: Number(r.postpaid_price_per_screen_cents || 0) / 100,
              screensIncluded: Number(r.billing_screens_included) === 2 ? 2 : 1,
              total: Number(r.active_billable_amount_cents || 0) / 100,
            }));
    const ppRev = ppRows.reduce((s, x) => s + x.total, 0);
    const ppCost = ppRows.reduce((s, x) => s + x.screens * cCo, 0);
    const ppProfit = ppRev - ppCost;

    const preRows = (rList as any[])
      .filter((r) => r.billing_mode !== 'postpaid')
      .map((r) => {
        const clients = Number(r.active_clients_count || 0);
        const screens = Number(r.active_screens_count || 0);
        const customPrice = Number(r.postpaid_price_per_screen_cents || 0);
        const rev = customPrice > 0 ? Number(r.active_billable_amount_cents || 0) / 100 : clients * cPr;
        const cost = (screens > 0 ? screens : clients) * cCo;
        return {
          id: r.id,
          name: r.display_name || r.username,
          credits: Number(r.credits || 0),
          unlimited: !!r.unlimited_credits,
          clients,
          screens,
          pricePerScreen: customPrice / 100,
          screensIncluded: Number(r.billing_screens_included) === 2 ? 2 : 1,
          rev,
          cost,
          profit: rev - cost,
        };
      });
    const preRev = preRows.reduce((s, x) => s + x.rev, 0);
    const preCost = preRows.reduce((s, x) => s + x.cost, 0);
    const preProfit = preRev - preCost;

    return {
      cliRows,
      directRev,
      directCost,
      directProfit,
      ppRows,
      ppRev,
      ppCost,
      ppProfit,
      preRows,
      preRev,
      preCost,
      preProfit,
      totalRev: directRev + ppRev + preRev,
      totalCost: directCost + ppCost + preCost,
      totalProfit: directProfit + ppProfit + preProfit,
    };
  }, [customers, rList, ppData, ticketVal, costClientVal, creditPriceVal, creditCostVal]);

  const q = qCli.trim().toLowerCase();
  const filteredCli = calc.cliRows.filter(
    (c) => !q || (c.name || '').toLowerCase().includes(q) || (c.username || '').toLowerCase().includes(q),
  );

  const tabs: [FinTab, string][] = [
    ['all', 'Visão Geral'],
    ['postpaid', `Pós-Pago (${calc.ppRows.length})`],
    ['prepaid', `Pré-Pago (${calc.preRows.length})`],
    ['clients', `Lucro por Cliente (${calc.cliRows.length})`],
  ];

  const cfgFields: [string, string, string, (v: string) => void][] = [
    ['Ticket padrão cliente (R$)', 'ssmedia_pro_ticket', ticketVal, setTicketVal],
    ['Custo/tela cliente (R$)', 'ssmedia_pro_cost_client', costClientVal, setCostClientVal],
    ['Venda crédito pré-pago (R$)', 'ssmedia_pro_credit_price', creditPriceVal, setCreditPriceVal],
    ['Custo por crédito/tela (R$)', 'ssmedia_pro_credit_cost', creditCostVal, setCreditCostVal],
  ];

  return (
    <div className="space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-white font-bold text-base">Previsão de Lucro &amp; Faturamento Real</h2>
          <p className="text-xs text-[#6b7a90]">
            Separação completa entre Revendas Pós-pagas, Pré-pagas e Lucro por Cliente Direto
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          {cfgFields.map(([label, key, value, setter]) => (
            <label key={key} className="space-y-1">
              <span className="block text-[#6b7a90]">{label}</span>
              <input
                type="number"
                step="0.5"
                value={value}
                onChange={(ev) => saveCfg(key, setter, ev.target.value)}
                className={cfgInputCls}
              />
            </label>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-[#111319] border border-emerald-500/30">
          <span className="text-[11px] uppercase text-emerald-400 font-bold">Lucro Líquido Total Previsto</span>
          <div className="text-2xl font-bold text-emerald-400 font-mono mt-1">{fmt(calc.totalProfit)}</div>
          <span className="text-[11px] text-[#6b7a90]">
            Receita: {fmt(calc.totalRev)} · Custo: {fmt(calc.totalCost)}
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-[#111319] border border-[#1E202B]">
          <span className="text-[11px] uppercase text-amber-400 font-bold">Lucro Pós-Pago (Mensalistas)</span>
          <div className="text-2xl font-bold text-white font-mono mt-1">{fmt(calc.ppProfit)}</div>
          <span className="text-[11px] text-[#6b7a90]">
            {calc.ppRows.length} revendas · Bruto: {fmt(calc.ppRev)}
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-[#111319] border border-[#1E202B]">
          <span className="text-[11px] uppercase text-blue-400 font-bold">Lucro Pré-Pago (Créditos)</span>
          <div className="text-2xl font-bold text-white font-mono mt-1">{fmt(calc.preProfit)}</div>
          <span className="text-[11px] text-[#6b7a90]">
            {calc.preRows.length} revendas · Bruto: {fmt(calc.preRev)}
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-[#111319] border border-[#1E202B]">
          <span className="text-[11px] uppercase text-purple-400 font-bold">Lucro Clientes Diretos</span>
          <div className="text-2xl font-bold text-white font-mono mt-1">{fmt(calc.directProfit)}</div>
          <span className="text-[11px] text-[#6b7a90]">
            {calc.cliRows.length} ativos · Bruto: {fmt(calc.directRev)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTabFin(k)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
              tabFin === k ? 'bg-[#3b82f6] text-white border-[#3b82f6]' : 'bg-[#111319] text-[#9aa8bc] border-[#1E202B] hover:text-white'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {(tabFin === 'all' || tabFin === 'postpaid') && (
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Previsão de Lucro — Revendas Pós-pagas (Mensalistas)</h3>
            <span className="text-xs font-mono text-emerald-400">{fmt(calc.ppProfit)}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#6b7a90] border-b border-[#1E202B]">
                <tr>
                  <th className="py-2">Revendedor</th>
                  <th className="py-2">Clientes / Telas</th>
                  <th className="py-2">Valor / Tela</th>
                  <th className="py-2 text-right">Bruto (R$)</th>
                  <th className="py-2 text-right">Lucro Previsto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E202B]">
                {calc.ppRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#6b7a90]">
                      Nenhum revendedor pós-pago encontrado.
                    </td>
                  </tr>
                ) : (
                  calc.ppRows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 text-white font-medium">{r.name}</td>
                      <td className="py-2 font-mono">
                        {r.clients} cli · {r.screens} telas
                      </td>
                      <td className="py-2 font-mono">{fmt(r.pricePerScreen)}</td>
                      <td className="py-2 text-right font-mono text-white">{fmt(r.total)}</td>
                      <td className="py-2 text-right font-mono text-emerald-400">
                        {fmt(r.total - r.screens * (Number(creditCostVal) || 0))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tabFin === 'all' || tabFin === 'prepaid') && (
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Previsão de Lucro — Revendas Pré-pagas (Créditos)</h3>
            <span className="text-xs font-mono text-emerald-400">{fmt(calc.preProfit)}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#6b7a90] border-b border-[#1E202B]">
                <tr>
                  <th className="py-2">Revendedor</th>
                  <th className="py-2">Saldo (Créditos)</th>
                  <th className="py-2">Clientes Ativos</th>
                  <th className="py-2 text-right">Receita Est.</th>
                  <th className="py-2 text-right">Lucro Previsto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E202B]">
                {calc.preRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-[#6b7a90]">
                      Nenhum revendedor pré-pago encontrado.
                    </td>
                  </tr>
                ) : (
                  calc.preRows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 text-white font-medium">{r.name}</td>
                      <td className="py-2 font-mono">{r.unlimited ? 'Ilimitado' : r.credits.toFixed(2)}</td>
                      <td className="py-2 font-mono">{r.clients}</td>
                      <td className="py-2 text-right font-mono text-white">{fmt(r.rev)}</td>
                      <td className="py-2 text-right font-mono text-emerald-400">{fmt(r.profit)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tabFin === 'all' || tabFin === 'clients') && (
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Previsão de Lucro por Cliente (Ativos)</h3>
            <input
              type="text"
              value={qCli}
              onChange={(ev) => setQCli(ev.target.value)}
              placeholder="Filtrar cliente..."
              className="px-3 py-1.5 rounded-lg bg-[#0b0d10] border border-[#243041] text-xs text-white"
            />
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[#6b7a90] border-b border-[#1E202B]">
                <tr>
                  <th className="py-2">Cliente</th>
                  <th className="py-2">Telas</th>
                  <th className="py-2 text-right">Cobrado</th>
                  <th className="py-2 text-right">Custo</th>
                  <th className="py-2 text-right">Lucro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E202B]">
                {filteredCli.slice(0, 100).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2">
                      <div className="text-white font-medium">{c.name}</div>
                      <div className="text-[10px] font-mono text-[#6b7a90]">{c.username}</div>
                    </td>
                    <td className="py-2 font-mono">{c.screens}</td>
                    <td className="py-2 text-right font-mono text-white">{fmt(c.price)}</td>
                    <td className="py-2 text-right font-mono text-rose-300">{fmt(c.cost)}</td>
                    <td className={`py-2 text-right font-mono ${c.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {fmt(c.profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
