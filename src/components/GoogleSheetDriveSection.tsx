import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Link2Off,
  RefreshCw,
} from 'lucide-react';
import { apiRequest, SheetsIntegrationStatus } from '../services/realtimeClient';
import { formatDateTimeBR } from '../services/storage';

interface GoogleSheetDriveSectionProps {
  authToken: string;
  onNotify: (msg: string) => void;
}

export const GoogleSheetDriveSection: React.FC<GoogleSheetDriveSectionProps> = ({
  authToken,
  onNotify,
}) => {
  const [status, setStatus] = useState<SheetsIntegrationStatus | null>(null);
  const [webhookInput, setWebhookInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedFormula, setCopiedFormula] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchStatus = async () => {
    setLoading(true);
    const res = await apiRequest<SheetsIntegrationStatus>(
      '/api/integrations/sheets',
      { method: 'GET' },
      authToken
    );
    setLoading(false);
    if (res.ok && res.data) {
      setStatus(res.data);
      setWebhookInput(res.data.webhookUrl || '');
    }
  };

  useEffect(() => {
    void fetchStatus();
  }, [authToken]);

  const handleCopyScript = async () => {
    if (!status?.appsScriptCode) return;
    await navigator.clipboard.writeText(status.appsScriptCode);
    setCopiedScript(true);
    onNotify('Código do Apps Script copiado.');
    window.setTimeout(() => setCopiedScript(false), 2500);
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);
    const res = await apiRequest<{ ok?: boolean; status?: SheetsIntegrationStatus }>(
      '/api/integrations/sheets',
      {
        method: 'POST',
        body: JSON.stringify({ webhookUrl: webhookInput.trim(), autoSyncEnabled: true }),
      },
      authToken
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível conectar com a planilha.');
      if (res.data?.status) setStatus(res.data.status);
      return;
    }

    if (res.data?.status) {
      setStatus(res.data.status);
    } else {
      await fetchStatus();
    }
    onNotify('Planilha do Google Drive conectada e alimentada automaticamente!');
  };

  const handleSyncNow = async () => {
    setErrorMsg('');
    setSyncing(true);
    const res = await apiRequest<{ lastSyncAt?: string; lastSyncRows?: number }>(
      '/api/integrations/sheets/sync-now',
      { method: 'POST' },
      authToken
    );
    setSyncing(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Erro ao sincronizar agora.');
      return;
    }
    await fetchStatus();
    onNotify('Dados enviados para a sua planilha no Google Drive.');
  };

  const handleDisconnect = async () => {
    setErrorMsg('');
    const res = await apiRequest('/api/integrations/sheets', { method: 'DELETE' }, authToken);
    if (res.ok) {
      setWebhookInput('');
      await fetchStatus();
      onNotify('Vínculo com a planilha removido.');
    }
  };

  const getImportDataFormula = (
    sheet: 'entradas' | 'devolucoes' | 'saidas' | 'protocolos' | 'assistencias' | 'orcamentos'
  ) => {
    const key = status?.feedKey || '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `=IMPORTDATA("${origin}/api/sheets/feed.csv?key=${key}&sheet=${sheet}")`;
  };

  const handleCopyFormula = async (
    sheet: 'entradas' | 'devolucoes' | 'saidas' | 'protocolos' | 'assistencias' | 'orcamentos'
  ) => {
    await navigator.clipboard.writeText(getImportDataFormula(sheet));
    setCopiedFormula(sheet);
    onNotify(`Fórmula da aba ${sheet} copiada!`);
    window.setTimeout(() => setCopiedFormula(null), 2200);
  };

  return (
    <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-col gap-2 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-salta-50 text-salta-700 dark:bg-salta-950/60 dark:text-salta-400 shrink-0">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Alimentar Planilha no Seu Google Drive (Automático)
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Tudo que qualquer usuário preencher no aplicativo alimenta automaticamente as abas
              (Entradas, Devoluções, Saídas, Assistências, Orçamentos e Histórico) da planilha no seu
              Drive, sem exigir conta Google dos outros usuários.
            </p>
          </div>
        </div>

        {status?.connected && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Planilha Conectada</span>
          </span>
        )}
      </div>

      {loading ? (
        <div className="p-6 text-xs text-slate-500 dark:text-neutral-400">Carregando configuração da planilha...</div>
      ) : (
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {status?.lastSyncError && !errorMsg && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
              Último aviso de sincronização: {status.lastSyncError}
            </div>
          )}

          <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 space-y-3 text-xs text-slate-700 dark:text-neutral-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-neutral-100">
                Passo a passo único na sua Planilha do Google Drive:
              </span>
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 rounded-md border border-salta-200 bg-slate-100 px-3 py-1.5 text-xs font-medium text-salta-700 hover:bg-salta-50 dark:border-salta-800/70 dark:bg-neutral-900 dark:text-salta-400 dark:hover:bg-salta-950/50 transition-colors"
              >
                {copiedScript ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Script Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar Código da Planilha</span>
                  </>
                )}
              </button>
            </div>
            <ol className="list-decimal pl-5 space-y-1 text-slate-600 dark:text-neutral-400">
              <li>
                Crie uma planilha no seu Google Drive (ex: <strong>CONTROLE SUPORTE ANTARES</strong>).
              </li>
              <li>
                Na planilha, abra <strong>Extensões → Apps Script</strong>, apague o conteúdo padrão e
                cole o código copiado acima.
              </li>
              <li>
                Clique em <strong>Implantar → Nova implantação</strong>, escolha tipo{' '}
                <strong>App da Web</strong>, em <em>Executar como</em> deixe{' '}
                <strong>Eu</strong> e em <em>Quem pode acessar</em> selecione{' '}
                <strong>Qualquer pessoa</strong>.
              </li>
              <li>Copie a URL do App da Web gerada e cole no campo abaixo.</li>
            </ol>
          </div>

          <form onSubmit={handleConnect} className="space-y-3">
            <label
              htmlFor="sheets-webhook-url"
              className="block text-xs font-medium text-slate-700 dark:text-neutral-300"
            >
              URL do App da Web da Planilha (Apps Script)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="sheets-webhook-url"
                type="url"
                value={webhookInput}
                onChange={(e) => {
                  setWebhookInput(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-salta-700 px-4 py-2 text-xs font-medium text-white hover:bg-salta-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{saving ? 'Conectando...' : 'Salvar e Alimentar Agora'}</span>
              </button>
              {status?.connected && (
                <>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={handleSyncNow}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    <span>Atualizar Planilha</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-100 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-950 whitespace-nowrap"
                  >
                    <Link2Off className="h-3.5 w-3.5" />
                    <span>Desconectar</span>
                  </button>
                </>
              )}
            </div>
            {status?.lastSyncAt && (
              <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                Última atualização na planilha: <strong>{formatDateTimeBR(status.lastSyncAt)}</strong> ·{' '}
                {status.lastSyncRows} registros sincronizados automaticamente.
              </p>
            )}
          </form>

          {status?.feedKey && (
            <div className="border-t border-slate-300 dark:border-neutral-800 pt-4 space-y-2">
              <p className="text-xs font-medium text-slate-700 dark:text-neutral-300">
                Alternativa rápida via fórmula no Google Sheets (somente leitura):
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    'entradas',
                    'devolucoes',
                    'saidas',
                    'protocolos',
                    'assistencias',
                    'orcamentos',
                  ] as const
                ).map(
                  (tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleCopyFormula(tab)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-salta-200 hover:bg-salta-50 hover:text-salta-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800/70 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                  >
                    {copiedFormula === tab ? (
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3 text-slate-500 dark:text-neutral-400" />
                    )}
                    <span>Copiar fórmula {tab.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
