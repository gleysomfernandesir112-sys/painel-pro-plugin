import React, { useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { useSigmaStore } from '../store/SigmaStore';

export const AnnouncementsPage: React.FC = () => {
  const { announcements, addAnnouncement, removeAnnouncement } = useSigmaStore();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<'info' | 'warning' | 'success'>('info');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    addAnnouncement({ title: title.trim(), message: message.trim(), type });
    setTitle('');
    setMessage('');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#009EF7]/15 border border-[#009EF7]/30 flex items-center justify-center text-[#009EF7]">
          <Bell className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-base font-bold text-white">Mural de Avisos</h1>
          <p className="text-xs text-[#6b7280]">Notas operacionais e comunicados rápidos da sua equipe.</p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="bg-[#111319] border border-[#1E202B] rounded-2xl p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título do aviso"
            className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
          >
            <option value="info">Informativo</option>
            <option value="warning">Alerta</option>
            <option value="success">Novidade</option>
          </select>
        </div>
        <textarea
          rows={2}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Escreva o comunicado..."
          className="w-full px-3.5 py-2 rounded-xl bg-[#161822] border border-[#232634] text-xs text-white"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#009EF7] hover:bg-[#0086d1] text-xs font-semibold text-white inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Publicar Aviso
          </button>
        </div>
      </form>

      <div className="space-y-3">
        {announcements.length === 0 ? (
          <div className="bg-[#111319] border border-[#1E202B] rounded-2xl p-8 text-center text-xs text-[#6b7280]">
            Nenhum aviso publicado ainda.
          </div>
        ) : (
          announcements.map((a) => (
            <div
              key={a.id}
              className="bg-[#111319] border border-[#1E202B] rounded-2xl p-4 flex items-start justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      a.type === 'warning'
                        ? 'bg-amber-500/15 text-amber-400'
                        : a.type === 'success'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-[#009EF7]/15 text-[#009EF7]'
                    }`}
                  >
                    {a.type}
                  </span>
                  <h3 className="text-sm font-bold text-white">{a.title}</h3>
                </div>
                <p className="text-xs text-[#9aa8bc] mt-1.5 whitespace-pre-line">{a.message}</p>
                <div className="text-[10px] text-[#6b7280] mt-2">
                  {new Date(a.createdAt).toLocaleString('pt-BR')}
                </div>
              </div>
              <button
                onClick={() => removeAnnouncement(a.id)}
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
