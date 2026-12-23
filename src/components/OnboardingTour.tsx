import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpFromLine,
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  FileText,
  LayoutDashboard,
  Minimize2,
  Maximize2,
  Search,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { AppSection } from '../types/inventory';

const TOUR_STORAGE_PREFIX = 'gestao_patrimonial_tour_v1:';

export function getTourStorageKey(userId: string): string {
  return `${TOUR_STORAGE_PREFIX}${userId}`;
}

export interface TourFieldDoc {
  name: string;
  desc: string;
}

export interface TourStep {
  id: string;
  shortLabel: string;
  section: AppSection;
  title: string;
  purpose: string;
  howItWorks: string;
  fields: TourFieldDoc[];
  tip?: string;
}

function buildTourSteps(isMaster: boolean): TourStep[] {
  return [
    {
      id: 'overview',
      shortLabel: 'Fluxo',
      section: 'dashboard',
      title: 'Bem-vindo ao Controle de Suporte',
      purpose:
        'Este sistema organiza todo o ciclo de vida dos equipamentos atendidos pelo suporte técnico, da chegada até a devolução final para a unidade.',
      howItWorks:
        'Use o menu lateral para navegar entre as telas ou clique em "Próximo" abaixo — o tour muda automaticamente de tela para você conhecer cada campo na prática.',
      fields: [
        {
          name: '1. Entrada de Equipamento',
          desc: 'Primeiro passo quando um equipamento chega para manutenção ou avaliação.',
        },
        {
          name: '2. Assistências e Orçamentos',
          desc: 'Use quando o aparelho precisar ir para autorizada externa e aguardar aprovação de valor.',
        },
        {
          name: '3. Saída de Equipamentos e Etiqueta',
          desc: 'Baixa final quando o conserto termina, com geração de etiqueta Pimaco 6180.',
        },
        {
          name: '4. Protocolo de Envio ou Devolução',
          desc: 'Protocolo de Envio gera a guia de transporte entre sedes; Devolução registra itens entregues em definitivo pela unidade.',
        },
      ],
      tip: 'Tudo é salvo na nuvem e atualizado em tempo real para toda a equipe.',
    },
    {
      id: 'dashboard',
      shortLabel: 'Dashboard',
      section: 'dashboard',
      title: 'Dashboard (Visão Geral)',
      purpose:
        'Mostrar em segundos o que está parado no suporte, o que está em assistência externa e quais unidades precisam de retorno primeiro.',
      howItWorks:
        'Os cartões do topo são clicáveis: ao clicar em um indicador, a tabela e as pendências mostram os itens daquele status.',
      fields: [
        {
          name: 'Cartões de Indicadores (KPIs)',
          desc: 'Contam Pendentes no Suporte, Em Assistência, Concluídos e Devoluções. Clique neles para filtrar.',
        },
        {
          name: 'Maior Tempo Aguardando',
          desc: 'Destaca o equipamento parado há mais dias no Suporte e na Assistência para priorizar o atendimento.',
        },
        {
          name: 'Fila de Pendências',
          desc: 'Lista os chamados abertos com botões diretos para enviar para "Assistência" ou registrar "Saída".',
        },
        {
          name: 'Resumo de Assistências e Orçamentos',
          desc: 'Exibe aparelhos na autorizada, valor total orçado e cotações aguardando autorização.',
        },
      ],
    },
    {
      id: 'entrada',
      shortLabel: 'Entrada',
      section: 'entrada',
      title: 'Entrada de Equipamento',
      purpose:
        'Registrar equipamentos enviados pelas unidades para conserto, troca de peças ou análise técnica no suporte.',
      howItWorks:
        'Preencha os dados do protocolo de chegada. Se chegarem vários aparelhos no mesmo protocolo, adicione cada um na lista do lote antes de salvar.',
      fields: [
        {
          name: 'Ano, Mês, Data e Nº do Protocolo',
          desc: 'Identificam o período e o protocolo de recebimento do material.',
        },
        {
          name: 'Patrimônio ou Número de Série',
          desc: 'Pelo menos um dos dois é obrigatório. Se o item não tiver plaqueta de patrimônio, preencha o Número de Série.',
        },
        {
          name: 'Nome do Computador',
          desc: 'Preenche automaticamente se o patrimônio já tiver vínculo cadastrado e avisa se houver conflito.',
        },
        {
          name: 'Unidade, Setor e Equipamento',
          desc: 'Definem a escola/sede de origem, o setor solicitante e o tipo de aparelho.',
        },
        {
          name: 'Descrição / Configuração e Defeito',
          desc: 'Anote modelo, memória/armazenamento (usados depois na etiqueta) e o problema relatado.',
        },
        {
          name: 'Acompanha algo? e Modo Lote',
          desc: 'Marque se veio fonte, cabo ou mochila. Use "Adicionar à Lista do Protocolo" para lançar vários itens juntos.',
        },
      ],
      tip: 'Atalho rápido: o botão vermelho "Nova Entrada" no topo abre esta tela de qualquer lugar.',
    },
    {
      id: 'assistencias',
      shortLabel: 'Assistências',
      section: 'assistencias',
      title: 'Assistências Técnicas',
      purpose:
        'Acompanhar equipamentos encaminhados para conserto em empresas autorizadas externas até o retorno ao suporte.',
      howItWorks:
        'Digite o Patrimônio ou Número de Série já registrado na Entrada para puxar os dados do aparelho automaticamente e acompanhar prazos e status.',
      fields: [
        {
          name: 'Ajuda · Coleta e Equipamentos',
          desc: 'Painel informativo que mostra quais assistências fazem coleta no local, telefones e quando pedir carro ao Marketing.',
        },
        {
          name: 'Patrimônio ou Nº de Série (Busca Auto)',
          desc: 'Preenche equipamento, unidade, setor e defeito a partir da Entrada vinculada.',
        },
        {
          name: 'Ordem de Serviço (OS) e Valor',
          desc: 'Podem ser digitados aqui ou preenchidos sozinhos quando você cadastra um Orçamento com o mesmo patrimônio/série.',
        },
        {
          name: 'Datas (Envio, Autorização, Recebimento)',
          desc: 'Controlam há quanto tempo o equipamento está na autorizada e quando retornou.',
        },
        {
          name: 'Situação do Conserto e do Serviço',
          desc: 'Defina se o reparo está Pendente, Conserto realizado ou Sem conserto, e se está Na autorizada ou Recebido.',
        },
      ],
      tip: 'Use os botões "Orçamento" ou "Saída" direto na linha da tabela para preencher o próximo módulo com um clique.',
    },
    {
      id: 'orcamentos',
      shortLabel: 'Orçamentos',
      section: 'orcamentos',
      title: 'Orçamentos',
      purpose:
        'Criar e imprimir Ordens de Serviço ou Ordens de Compra, controlar cotações com vários itens e acompanhar cada etapa de aprovação — com ou sem equipamento cadastrado.',
      howItWorks:
        'Escolha entre ORDEM DE SERVIÇO ou ORDEM DE COMPRA, preencha os dados manualmente ou vincule por Patrimônio/Nº de Série, adicione os itens e clique em "Imprimir" ou "Salvar Orçamento". Na tabela abaixo, acompanhe o Status Atual e avance as etapas com um clique.',
      fields: [
        {
          name: 'Tipo de Ordem (OS ou OC)',
          desc: 'Define se o documento é ORDEM DE SERVIÇO ou ORDEM DE COMPRA, destacado no topo da folha ao imprimir.',
        },
        {
          name: 'Solicitante, Responsável, Unidade, CNPJ e Setor',
          desc: 'O Solicitante já inicia com o usuário logado. Selecionar a Unidade preenche o CNPJ automaticamente (e vice-versa).',
        },
        {
          name: 'Patrimônio / Nº de Série (Opcionais)',
          desc: 'Opcional para compras avulsas. Se informado e já existir no sistema, puxa Unidade/Setor e sincroniza OS e Valor em Assistências.',
        },
        {
          name: 'Itens do Orçamento, Frete e Valor Total',
          desc: 'Clique em "Adicionar Item" para incluir vários modelos, peças ou serviços diferentes. Os subtotais e o Frete são somados automaticamente.',
        },
        {
          name: 'Etapas, Status Atual e Filtros',
          desc: 'Marque 1. E-mail (enviado), 2. Regional (gerente aprovou) e 3. Fornecedor (liberado). A coluna Status Atual e os filtros do topo mostram em que fase cada orçamento está — clicar nas caixas atualiza o mesmo registro na hora.',
        },
      ],
      tip: 'Você pode usar a tela apenas para preencher e clicar em "Imprimir" sem cadastrar equipamento antes, ou salvar para acompanhar a aprovação até o fornecedor.',
    },
    {
      id: 'saida',
      shortLabel: 'Saída / Etiqueta',
      section: 'saida',
      title: 'Saída de Equipamentos e Etiqueta Pimaco',
      purpose:
        'Concluir o atendimento quando o equipamento é liberado para voltar à unidade e imprimir etiquetas físicas de identificação.',
      howItWorks:
        'Informe o Patrimônio ou Número de Série para puxar a Entrada, registre o serviço executado e gere a etiqueta na folha Pimaco 6180 logo abaixo.',
      fields: [
        {
          name: 'Patrimônio ou Nº de Série (Busca Auto)',
          desc: 'Puxa Unidade, Setor, Equipamento e Configuração da Entrada para evitar redigitação.',
        },
        {
          name: 'Responsável, Data e Serviço Executado',
          desc: 'Registram quem fez o reparo e o que foi resolvido. Salvar muda o status na Entrada para Concluído.',
        },
        {
          name: 'Gerador de Etiqueta Pimaco 6180',
          desc: 'Funciona de forma livre para imprimir ou reimprimir etiquetas, escolhendo a posição (1 a 30) na folha Carta.',
        },
        {
          name: 'Alerta de Configuração Alterada',
          desc: 'Se a configuração impressa diferir do cadastro, o sistema alerta para atualizar no inventário e grava toda impressão no histórico.',
        },
      ],
      tip: 'Logo após salvar a Saída (ou pelo botão "Protocolo" na tabela), você pode enviar o equipamento direto para a guia do Protocolo de Envio.',
    },
    {
      id: 'protocoloEnvio',
      shortLabel: 'Protocolo',
      section: 'protocoloEnvio',
      title: 'Protocolo de Envio',
      purpose:
        'Emitir a guia formal de movimentação em formato A4 para entrega física de equipamentos entre o Núcleo e as unidades.',
      howItWorks:
        'Preencha os itens na folha interativa, salve para manter a sequência automática e clique em Imprimir ao lado do botão Salvar.',
      fields: [
        {
          name: 'Protocolo Nº (Sequência Automática)',
          desc: 'Sugere o próximo número/ano (ex.: 0001/2026) automaticamente após cada salvamento.',
        },
        {
          name: 'Unidade Remetente, Destino, Responsável e Motorista',
          desc: 'Preenchem origem, destino e identificação de quem está enviando e transportando.',
        },
        {
          name: 'Tabela de Materiais Enviados',
          desc: 'Informe Material, Configuração, Serviço Executado e Nº de Patrimônio de cada item transportado.',
        },
        {
          name: 'Salvar Protocolo e Imprimir',
          desc: 'Ao final da folha, salve o registro na nuvem e use "Imprimir" para gerar a via impressa ou PDF, ou duplique protocolos antigos.',
        },
      ],
    },
    {
      id: 'devolucao',
      shortLabel: 'Devolução',
      section: 'devolucao',
      title: 'Devolução da Unidade',
      purpose:
        'Registrar equipamentos devolvidos em definitivo ao TI (por troca, encerramento de setor ou item ocioso), sem previsão de retorno como conserto.',
      howItWorks:
        'Diferente da Entrada (que abre chamado de manutenção), aqui o equipamento fica catalogado como devolução da unidade, também com suporte a vários itens por protocolo.',
      fields: [
        {
          name: 'Ano, Mês e Nº do Protocolo',
          desc: 'Identificam o documento de devolução entregue pela unidade.',
        },
        {
          name: 'Patrimônio ou Número de Série',
          desc: 'Informe ao menos um identificador para rastrear o equipamento devolvido.',
        },
        {
          name: 'Motivo da Devolução',
          desc: 'Registre por que o item voltou (ex.: substituição, equipamento ocioso, setor desativado).',
        },
        {
          name: 'Acompanha algo?',
          desc: 'Documenta acessórios entregues junto (cabos, fontes, controles, maletas).',
        },
      ],
    },
    {
      id: 'pesquisa',
      shortLabel: 'Pesquisa',
      section: 'pesquisa',
      title: 'Pesquisa Geral e Histórico',
      purpose:
        'Encontrar rapidamente qualquer movimentação em todo o banco de dados e auditar alterações feitas pela equipe.',
      howItWorks:
        'A barra de pesquisa no topo funciona de qualquer tela: basta digitar um termo para buscar em Entradas, Devoluções, Saídas, Assistências, Orçamentos e Protocolos.',
      fields: [
        {
          name: 'Barra de Pesquisa Global e Visualização Rápida',
          desc: 'Busca por patrimônio, número de série, nome do computador, protocolo, OS, unidade ou defeito. Clique em "Visualizar" para conferir os detalhes completos ou em "Abrir / Editar" para ir direto ao registro.',
        },
        {
          name: 'Histórico Detalhado',
          desc: 'Mostra quem criou, editou ou excluiu registros e etiquetas impressas, com data e hora.',
        },
        {
          name: 'Alternar Tema Dia / Noite',
          desc: 'No canto superior direito, escolha entre modo claro (Dia) ou escuro (Noite) conforme sua preferência.',
        },
        ...(isMaster
          ? [
              {
                name: 'Recursos Master (Barra Lateral)',
                desc: 'Como administrador Master, você também acessa "Gerenciar Usuários", exportação CSV/JSON e restauração de backup.',
              },
            ]
          : []),
      ],
      tip: 'Você pode reabrir este tour a qualquer momento clicando em "Como usar" na barra superior.',
    },
  ];
}

