import React from 'react';
import {
  formatCurrencyBRL,
  formatDateBR,
  parseCurrencyValue,
  parseQuantityValue,
} from '../constants/catalogs';
import { OrcamentoItem, OrcamentoTipoOrdem } from '../types/inventory';
import { AntaresLogo } from './AntaresLogo';

export interface OrcamentoPrintableData {
  data: string;
  tipoOrdem: OrcamentoTipoOrdem;
  ordemServico: string;
  fornecedor: string;
  cotacaoNumero: string;
  patrimonio?: string;
  numeroSerie?: string;
  solicitante?: string;
  responsavel?: string;
  setor?: string;
  unidade?: string;
  cnpj?: string;
  quantidade?: string;
  valorUnitario?: string;
  frete?: string;
  descricao?: string;
  itens?: OrcamentoItem[];
  valor: string;
  enviadoEmail: boolean;
  autorizadoRegional: boolean;
  autorizadoFornecedor: boolean;
}

interface OrcamentoDocumentProps {
  data: OrcamentoPrintableData;
}

export const OrcamentoDocument: React.FC<OrcamentoDocumentProps> = ({ data }) => {
  const isCompra = data.tipoOrdem === 'Ordem de Compra';
  const orderLabel = isCompra ? 'ORDEM DE COMPRA' : 'ORDEM DE SERVIÇO';

  const freteNum = parseCurrencyValue(data.frete || '');
  const totalPersistedNum = parseCurrencyValue(data.valor || '');

  const normalizedItems =
    data.itens && data.itens.length > 0
      ? data.itens
      : [
          {
            id: 'item-1',
            descricao: data.descricao || '',
            quantidade: data.quantidade || '1',
            valorUnitario: data.valorUnitario || '',
            subtotal: '',
          },
        ];

  const rowsWithTotals = normalizedItems.map((it) => {
    const qtd = parseQuantityValue(it.quantidade || '') || 1;
    const unit = parseCurrencyValue(it.valorUnitario || '');
    const explicitSub = parseCurrencyValue(it.subtotal || '');
    let lineSubtotal = 0;
    if (unit > 0) {
      lineSubtotal = qtd * unit;
    } else if (explicitSub > 0) {
      lineSubtotal = explicitSub;
    } else if (normalizedItems.length === 1 && totalPersistedNum > 0) {
      lineSubtotal = Math.max(0, totalPersistedNum - freteNum);
    }
    return {
      ...it,
      unitNum: unit,
      lineSubtotal,
    };
  });

  const subtotalItensNum = rowsWithTotals.reduce((acc, r) => acc + r.lineSubtotal, 0);
  const totalFinalNum =
    totalPersistedNum > 0 ? totalPersistedNum : Math.max(0, subtotalItensNum + freteNum);

  const hasEquipmentId = Boolean(
    (data.patrimonio || '').trim() || (data.numeroSerie || '').trim()
  );

  return (
    <div className="protocol-sheet font-protocol bg-white text-black w-[210mm] min-h-[274mm] mx-auto px-8 py-7 shadow-sm border border-slate-300 relative flex flex-col gap-5">
      {/* Header: Logo + Title + Date / Quote */}
      <div className="flex items-start justify-between gap-4 border-b border-black pb-3">
        <div className="shrink-0">
          <AntaresLogo />
        </div>

        <div className="flex-1 flex flex-col items-end text-right">
          <h1 className="font-bold text-[14px] tracking-tight text-black uppercase">
            DOCUMENTO DE ORÇAMENTO · TI
          </h1>
          <p className="text-[11px] text-slate-700 mt-0.5">
            Controle de Solicitação e Cotação
          </p>
          <div className="mt-2.5 flex flex-wrap items-center justify-end gap-x-5 gap-y-1 text-[11.5px]">
            <div>
              <span className="font-bold">Data:</span>{' '}
              <span className="font-mono-tabular">
                {data.data ? formatDateBR(data.data) : '____/____/______'}
              </span>
            </div>
            <div>
              <span className="font-bold">Cotação N°:</span>{' '}
              <span className="font-mono-tabular font-semibold">
                {data.cotacaoNumero?.trim() || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Highlighted ORDEM DE COMPRA or ORDEM DE SERVIÇO Banner */}
      <div className="border-2 border-black bg-slate-100 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`px-3 py-1 text-[13px] font-extrabold tracking-wider uppercase border border-black ${
              isCompra ? 'bg-salta-700 text-white' : 'bg-black text-white'
            }`}
          >
            {orderLabel}
          </span>
          <span className="text-[11px] font-semibold uppercase text-slate-700">
            Documento de orçamento e referência
          </span>
        </div>

        <div className="border border-black bg-white px-3 py-1 min-w-[165px] text-center shrink-0">
          <span className="text-[10px] font-bold uppercase text-slate-600 block leading-tight">
            Nº {isCompra ? 'OC' : 'OS'}
          </span>
          <span className="font-mono-tabular font-extrabold text-[14px] text-black leading-tight">
            {data.ordemServico?.trim() || 'S/N'}
          </span>
        </div>
      </div>

      {/* Identificação da Unidade, CNPJ e Responsáveis */}
      <div className="border border-black">
        <div className="border-b border-black bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide">
          Identificação da Solicitação e Faturamento
        </div>
        <div className="grid grid-cols-12 text-[11.5px]">
          <div className="col-span-5 border-b border-r border-black px-3 py-2">
            <span className="block text-[10px] font-bold uppercase text-slate-600">
              Unidade
            </span>
            <span className="font-semibold text-black">{data.unidade?.trim() || '—'}</span>
          </div>
          <div className="col-span-7 border-b border-black px-3 py-2">
            <span className="block text-[10px] font-bold uppercase text-slate-600">CNPJ</span>
            <span className="font-mono-tabular font-semibold text-black">
              {data.cnpj?.trim() || '—'}
            </span>
          </div>

          <div className="col-span-5 border-b border-r border-black px-3 py-2">
            <span className="block text-[10px] font-bold uppercase text-slate-600">Setor</span>
            <span className="font-medium text-black">{data.setor?.trim() || '—'}</span>
          </div>
          <div className="col-span-7 border-b border-black px-3 py-2">
            <span className="block text-[10px] font-bold uppercase text-slate-600">
              Fornecedor
            </span>
            <span className="font-semibold text-black">
              {data.fornecedor?.trim() || '—'}
            </span>
          </div>

          <div
            className={`col-span-6 border-r border-black px-3 py-2 ${
              hasEquipmentId ? 'border-b' : ''
            }`}
          >
            <span className="block text-[10px] font-bold uppercase text-slate-600">
              Solicitante
            </span>
            <span className="font-medium text-black">{data.solicitante?.trim() || '—'}</span>
          </div>
          <div className={`col-span-6 px-3 py-2 ${hasEquipmentId ? 'border-b border-black' : ''}`}>
            <span className="block text-[10px] font-bold uppercase text-slate-600">
              Responsável
            </span>
            <span className="font-medium text-black">{data.responsavel?.trim() || '—'}</span>
          </div>

          {hasEquipmentId && (
            <>
              <div className="col-span-6 border-r border-black px-3 py-2">
                <span className="block text-[10px] font-bold uppercase text-slate-600">
                  Patrimônio Vinculado
                </span>
                <span className="font-mono-tabular font-semibold text-black">
                  {data.patrimonio?.trim() || '—'}
                </span>
              </div>
              <div className="col-span-6 px-3 py-2">
                <span className="block text-[10px] font-bold uppercase text-slate-600">
                  Número de Série
                </span>
                <span className="font-mono-tabular font-semibold text-black">
                  {data.numeroSerie?.trim() || '—'}
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Tabela de Itens, Descrição e Valores */}
      <div className="border border-black">
        <table className="w-full border-collapse table-fixed text-[11.5px]">
          <thead>
            <tr className="border-b border-black bg-slate-100">
              <th className="w-[7%] border-r border-black py-1.5 px-1.5 text-center font-bold uppercase text-[10.5px]">
                ITEM
              </th>
              <th className="w-[9%] border-r border-black py-1.5 px-1.5 text-center font-bold uppercase text-[10.5px]">
                QTD
              </th>
              <th className="w-[48%] border-r border-black py-1.5 px-3 text-left font-bold uppercase text-[10.5px]">
                DESCRIÇÃO
              </th>
              <th className="w-[18%] border-r border-black py-1.5 px-2 text-right font-bold uppercase text-[10.5px]">
                VALOR UNIT.
              </th>
              <th className="w-[18%] py-1.5 px-2 text-right font-bold uppercase text-[10.5px]">
                SUBTOTAL
              </th>
            </tr>
          </thead>
          <tbody>
            {rowsWithTotals.map((row, idx) => (
              <tr key={row.id || idx} className="border-b border-black align-top">
                <td className="border-r border-black py-2.5 px-1.5 text-center font-mono-tabular text-slate-600">
                  {String(idx + 1).padStart(2, '0')}
                </td>
                <td className="border-r border-black py-2.5 px-1.5 text-center font-mono-tabular font-semibold">
                  {row.quantidade?.trim() || '1'}
                </td>
                <td className="border-r border-black py-2.5 px-3">
                  <div
                    className={`whitespace-pre-wrap break-words leading-relaxed ${
                      rowsWithTotals.length === 1 ? 'min-h-[120px]' : ''
                    }`}
                  >
                    {row.descricao?.trim() || '—'}
                  </div>
                </td>
                <td className="border-r border-black py-2.5 px-2 text-right font-mono-tabular whitespace-nowrap">
                  {row.unitNum > 0 ? formatCurrencyBRL(row.unitNum) : '—'}
                </td>
                <td className="py-2.5 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap">
                  {row.lineSubtotal > 0 ? formatCurrencyBRL(row.lineSubtotal) : '—'}
                </td>
              </tr>
            ))}

            {rowsWithTotals.length > 1 && subtotalItensNum > 0 && (
              <tr className="border-b border-black">
                <td
                  colSpan={4}
                  className="border-r border-black py-1.5 px-3 text-right font-semibold uppercase text-[11px] text-slate-700"
                >
                  Subtotal dos Itens
                </td>
                <td className="py-1.5 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap">
                  {formatCurrencyBRL(subtotalItensNum)}
                </td>
              </tr>
            )}

            <tr className="border-b border-black">
              <td
                colSpan={4}
                className="border-r border-black py-2 px-3 text-right font-semibold uppercase text-[11px] text-slate-700"
              >
                Frete
              </td>
              <td className="py-2 px-2 text-right font-mono-tabular font-medium whitespace-nowrap">
                {freteNum > 0 ? formatCurrencyBRL(freteNum) : 'R$ 0,00'}
              </td>
            </tr>
            <tr className="bg-slate-100">
              <td
                colSpan={4}
                className="border-r border-black py-2.5 px-3 text-right font-extrabold uppercase text-[12px]"
              >
                VALOR TOTAL
              </td>
              <td className="py-2.5 px-2 text-right font-mono-tabular font-extrabold text-[14px] whitespace-nowrap">
                {formatCurrencyBRL(totalFinalNum)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
