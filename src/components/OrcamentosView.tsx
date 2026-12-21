import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ASSISTENCIAS_TECNICAS_LIST,
  formatCurrencyBRL,
  formatDateBR,
  parseCurrencyValue,
} from '../constants/catalogs';
import { findMatchingAssistencia, lookupEntradaByPatrimonio } from '../services/storage';
import { AppDatabase, OrcamentoRecord } from '../types/inventory';
import { RecordPreviewModal } from './RecordPreviewModal';
import { TablePagination, usePagination } from './TablePagination';

interface OrcamentosViewProps {
  db: AppDatabase;
  editingOrcamento: OrcamentoRecord | null;
  onSaveOrcamento: (
    data: Omit<OrcamentoRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string; syncedAssistencia?: boolean }>;
  onToggleChecklist: (
    id: string,
    field: 'enviadoEmail' | 'autorizadoRegional' | 'autorizadoFornecedor'
  ) => void;
  onDeleteOrcamento: (id: string) => void;
  onSelectForEdit: (item: OrcamentoRecord | null) => void;
  onClearEditing: () => void;
}

const getInitialOrcamentoForm = () => ({
  data: '',
  ordemServico: '',
  fornecedor: '',
  cotacaoNumero: '',
  valor: '',
  patrimonio: '',
  numeroSerie: '',
  enviadoEmail: false,
  autorizadoRegional: false,
  autorizadoFornecedor: false,
});

