import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpFromLine,
  Building2,
  Calculator,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  HelpCircle,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ASSISTENCIAS_TECNICAS_LIST,
  formatCurrencyBRL,
  formatDateBR,
  formatPendingDuration,
  formatRecordIdentifier,
  getDateOnlyStartMs,
  getDaysElapsed,
  getEntradaDateISO,
  getEntradaStartMs,
  getTodayISO,
} from '../constants/catalogs';
import { lookupEntradaByPatrimonio } from '../services/storage';
import {
  AppDatabase,
  AssistenciaRecord,
  SituacaoConserto,
  SituacaoServico,
} from '../types/inventory';
import { RecordPreviewModal } from './RecordPreviewModal';
import { TablePagination, usePagination } from './TablePagination';

interface AssistenciasViewProps {
  db: AppDatabase;
  prefillPatrimonio?: string;
  editingAssistencia: AssistenciaRecord | null;
  onSaveAssistencia: (
    data: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAssistencia: (id: string) => void;
  onSelectForEdit: (item: AssistenciaRecord | null) => void;
  onClearEditing: () => void;
  onSendToSaida: (patrimonio: string) => void;
  onSendToOrcamento: (assistencia: AssistenciaRecord) => void;
}

const getInitialAssistenciaForm = () => ({
  patrimonio: '',
  numeroSerie: '',
  equipamento: '',
  descricao: '',
  unidade: '',
  setor: '',
  dataEnvio: getTodayISO(),
  ordemServico: '',
  assistenciaTecnica: '',
  valorServico: '',
  descricaoServico: '',
  dataAutorizacao: '',
  dataRecebimento: '',
  situacaoConserto: 'Conserto realizado' as SituacaoConserto,
  situacaoServico: 'Na autorizada' as SituacaoServico,
});

const ASSISTENCIA_HELP_ITEMS = [
  {
    matchKey: 'impremicro',
    selectValue: 'Impremicro',
    empresa: 'IMPREMICRO',
    telefone: '+55 85 9948-1012',
    coleta: 'Faz a coleta',
    fazColeta: true,
    equipamentos: 'Monitores, impressoras laser HP, estabilizadores e nobreaks 1400va e 700va',
    cardTone:
      'border-emerald-300/75 bg-emerald-50/55 dark:border-emerald-800/45 dark:bg-emerald-950/20',
    headerDivider: 'border-emerald-200/70 dark:border-emerald-800/35',
    titleTone: 'text-emerald-950 dark:text-emerald-200',
    iconTone: 'text-emerald-700 dark:text-emerald-400',
  },
  {
    matchKey: 'lw informática',
    selectValue: 'LW Informática',
    empresa: 'LW INFORMÁTICA',
    telefone: '+55 85 9839-0036',
    coleta: 'Solicitar o carro com o Marketing',
    fazColeta: false,
    equipamentos: 'Projetores Epson, impressoras Epson Ecotank e Impressora Laser',
    cardTone:
      'border-sky-300/75 bg-sky-50/55 dark:border-sky-800/45 dark:bg-sky-950/20',
    headerDivider: 'border-sky-200/70 dark:border-sky-800/35',
    titleTone: 'text-sky-950 dark:text-sky-200',
    iconTone: 'text-sky-700 dark:text-sky-400',
  },
  {
    matchKey: 'ds store',
    selectValue: 'DS Store',
    empresa: 'DS STORE',
    telefone: '+55 85 9851-3198',
    coleta: 'Solicitar o carro com o Marketing',
    fazColeta: false,
    equipamentos: 'Projetores Epson, Benq, LG, Notebooks, Chromebooks e TVs',
    cardTone:
      'border-indigo-300/70 bg-indigo-50/50 dark:border-indigo-800/45 dark:bg-indigo-950/20',
    headerDivider: 'border-indigo-200/65 dark:border-indigo-800/35',
    titleTone: 'text-indigo-950 dark:text-indigo-200',
    iconTone: 'text-indigo-700 dark:text-indigo-400',
  },
  {
    matchKey: 'fattax',
    selectValue: 'Fattax',
    empresa: 'FATTAX',
    telefone: '+55 85 3256-6989',
    coleta: 'Solicitar o carro com o Marketing',
    fazColeta: false,
    equipamentos: 'Nobreaks senoidal 3kva, 4kva e 2.2 Kva',
    cardTone:
      'border-amber-300/75 bg-amber-50/55 dark:border-amber-800/45 dark:bg-amber-950/20',
    headerDivider: 'border-amber-200/70 dark:border-amber-800/35',
    titleTone: 'text-amber-950 dark:text-amber-200',
    iconTone: 'text-amber-700 dark:text-amber-400',
  },
];

export const AssistenciasView: React.FC<AssistenciasViewProps> = ({
  db,
  prefillPatrimonio,
  editingAssistencia,
  onSaveAssistencia,
  onDeleteAssistencia,
  onSelectForEdit,
  onClearEditing,
  onSendToSaida,
  onSendToOrcamento,
}) => {
  const [form, setForm] = useState(getInitialAssistenciaForm);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineForm, setInlineForm] = useState(getInitialAssistenciaForm);
  const [inlineError, setInlineError] = useState('');
  const [inlineSaving, setInlineSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [situacaoFilter, setSituacaoFilter] = useState<'all' | SituacaoServico>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<AssistenciaRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [showHelp, setShowHelp] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gestao_assistencia_show_help') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleHelp = () => {
    setShowHelp((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('gestao_assistencia_show_help', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const applyPatrimonioLookup = (patValue: string) => {
    const found = lookupEntradaByPatrimonio(patValue, db);
    if (found) {
      setForm((prev) => ({
        ...prev,
        patrimonio: patValue,
        numeroSerie: found.numeroSerie || prev.numeroSerie,
        equipamento: found.equipamento,
        descricao: found.descricao,
        unidade: found.unidade,
        setor: found.setor,
      }));
    } else {
      setForm((prev) => ({ ...prev, patrimonio: patValue }));
    }
  };

  const applySerialLookup = (serialValue: string) => {
    const found = lookupEntradaByPatrimonio(serialValue, db);
    if (found) {
      setForm((prev) => ({
        ...prev,
        numeroSerie: serialValue,
        patrimonio: found.patrimonio || prev.patrimonio,
        equipamento: found.equipamento,
        descricao: found.descricao,
        unidade: found.unidade,
        setor: found.setor,
      }));
    } else {
      setForm((prev) => ({ ...prev, numeroSerie: serialValue }));
    }
  };

  useEffect(() => {
    if (editingAssistencia) {
      setForm({
        patrimonio: editingAssistencia.patrimonio,
        numeroSerie: editingAssistencia.numeroSerie || '',
        equipamento: editingAssistencia.equipamento,
        descricao: editingAssistencia.descricao,
        unidade: editingAssistencia.unidade,
        setor: editingAssistencia.setor,
        dataEnvio: editingAssistencia.dataEnvio,
        ordemServico: editingAssistencia.ordemServico,
        assistenciaTecnica: editingAssistencia.assistenciaTecnica,
        valorServico: editingAssistencia.valorServico,
        descricaoServico: editingAssistencia.descricaoServico,
        dataAutorizacao: editingAssistencia.dataAutorizacao,
        dataRecebimento: editingAssistencia.dataRecebimento,
        situacaoConserto: editingAssistencia.situacaoConserto,
        situacaoServico: editingAssistencia.situacaoServico,
      });
      setErrorMsg('');
    } else {
      const next = getInitialAssistenciaForm();
      if (prefillPatrimonio) {
        const found = lookupEntradaByPatrimonio(prefillPatrimonio, db);
        if (found) {
          next.patrimonio = found.patrimonio || '';
          next.numeroSerie = found.numeroSerie || '';
          if (!next.patrimonio && !next.numeroSerie) {
            next.patrimonio = prefillPatrimonio;
          }
          next.equipamento = found.equipamento;
          next.descricao = found.descricao;
          next.unidade = found.unidade;
          next.setor = found.setor;
        } else {
          next.patrimonio = prefillPatrimonio;
        }
      }
      setForm(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingAssistencia, prefillPatrimonio]);

  const patrimoniosDisponiveis = useMemo(() => {
    const unique = new Map<string, string>();
    for (const e of db.entradas) {
      const key = e.patrimonio.trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${e.equipamento} (${e.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.entradas]);

  const seriaisDisponiveis = useMemo(() => {
    const unique = new Map<string, string>();
    for (const e of db.entradas) {
      const key = (e.numeroSerie || '').trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${e.equipamento} (${e.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.entradas]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!form.patrimonio.trim() && !form.numeroSerie.trim()) {
      setErrorMsg('Informe o Patrimônio ou o Número de Série do equipamento.');
      return;
    }
    if (!form.assistenciaTecnica.trim()) {
      setErrorMsg('Selecione a Assistência Técnica no menu suspenso.');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    const res = await onSaveAssistencia(
      {
        patrimonio: form.patrimonio.trim(),
        numeroSerie: form.numeroSerie.trim(),
        equipamento: form.equipamento.trim(),
        descricao: form.descricao.trim(),
        unidade: form.unidade.trim(),
        setor: form.setor.trim(),
        dataEnvio: form.dataEnvio,
        ordemServico: form.ordemServico.trim(),
        assistenciaTecnica: form.assistenciaTecnica,
        valorServico: form.valorServico.trim(),
        descricaoServico: form.descricaoServico.trim(),
        dataAutorizacao: form.dataAutorizacao,
        dataRecebimento: form.dataRecebimento,
        situacaoConserto: form.situacaoConserto,
        situacaoServico: form.situacaoServico,
      },
      editingAssistencia?.id
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar a assistência.');
      return;
    }

    if (!editingAssistencia) {
      setForm(getInitialAssistenciaForm());
    }
  };

  const handleStartInlineEdit = (item: AssistenciaRecord) => {
    if (inlineEditId === item.id) {
      setInlineEditId(null);
      setInlineError('');
      return;
    }
    if (editingAssistencia) {
      onClearEditing();
    }
    setInlineEditId(item.id);
    setInlineForm({
      patrimonio: item.patrimonio,
      numeroSerie: item.numeroSerie || '',
      equipamento: item.equipamento,
      descricao: item.descricao,
      unidade: item.unidade,
      setor: item.setor,
      dataEnvio: item.dataEnvio,
      ordemServico: item.ordemServico,
      assistenciaTecnica: item.assistenciaTecnica,
      valorServico: item.valorServico,
      descricaoServico: item.descricaoServico,
      dataAutorizacao: item.dataAutorizacao,
      dataRecebimento: item.dataRecebimento,
      situacaoConserto: item.situacaoConserto,
      situacaoServico: item.situacaoServico,
    });
    setInlineError('');
    setConfirmDeleteId(null);
  };

  const handleSaveInlineEdit = async (id: string) => {
    if (inlineSaving) return;
    if (!inlineForm.patrimonio.trim() && !inlineForm.numeroSerie.trim()) {
      setInlineError('Informe o Patrimônio ou o Número de Série do equipamento.');
      return;
    }
    if (!inlineForm.assistenciaTecnica.trim()) {
      setInlineError('Selecione a Assistência Técnica.');
      return;
    }
    setInlineError('');
    setInlineSaving(true);
    const res = await onSaveAssistencia(
      {
        patrimonio: inlineForm.patrimonio.trim(),
        numeroSerie: inlineForm.numeroSerie.trim(),
        equipamento: inlineForm.equipamento.trim(),
        descricao: inlineForm.descricao.trim(),
        unidade: inlineForm.unidade.trim(),
        setor: inlineForm.setor.trim(),
        dataEnvio: inlineForm.dataEnvio,
        ordemServico: inlineForm.ordemServico.trim(),
        assistenciaTecnica: inlineForm.assistenciaTecnica,
        valorServico: inlineForm.valorServico.trim(),
        descricaoServico: inlineForm.descricaoServico.trim(),
        dataAutorizacao: inlineForm.dataAutorizacao,
        dataRecebimento: inlineForm.dataRecebimento,
        situacaoConserto: inlineForm.situacaoConserto,
        situacaoServico: inlineForm.situacaoServico,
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

  const filteredAssistencias = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.assistencias
      .filter((a) => {
        if (situacaoFilter !== 'all' && a.situacaoServico !== situacaoFilter) return false;
        if (!q) return true;
        const fields = [
          a.patrimonio,
          a.numeroSerie || '',
          a.equipamento,
          a.descricao,
          a.unidade,
          a.setor,
          a.dataEnvio,
          a.ordemServico,
          a.assistenciaTecnica,
          a.valorServico,
          a.descricaoServico,
          a.dataAutorizacao,
          a.dataRecebimento,
          a.situacaoConserto,
          a.situacaoServico,
          a.createdBy || '',
          a.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.assistencias, searchQuery, situacaoFilter]);

  const pagination = usePagination(
    filteredAssistencias,
    'assistencias',
    `${searchQuery}|${situacaoFilter}`
  );

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              {editingAssistencia
                ? `Editando Assistência · ${formatRecordIdentifier(editingAssistencia.patrimonio, editingAssistencia.numeroSerie)}`
                : 'Enviar / Registrar Equipamento em Assistência Técnica'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Informe o patrimônio ou número de série cadastrado na Entrada para preencher
              equipamento, descrição, unidade e setor automaticamente. O status na Entrada mudará
              para <strong>Assistência</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleHelp}
            aria-expanded={showHelp}
            className={`inline-flex items-center gap-1.5 self-start sm:self-center rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showHelp
                ? 'border-salta-300 bg-salta-50/80 text-salta-800 hover:bg-salta-100/80 dark:border-salta-800/60 dark:bg-salta-950/40 dark:text-salta-200 dark:hover:bg-salta-950/60'
                : 'border-slate-300 bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Ajuda · Coleta e Equipamentos</span>
            {showHelp ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {showHelp && (
          <div className="border-b border-slate-300 bg-slate-200/45 dark:border-neutral-800 dark:bg-neutral-950/70 px-6 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800 dark:text-neutral-200">
                  Ajuda — Coleta, Carro com o Marketing e Equipamentos por Empresa
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-neutral-400">
                <span className="inline-flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-300">
                  <Truck className="h-3.5 w-3.5" />
                  <span>Faz a coleta</span>
                </span>
                <span aria-hidden="true" className="text-slate-400 dark:text-neutral-600">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-300">
                  <Car className="h-3.5 w-3.5" />
                  <span>Solicitar o carro com o Marketing</span>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {ASSISTENCIA_HELP_ITEMS.map((item) => {
                const isSelected =
                  form.assistenciaTecnica.trim().toLowerCase() === item.matchKey;
                return (
                  <div
                    key={item.empresa}
                    className={`rounded-lg border p-3.5 transition-colors ${item.cardTone} ${
                      isSelected
                        ? 'ring-2 ring-salta-500/35 border-salta-500 dark:border-salta-700/80 dark:ring-salta-500/25'
                        : ''
                    }`}
                  >
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 mb-2.5 ${item.headerDivider}`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            assistenciaTecnica: item.selectValue,
                          }))
                        }
                        title={`Selecionar ${item.selectValue} no formulário`}
                        className="inline-flex items-center gap-2 text-left group"
                      >
                        <Building2 className={`h-4 w-4 shrink-0 ${item.iconTone}`} />
                        <span
                          className={`font-display text-sm font-bold tracking-tight group-hover:underline ${item.titleTone}`}
                        >
                          {item.empresa}
                        </span>
                        {isSelected && (
                          <span className="text-[11px] font-medium text-salta-700 dark:text-salta-300">
                            · Selecionada
                          </span>
                        )}
                      </button>

                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                          item.fazColeta
                            ? 'border-emerald-300/80 bg-emerald-100/60 text-emerald-900 dark:border-emerald-800/55 dark:bg-emerald-950/45 dark:text-emerald-300'
                            : 'border-amber-300/80 bg-amber-100/60 text-amber-900 dark:border-amber-800/55 dark:bg-amber-950/45 dark:text-amber-300'
                        }`}
                      >
                        {item.fazColeta ? (
                          <Truck className="h-3 w-3 shrink-0" />
                        ) : (
                          <Car className="h-3 w-3 shrink-0" />
                        )}
                        <span>{item.coleta}</span>
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300">
                        <Phone className={`h-3.5 w-3.5 shrink-0 ${item.iconTone}`} />
                        <span className="font-medium">{item.telefone}</span>
                      </div>

                      <div className="flex items-start gap-1.5 text-slate-700 dark:text-neutral-300">
                        <Wrench className="h-3.5 w-3.5 mt-0.5 text-slate-500 dark:text-neutral-400 shrink-0" />
                        <span>
                          <strong className="font-medium text-slate-900 dark:text-neutral-100">
                            Conserto:
                          </strong>{' '}
                          {item.equipamentos}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="assist-patrimonio"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Patrimônio (ou Nº Série)
              </label>
              <input
                id="assist-patrimonio"
                type="text"
                maxLength={100}
                list="assist-patrimonios-list"
                value={form.patrimonio}
                onChange={(e) => applyPatrimonioLookup(e.target.value)}
                placeholder="Digite ou selecione..."
                className="w-full rounded-lg border border-blue-300 bg-blue-50/30 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-blue-800/70 dark:bg-blue-950/20 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
              <datalist id="assist-patrimonios-list">
                {patrimoniosDisponiveis.map(([key, label]) => {
                  const rawPat = label.split(' — ')[0];
                  return (
                    <option key={key} value={rawPat}>
                      {label}
                    </option>
                  );
                })}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="assist-serie"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Número de Série
              </label>
              <input
                id="assist-serie"
                type="text"
                maxLength={100}
                list="assist-seriais-list"
                value={form.numeroSerie}
                onChange={(e) => applySerialLookup(e.target.value)}
                placeholder="Ex: SN-ABC12345"
                className="w-full rounded-lg border border-blue-300 bg-blue-50/30 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-blue-800/70 dark:bg-blue-950/20 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
              <datalist id="assist-seriais-list">
                {seriaisDisponiveis.map(([key, label]) => {
                  const rawSn = label.split(' — ')[0];
                  return (
                    <option key={key} value={rawSn}>
                      {label}
                    </option>
                  );
                })}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="assist-equipamento"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Equipamento
              </label>
              <input
                id="assist-equipamento"
                type="text"
                value={form.equipamento}
                onChange={(e) => setForm((prev) => ({ ...prev, equipamento: e.target.value }))}
                placeholder="Auto-preenchido"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="assist-unidade"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Unidade
              </label>
              <input
                id="assist-unidade"
                type="text"
                value={form.unidade}
                onChange={(e) => setForm((prev) => ({ ...prev, unidade: e.target.value }))}
                placeholder="Auto-preenchida"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="assist-setor" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Setor
              </label>
              <input
                id="assist-setor"
                type="text"
                value={form.setor}
                onChange={(e) => setForm((prev) => ({ ...prev, setor: e.target.value }))}
                placeholder="Auto-preenchido"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="assist-descricao"
              className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
            >
              Descrição / Configuração
            </label>
            <input
              id="assist-descricao"
              type="text"
              value={form.descricao}
              onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Auto-preenchida pela entrada"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="assist-tecnica"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Assistência Técnica *
              </label>
              <select
                id="assist-tecnica"
                value={form.assistenciaTecnica}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, assistenciaTecnica: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="">Selecione a assistência...</option>
                {ASSISTENCIAS_TECNICAS_LIST.map((nome) => (
                  <option key={nome} value={nome}>
                    {nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="assist-os" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Ordem de Serviço (OS)
              </label>
              <input
                id="assist-os"
                type="text"
                value={form.ordemServico}
                onChange={(e) => setForm((prev) => ({ ...prev, ordemServico: e.target.value }))}
                placeholder="Ex: OS-88412"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="assist-valor" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Valor do Serviço (R$)
              </label>
              <input
                id="assist-valor"
                type="text"
                value={form.valorServico}
                onChange={(e) => setForm((prev) => ({ ...prev, valorServico: e.target.value }))}
                placeholder="Ex: 450,00"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="assist-envio" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Data de Envio
              </label>
              <input
                id="assist-envio"
                type="date"
                value={form.dataEnvio}
                onChange={(e) => setForm((prev) => ({ ...prev, dataEnvio: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="assist-autorizacao"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Data da Autorização
              </label>
              <input
                id="assist-autorizacao"
                type="date"
                value={form.dataAutorizacao}
                onChange={(e) => setForm((prev) => ({ ...prev, dataAutorizacao: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="assist-recebimento"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Data de Recebimento
              </label>
              <input
                id="assist-recebimento"
                type="date"
                value={form.dataRecebimento}
                onChange={(e) => setForm((prev) => ({ ...prev, dataRecebimento: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="assist-situacao-conserto"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Situação do Conserto *
              </label>
              <select
                id="assist-situacao-conserto"
                value={form.situacaoConserto}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    situacaoConserto: e.target.value as SituacaoConserto,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="Pendente">Pendente</option>
                <option value="Conserto realizado">Conserto realizado</option>
                <option value="Sem conserto">Sem conserto</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="assist-situacao-servico"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Situação do Serviço *
              </label>
              <select
                id="assist-situacao-servico"
                value={form.situacaoServico}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    situacaoServico: e.target.value as SituacaoServico,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="Na autorizada">Na autorizada</option>
                <option value="Recebido">Recebido</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="assist-desc-servico"
              className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
            >
              Descrição do Serviço
            </label>
            <textarea
              id="assist-desc-servico"
              rows={3}
              value={form.descricaoServico}
              onChange={(e) => setForm((prev) => ({ ...prev, descricaoServico: e.target.value }))}
              placeholder="Diagnóstico técnico, peças trocadas ou laudo da assistência..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-300 dark:border-neutral-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Equipamentos salvos aqui aparecem com status <strong>Assistência</strong> na Entrada de
              Material até terem sua devolução concluída na Saída.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {editingAssistencia ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearEditing();
                    setForm(getInitialAssistenciaForm());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Cancelar Edição</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForm(getInitialAssistenciaForm());
                    setErrorMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Limpar</span>
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-5 py-2 text-sm font-medium text-white hover:bg-salta-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {editingAssistencia ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Salvar Assistência</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Equipamentos em Assistência ({filteredAssistencias.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Acompanhe autorizações, prazos, valores e recebimentos das autorizadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'Na autorizada', label: 'Na autorizada' },
                  { id: 'Recebido', label: 'Recebido' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSituacaoFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    situacaoFilter === tab.id
                      ? 'bg-salta-700 text-white shadow-xs'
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
                placeholder="Pesquisar assistência, OS..."
                className="w-52 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>
        </div>

        {filteredAssistencias.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhum atendimento em assistência registrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Patrimônio / Nº Série</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Equipamento / Unidade</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Assistência / OS</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Datas (Envio / Aut. / Rec.)</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-right">Valor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Situação</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map((item) => {
                  const isInlineEditing = inlineEditId === item.id;
                  const linkedEntrada = lookupEntradaByPatrimonio(
                    item.patrimonio || item.numeroSerie || '',
                    db
                  );
                  const nowMs = Date.now();
                  const envioElapsedMs =
                    item.dataEnvio
                      ? Math.max(0, nowMs - getDateOnlyStartMs(item.dataEnvio, nowMs))
                      : 0;
                  const envioDays = getDaysElapsed(envioElapsedMs);
                  const entradaDateISO = linkedEntrada ? getEntradaDateISO(linkedEntrada) : '';
                  const totalEntradaMs = linkedEntrada
                    ? Math.max(0, nowMs - getEntradaStartMs(linkedEntrada, nowMs))
                    : 0;
                  const showElapsed = item.situacaoServico === 'Na autorizada' && Boolean(item.dataEnvio);
                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        className={`transition-colors ${
                          isInlineEditing || editingAssistencia?.id === item.id
                            ? 'bg-salta-100/50 dark:bg-salta-950/30'
                            : 'hover:bg-slate-200/50 dark:hover:bg-neutral-800/60'
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            title="Visualização rápida"
                            aria-label="Visualizar assistência"
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td
                          className="py-1.5 pl-2 pr-2.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap cursor-help"
                          title={[
                            item.patrimonio ? `Patrimônio: ${item.patrimonio}` : '',
                            item.numeroSerie ? `Nº Série: ${item.numeroSerie}` : '',
                            `Equipamento: ${item.equipamento || '—'}`,
                            `Assistência: ${item.assistenciaTecnica}`,
                            `OS: ${item.ordemServico || '—'}`,
                            `Envio: ${formatDateBR(item.dataEnvio)}`,
                            `Situação: ${item.situacaoServico} · ${item.situacaoConserto}`,
                            item.descricaoServico ? `Serviço: ${item.descricaoServico}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n')}
                        >
                          <div>{item.patrimonio || '—'}</div>
                          {item.numeroSerie && (
                            <div className="text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                              S/N: {item.numeroSerie}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 max-w-[220px]">
                          <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={item.equipamento || '—'}>
                            {item.equipamento || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate" title={`${item.unidade || '—'} · ${item.setor || '—'}`}>
                            {item.unidade || '—'} · {item.setor || '—'}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 max-w-[200px]">
                          <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={item.assistenciaTecnica}>
                            {item.assistenciaTecnica}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-neutral-400">
                            OS: {item.ordemServico || '—'}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span>Envio: {formatDateBR(item.dataEnvio)}</span>
                            {showElapsed && (
                              <span
                                className={`font-semibold ${
                                  envioDays >= 15
                                    ? 'text-red-700 dark:text-red-400'
                                    : envioDays >= 7
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-blue-700 dark:text-blue-400'
                                }`}
                              >
                                ({formatPendingDuration(envioElapsedMs)})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                            {entradaDateISO ? (
                              <>
                                Ent: {formatDateBR(entradaDateISO)}
                                {showElapsed && ` (${formatPendingDuration(totalEntradaMs)})`} ·{' '}
                              </>
                            ) : null}
                            Aut: {formatDateBR(item.dataAutorizacao)} · Rec:{' '}
                            {formatDateBR(item.dataRecebimento)}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 font-mono font-medium tabular-nums text-slate-900 dark:text-neutral-100 text-right whitespace-nowrap">
                          {item.valorServico ? formatCurrencyBRL(item.valorServico) : '—'}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                item.situacaoServico === 'Recebido'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300'
                              }`}
                            >
                              {item.situacaoServico}
                            </span>
                            <span
                              className={`text-[11px] ${
                                item.situacaoConserto === 'Pendente'
                                  ? 'font-medium text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-neutral-400'
                              }`}
                            >
                              {item.situacaoConserto}
                            </span>
                          </div>
                          {(item.updatedBy || item.createdBy) && (
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 truncate max-w-[160px]" title={`Por: ${item.updatedBy || item.createdBy}`}>
                              Por: {item.updatedBy || item.createdBy}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(item)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                                isInlineEditing
                                  ? 'border-salta-700 bg-salta-700 text-white'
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
                            <button
                              type="button"
                              onClick={() => onSendToOrcamento(item)}
                              title="Gerar Orçamento a partir desta Assistência"
                              className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-blue-100/70 px-2 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                            >
                              <Calculator className="h-3 w-3" />
                              <span>Orçamento</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendToSaida(item.patrimonio || item.numeroSerie || '')}
                              title="Enviar para Saída de Equipamentos"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100/70 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                            >
                              <ArrowUpFromLine className="h-3 w-3" />
                              <span>Saída</span>
                            </button>
                            {confirmDeleteId === item.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteAssistencia(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label="Excluir assistência"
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
                          <td colSpan={8} className="p-5">
                            <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-900 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 pb-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                                  Editando Assistência ·{' '}
                                  {formatRecordIdentifier(item.patrimonio, item.numeroSerie)}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                                  Preencha os dados que faltavam e clique em Salvar Alterações.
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
                                    Patrimônio (ou Nº Série)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={100}
                                    value={inlineForm.patrimonio}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        patrimonio: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Número de Série
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={100}
                                    value={inlineForm.numeroSerie}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        numeroSerie: e.target.value,
                                      }))
                                    }
                                    placeholder="Ex: SN-ABC12345"
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Equipamento
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.equipamento}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        equipamento: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Unidade
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.unidade}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        unidade: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Setor
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.setor}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        setor: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Assistência Técnica *
                                  </label>
                                  <select
                                    value={inlineForm.assistenciaTecnica}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        assistenciaTecnica: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  >
                                    <option value="">Selecione...</option>
                                    {ASSISTENCIAS_TECNICAS_LIST.map((nome) => (
                                      <option key={nome} value={nome}>
                                        {nome}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Ordem de Serviço (OS)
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
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Valor do Serviço (R$)
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.valorServico}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        valorServico: e.target.value,
                                      }))
                                    }
                                    placeholder="Ex: 450,00"
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Data de Envio
                                  </label>
                                  <input
                                    type="date"
                                    value={inlineForm.dataEnvio}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        dataEnvio: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Data da Autorização
                                  </label>
                                  <input
                                    type="date"
                                    value={inlineForm.dataAutorizacao}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        dataAutorizacao: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Data de Recebimento
                                  </label>
                                  <input
                                    type="date"
                                    value={inlineForm.dataRecebimento}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        dataRecebimento: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Situação do Conserto
                                  </label>
                                  <select
                                    value={inlineForm.situacaoConserto}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        situacaoConserto: e.target.value as SituacaoConserto,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  >
                                    <option value="Pendente">Pendente</option>
                                    <option value="Conserto realizado">Conserto realizado</option>
                                    <option value="Sem conserto">Sem conserto</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Situação do Serviço
                                  </label>
                                  <select
                                    value={inlineForm.situacaoServico}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        situacaoServico: e.target.value as SituacaoServico,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  >
                                    <option value="Na autorizada">Na autorizada</option>
                                    <option value="Recebido">Recebido</option>
                                  </select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Descrição / Configuração do Equipamento
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.descricao}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        descricao: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Descrição do Serviço
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.descricaoServico}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        descricaoServico: e.target.value,
                                      }))
                                    }
                                    placeholder="Diagnóstico técnico, peças trocadas ou laudo..."
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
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
                                  onClick={() => void handleSaveInlineEdit(item.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-salta-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-salta-800 disabled:opacity-60"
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
          label="assistências"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Assistência Técnica"
        title={
          previewItem
            ? `OS ${previewItem.ordemServico || '—'} · ${formatRecordIdentifier(previewItem.patrimonio, previewItem.numeroSerie)}`
            : ''
        }
        subtitle={
          previewItem
            ? `${previewItem.assistenciaTecnica} · ${previewItem.equipamento || 'Equipamento não informado'}`
            : undefined
        }
        badge={
          previewItem ? (
            <span
              className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                previewItem.situacaoServico === 'Recebido'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300'
              }`}
            >
              {previewItem.situacaoServico}
            </span>
          ) : undefined
        }
        fields={
          previewItem
            ? [
                { label: 'Patrimônio', value: previewItem.patrimonio || '—', mono: true },
                { label: 'Número de Série', value: previewItem.numeroSerie || '—', mono: true },
                { label: 'Ordem de Serviço', value: previewItem.ordemServico || '—', mono: true },
                { label: 'Assistência Técnica', value: previewItem.assistenciaTecnica },
                { label: 'Equipamento', value: previewItem.equipamento || '—' },
                {
                  label: 'Unidade / Setor',
                  value: `${previewItem.unidade || '—'} · ${previewItem.setor || '—'}`,
                },
                {
                  label: 'Valor do Serviço',
                  value: previewItem.valorServico ? formatCurrencyBRL(previewItem.valorServico) : '—',
                  mono: true,
                },
                { label: 'Data de Envio', value: formatDateBR(previewItem.dataEnvio), mono: true },
                {
                  label: 'Data de Autorização',
                  value: formatDateBR(previewItem.dataAutorizacao),
                  mono: true,
                },
                {
                  label: 'Data de Recebimento',
                  value: formatDateBR(previewItem.dataRecebimento),
                  mono: true,
                },
                { label: 'Situação do Conserto', value: previewItem.situacaoConserto },
                ...(previewItem.descricao
                  ? [
                      {
                        label: 'Descrição do Equipamento',
                        value: previewItem.descricao,
                        fullWidth: true,
                      },
                    ]
                  : []),
                {
                  label: 'Descrição do Serviço',
                  value: previewItem.descricaoServico || 'Não informado',
                  fullWidth: true,
                },
              ]
            : []
        }
        footerMeta={
          previewItem && (previewItem.updatedBy || previewItem.createdBy)
            ? `Última atualização em ${formatDateBR(previewItem.updatedAt)} por ${previewItem.updatedBy || previewItem.createdBy}`
            : undefined
        }
        extraActions={
          previewItem ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const target = previewItem;
                  setPreviewItem(null);
                  onSendToOrcamento(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300"
              >
                <Calculator className="h-3.5 w-3.5" />
                <span>Gerar Orçamento</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const idQuery = previewItem.patrimonio || previewItem.numeroSerie || '';
                  setPreviewItem(null);
                  onSendToSaida(idQuery);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                <span>Enviar p/ Saída</span>
              </button>
            </>
          ) : undefined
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
