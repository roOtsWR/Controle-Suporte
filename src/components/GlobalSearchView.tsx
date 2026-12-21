import React, { useMemo, useState } from 'react';
import { ArrowRight, History, Search, X } from 'lucide-react';
import { formatDateTimeBR, searchAllDatabase } from '../services/storage';
import {
  AppDatabase,
  EquipmentStatus,
  GlobalSearchMatch,
  HistoryAction,
  HistoryEntry,
  HistoryModule,
} from '../types/inventory';
import { StatusBadge } from './StatusBadge';

interface GlobalSearchViewProps {
  db: AppDatabase;
  query: string;
  onChangeQuery: (q: string) => void;
  onOpenMatch: (match: GlobalSearchMatch) => void;
}

type SearchTab = 'registros' | 'historico';

const MODULE_ORDER: { id: HistoryModule; label: string }[] = [
  { id: 'entrada', label: 'Entrada de Material' },
  { id: 'devolucao', label: 'Devolução' },
  { id: 'saida', label: 'Saída de Material' },
  { id: 'protocoloEnvio', label: 'Protocolo de envio' },
  { id: 'assistencias', label: 'Assistências' },
  { id: 'orcamentos', label: 'Orçamentos' },
];

const MODULE_FILTERS: { id: 'all' | HistoryModule; label: string }[] = [
  { id: 'all', label: 'Todos os Módulos' },
  ...MODULE_ORDER,
];

const ACTION_LABELS: Record<HistoryAction, string> = {
  criado: 'Criado',
  editado: 'Editado',
  excluido: 'Excluído',
};

const ACTION_STYLES: Record<HistoryAction, string> = {
  criado:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  editado:
    'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
  excluido:
    'border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300',
};

