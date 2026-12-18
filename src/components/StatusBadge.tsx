import React from 'react';
import { CheckCircle2, Clock, Undo2, Wrench } from 'lucide-react';
import { STATUS_LABELS } from '../constants/catalogs';
import { EquipmentStatus } from '../types/inventory';

interface StatusBadgeProps {
  status: EquipmentStatus | 'devolucao';
  compact?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, compact = false }) => {
  if (status === 'devolucao') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 font-medium text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Undo2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <span>Devolução da unidade</span>
      </span>
    );
  }

  if (status === 'concluido') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>{STATUS_LABELS[status]}</span>
      </span>
    );
  }

  if (status === 'assistencia') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 font-medium text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Wrench className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
        <span>{STATUS_LABELS[status]}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300 whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
};
