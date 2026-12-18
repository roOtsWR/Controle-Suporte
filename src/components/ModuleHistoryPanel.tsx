import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, History, Search } from 'lucide-react';
import { formatDateTimeBR } from '../services/storage';
import { HistoryAction, HistoryEntry } from '../types/inventory';

interface ModuleHistoryPanelProps {
  title: string;
  entries: HistoryEntry[];
}

const ACTION_LABELS: Record<HistoryAction, string> = {
  criado: 'Criado',
  editado: 'Editado',
  excluido: 'Excluído',
};

const ACTION_STYLES: Record<HistoryAction, string> = {
  criado: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  editado: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
  excluido: 'border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300',
};

export const ModuleHistoryPanel: React.FC<ModuleHistoryPanelProps> = ({ title, entries }) => {
  const [isOpen, setIsOpen] = useState(true);
  const [actionFilter, setActionFilter] = useState<'all' | HistoryAction>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries
      .filter((entry) => {
        if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
        if (!q) return true;
        const formattedTime = formatDateTimeBR(entry.timestamp).toLowerCase();
        if (
          entry.recordTitle.toLowerCase().includes(q) ||
          ACTION_LABELS[entry.action].toLowerCase().includes(q) ||
          (entry.performedBy || '').toLowerCase().includes(q) ||
          formattedTime.includes(q)
        ) {
          return true;
        }
        return entry.changes.some(
          (c) =>
            c.field.toLowerCase().includes(q) ||
            c.from.toLowerCase().includes(q) ||
            c.to.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [entries, actionFilter, searchQuery]);

  return (
    <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
      <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2.5 text-left"
        >
          <History className="h-4 w-4 text-slate-500 dark:text-neutral-400 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                Histórico de Alterações — {title}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-neutral-400">
                ({entries.length})
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Registro automático de tudo o que foi criado, editado ou excluído nesta tela, com data
              e hora.
            </p>
          </div>
          {isOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400 dark:text-neutral-500 ml-1 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 dark:text-neutral-500 ml-1 shrink-0" />
          )}
        </button>

        {isOpen && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'editado', label: 'Editados' },
                  { id: 'criado', label: 'Criados' },
                  { id: 'excluido', label: 'Excluídos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActionFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    actionFilter === tab.id
                      ? 'bg-red-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar histórico..."
                className="w-44 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>
        )}
      </div>

      {isOpen && (
        <div>
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-neutral-400">
              {entries.length === 0
                ? 'Nenhuma alteração registrada nesta tela ainda.'
                : 'Nenhuma alteração corresponde aos filtros do histórico.'}
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-300/75 dark:divide-neutral-800">
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="px-5 py-3.5 space-y-2 hover:bg-slate-200/50 dark:hover:bg-neutral-800/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-medium whitespace-nowrap ${ACTION_STYLES[entry.action]}`}
                      >
                        {ACTION_LABELS[entry.action]}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-neutral-100">{entry.recordTitle}</span>
                      <span className="text-slate-500 dark:text-neutral-400">
                        · Usuário:{' '}
                        <strong className="font-medium text-slate-700 dark:text-neutral-200">
                          {entry.performedBy || 'Sistema'}
                        </strong>
                      </span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-neutral-400 whitespace-nowrap">
                      {formatDateTimeBR(entry.timestamp)}
                    </span>
                  </div>

                  {entry.changes.length > 0 && (
                    <div className="space-y-1 pl-1">
                      {entry.changes.map((chg, idx) => (
                        <div
                          key={`${entry.id}-${chg.field}-${idx}`}
                          className="text-xs text-slate-700 dark:text-neutral-300 flex flex-wrap items-baseline gap-1.5"
                        >
                          <span className="font-medium text-slate-900 dark:text-neutral-100">{chg.field}:</span>
                          {entry.action === 'editado' ? (
                            <>
                              <span className="line-through text-slate-400 dark:text-neutral-500">{chg.from}</span>
                              <span className="text-slate-400 dark:text-neutral-500" aria-hidden="true">
                                →
                              </span>
                              <span className="font-medium text-slate-900 dark:text-neutral-100">{chg.to}</span>
                            </>
                          ) : (
                            <span className="text-slate-600 dark:text-neutral-400">{chg.to || chg.from}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
