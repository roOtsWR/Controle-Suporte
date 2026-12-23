import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Eye,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateBR } from '../constants/catalogs';
import {
  ComputerLookupResult,
  lookupComputerNameByPatrimonio,
} from '../constants/computerCatalog';
import {
  buildPimaco6180Pdf,
  EtiquetaItem,
  loadEtiquetasQueue,
  saveEtiquetasQueue,
  SEDE_CORES,
  SEDES_LIST,
} from '../services/pimaco6180';
import { formatDateTimeBR, generateId } from '../services/storage';
import {
  EntradaMaterial,
  EtiquetaPrintAcao,
  EtiquetaPrintLog,
  EtiquetaPrintMotivo,
} from '../types/inventory';
import { TablePagination, usePagination } from './TablePagination';

export interface EtiquetaPrefillData {
  nome: string;
  pat: string;
  cfg: string;
  loc: string;
  data: string;
}

interface EtiquetaPimacoPanelProps {
  prefillData: EtiquetaPrefillData | null;
  entradas?: EntradaMaterial[];
  etiquetasLog: EtiquetaPrintLog[];
  isMaster?: boolean;
  onLogEtiquetasPrinted?: (
    items: EtiquetaItem[],
    acao: EtiquetaPrintAcao,
    motivo: EtiquetaPrintMotivo
  ) => Promise<void>;
  onDeleteEtiquetaLog?: (id: string) => void;
  onNotify?: (msg: string) => void;
}

const MOTIVO_OPTIONS: EtiquetaPrintMotivo[] = [
  'Primeira impressão',
  'Reimpressão — rasgada/danificada',
  'Reimpressão — troca de local/nome',
  'Outro',
];

const getTodayBR = () => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const normalizeComputerName = (raw: string): string => raw.trim().toLowerCase();
const normalizeConfigCompare = (raw: string): string =>
  raw.trim().replace(/\s+/g, ' ').toLowerCase();

function findLatestEntradaByPat(
  rawPat: string,
  entradas: ReadonlyArray<EntradaMaterial>
): EntradaMaterial | null {
  const key = rawPat.trim().toLowerCase();
  if (!key) return null;
  const matches = entradas
    .filter(
      (e) =>
        e.patrimonio.trim().toLowerCase() === key ||
        (e.numeroSerie || '').trim().toLowerCase() === key
    )
    .sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
    );
  return matches[0] || null;
}

