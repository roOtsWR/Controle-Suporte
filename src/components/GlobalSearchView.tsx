import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { searchAllDatabase } from '../services/storage';
import { AppDatabase, AppSection, EquipmentStatus, GlobalSearchMatch } from '../types/inventory';
import { StatusBadge } from './StatusBadge';

interface GlobalSearchViewProps {
  db: AppDatabase;
  query: string;
  onChangeQuery: (q: string) => void;
  onOpenMatch: (match: GlobalSearchMatch) => void;
}

const MODULE_FILTERS: { id: 'all' | AppSection; label: string }[] = [
  { id: 'all', label: 'Todos os Módulos' },
  { id: 'entrada', label: 'Entrada de Material' },
  { id: 'saida', label: 'Saída de Material' },
  { id: 'assistencias', label: 'Assistências' },
  { id: 'orcamentos', label: 'Orçamentos' },
];

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  db,
  query,
  onChangeQuery,
  onOpenMatch,
}) => {
  const [moduleFilter, setModuleFilter] = useState<'all' | AppSection>('all');

  const allMatches = useMemo(() => searchAllDatabase(db, query), [db, query]);

  const filteredMatches = useMemo(() => {
    if (moduleFilter === 'all') return allMatches;
    return allMatches.filter((m) => m.module === moduleFilter);
  }, [allMatches, moduleFilter]);

  const totalRecords =
    db.entradas.length +
    db.saidas.length +
    db.assistencias.length +
    db.orcamentos.length;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="max-w-3xl space-y-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Pesquisa Geral no Banco de Dados
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Busque simultaneamente em todos os campos editados do sistema: patrimônio, protocolo de
              entrada ou saída, equipamento, configuração, unidade, setor, defeito, assistência,
              ordem de serviço, cotação, responsável e status.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              autoFocus
              placeholder="Digite qualquer termo (ex: PAT-10482, Dell, Prodigital, Secretaria, OS-88412...)"
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
            />
            {query && (
              <button
                type="button"
                onClick={() => onChangeQuery('')}
                aria-label="Limpar busca"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {MODULE_FILTERS.map((mod) => {
              const count =
                mod.id === 'all'
                  ? allMatches.length
                  : allMatches.filter((m) => m.module === mod.id).length;
              const active = moduleFilter === mod.id;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => setModuleFilter(mod.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-red-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-800'
                  }`}
                >
                  {mod.label}
                  {query.trim() ? (
                    <span className="ml-1.5 font-mono tabular-nums opacity-75">({count})</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {!query.trim() ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Search className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-medium text-slate-900">
            Digite um termo acima para pesquisar em {totalRecords} registros salvos
          </p>
          <p className="mt-1 text-xs text-slate-500">
            A busca analisa todos os campos preenchidos e editados em Entrada, Saída, Assistências e
            Orçamentos.
          </p>
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-900">
            Nenhum registro encontrado para &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Tente pesquisar por outro número de patrimônio, protocolo, unidade, fornecedor ou parte
            da descrição.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200">
          <div className="flex items-center justify-between px-5 py-3.5 bg-slate-50/70">
            <span className="text-xs font-medium text-slate-600">
              Resultados encontrados:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {filteredMatches.length}
              </strong>
            </span>
          </div>
          {filteredMatches.map((match) => (
            <div
              key={`${match.module}-${match.id}`}
              className="flex flex-col gap-3 p-5 hover:bg-slate-50/70 transition-colors sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-red-700">{match.moduleLabel}</span>
                  <span aria-hidden="true">·</span>
                  {match.status &&
                  (match.status === 'pendente' ||
                    match.status === 'assistencia' ||
                    match.status === 'concluido') ? (
                    <StatusBadge status={match.status as EquipmentStatus} compact />
                  ) : match.status ? (
                    <span className="font-medium text-slate-700">{match.status}</span>
                  ) : null}
                </div>
                <h3 className="text-sm font-semibold text-slate-900 truncate">{match.title}</h3>
                <p className="text-xs text-slate-600">{match.subtitle}</p>
                <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {match.matchedFields.slice(0, 4).map((mf, idx) => (
                    <span key={`${mf.label}-${idx}`} className="truncate max-w-md">
                      <span className="font-medium text-slate-800">{mf.label}:</span> {mf.value}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenMatch(match)}
                className="inline-flex items-center gap-1.5 self-start sm:self-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Abrir / Editar</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
