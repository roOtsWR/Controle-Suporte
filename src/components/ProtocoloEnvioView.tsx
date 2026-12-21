import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Copy,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Pencil,
  Printer,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { UNIDADES_ENTRADA_LIST } from '../constants/catalogs';
import {
  formatDateTimeBR,
  generateId,
  lookupEntradaByPatrimonio,
} from '../services/storage';
import {
  AppDatabase,
  AppUser,
  ProtocolItem,
  ProtocoloEnvioRecord,
} from '../types/inventory';
import { ProtocolDocument } from './ProtocolDocument';
import { RecordPreviewModal } from './RecordPreviewModal';
import { TablePagination, usePagination } from './TablePagination';

interface ProtocoloEnvioViewProps {
  db: AppDatabase;
  currentUser: AppUser;
  editingProtocolo: ProtocoloEnvioRecord | null;
  onSaveProtocolo: (
    data: Omit<ProtocoloEnvioRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProtocolo: (id: string) => void;
  onSelectForEdit: (proto: ProtocoloEnvioRecord) => void;
  onClearEditing: () => void;
  onNotify: (msg: string) => void;
}

const createEmptyItem = (): ProtocolItem => ({
  id: generateId(),
  material: '',
  configuracao: '',
  servicoExecutado: '',
  numeroPatrimonio: '',
});

const hasItemContent = (item: ProtocolItem): boolean =>
  Boolean(
    item.material.trim() ||
      item.configuracao.trim() ||
      item.servicoExecutado.trim() ||
      item.numeroPatrimonio.trim()
  );

function suggestNextProtocolCode(existing: ProtocoloEnvioRecord[]): string {
  const year = new Date().getFullYear();
  if (!existing || existing.length === 0) {
    return `0001/${year}`;
  }

  const orderedByLastSaved = [...existing].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const lastSavedCode = (orderedByLastSaved[0]?.protocolCode || '').trim();
  const usedCodes = new Set(existing.map((rec) => (rec.protocolCode || '').trim().toLowerCase()));

  const buildNextFromPattern = (code: string): string => {
    const yearMatch = code.match(/^(.*?)(\d+)(\/\d{4})$/);
    if (yearMatch) {
      const [, prefix, digits, yearSuffix] = yearMatch;
      let nextNum = Number.parseInt(digits, 10) + 1;
      const width = Math.max(4, digits.length);
      let candidate = `${prefix}${String(nextNum).padStart(width, '0')}${yearSuffix}`;
      while (usedCodes.has(candidate.toLowerCase())) {
        nextNum += 1;
        candidate = `${prefix}${String(nextNum).padStart(width, '0')}${yearSuffix}`;
      }
      return candidate;
    }

    const tailMatch = code.match(/^(.*?)(\d+)([^\d]*)$/);
    if (tailMatch) {
      const [, prefix, digits, tail] = tailMatch;
      let nextNum = Number.parseInt(digits, 10) + 1;
      const width = digits.length;
      let candidate = `${prefix}${String(nextNum).padStart(width, '0')}${tail}`;
      while (usedCodes.has(candidate.toLowerCase())) {
        nextNum += 1;
        candidate = `${prefix}${String(nextNum).padStart(width, '0')}${tail}`;
      }
      return candidate;
    }

    let seq = existing.length + 1;
    let candidate = `${String(seq).padStart(4, '0')}/${year}`;
    while (usedCodes.has(candidate.toLowerCase())) {
      seq += 1;
      candidate = `${String(seq).padStart(4, '0')}/${year}`;
    }
    return candidate;
  };

  return buildNextFromPattern(lastSavedCode);
}

export const ProtocoloEnvioView: React.FC<ProtocoloEnvioViewProps> = ({
  db,
  currentUser,
  editingProtocolo,
  onSaveProtocolo,
  onDeleteProtocolo,
  onSelectForEdit,
  onClearEditing,
  onNotify,
}) => {
  const nextSequenceCode = useMemo(
    () => suggestNextProtocolCode(db.protocolosEnvio),
    [db.protocolosEnvio]
  );

  const [protocolCode, setProtocolCode] = useState(() =>
    suggestNextProtocolCode(db.protocolosEnvio)
  );
  const [items, setItems] = useState<ProtocolItem[]>(() => [createEmptyItem()]);
  const [observacoes, setObservacoes] = useState('');
  const [sedeRemetente, setSedeRemetente] = useState('NUCLEO');
  const [sedeDestino, setSedeDestino] = useState('');
  const [createdAtISO, setCreatedAtISO] = useState(() => new Date().toISOString());
  const [createdByName, setCreatedByName] = useState(currentUser.username);
  const [motoristaName, setMotoristaName] = useState('');

  const [printCopies, setPrintCopies] = useState<1 | 2 | 3>(1);
  const [isTestPrint, setIsTestPrint] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<ProtocoloEnvioRecord | null>(null);

  const resetDraft = (overrideCode?: string) => {
    setProtocolCode(overrideCode ?? nextSequenceCode);
    setItems([createEmptyItem()]);
    setObservacoes('');
    setSedeRemetente('NUCLEO');
    setSedeDestino('');
    setCreatedAtISO(new Date().toISOString());
    setCreatedByName(currentUser.username);
    setMotoristaName('');
    setFormError('');
  };

  useEffect(() => {
    if (editingProtocolo) {
      setProtocolCode(editingProtocolo.protocolCode);
      setItems(
        editingProtocolo.items && editingProtocolo.items.length > 0
          ? editingProtocolo.items.map((it) => ({ ...it }))
          : [createEmptyItem()]
      );
      setObservacoes(editingProtocolo.observacoes || '');
      setSedeRemetente(editingProtocolo.sedeRemetente || 'NUCLEO');
      setSedeDestino(editingProtocolo.sedeDestino || '');
      setCreatedAtISO(editingProtocolo.createdAtISO || editingProtocolo.createdAt);
      setCreatedByName(editingProtocolo.createdByName || currentUser.username);
      setMotoristaName(editingProtocolo.motoristaName || '');
      setFormError('');
    } else {
      resetDraft(nextSequenceCode);
    }
  }, [editingProtocolo]);

  useEffect(() => {
    if (!editingProtocolo) {
      setProtocolCode(nextSequenceCode);
    }
  }, [nextSequenceCode, editingProtocolo]);

  useEffect(() => {
    const handleAfterPrint = () => {
      setPrintCopies(1);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const handleUpdateItem = (
    index: number,
    field: keyof Omit<ProtocolItem, 'id'>,
    value: string
  ) => {
    setFormError('');
    const matchedEntrada =
      field === 'numeroPatrimonio' ? lookupEntradaByPatrimonio(value, db) : undefined;

    setItems((prev) => {
      const next = [...prev];
      while (next.length <= index) {
        next.push(createEmptyItem());
      }
      const updatedItem: ProtocolItem = {
        ...next[index],
        [field]: value,
      };

      if (matchedEntrada) {
        updatedItem.material = matchedEntrada.equipamento;
        updatedItem.configuracao = matchedEntrada.descricao;
      }

      next[index] = updatedItem;
      return next;
    });
  };

  const handleAddItem = () => {
    setItems((prev) => [...prev, createEmptyItem()]);
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => {
      if (index >= prev.length) return prev;
      if (prev.length <= 1) {
        return [createEmptyItem()];
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError('');

    const trimmedCode = protocolCode.trim();
    const trimmedRemetente = sedeRemetente.trim();
    const trimmedDestino = sedeDestino.trim();
    const filledItems = items.filter(hasItemContent).map((it) => ({
      id: it.id || generateId(),
      material: it.material.trim(),
      configuracao: it.configuracao.trim(),
      servicoExecutado: it.servicoExecutado.trim(),
      numeroPatrimonio: it.numeroPatrimonio.trim(),
    }));

    if (!trimmedCode) {
      setFormError('Informe o número do protocolo e ano (ex: 0001/2026).');
      return;
    }
    if (filledItems.length === 0) {
      setFormError('Preencha pelo menos um item na tabela de movimentação.');
      return;
    }
    if (!trimmedRemetente) {
      setFormError('Informe a UNIDADE REMETENTE.');
      return;
    }
    if (!trimmedDestino) {
      setFormError('Selecione a UNIDADE DESTINO.');
      return;
    }

    setSaving(true);
    const result = await onSaveProtocolo(
      {
        protocolCode: trimmedCode,
        items: filledItems,
        observacoes: observacoes.trim(),
        sedeRemetente: trimmedRemetente,
        sedeDestino: trimmedDestino,
        createdAtISO,
        createdByName: createdByName.trim() || currentUser.username,
        motoristaName: motoristaName.trim(),
      },
      editingProtocolo?.id
    );
    setSaving(false);

    if (!result.ok) {
      setFormError(result.error || 'Não foi possível salvar o protocolo de envio.');
      return;
    }

    if (!editingProtocolo) {
      resetDraft();
    }
  };

  const triggerPrint = (copies: 1 | 2 | 3, codeLabel?: string) => {
    setIsTestPrint(false);
    setPrintCopies(copies);
    const previousTitle = document.title;
    const safeCode = (codeLabel || protocolCode || 'Protocolo').replace(/[^a-zA-Z0-9_-]/g, '-');
    document.title = `Protocolo-${safeCode}`;
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.title = previousTitle;
      }, 300);
    }, 80);
  };

  const triggerTestPrint = () => {
    setPrintCopies(1);
    setIsTestPrint(true);
    const previousTitle = document.title;
    document.title = 'Teste-Impressao-Protocolo-A4';

    const cleanup = () => {
      setIsTestPrint(false);
      document.title = previousTitle;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    window.setTimeout(() => {
      window.print();
    }, 100);
  };

  const handleDuplicate = (rec: ProtocoloEnvioRecord) => {
    onClearEditing();
    setProtocolCode(suggestNextProtocolCode(db.protocolosEnvio));
    setItems(
      rec.items.length > 0
        ? rec.items.map((it) => ({ ...it, id: generateId() }))
        : [createEmptyItem()]
    );
    setObservacoes(rec.observacoes || '');
    setSedeRemetente(rec.sedeRemetente || 'NUCLEO');
    setSedeDestino(rec.sedeDestino || '');
    setCreatedAtISO(new Date().toISOString());
    setCreatedByName(currentUser.username);
    setMotoristaName(rec.motoristaName || '');
    setFormError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onNotify(`Modelo duplicado a partir do protocolo ${rec.protocolCode}.`);
  };

  const filteredProtocols = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    return db.protocolosEnvio
      .filter((p) => {
        if (!q) return true;
        const itemText = (p.items || [])
          .map((i) => `${i.material} ${i.configuracao} ${i.servicoExecutado} ${i.numeroPatrimonio}`)
          .join(' ');
        return [
          p.protocolCode,
          p.sedeRemetente,
          p.sedeDestino,
          p.observacoes,
          p.createdByName,
          p.motoristaName,
          itemText,
          p.createdBy || '',
          p.updatedBy || '',
        ].some((val) => val.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.protocolosEnvio, tableFilter]);

  const pagination = usePagination(filteredProtocols, 'protocoloEnvio', tableFilter);

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Toolbar & Actions (no-print) */}
      <section className="no-print rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-red-700 dark:text-red-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                {editingProtocolo
                  ? `Editando Protocolo Nº ${editingProtocolo.protocolCode}`
                  : 'Protocolo de Movimentação de Equipamentos de TI'}
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-neutral-400 mt-0.5">
              O <strong>Protocolo Nº</strong> segue automaticamente a sequência do último salvo e a
              impressão é enviada diretamente para a impressora padrão instalada no computador.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClearEditing();
                resetDraft();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Novo Protocolo</span>
            </button>

            <button
              type="button"
              onClick={() => triggerPrint(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir 1 via</span>
            </button>

            <button
              type="button"
              onClick={() => triggerPrint(2)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir 2 vias</span>
            </button>

            <button
              type="button"
              onClick={() => triggerPrint(3)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 hover:bg-red-100 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-950 transition-colors whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir 3 vias</span>
            </button>

            <button
              type="button"
              onClick={triggerTestPrint}
              title="Imprime uma folha de teste A4 preenchida com borda tracejada para conferir o ajuste da impressora (não salva nenhum protocolo)"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300 dark:hover:bg-amber-950 transition-colors whitespace-nowrap"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              <span>Testar Impressão</span>
            </button>
          </div>
        </div>
      </section>

      {/* Interactive A4 Protocol Sheet */}
      <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <div className={isTestPrint ? 'print:hidden' : ''}>
          <ProtocolDocument
          protocolCode={protocolCode}
          onChangeProtocolCode={(val) => {
            setFormError('');
            setProtocolCode(val);
          }}
          items={items}
          onUpdateItem={handleUpdateItem}
          onAddItem={handleAddItem}
          onRemoveItem={handleRemoveItem}
          observacoes={observacoes}
          onChangeObservacoes={setObservacoes}
          sedeRemetente={sedeRemetente}
          onChangeSedeRemetente={(val) => {
            setFormError('');
            setSedeRemetente(val);
          }}
          sedeDestino={sedeDestino}
          onChangeSedeDestino={(val) => {
            setFormError('');
            setSedeDestino(val);
          }}
          createdAtISO={createdAtISO}
          onRefreshTimestamp={() => setCreatedAtISO(new Date().toISOString())}
          createdByName={createdByName}
          onRequestLogin={() => setCreatedByName(currentUser.username)}
          motoristaName={motoristaName}
          onChangeMotoristaName={setMotoristaName}
          unitsList={[...UNIDADES_ENTRADA_LIST]}
          copyLabel={
            printCopies >= 2 ? '1ª Via — Remetente (assinada pelo motorista)' : undefined
          }
        />
        </div>

        {isTestPrint && (
          <div className="hidden print:block">
            <ProtocolDocument
              protocolCode="TESTE/A4"
              onChangeProtocolCode={() => {}}
              items={[
                {
                  id: 'test-1',
                  material: 'NOTEBOOK',
                  configuracao: 'Intel Core i5, 16GB RAM, SSD 512GB — teste de quebra de linha na folha A4',
                  servicoExecutado: 'Formatação, atualização e testes gerais',
                  numeroPatrimonio: '000001',
                },
                {
                  id: 'test-2',
                  material: 'MONITOR',
                  configuracao: 'LED 24 polegadas Full HD com fonte e cabo HDMI',
                  servicoExecutado: 'Conferência de ajuste de margens',
                  numeroPatrimonio: '000002',
                },
              ]}
              onUpdateItem={() => {}}
              onAddItem={() => {}}
              onRemoveItem={() => {}}
              observacoes="Folha de TESTE DE IMPRESSÃO para conferência de ajuste A4 (210 × 297 mm). Verifique se o logo no topo, a borda tracejada nos 4 lados e as 3 linhas de assinatura no rodapé saem completos sem cortar."
              onChangeObservacoes={() => {}}
              sedeRemetente="NUCLEO"
              onChangeSedeRemetente={() => {}}
              sedeDestino="PRAIA DE IRACEMA"
              onChangeSedeDestino={() => {}}
              createdAtISO={new Date().toISOString()}
              createdByName={createdByName || currentUser.username}
              onRequestLogin={() => {}}
              motoristaName="Motorista Teste"
              onChangeMotoristaName={() => {}}
              unitsList={[...UNIDADES_ENTRADA_LIST]}
              readOnly
              isTestPrint
              copyLabel="Folha de Teste (não registrada)"
            />
          </div>
        )}

        {printCopies >= 2 && (
          <div className="hidden print:block break-before-page">
            <ProtocolDocument
              protocolCode={protocolCode}
              onChangeProtocolCode={() => {}}
              items={items}
              onUpdateItem={() => {}}
              onAddItem={() => {}}
              onRemoveItem={() => {}}
              observacoes={observacoes}
              onChangeObservacoes={() => {}}
              sedeRemetente={sedeRemetente}
              onChangeSedeRemetente={() => {}}
              sedeDestino={sedeDestino}
              onChangeSedeDestino={() => {}}
              createdAtISO={createdAtISO}
              createdByName={createdByName}
              onRequestLogin={() => {}}
              motoristaName={motoristaName}
              onChangeMotoristaName={() => {}}
              unitsList={[...UNIDADES_ENTRADA_LIST]}
              readOnly
              copyLabel="2ª Via — Destinatário (assinada pelo destinatário)"
            />
          </div>
        )}

        {printCopies === 3 && (
          <div className="hidden print:block break-before-page">
            <ProtocolDocument
              protocolCode={protocolCode}
              onChangeProtocolCode={() => {}}
              items={items}
              onUpdateItem={() => {}}
              onAddItem={() => {}}
              onRemoveItem={() => {}}
              observacoes={observacoes}
              onChangeObservacoes={() => {}}
              sedeRemetente={sedeRemetente}
              onChangeSedeRemetente={() => {}}
              sedeDestino={sedeDestino}
              onChangeSedeDestino={() => {}}
              createdAtISO={createdAtISO}
              createdByName={createdByName}
              onRequestLogin={() => {}}
              motoristaName={motoristaName}
              onChangeMotoristaName={() => {}}
              unitsList={[...UNIDADES_ENTRADA_LIST]}
              readOnly
              copyLabel="3ª Via — Motorista (assinada pelo destinatário)"
            />
          </div>
        )}
      </div>

      {/* Salvar Protocolo ao final da folha (no-print) */}
      <div className="no-print w-full max-w-[210mm] mx-auto space-y-3">
        {formError && (
          <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-slate-600 dark:text-neutral-400">
            {editingProtocolo
              ? `Editando Protocolo Nº ${editingProtocolo.protocolCode}. Clique ao lado para gravar as alterações.`
              : `Ao salvar, o Protocolo Nº ${protocolCode} ficará registrado e avançará automaticamente para a próxima sequência.`}
          </div>
          <div className="flex items-center justify-end gap-2 shrink-0">
            {editingProtocolo && (
              <button
                type="button"
                onClick={() => {
                  onClearEditing();
                  resetDraft();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
              >
                <span>Cancelar Edição</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60 whitespace-nowrap shadow-xs"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? 'Salvando...'
                  : editingProtocolo
                    ? 'Salvar Alterações'
                    : 'Salvar Protocolo'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Saved Protocols List & History (no-print) */}
      <div className="no-print space-y-6">
        <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                Protocolos de Envio Salvos
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                {db.protocolosEnvio.length}{' '}
                {db.protocolosEnvio.length === 1
                  ? 'protocolo salvo no sistema'
                  : 'protocolos salvos no sistema'}
              </p>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={tableFilter}
                onChange={(e) => setTableFilter(e.target.value)}
                placeholder="Buscar protocolo, material, destino..."
                className="w-full sm:w-72 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>

          {filteredProtocols.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
              {db.protocolosEnvio.length === 0
                ? 'Nenhum protocolo de envio salvo ainda. Preencha a folha acima e clique em "Salvar Protocolo".'
                : 'Nenhum protocolo encontrado com este filtro.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                    <th className="py-2 pl-4 pr-1 w-9" aria-label="Visualizar" />
                    <th className="py-2 pl-2 pr-2.5 whitespace-nowrap">Protocolo Nº</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Remetente → Destino</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Itens</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Responsável / Motorista</th>
                    <th className="py-2 px-2.5 whitespace-nowrap">Data / Hora</th>
                    <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                  {pagination.paginatedItems.map((rec) => {
                    const activeItems = (rec.items || []).filter(hasItemContent);
                    const itemsSummary = activeItems
                      .map((it) =>
                        [it.material, it.numeroPatrimonio].filter(Boolean).join(' · ')
                      )
                      .join(', ');
                    const isEditing = editingProtocolo?.id === rec.id;
                    return (
                      <tr
                        key={rec.id}
                        className={`hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors ${
                          isEditing ? 'bg-red-50/70 dark:bg-red-950/25' : ''
                        }`}
                      >
                        <td className="py-1.5 pl-4 pr-1 w-9 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(rec)}
                            title="Visualizar itens do protocolo"
                            aria-label="Visualizar protocolo"
                            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td
                          className="py-1.5 pl-2 pr-2.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap cursor-help"
                          title={[
                            `Protocolo: ${rec.protocolCode}`,
                            `Rota: ${rec.sedeRemetente} → ${rec.sedeDestino}`,
                            `Itens (${activeItems.length}):`,
                            ...activeItems.map((it, idx) =>
                              `  ${idx + 1}. ${[it.material, it.numeroPatrimonio, it.servicoExecutado].filter(Boolean).join(' · ')}`
                            ),
                            rec.observacoes ? `Obs.: ${rec.observacoes}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n')}
                        >
                          {rec.protocolCode}
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <div className="text-slate-900 dark:text-neutral-100 font-medium">
                            {rec.sedeRemetente} → {rec.sedeDestino}
                          </div>
                          {rec.observacoes && (
                            <div
                              className="text-[11px] text-slate-500 dark:text-neutral-400 truncate max-w-[240px]"
                              title={rec.observacoes}
                            >
                              {rec.observacoes}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 max-w-[260px]">
                          <div className="font-semibold text-slate-800 dark:text-neutral-200">
                            {activeItems.length} {activeItems.length === 1 ? 'item' : 'itens'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400 truncate" title={itemsSummary}>
                            {itemsSummary}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <div className="text-slate-800 dark:text-neutral-200">
                            TI: {rec.createdByName || rec.createdBy || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                            Motorista: {rec.motoristaName || '—'}
                          </div>
                        </td>
                        <td className="py-1.5 px-2.5 whitespace-nowrap">
                          <div className="font-mono tabular-nums text-slate-700 dark:text-neutral-300">
                            {formatDateTimeBR(rec.createdAtISO || rec.updatedAt)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                            Editado por {rec.updatedBy || rec.createdBy || '—'}
                          </div>
                        </td>
                        <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectForEdit(rec);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Abrir / Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectForEdit(rec);
                                triggerPrint(3, rec.protocolCode);
                              }}
                              title="Imprimir 3 vias na impressora padrão"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                            >
                              <Printer className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(rec)}
                              title="Criar novo protocolo a partir deste"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            {confirmDeleteId === rec.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteProtocolo(rec.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="rounded-md bg-red-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-800"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rec.id)}
                                title="Excluir protocolo"
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-950"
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
            label="protocolos"
          />
        </section>
      </div>

      <RecordPreviewModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        moduleLabel="Protocolo de Envio"
        title={previewItem?.protocolCode || ''}
        subtitle={
          previewItem ? `${previewItem.sedeRemetente} → ${previewItem.sedeDestino}` : undefined
        }
        fields={
          previewItem
            ? [
                { label: 'Unidade Remetente', value: previewItem.sedeRemetente },
                { label: 'Unidade Destino', value: previewItem.sedeDestino },
                {
                  label: 'Responsável TI',
                  value: previewItem.createdByName || previewItem.createdBy || '—',
                },
                { label: 'Motorista', value: previewItem.motoristaName || '—' },
                {
                  label: 'Data / Hora',
                  value: formatDateTimeBR(previewItem.createdAtISO || previewItem.updatedAt),
                  mono: true,
                },
                {
                  label: 'Última Edição Por',
                  value: previewItem.updatedBy || previewItem.createdBy || '—',
                },
                ...(previewItem.observacoes
                  ? [
                      {
                        label: 'Observações',
                        value: previewItem.observacoes,
                        fullWidth: true,
                      },
                    ]
                  : []),
              ]
            : []
        }
        protocolItems={
          previewItem ? (previewItem.items || []).filter(hasItemContent) : undefined
        }
        extraActions={
          previewItem ? (
            <button
              type="button"
              onClick={() => {
                const target = previewItem;
                setPreviewItem(null);
                onSelectForEdit(target);
                triggerPrint(3, target.protocolCode);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimir 3 vias</span>
            </button>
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
