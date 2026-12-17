import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpFromLine, Check, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  ASSISTENCIAS_TECNICAS_LIST,
  formatCurrencyBRL,
  formatDateBR,
  getTodayISO,
} from '../constants/catalogs';
import { lookupEntradaByPatrimonio } from '../services/storage';
import {
  AppDatabase,
  AssistenciaRecord,
  SituacaoConserto,
  SituacaoServico,
} from '../types/inventory';
import { ModuleHistoryPanel } from './ModuleHistoryPanel';

interface AssistenciasViewProps {
  db: AppDatabase;
  prefillPatrimonio?: string;
  editingAssistencia: AssistenciaRecord | null;
  onSaveAssistencia: (
    data: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAssistencia: (id: string) => void;
  onSelectForEdit: (item: AssistenciaRecord | null) => void;
  onClearEditing: () => void;
  onSendToSaida: (patrimonio: string) => void;
}

const getInitialAssistenciaForm = () => ({
  patrimonio: '',
  equipamento: '',
  descricao: '',
  unidade: '',
  setor: '',
  dataEnvio: getTodayISO(),
  ordemServico: '',
  assistenciaTecnica: '',
  valorServico: '',
  descricaoServico: '',
  dataAutorizacao: '',
  dataRecebimento: '',
  situacaoConserto: 'Conserto realizado' as SituacaoConserto,
  situacaoServico: 'Na autorizada' as SituacaoServico,
});

export const AssistenciasView: React.FC<AssistenciasViewProps> = ({
  db,
  prefillPatrimonio,
  editingAssistencia,
  onSaveAssistencia,
  onDeleteAssistencia,
  onSelectForEdit,
  onClearEditing,
  onSendToSaida,
}) => {
  const [form, setForm] = useState(getInitialAssistenciaForm);
  const [searchQuery, setSearchQuery] = useState('');
  const [situacaoFilter, setSituacaoFilter] = useState<'all' | SituacaoServico>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const applyPatrimonioLookup = (patValue: string) => {
    const found = lookupEntradaByPatrimonio(patValue, db);
    if (found) {
      setForm((prev) => ({
        ...prev,
        patrimonio: patValue,
        equipamento: found.equipamento,
        descricao: found.descricao,
        unidade: found.unidade,
        setor: found.setor,
      }));
    } else {
      setForm((prev) => ({ ...prev, patrimonio: patValue }));
    }
  };

  useEffect(() => {
    if (editingAssistencia) {
      setForm({
        patrimonio: editingAssistencia.patrimonio,
        equipamento: editingAssistencia.equipamento,
        descricao: editingAssistencia.descricao,
        unidade: editingAssistencia.unidade,
        setor: editingAssistencia.setor,
        dataEnvio: editingAssistencia.dataEnvio,
        ordemServico: editingAssistencia.ordemServico,
        assistenciaTecnica: editingAssistencia.assistenciaTecnica,
        valorServico: editingAssistencia.valorServico,
        descricaoServico: editingAssistencia.descricaoServico,
        dataAutorizacao: editingAssistencia.dataAutorizacao,
        dataRecebimento: editingAssistencia.dataRecebimento,
        situacaoConserto: editingAssistencia.situacaoConserto,
        situacaoServico: editingAssistencia.situacaoServico,
      });
      setErrorMsg('');
    } else {
      const next = getInitialAssistenciaForm();
      if (prefillPatrimonio) {
        const found = lookupEntradaByPatrimonio(prefillPatrimonio, db);
        next.patrimonio = prefillPatrimonio;
        if (found) {
          next.equipamento = found.equipamento;
          next.descricao = found.descricao;
          next.unidade = found.unidade;
          next.setor = found.setor;
        }
      }
      setForm(next);
    }
  }, [editingAssistencia, prefillPatrimonio, db]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!form.patrimonio.trim()) {
      setErrorMsg('Informe o Patrimônio do equipamento.');
      return;
    }
    if (!form.equipamento.trim() || !form.unidade.trim() || !form.setor.trim()) {
      setErrorMsg(
        'Preencha Equipamento, Unidade e Setor (informe um patrimônio da Entrada para preenchimento automático).'
      );
      return;
    }
    if (!form.assistenciaTecnica.trim()) {
      setErrorMsg('Selecione a Assistência Técnica no menu suspenso.');
      return;
    }
    if (!form.dataEnvio.trim()) {
      setErrorMsg('Informe a Data de Envio para a assistência.');
      return;
    }

    setErrorMsg('');
    setSaving(true);
    const res = await onSaveAssistencia(
      {
        patrimonio: form.patrimonio.trim(),
        equipamento: form.equipamento.trim(),
        descricao: form.descricao.trim(),
        unidade: form.unidade.trim(),
        setor: form.setor.trim(),
        dataEnvio: form.dataEnvio,
        ordemServico: form.ordemServico.trim(),
        assistenciaTecnica: form.assistenciaTecnica,
        valorServico: form.valorServico.trim(),
        descricaoServico: form.descricaoServico.trim(),
        dataAutorizacao: form.dataAutorizacao,
        dataRecebimento: form.dataRecebimento,
        situacaoConserto: form.situacaoConserto,
        situacaoServico: form.situacaoServico,
      },
      editingAssistencia?.id
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível salvar a assistência.');
      return;
    }

    if (!editingAssistencia) {
      setForm(getInitialAssistenciaForm());
    }
  };

