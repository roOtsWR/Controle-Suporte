import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpFromLine,
  Award,
  Calculator,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  Package,
  Pencil,
  Search,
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
  onLoadDemoData: () => void;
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
  onLoadDemoData,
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
        ...db.saidas,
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

  if (db.entradas.length === 0 && db.orcamentos.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total de Entradas</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">0</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-amber-700">Pendentes</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">0</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-blue-700">Em Assistência</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">0</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-emerald-700">Concluídos</p>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">0</p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-8 sm:p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-700">
            <Package className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
            CONTROLE SUPORTE ANTARES Pronto para Operação
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
            Comece registrando uma Entrada de Material pelo protocolo recebido entre unidades. Todos
            os registros ficam sincronizados em tempo real entre os usuários e podem ser baixados em
            Planilha CSV ou JSON a qualquer momento.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('entrada')}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800 transition-colors whitespace-nowrap"
            >
              <span>Registrar Primeira Entrada</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onLoadDemoData}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Database className="h-4 w-4 text-slate-500" />
              <span>Carregar Dados de Exemplo</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-slate-600">
          <span className="font-semibold text-red-700">Colégio Antares</span>
          <span className="mx-2 text-slate-300">·</span>
          <span>
            Clique em <strong>Pendentes</strong> ou <strong>Em Assistência</strong> abaixo para ver
            os 10 equipamentos com mais tempo em aberto.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50/60 hover:text-red-800 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-red-700" />
            <span>Baixar Planilha (CSV)</span>
          </button>
          <button
            type="button"
            onClick={onExportJSON}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50/60 hover:text-red-800 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-red-700" />
            <span>Baixar JSON</span>
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'all'
              ? 'border-red-700 bg-white ring-1 ring-red-700/15'
              : 'border-slate-200 bg-white hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total de Equipamentos</span>
            <Package className="h-4 w-4 text-red-700" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {counts.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {unidades.length} {unidades.length === 1 ? 'unidade atendida' : 'unidades atendidas'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'pendente' ? 'all' : 'pendente')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'pendente'
              ? 'border-amber-500 bg-amber-50/40 ring-1 ring-amber-500/25'
              : 'border-slate-200 bg-white hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-amber-800">Pendentes</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {counts.pendente}
          </p>
          <p className="mt-1 text-xs text-amber-800 font-medium">
            Clique para ver Top 10 mais antigos
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'assistencia' ? 'all' : 'assistencia')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'assistencia'
              ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600/25'
              : 'border-slate-200 bg-white hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-blue-800">Em Assistência</span>
            <Wrench className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {counts.assistencia}
          </p>
          <p className="mt-1 text-xs text-blue-800 font-medium">
            {assistenciaStats.naAutorizada} na autorizada · Top 10 mais antigos
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'concluido' ? 'all' : 'concluido')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            statusFilter === 'concluido'
              ? 'border-emerald-600 bg-emerald-50/40 ring-1 ring-emerald-600/25'
              : 'border-slate-200 bg-white hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-800">Concluídos</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
            {counts.concluido}
          </p>
          <p className="mt-1 text-xs text-slate-500">Devolução salva na saída</p>
        </button>
      </section>

      {(statusFilter === 'pendente' || statusFilter === 'assistencia') && (
        <section className="rounded-xl border border-red-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Top 10 Equipamentos com Mais Tempo de Pendência —{' '}
                {statusFilter === 'pendente' ? 'Pendentes' : 'Em Assistência'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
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
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
              >
                {statusFilter === 'pendente' ? 'Ver Em Assistência' : 'Ver Pendentes'}
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" />
                <span>Fechar Top 10</span>
              </button>
            </div>
          </div>

          {top10LongestOpen.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum equipamento com status{' '}
              <strong>{statusFilter === 'pendente' ? 'Pendente' : 'Em Assistência'}</strong> no
              momento.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-5 pr-2 whitespace-nowrap">#</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Patrimônio</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Equipamento</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Unidade / Setor</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Data de Entrada</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Tempo em Aberto</th>
                    <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">Agilizar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {top10LongestOpen.map((row, idx) => (
                    <tr key={row.entrada.id} className="hover:bg-red-50/30 transition-colors">
                      <td className="py-3 pl-5 pr-2 font-mono text-xs font-semibold tabular-nums text-red-700 whitespace-nowrap">
                        #{idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {row.entrada.patrimonio}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-medium text-slate-900">{row.entrada.equipamento}</div>
                        <div className="text-xs text-slate-500 truncate">
                          {row.entrada.defeitoRelatado || row.entrada.descricao || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-slate-900">{row.entrada.unidade}</div>
                        <div className="text-xs text-slate-500">{row.entrada.setor}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                        {formatDateBR(new Date(row.refStartMs).toISOString())}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                            row.daysOpen >= 15
                              ? 'border-red-200 bg-red-50 text-red-800'
                              : row.daysOpen >= 7
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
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
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                            >
                              <Wrench className="h-3 w-3" />
                              <span>Assistência</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSendToSaida(row.entrada.patrimonio)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                          >
                            <ArrowUpFromLine className="h-3 w-3" />
                            <span>Concluir Saída</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditEntrada(row.entrada)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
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
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Usuários que Mais Preencheram Informações
              </h2>
              <p className="text-xs text-slate-500">
                Produtividade por operador conectado (criações e edições no sistema)
              </p>
            </div>
            <Award className="h-4 w-4 text-red-700 shrink-0" />
          </div>

          {userContributionRanking.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Nenhuma ação de usuário registrada ainda.</p>
          ) : (
            <div className="space-y-3 pt-1">
              {userContributionRanking.slice(0, 6).map((item, idx) => (
                <div key={item.username} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          idx === 0 ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        {idx + 1}º
                      </span>
                      <span className="font-semibold text-slate-900 truncate">{item.username}</span>
                      {idx === 0 && item.total > 0 && (
                        <span className="text-[11px] font-medium text-red-700 whitespace-nowrap">
                          · Maior contribuidor
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {item.criados} novas · {item.editados} edições
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {item.total}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-red-700' : 'bg-slate-700'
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

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Proporção dos Atendimentos
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {counts.total} itens
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 flex">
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
              <span className="text-slate-600">Pendentes</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {counts.pendente} (
                {counts.total ? Math.round((counts.pendente / counts.total) * 100) : 0}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Em Assistência</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {counts.assistencia} (
                {counts.total ? Math.round((counts.assistencia / counts.total) * 100) : 0}%)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600">Concluídos</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {counts.concluido} (
                {counts.total ? Math.round((counts.concluido / counts.total) * 100) : 0}%)
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Equipamentos Mais Frequentes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('entrada')}
              className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap"
            >
              Ver entradas
            </button>
          </div>
          {topEquipamentos.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">Sem equipamentos registrados ainda.</p>
          ) : (
            <div className="space-y-2.5">
              {topEquipamentos.map(([nome, qtd]) => (
                <div key={nome} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 truncate">{nome}</span>
                    <span className="font-mono tabular-nums text-slate-600">{qtd}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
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

        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Resumo de Orçamentos
              </h2>
              <Calculator className="h-4 w-4 text-red-700" />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <p className="text-xs text-slate-500">Orçamentos</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {orcamentosStats.total}
                </p>
                <p className="text-xs text-amber-700">
                  {orcamentosStats.pendentesAutorizacao} pendentes aprov.
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Total Orçado</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {formatCurrencyBRL(orcamentosStats.totalValor)}
                </p>
                <p className="text-xs text-slate-500">
                  Assist.: {formatCurrencyBRL(assistenciaStats.valorTotal)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => onNavigate('orcamentos')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-red-200 hover:bg-red-50/50 hover:text-red-800 whitespace-nowrap"
            >
              <Calculator className="h-3.5 w-3.5 text-red-700" />
              <span>Abrir Orçamentos</span>
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Painel Interativo de Equipamentos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Filtre por status, unidade ou pesquise em qualquer campo para agir diretamente sobre
              um patrimônio.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
                      : 'text-slate-600 hover:text-slate-900'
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
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-red-700 focus:outline-none"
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
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={quickFilter}
                onChange={(e) => setQuickFilter(e.target.value)}
                placeholder="Filtrar tabela..."
                className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-red-700 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredQueue.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhum equipamento corresponde aos filtros selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Patrimônio</th>
                  <th className="py-3 px-3 whitespace-nowrap">Protocolo / Período</th>
                  <th className="py-3 px-3 whitespace-nowrap">Equipamento & Descrição</th>
                  <th className="py-3 px-3 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-3 px-3 whitespace-nowrap">Defeito Relatado</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredQueue.map(({ entrada, status }) => (
                  <tr key={entrada.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {entrada.patrimonio}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-xs tabular-nums text-slate-800">
                        {entrada.protocoloEntrada || '—'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {monthLabel(entrada.mes)} / {entrada.ano}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900">{entrada.equipamento}</div>
                      <div className="text-xs text-slate-500 truncate" title={entrada.descricao}>
                        {entrada.descricao}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-slate-900">{entrada.unidade}</div>
                      <div className="text-xs text-slate-500">{entrada.setor}</div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <p className="text-xs text-slate-600 line-clamp-2" title={entrada.defeitoRelatado}>
                        {entrada.defeitoRelatado}
                      </p>
                      {entrada.acompanhaAlgo && (
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          Acomp.: {entrada.acompanhaDescricao}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <StatusBadge status={status} compact />
                      <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
                        {formatDateBR(entrada.updatedAt)}
                      </div>
                      {(entrada.updatedBy || entrada.createdBy) && (
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[140px]">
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
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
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
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors"
                            >
                              <Wrench className="h-3.5 w-3.5" />
                              <span>Assistência</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onSendToSaida(entrada.patrimonio)}
                              title="Registrar Saída de Material"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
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
