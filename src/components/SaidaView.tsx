import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, FileText, Pencil, Plus, RotateCcw, Search, Tag, Trash2 } from 'lucide-react';
import {
  formatDateBR,
  formatRecordIdentifier,
  getTodayISO,
  identifiersMatch,
} from '../constants/catalogs';
import { EtiquetaItem } from '../services/pimaco6180';
import { getEntradaStatus, isSaidaCompleta, lookupEntradaByPatrimonio } from '../services/storage';
import {
  AppDatabase,
  EquipmentStatus,
  EtiquetaPrintAcao,
  EtiquetaPrintMotivo,
  SaidaMaterial,
} from '../types/inventory';
import { EtiquetaPimacoPanel, EtiquetaPrefillData } from './EtiquetaPimacoPanel';
import { RecordPreviewModal } from './RecordPreviewModal';
import { StatusBadge } from './StatusBadge';
import { TablePagination, usePagination } from './TablePagination';

interface SaidaViewProps {
  db: AppDatabase;
  prefillPatrimonio?: string;
  editingSaida: SaidaMaterial | null;
  isMaster?: boolean;
  onSaveSaida: (
    data: Omit<SaidaMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteSaida: (id: string) => void;
  onSelectForEdit: (saida: SaidaMaterial | null) => void;
  onClearEditing: () => void;
  onLogEtiquetasPrinted?: (
    items: EtiquetaItem[],
    acao: EtiquetaPrintAcao,
    motivo: EtiquetaPrintMotivo
  ) => Promise<void>;
  onDeleteEtiquetaLog?: (id: string) => void;
  onNotify?: (msg: string) => void;
  onSendToProtocolo: (saida: SaidaMaterial) => void;
}

const getInitialSaidaForm = () => ({
  patrimonio: '',
  numeroSerie: '',
  unidade: '',
  setor: '',
  equipamento: '',
  descricao: '',
  servicoExecutado: '',
  responsavelConserto: '',
  protocoloSaida: '',
  dataSaida: getTodayISO(),
});

export const SaidaView: React.FC<SaidaViewProps> = ({
  db,
  prefillPatrimonio,
  editingSaida,
  isMaster = false,
  onSaveSaida,
  onDeleteSaida,
  onSelectForEdit,
  onClearEditing,
  onLogEtiquetasPrinted,
  onDeleteEtiquetaLog,
  onNotify,
  onSendToProtocolo,
}) => {
  const [form, setForm] = useState(getInitialSaidaForm);
  const [matchedEntradaInfo, setMatchedEntradaInfo] = useState<{
    protocoloEntrada: string;
    defeitoRelatado: string;
  } | null>(null);
  const [activeEtiquetaContext, setActiveEtiquetaContext] = useState<EtiquetaPrefillData | null>(null);
  const [lastSavedSaida, setLastSavedSaida] = useState<SaidaMaterial | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<SaidaMaterial | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const etiquetaRef = useRef<HTMLDivElement>(null);

  const applyPatrimonioLookup = (patValue: string) => {
    const found = lookupEntradaByPatrimonio(patValue, db);
    if (found) {
      setForm((prev) => ({
        ...prev,
        patrimonio: patValue,
        numeroSerie: found.numeroSerie || prev.numeroSerie,
        unidade: found.unidade,
        setor: found.setor,
        equipamento: found.equipamento,
        descricao: found.descricao,
      }));
      setMatchedEntradaInfo({
        protocoloEntrada: found.protocoloEntrada,
        defeitoRelatado: found.defeitoRelatado,
      });
      setActiveEtiquetaContext(null);
    } else {
      setForm((prev) => ({ ...prev, patrimonio: patValue }));
      setMatchedEntradaInfo(null);
      setActiveEtiquetaContext(null);
    }
  };

  const applySerialLookup = (serialValue: string) => {
    const found = lookupEntradaByPatrimonio(serialValue, db);
    if (found) {
      setForm((prev) => ({
        ...prev,
        numeroSerie: serialValue,
        patrimonio: found.patrimonio || prev.patrimonio,
        unidade: found.unidade,
        setor: found.setor,
        equipamento: found.equipamento,
        descricao: found.descricao,
      }));
      setMatchedEntradaInfo({
        protocoloEntrada: found.protocoloEntrada,
        defeitoRelatado: found.defeitoRelatado,
      });
      setActiveEtiquetaContext(null);
    } else {
      setForm((prev) => ({ ...prev, numeroSerie: serialValue }));
      if (!form.patrimonio.trim()) {
        setMatchedEntradaInfo(null);
      }
      setActiveEtiquetaContext(null);
    }
  };

  useEffect(() => {
    if (editingSaida) {
      setForm({
        patrimonio: editingSaida.patrimonio,
        numeroSerie: editingSaida.numeroSerie || '',
        unidade: editingSaida.unidade,
        setor: editingSaida.setor,
        equipamento: editingSaida.equipamento,
        descricao: editingSaida.descricao,
        servicoExecutado: editingSaida.servicoExecutado,
        responsavelConserto: editingSaida.responsavelConserto,
        protocoloSaida: editingSaida.protocoloSaida,
        dataSaida: editingSaida.dataSaida || getTodayISO(),
      });
      const found = lookupEntradaByPatrimonio(
        editingSaida.patrimonio || editingSaida.numeroSerie || '',
        db
      );
      setMatchedEntradaInfo(
        found
          ? {
              protocoloEntrada: found.protocoloEntrada,
              defeitoRelatado: found.defeitoRelatado,
            }
          : null
      );
      if (isSaidaCompleta(editingSaida)) {
        setActiveEtiquetaContext({
          nome: found?.nomeComputador?.trim() || editingSaida.equipamento,
          pat: editingSaida.patrimonio || editingSaida.numeroSerie || '',
          cfg: editingSaida.descricao,
          loc: [editingSaida.unidade, editingSaida.setor].filter(Boolean).join(' - '),
          data: editingSaida.dataSaida,
        });
      }
      setErrorMsg('');
    } else {
      const nextForm = getInitialSaidaForm();
      if (prefillPatrimonio) {
        const found = lookupEntradaByPatrimonio(prefillPatrimonio, db);
        if (found) {
          nextForm.patrimonio = found.patrimonio;
          nextForm.numeroSerie = found.numeroSerie || '';
          nextForm.unidade = found.unidade;
          nextForm.setor = found.setor;
          nextForm.equipamento = found.equipamento;
          nextForm.descricao = found.descricao;
          setMatchedEntradaInfo({
            protocoloEntrada: found.protocoloEntrada,
            defeitoRelatado: found.defeitoRelatado,
          });
        } else {
          nextForm.patrimonio = prefillPatrimonio;
        }
      } else {
        setMatchedEntradaInfo(null);
      }
      setForm(nextForm);
    }
  }, [editingSaida, prefillPatrimonio, db]);

  const currentEquipmentStatus: EquipmentStatus | null = useMemo(() => {
    const idQuery = form.patrimonio.trim() || form.numeroSerie.trim();
    if (idQuery) {
      const foundEntrada = lookupEntradaByPatrimonio(idQuery, db);
      if (foundEntrada) {
        return getEntradaStatus(foundEntrada, db);
      }
      const foundSaida = db.saidas.find((s) =>
        identifiersMatch(s, { patrimonio: form.patrimonio, numeroSerie: form.numeroSerie })
      );
      if (foundSaida && isSaidaCompleta(foundSaida)) {
        return 'concluido';
      }
      return 'pendente';
    }
    return null;
  }, [form.patrimonio, form.numeroSerie, db]);

  const etiquetaPrefillData: EtiquetaPrefillData | null = useMemo(() => {
    if (activeEtiquetaContext) return activeEtiquetaContext;
    const idQuery = form.patrimonio.trim() || form.numeroSerie.trim();
    if (currentEquipmentStatus === 'concluido' && idQuery) {
      const found = lookupEntradaByPatrimonio(idQuery, db);
      return {
        nome: found?.nomeComputador?.trim() || form.equipamento,
        pat: idQuery,
        cfg: form.descricao,
        loc: [form.unidade, form.setor].filter(Boolean).join(' - '),
        data: form.dataSaida,
      };
    }
    return null;
  }, [activeEtiquetaContext, currentEquipmentStatus, form, db]);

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
    if (
      !form.unidade.trim() ||
      !form.setor.trim() ||
      !form.equipamento.trim() ||
      !form.descricao.trim()
    ) {
      setErrorMsg(
        'Preencha Unidade, Setor, Equipamento e Descrição (informe um patrimônio ou número de série já cadastrado na Entrada para preenchimento automático).'
      );
      return;
    }
    if (!form.servicoExecutado.trim()) {
      setErrorMsg('Descreva o Serviço Executado para concluir a devolução.');
      return;
    }
    if (!form.responsavelConserto.trim()) {
      setErrorMsg('Informe o Nome do Responsável pelo Conserto.');
      return;
    }

    setErrorMsg('');
    const savedPayload = {
      patrimonio: form.patrimonio.trim(),
      numeroSerie: form.numeroSerie.trim(),
      unidade: form.unidade.trim(),
      setor: form.setor.trim(),
      equipamento: form.equipamento.trim(),
      descricao: form.descricao.trim(),
      servicoExecutado: form.servicoExecutado.trim(),
      responsavelConserto: form.responsavelConserto.trim(),
      protocoloSaida: form.protocoloSaida.trim(),
      dataSaida: form.dataSaida || getTodayISO(),
    };

    setSaving(true);
    const res = await onSaveSaida(savedPayload, editingSaida?.id);
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar a saída.');
      return;
    }

