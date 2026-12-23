import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Eye,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ASSISTENCIAS_TECNICAS_LIST,
  CNPJ_UNIDADES_LIST,
  UNIDADES_ENTRADA_LIST,
  formatBRLInput,
  formatCurrencyBRL,
  formatDateBR,
  getCnpjForUnidade,
  getTodayISO,
  getUnidadeFromCnpj,
  parseCurrencyValue,
  parseQuantityValue,
} from '../constants/catalogs';
import {
  findMatchingAssistencia,
  generateId,
  lookupEntradaByPatrimonio,
  lookupEquipmentContextAcrossModules,
} from '../services/storage';
import {
  AppDatabase,
  AppUser,
  AssistenciaRecord,
  OrcamentoItem,
  OrcamentoRecord,
  OrcamentoTipoOrdem,
} from '../types/inventory';
import { OrcamentoDocument, OrcamentoPrintableData } from './OrcamentoDocument';
import { RecordPreviewModal } from './RecordPreviewModal';
import { TablePagination, usePagination } from './TablePagination';

interface OrcamentosViewProps {
  db: AppDatabase;
  currentUser: AppUser;
  editingOrcamento: OrcamentoRecord | null;
  prefillAssistencia?: AssistenciaRecord | null;
  onClearPrefillAssistencia?: () => void;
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

interface OrcamentoFormState {
  data: string;
  tipoOrdem: OrcamentoTipoOrdem;
  ordemServico: string;
  fornecedor: string;
  cotacaoNumero: string;
  patrimonio: string;
  numeroSerie: string;
  solicitante: string;
  responsavel: string;
  setor: string;
  unidade: string;
  cnpj: string;
  frete: string;
  itens: OrcamentoItem[];
  valor: string;
  enviadoEmail: boolean;
  autorizadoRegional: boolean;
  autorizadoFornecedor: boolean;
}

const createEmptyOrcamentoItem = (): OrcamentoItem => ({
  id: generateId(),
  descricao: '',
  quantidade: '1',
  valorUnitario: '',
  subtotal: '',
});

const getInitialOrcamentoForm = (defaultSolicitante: string): OrcamentoFormState => ({
  data: getTodayISO(),
  tipoOrdem: 'Ordem de Serviço',
  ordemServico: '',
  fornecedor: '',
  cotacaoNumero: '',
  patrimonio: '',
  numeroSerie: '',
  solicitante: defaultSolicitante,
  responsavel: '',
  setor: '',
  unidade: '',
  cnpj: '',
  frete: '',
  itens: [createEmptyOrcamentoItem()],
  valor: '',
  enviadoEmail: false,
  autorizadoRegional: false,
  autorizadoFornecedor: false,
});

function getItemSubtotalNumber(item: OrcamentoItem): number {
  const unitVal = parseCurrencyValue(item.valorUnitario || '');
  if (unitVal > 0) {
    const qtdNum = parseQuantityValue(item.quantidade || '') || 1;
    return qtdNum * unitVal;
  }
  return parseCurrencyValue(item.subtotal || '');
}

function recalculateTotalFromItems(
  itens: OrcamentoItem[],
  frete: string,
  fallbackValor: string
): string {
  const itemsSum = itens.reduce((sum, item) => sum + getItemSubtotalNumber(item), 0);
  const freteVal = parseCurrencyValue(frete || '');
  const hasAnyItemPrice = itens.some(
    (it) => it.valorUnitario.trim() !== '' || (it.subtotal || '').trim() !== ''
  );

  if (hasAnyItemPrice) {
    return formatBRLInput(itemsSum + freteVal);
  }
  if (freteVal > 0) {
    const base = parseCurrencyValue(fallbackValor);
    return base > 0 ? formatBRLInput(base) : formatBRLInput(freteVal);
  }
  return fallbackValor;
}

function extractItemsFromRecord(orc: OrcamentoRecord): OrcamentoItem[] {
  if (orc.itens && orc.itens.length > 0) {
    return orc.itens.map((it) => {
      const unitVal = parseCurrencyValue(it.valorUnitario || '');
      const qtdNum = parseQuantityValue(it.quantidade || '') || 1;
      const computedSub =
        it.subtotal?.trim() || (unitVal > 0 ? formatBRLInput(qtdNum * unitVal) : '');
      return {
        id: it.id || generateId(),
        descricao: it.descricao || '',
        quantidade: it.quantidade || '1',
        valorUnitario: it.valorUnitario || '',
        subtotal: computedSub,
      };
    });
  }

  const unitVal = parseCurrencyValue(orc.valorUnitario || '');
  const qtdNum = parseQuantityValue(orc.quantidade || '') || 1;
  const freteNum = parseCurrencyValue(orc.frete || '');
  const totalNum = parseCurrencyValue(orc.valor || '');
  const fallbackSub =
    unitVal > 0
      ? formatBRLInput(qtdNum * unitVal)
      : totalNum > 0
        ? formatBRLInput(Math.max(0, totalNum - freteNum))
        : '';

  return [
    {
      id: generateId(),
      descricao: orc.descricao || '',
      quantidade: orc.quantidade || '1',
      valorUnitario: orc.valorUnitario || '',
      subtotal: fallbackSub,
    },
  ];
}

function recordToPrintable(orc: OrcamentoRecord): OrcamentoPrintableData {
  const itens = extractItemsFromRecord(orc);
  return {
    data: orc.data,
    tipoOrdem: orc.tipoOrdem || 'Ordem de Serviço',
    ordemServico: orc.ordemServico,
    fornecedor: orc.fornecedor,
    cotacaoNumero: orc.cotacaoNumero,
    patrimonio: orc.patrimonio,
    numeroSerie: orc.numeroSerie,
    solicitante: orc.solicitante || orc.createdBy || '',
    responsavel: orc.responsavel || '',
    setor: orc.setor || '',
    unidade: orc.unidade || '',
    cnpj: orc.cnpj || '',
    quantidade: orc.quantidade || '1',
    valorUnitario: orc.valorUnitario || '',
    frete: orc.frete || '',
    descricao: orc.descricao || '',
    itens,
    valor: orc.valor,
    enviadoEmail: orc.enviadoEmail,
    autorizadoRegional: orc.autorizadoRegional,
    autorizadoFornecedor: orc.autorizadoFornecedor,
  };
}

type OrcamentoStageKey =
  | 'nao_enviado'
  | 'aguardando_regional'
  | 'liberar_fornecedor'
  | 'autorizado';

type OrcamentoStageFilter = 'todos' | OrcamentoStageKey;

interface OrcamentoStageInfo {
  key: OrcamentoStageKey;
  label: string;
  shortHint: string;
  step: number;
  badgeClass: string;
}

function getOrcamentoStageInfo(stages: {
  enviadoEmail: boolean;
  autorizadoRegional: boolean;
  autorizadoFornecedor: boolean;
}): OrcamentoStageInfo {
  if (stages.autorizadoFornecedor) {
    return {
      key: 'autorizado',
      label: 'Autorizado',
      shortHint: 'Liberado ao fornecedor',
      step: 3,
      badgeClass:
        'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  if (stages.autorizadoRegional) {
    return {
      key: 'liberar_fornecedor',
      label: 'Liberar Fornecedor',
      shortHint: 'Regional aprovou',
      step: 2,
      badgeClass:
        'border-blue-300 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
    };
  }
  if (stages.enviadoEmail) {
    return {
      key: 'aguardando_regional',
      label: 'Aguardando Regional',
      shortHint: 'E-mail enviado · em análise',
      step: 1,
      badgeClass:
        'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    };
  }
  return {
    key: 'nao_enviado',
    label: 'Aguardando Envio',
    shortHint: 'Criado · falta enviar',
    step: 0,
    badgeClass:
      'border-slate-300 bg-slate-200 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
  };
}

export const OrcamentosView: React.FC<OrcamentosViewProps> = ({
  db,
  currentUser,
  editingOrcamento,
  prefillAssistencia,
  onClearPrefillAssistencia,
  onSaveOrcamento,
  onToggleChecklist,
  onDeleteOrcamento,
  onClearEditing,
}) => {
  const [form, setForm] = useState<OrcamentoFormState>(() =>
    getInitialOrcamentoForm(currentUser.username)
  );
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineForm, setInlineForm] = useState<OrcamentoFormState>(() =>
    getInitialOrcamentoForm(currentUser.username)
  );
  const [inlineError, setInlineError] = useState('');
  const [inlineSaving, setInlineSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<OrcamentoStageFilter>('todos');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<OrcamentoRecord | null>(null);
  const [printingOrcamento, setPrintingOrcamento] = useState<OrcamentoRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [isPatAuto, setIsPatAuto] = useState(false);
  const [isSerialAuto, setIsSerialAuto] = useState(false);
  const [isFornecedorAuto, setIsFornecedorAuto] = useState(false);
  const [isUnidadeAuto, setIsUnidadeAuto] = useState(false);
  const [isSetorAuto, setIsSetorAuto] = useState(false);
  const [isCnpjAuto, setIsCnpjAuto] = useState(false);
  const [isDescricaoAuto, setIsDescricaoAuto] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintingOrcamento(null);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const triggerPrintDocument = (record?: OrcamentoRecord) => {
    if (record) {
      setPrintingOrcamento(record);
      window.setTimeout(() => {
        window.print();
      }, 90);
    } else {
      setPrintingOrcamento(null);
      window.setTimeout(() => {
        window.print();
      }, 50);
    }
  };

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

  const resetAutoFlags = () => {
    setIsPatAuto(false);
    setIsSerialAuto(false);
    setIsFornecedorAuto(false);
    setIsUnidadeAuto(false);
    setIsSetorAuto(false);
    setIsCnpjAuto(false);
    setIsDescricaoAuto(false);
  };

  const applyCrossModuleContext = (
    identifier: string,
    changedField: 'patrimonio' | 'numeroSerie'
  ) => {
    const ctx = lookupEquipmentContextAcrossModules(identifier, db);
    const assistMatch =
      ctx?.assistencia ||
      (changedField === 'patrimonio'
        ? resolveAssistenciaMatch(identifier, undefined)
        : resolveAssistenciaMatch(undefined, identifier));

    if (changedField === 'patrimonio') {
      setIsPatAuto(false);
    } else {
      setIsSerialAuto(false);
    }

    setForm((prev) => {
      const next = {
        ...prev,
        [changedField]: identifier,
        itens: prev.itens.map((it) => ({ ...it })),
      };

      if (ctx || assistMatch) {
        const matchedPat = assistMatch?.patrimonio?.trim() || ctx?.patrimonio?.trim() || '';
        const matchedSerial =
          assistMatch?.numeroSerie?.trim() || ctx?.numeroSerie?.trim() || '';
        const matchedFornecedor = assistMatch?.assistenciaTecnica?.trim() || '';
        const matchedUnidade = ctx?.unidade?.trim() || '';
        const matchedSetor = ctx?.setor?.trim() || '';
        const matchedCnpj = matchedUnidade ? getCnpjForUnidade(matchedUnidade) : '';

        const descParts = [
          ctx?.equipamento?.trim() || '',
          ctx?.descricao?.trim() || '',
          ctx?.defeitoRelatado?.trim() ? `Defeito/Serviço: ${ctx.defeitoRelatado.trim()}` : '',
        ].filter(Boolean);
        const matchedDescricao = descParts.join(' · ');

        if (
          changedField === 'patrimonio' &&
          matchedSerial &&
          (!prev.numeroSerie.trim() || isSerialAuto)
        ) {
          next.numeroSerie = matchedSerial;
          setIsSerialAuto(true);
        }
        if (
          changedField === 'numeroSerie' &&
          matchedPat &&
          (!prev.patrimonio.trim() || isPatAuto)
        ) {
          next.patrimonio = matchedPat;
          setIsPatAuto(true);
        }
        if (matchedFornecedor && (!prev.fornecedor.trim() || isFornecedorAuto)) {
          next.fornecedor = matchedFornecedor;
          setIsFornecedorAuto(true);
        }
        if (matchedUnidade && (!prev.unidade.trim() || isUnidadeAuto)) {
          next.unidade = matchedUnidade;
          setIsUnidadeAuto(true);
        }
        if (matchedSetor && (!prev.setor.trim() || isSetorAuto)) {
          next.setor = matchedSetor;
          setIsSetorAuto(true);
        }
        if (matchedCnpj && (!prev.cnpj.trim() || isCnpjAuto)) {
          next.cnpj = matchedCnpj;
          setIsCnpjAuto(true);
        }
        if (
          matchedDescricao &&
          next.itens.length > 0 &&
          (!next.itens[0].descricao.trim() || isDescricaoAuto)
        ) {
          next.itens[0].descricao = matchedDescricao;
          setIsDescricaoAuto(true);
        }
      } else {
        if (changedField === 'patrimonio' && isSerialAuto) {
          next.numeroSerie = '';
          setIsSerialAuto(false);
        }
        if (changedField === 'numeroSerie' && isPatAuto) {
          next.patrimonio = '';
          setIsPatAuto(false);
        }
        if (isFornecedorAuto) {
          next.fornecedor = '';
          setIsFornecedorAuto(false);
        }
        if (isUnidadeAuto) {
          next.unidade = '';
          setIsUnidadeAuto(false);
        }
        if (isSetorAuto) {
          next.setor = '';
          setIsSetorAuto(false);
        }
        if (isCnpjAuto) {
          next.cnpj = '';
          setIsCnpjAuto(false);
        }
        if (isDescricaoAuto && next.itens.length > 0) {
          next.itens[0].descricao = '';
          setIsDescricaoAuto(false);
        }
      }

      return next;
    });
  };

  const handleUnidadeChange = (val: string) => {
    setIsUnidadeAuto(false);
    const autoCnpj = getCnpjForUnidade(val);
    setForm((prev) => {
      const next = { ...prev, unidade: val };
      if (autoCnpj) {
        next.cnpj = autoCnpj;
        setIsCnpjAuto(true);
      } else if (isCnpjAuto) {
        next.cnpj = '';
        setIsCnpjAuto(false);
      }
      return next;
    });
  };

  const handleCnpjChange = (val: string) => {
    setIsCnpjAuto(false);
    const inferredUnidade = getUnidadeFromCnpj(val);
    setForm((prev) => {
      const next = { ...prev, cnpj: val };
      if (inferredUnidade && (!prev.unidade.trim() || isUnidadeAuto)) {
        next.unidade = inferredUnidade;
        setIsUnidadeAuto(true);
      }
      return next;
    });
  };

  const handleItemChange = (
    itemId: string,
    field: 'descricao' | 'quantidade' | 'valorUnitario' | 'subtotal',
    val: string
  ) => {
    if (field === 'descricao' && form.itens[0]?.id === itemId) {
      setIsDescricaoAuto(false);
    }

    setForm((prev) => {
      const nextItens = prev.itens.map((it) => {
        if (it.id !== itemId) return it;
        const updated = { ...it, [field]: val };

        if (field === 'quantidade' || field === 'valorUnitario') {
          const unitNum = parseCurrencyValue(updated.valorUnitario);
          if (updated.valorUnitario.trim() !== '') {
            const qtdNum = parseQuantityValue(updated.quantidade) || 1;
            updated.subtotal = formatBRLInput(qtdNum * unitNum);
          } else if (field === 'valorUnitario') {
            updated.subtotal = '';
          }
        } else if (field === 'subtotal') {
          updated.valorUnitario = '';
        }

        return updated;
      });

      return {
        ...prev,
        itens: nextItens,
        valor: recalculateTotalFromItems(nextItens, prev.frete, prev.valor),
      };
    });
  };

  const handleAddItem = () => {
    setForm((prev) => ({
      ...prev,
      itens: [...prev.itens, createEmptyOrcamentoItem()],
    }));
  };

  const handleRemoveItem = (itemId: string) => {
    setForm((prev) => {
      if (prev.itens.length <= 1) {
        const resetItens = [createEmptyOrcamentoItem()];
        return {
          ...prev,
          itens: resetItens,
          valor: recalculateTotalFromItems(resetItens, prev.frete, ''),
        };
      }
      const nextItens = prev.itens.filter((it) => it.id !== itemId);
      return {
        ...prev,
        itens: nextItens,
        valor: recalculateTotalFromItems(nextItens, prev.frete, prev.valor),
      };
    });
  };

  const handleFreteChange = (val: string) => {
    setForm((prev) => ({
      ...prev,
      frete: val,
      valor: recalculateTotalFromItems(prev.itens, val, prev.valor),
    }));
  };

  const handleInlineItemChange = (
    itemId: string,
    field: 'descricao' | 'quantidade' | 'valorUnitario' | 'subtotal',
    val: string
  ) => {
    setInlineForm((prev) => {
      const nextItens = prev.itens.map((it) => {
        if (it.id !== itemId) return it;
        const updated = { ...it, [field]: val };

        if (field === 'quantidade' || field === 'valorUnitario') {
          const unitNum = parseCurrencyValue(updated.valorUnitario);
          if (updated.valorUnitario.trim() !== '') {
            const qtdNum = parseQuantityValue(updated.quantidade) || 1;
            updated.subtotal = formatBRLInput(qtdNum * unitNum);
          } else if (field === 'valorUnitario') {
            updated.subtotal = '';
          }
        } else if (field === 'subtotal') {
          updated.valorUnitario = '';
        }

        return updated;
      });

      return {
        ...prev,
        itens: nextItens,
        valor: recalculateTotalFromItems(nextItens, prev.frete, prev.valor),
      };
    });
  };

  const handleInlineAddItem = () => {
    setInlineForm((prev) => ({
      ...prev,
      itens: [...prev.itens, createEmptyOrcamentoItem()],
    }));
  };

  const handleInlineRemoveItem = (itemId: string) => {
    setInlineForm((prev) => {
      if (prev.itens.length <= 1) return prev;
      const nextItens = prev.itens.filter((it) => it.id !== itemId);
      return {
        ...prev,
        itens: nextItens,
        valor: recalculateTotalFromItems(nextItens, prev.frete, prev.valor),
      };
    });
  };

  const handleInlineFreteChange = (val: string) => {
    setInlineForm((prev) => ({
      ...prev,
      frete: val,
      valor: recalculateTotalFromItems(prev.itens, val, prev.valor),
    }));
  };

  const subtotalItensForm = useMemo(
    () => form.itens.reduce((sum, it) => sum + getItemSubtotalNumber(it), 0),
    [form.itens]
  );

  const matchedContext = useMemo(() => {
    const id = form.patrimonio.trim() || form.numeroSerie.trim();
    return id ? lookupEquipmentContextAcrossModules(id, db) : undefined;
  }, [db, form.patrimonio, form.numeroSerie]);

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
    for (const d of db.devolucoes) {
      const key = d.patrimonio.trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${d.equipamento} (${d.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.assistencias, db.entradas, db.devolucoes]);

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
    for (const d of db.devolucoes) {
      const key = (d.numeroSerie || '').trim();
      if (key && !unique.has(key.toLowerCase())) {
        unique.set(key.toLowerCase(), `${key} — ${d.equipamento} (${d.unidade})`);
      }
    }
    return Array.from(unique.entries());
  }, [db.assistencias, db.entradas, db.devolucoes]);

  useEffect(() => {
    resetAutoFlags();
    if (editingOrcamento) {
      setForm({
        data: editingOrcamento.data || getTodayISO(),
        tipoOrdem: editingOrcamento.tipoOrdem || 'Ordem de Serviço',
        ordemServico: editingOrcamento.ordemServico || '',
        fornecedor: editingOrcamento.fornecedor || '',
        cotacaoNumero: editingOrcamento.cotacaoNumero || '',
        patrimonio: editingOrcamento.patrimonio || '',
        numeroSerie: editingOrcamento.numeroSerie || '',
        solicitante:
          editingOrcamento.solicitante || editingOrcamento.createdBy || currentUser.username,
        responsavel: editingOrcamento.responsavel || '',
        setor: editingOrcamento.setor || '',
        unidade: editingOrcamento.unidade || '',
        cnpj: editingOrcamento.cnpj || '',
        frete: editingOrcamento.frete || '',
        itens: extractItemsFromRecord(editingOrcamento),
        valor: editingOrcamento.valor || '',
        enviadoEmail: editingOrcamento.enviadoEmail,
        autorizadoRegional: editingOrcamento.autorizadoRegional,
        autorizadoFornecedor: editingOrcamento.autorizadoFornecedor,
      });
      setErrorMsg('');
    } else if (prefillAssistencia) {
      const descBase =
        prefillAssistencia.descricaoServico?.trim() ||
        [prefillAssistencia.equipamento, prefillAssistencia.descricao]
          .filter(Boolean)
          .join(' — ');
      const valorBase = prefillAssistencia.valorServico?.trim() || '';
      const autoCnpj = getCnpjForUnidade(prefillAssistencia.unidade || '');

      setForm({
        data: getTodayISO(),
        tipoOrdem: 'Ordem de Serviço',
        ordemServico: prefillAssistencia.ordemServico || '',
        fornecedor: prefillAssistencia.assistenciaTecnica || '',
        cotacaoNumero: '',
        patrimonio: prefillAssistencia.patrimonio || '',
        numeroSerie: prefillAssistencia.numeroSerie || '',
        solicitante: currentUser.username,
        responsavel: '',
        setor: prefillAssistencia.setor || '',
        unidade: prefillAssistencia.unidade || '',
        cnpj: autoCnpj,
        frete: '',
        itens: [
          {
            id: generateId(),
            descricao: descBase,
            quantidade: '1',
            valorUnitario: valorBase,
            subtotal: valorBase,
          },
        ],
        valor: valorBase,
        enviadoEmail: false,
        autorizadoRegional: false,
        autorizadoFornecedor: false,
      });
      setIsPatAuto(Boolean(prefillAssistencia.patrimonio));
      setIsSerialAuto(Boolean(prefillAssistencia.numeroSerie));
      setIsFornecedorAuto(Boolean(prefillAssistencia.assistenciaTecnica));
      setIsUnidadeAuto(Boolean(prefillAssistencia.unidade));
      setIsSetorAuto(Boolean(prefillAssistencia.setor));
      setIsCnpjAuto(Boolean(autoCnpj));
      setIsDescricaoAuto(Boolean(descBase));
      setErrorMsg('');
    } else {
      setForm(getInitialOrcamentoForm(currentUser.username));
    }
  }, [editingOrcamento, prefillAssistencia, currentUser.username]);

  const buildCleanedItems = (rawItems: OrcamentoItem[]): OrcamentoItem[] =>
    rawItems
      .filter(
        (it) =>
          it.descricao.trim() !== '' ||
          it.valorUnitario.trim() !== '' ||
          (it.subtotal || '').trim() !== ''
      )
      .map((it) => {
        const sub = getItemSubtotalNumber(it);
        return {
          id: it.id || generateId(),
          descricao: it.descricao.trim(),
          quantidade: it.quantidade.trim() || '1',
          valorUnitario: it.valorUnitario.trim(),
          subtotal: sub > 0 ? formatBRLInput(sub) : (it.subtotal || '').trim(),
        };
      });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanedItens = buildCleanedItems(form.itens);
    const computedValor = recalculateTotalFromItems(
      form.itens,
      form.frete,
      form.valor.trim()
    );
    const joinedDesc = cleanedItens
      .map((it) => it.descricao)
      .filter(Boolean)
      .join(' · ');

    if (!form.data.trim()) {
      setErrorMsg('Informe a Data do orçamento.');
      return;
    }

    if (
      !form.ordemServico.trim() &&
      !form.fornecedor.trim() &&
      !form.cotacaoNumero.trim() &&
      !joinedDesc
    ) {
      setErrorMsg(
        'Informe pelo menos um item na Descrição, Fornecedor, Nº da Ordem ou N° da Cotação para salvar.'
      );
      return;
    }

    if (!computedValor.trim()) {
      setErrorMsg('Informe o Valor Unitário / Subtotal de um item ou o Valor Total do orçamento.');
      return;
    }

    const firstItem = cleanedItens[0];

    setErrorMsg('');
    setSaving(true);
    const res = await onSaveOrcamento(
      {
        data: form.data,
        tipoOrdem: form.tipoOrdem,
        ordemServico: form.ordemServico.trim(),
        fornecedor: form.fornecedor.trim(),
        cotacaoNumero: form.cotacaoNumero.trim(),
        valor: computedValor.trim(),
        patrimonio: form.patrimonio.trim(),
        numeroSerie: form.numeroSerie.trim(),
        solicitante: form.solicitante.trim() || currentUser.username,
        responsavel: form.responsavel.trim(),
        setor: form.setor.trim(),
        unidade: form.unidade.trim(),
        cnpj: form.cnpj.trim(),
        quantidade:
          cleanedItens.length > 1
            ? String(cleanedItens.length)
            : firstItem?.quantidade || '1',
        valorUnitario: cleanedItens.length === 1 ? firstItem?.valorUnitario || '' : '',
        frete: form.frete.trim(),
        descricao: joinedDesc,
        itens: cleanedItens,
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
      resetAutoFlags();
      setForm(getInitialOrcamentoForm(currentUser.username));
      onClearPrefillAssistencia?.();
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
      data: orc.data || getTodayISO(),
      tipoOrdem: orc.tipoOrdem || 'Ordem de Serviço',
      ordemServico: orc.ordemServico || '',
      fornecedor: orc.fornecedor || '',
      cotacaoNumero: orc.cotacaoNumero || '',
      patrimonio: orc.patrimonio || '',
      numeroSerie: orc.numeroSerie || '',
      solicitante: orc.solicitante || orc.createdBy || currentUser.username,
      responsavel: orc.responsavel || '',
      setor: orc.setor || '',
      unidade: orc.unidade || '',
      cnpj: orc.cnpj || '',
      frete: orc.frete || '',
      itens: extractItemsFromRecord(orc),
      valor: orc.valor || '',
      enviadoEmail: orc.enviadoEmail,
      autorizadoRegional: orc.autorizadoRegional,
      autorizadoFornecedor: orc.autorizadoFornecedor,
    });
    setInlineError('');
    setConfirmDeleteId(null);
  };

  const handleSaveInlineEdit = async (id: string) => {
    if (inlineSaving) return;
    const cleanedItens = buildCleanedItems(inlineForm.itens);
    const joinedDesc = cleanedItens
      .map((it) => it.descricao)
      .filter(Boolean)
      .join(' · ');

    if (
      !inlineForm.ordemServico.trim() &&
      !inlineForm.fornecedor.trim() &&
      !inlineForm.cotacaoNumero.trim() &&
      !joinedDesc
    ) {
      setInlineError(
        'Informe pelo menos a Ordem, Fornecedor, N° da Cotação ou um item.'
      );
      return;
    }

    const computedValor = recalculateTotalFromItems(
      inlineForm.itens,
      inlineForm.frete,
      inlineForm.valor.trim()
    );
    const firstItem = cleanedItens[0];

    setInlineError('');
    setInlineSaving(true);
    const res = await onSaveOrcamento(
      {
        data: inlineForm.data,
        tipoOrdem: inlineForm.tipoOrdem,
        ordemServico: inlineForm.ordemServico.trim(),
        fornecedor: inlineForm.fornecedor.trim(),
        cotacaoNumero: inlineForm.cotacaoNumero.trim(),
        valor: computedValor.trim(),
        patrimonio: inlineForm.patrimonio.trim(),
        numeroSerie: inlineForm.numeroSerie.trim(),
        solicitante: inlineForm.solicitante.trim(),
        responsavel: inlineForm.responsavel.trim(),
        setor: inlineForm.setor.trim(),
        unidade: inlineForm.unidade.trim(),
        cnpj: inlineForm.cnpj.trim(),
        quantidade:
          cleanedItens.length > 1
            ? String(cleanedItens.length)
            : firstItem?.quantidade || '1',
        valorUnitario: cleanedItens.length === 1 ? firstItem?.valorUnitario || '' : '',
        frete: inlineForm.frete.trim(),
        descricao: joinedDesc,
        itens: cleanedItens,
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

  const searchedOrcamentos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.orcamentos
      .filter((o) => {
        if (!q) return true;
        const stageInfo = getOrcamentoStageInfo(o);
        const statusTags = [
          stageInfo.label,
          stageInfo.shortHint,
          o.enviadoEmail ? 'enviado email' : '',
          o.autorizadoRegional ? 'autorizado regional' : '',
          o.autorizadoFornecedor ? 'autorizado fornecedor' : '',
        ].join(' ');
        const itemsText = (o.itens || []).map((it) => it.descricao || '').join(' ');
        const fields = [
          o.data,
          o.tipoOrdem || 'Ordem de Serviço',
          o.ordemServico,
          o.fornecedor,
          o.cotacaoNumero,
          o.valor,
          o.patrimonio || '',
          o.numeroSerie || '',
          o.solicitante || '',
          o.responsavel || '',
          o.setor || '',
          o.unidade || '',
          o.cnpj || '',
          o.descricao || '',
          itemsText,
          statusTags,
          o.createdBy || '',
          o.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.orcamentos, searchQuery]);

  const stageCounts = useMemo(() => {
    const counts: Record<OrcamentoStageFilter, number> = {
      todos: searchedOrcamentos.length,
      nao_enviado: 0,
      aguardando_regional: 0,
      liberar_fornecedor: 0,
      autorizado: 0,
    };
    for (const orc of searchedOrcamentos) {
      const info = getOrcamentoStageInfo(orc);
      counts[info.key] += 1;
    }
    return counts;
  }, [searchedOrcamentos]);

  const filteredOrcamentos = useMemo(() => {
    if (stageFilter === 'todos') return searchedOrcamentos;
    return searchedOrcamentos.filter((o) => getOrcamentoStageInfo(o).key === stageFilter);
  }, [searchedOrcamentos, stageFilter]);

  const totalOrcado = useMemo(
    () => filteredOrcamentos.reduce((sum, o) => sum + parseCurrencyValue(o.valor), 0),
    [filteredOrcamentos]
  );

  const pagination = usePagination(
    filteredOrcamentos,
    'orcamentos',
    `${searchQuery}::${stageFilter}`
  );

  const formPrintable: OrcamentoPrintableData = useMemo(
    () => ({
      data: form.data,
      tipoOrdem: form.tipoOrdem,
      ordemServico: form.ordemServico,
      fornecedor: form.fornecedor,
      cotacaoNumero: form.cotacaoNumero,
      patrimonio: form.patrimonio,
      numeroSerie: form.numeroSerie,
      solicitante: form.solicitante,
      responsavel: form.responsavel,
      setor: form.setor,
      unidade: form.unidade,
      cnpj: form.cnpj,
      frete: form.frete,
      itens: form.itens,
      valor: form.valor,
      enviadoEmail: form.enviadoEmail,
      autorizadoRegional: form.autorizadoRegional,
      autorizadoFornecedor: form.autorizadoFornecedor,
    }),
    [form]
  );

  const isCompra = form.tipoOrdem === 'Ordem de Compra';

  return (
    <div className="space-y-6">
      <section className="no-print rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="border-b border-slate-300 dark:border-neutral-800 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
            {editingOrcamento
              ? `Editando Orçamento · ${editingOrcamento.cotacaoNumero || editingOrcamento.ordemServico || editingOrcamento.fornecedor}`
              : 'Orçamentos'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Preencha os dados manualmente ou vincule por Patrimônio / Nº de Série
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-4 py-3 text-sm text-red-800 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Tipo de Ordem */}
          <div className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-slate-200/60 p-3.5 dark:border-neutral-800 dark:bg-neutral-950/60 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="block text-xs font-semibold text-slate-800 dark:text-neutral-200">
                Tipo de Ordem
              </span>
              <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                Selecione se este documento refere-se a compra de material/peça ou serviço técnico.
              </span>
            </div>

            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-neutral-700 dark:bg-neutral-900 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, tipoOrdem: 'Ordem de Serviço' }))
                }
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  form.tipoOrdem === 'Ordem de Serviço'
                    ? 'bg-slate-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
                    : 'text-slate-600 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                ORDEM DE SERVIÇO
              </button>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({ ...prev, tipoOrdem: 'Ordem de Compra' }))
                }
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  form.tipoOrdem === 'Ordem de Compra'
                    ? 'bg-salta-700 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                ORDEM DE COMPRA
              </button>
            </div>
          </div>