function getStepIcon(id: string): React.ReactNode {
  switch (id) {
    case 'overview':
      return <Compass className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'dashboard':
      return <LayoutDashboard className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'entrada':
      return <ArrowDownToLine className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'devolucao':
      return <Undo2 className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'assistencias':
      return <Wrench className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'orcamentos':
      return <Calculator className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'saida':
      return <ArrowUpFromLine className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    case 'protocoloEnvio':
      return <FileText className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
    default:
      return <Search className="h-4 w-4 text-salta-700 dark:text-salta-400 shrink-0" />;
  }
}

interface OnboardingTourProps {
  open: boolean;
  stepIndex: number;
  isMaster: boolean;
  onChangeStepIndex: (index: number) => void;
  onNavigateSection: (section: AppSection) => void;
  onClose: () => void;
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
  open,
  stepIndex,
  isMaster,
  onChangeStepIndex,
  onNavigateSection,
  onClose,
}) => {
  const [minimized, setMinimized] = useState(false);

  const steps = useMemo(() => buildTourSteps(isMaster), [isMaster]);
  const safeIndex = Math.max(0, Math.min(stepIndex, steps.length - 1));
  const currentStep = steps[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  useEffect(() => {
    if (!open) {
      setMinimized(false);
    }
  }, [open]);

  const goToStep = (nextIndex: number) => {
    const bounded = Math.max(0, Math.min(nextIndex, steps.length - 1));
    const target = steps[bounded];
    onChangeStepIndex(bounded);
    if (target) {
      onNavigateSection(target.section);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (isTyping) return;

      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        goToStep(safeIndex + 1);
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        e.preventDefault();
        goToStep(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, safeIndex, isFirst, isLast, steps]);

  if (!open || !currentStep) return null;

  if (minimized) {
    return (
      <div
        role="dialog"
        aria-label="Tour guiado minimizado"
        className="no-print fixed bottom-4 right-4 z-40 flex items-center gap-3 rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-slate-900 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
      >
        {getStepIcon(currentStep.id)}
        <div className="min-w-0">
          <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-neutral-400">
            Passo {safeIndex + 1} de {steps.length} · {currentStep.shortLabel}
          </p>
          <p className="text-xs font-semibold truncate max-w-[200px]">{currentStep.title}</p>
        </div>
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Expandir tour"
          className="inline-flex items-center gap-1 rounded-lg bg-salta-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Expandir</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar tour"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-modal="false"
      aria-labelledby="onboarding-tour-title"
      className="no-print fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[560px] max-h-[calc(100vh-5.25rem)] flex flex-col rounded-xl border border-slate-300 bg-slate-100 text-slate-900 shadow-2xl dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-300 dark:border-neutral-800 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-neutral-400">
            <BookOpen className="h-3.5 w-3.5 text-salta-700 dark:text-salta-400 shrink-0" />
            <span className="font-mono tabular-nums">
              Passo {safeIndex + 1} de {steps.length} · Guia do Sistema
            </span>
          </div>
          <div className="flex items-center gap-2">
            {getStepIcon(currentStep.id)}
            <h2
              id="onboarding-tour-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-neutral-100 truncate"
            >
              {currentStep.title}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Minimizar para visualizar melhor a tela"
            aria-label="Minimizar guia"
            className="rounded-lg border border-slate-300 bg-slate-200/70 p-1.5 text-slate-700 hover:bg-slate-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700 transition-colors"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Fechar tour"
            aria-label="Fechar tour"
            className="rounded-lg border border-slate-300 bg-slate-200/70 p-1.5 text-slate-700 hover:border-salta-300 hover:bg-salta-50 hover:text-salta-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-salta-700 dark:hover:bg-salta-950/60 dark:hover:text-salta-300 transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Chapter navigation strip */}
      <div className="border-b border-slate-300 dark:border-neutral-800 bg-slate-200/50 dark:bg-neutral-950/60 px-4 py-2 sm:px-5 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {steps.map((step, idx) => {
            const isActive = idx === safeIndex;
            const isDone = idx < safeIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => goToStep(idx)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-salta-700 text-white'
                    : isDone
                      ? 'bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700'
                      : 'text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100'
                }`}
              >
                <span className="font-mono tabular-nums mr-1">{idx + 1}.</span>
                {step.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable explanation body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-300 bg-white dark:border-neutral-800 dark:bg-neutral-950 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-salta-700 dark:text-salta-400 mb-1">
              Para que serve
            </p>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-neutral-300">
              {currentStep.purpose}
            </p>
          </div>

          <div className="rounded-lg border border-slate-300 bg-white dark:border-neutral-800 dark:bg-neutral-950 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:text-neutral-300 mb-1">
              Como usar na prática
            </p>
            <p className="text-xs leading-relaxed text-slate-700 dark:text-neutral-300">
              {currentStep.howItWorks}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-800 dark:text-neutral-200">
            Campos e funções desta tela
          </p>
          <div className="divide-y divide-slate-200 dark:divide-neutral-800 rounded-lg border border-slate-300 bg-white dark:border-neutral-800 dark:bg-neutral-950">
            {currentStep.fields.map((field) => (
              <div key={field.name} className="px-3.5 py-2.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                  {field.name}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-neutral-400">
                  {field.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {currentStep.tip && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 dark:border-amber-800/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            <strong className="font-semibold">Dica:</strong> {currentStep.tip}
          </div>
        )}
      </div>

      {/* Footer navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 dark:border-neutral-800 bg-slate-200/40 dark:bg-neutral-950/60 px-4 py-3 sm:px-5 rounded-b-xl">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
        >
          Pular tour
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => goToStep(safeIndex - 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40 disabled:pointer-events-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Anterior</span>
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Concluir Tour</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => goToStep(safeIndex + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-salta-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-salta-800 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Próximo</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
