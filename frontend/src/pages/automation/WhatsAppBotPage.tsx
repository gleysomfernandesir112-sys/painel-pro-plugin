import React, { useState } from 'react';
import { MessageSquare, Save, CheckCircle2 } from 'lucide-react';
import { useSigmaStore } from '../../store/SigmaStore';

export const WhatsAppBotPage: React.FC = () => {
  const { whatsappTemplates, saveWhatsAppTemplates } = useSigmaStore();
  const [tpl, setTpl] = useState(whatsappTemplates);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveWhatsAppTemplates(tpl);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 text-fg-muted font-sans">
      <div className="bg-panel border border-line rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-ok/15 border border-ok/30 flex items-center justify-center text-ok">
          <MessageSquare className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-semibold text-fg">Templates de Mensagens WhatsApp</h1>
          <p className="text-xs text-fg-subtle">
            Variáveis disponíveis: <code>{'{cliente}'}</code>, <code>{'{usuario}'}</code>, <code>{'{senha}'}</code>,{' '}
            <code>{'{vencimento}'}</code>, <code>{'{m3u}'}</code>
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-panel border border-line rounded-2xl p-6 space-y-4">
        {saved && (
          <div className="p-3 rounded-xl bg-ok/10 border border-ok/30 text-xs text-ok flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Templates salvos com sucesso!
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-fg mb-1.5">Boas-vindas / Novo Cliente</label>
          <textarea
            rows={4}
            value={tpl.welcome}
            onChange={(e) => setTpl({ ...tpl, welcome: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg mb-1.5">Lembrete de Vencimento</label>
          <textarea
            rows={3}
            value={tpl.reminder}
            onChange={(e) => setTpl({ ...tpl, reminder: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg mb-1.5">Confirmação de Renovação</label>
          <textarea
            rows={3}
            value={tpl.renewed}
            onChange={(e) => setTpl({ ...tpl, renewed: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl bg-raised border border-line text-xs text-fg focus:outline-none focus:border-brand"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-xs font-semibold text-white flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            Salvar Templates
          </button>
        </div>
      </form>
    </div>
  );
};
