import React, { useMemo, useState } from 'react';
import { ArrowRight, Eye, History, Search, X } from 'lucide-react';
import {
  formatCurrencyBRL,
  formatDateBR,
  formatRecordIdentifier,
} from '../constants/catalogs';
import { formatDateTimeBR, getEntradaStatus, searchAllDatabase } from '../services/storage';
import {
  AppDatabase,
  EquipmentStatus,
  GlobalSearchMatch,
  HistoryAction,
  HistoryEntry,
  HistoryModule,
  OrcamentoItem,
  OrcamentoRecord,
} from '../types/inventory';
import { PreviewField, RecordPreviewModal } from './RecordPreviewModal';
import { StatusBadge } from './StatusBadge';

interface GlobalSearchViewProps {
  db: AppDatabase;
  query: string;
  onChangeQuery: (q: string) => void;
  onOpenMatch: (match: GlobalSearchMatch) => void;
}

type SearchTab = 'registros' | 'historico';

const MODULE_ORDER: { id: HistoryModule; label: string }[] = [
  { id: 'entrada', label: 'Entrada de Equipamento' },
  { id: 'devolucao', label: 'Devolução' },
  { id: 'saida', label: 'Saída de Equipamentos' },
  { id: 'protocoloEnvio', label: 'Protocolo de envio' },
  { id: 'assistencias', label: 'Assistências' },
  { id: 'orcamentos', label: 'Orçamentos' },
];

const MODULE_FILTERS: { id: 'all' | HistoryModule; label: string }[] = [
  { id: 'all', label: 'Todos os Módulos' },
  ...MODULE_ORDER,
];

const ACTION_LABELS: Record<HistoryAction, string> = {
  criado: 'Criado',
  editado: 'Editado',
  excluido: 'Excluído',
};

const ACTION_STYLES: Record<HistoryAction, string> = {
  criado:
    'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
  editado:
    'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
  excluido:
    'border-red-200 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300',
};

const MODULE_LABEL_MAP: Record<HistoryModule, string> = {
  entrada: 'Entrada de Equipamento',
  devolucao: 'Devolução',
  saida: 'Saída de Equipamentos',
  protocoloEnvio: 'Protocolo de envio',
  assistencias: 'Assistências',
  orcamentos: 'Orçamentos',
};

