import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateBR } from '../constants/catalogs';
import { generateId } from '../services/storage';
import {
  buildPimaco6180Pdf,
  EtiquetaItem,
  loadEtiquetasQueue,
  saveEtiquetasQueue,
  SEDE_CORES,
  SEDES_LIST,
} from '../services/pimaco6180';

export interface EtiquetaPrefillData {
  nome: string;
  pat: string;
  cfg: string;
  loc: string;
  data: string;
}

interface EtiquetaPimacoPanelProps {
  isUnlocked: boolean;
  statusText: string;
  prefillData: EtiquetaPrefillData | null;
  onNotify?: (msg: string) => void;
}

const getTodayBR = () => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

export const EtiquetaPimacoPanel: React.FC<EtiquetaPimacoPanelProps> = ({
  isUnlocked,
  statusText,
  prefillData,
  onNotify,
}) => {
  const [items, setItems] = useState<EtiquetaItem[]>(() => loadEtiquetasQueue());
  const [editingIndex, setEditingIndex] = useState<number>(-1);
  const [nome, setNome] = useState('');
  const [pat, setPat] = useState('');
  const [cfg, setCfg] = useState('');
  const [loc, setLoc] = useState('');
  const [sede, setSede] = useState('PA');
  const [data, setData] = useState(getTodayBR);
  const [qtd, setQtd] = useState(1);
  const [inicio, setInicio] = useState(1);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    saveEtiquetasQueue(items);
  }, [items]);

  useEffect(() => {
    return () => {
      if (previewPdfUrl) {
        URL.revokeObjectURL(previewPdfUrl);
      }
    };
  }, [previewPdfUrl]);

  useEffect(() => {
    if (isUnlocked && prefillData && editingIndex < 0) {
      setNome(prefillData.nome || '');
      setPat(prefillData.pat || '');
      setCfg(prefillData.cfg || '');
      setLoc(prefillData.loc || '');
      setData(
        prefillData.data && /^\d{4}-\d{2}-\d{2}$/.test(prefillData.data)
          ? formatDateBR(prefillData.data)
          : prefillData.data || getTodayBR()
      );
      setErrorMsg('');
    }
  }, [isUnlocked, prefillData, editingIndex]);

  const limparCampos = () => {
    setNome('');
    setPat('');
    setCfg('');
    setLoc('');
    setQtd(1);
    setEditingIndex(-1);
    setErrorMsg('');
  };

  const handleAddOrUpdate = () => {
    if (!isUnlocked) return;
    if (!nome.trim()) {
      setErrorMsg('Informe o Nome do computador para gerar a etiqueta.');
      return;
    }

    setErrorMsg('');
    const newItem: EtiquetaItem = {
      id: editingIndex >= 0 && items[editingIndex] ? items[editingIndex].id : generateId(),
      nome: nome.trim(),
      pat: pat.trim(),
      cfg: cfg.trim(),
      loc: loc.trim(),
      sede: sede || 'PA',
      data: data.trim(),
      qtd: Math.max(1, Math.min(300, Number(qtd) || 1)),
    };

    if (editingIndex >= 0) {
      setItems((prev) => prev.map((it, idx) => (idx === editingIndex ? newItem : it)));
      setEditingIndex(-1);
      onNotify?.('Etiqueta atualizada na lista.');
    } else {
      setItems((prev) => [...prev, newItem]);
      onNotify?.('Etiqueta adicionada à lista de impressão.');
    }

    setNome('');
    setPat('');
    setCfg('');
    setLoc('');
    setQtd(1);
  };

  const handleEditItem = (index: number) => {
    const it = items[index];
    if (!it) return;
    setNome(it.nome);
    setPat(it.pat);
    setCfg(it.cfg);
    setLoc(it.loc);
    setSede(it.sede || 'PA');
    setData(it.data || getTodayBR());
    setQtd(it.qtd || 1);
    setEditingIndex(index);
    setErrorMsg('');
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
    if (editingIndex === index) {
      limparCampos();
    }
  };

  const handleDownloadPdf = () => {
    if (!isUnlocked) return;
    if (items.length === 0) {
      setErrorMsg('Adicione ao menos uma etiqueta à lista antes de gerar o PDF.');
      return;
    }
    setErrorMsg('');
    const doc = buildPimaco6180Pdf(items, inicio);
    doc.save('etiquetas_pimaco_6180.pdf');
    onNotify?.('PDF Pimaco 6180 gerado para download.');
  };

  const handlePreviewPdf = () => {
    if (!isUnlocked) return;
    if (items.length === 0) {
      setErrorMsg('Adicione ao menos uma etiqueta à lista antes de visualizar o PDF.');
      return;
    }
    setErrorMsg('');
    const doc = buildPimaco6180Pdf(items, inicio);
    const blob = doc.output('blob');
    const url = URL.createObjectURL(blob);
    setPreviewPdfUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
  };

  const totalLabelsInQueue = useMemo(
    () => items.reduce((sum, it) => sum + Math.max(1, it.qtd), 0),
    [items]
  );

  const sheetCells = useMemo(() => {
    const start = Math.max(1, Math.min(30, Number(inicio) || 1));
    const arr: (string | null)[] = new Array(30).fill(null);
    let cursor = start - 1;
    for (const it of items) {
      const color = SEDE_CORES[it.sede]?.hex || '#0A4FD6';
      for (let q = 0; q < it.qtd && cursor < 30; q += 1) {
        arr[cursor] = color;
        cursor += 1;
      }
    }
    return arr;
  }, [items, inicio]);

  const activeColor = SEDE_CORES[sede]?.hex || '#0A4FD6';

  return (
    <section
      className={`rounded-xl border transition-colors ${
        isUnlocked
          ? 'border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900'
          : 'border-slate-300 bg-slate-200/70 dark:border-neutral-800 dark:bg-neutral-900/50'
      }`}
    >
      <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg shrink-0 ${
              isUnlocked
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                : 'bg-slate-200 text-slate-500 dark:bg-neutral-800 dark:text-neutral-500'
            }`}
          >
            {isUnlocked ? <Tag className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                Gerador de Etiqueta (Pimaco 6180 — Carta 30 unid.)
              </h2>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
                  isUnlocked
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-300 bg-slate-200/80 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                {isUnlocked ? 'Ativo · Status Concluído' : `Bloqueado · ${statusText}`}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              {isUnlocked
                ? 'Preencha ou ajuste as informações precisas do computador (66,7 x 25,4 mm) para gerar a folha de etiquetas em PDF.'
                : 'Este campo só é ativado quando o status do equipamento mudar para Concluído (após salvar a Saída de Material ou selecionar um item já concluído).'}
            </p>
          </div>
        </div>
      </div>

      <fieldset disabled={!isUnlocked} className={!isUnlocked ? 'opacity-60 select-none' : ''}>
        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="etq-nome" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Nome do computador *
                  </label>
                  <input
                    id="etq-nome"
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: LAB01-PC04 ou All in One LG"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15 disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  />
                </div>

                <div>
                  <label htmlFor="etq-pat" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Patrimônio
                  </label>
                  <input
                    id="etq-pat"
                    type="text"
                    value={pat}
                    onChange={(e) => setPat(e.target.value)}
                    placeholder="Ex: PAT-41022"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="etq-cfg" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  Configuração
                </label>
                <input
                  id="etq-cfg"
                  type="text"
                  value={cfg}
                  onChange={(e) => setCfg(e.target.value)}
                  placeholder="Ex: Core i5 · 8GB RAM · SSD 240GB"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                />
              </div>

              <div>
                <label htmlFor="etq-loc" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                  Local (Unidade / Setor)
                </label>
                <input
                  id="etq-loc"
                  type="text"
                  value={loc}
                  onChange={(e) => setLoc(e.target.value)}
                  placeholder="Ex: Unidade Barra - Recepção Principal"
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="etq-sede" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Sede
                  </label>
                  <select
                    id="etq-sede"
                    value={sede}
                    onChange={(e) => setSede(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  >
                    {SEDES_LIST.map((code) => (
                      <option key={code} value={code}>
                        {SEDE_CORES[code].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="etq-data" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Data
                  </label>
                  <input
                    id="etq-data"
                    type="text"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  />
                </div>

                <div>
                  <label htmlFor="etq-qtd" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Quantidade
                  </label>
                  <input
                    id="etq-qtd"
                    type="number"
                    min={1}
                    max={300}
                    value={qtd}
                    onChange={(e) => setQtd(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  />
                </div>

                <div>
                  <label htmlFor="etq-ini" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
                    Posição inicial (1–30)
                  </label>
                  <input
                    id="etq-ini"
                    type="number"
                    min={1}
                    max={30}
                    value={inicio}
                    onChange={(e) =>
                      setInicio(Math.max(1, Math.min(30, Number(e.target.value) || 1)))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-red-700 focus:outline-none disabled:bg-slate-200/70 dark:disabled:bg-neutral-900"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAddOrUpdate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 transition-colors whitespace-nowrap disabled:bg-slate-400 dark:disabled:bg-neutral-700"
                >
                  {editingIndex >= 0 ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Atualizar item</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" />
                      <span>Adicionar à lista</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={limparCampos}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Limpar campos</span>
                </button>
              </div>
            </div>

            <div className="xl:col-span-5 space-y-4">
              <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-neutral-300">Prévia da Etiqueta (66,7 x 25,4 mm)</span>
                  <span className="font-mono text-slate-500 dark:text-neutral-400">Sede {sede}</span>
                </div>

                <div className="flex justify-center">
                  <div
                    className="w-full max-w-[290px] aspect-[66.7/25.4] bg-white p-2.5 flex flex-col justify-between shadow-xs"
                    style={{
                      border: `3px solid ${activeColor}`,
                      borderRadius: '6px',
                    }}
                  >
                    <div className="text-center font-bold text-slate-950 text-sm leading-tight truncate">
                      {nome.trim() || 'NOME DO COMPUTADOR'}
                    </div>
                    <div className="text-[11px] leading-snug text-slate-900 space-y-0.5 overflow-hidden">
                      {pat.trim() && <div className="truncate">Patrimônio: {pat.trim()}</div>}
                      {cfg.trim() && <div className="truncate">Config.: {cfg.trim()}</div>}
                      {loc.trim() && <div className="truncate">Local: {loc.trim()}</div>}
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span>Sede: {sede}</span>
                        <span>Data: {data || getTodayBR()}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-300 dark:border-neutral-800">
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-neutral-400 mb-1.5">
                    <span>Mapa da Folha Carta (Posições 1–30)</span>
                    <span className="font-mono tabular-nums">
                      Início #{inicio} · {totalLabelsInQueue} na fila
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 dark:bg-neutral-900 p-2 rounded border border-slate-300 dark:border-neutral-800">
                    {sheetCells.map((cellColor, idx) => (
                      <div
                        key={idx}
                        className={`h-2.5 rounded-[2px] border flex items-center justify-center text-[7px] font-mono ${
                          cellColor
                            ? ''
                            : idx + 1 === inicio
                              ? 'border-blue-400 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/60'
                              : 'border-slate-200 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800'
                        }`}
                        style={
                          cellColor
                            ? {
                                borderColor: cellColor,
                                backgroundColor: `${cellColor}22`,
                              }
                            : undefined
                        }
                        title={`Posição ${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-300 bg-slate-200/60 dark:border-neutral-800 dark:bg-neutral-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 dark:border-neutral-800 px-4 py-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
                Lista de Etiquetas para Impressão ({items.length}{' '}
                {items.length === 1 ? 'item' : 'itens'} · {totalLabelsInQueue}{' '}
                {totalLabelsInQueue === 1 ? 'etiqueta' : 'etiquetas'})
              </span>
              {items.length > 0 && (
                <div>
                  {confirmClear ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setItems([]);
                          limparCampos();
                          setConfirmClear(false);
                        }}
                        className="rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                      >
                        Confirmar Esvaziar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="rounded border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline"
                    >
                      Esvaziar lista
                    </button>
                  )}
                </div>
              )}
            </div>

            {items.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-neutral-400">
                Nenhuma etiqueta na fila. Preencha os dados acima e clique em &ldquo;Adicionar à
                lista&rdquo;.
              </div>
            ) : (
              <div className="divide-y divide-slate-300/75 dark:divide-neutral-800 bg-slate-100 dark:bg-neutral-900 rounded-b-lg">
                {items.map((it, idx) => (
                  <div
                    key={it.id}
                    className={`flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                      editingIndex === idx ? 'bg-blue-50/50 dark:bg-blue-950/30' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                      <span
                        className="inline-block h-3 w-3 rounded-xs shrink-0"
                        style={{ backgroundColor: SEDE_CORES[it.sede]?.hex || '#0A4FD6' }}
                      />
                      <span className="font-semibold text-slate-900 dark:text-neutral-100">{it.nome}</span>
                      {it.pat && (
                        <>
                          <span className="text-slate-400 dark:text-neutral-500">·</span>
                          <span className="font-mono text-slate-700 dark:text-neutral-300">{it.pat}</span>
                        </>
                      )}
                      <span className="text-slate-400 dark:text-neutral-500">·</span>
                      <span className="text-slate-600 dark:text-neutral-400">Sede {it.sede}</span>
                      <span className="text-slate-400 dark:text-neutral-500">·</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-neutral-100">x{it.qtd}</span>
                      {it.loc && (
                        <>
                          <span className="text-slate-400 dark:text-neutral-500">·</span>
                          <span className="text-slate-500 dark:text-neutral-400 truncate max-w-xs">{it.loc}</span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditItem(idx)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-200/70 px-2 py-1 text-xs text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        aria-label="Remover etiqueta"
                        className="rounded border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800/70 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-300 dark:border-neutral-800 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Dica: ao imprimir, use papel <strong>Carta</strong> e escala <strong>100%</strong>{' '}
              (sem ajustar à página).
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePreviewPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
              >
                <Eye className="h-4 w-4 text-red-700 dark:text-red-400" />
                <span>Visualizar / Imprimir PDF</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 transition-colors whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Salvar PDF (etiquetas.pdf)</span>
              </button>
            </div>
          </div>
        </div>
      </fieldset>

      {previewPdfUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="flex h-[88vh] w-full max-w-4xl flex-col rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-300 dark:border-neutral-800 px-5 py-3.5">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  Etiquetas Pimaco 6180 — Papel Carta (Escala 100%)
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Use o controle de impressão do visualizador ou clique em Baixar PDF.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewPdfUrl}
                  download="etiquetas_pimaco_6180.pdf"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Baixar PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdfUrl(null)}
                  aria-label="Fechar pré-visualização"
                  className="rounded-lg border border-slate-300 bg-slate-200/70 p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewPdfUrl}
              title="Pré-visualização do PDF Pimaco 6180"
              className="flex-1 w-full bg-slate-200 dark:bg-neutral-950"
            />
          </div>
        </div>
      )}
    </section>
  );
};
