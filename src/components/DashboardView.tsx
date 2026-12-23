import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpFromLine,
  Clock,
  FileText,
  Package,
  Pencil,
  Search,
  Undo2,
  Wrench,
} from 'lucide-react';
import {
  formatCurrencyBRL,
  formatDateBR,
  formatPendingDuration,
  formatRecordIdentifier,
  getDateOnlyStartMs,
  getDaysElapsed,
  getEntradaDateISO,
  getEntradaStartMs,
  identifiersMatch,
  MESES_LIST,
  parseCurrencyValue,
  STATUS_LABELS,
} from '../constants/catalogs';
import { getEntradaStatus } from '../services/storage';
import { AppDatabase, AppSection, EntradaMaterial, EquipmentStatus } from '../types/inventory';
import { StatusBadge } from './StatusBadge';
import { TablePagination, usePagination } from './TablePagination';

interface DashboardViewProps {
  db: AppDatabase;
  onNavigate: (section: AppSection) => void;
  onEditEntrada: (entrada: EntradaMaterial) => void;
  onSendToAssistencia: (patrimonio: string) => void;
  onSendToSaida: (patrimonio: string) => void;
}

type AttentionScope = 'all' | 'pendente' | 'assistencia';
type BottomTab = 'equipamentos' | 'frequentes' | 'produtividade';

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  onNavigate,
  onEditEntrada,
  onSendToAssistencia,
  onSendToSaida,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [attentionScope, setAttentionScope] = useState<AttentionScope>('all');
  const [expandAttention, setExpandAttention] = useState(false);
  const [bottomTab, setBottomTab] = useState<BottomTab>('equipamentos');
  const [quickFilter, setQuickFilter] = useState('');
  const [unidadeFilter, setUnidadeFilter] = useState('all');

  const nowMs = Date.now();

  const entriesWithStatus = useMemo(() => {
    return db.entradas
      .map((entrada) => ({
        entrada,
        status: getEntradaStatus(entrada, db),
      }))
      .sort(
        (a, b) =>
          new Date(b.entrada.updatedAt).getTime() - new Date(a.entrada.updatedAt).getTime()
      );
  }, [db]);

  const counts = useMemo(() => {
    let pendente = 0;
    let assistencia = 0;
    let concluido = 0;
    for (const item of entriesWithStatus) {
      if (item.status === 'pendente') pendente += 1;
      else if (item.status === 'assistencia') assistencia += 1;
      else concluido += 1;
    }
    return {
      total: entriesWithStatus.length,
      pendente,
      assistencia,
      concluido,
    };
  }, [entriesWithStatus]);

  const openItemsSorted = useMemo(() => {
    return entriesWithStatus
      .filter((item) => item.status === 'pendente' || item.status === 'assistencia')
      .map((item) => {
        const entradaDateISO = getEntradaDateISO(item.entrada);
        const entradaStartMs = getEntradaStartMs(item.entrada, nowMs);
        const elapsedMs = Math.max(0, nowMs - entradaStartMs);
        const daysOpen = getDaysElapsed(elapsedMs);

        let assistRecord = undefined;
        let envioDateISO = '';
        let assistElapsedMs = 0;
        let assistDays = 0;

        if (item.status === 'assistencia') {
          const entradaCreatedMs = new Date(item.entrada.createdAt).getTime();
          const candidates = db.assistencias
            .filter((a) => identifiersMatch(a, item.entrada))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          assistRecord =
            candidates.find((a) => new Date(a.createdAt).getTime() >= entradaCreatedMs) ??
            candidates[0];
          if (assistRecord?.dataEnvio) {
            envioDateISO = assistRecord.dataEnvio;
            const envioMs = getDateOnlyStartMs(assistRecord.dataEnvio, entradaStartMs);
            assistElapsedMs = Math.max(0, nowMs - envioMs);
            assistDays = getDaysElapsed(assistElapsedMs);
          }
        }

        return {
          ...item,
          entradaDateISO,
          entradaStartMs,
          elapsedMs,
          daysOpen,
          envioDateISO,
          assistElapsedMs,
          assistDays,
          assistenciaTecnica: assistRecord?.assistenciaTecnica || '',
        };
      })
      .sort((a, b) => b.elapsedMs - a.elapsedMs);
  }, [entriesWithStatus, db.assistencias, nowMs]);

  const longestSuporte = useMemo(
    () => openItemsSorted.find((i) => i.status === 'pendente') ?? null,
    [openItemsSorted]
  );

  const longestAssistencia = useMemo(
    () => openItemsSorted.find((i) => i.status === 'assistencia') ?? null,
    [openItemsSorted]
  );

  const filteredAttention = useMemo(() => {
    const base =
      attentionScope === 'all'
        ? openItemsSorted
        : openItemsSorted.filter((i) => i.status === attentionScope);
    return base.slice(0, 10);
  }, [openItemsSorted, attentionScope]);

  const visibleAttention = expandAttention
    ? filteredAttention
    : filteredAttention.slice(0, 5);

  const longestOpenDays = openItemsSorted[0]?.daysOpen ?? 0;

  const assistenciaStats = useMemo(() => {
    const naAutorizada = db.assistencias.filter(
      (a) => a.situacaoServico === 'Na autorizada'
    ).length;
    const valorTotal = db.assistencias.reduce(
      (sum, a) => sum + parseCurrencyValue(a.valorServico),
      0
    );
    return { naAutorizada, valorTotal };
  }, [db.assistencias]);

  const orcamentosStats = useMemo(() => {
    let totalValor = 0;
    let valorAprovado = 0;
    let aguardandoEnvio = 0;
    let aguardandoRegional = 0;
    let liberarFornecedor = 0;
    let autorizados = 0;

    for (const orc of db.orcamentos) {
      const val = parseCurrencyValue(orc.valor);
      totalValor += val;
      if (orc.autorizadoFornecedor) {
        autorizados += 1;
        valorAprovado += val;
      } else if (orc.autorizadoRegional) {
        liberarFornecedor += 1;
      } else if (orc.enviadoEmail) {
        aguardandoRegional += 1;
      } else {
        aguardandoEnvio += 1;
      }
    }
    return {
      total: db.orcamentos.length,
      totalValor,
      valorAprovado,
      aguardandoEnvio,
      aguardandoRegional,
      liberarFornecedor,
      autorizados,
    };
  }, [db.orcamentos]);

  const volumeByUnidade = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of db.entradas) {
      const u = e.unidade.trim() || 'Sem unidade';
      map.set(u, (map.get(u) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
      .slice(0, 5);
  }, [db.entradas]);

  const maxUnidadeVolume = Math.max(1, volumeByUnidade[0]?.[1] ?? 1);

  const unidades = useMemo(() => {
    const set = new Set<string>();
    for (const e of db.entradas) {
      if (e.unidade.trim()) set.add(e.unidade.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [db.entradas]);

  const topEquipamentos = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of db.entradas) {
      const nome = e.equipamento.trim() || 'Não informado';
      map.set(nome, (map.get(nome) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [db.entradas]);

  const devolucoesStats = useMemo(() => {
    const byMaterial = new Map<string, number>();
    const unidadesSet = new Set<string>();

    for (const d of db.devolucoes) {
      const equip = d.equipamento.trim() || 'Não informado';
      byMaterial.set(equip, (byMaterial.get(equip) ?? 0) + 1);
      if (d.unidade.trim()) unidadesSet.add(d.unidade.trim());
    }

    const topMateriais = Array.from(byMaterial.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
      .slice(0, 6);

    return {
      total: db.devolucoes.length,
      unidadesCount: unidadesSet.size,
      topMateriais,
    };
  }, [db.devolucoes]);

  const userContributionRanking = useMemo(() => {
    const map = new Map<
      string,
      { username: string; criados: number; editados: number; total: number }
    >();

    const ensureBucket = (rawName?: string) => {
      const name = (rawName || '').trim();
      if (!name || name === 'Sistema') return null;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { username: name, criados: 0, editados: 0, total: 0 });
      }
      return map.get(key)!;
    };

    for (const u of db.users) {
      ensureBucket(u.username);
    }

    if (db.historico.length > 0) {
      for (const h of db.historico) {
        if (h.action === 'excluido') continue;
        const bucket = ensureBucket(h.performedBy);
        if (!bucket) continue;
        if (h.action === 'criado') {
          bucket.criados += 1;
          bucket.total += 1;
        } else if (h.action === 'editado') {
          bucket.editados += 1;
          bucket.total += 1;
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.total - a.total ||
        b.criados - a.criados ||
        a.username.localeCompare(b.username, 'pt-BR')
    );
  }, [db]);

  const maxUserContribution = Math.max(1, userContributionRanking[0]?.total ?? 1);

  const filteredQueue = useMemo(() => {
    const q = quickFilter.trim().toLowerCase();
    return entriesWithStatus.filter(({ entrada, status }) => {
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (unidadeFilter !== 'all' && entrada.unidade.trim() !== unidadeFilter) return false;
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
        entrada.acompanhaDescricao,
        entrada.createdBy || '',
        entrada.updatedBy || '',
        STATUS_LABELS[status],
      ];
      return fields.some((f) => f.toLowerCase().includes(q));
    });
  }, [entriesWithStatus, statusFilter, unidadeFilter, quickFilter]);

  const queuePagination = usePagination(
    filteredQueue,
    'dashboard_equipamentos',
    `${statusFilter}::${unidadeFilter}::${quickFilter}`
  );

  const pct = (value: number) =>
    counts.total > 0 ? Math.round((value / counts.total) * 100) : 0;

  const monthLabel = (mes: string) => {
    const found = MESES_LIST.find((m) => m.value === mes);
    return found ? found.label.split(' - ')[1] : mes;
  };

  const handleKpiSelect = (next: 'all' | EquipmentStatus) => {
    setStatusFilter(statusFilter === next ? 'all' : next);
    setBottomTab('equipamentos');
  };

  const isEmpty =
    db.entradas.length === 0 &&
    db.orcamentos.length === 0 &&
    db.devolucoes.length === 0 &&
    db.protocolosEnvio.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-6">
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: 'Entradas', sub: 'Sem registros', accent: 'text-slate-900 dark:text-neutral-100' },
            { label: 'Pendentes', sub: 'Aguardando ação', accent: 'text-amber-700 dark:text-amber-400' },
            { label: 'Em Assistência', sub: 'Na autorizada', accent: 'text-blue-700 dark:text-blue-400' },
            { label: 'Concluídos', sub: 'Saída finalizada', accent: 'text-emerald-700 dark:text-emerald-400' },
            { label: 'Devoluções', sub: 'Unidades', accent: 'text-slate-900 dark:text-neutral-100' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 px-5 py-4"
            >
              <p className={`text-xs font-medium ${kpi.accent}`}>{kpi.label}</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                0
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">{kpi.sub}</p>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 p-8 sm:p-10">
          <div className="max-w-xl mx-auto text-center space-y-5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-neutral-100">
              Comece registrando a primeira movimentação
            </h2>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('entrada')}
                className="inline-flex items-center gap-2 rounded-lg bg-salta-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap"
              >
                <Package className="h-3.5 w-3.5" />
                <span>Nova Entrada</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('devolucao')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Devolução</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('protocoloEnvio')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Protocolo de Envio</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Executive Summary Header */}
      <div className="space-y-0.5">
        <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
          Colégio Antares · {unidades.length}{' '}
          {unidades.length === 1 ? 'unidade ativa' : 'unidades ativas'}
          {db.protocolosEnvio.length > 0 && (
            <>
              {' '}
              · {db.protocolosEnvio.length}{' '}
              {db.protocolosEnvio.length === 1 ? 'protocolo emitido' : 'protocolos emitidos'}
            </>
          )}
        </p>
      </div>

      {/* Block 1: 5 Clean Executive KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => handleKpiSelect('all')}
          className={`text-left rounded-xl border px-5 py-4 transition-colors ${
            statusFilter === 'all'
              ? 'border-salta-700 bg-white dark:border-salta-600 dark:bg-neutral-900'
              : 'border-slate-300/80 bg-white hover:border-slate-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-600'
          }`}
        >
          <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
            Entradas
          </span>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400 tabular-nums">
            {openItemsSorted.length} em aberto
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleKpiSelect('pendente')}
          className={`text-left rounded-xl border px-5 py-4 transition-colors ${
            statusFilter === 'pendente'
              ? 'border-amber-500 bg-amber-50/70 dark:border-amber-500 dark:bg-amber-950/30'
              : 'border-slate-300/80 bg-white hover:border-amber-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-amber-600'
          }`}
        >
          <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
            Pendentes
          </span>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.pendente}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400 tabular-nums">
            {pct(counts.pendente)}% do total
            {openItemsSorted.length > 0 && longestOpenDays > 0
              ? ` · até ${longestOpenDays}d`
              : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleKpiSelect('assistencia')}
          className={`text-left rounded-xl border px-5 py-4 transition-colors ${
            statusFilter === 'assistencia'
              ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
              : 'border-slate-300/80 bg-white hover:border-blue-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-blue-600'
          }`}
        >
          <span className="text-xs font-medium text-blue-800 dark:text-blue-300">
            Em Assistência
          </span>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.assistencia}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400 tabular-nums">
            {assistenciaStats.naAutorizada} na autorizada
          </p>
        </button>

        <button
          type="button"
          onClick={() => handleKpiSelect('concluido')}
          className={`text-left rounded-xl border px-5 py-4 transition-colors ${
            statusFilter === 'concluido'
              ? 'border-emerald-600 bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/30'
              : 'border-slate-300/80 bg-white hover:border-emerald-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-emerald-600'
          }`}
        >
          <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
            Concluídos
          </span>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.concluido}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400 tabular-nums">
            {pct(counts.concluido)}% finalizado
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('devolucao')}
          className="text-left rounded-xl border border-slate-300/80 bg-white hover:border-slate-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-600 px-5 py-4 transition-colors"
        >
          <span className="text-xs font-medium text-slate-600 dark:text-neutral-300">
            Devoluções
          </span>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {devolucoesStats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400 tabular-nums">
            {devolucoesStats.unidadesCount}{' '}
            {devolucoesStats.unidadesCount === 1 ? 'unidade' : 'unidades'}
          </p>
        </button>
      </section>

      {/* Longest Waiting Highlight: Suporte Técnico vs Assistência */}
      {(longestSuporte || longestAssistencia) && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Mais tempo no Suporte Técnico</span>
                </div>
                {longestSuporte ? (
                  <>
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-neutral-100 shrink-0">
                        {formatRecordIdentifier(
                          longestSuporte.entrada.patrimonio,
                          longestSuporte.entrada.numeroSerie
                        )}
                      </span>
                      <span className="text-slate-300 dark:text-neutral-600">·</span>
                      <span className="text-sm font-medium text-slate-800 dark:text-neutral-200 truncate">
                        {longestSuporte.entrada.equipamento}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                      {longestSuporte.entrada.unidade} · {longestSuporte.entrada.setor} · Entrada:{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateBR(longestSuporte.entradaDateISO)}
                      </span>
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1">
                    Nenhum equipamento aguardando no suporte técnico.
                  </p>
                )}
              </div>

              {longestSuporte && (
                <div className="text-right shrink-0">
                  <p
                    className={`font-mono text-2xl font-semibold tabular-nums leading-none ${
                      longestSuporte.daysOpen >= 15
                        ? 'text-red-700 dark:text-red-400'
                        : longestSuporte.daysOpen >= 7
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-neutral-100'
                    }`}
                  >
                    {formatPendingDuration(longestSuporte.elapsedMs)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1">
                    desde a entrada
                  </p>
                </div>
              )}
            </div>

            {longestSuporte && (
              <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 dark:border-neutral-800 pt-3">
                <button
                  type="button"
                  onClick={() =>
                    onSendToAssistencia(
                      longestSuporte.entrada.patrimonio ||
                        longestSuporte.entrada.numeroSerie ||
                        ''
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-blue-600 dark:hover:text-blue-300 transition-colors whitespace-nowrap"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Enviar p/ Assistência</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendToSaida(
                      longestSuporte.entrada.patrimonio ||
                        longestSuporte.entrada.numeroSerie ||
                        ''
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-emerald-600 dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
                >
                  <ArrowUpFromLine className="h-3 w-3" />
                  <span>Concluir Saída</span>
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-medium text-blue-800 dark:text-blue-300">
                  <Wrench className="h-3.5 w-3.5 shrink-0" />
                  <span>Mais tempo na Assistência</span>
                </div>
                {longestAssistencia ? (
                  <>
                    <div className="flex items-baseline gap-2 min-w-0">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-neutral-100 shrink-0">
                        {formatRecordIdentifier(
                          longestAssistencia.entrada.patrimonio,
                          longestAssistencia.entrada.numeroSerie
                        )}
                      </span>
                      <span className="text-slate-300 dark:text-neutral-600">·</span>
                      <span className="text-sm font-medium text-slate-800 dark:text-neutral-200 truncate">
                        {longestAssistencia.entrada.equipamento}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                      {longestAssistencia.assistenciaTecnica || longestAssistencia.entrada.unidade} ·
                      Entrada:{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateBR(longestAssistencia.entradaDateISO)}
                      </span>
                      {longestAssistencia.envioDateISO && (
                        <>
                          {' '}
                          · Envio:{' '}
                          <span className="font-mono tabular-nums">
                            {formatDateBR(longestAssistencia.envioDateISO)}
                          </span>{' '}
                          ({formatPendingDuration(longestAssistencia.assistElapsedMs)})
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1">
                    Nenhum equipamento em assistência no momento.
                  </p>
                )}
              </div>

              {longestAssistencia && (
                <div className="text-right shrink-0">
                  <p
                    className={`font-mono text-2xl font-semibold tabular-nums leading-none ${
                      longestAssistencia.daysOpen >= 15
                        ? 'text-red-700 dark:text-red-400'
                        : longestAssistencia.daysOpen >= 7
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-neutral-100'
                    }`}
                  >
                    {formatPendingDuration(longestAssistencia.elapsedMs)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-neutral-400 mt-1">
                    desde a entrada
                  </p>
                </div>
              )}
            </div>

            {longestAssistencia && (
              <div className="flex items-center justify-end gap-2 border-t border-slate-200/80 dark:border-neutral-800 pt-3">
                <button
                  type="button"
                  onClick={() => onNavigate('assistencias')}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-blue-600 dark:hover:text-blue-300 transition-colors whitespace-nowrap"
                >
                  <span>Ver Assistências</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendToSaida(
                      longestAssistencia.entrada.patrimonio ||
                        longestAssistencia.entrada.numeroSerie ||
                        ''
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-emerald-600 dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
                >
                  <ArrowUpFromLine className="h-3 w-3" />
                  <span>Concluir Saída</span>
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Block 2: Immediate Attention + Clean Operational Panorama */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        {/* Left: Longest open items queue */}
        <div className="lg:col-span-7 rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 flex flex-col">
          <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-neutral-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                Maior tempo em aberto
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5 tabular-nums">
                {openItemsSorted.length}{' '}
                {openItemsSorted.length === 1
                  ? 'equipamento aguardando conclusão'
                  : 'equipamentos aguardando conclusão'}
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-neutral-950 p-1 self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pendente', label: 'Pendentes' },
                  { id: 'assistencia', label: 'Assistência' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAttentionScope(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    attentionScope === tab.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleAttention.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
              Nenhum equipamento em aberto nesta visão.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-neutral-800 flex-1">
              {visibleAttention.map((row) => (
                <div
                  key={row.entrada.id}
                  className="flex flex-col gap-2.5 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/80 dark:hover:bg-neutral-800/40 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-neutral-100 shrink-0">
                        {formatRecordIdentifier(
                          row.entrada.patrimonio,
                          row.entrada.numeroSerie
                        )}
                      </span>
                      <span className="text-slate-300 dark:text-neutral-600">·</span>
                      <span className="text-sm font-medium text-slate-800 dark:text-neutral-200 truncate">
                        {row.entrada.equipamento}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                      {row.entrada.unidade} · {row.entrada.setor} ·{' '}
                      {STATUS_LABELS[row.status]} · Entrada:{' '}
                      <span className="font-mono tabular-nums">
                        {formatDateBR(row.entradaDateISO)}
                      </span>
                      {row.status === 'assistencia' && row.envioDateISO && (
                        <>
                          {' '}
                          · Envio:{' '}
                          <span className="font-mono tabular-nums">
                            {formatDateBR(row.envioDateISO)}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        row.daysOpen >= 15
                          ? 'text-red-700 dark:text-red-400'
                          : row.daysOpen >= 7
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-600 dark:text-neutral-300'
                      }`}
                    >
                      {formatPendingDuration(row.elapsedMs)}
                    </span>

                    <div className="inline-flex items-center gap-1.5">
                      {row.status === 'pendente' && (
                        <button
                          type="button"
                          onClick={() =>
                            onSendToAssistencia(
                              row.entrada.patrimonio || row.entrada.numeroSerie || ''
                            )
                          }
                          title="Enviar para assistência"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-blue-600 dark:hover:text-blue-300 transition-colors whitespace-nowrap"
                        >
                          <Wrench className="h-3 w-3" />
                          <span className="hidden xl:inline">Assistência</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onSendToSaida(
                            row.entrada.patrimonio || row.entrada.numeroSerie || ''
                          )
                        }
                        title="Concluir saída"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:text-emerald-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-emerald-600 dark:hover:text-emerald-300 transition-colors whitespace-nowrap"
                      >
                        <ArrowUpFromLine className="h-3 w-3" />
                        <span>Saída</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filteredAttention.length > 5 && (
            <div className="border-t border-slate-200 dark:border-neutral-800 px-5 py-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => setExpandAttention((prev) => !prev)}
                className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline whitespace-nowrap"
              >
                {expandAttention
                  ? 'Mostrar apenas os 5 mais antigos'
                  : `Ver todos (${filteredAttention.length})`}
              </button>
            </div>
          )}
        </div>

        {/* Right: Panorama (Status + Volume by Unit + Orçamentos) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 flex flex-col divide-y divide-slate-200 dark:divide-neutral-800">
          {/* Status bar */}
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                Status dos atendimentos
              </h2>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-neutral-400">
                {counts.total} total
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-neutral-800 flex">
              {counts.total > 0 && (
                <>
                  <div
                    style={{ width: `${(counts.pendente / counts.total) * 100}%` }}
                    className="bg-amber-500"
                    title={`Pendentes: ${counts.pendente}`}
                  />
                  <div
                    style={{ width: `${(counts.assistencia / counts.total) * 100}%` }}
                    className="bg-blue-600"
                    title={`Em Assistência: ${counts.assistencia}`}
                  />
                  <div
                    style={{ width: `${(counts.concluido / counts.total) * 100}%` }}
                    className="bg-emerald-600"
                    title={`Concluídos: ${counts.concluido}`}
                  />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 pt-0.5 text-xs">
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Pendentes</p>
                <p className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                  {pct(counts.pendente)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Assistência</p>
                <p className="font-mono font-semibold tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
                  {pct(counts.assistencia)}%
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Concluídos</p>
                <p className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {pct(counts.concluido)}%
                </p>
              </div>
            </div>
          </div>

          {/* Volume by Unit */}
          <div className="p-5 space-y-3 flex-1">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
              Volume por unidade
            </h2>
            {volumeByUnidade.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-neutral-400 py-2">
                Sem entradas registradas.
              </p>
            ) : (
              <div className="space-y-2.5">
                {volumeByUnidade.map(([nome, qtd]) => (
                  <div key={nome} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 dark:text-neutral-300 truncate">
                        {nome}
                      </span>
                      <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100 shrink-0">
                        {qtd}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-salta-700 dark:bg-salta-600"
                        style={{ width: `${Math.max(8, (qtd / maxUnidadeVolume) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Orçamentos Compact Summary */}
          <div className="p-5 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                  Orçamentos ({orcamentosStats.total})
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                  {formatCurrencyBRL(orcamentosStats.totalValor)}
                </p>
                {orcamentosStats.valorAprovado > 0 && (
                  <p className="mt-0.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                    {formatCurrencyBRL(orcamentosStats.valorAprovado)} autorizado ao fornecedor
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('orcamentos')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-salta-300 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-salta-700 dark:hover:text-salta-400 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Abrir</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2 py-1 dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-slate-600 dark:text-neutral-400 truncate">
                  Aguard. envio
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100 ml-1.5">
                  {orcamentosStats.aguardandoEnvio}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-amber-200 bg-amber-50/70 px-2 py-1 dark:border-amber-900/60 dark:bg-amber-950/30">
                <span className="text-amber-800 dark:text-amber-300 truncate">
                  Com Regional
                </span>
                <span className="font-mono font-semibold tabular-nums text-amber-900 dark:text-amber-200 ml-1.5">
                  {orcamentosStats.aguardandoRegional}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-blue-200 bg-blue-50/70 px-2 py-1 dark:border-blue-900/60 dark:bg-blue-950/30">
                <span className="text-blue-800 dark:text-blue-300 truncate">
                  Liberar Fornec.
                </span>
                <span className="font-mono font-semibold tabular-nums text-blue-900 dark:text-blue-200 ml-1.5">
                  {orcamentosStats.liberarFornecedor}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-1 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <span className="text-emerald-800 dark:text-emerald-300 truncate">
                  Autorizados
                </span>
                <span className="font-mono font-semibold tabular-nums text-emerald-900 dark:text-emerald-200 ml-1.5">
                  {orcamentosStats.autorizados}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Block 3: Tabbed Detail Table & Secondary Analytics */}
      <section className="rounded-xl border border-slate-300/80 bg-white dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-neutral-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-neutral-950 p-1 self-start">
            {(
              [
                { id: 'equipamentos', label: 'Equipamentos' },
                { id: 'frequentes', label: 'Mais frequentes' },
                { id: 'produtividade', label: 'Produtividade' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBottomTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  bottomTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-neutral-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {bottomTab === 'equipamentos' && (
            <div className="flex flex-wrap items-center gap-2">
              {statusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline whitespace-nowrap mr-1"
                >
                  Limpar filtro ({STATUS_LABELS[statusFilter]})
                </button>
              )}

              {unidades.length > 0 && (
                <select
                  value={unidadeFilter}
                  onChange={(e) => setUnidadeFilter(e.target.value)}
                  aria-label="Filtrar por unidade"
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
                >
                  <option value="all">Todas as unidades</option>
                  {unidades.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
                <input
                  type="text"
                  value={quickFilter}
                  onChange={(e) => setQuickFilter(e.target.value)}
                  placeholder="Buscar patrimônio, unidade..."
                  className="w-52 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-salta-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                />
              </div>
            </div>
          )}
        </div>

        {bottomTab === 'equipamentos' && (
          <>
            {filteredQueue.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
                Nenhum equipamento encontrado para os filtros aplicados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-neutral-800 dark:bg-neutral-950/50 dark:text-neutral-400">
                      <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">Patrimônio</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Equipamento</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Unidade / Setor</th>
                      <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                      <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-neutral-800 text-sm">
                    {queuePagination.paginatedItems.map(({ entrada, status }) => (
                      <tr
                        key={entrada.id}
                        className="hover:bg-slate-50 dark:hover:bg-neutral-800/40 transition-colors"
                      >
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                            {formatRecordIdentifier(entrada.patrimonio, entrada.numeroSerie)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
                            {entrada.protocoloEntrada} · {monthLabel(entrada.mes)}/{entrada.ano}
                          </div>
                        </td>
                        <td className="py-3 px-3 max-w-sm">
                          <div className="font-medium text-slate-900 dark:text-neutral-100 truncate">
                            {entrada.equipamento}
                            {entrada.nomeComputador && (
                              <span className="ml-2 font-mono text-[11px] font-normal text-slate-500 dark:text-neutral-400">
                                {entrada.nomeComputador}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                            {entrada.defeitoRelatado || entrada.descricao || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-slate-800 dark:text-neutral-200 text-xs font-medium">
                            {entrada.unidade}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                            {entrada.setor}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <StatusBadge status={status} />
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditEntrada(entrada)}
                              title="Editar entrada"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Editar</span>
                            </button>
                            {status !== 'concluido' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onSendToSaida(entrada.patrimonio || entrada.numeroSerie || '')
                                }
                                title="Registrar saída"
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-colors"
                              >
                                <ArrowUpFromLine className="h-3 w-3" />
                                <span>Saída</span>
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
              totalItems={queuePagination.totalItems}
              startIndex={queuePagination.startIndex}
              endIndex={queuePagination.endIndex}
              currentPage={queuePagination.currentPage}
              totalPages={queuePagination.totalPages}
              pageSize={queuePagination.pageSize}
              onChangePage={queuePagination.setCurrentPage}
              onChangePageSize={queuePagination.setPageSize}
              label="equipamentos"
            />
          </>
        )}

        {bottomTab === 'frequentes' && (
          <div className="grid grid-cols-1 divide-y divide-slate-200 dark:divide-neutral-800 md:grid-cols-2 md:divide-y-0 md:divide-x">
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  Equipamentos com mais entradas
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('entrada')}
                  className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline whitespace-nowrap"
                >
                  Ver entradas
                </button>
              </div>
              {topEquipamentos.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-neutral-400 py-4">
                  Sem registros ainda.
                </p>
              ) : (
                <div className="space-y-3">
                  {topEquipamentos.map(([nome, qtd]) => (
                    <div key={nome} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-neutral-300 truncate">
                          {nome}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100">
                          {qtd}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-salta-700 dark:bg-salta-600"
                          style={{
                            width: `${Math.max(8, (qtd / Math.max(1, counts.total)) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  Materiais mais devolvidos
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('devolucao')}
                  className="text-xs font-medium text-salta-700 dark:text-salta-400 hover:underline whitespace-nowrap"
                >
                  Ver devoluções
                </button>
              </div>
              {devolucoesStats.topMateriais.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-neutral-400 py-4">
                  Nenhuma devolução registrada.
                </p>
              ) : (
                <div className="space-y-3">
                  {devolucoesStats.topMateriais.map(([nome, qtd]) => (
                    <div key={nome} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-neutral-300 truncate">
                          {nome}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100">
                          {qtd}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-slate-700 dark:bg-neutral-400"
                          style={{
                            width: `${Math.max(
                              8,
                              (qtd / Math.max(1, devolucoesStats.total)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {bottomTab === 'produtividade' && (
          <div className="p-5">
            {userContributionRanking.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-neutral-400 py-6 text-center">
                Nenhuma atividade de colaborador registrada ainda.
              </p>
            ) : (
              <div className="space-y-3.5 max-w-2xl">
                {userContributionRanking.slice(0, 8).map((item, idx) => (
                  <div key={item.username} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono tabular-nums text-slate-400 dark:text-neutral-500 w-5">
                          {idx + 1}º
                        </span>
                        <span className="font-medium text-slate-900 dark:text-neutral-100 truncate">
                          {item.username}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 text-slate-500 dark:text-neutral-400 tabular-nums">
                        <span>
                          {item.criados} novas · {item.editados} edições
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-neutral-100 w-8 text-right">
                          {item.total}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          idx === 0
                            ? 'bg-salta-700 dark:bg-salta-600'
                            : 'bg-slate-600 dark:bg-neutral-400'
                        }`}
                        style={{
                          width: `${
                            item.total > 0 ? Math.max(6, (item.total / maxUserContribution) * 100) : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
