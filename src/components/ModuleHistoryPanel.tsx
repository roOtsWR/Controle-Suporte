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
  criado: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  editado: 'border-blue-200 bg-blue-50 text-blue-800',
  excluido: 'border-red-200 bg-red-50 text-red-800',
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
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2.5 text-left"
        >
          <History className="h-4 w-4 text-slate-500 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Histórico de Alterações — {title}
              </h3>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                ({entries.length})
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Registro automático de tudo o que foi criado, editado ou excluído nesta tela, com data
              e hora.
            </p>
          </div>
          {isOpen ? (
            <ChevronUp className="h-4 w-4 text-slate-400 ml-1 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400 ml-1 shrink-0" />
          )}
        </button>

        {isOpen && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar histórico..."
                className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {isOpen && (
        <div>
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {entries.length === 0
                ? 'Nenhuma alteração registrada nesta tela ainda.'
                : 'Nenhuma alteração corresponde aos filtros do histórico.'}
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-200">
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="px-5 py-3.5 space-y-2 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-medium whitespace-nowrap ${ACTION_STYLES[entry.action]}`}
                      >
                        {ACTION_LABELS[entry.action]}
                      </span>
                      <span className="font-semibold text-slate-900">{entry.recordTitle}</span>
                      <span className="text-slate-500">
                        · Usuário:{' '}
                        <strong className="font-medium text-slate-700">
                          {entry.performedBy || 'Sistema'}
                        </strong>
                      </span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeBR(entry.timestamp)}
                    </span>
                  </div>

                  {entry.changes.length > 0 && (
                    <div className="space-y-1 pl-1">
                      {entry.changes.map((chg, idx) => (
                        <div
                          key={`${entry.id}-${chg.field}-${idx}`}
                          className="text-xs text-slate-700 flex flex-wrap items-baseline gap-1.5"
                        >
                          <span className="font-medium text-slate-900">{chg.field}:</span>
                          {entry.action === 'editado' ? (
                            <>
                              <span className="line-through text-slate-400">{chg.from}</span>
                              <span className="text-slate-400" aria-hidden="true">
                                →
                              </span>
                              <span className="font-medium text-slate-900">{chg.to}</span>
                            </>
                          ) : (
                            <span className="text-slate-600">{chg.to || chg.from}</span>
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
