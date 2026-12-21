import React, { useEffect, useMemo, useRef } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { EQUIPAMENTOS_LIST, formatDateTimePtBR } from '../constants/catalogs';
import type { ProtocolItem } from '../types/inventory';
import { AntaresLogo } from './AntaresLogo';

interface ProtocolDocumentProps {
  protocolCode: string;
  onChangeProtocolCode: (value: string) => void;
  items: ProtocolItem[];
  onUpdateItem: (index: number, field: keyof Omit<ProtocolItem, 'id'>, value: string) => void;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  observacoes: string;
  onChangeObservacoes: (value: string) => void;
  sedeRemetente: string;
  onChangeSedeRemetente: (value: string) => void;
  sedeDestino: string;
  onChangeSedeDestino: (value: string) => void;
  createdAtISO: string;
  onRefreshTimestamp?: () => void;
  createdByName: string;
  onRequestLogin: () => void;
  motoristaName: string;
  onChangeMotoristaName: (value: string) => void;
  unitsList: string[];
  readOnly?: boolean;
  copyLabel?: string;
  isTestPrint?: boolean;
}

const MIN_VISIBLE_ROWS = 8;

interface AutoGrowTextareaProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  className?: string;
  ariaLabel?: string;
}

const AutoGrowTextarea: React.FC<AutoGrowTextareaProps> = ({
  value,
  onChange,
  placeholder,
  readOnly,
  className = '',
  ariaLabel,
}) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(20, el.scrollHeight)}px`;
  }, [value]);

  return (
    <>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={readOnly ? '' : placeholder}
        readOnly={readOnly}
        aria-label={ariaLabel}
        className={`block w-full resize-none overflow-hidden bg-transparent text-[11.5px] leading-snug text-black placeholder:text-slate-300 focus:outline-none focus:bg-red-50/40 print:hidden ${className}`}
      />
      <div
        className={`hidden print:block w-full min-h-[18px] whitespace-pre-wrap break-words text-[11.5px] leading-snug text-black ${className}`}
      >
        {value}
      </div>
    </>
  );
};

export const ProtocolDocument: React.FC<ProtocolDocumentProps> = ({
  protocolCode,
  onChangeProtocolCode,
  items,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  observacoes,
  onChangeObservacoes,
  sedeRemetente,
  onChangeSedeRemetente,
  sedeDestino,
  onChangeSedeDestino,
  createdAtISO,
  onRefreshTimestamp,
  createdByName,
  onRequestLogin,
  motoristaName,
  onChangeMotoristaName,
  unitsList,
  readOnly = false,
  copyLabel,
  isTestPrint = false,
}) => {
  const defaultMaterials = useMemo(
    () => [...EQUIPAMENTOS_LIST].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    []
  );

  const totalRows = Math.max(MIN_VISIBLE_ROWS, items.length);
  const formattedDateTime = formatDateTimePtBR(createdAtISO);
  const tiDestinoText = sedeDestino.trim()
    ? `TI - ${sedeDestino.trim()}`
    : 'TI da unidade Destino';

  return (
    <div
      className={`protocol-sheet font-protocol bg-white text-black w-[210mm] min-h-[297mm] mx-auto px-8 py-7 shadow-sm border border-slate-300 relative flex flex-col justify-between gap-4 ${
        isTestPrint ? 'protocol-test-sheet' : ''
      }`}
    >
      <div>
        {/* Header: Logo + Title + Protocol Nº */}
        <div className="flex items-start justify-between gap-4 pb-3">
          <div className="shrink-0">
            <AntaresLogo />
          </div>

          <div className="flex-1 flex flex-col items-end">
            <h1 className="w-full text-center font-bold text-[13px] tracking-tight text-black uppercase pt-1">
              PROTOCOLO DE MOVIMENTAÇÃO DE EQUIPAMENTOS DE TI
            </h1>

            <div className="mt-7 flex items-center gap-2 self-end">
              <span className="font-bold text-[12px] text-black whitespace-nowrap">
                Protocolo Nº:
              </span>
              <div className="border border-black px-2 py-0.5 min-w-[230px] flex items-center justify-center">
                <input
                  type="text"
                  value={protocolCode}
                  onChange={(e) => onChangeProtocolCode(e.target.value)}
                  readOnly={readOnly}
                  aria-label="Número do protocolo e ano"
                  className="w-full text-center font-bold text-[12px] text-black bg-transparent focus:outline-none focus:bg-red-50/40 print:bg-transparent font-mono-tabular"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Declaration */}
        <div className="mt-1 mb-0.5 flex items-center justify-between">
          <p className="font-bold text-[12px] text-black">
            Declaro a movimentação dos seguintes itens:
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={onAddItem}
              className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-800 px-2 py-1 rounded hover:bg-red-50 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar item
            </button>
          )}
        </div>

        {/* Equipment Table + Observacoes */}
        <div className="border border-black">
          <table className="w-full border-collapse table-fixed">
            <thead>
              <tr className="border-b border-black">
                <th className="w-[22%] border-r border-black py-0.5 px-1.5 text-center font-bold text-[11.5px] uppercase">
                  MATERIAL
                </th>
                <th className="w-[34%] border-r border-black py-0.5 px-1.5 text-center font-bold text-[11.5px] uppercase">
                  CONFIGURAÇÃO
                </th>
                <th className="w-[26%] border-r border-black py-0.5 px-1.5 text-center font-bold text-[11.5px] uppercase">
                  SERVIÇO EXECUTADO
                </th>
                <th className="w-[18%] py-0.5 px-1.5 text-center font-bold text-[11.5px] uppercase">
                  Nº PATRIMÔNIO
                </th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: totalRows }).map((_, idx) => {
                const item = items[idx] ?? {
                  id: `placeholder-${idx}`,
                  material: '',
                  configuracao: '',
                  servicoExecutado: '',
                  numeroPatrimonio: '',
                };
                const hasContent =
                  item.material ||
                  item.configuracao ||
                  item.servicoExecutado ||
                  item.numeroPatrimonio;

                return (
                  <tr
                    key={item.id}
                    className="group border-b border-black align-top relative"
                  >
                    <td className="border-r border-black px-1 py-0.5 min-h-[24px] align-middle">
                      <select
                        value={item.material}
                        onChange={(e) => onUpdateItem(idx, 'material', e.target.value)}
                        disabled={readOnly}
                        aria-label={`Material linha ${idx + 1}`}
                        className={`w-full bg-transparent text-[11.5px] leading-snug py-0.5 text-center [text-align-last:center] focus:outline-none focus:bg-red-50/40 print:bg-transparent print:appearance-none cursor-pointer disabled:cursor-default disabled:opacity-100 ${
                          item.material
                            ? 'text-black'
                            : 'text-slate-300 print:text-transparent'
                        }`}
                      >
                        <option value="">
                          {readOnly ? '' : idx === 0 ? 'Selecione o material...' : ''}
                        </option>
                        {item.material && !defaultMaterials.includes(item.material) && (
                          <option value={item.material} className="text-black">
                            {item.material}
                          </option>
                        )}
                        {defaultMaterials.map((mat) => (
                          <option key={mat} value={mat} className="text-black">
                            {mat}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="border-r border-black px-1 py-0.5 align-middle">
                      <AutoGrowTextarea
                        value={item.configuracao}
                        onChange={(val) => onUpdateItem(idx, 'configuracao', val)}
                        placeholder={idx === 0 ? 'Ex: i5, 16GB RAM, SSD 512GB' : ''}
                        readOnly={readOnly}
                        className="text-center"
                        ariaLabel={`Configuração linha ${idx + 1}`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-0.5 align-middle">
                      <AutoGrowTextarea
                        value={item.servicoExecutado}
                        onChange={(val) => onUpdateItem(idx, 'servicoExecutado', val)}
                        placeholder={idx === 0 ? 'Ex: Formatação e backup' : ''}
                        readOnly={readOnly}
                        className="text-center"
                        ariaLabel={`Serviço executado linha ${idx + 1}`}
                      />
                    </td>
                    <td className="px-1 py-0.5 relative align-middle">
                      <div className="relative flex items-center justify-center">
                        <AutoGrowTextarea
                          value={item.numeroPatrimonio}
                          onChange={(val) => onUpdateItem(idx, 'numeroPatrimonio', val)}
                          placeholder={idx === 0 ? 'Ex: 004512' : ''}
                          readOnly={readOnly}
                          className="text-center font-mono-tabular"
                          ariaLabel={`Número de patrimônio linha ${idx + 1}`}
                        />
                        {!readOnly && (items.length > 1 || hasContent) && (
                          <button
                            type="button"
                            onClick={() => onRemoveItem(idx)}
                            title="Remover item"
                            aria-label={`Remover linha ${idx + 1}`}
                            className="no-print absolute right-0 opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-red-600 p-0.5 bg-white/90 rounded transition-opacity shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Spacer row matching reference sheet */}
          <div className="h-5 border-b border-black" />

          {/* Observações box */}
          <div className="px-2.5 py-2 min-h-[116px] flex flex-col">
            <div className="text-center font-bold text-[12px] text-black mb-1">
              Observações
            </div>
            <textarea
              rows={4}
              value={observacoes}
              onChange={(e) => onChangeObservacoes(e.target.value)}
              readOnly={readOnly}
              placeholder={
                readOnly
                  ? ''
                  : 'Informe o local de destino, setor, sala, pessoa de contato ou detalhes adicionais...'
              }
              aria-label="Observações"
              className="w-full flex-1 resize-none bg-transparent text-[11.5px] leading-snug text-black placeholder:text-slate-400 focus:outline-none focus:bg-red-50/40 print:hidden"
            />
            <div className="hidden print:block w-full flex-1 whitespace-pre-wrap break-words text-[11.5px] leading-snug text-black">
              {observacoes}
            </div>
          </div>
        </div>
      </div>

      <div>
        {/* Unidade Remetente & Unidade Destino */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="unidade-remetente-input"
              className="font-bold text-[12px] text-black uppercase whitespace-nowrap"
            >
              UNIDADE REMETENTE:
            </label>
            <input
              id="unidade-remetente-input"
              type="text"
              value={sedeRemetente}
              onChange={(e) => onChangeSedeRemetente(e.target.value)}
              readOnly={readOnly}
              className="flex-1 text-[12px] font-semibold text-black bg-transparent border-b border-dashed border-slate-300 print:border-none focus:outline-none focus:border-red-600 focus:bg-red-50/30 py-0.5 px-1 print:px-0 print:bg-transparent"
            />
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="unidade-destino-select"
              className="font-bold text-[12px] text-black uppercase whitespace-nowrap"
            >
              UNIDADE DESTINO:
            </label>
            <select
              id="unidade-destino-select"
              value={sedeDestino}
              onChange={(e) => onChangeSedeDestino(e.target.value)}
              disabled={readOnly}
              className={`flex-1 text-[12px] bg-transparent border-b border-dashed border-slate-300 print:border-none print:appearance-none focus:outline-none focus:border-red-600 focus:bg-red-50/30 py-0.5 px-1 print:px-0 print:bg-transparent cursor-pointer disabled:cursor-default disabled:opacity-100 ${
                sedeDestino
                  ? 'font-semibold text-black'
                  : 'font-normal text-slate-400 print:text-transparent'
              }`}
            >
              <option value="">Selecione a unidade destino</option>
              {sedeDestino && !unitsList.includes(sedeDestino) && (
                <option value={sedeDestino}>{sedeDestino}</option>
              )}
              {unitsList.map((unit) => (
                <option key={unit} value={unit} className="text-black font-normal">
                  {unit}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Fixed Obs Legal Notice */}
        <div className="mt-4 border border-black px-3 py-2.5 text-[11.5px] leading-[1.4] text-black">
          Obs.: Protocolo impresso em três vias. Uma é assinada pelo motorista no ato da entrega do material ao motorista e a mesma fica com o remetente. As duas restantes são assinadas pelo destinatário recebendo e conferindo o material. Uma fica com o destinatário e outra fica com o motorista. Os protocolos enviados são OBRIGATORIAMENTE conferidos e assinados pelo Responsável da TI de cada sede.
        </div>
      </div>

      <div className="pt-2">
        {/* Data e hora atual */}
        <div className="flex items-center gap-2">
          <span className="font-bold text-[12px] text-black font-mono-tabular">
            {formattedDateTime}
          </span>
          {!readOnly && onRefreshTimestamp && (
            <button
              type="button"
              onClick={onRefreshTimestamp}
              title="Atualizar para data e hora atual"
              className="no-print inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 px-1.5 py-0.5 rounded hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Atualizar hora
            </button>
          )}
        </div>

        {/* Assinaturas */}
        <div className="mt-14 space-y-12 pb-3">
          {/* 1. Pessoa logada na confecção */}
          <div className="w-64">
            <div className="border-t border-black pt-1 text-[12px] text-black">
              {createdByName ? (
                <span className="font-medium">{createdByName}</span>
              ) : (
                <button
                  type="button"
                  onClick={onRequestLogin}
                  className="no-print text-red-700 underline hover:text-red-800 text-left cursor-pointer"
                >
                  Identificar usuário logado
                </button>
              )}
            </div>
          </div>

          {/* 2. TI e Sede Destino */}
          <div className="w-64">
            <div className="border-t border-black pt-1 text-[12px] text-black">
              <span>{tiDestinoText}</span>
            </div>
          </div>

          {/* 3. Motorista do Malote */}
          <div className="w-72">
            <div className="border-t border-black pt-1 text-[12px] text-black flex items-center gap-1.5">
              <span className="whitespace-nowrap">Motorista do Malote</span>
              {!readOnly ? (
                <input
                  type="text"
                  value={motoristaName}
                  onChange={(e) => onChangeMotoristaName(e.target.value)}
                  placeholder="(opcional: nome)"
                  aria-label="Nome do motorista do malote"
                  className="flex-1 text-[11.5px] bg-transparent text-black placeholder:text-slate-400 focus:outline-none focus:bg-red-50/40 print:bg-transparent print:placeholder:text-transparent"
                />
              ) : motoristaName.trim() ? (
                <span>— {motoristaName.trim()}</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {(copyLabel || isTestPrint) && (
        <div className="hidden print:flex items-center justify-between gap-2 text-[10px] text-slate-600 pt-2">
          <span>
            {isTestPrint
              ? 'TESTE DE IMPRESSÃO — A4 (210 × 297 mm) · Margem 8 mm · Confira se a linha tracejada aparece nos 4 lados'
              : ''}
          </span>
          <span>{copyLabel || ''}</span>
        </div>
      )}
    </div>
  );
};
