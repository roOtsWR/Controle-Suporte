import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import { EQUIPAMENTOS_LIST, formatDateBR, MESES_LIST, STATUS_LABELS } from '../constants/catalogs';
import { getEntradaStatus } from '../services/storage';
import { AppDatabase, EntradaMaterial, EquipmentStatus } from '../types/inventory';
import { ModuleHistoryPanel } from './ModuleHistoryPanel';
import { StatusBadge } from './StatusBadge';

interface EntradaViewProps {
  db: AppDatabase;
  editingEntrada: EntradaMaterial | null;
  onSaveEntrada: (
    data: Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteEntrada: (id: string) => void;
  onSelectForEdit: (entrada: EntradaMaterial | null) => void;
  onClearEditing: () => void;
}

const getInitialForm = () => {
  const now = new Date();
  return {
    ano: String(now.getFullYear()),
    mes: String(now.getMonth() + 1).padStart(2, '0'),
    protocoloEntrada: '',
    equipamento: '',
    patrimonio: '',
    descricao: '',
    unidade: '',
    setor: '',
    defeitoRelatado: '',
    acompanhaAlgo: false,
    acompanhaDescricao: '',
  };
};

export const EntradaView: React.FC<EntradaViewProps> = ({
  db,
  editingEntrada,
  onSaveEntrada,
  onDeleteEntrada,
  onSelectForEdit,
  onClearEditing,
}) => {
  const [form, setForm] = useState(getInitialForm);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const sortedEquipamentos = useMemo(
    () => [...EQUIPAMENTOS_LIST].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    []
  );

  useEffect(() => {
    if (editingEntrada) {
      setForm({
        ano: editingEntrada.ano,
        mes: editingEntrada.mes,
        protocoloEntrada: editingEntrada.protocoloEntrada,
        equipamento: editingEntrada.equipamento,
        patrimonio: editingEntrada.patrimonio,
        descricao: editingEntrada.descricao,
        unidade: editingEntrada.unidade,
        setor: editingEntrada.setor,
        defeitoRelatado: editingEntrada.defeitoRelatado,
        acompanhaAlgo: editingEntrada.acompanhaAlgo,
        acompanhaDescricao: editingEntrada.acompanhaDescricao,
      });
      setErrorMsg('');
    } else {
      setForm(getInitialForm());
    }
  }, [editingEntrada]);

  const currentFormStatus: EquipmentStatus = useMemo(() => {
    if (editingEntrada) {
      return getEntradaStatus(editingEntrada, db);
    }
    if (form.patrimonio.trim()) {
      const dummy: EntradaMaterial = {
        id: 'preview',
        ...form,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      return getEntradaStatus(dummy, db);
    }
    return 'pendente';
  }, [editingEntrada, form, db]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!form.ano.trim() || !form.mes.trim()) {
      setErrorMsg('Informe o Ano e o Mês da movimentação.');
      return;
    }
    if (!form.protocoloEntrada.trim()) {
      setErrorMsg('Informe o Número do Protocolo de Entrada.');
      return;
    }
    if (!form.equipamento.trim()) {
      setErrorMsg('Selecione o Equipamento no menu suspenso.');
      return;
    }
    if (!form.patrimonio.trim()) {
      setErrorMsg('Informe o número de Patrimônio do equipamento.');
      return;
    }
    if (!form.unidade.trim() || !form.setor.trim()) {
      setErrorMsg('Informe a Unidade de origem e o Setor.');
      return;
    }
    if (form.acompanhaAlgo && !form.acompanhaDescricao.trim()) {
      setErrorMsg('Descreva o que acompanha o equipamento ou selecione "Não".');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    const res = await onSaveEntrada(
      {
        ano: form.ano.trim(),
        mes: form.mes.trim(),
        protocoloEntrada: form.protocoloEntrada.trim(),
        equipamento: form.equipamento,
        patrimonio: form.patrimonio.trim(),
        descricao: form.descricao.trim(),
        unidade: form.unidade.trim(),
        setor: form.setor.trim(),
        defeitoRelatado: form.defeitoRelatado.trim(),
        acompanhaAlgo: form.acompanhaAlgo,
        acompanhaDescricao: form.acompanhaAlgo ? form.acompanhaDescricao.trim() : '',
      },
      editingEntrada?.id
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar a entrada.');
      return;
    }

    if (!editingEntrada) {
      setForm(getInitialForm());
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.entradas
      .map((entrada) => ({
        entrada,
        status: getEntradaStatus(entrada, db),
      }))
      .filter(({ entrada, status }) => {
        if (statusFilter !== 'all' && status !== statusFilter) return false;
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
          entrada.acompanhaAlgo ? 'sim' : 'não',
          entrada.acompanhaDescricao,
          entrada.createdBy || '',
          entrada.updatedBy || '',
          STATUS_LABELS[status],
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          new Date(b.entrada.updatedAt).getTime() - new Date(a.entrada.updatedAt).getTime()
      );
  }, [db, searchQuery, statusFilter]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {editingEntrada
                ? `Editando Entrada · Patrimônio ${editingEntrada.patrimonio}`
                : 'Registrar Entrada de Material'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Preencha os dados conforme o protocolo de movimentação recebido entre unidades.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <span className="text-xs font-medium text-slate-600">Status do Equipamento:</span>
              <StatusBadge status={currentFormStatus} compact />
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="entrada-ano" className="block text-xs font-medium text-slate-700 mb-1.5">
                Ano *
              </label>
              <input
                id="entrada-ano"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={form.ano}
                onChange={(e) => setForm((prev) => ({ ...prev, ano: e.target.value }))}
                placeholder="2026"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>

            <div>
              <label htmlFor="entrada-mes" className="block text-xs font-medium text-slate-700 mb-1.5">
                Mês *
              </label>
              <input
                id="entrada-mes"
                type="text"
                list="meses-opcoes"
                value={form.mes}
                onChange={(e) => setForm((prev) => ({ ...prev, mes: e.target.value }))}
                placeholder="01 a 12 ou nome"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
              <datalist id="meses-opcoes">
                {MESES_LIST.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label
                htmlFor="entrada-protocolo"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Nº do Protocolo de Entrada *
              </label>
              <input
                id="entrada-protocolo"
                type="text"
                value={form.protocoloEntrada}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, protocoloEntrada: e.target.value }))
                }
                placeholder="Ex: PE-2026-0155"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>

            <div>
              <label
                htmlFor="entrada-patrimonio"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Patrimônio *
              </label>
              <input
                id="entrada-patrimonio"
                type="text"
                value={form.patrimonio}
                onChange={(e) => setForm((prev) => ({ ...prev, patrimonio: e.target.value }))}
                placeholder="Ex: PAT-10482"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-medium text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="entrada-equipamento"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Equipamento *
              </label>
              <select
                id="entrada-equipamento"
                value={form.equipamento}
                onChange={(e) => setForm((prev) => ({ ...prev, equipamento: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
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
                htmlFor="entrada-unidade"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Unidade (Origem) *
              </label>
              <input
                id="entrada-unidade"
                type="text"
                value={form.unidade}
                onChange={(e) => setForm((prev) => ({ ...prev, unidade: e.target.value }))}
                placeholder="Ex: Unidade Centro"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>

            <div>
              <label htmlFor="entrada-setor" className="block text-xs font-medium text-slate-700 mb-1.5">
                Setor (Onde é utilizado) *
              </label>
              <input
                id="entrada-setor"
                type="text"
                value={form.setor}
                onChange={(e) => setForm((prev) => ({ ...prev, setor: e.target.value }))}
                placeholder="Ex: Secretaria Acadêmica"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label
                htmlFor="entrada-descricao"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Descrição ou Configuração do Equipamento
              </label>
              <textarea
                id="entrada-descricao"
                rows={3}
                value={form.descricao}
                onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
                placeholder="Modelo, nome, memória, processador, capacidade, número de série..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>

            <div>
              <label
                htmlFor="entrada-defeito"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Defeito Relatado
              </label>
              <textarea
                id="entrada-defeito"
                rows={3}
                value={form.defeitoRelatado}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, defeitoRelatado: e.target.value }))
                }
                placeholder="Descreva o defeito informado pela unidade ao entregar o equipamento..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              />
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Acompanha algo?</p>
                <p className="text-xs text-slate-500">
                  Informe se o equipamento chegou com fonte, cabos, controle, maleta ou acessórios.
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
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Não
                </button>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, acompanhaAlgo: true }))}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium border transition-colors ${
                    form.acompanhaAlgo
                      ? 'border-red-700 bg-red-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Sim
                </button>
              </div>
            </div>

            {form.acompanhaAlgo && (
              <div>
                <label
                  htmlFor="entrada-acompanha-desc"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Descreva o que acompanha o equipamento *
                </label>
                <input
                  id="entrada-acompanha-desc"
                  type="text"
                  value={form.acompanhaDescricao}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, acompanhaDescricao: e.target.value }))
                  }
                  placeholder="Ex: Fonte original 65W, cabo de força, controle remoto, mochila..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Regra de status: inicia como <strong>Pendente</strong> · altera para{' '}
              <strong>Assistência</strong> se cadastrado em Assistências · passa para{' '}
              <strong>Concluído</strong> após salvar todos os dados em Saída de Material.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {editingEntrada ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearEditing();
                    setForm(getInitialForm());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Cancelar Edição</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForm(getInitialForm());
                    setErrorMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Limpar</span>
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-5 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {editingEntrada ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Salvar Entrada</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Registros de Entrada de Material ({filteredEntries.length})
            </h3>
            <p className="text-xs text-slate-500">
              Consulte o status atualizado e clique em Editar para alterar qualquer informação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'pendente', label: 'Pendente' },
                  { id: 'assistencia', label: 'Assistência' },
                  { id: 'concluido', label: 'Concluído' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar em entradas..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhuma entrada encontrada. Preencha o formulário acima para registrar a primeira entrada.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Ano / Mês</th>
                  <th className="py-3 px-3 whitespace-nowrap">Protocolo</th>
                  <th className="py-3 px-3 whitespace-nowrap">Patrimônio</th>
                  <th className="py-3 px-3 whitespace-nowrap">Equipamento / Descrição</th>
                  <th className="py-3 px-3 whitespace-nowrap">Unidade / Setor</th>
                  <th className="py-3 px-3 whitespace-nowrap">Defeito & Acessórios</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredEntries.map(({ entrada, status }) => (
                  <tr
                    key={entrada.id}
                    className={`transition-colors ${
                      editingEntrada?.id === entrada.id ? 'bg-red-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {entrada.mes}/{entrada.ano}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                      {entrada.protocoloEntrada}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {entrada.patrimonio}
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900">{entrada.equipamento}</div>
                      <div className="text-xs text-slate-500 truncate" title={entrada.descricao}>
                        {entrada.descricao || 'Sem descrição'}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-slate-900">{entrada.unidade}</div>
                      <div className="text-xs text-slate-500">{entrada.setor}</div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="text-xs text-slate-700 line-clamp-2">
                        {entrada.defeitoRelatado || 'Não informado'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        Acompanha:{' '}
                        {entrada.acompanhaAlgo ? `Sim (${entrada.acompanhaDescricao})` : 'Não'}
                      </div>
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
                          onClick={() => {
                            onSelectForEdit(entrada);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        {confirmDeleteId === entrada.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteEntrada(entrada.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entrada.id)}
                            aria-label="Excluir entrada"
                            className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
      </section>

      <ModuleHistoryPanel
        title="Entrada de Material"
        entries={db.historico.filter((h) => h.module === 'entrada')}
      />
    </div>
  );
};
