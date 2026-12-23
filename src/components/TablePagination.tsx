import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZE_OPTIONS = [5, 10, 15, 20, 25] as const;
export type PageSizeOption = (typeof PAGE_SIZE_OPTIONS)[number];

const DEFAULT_PAGE_SIZE: PageSizeOption = 10;

function readStoredPageSize(storageKey: string): PageSizeOption {
  try {
    const raw = localStorage.getItem(`antares_page_size_${storageKey}`);
    const num = Number(raw);
    if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(num)) {
      return num as PageSizeOption;
    }
  } catch {
    // Ignore storage access failures
  }
  return DEFAULT_PAGE_SIZE;
}

export function usePagination<T>(items: T[], storageKey: string, resetKey = '') {
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(() =>
    readStoredPageSize(storageKey)
  );
  const [currentPage, setCurrentPage] = useState(1);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    setCurrentPage(1);
  }, [resetKey, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const setPageSize = (nextSize: PageSizeOption) => {
    setPageSizeState(nextSize);
    try {
      localStorage.setItem(`antares_page_size_${storageKey}`, String(nextSize));
    } catch {
      // Ignore storage access failures
    }
  };

  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const paginatedItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex]
  );

  return {
    pageSize,
    setPageSize,
    currentPage: safePage,
    setCurrentPage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    paginatedItems,
  };
}

interface TablePaginationProps {
  totalItems: number;
  startIndex: number;
  endIndex: number;
  currentPage: number;
  totalPages: number;
  pageSize: PageSizeOption;
  onChangePage: (page: number) => void;
  onChangePageSize: (size: PageSizeOption) => void;
  label?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  totalItems,
  startIndex,
  endIndex,
  currentPage,
  totalPages,
  pageSize,
  onChangePage,
  onChangePageSize,
  label = 'registros',
}) => {
  if (totalItems === 0) return null;

  return (
    <div className="flex flex-col gap-2 border-t border-slate-300 dark:border-neutral-800 bg-slate-200/50 dark:bg-neutral-900/80 px-4 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-neutral-400">
        <span className="tabular-nums">
          Mostrando{' '}
          <strong className="font-mono font-semibold text-slate-900 dark:text-neutral-100">
            {startIndex + 1}–{endIndex}
          </strong>{' '}
          de{' '}
          <strong className="font-mono font-semibold text-slate-900 dark:text-neutral-100">
            {totalItems}
          </strong>{' '}
          {label}
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Por página:</span>
          <select
            value={pageSize}
            onChange={(e) => onChangePageSize(Number(e.target.value) as PageSizeOption)}
            aria-label="Quantidade de registros por página"
            className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs font-medium text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-auto">
        <button
          type="button"
          onClick={() => onChangePage(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          aria-label="Página anterior"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-45 disabled:hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 dark:disabled:hover:bg-neutral-800 transition-colors whitespace-nowrap"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Anterior</span>
        </button>

        <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-neutral-300 px-1 whitespace-nowrap">
          {currentPage} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onChangePage(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Próxima página"
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-45 disabled:hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 dark:disabled:hover:bg-neutral-800 transition-colors whitespace-nowrap"
        >
          <span>Próxima</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
