import React, { useMemo, useState } from 'react';
import {
  ArrowUpFromLine,
  Award,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Package,
  Pencil,
  Search,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import {
  formatCurrencyBRL,
  formatDateBR,
  MESES_LIST,
  normalizePatrimonio,
  parseCurrencyValue,
  STATUS_LABELS,
} from '../constants/catalogs';
import { getEntradaStatus } from '../services/storage';
import { AppDatabase, AppSection, EntradaMaterial, EquipmentStatus } from '../types/inventory';
import { StatusBadge } from './StatusBadge';

interface DashboardViewProps {
  db: AppDatabase;
  onNavigate: (section: AppSection) => void;
  onEditEntrada: (entrada: EntradaMaterial) => void;
  onSendToAssistencia: (patrimonio: string) => void;
  onSendToSaida: (patrimonio: string) => void;
  onExportJSON: () => void;
  onExportCSV: () => void;
}

function formatPendingDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.floor(safeMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return mins > 0 ? `${mins}m` : '< 1m';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  onNavigate,
  onEditEntrada,
  onSendToAssistencia,
  onSendToSaida,
  onExportJSON,
  onExportCSV,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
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

  // Top 10 oldest equipments when clicking "Pendentes" or "Em Assistência"
  const top10LongestOpen = useMemo(() => {
    if (statusFilter !== 'pendente' && statusFilter !== 'assistencia') return [];

    return entriesWithStatus
      .filter((item) => item.status === statusFilter)
      .map((item) => {
        const entradaCreatedMs = new Date(item.entrada.createdAt).getTime();
        let refStartMs = Number.isNaN(entradaCreatedMs) ? nowMs : entradaCreatedMs;

        if (statusFilter === 'assistencia') {
          const patKey = normalizePatrimonio(item.entrada.patrimonio);
          const assist = db.assistencias.find(
            (a) => normalizePatrimonio(a.patrimonio) === patKey
          );
          if (assist?.dataEnvio) {
            const envioMs = new Date(`${assist.dataEnvio}T08:00:00`).getTime();
            if (!Number.isNaN(envioMs) && envioMs < refStartMs) {
              refStartMs = envioMs;
            }
          }
        }

        const elapsedMs = Math.max(0, nowMs - refStartMs);
        const daysOpen = Math.floor(elapsedMs / 86400000);
        return {
          ...item,
          refStartMs,
          elapsedMs,
          daysOpen,
        };
      })
      .sort((a, b) => b.elapsedMs - a.elapsedMs)
      .slice(0, 10);
  }, [entriesWithStatus, statusFilter, db.assistencias, nowMs]);

  // Ranking of users who filled in the most information in the application
  const userContributionRanking = useMemo(() => {
    const map = new Map<
      string,
      { username: string; criados: number; editados: number; total: number }
    >();

    const ensureUserBucket = (rawName?: string) => {
      const name = (rawName || '').trim();
      if (!name || name === 'Sistema') return null;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { username: name, criados: 0, editados: 0, total: 0 });
      }
      return map.get(key)!;
    };

    for (const u of db.users) {
      ensureUserBucket(u.username);
    }

    if (db.historico.length > 0) {
      for (const h of db.historico) {
        if (h.action === 'excluido') continue;
        const bucket = ensureUserBucket(h.performedBy);
        if (!bucket) continue;
        if (h.action === 'criado') {
          bucket.criados += 1;
          bucket.total += 1;
        } else if (h.action === 'editado') {
          bucket.editados += 1;
          bucket.total += 1;
        }
      }
    } else {
      const allRecords = [
        ...db.entradas,
        ...db.devolucoes,
        ...db.saidas,
        ...db.protocolosEnvio,
        ...db.assistencias,
        ...db.orcamentos,
      ];
      for (const rec of allRecords) {
        const bucket = ensureUserBucket(rec.updatedBy || rec.createdBy);
        if (bucket) {
          bucket.criados += 1;
          bucket.total += 1;
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.total - a.total || b.criados - a.criados || a.username.localeCompare(b.username, 'pt-BR')
    );
  }, [db]);

  const maxUserContribution = useMemo(
    () => Math.max(1, ...userContributionRanking.map((u) => u.total)),
    [userContributionRanking]
  );

  const orcamentosStats = useMemo(() => {
    let totalValor = 0;
    let pendentesAutorizacao = 0;
    for (const orc of db.orcamentos) {
      totalValor += parseCurrencyValue(orc.valor);
      if (!orc.autorizadoRegional || !orc.autorizadoFornecedor) {
        pendentesAutorizacao += 1;
      }
    }
    return {
      total: db.orcamentos.length,
      totalValor,
      pendentesAutorizacao,
    };
  }, [db.orcamentos]);

  const assistenciaStats = useMemo(() => {
    const naAutorizada = db.assistencias.filter((a) => a.situacaoServico === 'Na autorizada').length;
    const valorTotal = db.assistencias.reduce(
      (sum, a) => sum + parseCurrencyValue(a.valorServico),
      0
    );
    return { naAutorizada, valorTotal };
  }, [db.assistencias]);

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
      map.set(e.equipamento, (map.get(e.equipamento) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [db.entradas]);

  const devolucoesStats = useMemo(() => {
    const byMaterial = new Map<string, number>();
    const unidadesSet = new Set<string>();
    const protocolosSet = new Set<string>();

    for (const d of db.devolucoes) {
      const equip = d.equipamento.trim() || 'Não informado';
      byMaterial.set(equip, (byMaterial.get(equip) ?? 0) + 1);
      if (d.unidade.trim()) unidadesSet.add(d.unidade.trim());
      if (d.protocoloDevolucao.trim()) {
        protocolosSet.add(d.protocoloDevolucao.trim().toLowerCase());
      }
    }

    const topMateriais = Array.from(byMaterial.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
      .slice(0, 5);

    return {
      total: db.devolucoes.length,
      unidadesCount: unidadesSet.size,
      protocolosCount: protocolosSet.size,
      topMateriais,
    };
  }, [db.devolucoes]);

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

  const monthLabel = (mes: string) => {
    const found = MESES_LIST.find((m) => m.value === mes);
    return found ? found.label.split(' - ')[1] : mes;
  };

  if (db.entradas.length === 0 && db.orcamentos.length === 0 && db.devolucoes.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">Total de Entradas</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">0</p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">Pendentes</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">0</p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-400">Em Assistência</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">0</p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">Concluídos</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">0</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('devolucao')}
            className="text-left rounded-xl border border-slate-300 bg-slate-100 hover:border-indigo-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-indigo-600 p-5 transition-colors"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">Devoluções</p>
              <Undo2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">0</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Devolução da unidade</p>
          </button>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-400">
            <Package className="h-6 w-6" />
          </div>
          <div className="max-w-lg mx-auto space-y-1.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Banco de dados compartilhado pronto para uso
            </h2>
            <p className="text-sm text-slate-600 dark:text-neutral-400">
              Tudo o que você ou qualquer colaborador adicionar fica salvo na nuvem e aparece
              instantaneamente para toda a equipe.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('entrada')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800 transition-colors"
            >
              <Package className="h-3.5 w-3.5" />
              <span>Registrar Entrada</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('devolucao')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Registrar Devolução</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orcamentos')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors"
            >
              <Calculator className="h-3.5 w-3.5" />
              <span>Novo Orçamento</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-slate-600 dark:text-neutral-400">
          <span className="font-semibold text-red-700 dark:text-red-400">Colégio Antares</span>
          <span className="mx-2 text-slate-300 dark:text-neutral-700">·</span>
          <span>
            Clique em <strong>Pendentes</strong> ou <strong>Em Assistência</strong> abaixo para ver
            os 10 equipamentos com mais tempo em aberto.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50/70 hover:text-red-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-700 dark:hover:bg-neutral-700 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
            <span>Baixar Planilha (CSV)</span>
          </button>
          <button
            type="button"
            onClick={onExportJSON}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50/70 hover:text-red-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-700 dark:hover:bg-neutral-700 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
            <span>Baixar JSON</span>
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'all'
              ? 'border-red-700 bg-slate-100 ring-1 ring-red-700/15 dark:border-red-600 dark:bg-neutral-900 dark:ring-red-600/25'
              : 'border-slate-300 bg-slate-100 hover:border-red-300 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-red-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">Total de Equipamentos</span>
            <Package className="h-4 w-4 text-red-700 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.total}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            {unidades.length} {unidades.length === 1 ? 'unidade atendida' : 'unidades atendidas'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'pendente' ? 'all' : 'pendente')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'pendente'
              ? 'border-amber-500 bg-amber-100/50 ring-1 ring-amber-500/25 dark:border-amber-500 dark:bg-amber-950/35'
              : 'border-slate-300 bg-slate-100 hover:border-amber-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-amber-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-800 dark:text-amber-300">Pendentes</span>
            <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.pendente}
          </p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-400 font-medium">
            Clique para ver Top 10 mais antigos
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'assistencia' ? 'all' : 'assistencia')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'assistencia'
              ? 'border-blue-600 bg-blue-100/50 ring-1 ring-blue-600/25 dark:border-blue-500 dark:bg-blue-950/35'
              : 'border-slate-300 bg-slate-100 hover:border-blue-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-blue-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-blue-800 dark:text-blue-300">Em Assistência</span>
            <Wrench className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.assistencia}
          </p>
          <p className="mt-1 text-xs text-blue-800 dark:text-blue-400 font-medium">
            {assistenciaStats.naAutorizada} na autorizada · Top 10 mais antigos
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'concluido' ? 'all' : 'concluido')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'concluido'
              ? 'border-emerald-600 bg-emerald-100/50 ring-1 ring-emerald-600/25 dark:border-emerald-500 dark:bg-emerald-950/35'
              : 'border-slate-300 bg-slate-100 hover:border-emerald-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-emerald-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">Concluídos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {counts.concluido}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">Saída registrada e concluída</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('devolucao')}
          className="text-left rounded-xl border border-slate-300 bg-slate-100 hover:border-indigo-400 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-indigo-600 p-5 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-indigo-800 dark:text-indigo-300">Devoluções</span>
            <Undo2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
            {devolucoesStats.total}
          </p>
          <p className="mt-1 text-xs text-indigo-800 dark:text-indigo-400 font-medium">
            {devolucoesStats.total === 0
              ? 'Nenhum material devolvido'
              : `${devolucoesStats.unidadesCount} ${
                  devolucoesStats.unidadesCount === 1 ? 'unidade' : 'unidades'
                } · ${devolucoesStats.protocolosCount} ${
                  devolucoesStats.protocolosCount === 1 ? 'protocolo' : 'protocolos'
                }`}
          </p>
        </button>
      </section>

      {(statusFilter === 'pendente' || statusFilter === 'assistencia') && (
        <section className="rounded-xl border border-red-300 bg-slate-100 dark:border-red-800/70 dark:bg-neutral-900">
          <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
                Top 10 Equipamentos com Mais Tempo de Pendência —{' '}
                {statusFilter === 'pendente' ? 'Pendentes' : 'Em Assistência'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-neutral-400 mt-0.5">
                Ordenados do maior tempo em aberto para o menor, para acompanhar prazos de conserto
                e agilizar a devolução.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setStatusFilter(statusFilter === 'pendente' ? 'assistencia' : 'pendente')
                }
                className="rounded-lg border border-slate-300 bg-slate-200/70 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
              >
                {statusFilter === 'pendente' ? 'Ver Em Assistência' : 'Ver Pendentes'}
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>Fechar Top 10</span>
              </button>
            </div>
          </div>

          {top10LongestOpen.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-neutral-400">
              Nenhum equipamento com status{' '}
              <strong>{statusFilter === 'pendente' ? 'Pendente' : 'Em Assistência'}</strong> no
              momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-200/75 text-xs font-medium text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                    <th className="py-2.5 pl-5 pr-2 whitespace-nowrap">#</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Patrimônio</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Equipamento</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Unidade / Setor</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Data de Entrada</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Tempo em Aberto</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Agilizar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-sm">
                  {top10LongestOpen.map((row, idx) => (
                    <tr key={row.entrada.id} className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors">
                      <td className="py-3 pl-5 pr-2 font-mono text-xs font-semibold tabular-nums text-red-700 dark:text-red-400 whitespace-nowrap">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                        {row.entrada.patrimonio}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-medium text-slate-900 dark:text-neutral-100">{row.entrada.equipamento}</div>
                        <div className="text-xs text-slate-500 dark:text-neutral-400 truncate">
                          {row.entrada.defeitoRelatado || row.entrada.descricao || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-slate-900 dark:text-neutral-100">{row.entrada.unidade}</div>
                        <div className="text-xs text-slate-500 dark:text-neutral-400">{row.entrada.setor}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-neutral-400 whitespace-nowrap">
                        {formatDateBR(new Date(row.refStartMs).toISOString())}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                            row.daysOpen >= 15
                              ? 'border-red-300 bg-red-100/80 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300'
                              : row.daysOpen >= 7
                                ? 'border-amber-300 bg-amber-100/80 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'border-slate-300 bg-slate-200 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                          }`}
                        >
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>{formatPendingDuration(row.elapsedMs)}</span>
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {statusFilter === 'pendente' && (
                            <button
                              type="button"
                              onClick={() => onSendToAssistencia(row.entrada.patrimonio)}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-300 bg-blue-100/70 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
                            >
                              <Wrench className="h-3 w-3" />
                              <span>Assistência</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSendToSaida(row.entrada.patrimonio)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100/70 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
                          >
                            <ArrowUpFromLine className="h-3 w-3" />
                            <span>Concluir Saída</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditEntrada(row.entrada)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Editar</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                Usuários que Mais Preencheram Informações
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Produtividade por operador conectado (criações e edições no sistema)
              </p>
            </div>
            <Award className="h-4 w-4 text-red-700 dark:text-red-400 shrink-0" />
          </div>

          {userContributionRanking.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-neutral-400 py-4">Nenhuma ação de usuário registrada ainda.</p>
          ) : (
            <div className="space-y-3 pt-1">
              {userContributionRanking.slice(0, 6).map((item, idx) => (
                <div key={item.username} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          idx === 0 ? 'text-red-700 dark:text-red-400' : 'text-slate-500 dark:text-neutral-400'
                        }`}
                      >
                        {idx + 1}º
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-neutral-100 truncate">{item.username}</span>
                      {idx === 0 && item.total > 0 && (
                        <span className="text-[11px] font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
                          · Maior contribuidor
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-500 dark:text-neutral-400 tabular-nums">
                        {item.criados} novas · {item.editados} edições
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                        {item.total}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-red-700' : 'bg-slate-700 dark:bg-neutral-500'
                      }`}
                      style={{
                        width: `${item.total > 0 ? Math.max(8, (item.total / maxUserContribution) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
              Proporção dos Atendimentos
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-neutral-400">
              {counts.total} itens
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-neutral-800 flex">
            {counts.total > 0 && (
              <>
                <div
                  style={{ width: `${(counts.pendente / counts.total) * 100}%` }}
                  className="bg-amber-500 transition-all"
                  title={`Pendentes: ${counts.pendente}`}
                />
                <div
                  style={{ width: `${(counts.assistencia / counts.total) * 100}%` }}
                  className="bg-blue-600 transition-all"
                  title={`Em Assistência: ${counts.assistencia}`}
                />
                <div
                  style={{ width: `${(counts.concluido / counts.total) * 100}%` }}
                  className="bg-emerald-600 transition-all"
                  title={`Concluídos: ${counts.concluido}`}
                />
              </>
            )}
          </div>
          <div className="space-y-2 pt-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-neutral-400">Pendentes</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100">
                {counts.pendente} (
                {counts.total ? Math.round((counts.pendente / counts.total) * 100) : 0}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-neutral-400">Em Assistência</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100">
                {counts.assistencia} (
                {counts.total ? Math.round((counts.assistencia / counts.total) * 100) : 0}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-neutral-400">Concluídos</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-neutral-100">
                {counts.concluido} (
                {counts.total ? Math.round((counts.concluido / counts.total) * 100) : 0}%)
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
              Equipamentos Mais Frequentes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('entrada')}
              className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline whitespace-nowrap"
            >
              Ver entradas
            </button>
          </div>
          {topEquipamentos.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-neutral-400 py-4">Sem equipamentos registrados ainda.</p>
          ) : (
            <div className="space-y-2.5">
              {topEquipamentos.map(([nome, qtd]) => (
                <div key={nome} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-neutral-300 truncate">{nome}</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-neutral-400">{qtd}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                    <div
                      className="h-full bg-red-700 rounded-full"
                      style={{
                        width: `${Math.max(12, (qtd / counts.total) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  Devoluções por Material
                </h2>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Quantidade de materiais devolvidos pelas unidades
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-indigo-700 dark:text-indigo-400">
                {devolucoesStats.total}
              </span>
            </div>

            {devolucoesStats.topMateriais.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-neutral-400 py-4">
                Nenhuma devolução registrada até o momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {devolucoesStats.topMateriais.map(([nome, qtd]) => (
                  <div key={nome} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-neutral-300 truncate">
                        {nome}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-neutral-400">
                        {qtd} {qtd === 1 ? 'item' : 'itens'}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-neutral-800 overflow-hidden">
                      <div
                        className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full"
                        style={{
                          width: `${Math.max(12, (qtd / Math.max(1, devolucoesStats.total)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-300/70 dark:border-neutral-800 pt-3">
            <button
              type="button"
              onClick={() => onNavigate('devolucao')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/60 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-indigo-700 dark:hover:bg-neutral-700 dark:hover:text-white whitespace-nowrap"
            >
              <Undo2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Abrir Devoluções</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                Resumo de Orçamentos
              </h2>
              <Calculator className="h-4 w-4 text-red-700 dark:text-red-400" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <p className="text-xs text-slate-500 dark:text-neutral-400">Orçamentos</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                  {orcamentosStats.total}
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {orcamentosStats.pendentesAutorizacao} pendentes aprov.
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-neutral-400">Total Orçado</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-neutral-100">
                  {formatCurrencyBRL(orcamentosStats.totalValor)}
                </p>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Assist.: {formatCurrencyBRL(assistenciaStats.valorTotal)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-300/70 dark:border-neutral-800 pt-3">
            <button
              type="button"
              onClick={() => onNavigate('orcamentos')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/60 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-300 hover:bg-red-50/70 hover:text-red-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:border-red-700 dark:hover:bg-neutral-700 dark:hover:text-white whitespace-nowrap"
            >
              <Calculator className="h-3.5 w-3.5 text-red-700 dark:text-red-400" />
              <span>Abrir Orçamentos</span>
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex flex-col gap-3 border-b border-slate-300 dark:border-neutral-800 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100">
              Painel Interativo de Equipamentos
            </h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              Filtre por status, unidade ou pesquise em qualquer campo para agir diretamente sobre
              um patrimônio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pendente', label: 'Pendentes' },
                  { id: 'assistencia', label: 'Em Assistência' },
                  { id: 'concluido', label: 'Concluídos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-red-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {unidades.length > 0 && (
              <select
                value={unidadeFilter}
                onChange={(e) => setUnidadeFilter(e.target.value)}
                aria-label="Filtrar por unidade"
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-200"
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
                placeholder="Filtrar tabela..."
                className="w-48 rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
              />
            </div>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-neutral-400">
            Nenhum equipamento corresponde aos filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-200/75 text-xs font-medium text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/80 dark:text-neutral-300">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Patrimônio</th>
                  <th className="py-3 px-3 whitespace-nowrap">Protocolo / Período</th>
                  <th className="py-3 px-3 whitespace-nowrap">Equipamento & Descrição</th>
                  <th className="py-3 px-3 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-3 px-3 whitespace-nowrap">Defeito Relatado</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/75 dark:divide-neutral-800 text-sm">
                {filteredQueue.map(({ entrada, status }) => (
                  <tr key={entrada.id} className="hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-neutral-100 whitespace-nowrap">
                      {entrada.patrimonio}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-xs tabular-nums text-slate-800 dark:text-neutral-200">
                        {entrada.protocoloEntrada || '—'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-neutral-400">
                        {monthLabel(entrada.mes)} / {entrada.ano}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900 dark:text-neutral-100">{entrada.equipamento}</div>
                      <div className="text-xs text-slate-500 dark:text-neutral-400 truncate" title={entrada.descricao}>
                        {entrada.descricao}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-slate-900 dark:text-neutral-100">{entrada.unidade}</div>
                      <div className="text-xs text-slate-500 dark:text-neutral-400">{entrada.setor}</div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <p className="text-xs text-slate-600 dark:text-neutral-300 line-clamp-2" title={entrada.defeitoRelatado}>
                        {entrada.defeitoRelatado}
                      </p>
                      {entrada.acompanhaAlgo && (
                        <p className="text-xs text-slate-400 dark:text-neutral-500 truncate mt-0.5">
                          Acomp.: {entrada.acompanhaDescricao}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusBadge status={status} compact />
                      <div className="text-[11px] text-slate-400 dark:text-neutral-500 mt-1 font-mono tabular-nums">
                        {formatDateBR(entrada.updatedAt)}
                      </div>
                      {(entrada.updatedBy || entrada.createdBy) && (
                        <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 truncate max-w-[140px]">
                          Por: {entrada.updatedBy || entrada.createdBy}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditEntrada(entrada)}
                          title="Editar na Entrada de Material"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-200/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        {status !== 'concluido' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSendToAssistencia(entrada.patrimonio)}
                              title="Registrar ou ver em Assistências"
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 transition-colors"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>Assistência</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendToSaida(entrada.patrimonio)}
                              title="Registrar Saída de Material"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 transition-colors"
                            >
                              <ArrowUpFromLine className="h-3.5 w-3.5" />
                              <span>Saída</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
