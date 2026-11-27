import React, { useState } from 'react';
import { useSigmaStore } from '../store/SigmaStore';
import { ShieldCheck, ShieldAlert, Smartphone, Send, Mail, CheckCircle2, Lock } from 'lucide-react';

export const AccountSecurity: React.FC = () => {
  const { profile, setTwoFactor } = useSigmaStore();
  const [selectedMethod, setSelectedMethod] = useState<'app' | 'telegram' | 'email'>('app');

  const handleToggle2FA = () => {
    setTwoFactor(!profile.two_factor_enabled);
  };

  return (
    <div className="space-y-6 select-none">
      <div>
        <h1 className="text-xl font-semibold text-fg tracking-tight">Segurança da Conta & 2FA</h1>
        <p className="text-xs text-fg-muted mt-1">
          Proteja seu painel administrativo com verificação em duas etapas e logs de auditoria.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 2FA Status Card */}
        <div className="bg-canvas border border-line rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-sm font-semibold text-fg">Status do 2FA</h2>
            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
              profile.two_factor_enabled
                ? 'bg-ok/15 text-ok border-ok/30'
                : 'bg-danger/15 text-danger border-danger/30'
            }`}>
              {profile.two_factor_enabled ? 'Ativado' : 'Desativado'}
            </span>
          </div>

          <p className="text-xs text-fg-muted">
            A autenticação de dois fatores adiciona uma camada extra de segurança à sua conta exigindo um código de verificação a cada login.
          </p>

          <button
            onClick={handleToggle2FA}
            className={`w-full py-2.5 rounded-lg text-xs font-semibold transition-all ${
              profile.two_factor_enabled
                ? 'bg-danger text-white hover:bg-danger'
                : 'bg-brand text-white hover:bg-brand-hover'
            }`}
          >
            {profile.two_factor_enabled ? 'Desativar 2FA' : 'Ativar Proteção 2FA'}
          </button>
        </div>

        {/* 2FA Methods */}
        <div className="lg:col-span-2 bg-canvas border border-line rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-fg">Métodos de Verificação Disponíveis</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div
              onClick={() => setSelectedMethod('app')}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                selectedMethod === 'app'
                  ? 'bg-brand/10 border-brand'
                  : 'bg-raised border-line hover:border-line'
              }`}
            >
              <Smartphone className="w-5 h-5 text-brand mb-2" />
              <div className="text-xs font-semibold text-fg">Aplicativo Authenticator</div>
              <div className="text-[11px] text-fg-muted mt-1">Google Auth, Authy ou 1Password</div>
            </div>

            <div
              onClick={() => setSelectedMethod('telegram')}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                selectedMethod === 'telegram'
                  ? 'bg-brand/10 border-brand'
                  : 'bg-raised border-line hover:border-line'
              }`}
            >
              <Send className="w-5 h-5 text-brand mb-2" />
              <div className="text-xs font-semibold text-fg">Telegram Bot</div>
              <div className="text-[11px] text-fg-muted mt-1">Receba códigos via Telegram Bot</div>
            </div>

            <div
              onClick={() => setSelectedMethod('email')}
              className={`p-4 rounded-xl border cursor-pointer transition-all ${
                selectedMethod === 'email'
                  ? 'bg-brand/10 border-brand'
                  : 'bg-raised border-line hover:border-line'
              }`}
            >
              <Mail className="w-5 h-5 text-brand mb-2" />
              <div className="text-xs font-semibold text-fg">E-mail Cadastrado</div>
              <div className="text-[11px] text-fg-muted mt-1">Códigos enviados por e-mail</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