    const foundEntrada = lookupEntradaByPatrimonio(
      savedPayload.patrimonio || savedPayload.numeroSerie,
      db
    );
    setActiveEtiquetaContext({
      nome: foundEntrada?.nomeComputador?.trim() || savedPayload.equipamento,
      pat: savedPayload.patrimonio || savedPayload.numeroSerie,
      cfg: savedPayload.descricao,
      loc: [savedPayload.unidade, savedPayload.setor].filter(Boolean).join(' - '),
      data: savedPayload.dataSaida,
    });

    const nowIso = new Date().toISOString();
    setLastSavedSaida({
      id: editingSaida?.id || 'saved-preview',
      ...savedPayload,
      createdAt: editingSaida?.createdAt || nowIso,
      updatedAt: nowIso,
    });

    if (!editingSaida) {
      setForm(getInitialSaidaForm());
      setMatchedEntradaInfo(null);
    }
  };

  const handleOpenEtiquetaFromRow = (saida: SaidaMaterial) => {
    const foundEntrada = lookupEntradaByPatrimonio(
      saida.patrimonio || saida.numeroSerie || '',
      db
    );
    setActiveEtiquetaContext({
      nome: foundEntrada?.nomeComputador?.trim() || saida.equipamento,
      pat: saida.patrimonio || saida.numeroSerie || '',
      cfg: saida.descricao,
      loc: [saida.unidade, saida.setor].filter(Boolean).join(' - '),
      data: saida.dataSaida,
    });
    etiquetaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredSaidas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.saidas
      .filter((s) => {
        if (!q) return true;
        const fields = [
          s.patrimonio,
          s.numeroSerie || '',
          s.unidade,
          s.setor,
          s.equipamento,
          s.descricao,
          s.servicoExecutado,
          s.responsavelConserto,
          s.protocoloSaida,
          s.dataSaida,
          s.createdBy || '',
          s.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.saidas, searchQuery]);

  const pagination = usePagination(filteredSaidas, 'saida', searchQuery);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              {editingSaida
                ? `Editando Saída · ${formatRecordIdentifier(editingSaida.patrimonio, editingSaida.numeroSerie)}`
                : 'Registrar Saída'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Ao informar o patrimônio ou número de série da Entrada, os dados do equipamento são preenchidos
              automaticamente. Salvar os dados de devolução conclui a entrada e ativa o Gerador de
              Etiqueta.
            </p>
          </div>

          {currentEquipmentStatus && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-800 px-3 py-1.5 shrink-0">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-300">Status:</span>
              <StatusBadge status={currentEquipmentStatus} compact />
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="saida-patrimonio"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Patrimônio (Busca Auto) {!form.numeroSerie.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="saida-patrimonio"
                type="text"
                list="patrimonios-entrada-list"
                value={form.patrimonio}
                onChange={(e) => applyPatrimonioLookup(e.target.value)}
                placeholder="Digite ou selecione..."
                className="w-full rounded-lg border border-salta-300 bg-salta-50/30 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-salta-700 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-salta-800/70 dark:bg-salta-950/20 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
              <datalist id="patrimonios-entrada-list">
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
                htmlFor="saida-numero-serie"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Número de Série {!form.patrimonio.trim() && <span className="text-salta-700">*</span>}
              </label>
              <input
                id="saida-numero-serie"
                type="text"
                list="seriais-entrada-list"
                maxLength={100}
                value={form.numeroSerie}
                onChange={(e) => applySerialLookup(e.target.value)}
                placeholder="Ex: SN 4A438ZL4I"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              <datalist id="seriais-entrada-list">
                {seriaisDisponiveis.map(([key, label]) => {
                  const rawSerial = label.split(' — ')[0];
                  return (
                    <option key={key} value={rawSerial}>
                      {label}
                    </option>
                  );
                })}
              </datalist>
            </div>

            <div>
              <label htmlFor="saida-unidade" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Unidade *
              </label>
              <input
                id="saida-unidade"
                type="text"
                value={form.unidade}
                onChange={(e) => setForm((prev) => ({ ...prev, unidade: e.target.value }))}
                placeholder="Auto-preenchido pela entrada"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="saida-setor" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Setor *
              </label>
              <input
                id="saida-setor"
                type="text"
                value={form.setor}
                onChange={(e) => setForm((prev) => ({ ...prev, setor: e.target.value }))}
                placeholder="Auto-preenchido pela entrada"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="saida-equipamento"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Equipamento *
              </label>
              <input
                id="saida-equipamento"
                type="text"
                value={form.equipamento}
                onChange={(e) => setForm((prev) => ({ ...prev, equipamento: e.target.value }))}
                placeholder="Auto-preenchido pela entrada"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          {matchedEntradaInfo && (
            <div className="rounded-lg border border-salta-200 bg-salta-50/50 dark:border-salta-800/70 dark:bg-salta-950/35 px-4 py-2.5 text-xs text-salta-900 dark:text-salta-200 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong>Entrada vinculada:</strong> Protocolo {matchedEntradaInfo.protocoloEntrada}
              </span>
              {matchedEntradaInfo.defeitoRelatado && (
                <span>
                  <strong>Defeito relatado:</strong> {matchedEntradaInfo.defeitoRelatado}
                </span>
              )}
            </div>
          )}

          <div>
            <label htmlFor="saida-descricao" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
              Descrição / Configuração do Equipamento *
            </label>
            <input
              id="saida-descricao"
              type="text"
              value={form.descricao}
              onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Auto-preenchida pela entrada"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:bg-slate-50 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:bg-neutral-950 dark:placeholder:text-neutral-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div>
              <label
                htmlFor="saida-responsavel"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nome do Responsável pelo Conserto *
              </label>
              <input
                id="saida-responsavel"
                type="text"
                value={form.responsavelConserto}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, responsavelConserto: e.target.value }))
                }
                placeholder="Ex: Rafael Mendes"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label htmlFor="saida-data" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                Data da Saída
              </label>
              <input
                id="saida-data"
                type="date"
                value={form.dataSaida}
                onChange={(e) => setForm((prev) => ({ ...prev, dataSaida: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div>
              <label
                htmlFor="saida-protocolo"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Nº do Protocolo de Saída (Opcional)
              </label>
              <input
                id="saida-protocolo"
                type="text"
                value={form.protocoloSaida}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, protocoloSaida: e.target.value }))
                }
                placeholder="Ex: PS-2026-0001"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="saida-servico" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
              Serviço Executado *
            </label>
            <textarea
              id="saida-servico"
              rows={3}
              value={form.servicoExecutado}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, servicoExecutado: e.target.value }))
              }
              placeholder="Descreva detalhadamente o reparo, troca de peça ou manutenção realizada..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-300 dark:border-neutral-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Ao salvar a saída com os dados preenchidos, o status muda para{' '}
              <strong>Concluído</strong> e os dados são enviados automaticamente para o Gerador de
              Etiqueta abaixo.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {editingSaida ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearEditing();
                    setForm(getInitialSaidaForm());
                    setMatchedEntradaInfo(null);
                    setActiveEtiquetaContext(null);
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
                    setForm(getInitialSaidaForm());
                    setMatchedEntradaInfo(null);
                    setActiveEtiquetaContext(null);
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {editingSaida ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Salvar Saída e Concluir</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      {lastSavedSaida && (
        <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-3.5 text-xs text-blue-900 dark:border-blue-800/70 dark:bg-blue-950/40 dark:text-blue-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">
              Saída salva ({lastSavedSaida.equipamento} ·{' '}
              {formatRecordIdentifier(lastSavedSaida.patrimonio, lastSavedSaida.numeroSerie)})
            </p>
            <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 mt-0.5">
              Deseja incluir este equipamento direto na guia de transporte para a unidade{' '}
              <strong>{lastSavedSaida.unidade}</strong>?
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const target = lastSavedSaida;
                setLastSavedSaida(null);
                onSendToProtocolo(target);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Enviar p/ Protocolo de Envio</span>
            </button>
            <button
              type="button"
              onClick={() => setLastSavedSaida(null)}
              className="rounded-lg border border-blue-300 px-2.5 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-700 dark:text-blue-200 dark:hover:bg-blue-900/50"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      <div ref={etiquetaRef}>
        <EtiquetaPimacoPanel
          prefillData={etiquetaPrefillData}
          entradas={db.entradas}
          etiquetasLog={db.etiquetasImpressas}
          isMaster={isMaster}
          onLogEtiquetasPrinted={onLogEtiquetasPrinted}
          onDeleteEtiquetaLog={onDeleteEtiquetaLog}
          onNotify={onNotify}
        />
      </div>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Saídas de Material Registradas ({filteredSaidas.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Histórico completo de devoluções concluídas. Clique em &ldquo;Etiqueta&rdquo; para
              preencher o Gerador de Etiqueta Pimaco 6180 a qualquer momento.
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar em saídas..."
              className="w-56 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
            />
          </div>
        </div>

        {filteredSaidas.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhuma saída de material registrada ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Protocolo Saída</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Data</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Patrimônio / Nº Série</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Equipamento / Descrição</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Serviço Executado</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Responsável</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map((saida) => {
                  return (
                    <tr key={saida.id} className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60">
                      <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewItem(saida)}
                          title="Visualização rápida"
                          aria-label="Visualizar saída"
                          className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </td>
                      <td
                        className="py-1.5 pl-2 pr-2.5 font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap cursor-help"
                        title={[
                          `Protocolo Saída: ${saida.protocoloSaida || '—'}`,
                          `Data: ${formatDateBR(saida.dataSaida)}`,
                          `Patrimônio: ${saida.patrimonio || '—'}`,
                          saida.numeroSerie ? `Nº de Série: ${saida.numeroSerie}` : '',
                          `Equipamento: ${saida.equipamento}`,
                          `Unidade/Setor: ${saida.unidade} · ${saida.setor}`,
                          `Serviço: ${saida.servicoExecutado || '—'}`,
                          `Responsável: ${saida.responsavelConserto || '—'}`,
                        ].filter(Boolean).join('\n')}
                      >
                        {saida.protocoloSaida || '—'}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                        {formatDateBR(saida.dataSaida)}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-neutral-100">
                          {saida.patrimonio || '—'}
                        </div>
                        {saida.numeroSerie && (
                          <div className="text-[11px] text-slate-600 dark:text-neutral-400 mt-0.5">
                            S/N: {saida.numeroSerie}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 max-w-[220px]">
                        <div className="font-medium text-slate-900 dark:text-neutral-100 truncate" title={saida.equipamento}>
                          {saida.equipamento}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate" title={saida.descricao}>
                          {saida.descricao}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="text-slate-900 dark:text-neutral-100">{saida.unidade}</div>
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400">{saida.setor}</div>
                      </td>
                      <td className="py-1.5 px-2.5 max-w-[220px]">
                        <p className="text-slate-700 dark:text-neutral-300 line-clamp-1" title={saida.servicoExecutado}>
                          {saida.servicoExecutado}
                        </p>
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="font-medium text-slate-800 dark:text-neutral-200">{saida.responsavelConserto}</div>
                        {(saida.updatedBy || saida.createdBy) && (
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[140px]" title={`Por: ${saida.updatedBy || saida.createdBy}`}>
                            Por: {saida.updatedBy || saida.createdBy}
                          </div>
                        )}
                      </td>
                      <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEtiquetaFromRow(saida)}
                            title="Carregar dados no Gerador de Etiqueta"
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                          >
                            <Tag className="h-3 w-3" />
                            <span>Etiqueta</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSendToProtocolo(saida)}
                            title="Incluir este equipamento no Protocolo de Envio"
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                          >
                            <FileText className="h-3 w-3" />
                            <span>Protocolo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectForEdit(saida);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                          {confirmDeleteId === saida.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteSaida(saida.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(saida.id)}
                              aria-label="Excluir saída"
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
          label="saídas"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Saída de Equipamentos"
        title={previewItem?.protocoloSaida || previewItem?.patrimonio || previewItem?.numeroSerie || ''}
        subtitle={
          previewItem
            ? `${previewItem.equipamento} · ${formatRecordIdentifier(previewItem.patrimonio, previewItem.numeroSerie)}`
            : undefined
        }
        badge={
          previewItem && isSaidaCompleta(previewItem) ? (
            <StatusBadge status="concluido" compact />
          ) : undefined
        }
        fields={
          previewItem
            ? [
                {
                  label: 'Data da Saída',
                  value: formatDateBR(previewItem.dataSaida),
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
                  label: 'Responsável pelo Conserto',
                  value: previewItem.responsavelConserto || '—',
                },
                {
                  label: 'Protocolo Saída',
                  value: previewItem.protocoloSaida || '—',
                  mono: true,
                },
                {
                  label: 'Descrição',
                  value: previewItem.descricao || 'Sem descrição',
                  fullWidth: true,
                },
                {
                  label: 'Serviço Executado',
                  value: previewItem.servicoExecutado || '—',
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
                  handleOpenEtiquetaFromRow(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <Tag className="h-3.5 w-3.5" />
                <span>Etiqueta</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = previewItem;
                  setPreviewItem(null);
                  onSendToProtocolo(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Enviar p/ Protocolo</span>
              </button>
            </>
          ) : undefined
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