  const filteredAssistencias = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.assistencias
      .filter((a) => {
        if (situacaoFilter !== 'all' && a.situacaoServico !== situacaoFilter) return false;
        if (!q) return true;
        const fields = [
          a.patrimonio,
          a.equipamento,
          a.descricao,
          a.unidade,
          a.setor,
          a.dataEnvio,
          a.ordemServico,
          a.assistenciaTecnica,
          a.valorServico,
          a.descricaoServico,
          a.dataAutorizacao,
          a.dataRecebimento,
          a.situacaoConserto,
          a.situacaoServico,
          a.createdBy || '',
          a.updatedBy || '',
        ];
        return fields.some((f) => f.toLowerCase().includes(q));
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [db.assistencias, searchQuery, situacaoFilter]);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {editingAssistencia
              ? `Editando Assistência · Patrimônio ${editingAssistencia.patrimonio}`
              : 'Enviar / Registrar Equipamento em Assistência Técnica'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Informe o patrimônio cadastrado na Entrada para preencher equipamento, descrição, unidade
            e setor automaticamente. O status na Entrada mudará para <strong>Assistência</strong>.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="assist-patrimonio"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Patrimônio (Auto-preenchimento) *
              </label>
              <input
                id="assist-patrimonio"
                type="text"
                list="assist-patrimonios-list"
                value={form.patrimonio}
                onChange={(e) => applyPatrimonioLookup(e.target.value)}
                placeholder="Digite ou selecione..."
                className="w-full rounded-lg border border-blue-300 bg-blue-50/30 px-3 py-2 font-mono text-sm font-semibold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <datalist id="assist-patrimonios-list">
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
                htmlFor="assist-equipamento"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Equipamento *
              </label>
              <input
                id="assist-equipamento"
                type="text"
                value={form.equipamento}
                onChange={(e) => setForm((prev) => ({ ...prev, equipamento: e.target.value }))}
                placeholder="Auto-preenchido"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="assist-unidade"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Unidade *
              </label>
              <input
                id="assist-unidade"
                type="text"
                value={form.unidade}
                onChange={(e) => setForm((prev) => ({ ...prev, unidade: e.target.value }))}
                placeholder="Auto-preenchida"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="assist-setor" className="block text-xs font-medium text-slate-700 mb-1.5">
                Setor *
              </label>
              <input
                id="assist-setor"
                type="text"
                value={form.setor}
                onChange={(e) => setForm((prev) => ({ ...prev, setor: e.target.value }))}
                placeholder="Auto-preenchido"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="assist-descricao"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Descrição / Configuração
            </label>
            <input
              id="assist-descricao"
              type="text"
              value={form.descricao}
              onChange={(e) => setForm((prev) => ({ ...prev, descricao: e.target.value }))}
              placeholder="Auto-preenchida pela entrada"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="assist-tecnica"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Assistência Técnica *
              </label>
              <select
                id="assist-tecnica"
                value={form.assistenciaTecnica}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, assistenciaTecnica: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-700/15"
              >
                <option value="">Selecione a assistência...</option>
                {ASSISTENCIAS_TECNICAS_LIST.map((nome) => (
                  <option key={nome} value={nome}>
                    {nome}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="assist-os" className="block text-xs font-medium text-slate-700 mb-1.5">
                Ordem de Serviço (OS)
              </label>
              <input
                id="assist-os"
                type="text"
                value={form.ordemServico}
                onChange={(e) => setForm((prev) => ({ ...prev, ordemServico: e.target.value }))}
                placeholder="Ex: OS-88412"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="assist-valor" className="block text-xs font-medium text-slate-700 mb-1.5">
                Valor do Serviço (R$)
              </label>
              <input
                id="assist-valor"
                type="text"
                value={form.valorServico}
                onChange={(e) => setForm((prev) => ({ ...prev, valorServico: e.target.value }))}
                placeholder="Ex: 450,00"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="assist-envio" className="block text-xs font-medium text-slate-700 mb-1.5">
                Data de Envio *
              </label>
              <input
                id="assist-envio"
                type="date"
                value={form.dataEnvio}
                onChange={(e) => setForm((prev) => ({ ...prev, dataEnvio: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="assist-autorizacao"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Data da Autorização
              </label>
              <input
                id="assist-autorizacao"
                type="date"
                value={form.dataAutorizacao}
                onChange={(e) => setForm((prev) => ({ ...prev, dataAutorizacao: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="assist-recebimento"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Data de Recebimento
              </label>
              <input
                id="assist-recebimento"
                type="date"
                value={form.dataRecebimento}
                onChange={(e) => setForm((prev) => ({ ...prev, dataRecebimento: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="assist-situacao-conserto"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Situação do Conserto *
              </label>
              <select
                id="assist-situacao-conserto"
                value={form.situacaoConserto}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    situacaoConserto: e.target.value as SituacaoConserto,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Conserto realizado">Conserto realizado</option>
                <option value="Sem conserto">Sem conserto</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="assist-situacao-servico"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Situação do Serviço *
              </label>
              <select
                id="assist-situacao-servico"
                value={form.situacaoServico}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    situacaoServico: e.target.value as SituacaoServico,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Na autorizada">Na autorizada</option>
                <option value="Recebido">Recebido</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="assist-desc-servico"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Descrição do Serviço
            </label>
            <textarea
              id="assist-desc-servico"
              rows={3}
              value={form.descricaoServico}
              onChange={(e) => setForm((prev) => ({ ...prev, descricaoServico: e.target.value }))}
              placeholder="Diagnóstico técnico, peças trocadas ou laudo da assistência..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Equipamentos salvos aqui aparecem com status <strong>Assistência</strong> na Entrada de
              Material até terem sua devolução concluída na Saída.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {editingAssistencia ? (
                <button
                  type="button"
                  onClick={() => {
                    onClearEditing();
                    setForm(getInitialAssistenciaForm());
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Cancelar Edição</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForm(getInitialAssistenciaForm());
                    setErrorMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                {editingAssistencia ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>Salvar Alterações</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Salvar Assistência</span>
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
              Equipamentos em Assistência ({filteredAssistencias.length})
            </h3>
            <p className="text-xs text-slate-500">
              Acompanhe autorizações, prazos, valores e recebimentos das autorizadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'Na autorizada', label: 'Na autorizada' },
                  { id: 'Recebido', label: 'Recebido' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSituacaoFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    situacaoFilter === tab.id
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
                placeholder="Pesquisar assistência, OS..."
                className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredAssistencias.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhum atendimento em assistência registrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Patrimônio</th>
                  <th className="py-3 px-3 whitespace-nowrap">Equipamento / Unidade</th>
                  <th className="py-3 px-3 whitespace-nowrap">Assistência / OS</th>
                  <th className="py-3 px-3 whitespace-nowrap">Datas (Envio / Aut. / Rec.)</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right">Valor</th>
                  <th className="py-3 px-3 whitespace-nowrap">Situação</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredAssistencias.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {item.patrimonio}
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900">{item.equipamento}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {item.unidade} · {item.setor}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <div className="font-medium text-slate-900">{item.assistenciaTecnica}</div>
                      <div className="font-mono text-xs text-slate-500">
                        OS: {item.ordemServico || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      <div>Envio: {formatDateBR(item.dataEnvio)}</div>
                      <div className="text-[11px] text-slate-500">
                        Aut: {formatDateBR(item.dataAutorizacao)} · Rec:{' '}
                        {formatDateBR(item.dataRecebimento)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs font-medium tabular-nums text-slate-900 text-right whitespace-nowrap">
                      {item.valorServico ? formatCurrencyBRL(item.valorServico) : '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                          item.situacaoServico === 'Recebido'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-blue-200 bg-blue-50 text-blue-800'
                        }`}
                      >
                        {item.situacaoServico}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-1">{item.situacaoConserto}</div>
                      {(item.updatedBy || item.createdBy) && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Por: {item.updatedBy || item.createdBy}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectForEdit(item);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSendToSaida(item.patrimonio)}
                          title="Enviar para Saída de Material"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <ArrowUpFromLine className="h-3.5 w-3.5" />
                          <span>Saída</span>
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteAssistencia(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label="Excluir assistência"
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
        title="Assistências"
        entries={db.historico.filter((h) => h.module === 'assistencias')}
      />
    </div>
  );
};
