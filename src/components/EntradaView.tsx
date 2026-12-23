import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Layers, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  EQUIPAMENTOS_LIST,
  formatDateBR,
  formatPendingDuration,
  formatRecordIdentifier,
  getDaysElapsed,
  getEntradaDateISO,
  getEntradaStartMs,
  getRecordIdentifierKey,
  getTodayISO,
  identifiersMatch,
  MESES_LIST,
  normalizePatrimonio,
  STATUS_LABELS,
  UNIDADES_ENTRADA_LIST,
} from '../constants/catalogs';
import {
  findCatalogPatrimonioForComputer,
  findEntradaComputerConflict,
  lookupComputerNameByPatrimonio,
  normalizeComputerKey,
} from '../constants/computerCatalog';
import { generateId, getEntradaStatus } from '../services/storage';
import { AppDatabase, EntradaMaterial, EquipmentStatus } from '../types/inventory';
import { RecordPreviewModal } from './RecordPreviewModal';
import { StatusBadge } from './StatusBadge';
import { TablePagination, usePagination } from './TablePagination';

type EntradaFormData = Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'>;
type EntradaSavePayload = EntradaFormData & { confirmComputerReassignment?: boolean };
type PendingProtocolItem = EntradaSavePayload & { tempId: string };

interface EntradaViewProps {
  db: AppDatabase;
  editingEntrada: EntradaMaterial | null;
  onSaveEntrada: (
    data: EntradaSavePayload,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveEntradasBatch: (
    items: EntradaSavePayload[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteEntrada: (id: string) => void;
  onSelectForEdit: (entrada: EntradaMaterial | null) => void;
  onClearEditing: () => void;
}

const getInitialForm = () => {
  const now = new Date();
  return {
    ano: String(now.getFullYear()),
    mes: String(now.getMonth() + 1).padStart(2, '0'),
    dataEntrada: getTodayISO(),
    protocoloEntrada: '',
    equipamento: '',
    patrimonio: '',
    numeroSerie: '',
    nomeComputador: '',
    descricao: '',
    unidade: '',
    setor: '',
    defeitoRelatado: '',
    acompanhaAlgo: false,
    acompanhaDescricao: '',
  };
};

export const EntradaView: React.FC<EntradaViewProps> = ({
  db,
  editingEntrada,
  onSaveEntrada,
  onSaveEntradasBatch,
  onDeleteEntrada,
  onSelectForEdit,
  onClearEditing,
}) => {
  const [form, setForm] = useState(getInitialForm);
  const [pendingItems, setPendingItems] = useState<PendingProtocolItem[]>([]);
  const [isNomeComputadorAuto, setIsNomeComputadorAuto] = useState(false);
  const [confirmCatalogOverride, setConfirmCatalogOverride] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<{
    entrada: EntradaMaterial;
    status: EquipmentStatus;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const sortedEquipamentos = useMemo(
    () => [...EQUIPAMENTOS_LIST].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    []
  );

  const unidadeOptions = useMemo(() => {
    const current = form.unidade.trim();
    if (current && !UNIDADES_ENTRADA_LIST.includes(current)) {
      return [current, ...UNIDADES_ENTRADA_LIST];
    }
    return UNIDADES_ENTRADA_LIST;
  }, [form.unidade]);

  const patLookup = useMemo(
    () => lookupComputerNameByPatrimonio(form.patrimonio, db.entradas),
    [form.patrimonio, db.entradas]
  );

  const pendingComputerConflict = useMemo(() => {
    const compKey = normalizeComputerKey(form.nomeComputador);
    if (!compKey || editingEntrada) return null;
    const patKey = normalizePatrimonio(form.patrimonio);
    return (
      pendingItems.find(
        (item) =>
          normalizeComputerKey(item.nomeComputador || '') === compKey &&
          normalizePatrimonio(item.patrimonio) !== patKey
      ) || null
    );
  }, [form.nomeComputador, form.patrimonio, pendingItems, editingEntrada]);

  const systemComputerConflict = useMemo(
    () =>
      findEntradaComputerConflict(
        form.nomeComputador,
        form.patrimonio,
        db.entradas,
        editingEntrada?.id
      ),
    [form.nomeComputador, form.patrimonio, db.entradas, editingEntrada?.id]
  );

  const catalogConflictPat = useMemo(
    () => findCatalogPatrimonioForComputer(form.nomeComputador, form.patrimonio),
    [form.nomeComputador, form.patrimonio]
  );

  useEffect(() => {
    if (editingEntrada) {
      setForm({
        ano: editingEntrada.ano,
        mes: editingEntrada.mes,
        dataEntrada: getEntradaDateISO(editingEntrada) || getTodayISO(),
        protocoloEntrada: editingEntrada.protocoloEntrada,
        equipamento: editingEntrada.equipamento,
        patrimonio: editingEntrada.patrimonio,
        numeroSerie: editingEntrada.numeroSerie || '',
        nomeComputador: editingEntrada.nomeComputador || '',
        descricao: editingEntrada.descricao,
        unidade: editingEntrada.unidade,
        setor: editingEntrada.setor,
        defeitoRelatado: editingEntrada.defeitoRelatado,
        acompanhaAlgo: editingEntrada.acompanhaAlgo,
        acompanhaDescricao: editingEntrada.acompanhaDescricao,
      });
      setPendingItems([]);
      setIsNomeComputadorAuto(false);
      setConfirmCatalogOverride(false);
      setErrorMsg('');
    } else {
      setForm(getInitialForm());
      setIsNomeComputadorAuto(false);
      setConfirmCatalogOverride(false);
    }
  }, [editingEntrada]);

  const currentFormStatus: EquipmentStatus = useMemo(() => {
    if (editingEntrada) {
      return getEntradaStatus(editingEntrada, db);
    }
    if (form.patrimonio.trim() || form.numeroSerie.trim()) {
      const dummy: EntradaMaterial = {
        id: 'preview',
        ...form,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return getEntradaStatus(dummy, db);
    }
    return 'pendente';
  }, [editingEntrada, form, db]);

  const handlePatrimonioChange = (nextPatrimonio: string) => {
    const found = lookupComputerNameByPatrimonio(nextPatrimonio, db.entradas);
    setConfirmCatalogOverride(false);
    setForm((prev) => {
      let nextNomeComputador = prev.nomeComputador;
      let nextAuto = isNomeComputadorAuto;

      if (found) {
        if (!prev.nomeComputador.trim() || isNomeComputadorAuto) {
          nextNomeComputador = found.nomeComputador;
          nextAuto = true;
        }
      } else if (isNomeComputadorAuto) {
        nextNomeComputador = '';
        nextAuto = false;
      }

      setIsNomeComputadorAuto(nextAuto);
      return {
        ...prev,
        patrimonio: nextPatrimonio,
        nomeComputador: nextNomeComputador,
      };
    });
  };

  const handleNomeComputadorChange = (nextNome: string) => {
    setIsNomeComputadorAuto(false);
    setConfirmCatalogOverride(false);
    setForm((prev) => ({ ...prev, nomeComputador: nextNome }));
  };

  const validateCurrentFormItem = ():
    | { ok: true; data: EntradaSavePayload }
    | { ok: false; error: string } => {
    if (!form.ano.trim() || !form.mes.trim()) {
      return { ok: false, error: 'Informe o Ano e o Mês da movimentação.' };
    }
    if (!form.protocoloEntrada.trim()) {
      return { ok: false, error: 'Informe o Número do Protocolo de Entrada.' };
    }
    if (!form.equipamento.trim()) {
      return { ok: false, error: 'Selecione o Equipamento no menu suspenso.' };
    }
    if (!form.patrimonio.trim() && !form.numeroSerie.trim()) {
      return { ok: false, error: 'Informe o Patrimônio ou o Número de Série do equipamento.' };
    }
    if (!form.unidade.trim()) {
      return { ok: false, error: 'Selecione a Unidade de origem no menu suspenso.' };
    }
    if (!form.setor.trim()) {
      return { ok: false, error: 'Informe o Setor.' };
    }
    if (!form.descricao.trim()) {
      return { ok: false, error: 'Informe a Descrição ou Configuração do Equipamento.' };
    }
    if (form.acompanhaAlgo && !form.acompanhaDescricao.trim()) {
      return { ok: false, error: 'Descreva o que acompanha o equipamento ou selecione "Não".' };
    }

    const trimmedComputer = form.nomeComputador.trim();
    if (trimmedComputer) {
      if (systemComputerConflict) {
        return {
          ok: false,
          error: `O nome do computador "${systemComputerConflict.nomeComputador}" já está registrado no sistema para o patrimônio ${systemComputerConflict.patrimonio}. Não é permitido vincular dois patrimônios ao mesmo nome de computador.`,
        };
      }
      if (pendingComputerConflict) {
        return {
          ok: false,
          error: `O nome do computador "${pendingComputerConflict.nomeComputador}" já foi usado no patrimônio ${pendingComputerConflict.patrimonio} na lista deste protocolo.`,
        };
      }
      if (catalogConflictPat && !confirmCatalogOverride) {
        return {
          ok: false,
          error: `O nome do computador "${trimmedComputer}" consta na base registrada vinculado ao patrimônio ${catalogConflictPat}. Corrija o nome/patrimônio ou confirme a alteração abaixo do campo.`,
        };
      }
    }

    return {
      ok: true,
      data: {
        ano: form.ano.trim(),
        mes: form.mes.trim(),
        dataEntrada: form.dataEntrada.trim() || getTodayISO(),
        protocoloEntrada: form.protocoloEntrada.trim(),
        equipamento: form.equipamento,
        patrimonio: form.patrimonio.trim(),
        numeroSerie: form.numeroSerie.trim(),
        nomeComputador: trimmedComputer,
        descricao: form.descricao.trim(),
        unidade: form.unidade.trim(),
        setor: form.setor.trim(),
        defeitoRelatado: form.defeitoRelatado.trim(),
        acompanhaAlgo: form.acompanhaAlgo,
        acompanhaDescricao: form.acompanhaAlgo ? form.acompanhaDescricao.trim() : '',
        ...(catalogConflictPat && confirmCatalogOverride
          ? { confirmComputerReassignment: true }
          : {}),
      },
    };
  };

  const hasAnyItemSpecificInput = Boolean(
    form.patrimonio.trim() ||
      form.numeroSerie.trim() ||
      form.nomeComputador.trim() ||
      form.equipamento.trim() ||
      form.descricao.trim() ||
      form.defeitoRelatado.trim() ||
      form.acompanhaAlgo ||
      form.acompanhaDescricao.trim()
  );

  const checkOpenPatrimonioError = (patrimonio: string, numeroSerie: string): string | null => {
    const openSamePat = db.entradas.find((e) => {
      if (!identifiersMatch(e, { patrimonio, numeroSerie })) return false;
      const st = getEntradaStatus(e, db);
      return st === 'pendente' || st === 'assistencia';
    });
    if (openSamePat) {
      const stLabel = STATUS_LABELS[getEntradaStatus(openSamePat, db)];
      const idLabel = formatRecordIdentifier(openSamePat.patrimonio, openSamePat.numeroSerie);
      return `O equipamento "${idLabel}" já possui um atendimento em aberto (${stLabel}, Protocolo ${openSamePat.protocoloEntrada}).`;
    }
    return null;
  };

  const handleAddItemToProtocol = () => {
    if (saving || editingEntrada) return;
    const validated = validateCurrentFormItem();
    if (!validated.ok) {
      setErrorMsg(validated.error);
      return;
    }

    const idKey = getRecordIdentifierKey(validated.data.patrimonio, validated.data.numeroSerie);
    const idLabel = formatRecordIdentifier(validated.data.patrimonio, validated.data.numeroSerie);
    if (pendingItems.some((item) => getRecordIdentifierKey(item.patrimonio, item.numeroSerie) === idKey)) {
      setErrorMsg(
        `O equipamento "${idLabel}" já foi adicionado à lista deste protocolo.`
      );
      return;
    }

    const openErr = checkOpenPatrimonioError(
      validated.data.patrimonio,
      validated.data.numeroSerie || ''
    );
    if (openErr) {
      setErrorMsg(openErr);
      return;
    }

    setErrorMsg('');
    setPendingItems((prev) => [
      ...prev.map((item) => ({
        ...item,
        ano: validated.data.ano,
        mes: validated.data.mes,
        dataEntrada: validated.data.dataEntrada,
        protocoloEntrada: validated.data.protocoloEntrada,
      })),
      { ...validated.data, tempId: generateId() },
    ]);

    setIsNomeComputadorAuto(false);
    setConfirmCatalogOverride(false);
    setForm((prev) => ({
      ...prev,
      equipamento: '',
      patrimonio: '',
      numeroSerie: '',
      nomeComputador: '',
      descricao: '',
      defeitoRelatado: '',
      acompanhaAlgo: false,
      acompanhaDescricao: '',
    }));
  };

  const handleEditPendingItem = (tempId: string) => {
    const target = pendingItems.find((item) => item.tempId === tempId);
    if (!target) return;
    setForm({
      ano: target.ano,
      mes: target.mes,
      dataEntrada: target.dataEntrada || getTodayISO(),
      protocoloEntrada: target.protocoloEntrada,
      equipamento: target.equipamento,
      patrimonio: target.patrimonio,
      numeroSerie: target.numeroSerie || '',
      nomeComputador: target.nomeComputador || '',
      descricao: target.descricao,
      unidade: target.unidade,
      setor: target.setor,
      defeitoRelatado: target.defeitoRelatado,
      acompanhaAlgo: target.acompanhaAlgo,
      acompanhaDescricao: target.acompanhaDescricao,
    });
    setIsNomeComputadorAuto(false);
    setConfirmCatalogOverride(Boolean(target.confirmComputerReassignment));
    setPendingItems((prev) => prev.filter((item) => item.tempId !== tempId));
    setErrorMsg('');
  };

  const handleRemovePendingItem = (tempId: string) => {
    setPendingItems((prev) => prev.filter((item) => item.tempId !== tempId));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (editingEntrada) {
      const validated = validateCurrentFormItem();
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      setErrorMsg('');
      setSaving(true);
      const res = await onSaveEntrada(validated.data, editingEntrada.id);
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível salvar a entrada.');
      }
      return;
    }

    if (pendingItems.length === 0) {
      const validated = validateCurrentFormItem();
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      setErrorMsg('');
      setSaving(true);
      const res = await onSaveEntrada(validated.data);
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível salvar a entrada.');
        return;
      }
      setIsNomeComputadorAuto(false);
      setConfirmCatalogOverride(false);
      setForm(getInitialForm());
      return;
    }

    const headerAno = form.ano.trim() || pendingItems[0].ano;
    const headerMes = form.mes.trim() || pendingItems[0].mes;
    const headerDataEntrada = form.dataEntrada.trim() || pendingItems[0].dataEntrada || getTodayISO();
    const headerProto = form.protocoloEntrada.trim() || pendingItems[0].protocoloEntrada;

    if (!headerAno || !headerMes) {
      setErrorMsg('Informe o Ano e o Mês da movimentação.');
      return;
    }
    if (!headerProto) {
      setErrorMsg('Informe o Número do Protocolo de Entrada.');
      return;
    }

    const itemsToSave: EntradaSavePayload[] = pendingItems.map(({ tempId: _tempId, ...rest }) => ({
      ...rest,
      ano: headerAno,
      mes: headerMes,
      dataEntrada: headerDataEntrada,
      protocoloEntrada: headerProto,
    }));

    if (hasAnyItemSpecificInput) {
      const validated = validateCurrentFormItem();
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      const idKey = getRecordIdentifierKey(validated.data.patrimonio, validated.data.numeroSerie);
      const idLabel = formatRecordIdentifier(validated.data.patrimonio, validated.data.numeroSerie);
      if (itemsToSave.some((item) => getRecordIdentifierKey(item.patrimonio, item.numeroSerie) === idKey)) {
        setErrorMsg(
          `O equipamento "${idLabel}" já está na lista deste protocolo.`
        );
        return;
      }
      itemsToSave.push(validated.data);
    }

    setErrorMsg('');
    setSaving(true);
    const res =
      itemsToSave.length === 1
        ? await onSaveEntrada(itemsToSave[0])
        : await onSaveEntradasBatch(itemsToSave);
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar os itens do protocolo.');
      return;
    }

    setPendingItems([]);
    setIsNomeComputadorAuto(false);
    setConfirmCatalogOverride(false);
    setForm(getInitialForm());
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.entradas
      .map((entrada) => ({
        entrada,
        status: getEntradaStatus(entrada, db),
      }))
      .filter(({ entrada, status }) => {
        if (statusFilter !== 'all' && status !== statusFilter) return false;
        if (!q) return true;
        const fields = [
          entrada.ano,
          entrada.mes,
          entrada.protocoloEntrada,
          entrada.equipamento,
          entrada.patrimonio,
          entrada.numeroSerie || '',
          entrada.nomeComputador || '',
          entrada.descricao,
          entrada.unidade,
          entrada.setor,
          entrada.defeitoRelatado,
          entrada.acompanhaAlgo ? 'sim' : 'não',
          entrada.acompanhaDescricao,
          entrada.createdBy || '',
          entrada.updatedBy || '',
          STATUS_LABELS[status],
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          new Date(b.entrada.updatedAt).getTime() - new Date(a.entrada.updatedAt).getTime()
      );
  }, [db, searchQuery, statusFilter]);

  const pagination = usePagination(filteredEntries, 'entrada', `${searchQuery}|${statusFilter}`);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              {editingEntrada
                ? `Editando Entrada · ${formatRecordIdentifier(editingEntrada.patrimonio, editingEntrada.numeroSerie)}`
                : 'Registrar Entrada'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Preencha os dados conforme o protocolo de movimentação recebido entre unidades.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-800 px-3 py-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-300">Status do Equipamento:</span>
              <StatusBadge status={currentFormStatus} compact />
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="entrada-ano" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Ano *
              </label>
              <input
                id="entrada-ano"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={form.ano}
                onChange={(e) => setForm((prev) => ({ ...prev, ano: e.target.value }))}
                placeholder="2026"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="entrada-mes" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Mês *
              </label>
              <input
                id="entrada-mes"
                type="text"
                list="meses-opcoes"
                value={form.mes}
                onChange={(e) => setForm((prev) => ({ ...prev, mes: e.target.value }))}
                placeholder="01 a 12 ou nome"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              <datalist id="meses-opcoes">
                {MESES_LIST.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="entrada-data"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Data de Entrada *
              </label>
              <input
                id="entrada-data"
                type="date"
                value={form.dataEntrada}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    dataEntrada: nextDate,
                    ...( /^\d{4}-\d{2}-\d{2}$/.test(nextDate)
                      ? {
                          ano: nextDate.slice(0, 4),
                          mes: nextDate.slice(5, 7),
                        }
                      : {}),
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="entrada-protocolo"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nº do Protocolo de Entrada *
              </label>
              <input
                id="entrada-protocolo"
                type="text"
                value={form.protocoloEntrada}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, protocoloEntrada: e.target.value }))
                }
                placeholder="Ex: PE-2026-0155"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="entrada-patrimonio"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Patrimônio {!form.numeroSerie.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="entrada-patrimonio"
                type="text"
                value={form.patrimonio}
                onChange={(e) => handlePatrimonioChange(e.target.value)}
                placeholder="Ex: 4750 ou PAT-10482"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-medium text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="entrada-numero-serie"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Número de Série {!form.patrimonio.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="entrada-numero-serie"
                type="text"
                maxLength={100}
                value={form.numeroSerie}
                onChange={(e) => setForm((prev) => ({ ...prev, numeroSerie: e.target.value }))}
                placeholder="Ex: SN 4A438ZL4I"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-medium text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              {!form.patrimonio.trim() && !form.numeroSerie.trim() && (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  Informe o Patrimônio ou o Número de Série.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="entrada-nome-computador"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nome do Computador
              </label>
              <input
                id="entrada-nome-computador"
                type="text"
                value={form.nomeComputador}
                onChange={(e) => handleNomeComputadorChange(e.target.value)}
                placeholder="Ex: ANCEDT218001001"
                className={`w-full rounded-lg border bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 ${
                  systemComputerConflict || pendingComputerConflict || (catalogConflictPat && !confirmCatalogOverride)
                    ? 'border-red-500 focus:border-red-700 focus:ring-red-700/15'
                    : 'border-slate-300 focus:border-salta-700 focus:ring-salta-700/15 dark:border-neutral-700'
                }`}
              />

              {systemComputerConflict ? (
                <p className="mt-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                  Já vinculado no sistema ao patrimônio {systemComputerConflict.patrimonio}.
                </p>
              ) : pendingComputerConflict ? (
                <p className="mt-1 text-[11px] font-medium text-red-700 dark:text-red-400">
                  Já adicionado neste protocolo no patrimônio {pendingComputerConflict.patrimonio}.
                </p>
              ) : catalogConflictPat ? (
                <div className="mt-1 space-y-1">
                  <p className="text-[11px] font-medium text-red-700 dark:text-red-400">
                    Na base registrada, este nome pertence ao patrimônio {catalogConflictPat}.
                  </p>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-700 dark:text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmCatalogOverride}
                      onChange={(e) => setConfirmCatalogOverride(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-salta-700 focus:ring-salta-700"
                    />
                    <span>Confirmar mudança de patrimônio para este computador</span>
                  </label>
                </div>
              ) : patLookup && isNomeComputadorAuto ? (
                <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                  Preenchido automaticamente.
                </p>
              ) : form.patrimonio.trim() && !patLookup ? (
                <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                  Sem vínculo automático — preencha manualmente se aplicável.
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="entrada-equipamento"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Equipamento *
              </label>
              <select
                id="entrada-equipamento"
                value={form.equipamento}
                onChange={(e) => setForm((prev) => ({ ...prev, equipamento: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="">Selecione o equipamento...</option>
                {sortedEquipamentos.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="entrada-unidade"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Unidade (Origem) *
              </label>
              <select
                id="entrada-unidade"
                value={form.unidade}
                onChange={(e) => setForm((prev) => ({ ...prev, unidade: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="">Selecione a unidade...</option>
                {unidadeOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entrada-setor" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Setor (Onde é utilizado) *
              </label>
              <input
                id="entrada-setor"
                type="text"
                value={form.setor}
                onChange={(e) => setForm((prev) => ({ ...prev, setor: e.target.value }))}
                placeholder="Ex: Secretaria Acadêmica"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label
                htmlFor="entrada-descricao"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Descrição ou Configuração do Equipamento *
              </label>
              <textarea
                id="entrada-descricao"
                rows={3}
                value={form.descricao}
                onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
                placeholder="Modelo, nome, memória, processador, capacidade, número de série..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="entrada-defeito"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Defeito Relatado
              </label>
              <textarea
                id="entrada-defeito"
                rows={3}
                value={form.defeitoRelatado}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, defeitoRelatado: e.target.value }))
                }
                placeholder="Descreva o defeito informado pela unidade ao entregar o equipamento..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">Acompanha algo?</p>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Informe se o equipamento chegou com fonte, cabos, controle, maleta ou acessórios.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      acompanhaAlgo: false,
                      acompanhaDescricao: '',
                    }))
                  }
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                    !form.acompanhaAlgo
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-neutral-600 dark:bg-neutral-700 dark:text-white'
                      : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  Não
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, acompanhaAlgo: true }))}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                    form.acompanhaAlgo
                      ? 'border-salta-700 bg-salta-700 text-white'
                      : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  Sim
                </button>
              </div>
            </div>

            {form.acompanhaAlgo && (
              <div>
                <label
                  htmlFor="entrada-acompanha-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Descreva o que acompanha o equipamento *
                </label>
                <input
                  id="entrada-acompanha-desc"
                  type="text"
                  value={form.acompanhaDescricao}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, acompanhaDescricao: e.target.value }))
                  }
                  placeholder="Ex: Fonte original 65W, cabo de força, controle remoto, mochila..."
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>
            )}
          </div>

          {!editingEntrada && pendingItems.length > 0 && (
            <div className="rounded-lg border border-slate-300 bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-950/70 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                    Itens adicionados ao protocolo{' '}
                    <span className="font-mono">
                      {form.protocoloEntrada.trim() || pendingItems[0].protocoloEntrada}
                    </span>{' '}
                    ({pendingItems.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingItems([]);
                    setErrorMsg('');
                  }}
                  className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline"
                >
                  Limpar lista do protocolo
                </button>
              </div>

              <div className="divide-y divide-slate-300/75 dark:divide-neutral-800 bg-slate-100 dark:bg-neutral-900">
                {pendingItems.map((item, idx) => (
                  <div
                    key={item.tempId}
                    className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-500 dark:text-neutral-400">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-neutral-100">
                          {item.equipamento}
                        </span>
                        <span className="text-slate-400 dark:text-neutral-500">·</span>
                        <span className="font-mono font-semibold text-salta-700 dark:text-salta-400">
                          {formatRecordIdentifier(item.patrimonio, item.numeroSerie)}
                        </span>
                        {item.nomeComputador && (
                          <>
                            <span className="text-slate-400 dark:text-neutral-500">·</span>
                            <span className="font-mono text-slate-700 dark:text-neutral-300">
                              PC: {item.nomeComputador}
                            </span>
                          </>
                        )}
                        <span className="text-slate-400 dark:text-neutral-500">·</span>
                        <span className="text-slate-600 dark:text-neutral-300">
                          {item.unidade} ({item.setor})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-neutral-400 truncate">
                        {item.descricao}
                      </p>
                      {(item.defeitoRelatado || item.acompanhaAlgo) && (
                        <p className="text-[11px] text-slate-500 dark:text-neutral-500 truncate">
                          {item.defeitoRelatado ? `Defeito: ${item.defeitoRelatado}` : ''}
                          {item.defeitoRelatado && item.acompanhaAlgo ? ' · ' : ''}
                          {item.acompanhaAlgo ? `Acompanha: ${item.acompanhaDescricao}` : ''}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditPendingItem(item.tempId)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-200/70 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemovePendingItem(item.tempId)}
                        aria-label={`Remover ${item.patrimonio} da lista`}
                        className="rounded border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-300 dark:border-neutral-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Regra de status: inicia como <strong>Pendente</strong> · altera para{' '}
              <strong>Assistência</strong> se cadastrado em Assistências · passa para{' '}
              <strong>Concluído</strong> após salvar todos os dados em Saída de Equipamentos.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {editingEntrada ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearEditing();
                    setForm(getInitialForm());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Cancelar Edição</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setForm(getInitialForm());
                      setPendingItems([]);
                      setIsNomeComputadorAuto(false);
                      setConfirmCatalogOverride(false);
                      setErrorMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Limpar</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleAddItemToProtocol}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-salta-300 bg-salta-50 px-4 py-2 text-sm font-medium text-salta-800 hover:bg-salta-100 dark:border-salta-800/70 dark:bg-salta-950/50 dark:text-salta-300 dark:hover:bg-salta-950 transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Adicionar outro item ao protocolo</span>
                  </button>
                </>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-5 py-2 text-sm font-medium text-white hover:bg-salta-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {editingEntrada ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    <span>
                      {pendingItems.length > 0
                        ? `Salvar Entrada (${pendingItems.length + (hasAnyItemSpecificInput ? 1 : 0)} ${
                            pendingItems.length + (hasAnyItemSpecificInput ? 1 : 0) === 1
                              ? 'item'
                              : 'itens'
                          })`
                        : 'Salvar Entrada'}
                    </span>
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
              Registros de Entrada de Equipamento ({filteredEntries.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Consulte o status atualizado e clique em Editar para alterar qualquer informação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pendente', label: 'Pendente' },
                  { id: 'assistencia', label: 'Assistência' },
                  { id: 'concluido', label: 'Concluído' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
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
                placeholder="Pesquisar em entradas..."
                className="w-52 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhuma entrada encontrada. Preencha o formulário acima para registrar a primeira entrada.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Data / Período</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Protocolo</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Patrimônio / Nº Série</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Equipamento / Descrição</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Defeito & Acessórios</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Status</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map(({ entrada, status }) => {
                  const entradaDateISO = getEntradaDateISO(entrada);
                  const elapsedMs = Math.max(0, Date.now() - getEntradaStartMs(entrada));
                  const daysOpen = getDaysElapsed(elapsedMs);
                  return (
                  <tr
                    key={entrada.id}
                    className={`transition-colors ${
                      editingEntrada?.id === entrada.id ? 'bg-salta-100/50 dark:bg-salta-950/35' : 'hover:bg-slate-200/50 dark:hover:bg-neutral-800/60'
                    }`}
                  >
                    <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPreviewItem({ entrada, status })}
                        title="Visualização rápida"
                        aria-label="Visualizar entrada"
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                    <td className="py-1.5 pl-2 pr-2.5 font-mono tabular-nums whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-neutral-100">
                        {formatDateBR(entradaDateISO)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                        {entrada.mes}/{entrada.ano}
                      </div>
                    </td>
                    <td
                      className="py-1.5 px-2.5 font-mono tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap cursor-help"
                      title={[
                        `Protocolo: ${entrada.protocoloEntrada}`,
                        `Patrimônio: ${entrada.patrimonio || '—'}${entrada.nomeComputador ? ` (${entrada.nomeComputador})` : ''}`,
                        entrada.numeroSerie ? `Nº de Série: ${entrada.numeroSerie}` : '',
                        `Equipamento: ${entrada.equipamento}`,
                        entrada.descricao ? `Descrição: ${entrada.descricao}` : '',
                        `Unidade/Setor: ${entrada.unidade} · ${entrada.setor}`,
                        `Defeito: ${entrada.defeitoRelatado || 'Não informado'}`,
                        `Acompanha: ${entrada.acompanhaAlgo ? `Sim (${entrada.acompanhaDescricao})` : 'Não'}`,
                      ]
                        .filter(Boolean)
                        .join('\n')}
                    >
                      {entrada.protocoloEntrada}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-neutral-100">
                        {entrada.patrimonio || '—'}
                      </div>
                      {entrada.numeroSerie && (
                        <div className="text-[11px] text-slate-600 dark:text-neutral-400 mt-0.5">
                          S/N: {entrada.numeroSerie}
                        </div>
                      )}
                      {entrada.nomeComputador && (
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                          {entrada.nomeComputador}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 max-w-[220px]">
                      <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={entrada.equipamento}>
                        {entrada.equipamento}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate" title={entrada.descricao}>
                        {entrada.descricao || 'Sem descrição'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <div className="text-slate-900 dark:text-neutral-100">{entrada.unidade}</div>
                      <div className="text-[11px] text-slate-500 dark:text-neutral-400">{entrada.setor}</div>
                    </td>
                    <td className="py-1.5 px-2.5 max-w-[220px]">
                      <div
                        className="text-slate-700 dark:text-neutral-300 line-clamp-1"
                        title={entrada.defeitoRelatado || 'Não informado'}
                      >
                        {entrada.defeitoRelatado || 'Não informado'}
                      </div>
                      <div
                        className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 truncate"
                        title={entrada.acompanhaAlgo ? `Sim (${entrada.acompanhaDescricao})` : 'Não'}
                      >
                        Acompanha:{' '}
                        {entrada.acompanhaAlgo ? `Sim (${entrada.acompanhaDescricao})` : 'Não'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <StatusBadge status={status} compact />
                      {status !== 'concluido' && (
                        <div
                          className={`text-[11px] mt-0.5 font-mono font-semibold tabular-nums ${
                            daysOpen >= 15
                              ? 'text-red-700 dark:text-red-400'
                              : daysOpen >= 7
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-slate-600 dark:text-neutral-300'
                          }`}
                        >
                          Há {formatPendingDuration(elapsedMs)}
                        </div>
                      )}
                      {(entrada.updatedBy || entrada.createdBy) && (
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[140px]" title={`Por: ${entrada.updatedBy || entrada.createdBy}`}>
                          Por: {entrada.updatedBy || entrada.createdBy}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectForEdit(entrada);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Editar</span>
                        </button>
                        {confirmDeleteId === entrada.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEntrada(entrada.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entrada.id)}
                            aria-label="Excluir entrada"
                            className="rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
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
          label="entradas"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Entrada de Equipamento"
        title={previewItem?.entrada.protocoloEntrada || ''}
        subtitle={
          previewItem
            ? `${previewItem.entrada.equipamento} · ${formatRecordIdentifier(previewItem.entrada.patrimonio, previewItem.entrada.numeroSerie)}`
            : undefined
        }
        badge={previewItem ? <StatusBadge status={previewItem.status} compact /> : undefined}
        fields={
          previewItem
            ? [
                {
                  label: 'Data de Entrada',
                  value: formatDateBR(getEntradaDateISO(previewItem.entrada)),
                  mono: true,
                },
                {
                  label: 'Período (Mês/Ano)',
                  value: `${previewItem.entrada.mes}/${previewItem.entrada.ano}`,
                  mono: true,
                },
                { label: 'Patrimônio', value: previewItem.entrada.patrimonio || '—', mono: true },
                {
                  label: 'Número de Série',
                  value: previewItem.entrada.numeroSerie || '—',
                  mono: true,
                },
                {
                  label: 'Nome do Computador',
                  value: previewItem.entrada.nomeComputador || '—',
                  mono: true,
                },
                { label: 'Equipamento', value: previewItem.entrada.equipamento },
                {
                  label: 'Unidade / Setor',
                  value: `${previewItem.entrada.unidade} · ${previewItem.entrada.setor}`,
                },
                {
                  label: 'Descrição',
                  value: previewItem.entrada.descricao || 'Sem descrição',
                  fullWidth: true,
                },
                {
                  label: 'Defeito Relatado',
                  value: previewItem.entrada.defeitoRelatado || 'Não informado',
                  fullWidth: true,
                },
                {
                  label: 'Acessórios / Acompanha',
                  value: previewItem.entrada.acompanhaAlgo
                    ? `Sim — ${previewItem.entrada.acompanhaDescricao || 'Não especificado'}`
                    : 'Não',
                  fullWidth: true,
                },
              ]
            : []
        }
        footerMeta={
          previewItem && (previewItem.entrada.updatedBy || previewItem.entrada.createdBy)
            ? `Última atualização em ${formatDateBR(previewItem.entrada.updatedAt)} por ${previewItem.entrada.updatedBy || previewItem.entrada.createdBy}`
            : undefined
        }
        onEdit={
          previewItem
            ? () => {
                onSelectForEdit(previewItem.entrada);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            : undefined
        }
      />
    </div>
  );
};
