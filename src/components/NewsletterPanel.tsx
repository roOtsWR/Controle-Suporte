import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Cpu, Globe2, MapPin, Newspaper, RefreshCw } from 'lucide-react';
import {
  apiRequest,
  NewsArticle,
  NewsCategory,
  NewsFeedPayload,
} from '../services/realtimeClient';

interface NewsletterPanelProps {
  authToken: string;
}

type NewsFilter = 'todas' | NewsCategory;

interface KanbanColumnMeta {
  id: NewsCategory;
  title: string;
  subtitle: string;
  dotClass: string;
  accentTextClass: string;
}

const KANBAN_COLUMNS: KanbanColumnMeta[] = [
  {
    id: 'brasil',
    title: 'Brasil',
    subtitle: 'Cenário nacional',
    dotClass: 'bg-salta-700 dark:bg-salta-500',
    accentTextClass: 'text-salta-700 dark:text-salta-400',
  },
  {
    id: 'mundo',
    title: 'Mundo',
    subtitle: 'Notícias globais',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
    accentTextClass: 'text-blue-700 dark:text-blue-400',
  },
  {
    id: 'tecnologia',
    title: 'Tecnologia',
    subtitle: 'Inovação e sistemas',
    dotClass: 'bg-slate-700 dark:bg-neutral-400',
    accentTextClass: 'text-slate-700 dark:text-neutral-300',
  },
];

function formatRelativeTimeBR(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Agora';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours}h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ontem';
  if (diffDays < 7) return `há ${diffDays}d`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(ts);
}

function formatSyncTimeBR(iso: string | null): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(ts);
}

function ColumnIcon({ category }: { category: NewsCategory }) {
  if (category === 'brasil') return <MapPin className="h-3.5 w-3.5 text-salta-700 dark:text-salta-400 shrink-0" />;
  if (category === 'mundo') return <Globe2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
  return <Cpu className="h-3.5 w-3.5 text-slate-600 dark:text-neutral-400 shrink-0" />;
}