function getOrcamentoPreviewStage(orc: OrcamentoRecord) {
  if (orc.autorizadoFornecedor) {
    return {
      label: 'Autorizado',
      className:
        'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  if (orc.autorizadoRegional) {
    return {
      label: 'Liberar Fornecedor',
      className:
        'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300',
    };
  }
  if (orc.enviadoEmail) {
    return {
      label: 'Aguardando Regional',
      className:
        'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300',
    };
  }
  return {
    label: 'Aguardando Envio',
    className:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300',
  };
}

function getOrcamentoPreviewItems(orc: OrcamentoRecord): OrcamentoItem[] | undefined {
  if (orc.itens && orc.itens.length > 0) return orc.itens;
  if (orc.descricao || orc.valorUnitario || orc.valor) {
    return [
      {
        id: orc.id,
        descricao: orc.descricao || '—',
        quantidade: orc.quantidade || '1',
        valorUnitario: orc.valorUnitario || orc.valor || '—',
        subtotal: orc.valor || '—',
      },
    ];
  }
  return undefined;
}

function buildSearchPreviewData(match: GlobalSearchMatch, db: AppDatabase) {
  if (match.module === 'entrada') {
    const rec = db.entradas.find((item) => item.id === match.id);
    if (rec) {
      const status = getEntradaStatus(rec, db);
      return {
        moduleLabel: 'Entrada de Equipamento',
        title: `${rec.equipamento} · ${formatRecordIdentifier(rec.patrimonio, rec.numeroSerie)}`,
        subtitle: `Protocolo ${rec.protocoloEntrada || '—'} · ${rec.unidade || '—'} (${rec.setor || '—'})`,
        badge: <StatusBadge status={status} compact />,
        fields: [
          { label: 'Ano / Mês', value: `${rec.ano || '—'} / ${rec.mes || '—'}`, mono: true },
          {
            label: 'Data de Entrada',
            value: rec.dataEntrada ? formatDateBR(rec.dataEntrada) : formatDateBR(rec.createdAt),
            mono: true,
          },
          { label: 'Protocolo de Entrada', value: rec.protocoloEntrada || '—', mono: true },
          { label: 'Patrimônio', value: rec.patrimonio || '—', mono: true },
          { label: 'Número de Série', value: rec.numeroSerie || '—', mono: true },
          { label: 'Nome do Computador', value: rec.nomeComputador || '—', mono: true },
          { label: 'Equipamento', value: rec.equipamento || '—' },
          {
            label: 'Unidade / Setor',
            value: `${rec.unidade || '—'} · ${rec.setor || '—'}`,
          },
          {
            label: 'Acompanha Algo',
            value: rec.acompanhaAlgo ? `Sim${rec.acompanhaDescricao ? ` — ${rec.acompanhaDescricao}` : ''}` : 'Não',
            fullWidth: true,
          },
          {
            label: 'Descrição / Configuração',
            value: rec.descricao || 'Não informado',
            fullWidth: true,
          },
          {
            label: 'Defeito Relatado',
            value: rec.defeitoRelatado || 'Não informado',
            fullWidth: true,
          },
        ] as PreviewField[],
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  if (match.module === 'devolucao') {
    const rec = db.devolucoes.find((item) => item.id === match.id);
    if (rec) {
      return {
        moduleLabel: 'Devolução',
        title: `${rec.equipamento} · ${formatRecordIdentifier(rec.patrimonio, rec.numeroSerie)}`,
        subtitle: `Protocolo ${rec.protocoloDevolucao || '—'} · ${rec.unidade || '—'} (${rec.setor || '—'})`,
        badge: <StatusBadge status="devolucao" compact />,
        fields: [
          { label: 'Ano / Mês', value: `${rec.ano || '—'} / ${rec.mes || '—'}`, mono: true },
          { label: 'Protocolo de Devolução', value: rec.protocoloDevolucao || '—', mono: true },
          { label: 'Patrimônio', value: rec.patrimonio || '—', mono: true },
          { label: 'Número de Série', value: rec.numeroSerie || '—', mono: true },
          { label: 'Equipamento', value: rec.equipamento || '—' },
          {
            label: 'Unidade / Setor',
            value: `${rec.unidade || '—'} · ${rec.setor || '—'}`,
          },
          {
            label: 'Acompanha Algo',
            value: rec.acompanhaAlgo ? `Sim${rec.acompanhaDescricao ? ` — ${rec.acompanhaDescricao}` : ''}` : 'Não',
            fullWidth: true,
          },
          {
            label: 'Descrição / Configuração',
            value: rec.descricao || 'Não informado',
            fullWidth: true,
          },
          {
            label: 'Motivo da Devolução',
            value: rec.motivoDevolucao || 'Não informado',
            fullWidth: true,
          },
        ] as PreviewField[],
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  if (match.module === 'saida') {
    const rec = db.saidas.find((item) => item.id === match.id);
    if (rec) {
      return {
        moduleLabel: 'Saída de Equipamentos',
        title: `${rec.equipamento} · ${formatRecordIdentifier(rec.patrimonio, rec.numeroSerie)}`,
        subtitle: `Protocolo ${rec.protocoloSaida || '—'} · ${rec.unidade || '—'} (${rec.setor || '—'})`,
        badge: <StatusBadge status="concluido" compact />,
        fields: [
          { label: 'Protocolo de Saída', value: rec.protocoloSaida || '—', mono: true },
          { label: 'Data da Saída', value: formatDateBR(rec.dataSaida), mono: true },
          { label: 'Patrimônio', value: rec.patrimonio || '—', mono: true },
          { label: 'Número de Série', value: rec.numeroSerie || '—', mono: true },
          { label: 'Equipamento', value: rec.equipamento || '—' },
          {
            label: 'Unidade / Setor',
            value: `${rec.unidade || '—'} · ${rec.setor || '—'}`,
          },
          {
            label: 'Responsável pelo Conserto',
            value: rec.responsavelConserto || '—',
            fullWidth: true,
          },
          {
            label: 'Descrição / Configuração',
            value: rec.descricao || 'Não informado',
            fullWidth: true,
          },
          {
            label: 'Serviço Executado',
            value: rec.servicoExecutado || 'Não informado',
            fullWidth: true,
          },
        ] as PreviewField[],
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  if (match.module === 'assistencias') {
    const rec = db.assistencias.find((item) => item.id === match.id);
    if (rec) {
      return {
        moduleLabel: 'Assistência Técnica',
        title: `OS ${rec.ordemServico || '—'} · ${formatRecordIdentifier(rec.patrimonio, rec.numeroSerie)}`,
        subtitle: `${rec.assistenciaTecnica} · ${rec.equipamento || 'Equipamento não informado'}`,
        badge: (
          <span
            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${
              rec.situacaoServico === 'Recebido'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300'
            }`}
          >
            {rec.situacaoServico}
          </span>
        ),
        fields: [
          { label: 'Patrimônio', value: rec.patrimonio || '—', mono: true },
          { label: 'Número de Série', value: rec.numeroSerie || '—', mono: true },
          { label: 'Ordem de Serviço', value: rec.ordemServico || '—', mono: true },
          { label: 'Assistência Técnica', value: rec.assistenciaTecnica || '—' },
          { label: 'Equipamento', value: rec.equipamento || '—' },
          {
            label: 'Unidade / Setor',
            value: `${rec.unidade || '—'} · ${rec.setor || '—'}`,
          },
          {
            label: 'Valor do Serviço',
            value: rec.valorServico ? formatCurrencyBRL(rec.valorServico) : '—',
            mono: true,
          },
          { label: 'Data de Envio', value: formatDateBR(rec.dataEnvio), mono: true },
          {
            label: 'Data de Autorização',
            value: formatDateBR(rec.dataAutorizacao),
            mono: true,
          },
          {
            label: 'Data de Recebimento',
            value: formatDateBR(rec.dataRecebimento),
            mono: true,
          },
          { label: 'Situação do Conserto', value: rec.situacaoConserto },
          ...(rec.descricao
            ? [
                {
                  label: 'Descrição do Equipamento',
                  value: rec.descricao,
                  fullWidth: true,
                },
              ]
            : []),
          {
            label: 'Descrição do Serviço',
            value: rec.descricaoServico || 'Não informado',
            fullWidth: true,
          },
        ] as PreviewField[],
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  if (match.module === 'orcamentos') {
    const rec = db.orcamentos.find((item) => item.id === match.id);
    if (rec) {
      const stage = getOrcamentoPreviewStage(rec);
      return {
        moduleLabel: 'Orçamento / Cotação',
        title: `${rec.tipoOrdem || 'Ordem de Serviço'} · ${rec.ordemServico || 'S/N'}${rec.cotacaoNumero ? ` · Cot. ${rec.cotacaoNumero}` : ''}`,
        subtitle: rec.fornecedor || 'Fornecedor não informado',
        badge: (
          <span
            className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${stage.className}`}
          >
            {stage.label}
          </span>
        ),
        fields: [
          { label: 'Tipo de Ordem', value: rec.tipoOrdem || 'Ordem de Serviço' },
          { label: 'Data', value: formatDateBR(rec.data), mono: true },
          { label: 'Nº Ordem (OS / OC)', value: rec.ordemServico || 'S/N', mono: true },
          { label: 'Cotação Nº', value: rec.cotacaoNumero || '—', mono: true },
          { label: 'Solicitante', value: rec.solicitante || '—' },
          { label: 'Responsável', value: rec.responsavel || '—' },
          { label: 'Unidade', value: rec.unidade || '—' },
          { label: 'CNPJ', value: rec.cnpj || '—', mono: true },
          { label: 'Setor', value: rec.setor || '—' },
          { label: 'Fornecedor', value: rec.fornecedor || '—' },
          { label: 'Patrimônio', value: rec.patrimonio || '—', mono: true },
          { label: 'Número de Série', value: rec.numeroSerie || '—', mono: true },
          {
            label: 'Frete',
            value: rec.frete ? formatCurrencyBRL(rec.frete) : 'R$ 0,00',
            mono: true,
          },
          {
            label: 'Valor Total',
            value: rec.valor ? formatCurrencyBRL(rec.valor) : '—',
            mono: true,
          },
          { label: 'Enviado por E-mail', value: rec.enviadoEmail ? 'Sim' : 'Pendente' },
          {
            label: 'Autorização Regional',
            value: rec.autorizadoRegional ? 'Autorizado' : 'Pendente',
          },
          {
            label: 'Autorização Fornecedor',
            value: rec.autorizadoFornecedor ? 'Autorizado' : 'Pendente',
          },
        ] as PreviewField[],
        orcamentoItems: getOrcamentoPreviewItems(rec),
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  if (match.module === 'protocoloEnvio') {
    const rec = db.protocolosEnvio.find((item) => item.id === match.id);
    if (rec) {
      const filledItems = (rec.items || []).filter(
        (it) =>
          it.material.trim() ||
          it.configuracao.trim() ||
          it.servicoExecutado.trim() ||
          it.numeroPatrimonio.trim()
      );
      return {
        moduleLabel: 'Protocolo de Envio',
        title: `Protocolo Nº ${rec.protocolCode || 'S/N'}`,
        subtitle: `${rec.sedeRemetente || 'Remetente'} → ${rec.sedeDestino || 'Destino'}`,
        badge: (
          <span className="inline-block rounded-md border border-slate-300 bg-slate-200/70 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
            {filledItems.length} {filledItems.length === 1 ? 'item' : 'itens'}
          </span>
        ),
        fields: [
          { label: 'Protocolo Nº', value: rec.protocolCode || '—', mono: true },
          {
            label: 'Data / Hora de Emissão',
            value: formatDateTimeBR(rec.createdAtISO || rec.createdAt),
            mono: true,
          },
          { label: 'Unidade Remetente', value: rec.sedeRemetente || '—' },
          { label: 'Unidade Destino', value: rec.sedeDestino || '—' },
          { label: 'Responsável pela Confecção', value: rec.createdByName || '—' },
          { label: 'Motorista do Malote', value: rec.motoristaName || '—' },
          {
            label: 'Observações',
            value: rec.observacoes || 'Nenhuma observação informada',
            fullWidth: true,
          },
        ] as PreviewField[],
        protocolItems: filledItems,
        footerMeta:
          rec.updatedBy || rec.createdBy
            ? `Última atualização em ${formatDateBR(rec.updatedAt)} por ${rec.updatedBy || rec.createdBy}`
            : undefined,
      };
    }
  }

  return {
    moduleLabel: match.moduleLabel,
    title: match.title,
    subtitle: match.subtitle,
    fields: match.matchedFields.map((mf) => ({
      label: mf.label,
      value: mf.value,
      fullWidth: mf.value.length > 60,
    })),
    footerMeta: `Atualizado em ${formatDateTimeBR(match.updatedAt)}`,
  };
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  db,
  query,
  onChangeQuery,
  onOpenMatch,
}) => {
  const [activeTab, setActiveTab] = useState<SearchTab>('registros');
  const [moduleFilter, setModuleFilter] = useState<'all' | HistoryModule>('all');
  const [actionFilter, setActionFilter] = useState<'all' | HistoryAction>('all');
  const [previewMatch, setPreviewMatch] = useState<GlobalSearchMatch | null>(null);

  const allMatches = useMemo(() => searchAllDatabase(db, query), [db, query]);

  const filteredMatches = useMemo(() => {
    if (moduleFilter === 'all') return allMatches;
    return allMatches.filter((m) => m.module === moduleFilter);
  }, [allMatches, moduleFilter]);

  const historyMatchesAllModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.historico
      .filter((entry) => {
        if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
        if (!q) return true;
        const formattedTime = formatDateTimeBR(entry.timestamp).toLowerCase();
        const moduleLabel = (MODULE_LABEL_MAP[entry.module] || '').toLowerCase();
        if (
          entry.recordTitle.toLowerCase().includes(q) ||
          ACTION_LABELS[entry.action].toLowerCase().includes(q) ||
          (entry.performedBy || '').toLowerCase().includes(q) ||
          moduleLabel.includes(q) ||
          formattedTime.includes(q)
        ) {
          return true;
        }
        return entry.changes.some(
          (c) =>
            c.field.toLowerCase().includes(q) ||
            c.from.toLowerCase().includes(q) ||
            c.to.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [db.historico, query, actionFilter]);

  const filteredHistory = useMemo(() => {
    if (moduleFilter === 'all') return historyMatchesAllModules;
    return historyMatchesAllModules.filter((entry) => entry.module === moduleFilter);
  }, [historyMatchesAllModules, moduleFilter]);

  const groupedHistory = useMemo(() => {
    const groups = new Map<HistoryModule, HistoryEntry[]>();
    for (const entry of filteredHistory) {
      const list = groups.get(entry.module) ?? [];
      list.push(entry);
      groups.set(entry.module, list);
    }
    return MODULE_ORDER.filter((mod) => groups.has(mod.id)).map((mod) => ({
      module: mod.id,
      label: mod.label,
      entries: groups.get(mod.id)!,
    }));
  }, [filteredHistory]);

  const totalRecords =
    db.entradas.length +
    db.devolucoes.length +
    db.saidas.length +
    db.protocolosEnvio.length +
    db.assistencias.length +
    db.orcamentos.length;

  const previewData = useMemo(
    () => (previewMatch ? buildSearchPreviewData(previewMatch, db) : null),
    [previewMatch, db]
  );

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-5 sm:p-6">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Pesquisa Geral &amp; Histórico
              </h2>
              <p className="text-sm text-slate-600 dark:text-neutral-400 mt-1">
                {activeTab === 'registros'
                  ? 'Busque simultaneamente em todos os campos salvos: patrimônio, protocolo, equipamento, unidade, setor, defeito, assistência, ordem de serviço, cotação e responsável.'
                  : 'Consulte tudo o que foi criado, editado ou excluído no sistema, separado por menu. Use a busca acima para filtrar por patrimônio, protocolo, campo ou colaborador.'}
              </p>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1 self-start shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('registros')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'registros'
                    ? 'bg-salta-700 text-white'
                    : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                <span>Registros</span>
                {query.trim() && (
                  <span className="font-mono tabular-nums opacity-80">({allMatches.length})</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('historico')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'historico'
                    ? 'bg-salta-700 text-white'
                    : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span>Histórico de Alterações</span>
                <span className="font-mono tabular-nums opacity-80">
                  ({historyMatchesAllModules.length})
                </span>
              </button>
            </div>
          </div>

          <div className="max-w-3xl space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-neutral-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => onChangeQuery(e.target.value)}
                autoFocus
                placeholder={
                  activeTab === 'registros'
                    ? 'Digite qualquer termo (ex: PAT-10482, Dell, Prodigital, Secretaria, OS-88412...)'
                    : 'Filtrar alterações (ex: patrimônio, protocolo, colaborador, campo alterado...)'
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 dark:border-neutral-700 dark:bg-neutral-950 py-2.5 pl-10 pr-10 text-sm text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 focus:border-salta-700 focus:outline-none focus:ring-2 focus:ring-salta-700/15"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onChangeQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:text-neutral-500 dark:hover:text-neutral-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {MODULE_FILTERS.map((mod) => {
                const count =
                  activeTab === 'registros'
                    ? mod.id === 'all'
                      ? allMatches.length
                      : allMatches.filter((m) => m.module === mod.id).length
                    : mod.id === 'all'
                      ? historyMatchesAllModules.length
                      : historyMatchesAllModules.filter((h) => h.module === mod.id).length;
                const active = moduleFilter === mod.id;
                const showCount = activeTab === 'historico' || Boolean(query.trim());
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setModuleFilter(mod.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-salta-700 text-white'
                        : 'bg-slate-200 text-slate-700 hover:bg-salta-50 hover:text-salta-800 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 dark:hover:text-white'
                    }`}
                  >
                    {mod.label}
                    {showCount ? (
                      <span className="ml-1.5 font-mono tabular-nums opacity-75">({count})</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {activeTab === 'historico' && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                  Ação:
                </span>
                <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200 dark:bg-neutral-950 p-1">
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'editado', label: 'Editados' },
                      { id: 'criado', label: 'Criados' },
                      { id: 'excluido', label: 'Excluídos' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActionFilter(item.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        actionFilter === item.id
                          ? 'bg-slate-900 text-white dark:bg-neutral-700 dark:text-white'
                          : 'text-slate-700 hover:text-slate-900 dark:text-neutral-300 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {activeTab === 'registros' ? (
        !query.trim() ? (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
            <Search className="mx-auto h-8 w-8 text-slate-400 dark:text-neutral-500" />
            <p className="mt-3 text-sm font-medium text-slate-900 dark:text-neutral-100">
              Digite um termo acima para pesquisar em {totalRecords} registros salvos
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
              A busca analisa todos os campos preenchidos e editados em Entrada, Devolução, Saída,
              Protocolo de envio, Assistências e Orçamentos.
            </p>
          </div>
        ) : filteredMatches.length === 0 ? (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
              Nenhum registro encontrado para &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
              Tente pesquisar por outro número de patrimônio, protocolo, unidade, fornecedor ou
              parte da descrição.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 divide-y divide-slate-300/75 dark:divide-neutral-800 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 bg-slate-200/75 dark:bg-neutral-800/80">
              <span className="text-xs font-medium text-slate-600 dark:text-neutral-400">
                Resultados encontrados:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-neutral-100">
                  {filteredMatches.length}
                </strong>
              </span>
            </div>
            {filteredMatches.map((match) => (
              <div
                key={`${match.module}-${match.id}`}
                className="flex flex-col gap-3 p-5 hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-neutral-400">
                    <span className="font-medium text-salta-700 dark:text-salta-400">
                      {match.moduleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    {match.status &&
                    (match.status === 'pendente' ||
                      match.status === 'assistencia' ||
                      match.status === 'concluido' ||
                      match.status === 'devolucao') ? (
                      <StatusBadge
                        status={match.status as EquipmentStatus | 'devolucao'}
                        compact
                      />
                    ) : match.status ? (
                      <span className="font-medium text-slate-700 dark:text-neutral-300">
                        {match.status}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 truncate">
                    {match.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-neutral-400">{match.subtitle}</p>
                  <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-neutral-400">
                    {match.matchedFields.slice(0, 4).map((mf, idx) => (
                      <span key={`${mf.label}-${idx}`} className="truncate max-w-md">
                        <span className="font-medium text-slate-800 dark:text-neutral-200">
                          {mf.label}:
                        </span>{' '}
                        {mf.value}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewMatch(match)}
                    title="Visualizar detalhes completos antes de editar"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-salta-800 dark:hover:bg-salta-950/60 dark:hover:text-salta-300 transition-colors whitespace-nowrap"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Visualizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMatch(match)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-200/70 px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap"
                  >
                    <span>Abrir / Editar</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : groupedHistory.length === 0 ? (
        <div className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 p-10 text-center">
          <History className="mx-auto h-8 w-8 text-slate-400 dark:text-neutral-500" />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-neutral-100">
            {db.historico.length === 0
              ? 'Nenhuma alteração registrada ainda.'
              : 'Nenhuma alteração corresponde aos filtros atuais.'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Toda criação, edição ou exclusão realizada em qualquer menu aparece aqui automaticamente.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedHistory.map((group) => (
            <section
              key={group.module}
              className="rounded-xl border border-slate-300 bg-slate-100 dark:border-neutral-800 dark:bg-neutral-900 overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-slate-300 dark:border-neutral-800 bg-slate-200/75 dark:bg-neutral-800/80 px-5 py-3">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-neutral-100">
                    {group.label}
                  </h3>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-neutral-400">
                  {group.entries.length}{' '}
                  {group.entries.length === 1 ? 'alteração' : 'alterações'}
                </span>
              </div>

              <div className="divide-y divide-slate-300/75 dark:divide-neutral-800 max-h-[420px] overflow-y-auto">
                {group.entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3.5 space-y-2 hover:bg-slate-200/50 dark:hover:bg-neutral-800/60 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-md border px-2 py-0.5 font-medium whitespace-nowrap ${ACTION_STYLES[entry.action]}`}
                        >
                          {ACTION_LABELS[entry.action]}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-neutral-100">
                          {entry.recordTitle}
                        </span>
                        <span className="text-slate-500 dark:text-neutral-400">
                          · Usuário:{' '}
                          <strong className="font-medium text-slate-700 dark:text-neutral-200">
                            {entry.performedBy || 'Sistema'}
                          </strong>
                        </span>
                      </div>
                      <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-neutral-400 whitespace-nowrap">
                        {formatDateTimeBR(entry.timestamp)}
                      </span>
                    </div>

                    {entry.changes.length > 0 && (
                      <div className="space-y-1 pl-1">
                        {entry.changes.map((chg, idx) => (
                          <div
                            key={`${entry.id}-${chg.field}-${idx}`}
                            className="text-xs text-slate-700 dark:text-neutral-300 flex flex-wrap items-baseline gap-1.5"
                          >
                            <span className="font-medium text-slate-900 dark:text-neutral-100">
                              {chg.field}:
                            </span>
                            {entry.action === 'editado' ? (
                              <>
                                <span className="line-through text-slate-400 dark:text-neutral-500">
                                  {chg.from}
                                </span>
                                <span
                                  className="text-slate-400 dark:text-neutral-500"
                                  aria-hidden="true"
                                >
                                  →
                                </span>
                                <span className="font-medium text-slate-900 dark:text-neutral-100">
                                  {chg.to}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-600 dark:text-neutral-400">
                                {chg.to || chg.from}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <RecordPreviewModal
        open={Boolean(previewMatch && previewData)}
        onClose={() => setPreviewMatch(null)}
        moduleLabel={previewData?.moduleLabel || ''}
        title={previewData?.title || ''}
        subtitle={previewData?.subtitle}
        badge={previewData?.badge}
        fields={previewData?.fields || []}
        protocolItems={previewData?.protocolItems}
        orcamentoItems={previewData?.orcamentoItems}
        footerMeta={previewData?.footerMeta}
        editLabel="Abrir / Editar"
        onEdit={
          previewMatch
            ? () => {
                onOpenMatch(previewMatch);
              }
            : undefined
        }
      />
    </div>
  );
};
