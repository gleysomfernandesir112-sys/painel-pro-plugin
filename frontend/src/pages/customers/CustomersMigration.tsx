import React, { useState, useEffect } from 'react';
import { Upload, RefreshCw, CheckCircle2, Copy, Check } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';
import { getResolvedDnsBaseUrl } from '../../utils/dns';

export const CustomersMigration: React.FC = () => {
  const { packages, servers, bouquets, createCustomer } = useSigmaStore();
  const [rawNames, setRawNames] = useState('');
  const [packageId, setPackageId] = useState('');
  const [serverId, setServerId] = useState('');
  const [bouquetId, setBouquetId] = useState('');
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Array<{ name: string; ok: boolean; info: string }>>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (packages.length > 0 && !packageId) setPackageId(packages[0].id);
  }, [packages, packageId]);

  const handleMigrate = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = rawNames
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    setRunning(true);
    setResults([]);
    const out: Array<{ name: string; ok: boolean; info: string }> = [];
    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    for (const name of names) {
      const res = await createCustomer({
        customer_name: name,
        package_id: packageId || undefined,
        server_id: serverId || undefined,
        bouquet_id: bouquetId || undefined,
      });
      if (res.success && res.line) {
        const lineObj = (res.line as any)?.line || res.line;
        const username = lineObj.username || '';
        const password = (res.line as any)?.initial_secret || lineObj.secret_plain || '';
        const serverBase = getResolvedDnsBaseUrl();
        const m3u = `${serverBase}/get.php?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&type=m3u_plus&output=ts`;
        out.push({ name, ok: true, info: `${username} | ${m3u}` });
      } else {
        out.push({ name, ok: false, info: res.message });
      }
    }

    setResults(out);
    setRunning(false);
  };

  const copyAll = () => {
    const text = results
      .filter((r) => r.ok)
      .map((r) => `${r.name}: ${r.info}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
          <Upload className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Migração & Criação em Lote</h1>
          <p className="text-xs text-[#6b7280]">Crie múltiplos clientes de uma vez informando um nome por linha.</p>
        </div>
      </div>

      <form onSubmit={handleMigrate} className="bg-[#111319] border border-[#1E202B] rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Pacote</label>
            <select
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Servidor</label>
            <select
              value={serverId}
              onChange={(e) => setServerId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
            >
              <option value="">Padrão</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#92929F] mb-1.5">Bouquet</label>
            <select
              value={bouquetId}
              onChange={(e) => setBouquetId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
            >
              <option value="">Sem bouquet</option>
              {bouquets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#92929F] mb-1.5">
            Lista de Clientes (1 nome por linha)
          </label>
          <textarea
            rows={6}
            value={rawNames}
            onChange={(e) => setRawNames(e.target.value)}
            placeholder={'João Silva\nMaria Oliveira\nCarlos Souza'}
            className="w-full px-4 py-3 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white focus:outline-none focus:border-[#009EF7]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={running}
            className="px-5 py-2.5 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white flex items-center gap-2 disabled:opacity-50"
          >
            {running && <RefreshCw className="w-4 h-4 animate-spin" />}
            Executar Importação em Lote
          </button>
        </div>
      </form>

      {results.length > 0 && (
        <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Resultado ({results.filter((r) => r.ok).length}/{results.length} criados)
            </div>
            <button
              onClick={copyAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161822] border border-[#232634] text-xs text-white"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copiado!' : 'Copiar M3Us'}
            </button>
          </div>
          <div className="space-y-1.5 text-xs max-h-64 overflow-y-auto">
            {results.map((r, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl border ${
                  r.ok ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                }`}
              >
                <strong>{r.name}:</strong> <span className="font-mono break-all">{r.info}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
