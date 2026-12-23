import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, Layers, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  EQUIPAMENTOS_LIST,
  formatDateBR,
  formatRecordIdentifier,
  getRecordIdentifierKey,
  identifiersMatch,
  MESES_LIST,
  UNIDADES_ENTRADA_LIST,
} from '../constants/catalogs';
import { generateId } from '../services/storage';
import { AppDatabase, DevolucaoMaterial } from '../types/inventory';
import { RecordPreviewModal } from './RecordPreviewModal';
import { StatusBadge } from './StatusBadge';
import { TablePagination, usePagination } from './TablePagination';

type DevolucaoFormData = Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>;
type PendingProtocolItem = DevolucaoFormData & { tempId: string };

interface DevolucaoViewProps {
  db: AppDatabase;
  editingDevolucao: DevolucaoMaterial | null;
  onSaveDevolucao: (
    data: DevolucaoFormData,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveDevolucoesBatch: (
    items: DevolucaoFormData[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteDevolucao: (id: string) => void;
  onSelectForEdit: (devolucao: DevolucaoMaterial | null) => void;
  onClearEditing: () => void;
}

const getInitialForm = () => {
  const now = new Date();
  return {
    ano: String(now.getFullYear()),
    mes: String(now.getMonth() + 1).padStart(2, '0'),
    protocoloDevolucao: '',
    equipamento: '',
    patrimonio: '',
    numeroSerie: '',
    descricao: '',
    unidade: '',
    setor: '',
    motivoDevolucao: '',
    acompanhaAlgo: false,
    acompanhaDescricao: '',
  };
};

export const DevolucaoView: React.FC<DevolucaoViewProps> = ({
  db,
  editingDevolucao,
  onSaveDevolucao,
  onSaveDevolucoesBatch,
  onDeleteDevolucao,
  onSelectForEdit,
  onClearEditing,
}) => {
  const [form, setForm] = useState(getInitialForm);
  const [pendingItems, setPendingItems] = useState<PendingProtocolItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<DevolucaoMaterial | null>(null);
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

  useEffect(() => {
    if (editingDevolucao) {
      setForm({
        ano: editingDevolucao.ano,
        mes: editingDevolucao.mes,
        protocoloDevolucao: editingDevolucao.protocoloDevolucao,
        equipamento: editingDevolucao.equipamento,
        patrimonio: editingDevolucao.patrimonio,
        numeroSerie: editingDevolucao.numeroSerie || '',
        descricao: editingDevolucao.descricao,
        unidade: editingDevolucao.unidade,
        setor: editingDevolucao.setor,
        motivoDevolucao: editingDevolucao.motivoDevolucao,
        acompanhaAlgo: editingDevolucao.acompanhaAlgo,
        acompanhaDescricao: editingDevolucao.acompanhaDescricao,
      });
      setPendingItems([]);
      setErrorMsg('');
    } else {
      setForm(getInitialForm());
    }
  }, [editingDevolucao]);

  const validateCurrentFormItem = ():
    | { ok: true; data: DevolucaoFormData }
    | { ok: false; error: string } => {
    if (!form.ano.trim() || !form.mes.trim()) {
      return { ok: false, error: 'Informe o Ano e o Mês da devolução.' };
    }
    if (!form.protocoloDevolucao.trim()) {
      return { ok: false, error: 'Informe o Número do Protocolo de Devolução.' };
    }
    if (!form.equipamento.trim()) {
      return { ok: false, error: 'Selecione o Equipamento no menu suspenso.' };
    }
    if (!form.patrimonio.trim() && !form.numeroSerie.trim()) {
      return { ok: false, error: 'Informe o Patrimônio ou o Número de Série do equipamento.' };
    }
    if (!form.unidade.trim()) {
      return { ok: false, error: 'Selecione a Unidade no menu suspenso.' };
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

    return {
      ok: true,
      data: {
        ano: form.ano.trim(),
        mes: form.mes.trim(),
        protocoloDevolucao: form.protocoloDevolucao.trim(),
        equipamento: form.equipamento,
        patrimonio: form.patrimonio.trim(),
        numeroSerie: form.numeroSerie.trim(),
        descricao: form.descricao.trim(),
        unidade: form.unidade.trim(),
        setor: form.setor.trim(),
        motivoDevolucao: form.motivoDevolucao.trim(),
        acompanhaAlgo: form.acompanhaAlgo,
        acompanhaDescricao: form.acompanhaAlgo ? form.acompanhaDescricao.trim() : '',
        status: 'Devolução da unidade',
      },
    };
  };

  const hasAnyItemSpecificInput = Boolean(
    form.patrimonio.trim() ||
      form.numeroSerie.trim() ||
      form.equipamento.trim() ||
      form.descricao.trim() ||
      form.motivoDevolucao.trim() ||
      form.acompanhaAlgo ||
      form.acompanhaDescricao.trim()
  );

  const handleAddItemToProtocol = () => {
    if (saving || editingDevolucao) return;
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

    const dupSaved = db.devolucoes.find(
      (d) =>
        d.protocoloDevolucao.trim().toLowerCase() ===
          validated.data.protocoloDevolucao.toLowerCase() &&
        identifiersMatch(d, validated.data)
    );
    if (dupSaved) {
      setErrorMsg(
        `O equipamento "${formatRecordIdentifier(dupSaved.patrimonio, dupSaved.numeroSerie)}" já está registrado no protocolo "${dupSaved.protocoloDevolucao}".`
      );
      return;
    }

    setErrorMsg('');
    setPendingItems((prev) => [
      ...prev.map((item) => ({
        ...item,
        ano: validated.data.ano,
        mes: validated.data.mes,
        protocoloDevolucao: validated.data.protocoloDevolucao,
      })),
      { ...validated.data, tempId: generateId() },
    ]);

    setForm((prev) => ({
      ...prev,
      equipamento: '',
      patrimonio: '',
      numeroSerie: '',
      descricao: '',
      motivoDevolucao: '',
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
      protocoloDevolucao: target.protocoloDevolucao,
      equipamento: target.equipamento,
      patrimonio: target.patrimonio,
      numeroSerie: target.numeroSerie || '',
      descricao: target.descricao,
      unidade: target.unidade,
      setor: target.setor,
      motivoDevolucao: target.motivoDevolucao,
      acompanhaAlgo: target.acompanhaAlgo,
      acompanhaDescricao: target.acompanhaDescricao,
    });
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

    if (editingDevolucao) {
      const validated = validateCurrentFormItem();
      if (!validated.ok) {
        setErrorMsg(validated.error);
        return;
      }
      setErrorMsg('');
      setSaving(true);
      const res = await onSaveDevolucao(validated.data, editingDevolucao.id);
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível salvar a devolução.');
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
      const res = await onSaveDevolucao(validated.data);
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível salvar a devolução.');
        return;
      }
      setForm(getInitialForm());
      return;
    }

    const headerAno = form.ano.trim() || pendingItems[0].ano;
    const headerMes = form.mes.trim() || pendingItems[0].mes;
    const headerProto = form.protocoloDevolucao.trim() || pendingItems[0].protocoloDevolucao;

    if (!headerAno || !headerMes) {
      setErrorMsg('Informe o Ano e o Mês da devolução.');
      return;
    }
    if (!headerProto) {
      setErrorMsg('Informe o Número do Protocolo de Devolução.');
      return;
    }

    const itemsToSave: DevolucaoFormData[] = pendingItems.map(({ tempId: _tempId, ...rest }) => ({
      ...rest,
      ano: headerAno,
      mes: headerMes,
      protocoloDevolucao: headerProto,
      status: 'Devolução da unidade',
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
        ? await onSaveDevolucao(itemsToSave[0])
        : await onSaveDevolucoesBatch(itemsToSave);
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar os itens do protocolo de devolução.');
      return;
    }

    setPendingItems([]);
    setForm(getInitialForm());
  };

  const filteredDevolucoes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.devolucoes
      .filter((dev) => {
        if (!q) return true;
        const fields = [
          dev.ano,
          dev.mes,
          dev.protocoloDevolucao,
          dev.equipamento,
          dev.patrimonio,
          dev.numeroSerie || '',
          dev.descricao,
          dev.unidade,
          dev.setor,
          dev.motivoDevolucao,
          dev.acompanhaAlgo ? 'sim' : 'não',
          dev.acompanhaDescricao,
          dev.status || 'Devolução da unidade',
          dev.createdBy || '',
          dev.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.devolucoes, searchQuery]);

  const pagination = usePagination(filteredDevolucoes, 'devolucao', searchQuery);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              {editingDevolucao
                ? `Editando Devolução · ${formatRecordIdentifier(editingDevolucao.patrimonio, editingDevolucao.numeroSerie)}`
                : 'Registrar Devolução'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Registre os equipamentos e materiais devolvidos pelas unidades conforme o protocolo de devolução.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-800 px-3 py-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-300">
                Status do Equipamento:
              </span>
              <StatusBadge status="devolucao" compact />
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
              <label
                htmlFor="devolucao-ano"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Ano *
              </label>
              <input
                id="devolucao-ano"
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
              <label
                htmlFor="devolucao-mes"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Mês *
              </label>
              <input
                id="devolucao-mes"
                type="text"
                list="devolucao-meses-opcoes"
                value={form.mes}
                onChange={(e) => setForm((prev) => ({ ...prev, mes: e.target.value }))}
                placeholder="01 a 12 ou nome"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              <datalist id="devolucao-meses-opcoes">
                {MESES_LIST.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="devolucao-protocolo"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nº do Protocolo *
              </label>
              <input
                id="devolucao-protocolo"
                type="text"
                value={form.protocoloDevolucao}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, protocoloDevolucao: e.target.value }))
                }
                placeholder="Ex: PD-2026-0042"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="devolucao-patrimonio"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Patrimônio {!form.numeroSerie.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="devolucao-patrimonio"
                type="text"
                value={form.patrimonio}
                onChange={(e) => setForm((prev) => ({ ...prev, patrimonio: e.target.value }))}
                placeholder="Ex: PAT-10482"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-medium text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="devolucao-numero-serie"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Número de Série {!form.patrimonio.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="devolucao-numero-serie"
                type="text"
                maxLength={100}
                value={form.numeroSerie}
                onChange={(e) => setForm((prev) => ({ ...prev, numeroSerie: e.target.value }))}
                placeholder="Ex: SN 4A438ZL4I"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-medium text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
            <div>
              <label
                htmlFor="devolucao-equipamento"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Equipamento *
              </label>
              <select
                id="devolucao-equipamento"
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

            <div>
              <label
                htmlFor="devolucao-unidade"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Unidade (Origem) *
              </label>
              <select
                id="devolucao-unidade"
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
              <label
                htmlFor="devolucao-setor"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Setor *
              </label>
              <input
                id="devolucao-setor"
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
                htmlFor="devolucao-descricao"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Descrição ou Configuração do Equipamento *
              </label>
              <textarea
                id="devolucao-descricao"
                rows={3}
                value={form.descricao}
                onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
                placeholder="Modelo, nome, memória, processador, capacidade, número de série..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="devolucao-motivo"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Motivo da Devolução
              </label>
              <textarea
                id="devolucao-motivo"
                rows={3}
                value={form.motivoDevolucao}
                onChange={(e) => setForm((prev) => ({ ...prev, motivoDevolucao: e.target.value }))}
                placeholder="Descreva o motivo da devolução informado pela unidade (ex: equipamento ocioso, substituição, encerramento de setor)..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                  Acompanha algo?
                </p>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Informe se o equipamento foi devolvido com fonte, cabos, controle, maleta ou acessórios.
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
                  htmlFor="devolucao-acompanha-desc"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Descreva o que acompanha o equipamento *
                </label>
                <input
                  id="devolucao-acompanha-desc"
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

          {!editingDevolucao && pendingItems.length > 0 && (
            <div className="rounded-lg border border-slate-300 bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-950/70 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                    Itens adicionados ao protocolo{' '}
                    <span className="font-mono">
                      {form.protocoloDevolucao.trim() || pendingItems[0].protocoloDevolucao}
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
                        <span className="text-slate-400 dark:text-neutral-500">·</span>
                        <span className="text-slate-600 dark:text-neutral-300">
                          {item.unidade} ({item.setor})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-neutral-400 truncate">
                        {item.descricao}
                      </p>
                      {(item.motivoDevolucao || item.acompanhaAlgo) && (
                        <p className="text-[11px] text-slate-500 dark:text-neutral-500 truncate">
                          {item.motivoDevolucao ? `Motivo: ${item.motivoDevolucao}` : ''}
                          {item.motivoDevolucao && item.acompanhaAlgo ? ' · ' : ''}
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
              Todos os itens salvos nesta tela ficam registrados com status{' '}
              <strong>Devolução da unidade</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {editingDevolucao ? (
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
                {editingDevolucao ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4" />
                    <span>
                      {pendingItems.length > 0
                        ? `Salvar Devolução (${
                            pendingItems.length + (hasAnyItemSpecificInput ? 1 : 0)
                          } ${
                            pendingItems.length + (hasAnyItemSpecificInput ? 1 : 0) === 1
                              ? 'item'
                              : 'itens'
                          })`
                        : 'Salvar Devolução'}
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
              Registros de Devolução ({filteredDevolucoes.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Consulte os materiais devolvidos pelas unidades e clique em Editar para atualizar qualquer informação.
            </p>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar em devoluções..."
              className="w-56 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>
        </div>

        {filteredDevolucoes.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhuma devolução encontrada. Preencha o formulário acima para registrar a primeira devolução da unidade.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Ano / Mês</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Protocolo</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Patrimônio / Nº Série</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Equipamento / Descrição</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Motivo & Acessórios</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Status</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map((dev) => (
                  <tr
                    key={dev.id}
                    className={`transition-colors ${
                      editingDevolucao?.id === dev.id
                        ? 'bg-salta-100/50 dark:bg-salta-950/35'
                        : 'hover:bg-slate-200/50 dark:hover:bg-neutral-800/60'
                    }`}
                  >
                    <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(dev)}
                        title="Visualização rápida"
                        aria-label="Visualizar devolução"
                        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                    <td className="py-1.5 pl-2 pr-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                      {dev.mes}/{dev.ano}
                    </td>
                    <td
                      className="py-1.5 px-2.5 font-mono tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap cursor-help"
                      title={[
                        `Protocolo: ${dev.protocoloDevolucao}`,
                        `Patrimônio: ${dev.patrimonio || '—'}`,
                        dev.numeroSerie ? `Nº de Série: ${dev.numeroSerie}` : '',
                        `Equipamento: ${dev.equipamento}`,
                        dev.descricao ? `Descrição: ${dev.descricao}` : '',
                        `Unidade/Setor: ${dev.unidade} · ${dev.setor}`,
                        `Motivo: ${dev.motivoDevolucao || 'Não informado'}`,
                        `Acompanha: ${dev.acompanhaAlgo ? `Sim (${dev.acompanhaDescricao})` : 'Não'}`,
                      ]
                        .filter(Boolean)
                        .join('\n')}
                    >
                      {dev.protocoloDevolucao}
                    </td>
                    <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-neutral-100">
                        {dev.patrimonio || '—'}
                      </div>
                      {dev.numeroSerie && (
                        <div className="text-[11px] text-slate-600 dark:text-neutral-400 mt-0.5">
                          S/N: {dev.numeroSerie}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 max-w-[220px]">
                      <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={dev.equipamento}>
                        {dev.equipamento}
                      </div>
                      <div
                        className="text-[11px] text-slate-500 dark:text-neutral-400 truncate"
                        title={dev.descricao}
                      >
                        {dev.descricao || 'Sem descrição'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <div className="text-slate-900 dark:text-neutral-100">{dev.unidade}</div>
                      <div className="text-[11px] text-slate-500 dark:text-neutral-400">{dev.setor}</div>
                    </td>
                    <td className="py-1.5 px-2.5 max-w-[220px]">
                      <div
                        className="text-slate-700 dark:text-neutral-300 line-clamp-1"
                        title={dev.motivoDevolucao || 'Não informado'}
                      >
                        {dev.motivoDevolucao || 'Não informado'}
                      </div>
                      <div
                        className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 truncate"
                        title={dev.acompanhaAlgo ? `Sim (${dev.acompanhaDescricao})` : 'Não'}
                      >
                        Acompanha:{' '}
                        {dev.acompanhaAlgo ? `Sim (${dev.acompanhaDescricao})` : 'Não'}
                      </div>
                    </td>
                    <td className="py-1.5 px-2.5 whitespace-nowrap">
                      <StatusBadge status="devolucao" compact />
                      <div className="text-[11px] text-slate-400 dark:text-neutral-500 mt-0.5 font-mono tabular-nums">
                        {formatDateBR(dev.updatedAt)}
                      </div>
                      {(dev.updatedBy || dev.createdBy) && (
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[140px]" title={`Por: ${dev.updatedBy || dev.createdBy}`}>
                          Por: {dev.updatedBy || dev.createdBy}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectForEdit(dev);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>Editar</span>
                        </button>
                        {confirmDeleteId === dev.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteDevolucao(dev.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(dev.id)}
                            aria-label="Excluir devolução"
                            className="rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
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
          label="devoluções"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Devolução da Unidade"
        title={previewItem?.protocoloDevolucao || ''}
        subtitle={
          previewItem
            ? `${previewItem.equipamento} · ${formatRecordIdentifier(previewItem.patrimonio, previewItem.numeroSerie)}`
            : undefined
        }
        badge={<StatusBadge status="devolucao" compact />}
        fields={
          previewItem
            ? [
                {
                  label: 'Período (Mês/Ano)',
                  value: `${previewItem.mes}/${previewItem.ano}`,
                  mono: true,
                },
                { label: 'Patrimônio', value: previewItem.patrimonio || '—', mono: true },
                { label: 'Número de Série', value: previewItem.numeroSerie || '—', mono: true },
                { label: 'Equipamento', value: previewItem.equipamento },
                {
                  label: 'Unidade / Setor',
                  value: `${previewItem.unidade} · ${previewItem.setor}`,
                },
                {
                  label: 'Descrição',
                  value: previewItem.descricao || 'Sem descrição',
                  fullWidth: true,
                },
                {
                  label: 'Motivo da Devolução',
                  value: previewItem.motivoDevolucao || 'Não informado',
                  fullWidth: true,
                },
                {
                  label: 'Acessórios / Acompanha',
                  value: previewItem.acompanhaAlgo
                    ? `Sim — ${previewItem.acompanhaDescricao || 'Não especificado'}`
                    : 'Não',
                  fullWidth: true,
                },
              ]
            : []
        }
        footerMeta={
          previewItem
            ? `Última atualização em ${formatDateBR(previewItem.updatedAt)}${previewItem.updatedBy || previewItem.createdBy ? ` por ${previewItem.updatedBy || previewItem.createdBy}` : ''}`
            : undefined
        }
        onEdit={
          previewItem
            ? () => {
                onSelectForEdit(previewItem);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            : undefined
        }
      />
    </div>
  );
};