const MODULE_LABEL_MAP: Record<HistoryModule, string> = {
  entrada: 'Entrada de Material',
  devolucao: 'Devolução',
  saida: 'Saída de Material',
  protocoloEnvio: 'Protocolo de envio',
  assistencias: 'Assistências',
  orcamentos: 'Orçamentos',
};

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  db,
  query,
  onChangeQuery,
  onOpenMatch,
}) => {
  const [activeTab, setActiveTab] = useState<SearchTab>('registros');
  const [moduleFilter, setModuleFilter] = useState<'all' | HistoryModule>('all');
  const [actionFilter, setActionFilter] = useState<'all' | HistoryAction>('all');

  const allMatches = useMemo(() => searchAllDatabase(db, query), [db, query]);

  const filteredMatches = useMemo(() => {
    if (moduleFilter === 'all') return allMatches;
    return allMatches.filter((m) => m.module === moduleFilter);
  }, [allMatches, moduleFilter]);

  const historyMatchesAllModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.historico
      .filter((entry) => {
        if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
        if (!q) return true;
        const formattedTime = formatDateTimeBR(entry.timestamp).toLowerCase();
        const moduleLabel = (MODULE_LABEL_MAP[entry.module] || '').toLowerCase();
        if (
          entry.recordTitle.toLowerCase().includes(q) ||
          ACTION_LABELS[entry.action].toLowerCase().includes(q) ||
          (entry.performedBy || '').toLowerCase().includes(q) ||
          moduleLabel.includes(q) ||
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
  }, [db.historico, query, actionFilter]);

  const filteredHistory = useMemo(() => {
    if (moduleFilter === 'all') return historyMatchesAllModules;
    return historyMatchesAllModules.filter((entry) => entry.module === moduleFilter);
  }, [historyMatchesAllModules, moduleFilter]);

  const groupedHistory = useMemo(() => {
    const groups = new Map<HistoryModule, HistoryEntry[]>();
    for (const entry of filteredHistory) {
      const list = groups.get(entry.module) ?? [];
      list.push(entry);
      groups.set(entry.module, list);
    }
    return MODULE_ORDER.filter((mod) => groups.has(mod.id)).map((mod) => ({
      module: mod.id,
      label: mod.label,
      entries: groups.get(mod.id)!,
    }));
  }, [filteredHistory]);

  const totalRecords =
    db.entradas.length +
    db.devolucoes.length +
    db.saidas.length +
    db.protocolosEnvio.length +
    db.assistencias.length +
    db.orcamentos.length;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 sm:p-6">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Pesquisa Geral &amp; Histórico
              </h2>
              <p className="text-sm text-slate-600 dark:text-neutral-400 mt-1">
                {activeTab === 'registros'
                  ? 'Busque simultaneamente em todos os campos salvos: patrimônio, protocolo, equipamento, unidade, setor, defeito, assistência, ordem de serviço, cotação e responsável.'
                  : 'Consulte tudo o que foi criado, editado ou excluído no sistema, separado por menu. Use a busca acima para filtrar por patrimônio, protocolo, campo ou colaborador.'}
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1 self-start shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('registros')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'registros'
                    ? 'bg-red-700 text-white'
                    : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                <span>Registros</span>
                {query.trim() && (
                  <span className="font-mono tabular-nums opacity-80">({allMatches.length})</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('historico')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'historico'
                    ? 'bg-red-700 text-white'
                    : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Histórico de Alterações</span>
                <span className="font-mono tabular-nums opacity-80">
                  ({historyMatchesAllModules.length})
                </span>
              </button>
            </div>
          </div>

          <div className="max-w-3xl space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => onChangeQuery(e.target.value)}
                autoFocus
                placeholder={
                  activeTab === 'registros'
                    ? 'Digite qualquer termo (ex: PAT-10482, Dell, Prodigital, Secretaria, OS-88412...)'
                    : 'Filtrar alterações (ex: patrimônio, protocolo, colaborador, campo alterado...)'
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 py-2.5 pl-10 pr-10 text-sm text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onChangeQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:text-neutral-500 dark:hover:text-neutral-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {MODULE_FILTERS.map((mod) => {
                const count =
                  activeTab === 'registros'
                    ? mod.id === 'all'
                      ? allMatches.length
                      : allMatches.filter((m) => m.module === mod.id).length
                    : mod.id === 'all'
                      ? historyMatchesAllModules.length
                      : historyMatchesAllModules.filter((h) => h.module === mod.id).length;
                const active = moduleFilter === mod.id;
                const showCount = activeTab === 'historico' || Boolean(query.trim());
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setModuleFilter(mod.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-200 text-slate-700 hover:bg-red-50 hover:text-red-800 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white'
                    }`}
                  >
                    {mod.label}
                    {showCount ? (
                      <span className="ml-1.5 font-mono tabular-nums opacity-75">({count})</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {activeTab === 'historico' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                  Ação:
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'editado', label: 'Editados' },
                      { id: 'criado', label: 'Criados' },
                      { id: 'excluido', label: 'Excluídos' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActionFilter(item.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        actionFilter === item.id
                          ? 'bg-slate-900 text-white dark:bg-neutral-700 dark:text-white'
                          : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {activeTab === 'registros' ? (
        !query.trim() ? (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-slate-400 dark:text-neutral-500" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-neutral-100">
              Digite um termo acima para pesquisar em {totalRecords} registros salvos
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
              A busca analisa todos os campos preenchidos e editados em Entrada, Devolução, Saída,
              Protocolo de envio, Assistências e Orçamentos.
            </p>
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
              Nenhum registro encontrado para &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
              Tente pesquisar por outro número de patrimônio, protocolo, unidade, fornecedor ou
              parte da descrição.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 divide-y divide-slate-300/75 dark:divide-neutral-800 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-200/75 dark:bg-neutral-800/80">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-400">
                Resultados encontrados:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-neutral-100">
                  {filteredMatches.length}
                </strong>
              </span>
            </div>
            {filteredMatches.map((match) => (
              <div
                key={`${match.module}-${match.id}`}
                className="flex flex-col gap-3 p-5 hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-neutral-400">
                    <span className="font-medium text-red-700 dark:text-red-400">
                      {match.moduleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    {match.status &&
                    (match.status === 'pendente' ||
                      match.status === 'assistencia' ||
                      match.status === 'concluido' ||
                      match.status === 'devolucao') ? (
                      <StatusBadge
                        status={match.status as EquipmentStatus | 'devolucao'}
                        compact
                      />
                    ) : match.status ? (
                      <span className="font-medium text-slate-700 dark:text-neutral-300">
                        {match.status}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 truncate">
                    {match.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-neutral-400">{match.subtitle}</p>
                  <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-neutral-400">
                    {match.matchedFields.slice(0, 4).map((mf, idx) => (
                      <span key={`${mf.label}-${idx}`} className="truncate max-w-md">
                        <span className="font-medium text-slate-800 dark:text-neutral-200">
                          {mf.label}:
                        </span>{' '}
                        {mf.value}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMatch(match)}
                  className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Abrir / Editar</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )
      ) : groupedHistory.length === 0 ? (
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
          <History className="mx-auto h-8 w-8 text-slate-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-neutral-100">
            {db.historico.length === 0
              ? 'Nenhuma alteração registrada ainda.'
              : 'Nenhuma alteração corresponde aos filtros atuais.'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Toda criação, edição ou exclusão realizada em qualquer menu aparece aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedHistory.map((group) => (
            <section
              key={group.module}
              className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-300 dark:border-neutral-800 bg-slate-200/75 dark:bg-neutral-800/80 px-5 py-3">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-red-700 dark:text-red-400 shrink-0" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                    {group.label}
                  </h3>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-neutral-400">
                  {group.entries.length}{' '}
                  {group.entries.length === 1 ? 'alteração' : 'alterações'}
                </span>
              </div>

              <div className="divide-y divide-slate-300/75 dark:divide-neutral-800 max-h-[420px] overflow-y-auto">
                {group.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3.5 space-y-2 hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-medium whitespace-nowrap ${ACTION_STYLES[entry.action]}`}
                        >
                          {ACTION_LABELS[entry.action]}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-neutral-100">
                          {entry.recordTitle}
                        </span>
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
                            <span className="font-medium text-slate-900 dark:text-neutral-100">
                              {chg.field}:
                            </span>
                            {entry.action === 'editado' ? (
                              <>
                                <span className="line-through text-slate-400 dark:text-neutral-500">
                                  {chg.from}
                                </span>
                                <span
                                  className="text-slate-400 dark:text-neutral-500"
                                  aria-hidden="true"
                                >
                                  →
                                </span>
                                <span className="font-medium text-slate-900 dark:text-neutral-100">
                                  {chg.to}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-600 dark:text-neutral-400">
                                {chg.to || chg.from}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