export const EtiquetaPimacoPanel: React.FC<EtiquetaPimacoPanelProps> = ({
  prefillData,
  entradas = [],
  etiquetasLog,
  isMaster = false,
  onLogEtiquetasPrinted,
  onDeleteEtiquetaLog,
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
  const [motivo, setMotivo] = useState<EtiquetaPrintMotivo>('Primeira impressão');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [loggingPrint, setLoggingPrint] = useState(false);

  const [isNomeAuto, setIsNomeAuto] = useState(false);
  const [isCfgAuto, setIsCfgAuto] = useState(false);
  const [isLocAuto, setIsLocAuto] = useState(false);
  const [matchedEntrada, setMatchedEntrada] = useState<EntradaMaterial | null>(null);
  const [matchedCatalog, setMatchedCatalog] = useState<ComputerLookupResult | null>(null);
  const [configAlertOpen, setConfigAlertOpen] = useState(false);
  const [configAlertPendingAdd, setConfigAlertPendingAdd] = useState(false);
  const acknowledgedConfigKeyRef = useRef<string | null>(null);

  const [logSearch, setLogSearch] = useState('');
  const [onlyReprints, setOnlyReprints] = useState(false);
  const [confirmDeleteLogId, setConfirmDeleteLogId] = useState<string | null>(null);

  const lastLoggedHashRef = useRef<string | null>(null);
  const formTopRef = useRef<HTMLDivElement>(null);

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

  // Count total recorded prints per normalized computer name
  const printCountByComputer = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of etiquetasLog) {
      const key = normalizeComputerName(entry.nome);
      if (!key) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [etiquetasLog]);

  const computersWithReprints = useMemo(() => {
    let total = 0;
    for (const count of printCountByComputer.values()) {
      if (count > 1) total += 1;
    }
    return total;
  }, [printCountByComputer]);

  const currentComputerPrintCount = useMemo(() => {
    const key = normalizeComputerName(nome);
    if (!key) return 0;
    return printCountByComputer.get(key) || 0;
  }, [nome, printCountByComputer]);

  const patOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entradas) {
      const comp = e.nomeComputador?.trim();
      const patKey = e.patrimonio.trim();
      if (patKey && !map.has(patKey.toLowerCase())) {
        map.set(patKey.toLowerCase(), `${patKey} — ${comp || e.equipamento}`);
      }
      const snKey = (e.numeroSerie || '').trim();
      if (snKey && !map.has(snKey.toLowerCase())) {
        map.set(snKey.toLowerCase(), `${snKey} — ${comp || e.equipamento} (S/N)`);
      }
    }
    return Array.from(map.entries());
  }, [entradas]);

  const baselineEntradaCfg = useMemo(
    () => (matchedEntrada?.descricao || '').trim(),
    [matchedEntrada]
  );

  const hasConfigChanged = useMemo(() => {
    if (!matchedEntrada || !baselineEntradaCfg) return false;
    return normalizeConfigCompare(cfg) !== normalizeConfigCompare(baselineEntradaCfg);
  }, [matchedEntrada, baselineEntradaCfg, cfg]);

  const getCurrentConfigMismatchKey = (patVal: string, cfgVal: string) =>
    `${patVal.trim().toLowerCase()}||${normalizeConfigCompare(cfgVal)}`;

  useEffect(() => {
    if (prefillData && editingIndex < 0) {
      const nextPat = prefillData.pat || '';
      const entradaMatch = findLatestEntradaByPat(nextPat, entradas);
      const catalogMatch = lookupComputerNameByPatrimonio(nextPat, entradas);
      const nextNome =
        prefillData.nome ||
        entradaMatch?.nomeComputador?.trim() ||
        catalogMatch?.nomeComputador ||
        '';
      const nextCfg = prefillData.cfg || entradaMatch?.descricao?.trim() || '';
      const nextLoc =
        prefillData.loc ||
        (entradaMatch
          ? [entradaMatch.unidade, entradaMatch.setor].filter(Boolean).join(' - ')
          : '');

      setPat(nextPat);
      setNome(nextNome);
      setCfg(nextCfg);
      setLoc(nextLoc);
      setMatchedEntrada(entradaMatch);
      setMatchedCatalog(catalogMatch);
      setIsNomeAuto(Boolean(entradaMatch || catalogMatch));
      setIsCfgAuto(Boolean(entradaMatch?.descricao?.trim()));
      setIsLocAuto(Boolean(entradaMatch));
      acknowledgedConfigKeyRef.current = null;
      setData(
        prefillData.data && /^\d{4}-\d{2}-\d{2}$/.test(prefillData.data)
          ? formatDateBR(prefillData.data)
          : prefillData.data || getTodayBR()
      );
      const prevPrints = printCountByComputer.get(normalizeComputerName(nextNome)) || 0;
      setMotivo(prevPrints > 0 ? 'Reimpressão — rasgada/danificada' : 'Primeira impressão');
      setErrorMsg('');

      if (
        entradaMatch &&
        entradaMatch.descricao.trim() &&
        normalizeConfigCompare(nextCfg) !== normalizeConfigCompare(entradaMatch.descricao)
      ) {
        setConfigAlertPendingAdd(false);
        setConfigAlertOpen(true);
      }
    }
  }, [prefillData, editingIndex, printCountByComputer, entradas]);

  const handlePatChange = (nextPat: string) => {
    setPat(nextPat);
    const entradaMatch = findLatestEntradaByPat(nextPat, entradas);
    const catalogMatch = lookupComputerNameByPatrimonio(nextPat, entradas);

    setMatchedEntrada(entradaMatch);
    setMatchedCatalog(catalogMatch);
    acknowledgedConfigKeyRef.current = null;

    if (entradaMatch) {
      const compName =
        entradaMatch.nomeComputador?.trim() || catalogMatch?.nomeComputador || '';
      const entryCfg = (entradaMatch.descricao || '').trim();
      const entryLoc = [entradaMatch.unidade, entradaMatch.setor]
        .filter(Boolean)
        .join(' - ');

      if (compName && (!nome.trim() || isNomeAuto)) {
        setNome(compName);
        setIsNomeAuto(true);
        const prevPrints = printCountByComputer.get(normalizeComputerName(compName)) || 0;
        if (prevPrints > 0) {
          setMotivo('Reimpressão — rasgada/danificada');
        }
      }
      if (entryCfg && (!cfg.trim() || isCfgAuto)) {
        setCfg(entryCfg);
        setIsCfgAuto(true);
      }
      if (entryLoc && (!loc.trim() || isLocAuto)) {
        setLoc(entryLoc);
        setIsLocAuto(true);
      }
    } else if (catalogMatch) {
      if (!nome.trim() || isNomeAuto) {
        setNome(catalogMatch.nomeComputador);
        setIsNomeAuto(true);
        const prevPrints =
          printCountByComputer.get(normalizeComputerName(catalogMatch.nomeComputador)) || 0;
        if (prevPrints > 0) {
          setMotivo('Reimpressão — rasgada/danificada');
        }
      }
      if (isCfgAuto) {
        setCfg('');
        setIsCfgAuto(false);
      }
      if (isLocAuto) {
        setLoc('');
        setIsLocAuto(false);
      }
    } else {
      if (isNomeAuto) {
        setNome('');
        setIsNomeAuto(false);
      }
      if (isCfgAuto) {
        setCfg('');
        setIsCfgAuto(false);
      }
      if (isLocAuto) {
        setLoc('');
        setIsLocAuto(false);
      }
    }
  };

  const handleCfgBlur = () => {
    if (!hasConfigChanged) return;
    const key = getCurrentConfigMismatchKey(pat, cfg);
    if (acknowledgedConfigKeyRef.current === key) return;
    setConfigAlertPendingAdd(false);
    setConfigAlertOpen(true);
  };

  const limparCampos = () => {
    setNome('');
    setPat('');
    setCfg('');
    setLoc('');
    setQtd(1);
    setMotivo('Primeira impressão');
    setEditingIndex(-1);
    setIsNomeAuto(false);
    setIsCfgAuto(false);
    setIsLocAuto(false);
    setMatchedEntrada(null);
    setMatchedCatalog(null);
    setConfigAlertOpen(false);
    setConfigAlertPendingAdd(false);
    acknowledgedConfigKeyRef.current = null;
    setErrorMsg('');
  };

  const commitAddOrUpdate = () => {
    setErrorMsg('');
    const newItem: EtiquetaItem = {
      id: editingIndex >= 0 && items[editingIndex] ? items[editingIndex].id : generateId(),
      nome: nome.trim().slice(0, 120),
      pat: pat.trim().slice(0, 100),
      cfg: cfg.trim().slice(0, 500),
      loc: loc.trim().slice(0, 200),
      sede: (sede || 'PA').slice(0, 16),
      data: data.trim().slice(0, 32),
      qtd: Math.max(1, Math.min(300, Math.floor(Number(qtd) || 1))),
    };

    if (editingIndex >= 0) {
      setItems((prev) => prev.map((it, idx) => (idx === editingIndex ? newItem : it)));
      setEditingIndex(-1);
      onNotify?.('Etiqueta atualizada na lista.');
    } else {
      setItems((prev) => [...prev, newItem]);
      onNotify?.('Etiqueta adicionada à lista de impressão.');
    }

    lastLoggedHashRef.current = null;
    setNome('');
    setPat('');
    setCfg('');
    setLoc('');
    setQtd(1);
    setIsNomeAuto(false);
    setIsCfgAuto(false);
    setIsLocAuto(false);
    setMatchedEntrada(null);
    setMatchedCatalog(null);
    acknowledgedConfigKeyRef.current = null;
  };

  const handleAddOrUpdate = () => {
    if (!nome.trim()) {
      setErrorMsg('Informe o Nome do computador para gerar a etiqueta.');
      return;
    }

    if (hasConfigChanged) {
      const key = getCurrentConfigMismatchKey(pat, cfg);
      if (acknowledgedConfigKeyRef.current !== key) {
        setConfigAlertPendingAdd(true);
        setConfigAlertOpen(true);
        return;
      }
    }

    commitAddOrUpdate();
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
    setIsNomeAuto(false);
    setIsCfgAuto(false);
    setIsLocAuto(false);
    const entradaMatch = findLatestEntradaByPat(it.pat, entradas);
    setMatchedEntrada(entradaMatch);
    setMatchedCatalog(lookupComputerNameByPatrimonio(it.pat, entradas));
    acknowledgedConfigKeyRef.current = null;
    setEditingIndex(index);
    setErrorMsg('');
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
    lastLoggedHashRef.current = null;
    if (editingIndex === index) {
      limparCampos();
    }
  };

  const registerPrintIfNeeded = async (acao: EtiquetaPrintAcao) => {
    if (!onLogEtiquetasPrinted || items.length === 0) return;
    const queueHash = JSON.stringify({
      items: items.map((i) => ({
        nome: i.nome,
        pat: i.pat,
        cfg: i.cfg,
        loc: i.loc,
        sede: i.sede,
        data: i.data,
        qtd: i.qtd,
      })),
      inicio,
      motivo,
    });
    if (lastLoggedHashRef.current === queueHash) return;

    setLoggingPrint(true);
    try {
      await onLogEtiquetasPrinted(items, acao, motivo);
      lastLoggedHashRef.current = queueHash;
    } catch (err) {
      console.error('Erro ao registrar impressão de etiqueta:', err);
      onNotify?.('PDF gerado, mas não foi possível salvar o registro de impressão.');
    } finally {
      setLoggingPrint(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (items.length === 0) {
      setErrorMsg('Adicione ao menos uma etiqueta à lista antes de gerar o PDF.');
      return;
    }
    setErrorMsg('');
    const doc = buildPimaco6180Pdf(items, inicio);
    doc.save('etiquetas_pimaco_6180.pdf');
    await registerPrintIfNeeded('pdf_baixado');
    onNotify?.('PDF Pimaco 6180 gerado e registrado no controle de etiquetas.');
  };

  const handlePreviewPdf = async () => {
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
    await registerPrintIfNeeded('pdf_visualizado');
    onNotify?.('Prévia gerada e registrada no controle de etiquetas.');
  };

  const handleReprintFromLog = (entry: EtiquetaPrintLog) => {
    setEditingIndex(-1);
    const entradaMatch = findLatestEntradaByPat(entry.pat || '', entradas);
    setNome(entry.nome);
    setPat(entry.pat || '');
    setCfg(entry.cfg || '');
    setLoc(entry.loc || '');
    setSede(entry.sede || 'PA');
    setData(getTodayBR());
    setQtd(1);
    setMotivo('Reimpressão — rasgada/danificada');
    setIsNomeAuto(false);
    setIsCfgAuto(false);
    setIsLocAuto(false);
    setMatchedEntrada(entradaMatch);
    setMatchedCatalog(lookupComputerNameByPatrimonio(entry.pat || '', entradas));
    acknowledgedConfigKeyRef.current = null;
    lastLoggedHashRef.current = null;
    setErrorMsg('');
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    onNotify?.(`Dados de ${entry.nome} carregados para reimpressão.`);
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

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return etiquetasLog
      .filter((entry) => {
        if (onlyReprints) {
          const count = printCountByComputer.get(normalizeComputerName(entry.nome)) || 0;
          if (count <= 1) return false;
        }
        if (!q) return true;
        return [
          entry.nome,
          entry.pat,
          entry.cfg,
          entry.loc,
          entry.sede,
          entry.motivo,
          entry.printedBy || '',
        ].some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.printedAt).getTime() - new Date(a.printedAt).getTime());
  }, [etiquetasLog, logSearch, onlyReprints, printCountByComputer]);

  const logPagination = usePagination(
    filteredLogs,
    'etiquetasLog',
    `${logSearch}|${onlyReprints}`
  );

  const activeColor = SEDE_CORES[sede]?.hex || '#0A4FD6';

  const getMotivoBadgeClass = (m: EtiquetaPrintMotivo) => {
    if (m === 'Reimpressão — rasgada/danificada') {
      return 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300';
    }
    if (m === 'Reimpressão — troca de local/nome') {
      return 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300';
    }
    if (m === 'Primeira impressão') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300';
    }
    return 'border-slate-300 bg-slate-200/70 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300';
  };

  return (
    <div className="space-y-6">
      <section
        ref={formTopRef}
        className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900"
      >
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 shrink-0">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                  Gerador de Etiqueta (Pimaco 6180 — Carta 30 unid.)
                </h2>
                <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 whitespace-nowrap">
                  Livre para impressão e reimpressão
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                Gere ou refaça etiquetas (66,7 x 25,4 mm) a qualquer momento. Toda impressão é
                registrada automaticamente abaixo com o nome do computador.
              </p>
            </div>
          </div>
        </div>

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
                  <label
                    htmlFor="etq-pat"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Patrimônio ou Nº Série (busca automática)
                  </label>
                  <input
                    id="etq-pat"
                    type="text"
                    list="etq-patrimonios-list"
                    maxLength={100}
                    value={pat}
                    onChange={(e) => handlePatChange(e.target.value)}
                    placeholder="Ex: 4750, PAT-41022 ou S/N"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15"
                  />
                  <datalist id="etq-patrimonios-list">
                    {patOptions.map(([key, label]) => (
                      <option key={key} value={label.split(' — ')[0]}>
                        {label}
                      </option>
                    ))}
                  </datalist>
                  {matchedEntrada ? (
                    <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Encontrado na Entrada{' '}
                      <span className="font-mono">{matchedEntrada.protocoloEntrada}</span> — dados
                      preenchidos.
                    </p>
                  ) : matchedCatalog ? (
                    <p className="mt-1 text-[11px] text-blue-700 dark:text-blue-400">
                      Encontrado na base registrada — informe a configuração manualmente.
                    </p>
                  ) : pat.trim().length > 0 ? (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-neutral-400">
                      Sem cadastro encontrado — preencha nome e configuração manualmente.
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="etq-nome"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Nome do computador *
                  </label>
                  <input
                    id="etq-nome"
                    type="text"
                    maxLength={120}
                    value={nome}
                    onChange={(e) => {
                      setIsNomeAuto(false);
                      setNome(e.target.value);
                    }}
                    placeholder="Ex: LAB01-PC04 ou All in One LG"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15"
                  />
                  {matchedCatalog && matchedCatalog.alternativas.length > 1 && (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-[10px] text-slate-500 dark:text-neutral-400">
                        Opções:
                      </span>
                      {matchedCatalog.alternativas.map((alt) => (
                        <button
                          key={alt}
                          type="button"
                          onClick={() => {
                            setNome(alt);
                            setIsNomeAuto(true);
                          }}
                          className="rounded border border-slate-300 bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                        >
                          {alt}
                        </button>
                      ))}
                    </div>
                  )}
                  {currentComputerPrintCount > 0 && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      <span>
                        Já possui {currentComputerPrintCount}{' '}
                        {currentComputerPrintCount === 1
                          ? 'impressão registrada'
                          : 'impressões registradas'}
                        .
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="etq-cfg"
                  className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                >
                  Configuração
                </label>
                <input
                  id="etq-cfg"
                  type="text"
                  maxLength={500}
                  value={cfg}
                  onChange={(e) => {
                    setIsCfgAuto(false);
                    setCfg(e.target.value);
                  }}
                  onBlur={handleCfgBlur}
                  placeholder="Ex: Core i5 · 8GB RAM · SSD 240GB"
                  className={`w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:outline-none ${
                    hasConfigChanged
                      ? 'border-amber-400 bg-amber-50/70 focus:border-amber-600 dark:border-amber-600 dark:bg-amber-950/30'
                      : 'border-slate-300 bg-slate-50 focus:border-salta-700 dark:border-neutral-700 dark:bg-neutral-950'
                  }`}
                />
                {hasConfigChanged && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                    <span className="flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>Configuração mudou, precisa alterar no inventário.</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCfg(baselineEntradaCfg);
                        setIsCfgAuto(true);
                        acknowledgedConfigKeyRef.current = null;
                      }}
                      className="font-semibold underline hover:text-amber-950 dark:hover:text-amber-100"
                    >
                      Restaurar da entrada
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="etq-loc"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Local (Unidade / Setor)
                  </label>
                  <input
                    id="etq-loc"
                    type="text"
                    maxLength={200}
                    value={loc}
                    onChange={(e) => {
                      setIsLocAuto(false);
                      setLoc(e.target.value);
                    }}
                    placeholder="Ex: Unidade Barra - Recepção Principal"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="etq-motivo"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Motivo da impressão (para registro)
                  </label>
                  <select
                    id="etq-motivo"
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value as EtiquetaPrintMotivo)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-salta-700 focus:outline-none"
                  >
                    {MOTIVO_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="etq-sede"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Sede
                  </label>
                  <select
                    id="etq-sede"
                    value={sede}
                    onChange={(e) => setSede(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-salta-700 focus:outline-none"
                  >
                    {SEDES_LIST.map((code) => (
                      <option key={code} value={code}>
                        {SEDE_CORES[code].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="etq-data"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Data
                  </label>
                  <input
                    id="etq-data"
                    type="text"
                    maxLength={32}
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="etq-qtd"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
                    Quantidade
                  </label>
                  <input
                    id="etq-qtd"
                    type="number"
                    min={1}
                    max={300}
                    value={qtd}
                    onChange={(e) => setQtd(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-salta-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="etq-ini"
                    className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                  >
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
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 focus:border-salta-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAddOrUpdate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-4 py-2 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap"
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
                  <span className="font-medium text-slate-700 dark:text-neutral-300">
                    Prévia da Etiqueta (66,7 x 25,4 mm)
                  </span>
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
                          lastLoggedHashRef.current = null;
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
                      className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline"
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
                      <span className="font-semibold text-slate-900 dark:text-neutral-100">
                        {it.nome}
                      </span>
                      {it.pat && (
                        <>
                          <span className="text-slate-400 dark:text-neutral-500">·</span>
                          <span className="font-mono text-slate-700 dark:text-neutral-300">
                            {it.pat}
                          </span>
                        </>
                      )}
                      <span className="text-slate-400 dark:text-neutral-500">·</span>
                      <span className="text-slate-600 dark:text-neutral-400">Sede {it.sede}</span>
                      <span className="text-slate-400 dark:text-neutral-500">·</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-neutral-100">
                        x{it.qtd}
                      </span>
                      {it.loc && (
                        <>
                          <span className="text-slate-400 dark:text-neutral-500">·</span>
                          <span className="text-slate-500 dark:text-neutral-400 truncate max-w-xs">
                            {it.loc}
                          </span>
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
              (sem ajustar à página). Cada geração registra os nomes dos computadores no histórico.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loggingPrint}
                onClick={() => void handlePreviewPdf()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Eye className="h-4 w-4 text-salta-700 dark:text-salta-400" />
                <span>Visualizar / Imprimir PDF</span>
              </button>
              <button
                type="button"
                disabled={loggingPrint}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-4 py-2 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>Salvar PDF (etiquetas.pdf)</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                Registro de Etiquetas Impressas ({filteredLogs.length})
              </h3>
              {computersWithReprints > 0 && (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle className="h-3 w-3" />
                  <span>
                    {computersWithReprints}{' '}
                    {computersWithReprints === 1
                      ? 'computador com reimpressão'
                      : 'computadores com reimpressão'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Controle de todas as etiquetas geradas por nome do computador para identificar
              reposições e etiquetas danificadas nas unidades.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnlyReprints((prev) => !prev)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                onlyReprints
                  ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/70 dark:text-amber-200'
                  : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-200/70 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              Apenas reimpressões
            </button>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Buscar computador, pat., local..."
                className="w-56 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-neutral-400">
            {onlyReprints
              ? 'Nenhum computador com mais de uma impressão registrada.'
              : 'Nenhuma impressão de etiqueta registrada ainda.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-2 pl-4 pr-2.5 whitespace-nowrap">Data / Hora</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Computador</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Patrimônio</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Sede / Local</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Qtd</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Motivo</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Impresso por</th>
                  <th className="py-2 pl-2.5 pr-4 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-xs leading-tight">
                {logPagination.paginatedItems.map((entry) => {
                  const totalForComputer =
                    printCountByComputer.get(normalizeComputerName(entry.nome)) || 1;
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60"
                    >
                      <td className="py-1.5 pl-4 pr-2.5 font-mono tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                        {formatDateTimeBR(entry.printedAt)}
                      </td>
                      <td className="py-1.5 px-2.5 max-w-[220px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="font-semibold text-slate-900 dark:text-neutral-100 truncate"
                            title={[
                              `Computador: ${entry.nome}`,
                              entry.pat ? `Patrimônio: ${entry.pat}` : '',
                              entry.cfg ? `Config.: ${entry.cfg}` : '',
                              entry.loc ? `Local: ${entry.loc}` : '',
                            ]
                              .filter(Boolean)
                              .join('\n')}
                          >
                            {entry.nome}
                          </span>
                          {totalForComputer > 1 && (
                            <span
                              title={`Este computador possui ${totalForComputer} impressões registradas`}
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                totalForComputer >= 3
                                  ? 'bg-salta-100 text-salta-800 dark:bg-salta-950/70 dark:text-salta-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                              }`}
                            >
                              {totalForComputer}x
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 font-mono tabular-nums text-slate-700 dark:text-neutral-300 whitespace-nowrap">
                        {entry.pat || '—'}
                      </td>
                      <td className="py-1.5 px-2.5 max-w-[220px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{
                              backgroundColor: SEDE_CORES[entry.sede]?.hex || '#0A4FD6',
                            }}
                          />
                          <span className="font-medium text-slate-800 dark:text-neutral-200 shrink-0">
                            {entry.sede}
                          </span>
                          {entry.loc && (
                            <span
                              className="text-slate-500 dark:text-neutral-400 truncate"
                              title={entry.loc}
                            >
                              · {entry.loc}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 font-mono font-semibold tabular-nums text-slate-800 dark:text-neutral-200 whitespace-nowrap">
                        x{entry.qtd}
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${getMotivoBadgeClass(entry.motivo)}`}
                        >
                          {entry.motivo}
                        </span>
                      </td>
                      <td className="py-1.5 px-2.5 max-w-[150px] truncate text-slate-700 dark:text-neutral-300" title={entry.printedBy || ''}>
                        {entry.printedBy || '—'}
                      </td>
                      <td className="py-1.5 pl-2.5 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleReprintFromLog(entry)}
                            title="Carregar dados para refazer etiqueta"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Refazer</span>
                          </button>
                          {isMaster && onDeleteEtiquetaLog && (
                            confirmDeleteLogId === entry.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteEtiquetaLog(entry.id);
                                  setConfirmDeleteLogId(null);
                                }}
                                className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteLogId(entry.id)}
                                aria-label="Excluir registro de etiqueta"
                                title="Excluir registro (Master)"
                                className="rounded-md border border-slate-300 bg-slate-200/70 p-1 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )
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
          totalItems={logPagination.totalItems}
          startIndex={logPagination.startIndex}
          endIndex={logPagination.endIndex}
          currentPage={logPagination.currentPage}
          totalPages={logPagination.totalPages}
          pageSize={logPagination.pageSize}
          onChangePage={logPagination.setCurrentPage}
          onChangePageSize={logPagination.setPageSize}
          label="impressões"
        />
      </section>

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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-salta-800"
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

      {configAlertOpen && matchedEntrada && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="etq-cfg-alert-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-amber-300 bg-slate-50 shadow-2xl overflow-hidden dark:border-amber-700 dark:bg-neutral-900">
            <div className="flex items-start gap-3 border-b border-amber-200 bg-amber-50 px-5 py-4 dark:border-amber-800/70 dark:bg-amber-950/50">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/70 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="etq-cfg-alert-title"
                  className="font-display text-base font-semibold text-amber-950 dark:text-amber-100"
                >
                  Configuração mudou, precisa alterar no inventário
                </h3>
                <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                  Patrimônio <span className="font-mono font-semibold">{matchedEntrada.patrimonio}</span>
                  {nome.trim() ? ` · ${nome.trim()}` : ''} (Entrada{' '}
                  <span className="font-mono">{matchedEntrada.protocoloEntrada}</span>)
                </p>
              </div>
            </div>

            <div className="space-y-3 p-5 text-xs">
              <div className="rounded-lg border border-slate-300 bg-slate-100 p-3 dark:border-neutral-700 dark:bg-neutral-950">
                <div className="font-semibold uppercase tracking-wide text-[10px] text-slate-500 dark:text-neutral-400">
                  Configuração registrada na entrada
                </div>
                <p className="mt-1 text-slate-800 dark:text-neutral-200 break-words">
                  {baselineEntradaCfg || '—'}
                </p>
              </div>

              <div className="rounded-lg border border-amber-300 bg-amber-50/70 p-3 dark:border-amber-700/80 dark:bg-amber-950/30">
                <div className="font-semibold uppercase tracking-wide text-[10px] text-amber-800 dark:text-amber-300">
                  Nova configuração na etiqueta
                </div>
                <p className="mt-1 font-medium text-amber-950 dark:text-amber-100 break-words">
                  {cfg.trim() || '—'}
                </p>
              </div>

              <p className="text-slate-600 dark:text-neutral-400 leading-relaxed">
                Caso tenha havido troca de peça na manutenção (ex.: HD, SSD ou memória), atualize o
                cadastro no inventário para manter os dados de entrada e saída iguais.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-100 px-5 py-3.5 dark:border-neutral-800 dark:bg-neutral-950/60">
              <button
                type="button"
                onClick={() => {
                  setCfg(baselineEntradaCfg);
                  setIsCfgAuto(true);
                  acknowledgedConfigKeyRef.current = null;
                  setConfigAlertPendingAdd(false);
                  setConfigAlertOpen(false);
                }}
                className="rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
              >
                Voltar configuração da entrada
              </button>
              <button
                type="button"
                onClick={() => {
                  acknowledgedConfigKeyRef.current = getCurrentConfigMismatchKey(pat, cfg);
                  const shouldAdd = configAlertPendingAdd;
                  setConfigAlertPendingAdd(false);
                  setConfigAlertOpen(false);
                  if (shouldAdd) {
                    commitAddOrUpdate();
                  }
                }}
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 transition-colors"
              >
                {configAlertPendingAdd
                  ? 'Entendi, adicionar mesmo assim'
                  : 'Entendi, vou alterar no inventário'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
