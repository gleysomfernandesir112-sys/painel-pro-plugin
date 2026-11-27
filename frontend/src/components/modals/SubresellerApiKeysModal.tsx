import React, { useState, useEffect } from 'react';
import { apiService, SubresellerApiKey } from '../../services/apiService';
import { X, Key, Plus, Trash2, Copy, Check, ShieldCheck, AlertCircle, RefreshCw } from 'lucide-react';

interface SubresellerApiKeysModalProps {
  reseller: {
    username: string;
    name?: string;
  };
  onClose: () => void;
}

export const SubresellerApiKeysModal: React.FC<SubresellerApiKeysModalProps> = ({
  reseller,
  onClose
}) => {
  const [keys, setKeys] = useState<SubresellerApiKey[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchKeys = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await apiService.listSubresellerApiKeys(reseller.username);
      setKeys(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Erro ao listar chaves de API.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchKeys();
  }, [reseller.username]);

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    try {
      const res = await apiService.generateSubresellerApiKey(
        reseller.username,
        newKeyName.trim() || 'Chave WhatsApp Bot'
      );
      const generated = res.chave_api || res.key || res.token;
      if (generated) {
        setCreatedKey(generated);
      }
      setNewKeyName('');
      await fetchKeys();
    } catch (err: any) {
      setError(err.message || 'Erro ao emitir nova chave de API.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRevokeKey = async (keyId: string) => {
    if (!confirm('Tem certeza que deseja revogar esta chave de API? Bots configurados com ela perderão acesso imediatamente.')) {
      return;
    }
    try {
      await apiService.revokeSubresellerApiKey(keyId);
      await fetchKeys();
    } catch (err: any) {
      alert(err.message || 'Erro ao revogar chave de API.');
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-fade-in select-none">
      <div className="bg-raised border border-line rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand/15 flex items-center justify-center text-brand">
              <Key className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-fg text-sm">Chaves de API para Bots & Integrações</h3>
              <p className="text-[11px] text-fg-muted">Sub-Revenda: <span className="text-fg font-mono">{reseller.username}</span></p>
            </div>
          </div>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 bg-danger/10 border border-danger/30 rounded-xl text-xs text-danger flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* New Key Alert Banner */}
          {createdKey && (
            <div className="p-3.5 bg-ok/10 border border-ok/30 rounded-xl space-y-2 animate-fade-in">
              <div className="flex items-center justify-between text-xs font-semibold text-ok">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Nova Chave Emitida com Sucesso!</span>
                </span>
                <button onClick={() => setCreatedKey(null)} className="text-fg-muted hover:text-fg text-[11px]">
                  Fechar
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdKey}
                  className="flex-1 bg-panel border border-line rounded-lg px-2.5 py-1.5 text-xs text-fg font-mono"
                />
                <button
                  onClick={() => copyToClipboard(createdKey, 'new_key')}
                  className="px-3 py-1.5 bg-ok text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  {copiedKeyId === 'new_key' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKeyId === 'new_key' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <p className="text-[10px] text-fg-muted">
                Envie esta chave para configurar no WhatsAuto, WhatsApp Bot ou sistema de cobrança.
              </p>
            </div>
          )}

          {/* Form to generate new key */}
          <form onSubmit={handleGenerateKey} className="flex gap-2">
            <input
              type="text"
              placeholder="Identificação da chave (ex: WhatsAuto Bot)..."
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              className="flex-1 bg-raised border border-line rounded-xl px-3.5 py-2 text-xs text-fg placeholder-fg-subtle focus:outline-none focus:border-brand"
            />
            <button
              type="submit"
              disabled={isGenerating}
              className="px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isGenerating ? 'Gerando...' : 'Emitir Chave'}</span>
            </button>
          </form>

          {/* Existing Keys List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-fg-muted uppercase tracking-wider font-semibold">
              <span>Chaves Ativas do Parceiro</span>
              <button onClick={fetchKeys} className="hover:text-fg p-1" title="Atualizar lista">
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {isLoading ? (
              <div className="p-6 text-center text-xs text-fg-subtle">Carregando chaves...</div>
            ) : keys.length === 0 ? (
              <div className="p-6 bg-raised rounded-xl border border-line text-center text-xs text-fg-subtle">
                Nenhuma chave de API emitida ainda para esta sub-revenda.
              </div>
            ) : (
              keys.map((k) => (
                <div key={k.id || k.key} className="p-3 bg-raised border border-line rounded-xl flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-fg text-xs font-semibold truncate">{k.name || 'Chave API'}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-ok/15 text-ok border border-ok/30">
                        {k.status || 'ATIVA'}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-fg-subtle truncate mt-0.5">
                      {k.key ? `${k.key.substring(0, 16)}...` : 'fcdn_live_••••••••'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {k.key && (
                      <button
                        onClick={() => copyToClipboard(k.key, k.id)}
                        className="p-1.5 rounded-lg bg-panel hover:bg-hover text-fg-muted hover:text-fg transition-all"
                        title="Copiar Chave Completa"
                      >
                        {copiedKeyId === k.id ? <Check className="w-3.5 h-3.5 text-ok" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    )}
                    <button
                      onClick={() => handleRevokeKey(k.id)}
                      className="p-1.5 rounded-lg bg-panel hover:bg-danger/20 text-fg-muted hover:text-danger transition-all"
                      title="Revogar Chave de API"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