export const NewsletterPanel: React.FC<NewsletterPanelProps> = ({ authToken }) => {
  const [items, setItems] = useState<NewsArticle[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [filter, setFilter] = useState<NewsFilter>('todas');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNews = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const endpoint = forceRefresh ? '/api/news?refresh=1' : '/api/news';
      const res = await apiRequest<NewsFeedPayload>(endpoint, { method: 'GET' }, authToken);

      if (res.ok && res.data?.items) {
        setItems(res.data.items);
        setUpdatedAt(res.data.updatedAt || new Date().toISOString());
      } else {
        setError(res.error || 'Não foi possível carregar as notícias do momento.');
      }

      setLoading(false);
      setRefreshing(false);
    },
    [authToken]
  );

  useEffect(() => {
    void loadNews(false);
  }, [loadNews]);

  const itemsByCategory = useMemo(() => {
    const grouped: Record<NewsCategory, NewsArticle[]> = {
      brasil: [],
      mundo: [],
      tecnologia: [],
    };
    for (const item of items) {
      if (grouped[item.category]) {
        grouped[item.category].push(item);
      }
    }
    return grouped;
  }, [items]);

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('pt-BR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
      }).format(new Date()),
    []
  );

  const visibleColumns = useMemo(
    () => (filter === 'todas' ? KANBAN_COLUMNS : KANBAN_COLUMNS.filter((c) => c.id === filter)),
    [filter]
  );

  const renderKanbanCard = (article: NewsArticle, accentTextClass: string) => (
    <a
      key={article.id}
      href={article.link}
      target="_blank"
      rel="noopener noreferrer"
      className="group block rounded-lg border border-slate-300 bg-slate-100 p-3.5 transition-all hover:bg-slate-50 hover:border-salta-300 hover:shadow-xs dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800 dark:hover:border-salta-800"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
          <span className={`font-semibold truncate ${accentTextClass}`}>{article.source}</span>
          <span className="text-slate-300 dark:text-neutral-600 shrink-0">·</span>
          <span className="font-mono tabular-nums text-slate-400 dark:text-neutral-400 shrink-0">
            {formatRelativeTimeBR(article.publishedAt)}
          </span>
        </div>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-salta-700 dark:text-neutral-600 dark:group-hover:text-salta-400 transition-colors" />
      </div>

      <p className="mt-2 text-[13px] font-medium leading-snug text-slate-900 group-hover:text-salta-700 dark:text-neutral-100 dark:group-hover:text-salta-400 transition-colors line-clamp-3">
        {article.title}
      </p>
    </a>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-salta-100/70 text-salta-700 dark:bg-salta-950/60 dark:text-salta-400">
            <Newspaper className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Newsletter
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5 capitalize">
              {todayFormatted}
              {updatedAt && (
                <span className="normal-case font-mono tabular-nums text-slate-500 dark:text-neutral-400">
                  {' '}
                  · Atualizado às {formatSyncTimeBR(updatedAt)}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
            {(
              [
                { id: 'todas', label: 'Todas as Colunas' },
                { id: 'brasil', label: 'Brasil' },
                { id: 'mundo', label: 'Mundo' },
                { id: 'tecnologia', label: 'Tecnologia' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.id
                    ? 'bg-salta-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadNews(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-salta-300 hover:bg-salta-50/70 hover:text-salta-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-700 dark:hover:bg-neutral-700 dark:hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-salta-700 dark:text-salta-400 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Atualizando...' : 'Atualizar'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 items-start">
          {KANBAN_COLUMNS.map((col) => (
            <div
              key={col.id}
              className="rounded-xl border border-slate-300 bg-slate-300/45 dark:border-neutral-800 dark:bg-neutral-900/60 flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-slate-300 bg-slate-200/80 dark:border-neutral-800 dark:bg-neutral-900 px-4 py-3 rounded-t-xl">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${col.dotClass}`} />
                  <span className="text-sm font-semibold text-slate-900 dark:text-neutral-100">{col.title}</span>
                </div>
                <span className="h-3 w-5 rounded bg-slate-300 dark:bg-neutral-800 animate-pulse" />
              </div>
              <div className="p-3 space-y-2.5">
                {[0, 1, 2, 3].map((card) => (
                  <div
                    key={card}
                    className="rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-3.5 space-y-2 animate-pulse"
                  >
                    <div className="h-3 w-28 rounded bg-slate-200 dark:bg-neutral-800" />
                    <div className="h-4 w-full rounded bg-slate-200 dark:bg-neutral-800" />
                    <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-neutral-800" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : error && items.length === 0 ? (
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-8 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-neutral-400">{error}</p>
          <button
            type="button"
            onClick={() => void loadNews(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2 text-xs font-medium text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5 text-salta-700 dark:text-salta-400" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 items-start ${
            visibleColumns.length === 1 ? '' : 'lg:grid-cols-3'
          }`}
        >
          {visibleColumns.map((col) => {
            const colItems = itemsByCategory[col.id];
            const isFocused = visibleColumns.length === 1;
            const visibleItems = isFocused ? colItems.slice(0, 9) : colItems.slice(0, 6);

            return (
              <div
                key={col.id}
                className="rounded-xl border border-slate-300 bg-slate-300/45 dark:border-neutral-800 dark:bg-neutral-900/60 flex flex-col"
              >
                <div className="flex items-center justify-between border-b border-slate-300 bg-slate-200/80 dark:border-neutral-800 dark:bg-neutral-900 px-4 py-3 rounded-t-xl">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`h-2 w-2 rounded-full shrink-0 ${col.dotClass}`} />
                    <ColumnIcon category={col.id} />
                    <span className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                      {col.title}
                    </span>
                    <span className="text-xs text-slate-400 dark:text-neutral-500 truncate hidden sm:inline">
                      · {col.subtitle}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-neutral-400 shrink-0">
                    {visibleItems.length}
                  </span>
                </div>

                {visibleItems.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-neutral-400">
                    Sem notícias disponíveis nesta coluna no momento.
                  </p>
                ) : (
                  <div
                    className={`p-3 ${
                      isFocused
                        ? 'grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3'
                        : 'space-y-2.5 max-h-[560px] overflow-y-auto'
                    }`}
                  >
                    {visibleItems.map((article) => renderKanbanCard(article, col.accentTextClass))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
