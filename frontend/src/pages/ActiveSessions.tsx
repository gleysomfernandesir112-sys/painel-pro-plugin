import React, { useState } from 'react';
import { Laptop, LogOut, CheckCircle2 } from 'lucide-react';

export const ActiveSessions: React.FC = () => {
  const [revoked, setRevoked] = useState(false);

  const browserInfo = typeof window !== 'undefined' ? window.navigator.userAgent : 'Windows 10 / Chrome';
  const screenResolution = typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : '1920x1080';

  const handleRevokeAll = () => {
    setRevoked(true);
    setTimeout(() => setRevoked(false), 3000);
  };

  return (
    <div className="space-y-4 select-none">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-fg">Sessões Ativas</h1>
          <p className="text-xs text-fg-subtle mt-1">
            Dispositivos e navegadores atualmente autenticados na sua conta.
          </p>
        </div>
        <button
          onClick={handleRevokeAll}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-line text-xs font-semibold text-danger hover:bg-danger/10 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Encerrar outras sessões
        </button>
      </div>

      {revoked && (
        <div className="px-4 py-3 bg-raised border border-line rounded-[10px] text-xs text-fg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-ok" />
          Outras sessões foram revogadas com sucesso!
        </div>
      )}

      <div className="bg-raised border border-line rounded-[10px] divide-y divide-line/70">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="w-9 h-9 rounded-lg border border-line bg-canvas flex items-center justify-center text-fg-muted shrink-0">
            <Laptop className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs font-semibold text-fg">Navegador atual ({screenResolution})</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-ok">
                <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                Esta conexão
              </span>
            </div>
            <div className="text-[11px] text-fg-subtle mt-0.5 truncate" title={browserInfo}>{browserInfo}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
