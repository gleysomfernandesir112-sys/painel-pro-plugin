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
      const key = c.package_name || c.package || 'Sem plano';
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
    <div className="space-y-6 text-fg-muted font-sans">
      <div className="bg-panel border border-line rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-brand/15 border border-brand/30 flex items-center justify-center text-brand">
          <BarChart3 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold text-fg">Estatísticas de Clientes & Linhas</h1>
          <p className="text-xs text-fg-subtle">Visão analítica de retenção, vencimentos e distribuição.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-panel border border-line rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-fg-subtle">
            <span>Taxa de Retenção</span>
            <TrendingUp className="w-4 h-4 text-ok" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-ok">{stats.retention}%</div>
        </div>
        <div className="bg-panel border border-line rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-fg-subtle">
            <span>Ativos</span>
            <CheckCircle2 className="w-4 h-4 text-brand" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-fg">{stats.active}</div>
        </div>
        <div className="bg-panel border border-line rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-fg-subtle">
            <span>Vencem em 7 dias</span>
            <Clock className="w-4 h-4 text-warn" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-warn">{stats.d7}</div>
        </div>
        <div className="bg-panel border border-line rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-fg-subtle">
            <span>Vencidos</span>
            <AlertTriangle className="w-4 h-4 text-danger" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-danger">{stats.expired}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-panel border border-line rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-fg">Distribuição por Status</h2>
          {[
            { label: 'Ativos', count: stats.active, color: 'bg-ok' },
            { label: 'Testes', count: stats.trial, color: 'bg-brand' },
            { label: 'Vencidos', count: stats.expired, color: 'bg-danger' },
            { label: 'Bloqueados', count: stats.blocked, color: 'bg-slate-500' },
          ].map((row) => (
            <div key={row.label} className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-fg font-medium">{row.label}</span>
                <span>
                  {row.count} ({pct(row.count)}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-raised overflow-hidden">
                <div className={`h-full ${row.color}`} style={{ width: `${pct(row.count)}%` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="bg-panel border border-line rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-fg">Janela de Vencimentos</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-raised border border-line">
              <div className="text-fg-subtle">Próximas 24h</div>
              <div className="text-xl font-semibold text-danger mt-1">{stats.d1}</div>
            </div>
            <div className="p-3 rounded-xl bg-raised border border-line">
              <div className="text-fg-subtle">Próximos 3 dias</div>
              <div className="text-xl font-semibold text-warn mt-1">{stats.d3}</div>
            </div>
            <div className="p-3 rounded-xl bg-raised border border-line">
              <div className="text-fg-subtle">Próximos 7 dias</div>
              <div className="text-xl font-semibold text-brand mt-1">{stats.d7}</div>
            </div>
            <div className="p-3 rounded-xl bg-raised border border-line">
              <div className="text-fg-subtle">Próximos 30 dias</div>
              <div className="text-xl font-semibold text-fg mt-1">{stats.d30}</div>
            </div>
          </div>

          <div className="pt-2 border-t border-line">
            <div className="text-xs font-semibold text-fg mb-2 flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-brand" />
              Por Pacote ({packages.length} disponíveis)
            </div>
            <div className="space-y-1.5 text-xs">
              {stats.byPackage.slice(0, 5).map(([name, count]) => (
                <div key={name} className="flex justify-between text-fg-muted">
                  <span>{name}</span>
                  <span className="font-semibold text-fg">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