          {/* Linha 1: Data, Nº OS/OC, Fornecedor, Cotação N° */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="orc-data"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Data <span className="text-salta-700">*</span>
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
              <label
                htmlFor="orc-os"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                {isCompra ? 'Nº Ordem de Compra (OC)' : 'Nº Ordem de Serviço (OS)'}
              </label>
              <input
                id="orc-os"
                type="text"
                value={form.ordemServico}
                onChange={(e) => setForm((prev) => ({ ...prev, ordemServico: e.target.value }))}
                placeholder={isCompra ? 'Ex: OC-2026-014' : 'Ex: OS-88412'}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="orc-fornecedor"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Fornecedor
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
                Cotação N° (opcional)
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
          </div>

          {/* Linha 2: Solicitante, Responsável, Unidade, CNPJ, Setor */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="orc-solicitante"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Solicitante
              </label>
              <input
                id="orc-solicitante"
                type="text"
                maxLength={100}
                value={form.solicitante}
                onChange={(e) => setForm((prev) => ({ ...prev, solicitante: e.target.value }))}
                placeholder="Nome do solicitante"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="orc-responsavel"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Responsável
              </label>
              <input
                id="orc-responsavel"
                type="text"
                maxLength={100}
                value={form.responsavel}
                onChange={(e) => setForm((prev) => ({ ...prev, responsavel: e.target.value }))}
                placeholder="Nome do responsável..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>

            <div>
              <label
                htmlFor="orc-unidade"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Unidade
              </label>
              <input
                id="orc-unidade"
                type="text"
                list="orc-unidades-list"
                maxLength={60}
                value={form.unidade}
                onChange={(e) => handleUnidadeChange(e.target.value)}
                placeholder="Ex: PA, PI, FA, JD..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
              <datalist id="orc-unidades-list">
                {UNIDADES_ENTRADA_LIST.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="orc-cnpj"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                CNPJ
              </label>
              <select
                id="orc-cnpj"
                value={form.cnpj}
                onChange={(e) => handleCnpjChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              >
                <option value="">Selecionar CNPJ...</option>
                {CNPJ_UNIDADES_LIST.map((item) => (
                  <option key={item.label} value={item.label}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="orc-setor"
                className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
              >
                Setor
              </label>
              <input
                id="orc-setor"
                type="text"
                maxLength={100}
                value={form.setor}
                onChange={(e) => {
                  setIsSetorAuto(false);
                  setForm((prev) => ({ ...prev, setor: e.target.value }));
                }}
                placeholder="Ex: Secretaria, TI, Sala 10..."
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          {/* Linha 3: Patrimônio & Número de Série */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="orc-patrimonio"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Patrimônio
                </label>
                <input
                  id="orc-patrimonio"
                  type="text"
                  list="orc-patrimonios-list"
                  maxLength={100}
                  value={form.patrimonio}
                  onChange={(e) => applyCrossModuleContext(e.target.value, 'patrimonio')}
                  placeholder="Deixe vazio para compras sem patrimônio cadastrado"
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
                  Número de Série
                </label>
                <input
                  id="orc-serie"
                  type="text"
                  list="orc-seriais-list"
                  maxLength={100}
                  value={form.numeroSerie}
                  onChange={(e) => applyCrossModuleContext(e.target.value, 'numeroSerie')}
                  placeholder="Ex: SN-ABC12345 (opcional)"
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
                  Equipamento localizado em Assistências (
                  <strong>{matchedAssistencia.assistenciaTecnica}</strong> ·{' '}
                  {matchedAssistencia.equipamento} · {matchedAssistencia.unidade}/
                  {matchedAssistencia.setor}) — ao salvar, <strong>OS</strong> e{' '}
                  <strong>Valor</strong> serão sincronizados automaticamente.
                </span>
              </div>
            ) : matchedContext ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200">
                <Wrench className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                <span>
                  Dados carregados automaticamente de{' '}
                  <strong>{matchedContext.equipamento || 'Cadastro'}</strong> ({matchedContext.unidade}{' '}
                  {matchedContext.setor ? `· ${matchedContext.setor}` : ''}).
                </span>
              </div>
            ) : null}
          </div>

          {/* Itens do Orçamento (Suporta vários modelos / itens diferentes) */}
          <div className="rounded-xl border border-slate-300 bg-slate-200/50 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                  Itens do Orçamento ({form.itens.length})
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-neutral-400">
                  Adicione quantos modelos, peças ou serviços diferentes compõem este orçamento.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar Item</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {form.itens.map((item, idx) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                      Item {String(idx + 1).padStart(2, '0')} · Descrição
                    </label>
                    <input
                      type="text"
                      maxLength={1000}
                      value={item.descricao}
                      onChange={(e) => handleItemChange(item.id, 'descricao', e.target.value)}
                      placeholder="Ex: SSD 240GB Kingston, Fonte Dell 65W, Cabo HDMI..."
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                      Quantidade
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={item.quantidade}
                      onChange={(e) => handleItemChange(item.id, 'quantidade', e.target.value)}
                      placeholder="1"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                      Valor Unit. (R$)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={item.valorUnitario}
                      onChange={(e) =>
                        handleItemChange(item.id, 'valorUnitario', e.target.value)
                      }
                      placeholder="0,00"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                      Subtotal (R$)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={item.subtotal || ''}
                      onChange={(e) => handleItemChange(item.id, 'subtotal', e.target.value)}
                      placeholder="0,00"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-sm font-medium tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      title={
                        form.itens.length > 1 ? 'Remover este item' : 'Limpar item'
                      }
                      aria-label="Remover item"
                      className="inline-flex h-[34px] w-full sm:w-9 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Frete & Totais */}
            <div className="grid grid-cols-1 gap-3 border-t border-slate-300 dark:border-neutral-800 pt-3 sm:grid-cols-3 sm:items-end">
              <div className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900">
                <span className="block text-[11px] font-medium text-slate-500 dark:text-neutral-400">
                  Subtotal dos Itens ({form.itens.length})
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                  {formatCurrencyBRL(subtotalItensForm)}
                </span>
              </div>

              <div>
                <label
                  htmlFor="orc-frete"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1"
                >
                  Frete
                </label>
                <input
                  id="orc-frete"
                  type="text"
                  maxLength={40}
                  value={form.frete}
                  onChange={(e) => handleFreteChange(e.target.value)}
                  placeholder="Ex: 45,00"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>

              <div>
                <label
                  htmlFor="orc-valor"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1"
                >
                  Valor Total (R$) <span className="text-salta-700">*</span>
                </label>
                <input
                  id="orc-valor"
                  type="text"
                  value={form.valor}
                  onChange={(e) => setForm((prev) => ({ ...prev, valor: e.target.value }))}
                  placeholder="Ex: 680,00"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>
            </div>
          </div>

          {/* Etapas */}
          {(() => {
            const formStage = getOrcamentoStageInfo(form);
            return (
              <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-slate-700 dark:text-neutral-300">
                    Etapas do Orçamento (Marcar como feito)
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                      Status atual:
                    </span>
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${formStage.badgeClass}`}
                    >
                      {formStage.label}
                    </span>
                  </div>
                </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-salta-300 dark:hover:border-salta-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.enviadoEmail}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, enviadoEmail: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">
                  Enviado e-mail
                </span>
              </label>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-salta-300 dark:hover:border-salta-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.autorizadoRegional}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, autorizadoRegional: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">
                  Autorizado regional
                </span>
              </label>

              <label className="flex items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-3.5 py-2.5 cursor-pointer hover:border-salta-300 dark:hover:border-salta-700 transition-colors">
                <input
                  type="checkbox"
                  checked={form.autorizadoFornecedor}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, autorizadoFornecedor: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-neutral-200">
                  Autorizado fornecedor
                </span>
              </label>
            </div>
          </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-300 dark:border-neutral-800 pt-4">
            {editingOrcamento ? (
              <button
                type="button"
                onClick={() => {
                  onClearEditing();
                  resetAutoFlags();
                  setForm(getInitialOrcamentoForm(currentUser.username));
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Cancelar Edição</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  resetAutoFlags();
                  setForm(getInitialOrcamentoForm(currentUser.username));
                  onClearPrefillAssistencia?.();
                  setErrorMsg('');
                }}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Limpar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => triggerPrintDocument()}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-900 bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-salta-700 px-5 py-2 text-sm font-medium text-white hover:bg-salta-800 transition-colors disabled:opacity-60"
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

      {/* Única instância visível exclusivamente durante @media print */}
      <div className="hidden print:block">
        <OrcamentoDocument
          data={printingOrcamento ? recordToPrintable(printingOrcamento) : formPrintable}
        />
      </div>

      {/* Tabela de Orçamentos Cadastrados */}
      <section className="no-print rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-4 border-b border-slate-300 dark:border-neutral-800 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                Orçamentos Cadastrados ({filteredOrcamentos.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Total listado:{' '}
                <strong className="font-mono tabular-nums text-slate-800 dark:text-neutral-200">
                  {formatCurrencyBRL(totalOrcado)}
                </strong>{' '}
                · Clique nas caixas das etapas para atualizar o status na hora no mesmo orçamento.
              </p>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar OS/OC, unidade, CNPJ, item..."
                className="w-64 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'todos', label: 'Todos' },
                { key: 'nao_enviado', label: 'Aguardando Envio' },
                { key: 'aguardando_regional', label: 'Aguardando Regional' },
                { key: 'liberar_fornecedor', label: 'Liberar Fornecedor' },
                { key: 'autorizado', label: 'Autorizados' },
              ] as const
            ).map((tab) => {
              const active = stageFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStageFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                      : 'border-slate-300 bg-slate-200/70 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                      active
                        ? 'bg-white/20 text-white dark:bg-neutral-900/20 dark:text-neutral-950'
                        : 'bg-slate-300/80 text-slate-700 dark:bg-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    {stageCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredOrcamentos.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            {db.orcamentos.length === 0
              ? 'Nenhum orçamento cadastrado ainda.'
              : 'Nenhum orçamento encontrado para este filtro.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                  <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Data</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Ordem / Unidade</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Fornecedor / Itens</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Cotação N°</th>
                  <th className="py-2 px-2.5 whitespace-nowrap text-right">Valor Total</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Status Atual</th>
                  <th
                    className="py-2 px-2 whitespace-nowrap text-center"
                    title="Etapa 1: Orçamento enviado por e-mail para aprovação"
                  >
                    1. E-mail
                  </th>
                  <th
                    className="py-2 px-2 whitespace-nowrap text-center"
                    title="Etapa 2: Gerente regional analisou e autorizou"
                  >
                    2. Regional
                  </th>
                  <th
                    className="py-2 px-2 whitespace-nowrap text-center"
                    title="Etapa 3: Serviço ou compra autorizada junto ao fornecedor"
                  >
                    3. Fornecedor
                  </th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {pagination.paginatedItems.map((orc) => {
                  const isInlineEditing = inlineEditId === orc.id;
                  const isOc = orc.tipoOrdem === 'Ordem de Compra';
                  const stageInfo = getOrcamentoStageInfo(orc);
                  const rowItems = extractItemsFromRecord(orc);
                  const itemsTooltip = rowItems
                    .map(
                      (it, idx) =>
                        `${idx + 1}. ${it.quantidade || '1'}x ${it.descricao || '—'}${it.subtotal ? ` (${formatCurrencyBRL(it.subtotal)})` : ''}`
                    )
                    .join('\n');

                  return (
                    <React.Fragment key={orc.id}>
                      <tr
                        className={`transition-colors ${
                          isInlineEditing || editingOrcamento?.id === orc.id
                            ? 'bg-salta-100/50 dark:bg-salta-950/30'
                            : 'hover:bg-slate-200/50 dark:hover:bg-neutral-800/60'
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(orc)}
                            title="Visualização rápida"
                            aria-label="Visualizar orçamento"
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>

                        <td className="py-1.5 pl-2 pr-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {formatDateBR(orc.data)}
                        </td>

                        <td
                          className="py-1.5 px-2.5 whitespace-nowrap cursor-help"
                          title={[
                            `Tipo: ${orc.tipoOrdem || 'Ordem de Serviço'}`,
                            `Nº: ${orc.ordemServico || 'S/N'}`,
                            orc.unidade ? `Unidade: ${orc.unidade}` : '',
                            orc.setor ? `Setor: ${orc.setor}` : '',
                            orc.cnpj ? `CNPJ: ${orc.cnpj}` : '',
                            orc.patrimonio ? `Patrimônio: ${orc.patrimonio}` : '',
                            orc.numeroSerie ? `Nº Série: ${orc.numeroSerie}` : '',
                            orc.solicitante ? `Solicitante: ${orc.solicitante}` : '',
                            orc.responsavel ? `Responsável: ${orc.responsavel}` : '',
                            itemsTooltip ? `Itens:\n${itemsTooltip}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n')}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-block px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                                isOc
                                  ? 'border-salta-300 bg-salta-50 text-salta-800 dark:border-salta-800 dark:bg-salta-950/60 dark:text-salta-300'
                                  : 'border-slate-300 bg-slate-200 text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                              }`}
                            >
                              {isOc ? 'OC' : 'OS'}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                              {orc.ordemServico || 'S/N'}
                            </span>
                          </div>
                          {(orc.unidade || orc.setor || orc.patrimonio || orc.numeroSerie) && (
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5">
                              {[
                                orc.unidade || '',
                                orc.setor || '',
                                orc.patrimonio ? `Pat: ${orc.patrimonio}` : '',
                                orc.numeroSerie ? `S/N: ${orc.numeroSerie}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>

                        <td className="py-1.5 px-2.5 max-w-[260px]">
                          <div
                            className="font-medium text-slate-900 dark:text-neutral-100 truncate"
                            title={orc.fornecedor || '—'}
                          >
                            {orc.fornecedor || '—'}
                          </div>
                          {(rowItems[0]?.descricao || orc.descricao) && (
                            <div
                              className="text-[11px] text-slate-600 dark:text-neutral-300 truncate"
                              title={itemsTooltip || orc.descricao}
                            >
                              {rowItems.length > 1
                                ? `${rowItems[0]?.descricao || 'Item 1'} (+${rowItems.length - 1} ${rowItems.length - 1 === 1 ? 'item' : 'itens'})`
                                : rowItems[0]?.descricao || orc.descricao}
                            </div>
                          )}
                          {(orc.solicitante || orc.responsavel || orc.updatedBy || orc.createdBy) && (
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate">
                              {orc.solicitante
                                ? `Solic.: ${orc.solicitante}`
                                : `Por: ${orc.updatedBy || orc.createdBy}`}
                              {orc.responsavel ? ` · Resp.: ${orc.responsavel}` : ''}
                            </div>
                          )}
                        </td>

                        <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                          {orc.cotacaoNumero || '—'}
                        </td>

                        <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                            {orc.valor ? formatCurrencyBRL(orc.valor) : '—'}
                          </div>
                          {(rowItems.length > 1 ||
                            (orc.quantidade && orc.quantidade !== '1') ||
                            orc.frete) && (
                            <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-neutral-400">
                              {[
                                rowItems.length > 1
                                  ? `${rowItems.length} itens`
                                  : orc.quantidade && orc.quantidade !== '1'
                                    ? `Qtd ${orc.quantidade}`
                                    : '',
                                orc.frete ? `Frete ${formatCurrencyBRL(orc.frete)}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>

                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${stageInfo.badgeClass}`}
                          >
                            {stageInfo.label}
                          </span>
                          <div className="mt-0.5 text-[10px] text-slate-500 dark:text-neutral-400">
                            Etapa {stageInfo.step}/3 · {stageInfo.shortHint}
                          </div>
                        </td>

                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'enviadoEmail')}
                            title={
                              orc.enviadoEmail
                                ? 'Etapa 1 concluída (clique para desmarcar)'
                                : 'Marcar como: Enviado por e-mail'
                            }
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

                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'autorizadoRegional')}
                            title={
                              orc.autorizadoRegional
                                ? 'Etapa 2 concluída (clique para desmarcar)'
                                : 'Marcar como: Autorizado pelo gerente regional'
                            }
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

                        <td className="py-1.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => onToggleChecklist(orc.id, 'autorizadoFornecedor')}
                            title={
                              orc.autorizadoFornecedor
                                ? 'Etapa 3 concluída (clique para desmarcar)'
                                : 'Marcar como: Autorizado junto ao fornecedor'
                            }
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
                              onClick={() => triggerPrintDocument(orc)}
                              title="Imprimir orçamento"
                              aria-label="Imprimir orçamento"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                            >
                              <Printer className="h-3 w-3" />
                              <span>Imprimir</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartInlineEdit(orc)}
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
                          <td colSpan={11} className="p-5">
                            <div className="space-y-4 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-900 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 pb-3">
                                <span className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                                  Editando Orçamento ·{' '}
                                  {orc.cotacaoNumero || orc.ordemServico || orc.fornecedor}
                                </span>
                                <div className="inline-flex rounded-md border border-slate-300 bg-slate-200/70 p-0.5 dark:border-neutral-700 dark:bg-neutral-950">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        tipoOrdem: 'Ordem de Serviço',
                                      }))
                                    }
                                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                                      inlineForm.tipoOrdem === 'Ordem de Serviço'
                                        ? 'bg-slate-900 text-white dark:bg-neutral-100 dark:text-neutral-950'
                                        : 'text-slate-600 dark:text-neutral-300'
                                    }`}
                                  >
                                    Ordem de Serviço
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        tipoOrdem: 'Ordem de Compra',
                                      }))
                                    }
                                    className={`rounded px-2.5 py-1 text-[11px] font-semibold ${
                                      inlineForm.tipoOrdem === 'Ordem de Compra'
                                        ? 'bg-salta-700 text-white'
                                        : 'text-slate-600 dark:text-neutral-300'
                                    }`}
                                  >
                                    Ordem de Compra
                                  </button>
                                </div>
                              </div>

                              {inlineError && (
                                <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-800/70 dark:bg-red-950/60 px-3 py-2 text-xs text-red-800 dark:text-red-300">
                                  {inlineError}
                                </div>
                              )}

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    {inlineForm.tipoOrdem === 'Ordem de Compra'
                                      ? 'Nº Ordem de Compra'
                                      : 'Nº Ordem de Serviço'}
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
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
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
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Solicitante
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.solicitante}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        solicitante: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    Responsável
                                  </label>
                                  <input
                                    type="text"
                                    value={inlineForm.responsavel}
                                    onChange={(e) =>
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        responsavel: e.target.value,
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
                                    list="orc-unidades-list"
                                    value={inlineForm.unidade}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const autoCnpj = getCnpjForUnidade(val);
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        unidade: val,
                                        cnpj: autoCnpj || prev.cnpj,
                                      }));
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                    CNPJ
                                  </label>
                                  <select
                                    value={inlineForm.cnpj}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const u = getUnidadeFromCnpj(val);
                                      setInlineForm((prev) => ({
                                        ...prev,
                                        cnpj: val,
                                        unidade: prev.unidade || u,
                                      }));
                                    }}
                                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                  >
                                    <option value="">Selecionar CNPJ...</option>
                                    {CNPJ_UNIDADES_LIST.map((item) => (
                                      <option key={item.label} value={item.label}>
                                        {item.label}
                                      </option>
                                    ))}
                                  </select>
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

                              {/* Itens Inline */}
                              <div className="rounded-lg border border-slate-300 bg-slate-200/50 dark:border-neutral-800 dark:bg-neutral-950/60 p-3 space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-slate-800 dark:text-neutral-200">
                                    Itens do Orçamento ({inlineForm.itens.length})
                                  </span>
                                  <button
                                    type="button"
                                    onClick={handleInlineAddItem}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-900 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:border-neutral-200 dark:bg-neutral-100 dark:text-neutral-950"
                                  >
                                    <Plus className="h-3 w-3" />
                                    <span>Adicionar Item</span>
                                  </button>
                                </div>

                                <div className="space-y-2">
                                  {inlineForm.itens.map((it, idx) => (
                                    <div
                                      key={it.id}
                                      className="grid grid-cols-1 gap-2 rounded-lg border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-2.5 sm:grid-cols-12 sm:items-end"
                                    >
                                      <div className="sm:col-span-5">
                                        <label className="block text-[10px] font-medium text-slate-600 dark:text-neutral-400 mb-0.5">
                                          Item {String(idx + 1).padStart(2, '0')} · Descrição
                                        </label>
                                        <input
                                          type="text"
                                          value={it.descricao}
                                          onChange={(e) =>
                                            handleInlineItemChange(it.id, 'descricao', e.target.value)
                                          }
                                          className="w-full rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                        />
                                      </div>
                                      <div className="sm:col-span-2">
                                        <label className="block text-[10px] font-medium text-slate-600 dark:text-neutral-400 mb-0.5">
                                          Qtd
                                        </label>
                                        <input
                                          type="text"
                                          value={it.quantidade}
                                          onChange={(e) =>
                                            handleInlineItemChange(it.id, 'quantidade', e.target.value)
                                          }
                                          className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                        />
                                      </div>
                                      <div className="sm:col-span-2">
                                        <label className="block text-[10px] font-medium text-slate-600 dark:text-neutral-400 mb-0.5">
                                          Valor Unit.
                                        </label>
                                        <input
                                          type="text"
                                          value={it.valorUnitario}
                                          onChange={(e) =>
                                            handleInlineItemChange(
                                              it.id,
                                              'valorUnitario',
                                              e.target.value
                                            )
                                          }
                                          className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                        />
                                      </div>
                                      <div className="sm:col-span-2">
                                        <label className="block text-[10px] font-medium text-slate-600 dark:text-neutral-400 mb-0.5">
                                          Subtotal
                                        </label>
                                        <input
                                          type="text"
                                          value={it.subtotal || ''}
                                          onChange={(e) =>
                                            handleInlineItemChange(it.id, 'subtotal', e.target.value)
                                          }
                                          className="w-full rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                        />
                                      </div>
                                      <div className="sm:col-span-1 flex justify-end">
                                        <button
                                          type="button"
                                          disabled={inlineForm.itens.length <= 1}
                                          onClick={() => handleInlineRemoveItem(it.id)}
                                          aria-label="Remover item"
                                          className="inline-flex h-7 w-full sm:w-8 items-center justify-center rounded-md border border-slate-300 bg-slate-50 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-400"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Frete
                                    </label>
                                    <input
                                      type="text"
                                      value={inlineForm.frete}
                                      onChange={(e) => handleInlineFreteChange(e.target.value)}
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Valor Total (R$)
                                    </label>
                                    <input
                                      type="text"
                                      value={inlineForm.valor}
                                      onChange={(e) =>
                                        setInlineForm((prev) => ({
                                          ...prev,
                                          valor: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                                    />
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-2">
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Patrimônio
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
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-medium text-slate-700 dark:text-neutral-300 mb-1">
                                      Número de Série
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
                                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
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

                              {(() => {
                                const inlineStage = getOrcamentoStageInfo(inlineForm);
                                return (
                                  <div className="space-y-2 rounded-lg border border-slate-300 bg-slate-200/50 dark:border-neutral-800 dark:bg-neutral-950/50 p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] font-semibold text-slate-700 dark:text-neutral-300">
                                        Etapas do Orçamento
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] text-slate-500 dark:text-neutral-400">
                                          Status atual:
                                        </span>
                                        <span
                                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${inlineStage.badgeClass}`}
                                        >
                                          {inlineStage.label}
                                        </span>
                                      </div>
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
                                          className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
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
                                          className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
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
                                          className="h-4 w-4 rounded border-slate-300 dark:border-neutral-600 text-salta-700 focus:ring-salta-700"
                                        />
                                        <span className="text-xs font-medium text-slate-800 dark:text-neutral-200">
                                          Autorizado fornecedor
                                        </span>
                                      </label>
                                    </div>
                                  </div>
                                );
                              })()}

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
          label="orçamentos"
        />
      </section>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Orçamento / Cotação"
        title={
          previewItem
            ? `${previewItem.tipoOrdem || 'Ordem de Serviço'} · ${previewItem.ordemServico || 'S/N'}${previewItem.cotacaoNumero ? ` · Cot. ${previewItem.cotacaoNumero}` : ''}`
            : ''
        }
        subtitle={previewItem?.fornecedor || 'Fornecedor não informado'}
        fields={
          previewItem
            ? [
                {
                  label: 'Tipo de Ordem',
                  value: previewItem.tipoOrdem || 'Ordem de Serviço',
                },
                { label: 'Data', value: formatDateBR(previewItem.data), mono: true },
                {
                  label: 'Nº Ordem (OS / OC)',
                  value: previewItem.ordemServico || 'S/N',
                  mono: true,
                },
                { label: 'Cotação Nº', value: previewItem.cotacaoNumero || '—', mono: true },
                { label: 'Solicitante', value: previewItem.solicitante || '—' },
                { label: 'Responsável', value: previewItem.responsavel || '—' },
                { label: 'Unidade', value: previewItem.unidade || '—' },
                { label: 'CNPJ', value: previewItem.cnpj || '—', mono: true },
                { label: 'Setor', value: previewItem.setor || '—' },
                { label: 'Fornecedor', value: previewItem.fornecedor || '—' },
                { label: 'Patrimônio', value: previewItem.patrimonio || '—', mono: true },
                { label: 'Número de Série', value: previewItem.numeroSerie || '—', mono: true },
                {
                  label: 'Frete',
                  value: previewItem.frete ? formatCurrencyBRL(previewItem.frete) : 'R$ 0,00',
                  mono: true,
                },
                {
                  label: 'Valor Total',
                  value: previewItem.valor ? formatCurrencyBRL(previewItem.valor) : '—',
                  mono: true,
                },
                {
                  label: 'Status Atual',
                  value: getOrcamentoStageInfo(previewItem).label,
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
        orcamentoItems={previewItem ? extractItemsFromRecord(previewItem) : undefined}
        footerMeta={
          previewItem && (previewItem.updatedBy || previewItem.createdBy)
            ? `Última atualização em ${formatDateBR(previewItem.updatedAt)} por ${previewItem.updatedBy || previewItem.createdBy}`
            : undefined
        }
        extraActions={
          previewItem ? (
            <button
              type="button"
              onClick={() => {
                const target = previewItem;
                setPreviewItem(null);
                triggerPrintDocument(target);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir</span>
            </button>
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
