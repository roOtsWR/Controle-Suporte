import React, { useEffect } from 'react';
import { Eye, Pencil, X } from 'lucide-react';
import { OrcamentoItem, ProtocolItem } from '../types/inventory';

export interface PreviewField {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  fullWidth?: boolean;
}

interface RecordPreviewModalProps {
  open: boolean;
  onClose: () => void;
  moduleLabel: string;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  fields: PreviewField[];
  protocolItems?: ProtocolItem[];
  orcamentoItems?: OrcamentoItem[];
  footerMeta?: string;
  onEdit?: () => void;
  editLabel?: string;
  extraActions?: React.ReactNode;
}

export const RecordPreviewModal: React.FC<RecordPreviewModalProps> = ({
  open,
  onClose,
  moduleLabel,
  title,
  subtitle,
  badge,
  fields,
  protocolItems,
  orcamentoItems,
  footerMeta,
  onEdit,
  editLabel = 'Abrir para Editar',
  extraActions,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Visualização rápida — ${title}`}
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-slate-50 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-300 bg-slate-200/75 px-5 py-3.5 dark:border-neutral-800 dark:bg-neutral-800/80">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-salta-700/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-salta-800 dark:bg-salta-950/70 dark:text-salta-300">
                <Eye className="h-3 w-3" />
                {moduleLabel}
              </span>
              {badge}
            </div>
            <h3 className="mt-1.5 font-mono text-base font-bold text-slate-900 dark:text-neutral-100 break-words">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-neutral-400 break-words">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualização"
            className="rounded-md border border-slate-300 bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {fields.map((field) => (
              <div
                key={field.label}
                className={`rounded-lg border border-slate-200/90 bg-white/80 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950/60 ${
                  field.fullWidth ? 'sm:col-span-2' : ''
                }`}
              >
                <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-neutral-400">
                  {field.label}
                </dt>
                <dd
                  className={`mt-0.5 text-xs font-medium text-slate-900 dark:text-neutral-100 whitespace-pre-wrap break-words ${
                    field.mono ? 'font-mono tabular-nums' : ''
                  }`}
                >
                  {field.value || '—'}
                </dd>
              </div>
            ))}
          </dl>

          {protocolItems && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-neutral-300">
                  Itens registrados no protocolo ({protocolItems.length})
                </h4>
              </div>
              {protocolItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4 text-center text-xs text-slate-500 dark:border-neutral-700 dark:bg-neutral-950/40 dark:text-neutral-400">
                  Nenhum item preenchido neste protocolo.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-300 dark:border-neutral-800">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-200/70 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                        <th className="py-1.5 pl-3 pr-2 w-8">#</th>
                        <th className="py-1.5 px-2">Material</th>
                        <th className="py-1.5 px-2">Configuração</th>
                        <th className="py-1.5 px-2">Serviço Executado</th>
                        <th className="py-1.5 pl-2 pr-3 whitespace-nowrap">Patrimônio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white/80 dark:divide-neutral-800 dark:bg-neutral-950/60">
                      {protocolItems.map((it, idx) => (
                        <tr key={it.id || idx}>
                          <td className="py-1.5 pl-3 pr-2 font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-2 font-medium text-slate-900 dark:text-neutral-100">
                            {it.material || '—'}
                          </td>
                          <td className="py-1.5 px-2 text-slate-700 dark:text-neutral-300">
                            {it.configuracao || '—'}
                          </td>
                          <td className="py-1.5 px-2 text-slate-700 dark:text-neutral-300">
                            {it.servicoExecutado || '—'}
                          </td>
                          <td className="py-1.5 pl-2 pr-3 font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                            {it.numeroPatrimonio || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {orcamentoItems && orcamentoItems.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-neutral-300">
                Itens do Orçamento ({orcamentoItems.length})
              </h4>
              <div className="overflow-x-auto rounded-lg border border-slate-300 dark:border-neutral-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-200/70 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                      <th className="py-1.5 pl-3 pr-2 w-8">#</th>
                      <th className="py-1.5 px-2">Descrição</th>
                      <th className="py-1.5 px-2 text-center whitespace-nowrap">Qtd</th>
                      <th className="py-1.5 px-2 text-right whitespace-nowrap">Valor Unit.</th>
                      <th className="py-1.5 pl-2 pr-3 text-right whitespace-nowrap">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white/80 dark:divide-neutral-800 dark:bg-neutral-950/60">
                    {orcamentoItems.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td className="py-1.5 pl-3 pr-2 font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 font-medium text-slate-900 dark:text-neutral-100">
                          {it.descricao || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {it.quantidade || '1'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {it.valorUnitario || '—'}
                        </td>
                        <td className="py-1.5 pl-2 pr-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                          {it.subtotal || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 bg-slate-200/55 px-5 py-2.5 dark:border-neutral-800 dark:bg-neutral-800/60">
          <div className="text-[11px] text-slate-500 dark:text-neutral-400">
            {footerMeta || 'Pressione ESC ou clique fora para fechar'}
          </div>
          <div className="flex items-center gap-2">
            {extraActions}
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit();
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{editLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-salta-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-salta-800"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
