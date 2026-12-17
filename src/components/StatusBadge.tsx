import React from 'react';
import { CheckCircle2, Clock, Wrench } from 'lucide-react';
import { STATUS_LABELS } from '../constants/catalogs';
import { EquipmentStatus } from '../types/inventory';

interface StatusBadgeProps {
  status: EquipmentStatus;
  compact?: boolean;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, compact = false }) => {
  if (status === 'concluido') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 font-medium text-emerald-800 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <span>{STATUS_LABELS[status]}</span>
      </span>
    );
  }

  if (status === 'assistencia') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 font-medium text-blue-800 whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <Wrench className="h-3.5 w-3.5 text-blue-600 shrink-0" />
        <span>{STATUS_LABELS[status]}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 font-medium text-amber-800 whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
};