export const OrcamentosView: React.FC<OrcamentosViewProps> = ({
  db,
  editingOrcamento,
  onSaveOrcamento,
  onToggleChecklist,
  onDeleteOrcamento,
  onSelectForEdit,
  onClearEditing,
}) => {
  const [form, setForm] = useState(getInitialOrcamentoForm);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineForm, setInlineForm] = useState(getInitialOrcamentoForm);
  const [inlineError, setInlineError] = useState('');
  const [inlineSaving, setInlineSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<OrcamentoRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [isPatAuto, setIsPatAuto] = useState(false);
  const [isSerialAuto, setIsSerialAuto] = useState(false);
  const [isFornecedorAuto, setIsFornecedorAuto] = useState(false);

  const resolveAssistenciaMatch = (pat?: string, serial?: string) => {
    const direct = findMatchingAssistencia(db.assistencias, pat, serial);
    if (direct) return direct;
    const key = (pat || '').trim() || (serial || '').trim();
    if (!key) return undefined;
    const linkedEntrada = lookupEntradaByPatrimonio(key, db);
    if (!linkedEntrada) return undefined;
    return findMatchingAssistencia(
      db.assistencias,
      linkedEntrada.patrimonio,
      linkedEntrada.numeroSerie
    );
  };

  const applyPatrimonioLookup = (patValue: string) => {
    const assistMatch = resolveAssistenciaMatch(patValue, undefined);
    const entradaMatch = lookupEntradaByPatrimonio(patValue, db);
    const matchedSerial = assistMatch?.numeroSerie?.trim() || entradaMatch?.numeroSerie?.trim() || '';
    const matchedFornecedor = assistMatch?.assistenciaTecnica?.trim() || '';

    setIsPatAuto(false);
    setForm((prev) => {
      const next = { ...prev, patrimonio: patValue };
      if (assistMatch || entradaMatch) {
        if (matchedSerial && (!prev.numeroSerie.trim() || isSerialAuto)) {
          next.numeroSerie = matchedSerial;
          setIsSerialAuto(true);
        }
        if (matchedFornecedor && (!prev.fornecedor.trim() || isFornecedorAuto)) {
          next.fornecedor = matchedFornecedor;
          setIsFornecedorAuto(true);
        }
      } else {
        if (isSerialAuto) {
          next.numeroSerie = '';
          setIsSerialAuto(false);
        }
        if (isFornecedorAuto) {
          next.fornecedor = '';
          setIsFornecedorAuto(false);
        }
      }
      return next;
    });
  };

  const applySerialLookup = (serialValue: string) => {
    const assistMatch = resolveAssistenciaMatch(undefined, serialValue);
    const entradaMatch = lookupEntradaByPatrimonio(serialValue, db);
    const matchedPat = assistMatch?.patrimonio?.trim() || entradaMatch?.patrimonio?.trim() || '';
    const matchedFornecedor = assistMatch?.assistenciaTecnica?.trim() || '';

    setIsSerialAuto(false);
    setForm((prev) => {
      const next = { ...prev, numeroSerie: serialValue };
      if (assistMatch || entradaMatch) {
        if (matchedPat && (!prev.patrimonio.trim() || isPatAuto)) {
          next.patrimonio = matchedPat;
          setIsPatAuto(true);
        }
        if (matchedFornecedor && (!prev.fornecedor.trim() || isFornecedorAuto)) {
          next.fornecedor = matchedFornecedor;
          setIsFornecedorAuto(true);
        }
      } else {
        if (isPatAuto) {
          next.patrimonio = '';
          setIsPatAuto(false);
        }
        if (isFornecedorAuto) {
          next.fornecedor = '';
          setIsFornecedorAuto(false);
        }
      }
      return next;
    });
  };

  const matchedAssistencia = useMemo(
    () => resolveAssistenciaMatch(form.patrimonio, form.numeroSerie),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.assistencias, db.entradas, form.patrimonio, form.numeroSerie]
  );

  const inlineMatchedAssistencia = useMemo(
    () =>
      inlineEditId
        ? resolveAssistenciaMatch(inlineForm.patrimonio, inlineForm.numeroSerie)
        : undefined,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.assistencias, db.entradas, inlineEditId, inlineForm.patrimonio, inlineForm.numeroSerie]
  );

  const patrimoniosDisponiveis = useMemo(() => {
    const unique = new Map<string, string>();
    for (const a of db.assistencias) {
      const key = a.patrimonio.trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${a.equipamento} (${a.assistenciaTecnica})`);
      }
    }
    for (const e of db.entradas) {
      const key = e.patrimonio.trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${e.equipamento} (${e.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.assistencias, db.entradas]);

  const seriaisDisponiveis = useMemo(() => {
    const unique = new Map<string, string>();
    for (const a of db.assistencias) {
      const key = (a.numeroSerie || '').trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${a.equipamento} (${a.assistenciaTecnica})`);
      }
    }
    for (const e of db.entradas) {
      const key = (e.numeroSerie || '').trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${e.equipamento} (${e.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.assistencias, db.entradas]);

  useEffect(() => {
    setIsPatAuto(false);
    setIsSerialAuto(false);
    setIsFornecedorAuto(false);
    if (editingOrcamento) {
      setForm({
        data: editingOrcamento.data,
        ordemServico: editingOrcamento.ordemServico,
        fornecedor: editingOrcamento.fornecedor,
        cotacaoNumero: editingOrcamento.cotacaoNumero,
        valor: editingOrcamento.valor,
        patrimonio: editingOrcamento.patrimonio || '',
        numeroSerie: editingOrcamento.numeroSerie || '',
        enviadoEmail: editingOrcamento.enviadoEmail,
        autorizadoRegional: editingOrcamento.autorizadoRegional,
        autorizadoFornecedor: editingOrcamento.autorizadoFornecedor,
      });
      setErrorMsg('');
    } else {
      setForm(getInitialOrcamentoForm());
    }
  }, [editingOrcamento]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (editingOrcamento) {
      if (!form.ordemServico.trim() && !form.fornecedor.trim() && !form.cotacaoNumero.trim()) {
        setErrorMsg('Informe pelo menos a Ordem de Serviço, o Fornecedor ou o N° da Cotação.');
        return;
      }
    } else if (
      !form.data.trim() ||
      !form.ordemServico.trim() ||
      !form.fornecedor.trim() ||
      !form.cotacaoNumero.trim() ||
      !form.valor.trim()
    ) {
      setErrorMsg(
        'Para salvar um novo orçamento, preencha todos os campos obrigatórios (Data, Ordem de Serviço, Fornecedor, Cotação N° e Valor).'
      );
      return;
    }

    setErrorMsg('');
    setSaving(true);
    const res = await onSaveOrcamento(
      {
        data: form.data,
        ordemServico: form.ordemServico.trim(),
        fornecedor: form.fornecedor.trim(),
        cotacaoNumero: form.cotacaoNumero.trim(),
        valor: form.valor.trim(),
        patrimonio: form.patrimonio.trim(),
        numeroSerie: form.numeroSerie.trim(),
        enviadoEmail: form.enviadoEmail,
        autorizadoRegional: form.autorizadoRegional,
        autorizadoFornecedor: form.autorizadoFornecedor,
      },
      editingOrcamento?.id
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar o orçamento.');
      return;
    }

    if (!editingOrcamento) {
      setForm(getInitialOrcamentoForm());
    }
  };

  const handleStartInlineEdit = (orc: OrcamentoRecord) => {
    if (inlineEditId === orc.id) {
      setInlineEditId(null);
      setInlineError('');
      return;
    }
    if (editingOrcamento) {
      onClearEditing();
    }
    setInlineEditId(orc.id);
    setInlineForm({
      data: orc.data,
      ordemServico: orc.ordemServico,
      fornecedor: orc.fornecedor,
      cotacaoNumero: orc.cotacaoNumero,
      valor: orc.valor,
      patrimonio: orc.patrimonio || '',
      numeroSerie: orc.numeroSerie || '',
      enviadoEmail: orc.enviadoEmail,
      autorizadoRegional: orc.autorizadoRegional,
      autorizadoFornecedor: orc.autorizadoFornecedor,
    });
    setInlineError('');
    setConfirmDeleteId(null);
  };

  const handleSaveInlineEdit = async (id: string) => {
    if (inlineSaving) return;
    if (
      !inlineForm.ordemServico.trim() &&
      !inlineForm.fornecedor.trim() &&
      !inlineForm.cotacaoNumero.trim()
    ) {
      setInlineError('Informe pelo menos a Ordem de Serviço, o Fornecedor ou o N° da Cotação.');
      return;
    }

    setInlineError('');
    setInlineSaving(true);
    const res = await onSaveOrcamento(
      {
        data: inlineForm.data,
        ordemServico: inlineForm.ordemServico.trim(),
        fornecedor: inlineForm.fornecedor.trim(),
        cotacaoNumero: inlineForm.cotacaoNumero.trim(),
        valor: inlineForm.valor.trim(),
        patrimonio: inlineForm.patrimonio.trim(),
        numeroSerie: inlineForm.numeroSerie.trim(),
        enviadoEmail: inlineForm.enviadoEmail,
        autorizadoRegional: inlineForm.autorizadoRegional,
        autorizadoFornecedor: inlineForm.autorizadoFornecedor,
      },
      id
    );
    setInlineSaving(false);
    if (!res.ok) {
      setInlineError(res.error || 'Não foi possível salvar as alterações.');
      return;
    }
    setInlineEditId(null);
  };

  const filteredOrcamentos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.orcamentos
      .filter((o) => {
        if (!q) return true;
        const statusTags = [
          o.enviadoEmail ? 'enviado email' : '',
          o.autorizadoRegional ? 'autorizado regional' : '',
          o.autorizadoFornecedor ? 'autorizado fornecedor' : '',
        ].join(' ');
        const fields = [
          o.data,
          o.ordemServico,
          o.fornecedor,
          o.cotacaoNumero,
          o.valor,
          o.patrimonio || '',
          o.numeroSerie || '',
          statusTags,
          o.createdBy || '',
          o.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.orcamentos, searchQuery]);

  const totalOrcado = useMemo(
    () => filteredOrcamentos.reduce((sum, o) => sum + parseCurrencyValue(o.valor), 0),
    [filteredOrcamentos]
  );

  const pagination = usePagination(filteredOrcamentos, 'orcamentos', searchQuery);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="border-b border-slate-300 dark:border-neutral-800 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
            {editingOrcamento
              ? `Editando Orçamento · Cotação ${editingOrcamento.cotacaoNumero}`
              : 'Cadastrar Orçamento e Controle de Aprovações'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Registre cotações por Ordem de Serviço e acompanhe as etapas de envio e autorização.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label htmlFor="orc-data" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Data {!editingOrcamento && <span className="text-red-700">*</span>}
              </label>
              <input
                id="orc-data"
                type="date"
                value={form.data}
                onChange={(e) => setForm((prev) => ({ ...prev, data: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label htmlFor="orc-os" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Ordem de Serviço {!editingOrcamento && <span className="text-red-700">*</span>}
              </label>
              <input
                id="orc-os"
                type="text"
                value={form.ordemServico}
                onChange={(e) => setForm((prev) => ({ ...prev, ordemServico: e.target.value }))}
                placeholder="Ex: OS-88412"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="orc-fornecedor"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Fornecedor {!editingOrcamento && <span className="text-red-700">*</span>}
              </label>
              <input
                id="orc-fornecedor"
                type="text"
                list="fornecedores-list"
                value={form.fornecedor}
                onChange={(e) => {
                  setIsFornecedorAuto(false);
                  setForm((prev) => ({ ...prev, fornecedor: e.target.value }));
                }}
                placeholder="Nome do fornecedor..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              <datalist id="fornecedores-list">
                {ASSISTENCIAS_TECNICAS_LIST.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="orc-cotacao"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Cotação N° {!editingOrcamento && <span className="text-red-700">*</span>}
              </label>
              <input
                id="orc-cotacao"
                type="text"
                value={form.cotacaoNumero}
                onChange={(e) => setForm((prev) => ({ ...prev, cotacaoNumero: e.target.value }))}
                placeholder="Ex: COT-2026-309"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="orc-valor" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Valor (R$) {!editingOrcamento && <span className="text-red-700">*</span>}
              </label>
              <input
                id="orc-valor"
                type="text"
                value={form.valor}
                onChange={(e) => setForm((prev) => ({ ...prev, valor: e.target.value }))}
                placeholder="Ex: 680,00"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="orc-patrimonio"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Patrimônio (opcional · vincula Assistência)
                </label>
                <input
                  id="orc-patrimonio"
                  type="text"
                  list="orc-patrimonios-list"
                  maxLength={100}
                  value={form.patrimonio}
                  onChange={(e) => applyPatrimonioLookup(e.target.value)}
                  placeholder="Ex: PAT-41022"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
                <datalist id="orc-patrimonios-list">
                  {patrimoniosDisponiveis.map(([key, label]) => (
                    <option key={key} value={label.split(' — ')[0]}>
                      {label}
                    </option>
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="orc-serie"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Número de Série (opcional · vincula Assistência)
                </label>
                <input
                  id="orc-serie"
                  type="text"
                  list="orc-seriais-list"
                  maxLength={100}
                  value={form.numeroSerie}
                  onChange={(e) => applySerialLookup(e.target.value)}
                  placeholder="Ex: SN-ABC12345"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
                <datalist id="orc-seriais-list">
                  {seriaisDisponiveis.map(([key, label]) => (
                    <option key={key} value={label.split(' — ')[0]}>
                      {label}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            {matchedAssistencia ? (
              <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                <span>
                  Assistência localizada (<strong>{matchedAssistencia.assistenciaTecnica}</strong> ·{' '}
                  {matchedAssistencia.equipamento}) — ao salvar,{' '}
                  <strong>Ordem de Serviço</strong> e <strong>Valor do Serviço</strong> serão
                  preenchidos automaticamente em Assistências.
                </span>
              </div>
            ) : (form.patrimonio.trim() || form.numeroSerie.trim()) ? (
              <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                Nenhuma assistência técnica encontrada para este patrimônio / nº de série no momento.
              </p>
            ) : null}
          </div>

          <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4">
            <p className="text-xs font-semibold text-slate-700 dark:text-neutral-300 mb-3">
              Etapas do Orçamento (Marcar como feito)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-red-300 dark:hover:border-red-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.enviadoEmail}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, enviadoEmail: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">Enviado e-mail</span>
              </label>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-red-300 dark:hover:border-red-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.autorizadoRegional}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, autorizadoRegional: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">Autorizado regional</span>
              </label>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-red-300 dark:hover:border-red-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.autorizadoFornecedor}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, autorizadoFornecedor: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">Autorizado fornecedor</span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-300 dark:border-neutral-800 pt-4">
            {editingOrcamento ? (
              <button
                type="button"
                onClick={() => {
                  onClearEditing();
                  setForm(getInitialOrcamentoForm());
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Cancelar Edição</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setForm(getInitialOrcamentoForm());
                  setErrorMsg('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Limpar</span>
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-5 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60"
            >
              {editingOrcamento ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>Salvar Alterações</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Salvar Orçamento</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Orçamentos Cadastrados ({filteredOrcamentos.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Total listado:{' '}
              <strong className="font-mono tabular-nums text-slate-800 dark:text-neutral-200">
                {formatCurrencyBRL(totalOrcado)}
              </strong>{' '}
              · Clique nas caixas abaixo para ticar as etapas concluídas.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar OS, cotação, pat. ou série..."
              className="w-60 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>
        </div>

        {filteredOrcamentos.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhum orçamento cadastrado ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Data</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Ordem de Serviço</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Fornecedor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Cotação N°</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-right">Valor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-center">Enviado E-mail</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-center">Aut. Regional</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-center">Aut. Fornecedor</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map((orc) => {
                  const isInlineEditing = inlineEditId === orc.id;
                  return (
                    <React.Fragment key={orc.id}>
                      <tr
                        className={`transition-colors ${
                          isInlineEditing || editingOrcamento?.id === orc.id
                            ? 'bg-red-100/50 dark:bg-red-950/30'
                            : 'hover:bg-slate-200/50 dark:hover:bg-neutral-800/60'
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(orc)}
                            title="Visualização rápida"
                            aria-label="Visualizar orçamento"
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td className="py-1.5 pl-2 pr-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {formatDateBR(orc.data)}
                        </td>
                        <td
                          className="py-1.5 px-2.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap cursor-help"
                          title={[
                            `OS: ${orc.ordemServico || '—'}`,
                            orc.patrimonio ? `Patrimônio: ${orc.patrimonio}` : '',
                            orc.numeroSerie ? `Nº Série: ${orc.numeroSerie}` : '',
                            `Fornecedor: ${orc.fornecedor || '—'}`,
                            `Cotação Nº: ${orc.cotacaoNumero || '—'}`,
                            `Valor: ${orc.valor ? formatCurrencyBRL(orc.valor) : '—'}`,
                            `E-mail: ${orc.enviadoEmail ? 'Sim' : 'Não'} · Regional: ${orc.autorizadoRegional ? 'Sim' : 'Não'} · Fornecedor: ${orc.autorizadoFornecedor ? 'Sim' : 'Não'}`,
                          ]
                            .filter(Boolean)
                            .join('\n')}
                        >
                          <div>{orc.ordemServico || '—'}</div>
                          {(orc.patrimonio || orc.numeroSerie) && (
                            <div className="text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                              {[
                                orc.patrimonio ? `Pat: ${orc.patrimonio}` : '',
                                orc.numeroSerie ? `S/N: ${orc.numeroSerie}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 max-w-[220px]">
                          <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={orc.fornecedor || '—'}>
                            {orc.fornecedor || '—'}
                          </div>
                          {(orc.updatedBy || orc.createdBy) && (
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate" title={`Por: ${orc.updatedBy || orc.createdBy}`}>
                              Por: {orc.updatedBy || orc.createdBy}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {orc.cotacaoNumero || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 text-right whitespace-nowrap">
                          {orc.valor ? formatCurrencyBRL(orc.valor) : '—'}
                        </td>

                        <td className="py-1.5 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'enviadoEmail')}
                            aria-label="Alternar Enviado e-mail"
                            className={`inline-flex items-center justify-center rounded-md p-1 transition-colors ${
                              orc.enviadoEmail
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60'
                                : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200'
                            }`}
                          >
                            {orc.enviadoEmail ? (
                              <CheckSquare className="h-3.5 w-3.5" />
                            ) : (
                              <Square className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>

                        <td className="py-1.5 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'autorizadoRegional')}
                            aria-label="Alternar Autorizado regional"
                            className={`inline-flex items-center justify-center rounded-md p-1 transition-colors ${
                              orc.autorizadoRegional
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60'
                                : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200'
                            }`}
                          >
                            {orc.autorizadoRegional ? (
                              <CheckSquare className="h-3.5 w-3.5" />
                            ) : (
                              <Square className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>

                        <td className="py-1.5 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'autorizadoFornecedor')}
                            aria-label="Alternar Autorizado fornecedor"
                            className={`inline-flex items-center justify-center rounded-md p-1 transition-colors ${
                              orc.autorizadoFornecedor
                                ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60'
                                : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200'
                            }`}
                          >
                            {orc.autorizadoFornecedor ? (
                              <CheckSquare className="h-3.5 w-3.5" />
                            ) : (
                              <Square className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>

                        <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(orc)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                                isInlineEditing
                                  ? 'border-red-700 bg-red-700 text-white'
                                  : 'border-slate-300 bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
                              }`}
                            >
                              {isInlineEditing ? (
                                <>
                                  <X className="h-3 w-3" />
                                  <span>Fechar</span>
                                </>
                              ) : (
                                <>
                                  <Pencil className="h-3 w-3" />
                                  <span>Editar</span>
                                </>
                              )}
                            </button>
                            {confirmDeleteId === orc.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteOrcamento(orc.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(orc.id)}
                                aria-label="Excluir orçamento"
                                className="rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isInlineEditing && (
                        <tr className="bg-slate-200/70 dark:bg-neutral-800/70">
                          <td colSpan={10} className="p-5">
                            <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-900 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 pb-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                                  Editando Orçamento ·{' '}
                                  {orc.cotacaoNumero || orc.ordemServico || orc.fornecedor}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                                  Atualize ou preencha os campos que faltavam e clique em Salvar Alterações.
                                </span>
                              </div>

                              {inlineError && (
                                <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-3 py-2 text-xs text-red-800 dark:text-red-300">
                                  {inlineError}
                                </div>
                              )}

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Data
                                  </label>
                                  <input
                                    type="date"
                                    value={inlineForm.data}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({ ...prev, data: e.target.value }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Ordem de Serviço
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.ordemServico}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        ordemServico: e.target.value,
                                      }))
                                    }
                                    placeholder="Ex: OS-88412"
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Fornecedor
                                  </label>
                                  <input
                                    type="text"
                                    list="fornecedores-list"
                                    value={inlineForm.fornecedor}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        fornecedor: e.target.value,
                                      }))
                                    }
                                    placeholder="Nome do fornecedor..."
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Cotação N°
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.cotacaoNumero}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        cotacaoNumero: e.target.value,
                                      }))
                                    }
                                    placeholder="Ex: COT-2026-309"
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Valor (R$)
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.valor}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({ ...prev, valor: e.target.value }))
                                    }
                                    placeholder="Ex: 680,00"
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Patrimônio (opcional · vincula Assistência)
                                    </label>
                                    <input
                                      type="text"
                                      list="orc-patrimonios-list"
                                      maxLength={100}
                                      value={inlineForm.patrimonio}
                                      onChange={(e) =>
                                        setInlineForm((prev) => ({
                                          ...prev,
                                          patrimonio: e.target.value,
                                        }))
                                      }
                                      placeholder="Ex: PAT-41022"
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Número de Série (opcional · vincula Assistência)
                                    </label>
                                    <input
                                      type="text"
                                      list="orc-seriais-list"
                                      maxLength={100}
                                      value={inlineForm.numeroSerie}
                                      onChange={(e) =>
                                        setInlineForm((prev) => ({
                                          ...prev,
                                          numeroSerie: e.target.value,
                                        }))
                                      }
                                      placeholder="Ex: SN-ABC12345"
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                    />
                                  </div>
                                </div>

                                {inlineMatchedAssistencia && (
                                  <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11px] text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200">
                                    <Wrench className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-400" />
                                    <span>
                                      Assistência localizada ({inlineMatchedAssistencia.assistenciaTecnica})
                                      — OS e Valor serão sincronizados em Assistências ao salvar.
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 px-3 py-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={inlineForm.enviadoEmail}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        enviadoEmail: e.target.checked,
                                      }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                                  />
                                  <span className="text-xs font-medium text-slate-800 dark:text-neutral-200">
                                    Enviado e-mail
                                  </span>
                                </label>
                                <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 px-3 py-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={inlineForm.autorizadoRegional}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        autorizadoRegional: e.target.checked,
                                      }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                                  />
                                  <span className="text-xs font-medium text-slate-800 dark:text-neutral-200">
                                    Autorizado regional
                                  </span>
                                </label>
                                <label className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 px-3 py-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={inlineForm.autorizadoFornecedor}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        autorizadoFornecedor: e.target.checked,
                                      }))
                                    }
                                    className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-red-700 focus:ring-red-700"
                                  />
                                  <span className="text-xs font-medium text-slate-800 dark:text-neutral-200">
                                    Autorizado fornecedor
                                  </span>
                                </label>
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInlineEditId(null);
                                    setInlineError('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Cancelar</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={inlineSaving}
                                  onClick={() => void handleSaveInlineEdit(orc.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{inlineSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <TablePagination
          totalItems={pagination.totalItems}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          onChangePage={pagination.setCurrentPage}
          onChangePageSize={pagination.setPageSize}
          label="orçamentos"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Orçamento / Cotação"
        title={
          previewItem
            ? `OS ${previewItem.ordemServico || '—'}${previewItem.cotacaoNumero ? ` · Cot. ${previewItem.cotacaoNumero}` : ''}`
            : ''
        }
        subtitle={previewItem?.fornecedor || 'Fornecedor não informado'}
        fields={
          previewItem
            ? [
                { label: 'Data', value: formatDateBR(previewItem.data), mono: true },
                { label: 'Ordem de Serviço', value: previewItem.ordemServico || '—', mono: true },
                { label: 'Patrimônio', value: previewItem.patrimonio || '—', mono: true },
                { label: 'Número de Série', value: previewItem.numeroSerie || '—', mono: true },
                { label: 'Fornecedor', value: previewItem.fornecedor || '—' },
                { label: 'Cotação Nº', value: previewItem.cotacaoNumero || '—', mono: true },
                {
                  label: 'Valor',
                  value: previewItem.valor ? formatCurrencyBRL(previewItem.valor) : '—',
                  mono: true,
                },
                {
                  label: 'Enviado por E-mail',
                  value: previewItem.enviadoEmail ? 'Sim' : 'Pendente',
                },
                {
                  label: 'Autorização Regional',
                  value: previewItem.autorizadoRegional ? 'Autorizado' : 'Pendente',
                },
                {
                  label: 'Autorização Fornecedor',
                  value: previewItem.autorizadoFornecedor ? 'Autorizado' : 'Pendente',
                },
              ]
            : []
        }
        footerMeta={
          previewItem && (previewItem.updatedBy || previewItem.createdBy)
            ? `Última atualização em ${formatDateBR(previewItem.updatedAt)} por ${previewItem.updatedBy || previewItem.createdBy}`
            : undefined
        }
        onEdit={
          previewItem
            ? () => {
                handleStartInlineEdit(previewItem);
              }
            : undefined
        }
      />
    </div>
  );
};
