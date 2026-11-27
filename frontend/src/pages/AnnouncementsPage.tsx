import React, { useState, useEffect, useMemo } from 'react';
import { useSigmaStore } from '../store/SigmaStore';
import { apiService } from '../services/apiService';
import { isPanelMaster } from '../utils/panelAuth';
import {
  Megaphone,
  Plus,
  Trash2,
  Pin,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Info,
  X
} from 'lucide-react';

interface Announcement {
  id: string;
  title: string;
  body: string;
  type: 'info' | 'warning' | 'success';
  pinned: boolean;
  created_at: string;
  author: string;
}

export const AnnouncementsPage: React.FC = () => {
  const { profile } = useSigmaStore();
  const isMaster = isPanelMaster(profile?.username, profile);

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [type, setType] = useState<'info' | 'warning' | 'success'>('info');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadAnnouncements = async () => {
    setLoading(true);
    try {
      const list = await apiService.getAnnouncements();
      setAnnouncements(Array.isArray(list) ? list : []);
    } catch {
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnnouncements();
  }, []);

  const sortedAnnouncements = useMemo(() => {
    return [...announcements].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return 0;
    });
  }, [announcements]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setFeedback({ ok: false, text: 'Preencha o título e a mensagem do comunicado.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiService.createAnnouncement({
        title: title.trim(),
        body: body.trim(),
        type,
        pinned,
        author: profile?.name || profile?.username || 'Admin'
      });
      if (res?.announcements) {
        setAnnouncements(res.announcements);
      } else {
        await loadAnnouncements();
      }
      setTitle('');
      setBody('');
      setPinned(false);
      setShowForm(false);
      setFeedback({ ok: true, text: 'Comunicado publicado e salvo no SSMedia com sucesso!' });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Erro ao publicar comunicado.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await apiService.deleteAnnouncement(id);
      if (res?.announcements) {
        setAnnouncements(res.announcements);
      } else {
        setAnnouncements((prev) => prev.filter((a) => String(a.id) !== String(id)));
      }
      setFeedback({ ok: true, text: 'Comunicado removido do SSMedia.' });
    } catch (err: any) {
      setFeedback({ ok: false, text: err?.message || 'Erro ao remover comunicado.' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5 text-[#9aa8bc] font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#14181f] border border-[#243041] rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#3b82f6]/15 border border-[#3b82f6]/30 flex items-center justify-center text-[#3b82f6] shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">Mural de Comunicados & Avisos</h1>
            <p className="text-xs text-[#9aa8bc] mt-0.5">
              Avisos oficiais, atualizações e comunicados salvos diretamente no SSMedia para toda a rede.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadAnnouncements}
            className="px-3 py-2 rounded-xl bg-[#0b0d10] hover:bg-[#1a1f29] border border-[#243041] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#3b82f6]' : ''}`} />
            <span>Atualizar</span>
          </button>

          {isMaster && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="px-4 py-2 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-blue-500/20"
            >
              {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showForm ? 'Fechar Editor' : 'Novo Comunicado'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Formulário de Criação (Somente Admin) */}
      {isMaster && showForm && (
        <form onSubmit={handleCreate} className="bg-[#14181f] border border-[#3b82f6]/40 rounded-2xl p-5 space-y-4 animate-fade-in">
          <div className="flex items-center justify-between border-b border-[#243041] pb-3">
            <h2 className="text-sm font-bold text-white">Publicar Novo Comunicado no SSMedia</h2>
            <span className="text-[11px] text-[#3b82f6] font-semibold">Visível para você e suas revendas</span>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-white mb-1">Título do Comunicado</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Manutenção programada ou novidade no servidor..."
                className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#6b7a90] outline-none focus:border-[#3b82f6]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white mb-1">Mensagem Completa</label>
              <textarea
                rows={4}
                required
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Escreva os detalhes do comunicado..."
                className="w-full bg-[#0b0d10] border border-[#243041] rounded-xl p-3.5 text-xs text-white placeholder-[#6b7a90] outline-none focus:border-[#3b82f6]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-[#9aa8bc]">Categoria:</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as 'info' | 'warning' | 'success')}
                    className="bg-[#0b0d10] border border-[#243041] rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#3b82f6]"
                  >
                    <option value="info">Informativo</option>
                    <option value="warning">Atenção / Alerta</option>
                    <option value="success">Novidade / Atualização</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="rounded border-[#243041]"
                  />
                  <span>Fixar no topo do mural</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Salvando no SSMedia...' : 'Publicar Comunicado'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Lista de Comunicados */}
      {loading ? (
        <div className="bg-[#14181f] border border-[#243041] rounded-2xl p-10 text-center text-xs text-[#9aa8bc]">
          <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#3b82f6]" />
          Carregando comunicados do SSMedia...
        </div>
      ) : sortedAnnouncements.length === 0 ? (
        <div className="bg-[#14181f] border border-[#243041] rounded-2xl p-10 text-center space-y-2">
          <Megaphone className="w-8 h-8 text-[#6b7a90] mx-auto" />
          <h3 className="text-sm font-bold text-white">Nenhum comunicado publicado</h3>
          <p className="text-xs text-[#9aa8bc] max-w-md mx-auto">
            {isMaster
              ? 'Clique em "Novo Comunicado" acima para publicar um aviso oficial salvo no SSMedia.'
              : 'Os comunicados e avisos publicados pela administração aparecerão aqui.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedAnnouncements.map((ann) => {
            const badgeStyle =
              ann.type === 'warning'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : ann.type === 'success'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-blue-500/15 text-blue-300 border-blue-500/30';
            const badgeLabel =
              ann.type === 'warning' ? 'Atenção' : ann.type === 'success' ? 'Novidade' : 'Informativo';

            return (
              <div
                key={ann.id}
                className={`bg-[#14181f] border rounded-2xl p-5 flex items-start justify-between gap-4 transition-all ${
                  ann.pinned ? 'border-[#3b82f6]/50 shadow-sm' : 'border-[#243041]'
                }`}
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeStyle}`}>
                      {badgeLabel}
                    </span>
                    {ann.pinned && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#3b82f6]/20 text-[#60a5fa] border border-[#3b82f6]/40 flex items-center gap-1">
                        <Pin className="w-2.5 h-2.5" /> Fixado
                      </span>
                    )}
                    <h3 className="text-sm font-bold text-white">{ann.title}</h3>
                  </div>

                  <p className="text-xs text-[#cbd5e1] leading-relaxed whitespace-pre-line">{ann.body}</p>

                  <div className="flex items-center gap-3 text-[11px] text-[#6b7a90] pt-1">
                    <span className="flex items-center gap-1">
                      <Info className="w-3 h-3" /> Por {ann.author || 'Admin'}
                    </span>
                    <span>•</span>
                    <span>{ann.created_at}</span>
                  </div>
                </div>

                {isMaster && (
                  <button
                    type="button"
                    onClick={() => handleDelete(ann.id)}
                    className="p-2 rounded-xl text-[#9aa8bc] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                    title="Remover comunicado"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
