import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, AlertTriangle, Clock, Users, TrendingUp } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const CustomersStatistics: React.FC = () => {
  const { customers, packages } = useSigmaStore();

  const stats = useMemo(() => {
    const total = customers.length;
    const active = customers.filter((c) => c.status === 'ACTIVE').length;
    const trial = customers.filter((c) => c.status === 'TRIAL').length;
    const expired = customers.filter((c) => c.status === 'EXPIRED').length;
    const blocked = customers.filter((c) => c.status === 'BLOCKED').length;
    const retention = total > 0 ? ((active / total) * 100).toFixed(1) : '0.0';

    const now = Date.now();
    const d1 = customers.filter((c) => {
      const t = new Date(c.expires_at).getTime();
      return t >= now && t <= now + 86400 * 1000;
    }).length;
    const d3 = customers.filter((c) => {
      const t = new Date(c.expires_at).getTime();
      return t >= now && t <= now + 3 * 86400 * 1000;
    }).length;
    const d7 = customers.filter((c) => {
      const t = new Date(c.expires_at).getTime();
      return t >= now && t <= now + 7 * 86400 * 1000;
    }).length;
    const d30 = customers.filter((c) => {
      const t = new Date(c.expires_at).getTime();
      return t >= now && t <= now + 30 * 86400 * 1000;
    }).length;

    const byPackage = new Map<string, number>();
    for (const c of customers) {
      const key = c.package_name || c.package || 'Padrão';
      byPackage.set(key, (byPackage.get(key) || 0) + 1);
    }

    return {
      total,
      active,
      trial,
      expired,
      blocked,
      retention,
      d1,
      d3,
      d7,
      d30,
      byPackage: Array.from(byPackage.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [customers]);

  const pct = (n: number) => (stats.total > 0 ? Math.round((n / stats.total) * 100) : 0);

  return (
    <div className="space-y-6 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
          <BarChart3 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Estatísticas de Clientes & Linhas</h1>
          <p className="text-xs text-[#6b7280]">Visão analítica de retenção, vencimentos e distribuição.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Taxa de Retenção</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">{stats.retention}%</div>
        </div>
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Ativos</span>
            <CheckCircle2 className="w-4 h-4 text-[#009EF7]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{stats.active}</div>
        </div>
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Vencem em 7 dias</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-400">{stats.d7}</div>
        </div>
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6b7280]">
            <span>Vencidos</span>
            <AlertTriangle className="w-4 h-4 text-[#F1416C]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#F1416C]">{stats.expired}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Distribuição por Status</h2>
          {[
            { label: 'Ativos', count: stats.active, color: 'bg-emerald-500' },
            { label: 'Testes', count: stats.trial, color: 'bg-blue-500' },
            { label: 'Vencidos', count: stats.expired, color: 'bg-rose-500' },
            { label: 'Bloqueados', count: stats.blocked, color: 'bg-slate-500' },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-white font-medium">{row.label}</span>
                <span>
                  {row.count} ({pct(row.count)}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#1B1D24] overflow-hidden">
                <div className={`h-full ${row.color}`} style={{ width: `${pct(row.count)}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Janela de Vencimentos</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-[#161822] border border-[#232634]">
              <div className="text-[#6b7280]">Próximas 24h</div>
              <div className="text-xl font-bold text-rose-400 mt-1">{stats.d1}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#161822] border border-[#232634]">
              <div className="text-[#6b7280]">Próximos 3 dias</div>
              <div className="text-xl font-bold text-amber-400 mt-1">{stats.d3}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#161822] border border-[#232634]">
              <div className="text-[#6b7280]">Próximos 7 dias</div>
              <div className="text-xl font-bold text-[#009EF7] mt-1">{stats.d7}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#161822] border border-[#232634]">
              <div className="text-[#6b7280]">Próximos 30 dias</div>
              <div className="text-xl font-bold text-white mt-1">{stats.d30}</div>
            </div>
          </div>

          <div className="pt-2 border-t border-[#1E202B]">
            <div className="text-xs font-semibold text-white mb-2 flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-[#009EF7]" />
              Por Pacote ({packages.length} disponíveis)
            </div>
            <div className="space-y-1.5 text-xs">
              {stats.byPackage.slice(0, 5).map(([name, count]) => (
                <div key={name} className="flex justify-between text-[#9aa8bc]">
                  <span>{name}</span>
                  <span className="font-semibold text-white">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
