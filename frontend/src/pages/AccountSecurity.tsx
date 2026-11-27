import React, { useState } from 'react';
import { useSigmaStore } from '../store/SigmaStore';
import { Smartphone, Send, Mail } from 'lucide-react';

const METHODS = [
  { id: 'app' as const, icon: Smartphone, title: 'Aplicativo Authenticator', desc: 'Google Auth, Authy ou 1Password' },
  { id: 'telegram' as const, icon: Send, title: 'Telegram Bot', desc: 'Receba códigos via Telegram Bot' },
  { id: 'email' as const, icon: Mail, title: 'E-mail Cadastrado', desc: 'Códigos enviados por e-mail' },
];

export const AccountSecurity: React.FC = () => {
  const { profile, setTwoFactor } = useSigmaStore();
  const [selectedMethod, setSelectedMethod] = useState<'app' | 'telegram' | 'email'>('app');
  const enabled = !!profile.two_factor_enabled;

  return (
    <div className="space-y-4 select-none">
      <div>
        <h1 className="text-xl font-semibold text-fg">Segurança da Conta & 2FA</h1>
        <p className="text-xs text-fg-subtle mt-1">
          Proteja seu painel administrativo com verificação em duas etapas e logs de auditoria.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <section className="bg-raised border border-line rounded-[10px] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">Status do 2FA</h2>
            <span className={`inline-flex items-center gap-1.5 text-[11px] ${enabled ? 'text-ok' : 'text-fg-muted'}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${enabled ? 'bg-ok' : 'bg-danger'}`} />
              {enabled ? 'Ativado' : 'Desativado'}
            </span>
          </div>
          <p className="text-xs text-fg-muted leading-relaxed">
            A autenticação de dois fatores adiciona uma camada extra de segurança à sua conta exigindo um código de verificação a cada login.
          </p>
          <button
            onClick={() => setTwoFactor(!enabled)}
            className={
              enabled
                ? 'w-full px-3.5 py-2 rounded-lg border border-line text-xs font-semibold text-danger hover:bg-danger/10 cursor-pointer'
                : 'w-full px-3.5 py-2 rounded-lg bg-brand text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer'
            }
          >
            {enabled ? 'Desativar 2FA' : 'Ativar Proteção 2FA'}
          </button>
        </section>

        <section className="lg:col-span-2 bg-raised border border-line rounded-[10px] p-4 space-y-4">
          <h2 className="text-sm font-semibold text-fg">Métodos de Verificação Disponíveis</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {METHODS.map(({ id, icon: Icon, title, desc }) => {
              const active = selectedMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedMethod(id)}
                  aria-pressed={active}
                  className={`text-left p-3.5 rounded-[10px] border transition-colors cursor-pointer ${
                    active ? 'bg-tint/[0.05] border-line-strong' : 'bg-canvas border-line hover:border-line-strong'
                  }`}
                >
                  <Icon className={`w-4 h-4 mb-2 ${active ? 'text-fg' : 'text-fg-subtle'}`} strokeWidth={1.75} />
                  <div className="text-xs font-semibold text-fg">{title}</div>
                  <div className="text-[11px] text-fg-subtle mt-0.5">{desc}</div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
