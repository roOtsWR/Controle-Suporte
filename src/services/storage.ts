import {
  formatRecordIdentifier,
  getRecordIdentifierKey,
  identifiersMatch,
  normalizePatrimonio,
  STATUS_LABELS,
} from '../constants/catalogs';
import { ensureMasterUser } from './auth';
import {
  AppDatabase,
  AppUser,
  AssistenciaRecord,
  DevolucaoMaterial,
  EntradaMaterial,
  EquipmentStatus,
  GlobalSearchMatch,
  HistoryEntry,
  FieldChange,
  OrcamentoRecord,
  ProtocoloEnvioRecord,
  SaidaMaterial,
} from '../types/inventory';

const STORAGE_KEY = 'gestao_patrimonial_ti_db_v1';

export const EMPTY_DATABASE: AppDatabase = {
  entradas: [],
  devolucoes: [],
  saidas: [],
  protocolosEnvio: [],
  assistencias: [],
  orcamentos: [],
  historico: [],
  etiquetasImpressas: [],
  users: ensureMasterUser([]),
};

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_DATABASE;
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      entradas: Array.isArray(parsed.entradas) ? parsed.entradas : [],
      devolucoes: Array.isArray(parsed.devolucoes) ? parsed.devolucoes : [],
      saidas: Array.isArray(parsed.saidas) ? parsed.saidas : [],
      protocolosEnvio: Array.isArray(parsed.protocolosEnvio) ? parsed.protocolosEnvio : [],
      assistencias: Array.isArray(parsed.assistencias) ? parsed.assistencias : [],
      orcamentos: Array.isArray(parsed.orcamentos) ? parsed.orcamentos : [],
      historico: Array.isArray(parsed.historico) ? parsed.historico : [],
      etiquetasImpressas: Array.isArray(parsed.etiquetasImpressas) ? parsed.etiquetasImpressas : [],
      users: ensureMasterUser(Array.isArray(parsed.users) ? parsed.users : []),
    };
  } catch {
    return EMPTY_DATABASE;
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch (err) {
    console.error('Erro ao salvar banco de dados local:', err);
  }
}

export function isSaidaCompleta(saida: SaidaMaterial): boolean {
  return Boolean(
    getRecordIdentifierKey(saida.patrimonio, saida.numeroSerie) &&
      saida.unidade.trim() &&
      saida.setor.trim() &&
      saida.equipamento.trim() &&
      saida.descricao.trim() &&
      saida.servicoExecutado.trim() &&
      saida.responsavelConserto.trim()
  );
}

export function getEntradaStatus(entrada: EntradaMaterial, db: AppDatabase): EquipmentStatus {
  const idKey = getRecordIdentifierKey(entrada.patrimonio, entrada.numeroSerie);
  if (!idKey) return 'pendente';

  const sameEntradas = db.entradas.filter((item) => identifiersMatch(item, entrada));
  const hasMultipleCycles = sameEntradas.length > 1;

  const matchingSaidas = db.saidas.filter((s) => {
    if (!identifiersMatch(s, entrada)) return false;
    if (!isSaidaCompleta(s)) return false;
    if (hasMultipleCycles) {
      return new Date(s.createdAt).getTime() >= new Date(entrada.createdAt).getTime();
    }
    return true;
  });

  if (matchingSaidas.length > 0) {
    return 'concluido';
  }

  const matchingAssistencias = db.assistencias.filter((a) => {
    if (!identifiersMatch(a, entrada)) return false;
    if (hasMultipleCycles) {
      return new Date(a.createdAt).getTime() >= new Date(entrada.createdAt).getTime();
    }
    return true;
  });

  if (matchingAssistencias.length > 0) {
    return 'assistencia';
  }

  return 'pendente';
}

export function lookupEntradaByPatrimonio(
  identifier: string,
  db: AppDatabase
): EntradaMaterial | undefined {
  const target = normalizePatrimonio(identifier);
  if (!target) return undefined;

  const matches = db.entradas
    .filter(
      (e) =>
        normalizePatrimonio(e.patrimonio) === target ||
        normalizePatrimonio(e.numeroSerie || '') === target
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (matches.length === 0) return undefined;

  const openMatch = matches.find((e) => getEntradaStatus(e, db) !== 'concluido');
  return openMatch ?? matches[0];
}

export function findMatchingAssistencia(
  assistencias: ReadonlyArray<AssistenciaRecord>,
  patrimonio?: string,
  numeroSerie?: string
): AssistenciaRecord | undefined {
  const pat = (patrimonio || '').trim();
  const serial = (numeroSerie || '').trim();
  if (!pat && !serial) return undefined;

  const matches = assistencias
    .filter((a) => identifiersMatch(a, { patrimonio: pat, numeroSerie: serial }))
    .sort((a, b) => {
      const aOpen = a.situacaoServico === 'Na autorizada' ? 1 : 0;
      const bOpen = b.situacaoServico === 'Na autorizada' ? 1 : 0;
      if (aOpen !== bOpen) return bOpen - aOpen;
      return (
        new Date(b.updatedAt || b.createdAt).getTime() -
        new Date(a.updatedAt || a.createdAt).getTime()
      );
    });

  return matches[0];
}

export interface CrossModuleEquipmentContext {
  patrimonio: string;
  numeroSerie: string;
  unidade: string;
  setor: string;
  equipamento: string;
  descricao: string;
  defeitoRelatado: string;
  assistencia?: AssistenciaRecord;
}

export function lookupEquipmentContextAcrossModules(
  identifier: string,
  db: AppDatabase
): CrossModuleEquipmentContext | undefined {
  const target = normalizePatrimonio(identifier);
  if (!target) return undefined;

  const sortLatest = <T extends { updatedAt?: string; createdAt?: string }>(items: T[]): T[] =>
    [...items].sort(
      (a, b) =>
        new Date(b.updatedAt || b.createdAt || 0).getTime() -
        new Date(a.updatedAt || a.createdAt || 0).getTime()
    );

  const matchId = (item: { patrimonio?: string; numeroSerie?: string }) =>
    normalizePatrimonio(item.patrimonio || '') === target ||
    normalizePatrimonio(item.numeroSerie || '') === target;

  const assistMatch = sortLatest(db.assistencias.filter(matchId)).sort((a, b) => {
    const aOpen = a.situacaoServico === 'Na autorizada' ? 1 : 0;
    const bOpen = b.situacaoServico === 'Na autorizada' ? 1 : 0;
    return bOpen - aOpen;
  })[0];

  const entradaMatch = lookupEntradaByPatrimonio(identifier, db);
  const saidaMatch = sortLatest(db.saidas.filter(matchId))[0];
  const devolucaoMatch = sortLatest(db.devolucoes.filter(matchId))[0];

  if (!assistMatch && !entradaMatch && !saidaMatch && !devolucaoMatch) {
    return undefined;
  }

  return {
    patrimonio:
      assistMatch?.patrimonio ||
      entradaMatch?.patrimonio ||
      saidaMatch?.patrimonio ||
      devolucaoMatch?.patrimonio ||
      '',
    numeroSerie:
      assistMatch?.numeroSerie ||
      entradaMatch?.numeroSerie ||
      saidaMatch?.numeroSerie ||
      devolucaoMatch?.numeroSerie ||
      '',
    unidade:
      assistMatch?.unidade ||
      entradaMatch?.unidade ||
      saidaMatch?.unidade ||
      devolucaoMatch?.unidade ||
      '',
    setor:
      assistMatch?.setor ||
      entradaMatch?.setor ||
      saidaMatch?.setor ||
      devolucaoMatch?.setor ||
      '',
    equipamento:
      assistMatch?.equipamento ||
      entradaMatch?.equipamento ||
      saidaMatch?.equipamento ||
      devolucaoMatch?.equipamento ||
      '',
    descricao:
      assistMatch?.descricao ||
      entradaMatch?.descricao ||
      saidaMatch?.descricao ||
      devolucaoMatch?.descricao ||
      '',
    defeitoRelatado:
      assistMatch?.descricaoServico ||
      entradaMatch?.defeitoRelatado ||
      devolucaoMatch?.motivoDevolucao ||
      '',
    assistencia: assistMatch,
  };
}

export function searchAllDatabase(db: AppDatabase, rawQuery: string): GlobalSearchMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const results: GlobalSearchMatch[] = [];

  const collectMatches = (fields: { label: string; value: string }[]) =>
    fields.filter((f) => f.value && f.value.toLowerCase().includes(q));

  for (const entrada of db.entradas) {
    const status = getEntradaStatus(entrada, db);
    const statusLabel = STATUS_LABELS[status];
    const fields: { label: string; value: string }[] = [
      { label: 'Ano', value: entrada.ano },
      { label: 'Mês', value: entrada.mes },
      { label: 'Protocolo de Entrada', value: entrada.protocoloEntrada },
      { label: 'Equipamento', value: entrada.equipamento },
      { label: 'Patrimônio', value: entrada.patrimonio },
      { label: 'Número de Série', value: entrada.numeroSerie || '' },
      { label: 'Nome do Computador', value: entrada.nomeComputador || '' },
      { label: 'Data de Entrada', value: entrada.dataEntrada || '' },
      { label: 'Descrição / Configuração', value: entrada.descricao },
      { label: 'Unidade', value: entrada.unidade },
      { label: 'Setor', value: entrada.setor },
      { label: 'Defeito Relatado', value: entrada.defeitoRelatado },
      { label: 'Acompanha Algo', value: entrada.acompanhaAlgo ? 'Sim' : 'Não' },
      { label: 'Descrição do que Acompanha', value: entrada.acompanhaDescricao },
      { label: 'Status', value: statusLabel },
      { label: 'Criado por', value: entrada.createdBy || '' },
      { label: 'Editado por', value: entrada.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      const idLabel = formatRecordIdentifier(entrada.patrimonio, entrada.numeroSerie);
      results.push({
        id: entrada.id,
        module: 'entrada',
        moduleLabel: 'Entrada de Equipamento',
        title: `${entrada.equipamento} · ${idLabel}`,
        subtitle: `Protocolo ${entrada.protocoloEntrada} · ${entrada.unidade} (${entrada.setor})`,
        patrimonio: entrada.patrimonio || entrada.numeroSerie || '',
        status,
        matchedFields,
        updatedAt: entrada.updatedAt,
      });
    }
  }

  for (const dev of db.devolucoes) {
    const fields: { label: string; value: string }[] = [
      { label: 'Ano', value: dev.ano },
      { label: 'Mês', value: dev.mes },
      { label: 'Protocolo de Devolução', value: dev.protocoloDevolucao },
      { label: 'Equipamento', value: dev.equipamento },
      { label: 'Patrimônio', value: dev.patrimonio },
      { label: 'Número de Série', value: dev.numeroSerie || '' },
      { label: 'Descrição / Configuração', value: dev.descricao },
      { label: 'Unidade', value: dev.unidade },
      { label: 'Setor', value: dev.setor },
      { label: 'Motivo da Devolução', value: dev.motivoDevolucao },
      { label: 'Acompanha Algo', value: dev.acompanhaAlgo ? 'Sim' : 'Não' },
      { label: 'Descrição do que Acompanha', value: dev.acompanhaDescricao },
      { label: 'Status', value: dev.status || 'Devolução da unidade' },
      { label: 'Criado por', value: dev.createdBy || '' },
      { label: 'Editado por', value: dev.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      const idLabel = formatRecordIdentifier(dev.patrimonio, dev.numeroSerie);
      results.push({
        id: dev.id,
        module: 'devolucao',
        moduleLabel: 'Devolução',
        title: `${dev.equipamento} · ${idLabel}`,
        subtitle: `Protocolo ${dev.protocoloDevolucao} · ${dev.unidade} (${dev.setor})`,
        patrimonio: dev.patrimonio || dev.numeroSerie || '',
        status: 'devolucao',
        matchedFields,
        updatedAt: dev.updatedAt,
      });
    }
  }

  for (const saida of db.saidas) {
    const fields: { label: string; value: string }[] = [
      { label: 'Patrimônio', value: saida.patrimonio },
      { label: 'Número de Série', value: saida.numeroSerie || '' },
      { label: 'Unidade', value: saida.unidade },
      { label: 'Setor', value: saida.setor },
      { label: 'Equipamento', value: saida.equipamento },
      { label: 'Descrição', value: saida.descricao },
      { label: 'Serviço Executado', value: saida.servicoExecutado },
      { label: 'Responsável pelo Conserto', value: saida.responsavelConserto },
      { label: 'Protocolo de Saída', value: saida.protocoloSaida },
      { label: 'Data da Saída', value: saida.dataSaida },
      { label: 'Criado por', value: saida.createdBy || '' },
      { label: 'Editado por', value: saida.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      const idLabel = formatRecordIdentifier(saida.patrimonio, saida.numeroSerie);
      results.push({
        id: saida.id,
        module: 'saida',
        moduleLabel: 'Saída de Equipamentos',
        title: `${saida.equipamento} · ${idLabel}`,
        subtitle: `Protocolo Saída ${saida.protocoloSaida} · Resp.: ${saida.responsavelConserto}`,
        patrimonio: saida.patrimonio || saida.numeroSerie || '',
        status: 'concluido',
        matchedFields,
        updatedAt: saida.updatedAt,
      });
    }
  }

  for (const assist of db.assistencias) {
    const fields: { label: string; value: string }[] = [
      { label: 'Patrimônio', value: assist.patrimonio },
      { label: 'Número de Série', value: assist.numeroSerie || '' },
      { label: 'Equipamento', value: assist.equipamento },
      { label: 'Descrição', value: assist.descricao },
      { label: 'Unidade', value: assist.unidade },
      { label: 'Setor', value: assist.setor },
      { label: 'Data de Envio', value: assist.dataEnvio },
      { label: 'Ordem de Serviço', value: assist.ordemServico },
      { label: 'Assistência Técnica', value: assist.assistenciaTecnica },
      { label: 'Valor do Serviço', value: assist.valorServico },
      { label: 'Descrição do Serviço', value: assist.descricaoServico },
      { label: 'Data da Autorização', value: assist.dataAutorizacao },
      { label: 'Data de Recebimento', value: assist.dataRecebimento },
      { label: 'Situação do Conserto', value: assist.situacaoConserto },
      { label: 'Situação do Serviço', value: assist.situacaoServico },
      { label: 'Criado por', value: assist.createdBy || '' },
      { label: 'Editado por', value: assist.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      const idLabel = formatRecordIdentifier(assist.patrimonio, assist.numeroSerie);
      results.push({
        id: assist.id,
        module: 'assistencias',
        moduleLabel: 'Assistências',
        title: `${assist.assistenciaTecnica} · OS ${assist.ordemServico || 'S/N'}`,
        subtitle: `${assist.equipamento} · ${idLabel} · ${assist.situacaoServico}`,
        patrimonio: assist.patrimonio || assist.numeroSerie || '',
        status: assist.situacaoServico,
        matchedFields,
        updatedAt: assist.updatedAt,
      });
    }
  }

  for (const orc of db.orcamentos) {
    const checklistTags = [
      orc.enviadoEmail ? 'Enviado e-mail' : '',
      orc.autorizadoRegional ? 'Autorizado regional' : '',
      orc.autorizadoFornecedor ? 'Autorizado fornecedor' : '',
    ]
      .filter(Boolean)
      .join(', ');

    const fields: { label: string; value: string }[] = [
      { label: 'Data', value: orc.data },
      { label: 'Tipo de Ordem', value: orc.tipoOrdem || 'Ordem de Serviço' },
      { label: 'Ordem de Serviço / Compra', value: orc.ordemServico },
      { label: 'Fornecedor', value: orc.fornecedor },
      { label: 'Cotação N°', value: orc.cotacaoNumero },
      { label: 'Patrimônio', value: orc.patrimonio || '' },
      { label: 'Número de Série', value: orc.numeroSerie || '' },
      { label: 'Solicitante', value: orc.solicitante || '' },
      { label: 'Responsável', value: orc.responsavel || '' },
      { label: 'Unidade', value: orc.unidade || '' },
      { label: 'Setor', value: orc.setor || '' },
      { label: 'CNPJ', value: orc.cnpj || '' },
      { label: 'Quantidade', value: orc.quantidade || '' },
      { label: 'Valor Unitário', value: orc.valorUnitario || '' },
      { label: 'Frete', value: orc.frete || '' },
      { label: 'Descrição', value: orc.descricao || '' },
      {
        label: 'Itens do Orçamento',
        value: (orc.itens || [])
          .map((it) => `${it.quantidade || '1'}x ${it.descricao} (${it.subtotal || it.valorUnitario || ''})`)
          .filter(Boolean)
          .join(' | '),
      },
      { label: 'Valor Total', value: orc.valor },
      { label: 'Etapas Concluídas', value: checklistTags },
      { label: 'Criado por', value: orc.createdBy || '' },
      { label: 'Editado por', value: orc.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      const idSuffix =
        orc.patrimonio || orc.numeroSerie
          ? ` · ${formatRecordIdentifier(orc.patrimonio, orc.numeroSerie)}`
          : '';
      const orderPrefix = orc.tipoOrdem === 'Ordem de Compra' ? 'OC' : 'OS';
      results.push({
        id: orc.id,
        module: 'orcamentos',
        moduleLabel: 'Orçamentos',
        title: `${orc.fornecedor}${orc.cotacaoNumero && orc.cotacaoNumero !== '-' ? ` · Cotação ${orc.cotacaoNumero}` : ''}`,
        subtitle: `${orderPrefix} ${orc.ordemServico}${idSuffix}${orc.unidade ? ` · ${orc.unidade}` : ''} · Valor ${orc.valor}`,
        patrimonio: orc.patrimonio || orc.numeroSerie || undefined,
        status: orc.autorizadoFornecedor
          ? 'Autorizado Fornecedor'
          : orc.autorizadoRegional
            ? 'Autorizado Regional'
            : orc.enviadoEmail
              ? 'E-mail Enviado'
              : 'Em Análise',
        matchedFields,
        updatedAt: orc.updatedAt,
      });
    }
  }

  for (const proto of db.protocolosEnvio) {
    const itensResumo = (proto.items || [])
      .filter((it) => it.material || it.configuracao || it.servicoExecutado || it.numeroPatrimonio)
      .map((it) =>
        [it.material, it.numeroPatrimonio, it.configuracao, it.servicoExecutado]
          .filter(Boolean)
          .join(' · ')
      )
      .join(' | ');

    const fields: { label: string; value: string }[] = [
      { label: 'Protocolo Nº', value: proto.protocolCode },
      { label: 'Unidade Remetente', value: proto.sedeRemetente },
      { label: 'Unidade Destino', value: proto.sedeDestino },
      { label: 'Itens Movimentados', value: itensResumo },
      { label: 'Observações', value: proto.observacoes },
      { label: 'Responsável Confecção', value: proto.createdByName },
      { label: 'Motorista do Malote', value: proto.motoristaName },
      { label: 'Criado por', value: proto.createdBy || '' },
      { label: 'Editado por', value: proto.updatedBy || '' },
    ];
    const matchedFields = collectMatches(fields);
    if (matchedFields.length > 0) {
      results.push({
        id: proto.id,
        module: 'protocoloEnvio',
        moduleLabel: 'Protocolo de envio',
        title: `Protocolo Nº ${proto.protocolCode}`,
        subtitle: `${proto.sedeRemetente || 'Remetente'} → ${proto.sedeDestino || 'Destino'} · ${(proto.items || []).filter((i) => i.material || i.numeroPatrimonio).length} item(ns)`,
        matchedFields,
        updatedAt: proto.updatedAt,
      });
    }
  }

  return results.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function createDemoDatabase(existingUsers?: AppUser[], actorName = 'Sistema'): AppDatabase {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 86400000 * 6).toISOString();
  const mid = new Date(Date.now() - 86400000 * 3).toISOString();

  const entradas: EntradaMaterial[] = [
    {
      id: generateId(),
      ano: '2026',
      mes: '12',
      protocoloEntrada: 'PE-2026-0142',
      equipamento: 'Notebook',
      patrimonio: 'PAT-10482',
      descricao: 'Dell Latitude 5430 · Intel Core i5 12ª Ger · 16GB RAM · SSD 256GB',
      unidade: 'Unidade Centro',
      setor: 'Secretaria Acadêmica',
      defeitoRelatado: 'Não liga ao pressionar o botão power e LED da fonte pisca ao conectar.',
      acompanhaAlgo: true,
      acompanhaDescricao: 'Fonte original Dell 65W + Maleta preta',
      createdAt: earlier,
      updatedAt: earlier,
    },
    {
      id: generateId(),
      ano: '2026',
      mes: '12',
      protocoloEntrada: 'PE-2026-0145',
      equipamento: 'Projetor',
      patrimonio: 'PAT-20891',
      descricao: 'Epson PowerLite E20 · 3400 Lúmens XGA HDMI',
      unidade: 'Unidade Zona Sul',
      setor: 'Sala 204 - Bloco B',
      defeitoRelatado: 'Lâmpada com baixo brilho e desligando após 10 minutos por superaquecimento.',
      acompanhaAlgo: true,
      acompanhaDescricao: 'Controle remoto original + Cabo HDMI 2m',
      createdAt: earlier,
      updatedAt: mid,
    },
    {
      id: generateId(),
      ano: '2026',
      mes: '12',
      protocoloEntrada: 'PE-2026-0149',
      equipamento: 'Impressora',
      patrimonio: 'PAT-33104',
      descricao: 'HP LaserJet Pro M404dw Duplex Wi-Fi',
      unidade: 'Unidade Norte',
      setor: 'Coordenação Pedagógica',
      defeitoRelatado: 'Atolamento recorrente de papel na bandeja 2 e ruído no fusor.',
      acompanhaAlgo: false,
      acompanhaDescricao: '',
      createdAt: earlier,
      updatedAt: now,
    },
    {
      id: generateId(),
      ano: '2026',
      mes: '12',
      protocoloEntrada: 'PE-2026-0153',
      equipamento: 'All in One LG',
      patrimonio: 'PAT-41022',
      descricao: 'LG All in One 24V50N · Core i5 · 8GB · SSD 240GB',
      unidade: 'Unidade Barra',
      setor: 'Recepção Principal',
      defeitoRelatado: 'Sistema operacional corrompido e lentidão extrema na inicialização.',
      acompanhaAlgo: true,
      acompanhaDescricao: 'Fonte 19V + Teclado e Mouse sem fio Logitech',
      createdAt: mid,
      updatedAt: now,
    },
  ];

  const assistencias: AssistenciaRecord[] = [
    {
      id: generateId(),
      patrimonio: 'PAT-20891',
      equipamento: 'Projetor',
      descricao: 'Epson PowerLite E20 · 3400 Lúmens XGA HDMI',
      unidade: 'Unidade Zona Sul',
      setor: 'Sala 204 - Bloco B',
      dataEnvio: '2026-12-12',
      ordemServico: 'OS-88412',
      assistenciaTecnica: 'Prodigital',
      valorServico: '680,00',
      descricaoServico: 'Substituição de módulo de lâmpada e limpeza interna do bloco óptico e cooler.',
      dataAutorizacao: '2026-12-14',
      dataRecebimento: '',
      situacaoConserto: 'Conserto realizado',
      situacaoServico: 'Na autorizada',
      createdAt: mid,
      updatedAt: mid,
    },
    {
      id: generateId(),
      patrimonio: 'PAT-33104',
      equipamento: 'Impressora',
      descricao: 'HP LaserJet Pro M404dw Duplex Wi-Fi',
      unidade: 'Unidade Norte',
      setor: 'Coordenação Pedagógica',
      dataEnvio: '2026-12-13',
      ordemServico: 'OS-88439',
      assistenciaTecnica: 'CN Copiadoras',
      valorServico: '420,00',
      descricaoServico: 'Troca de película do fusor, rolete tracionador e revisão mecânica.',
      dataAutorizacao: '2026-12-15',
      dataRecebimento: '2026-12-17',
      situacaoConserto: 'Conserto realizado',
      situacaoServico: 'Recebido',
      createdAt: mid,
      updatedAt: now,
    },
  ];

  const saidas: SaidaMaterial[] = [
    {
      id: generateId(),
      patrimonio: 'PAT-41022',
      unidade: 'Unidade Barra',
      setor: 'Recepção Principal',
      equipamento: 'All in One LG',
      descricao: 'LG All in One 24V50N · Core i5 · 8GB · SSD 240GB',
      servicoExecutado: 'Formatação completa, atualização de BIOS, instalação do Windows 11 Pro e pacote corporativo.',
      responsavelConserto: 'Rafael Mendes',
      protocoloSaida: 'PS-2026-0001',
      dataSaida: '2026-12-16',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const orcamentos: OrcamentoRecord[] = [
    {
      id: generateId(),
      data: '2026-12-13',
      ordemServico: 'OS-88412',
      fornecedor: 'Prodigital',
      cotacaoNumero: 'COT-2026-309',
      valor: '680,00',
      enviadoEmail: true,
      autorizadoRegional: true,
      autorizadoFornecedor: true,
      createdAt: mid,
      updatedAt: mid,
    },
    {
      id: generateId(),
      data: '2026-12-15',
      ordemServico: 'OS-88450',
      fornecedor: 'Logos Informática',
      cotacaoNumero: 'COT-2026-318',
      valor: '950,00',
      enviadoEmail: true,
      autorizadoRegional: false,
      autorizadoFornecedor: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const historico: HistoryEntry[] = [
    ...entradas.map((e) => ({
      id: generateId(),
      module: 'entrada' as const,
      recordId: e.id,
      action: 'criado' as const,
      recordTitle: `${e.equipamento} · ${e.patrimonio}`,
      performedBy: actorName,
      timestamp: e.createdAt,
      changes: [
        { field: 'Protocolo de Entrada', from: '', to: e.protocoloEntrada },
        { field: 'Unidade / Setor', from: '', to: `${e.unidade} · ${e.setor}` },
      ],
    })),
    ...assistencias.map((a) => ({
      id: generateId(),
      module: 'assistencias' as const,
      recordId: a.id,
      action: 'criado' as const,
      recordTitle: `${a.assistenciaTecnica} · ${a.patrimonio}`,
      performedBy: actorName,
      timestamp: a.createdAt,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: a.ordemServico || '—' },
        { field: 'Situação do Serviço', from: '', to: a.situacaoServico },
      ],
    })),
    ...saidas.map((s) => ({
      id: generateId(),
      module: 'saida' as const,
      recordId: s.id,
      action: 'criado' as const,
      recordTitle: `${s.equipamento} · ${s.patrimonio}`,
      performedBy: actorName,
      timestamp: s.createdAt,
      changes: [
        { field: 'Responsável pelo Conserto', from: '', to: s.responsavelConserto },
        { field: 'Serviço Executado', from: '', to: s.servicoExecutado },
      ],
    })),
    ...orcamentos.map((o) => ({
      id: generateId(),
      module: 'orcamentos' as const,
      recordId: o.id,
      action: 'criado' as const,
      recordTitle: `${o.fornecedor} · ${o.cotacaoNumero}`,
      performedBy: actorName,
      timestamp: o.createdAt,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: o.ordemServico },
        { field: 'Valor', from: '', to: o.valor },
      ],
    })),
  ];

  return {
    entradas,
    devolucoes: [],
    saidas,
    protocolosEnvio: [],
    assistencias,
    orcamentos,
    historico,
    etiquetasImpressas: [],
    users: ensureMasterUser(existingUsers ?? []),
  };
}

export function formatDateTimeBR(isoStr: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function diffRecordFields(
  pairs: { label: string; oldVal: string; newVal: string }[]
): FieldChange[] {
  const diffs: FieldChange[] = [];
  for (const p of pairs) {
    if ((p.oldVal ?? '') !== (p.newVal ?? '')) {
      diffs.push({
        field: p.label,
        from: p.oldVal || 'Vazio',
        to: p.newVal || 'Vazio',
      });
    }
  }
  return diffs;
}

export function buildEntradaDiff(
  prev: EntradaMaterial,
  next: Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'>
): FieldChange[] {
  return diffRecordFields([
    { label: 'Ano', oldVal: prev.ano, newVal: next.ano },
    { label: 'Mês', oldVal: prev.mes, newVal: next.mes },
    { label: 'Protocolo de Entrada', oldVal: prev.protocoloEntrada, newVal: next.protocoloEntrada },
    { label: 'Equipamento', oldVal: prev.equipamento, newVal: next.equipamento },
    { label: 'Patrimônio', oldVal: prev.patrimonio, newVal: next.patrimonio },
    { label: 'Número de Série', oldVal: prev.numeroSerie || '', newVal: next.numeroSerie || '' },
    { label: 'Nome do Computador', oldVal: prev.nomeComputador || '', newVal: next.nomeComputador || '' },
    { label: 'Data de Entrada', oldVal: prev.dataEntrada || '', newVal: next.dataEntrada || '' },
    { label: 'Descrição / Configuração', oldVal: prev.descricao, newVal: next.descricao },
    { label: 'Unidade', oldVal: prev.unidade, newVal: next.unidade },
    { label: 'Setor', oldVal: prev.setor, newVal: next.setor },
    { label: 'Defeito Relatado', oldVal: prev.defeitoRelatado, newVal: next.defeitoRelatado },
    {
      label: 'Acompanha Algo',
      oldVal: prev.acompanhaAlgo ? 'Sim' : 'Não',
      newVal: next.acompanhaAlgo ? 'Sim' : 'Não',
    },
    {
      label: 'Descrição do que Acompanha',
      oldVal: prev.acompanhaDescricao,
      newVal: next.acompanhaDescricao,
    },
  ]);
}

export function buildDevolucaoDiff(
  prev: DevolucaoMaterial,
  next: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>
): FieldChange[] {
  return diffRecordFields([
    { label: 'Ano', oldVal: prev.ano, newVal: next.ano },
    { label: 'Mês', oldVal: prev.mes, newVal: next.mes },
    { label: 'Protocolo de Devolução', oldVal: prev.protocoloDevolucao, newVal: next.protocoloDevolucao },
    { label: 'Equipamento', oldVal: prev.equipamento, newVal: next.equipamento },
    { label: 'Patrimônio', oldVal: prev.patrimonio, newVal: next.patrimonio },
    { label: 'Número de Série', oldVal: prev.numeroSerie || '', newVal: next.numeroSerie || '' },
    { label: 'Descrição / Configuração', oldVal: prev.descricao, newVal: next.descricao },
    { label: 'Unidade', oldVal: prev.unidade, newVal: next.unidade },
    { label: 'Setor', oldVal: prev.setor, newVal: next.setor },
    { label: 'Motivo da Devolução', oldVal: prev.motivoDevolucao, newVal: next.motivoDevolucao },
    {
      label: 'Acompanha Algo',
      oldVal: prev.acompanhaAlgo ? 'Sim' : 'Não',
      newVal: next.acompanhaAlgo ? 'Sim' : 'Não',
    },
    {
      label: 'Descrição do que Acompanha',
      oldVal: prev.acompanhaDescricao,
      newVal: next.acompanhaDescricao,
    },
  ]);
}

export function buildSaidaDiff(
  prev: SaidaMaterial,
  next: Omit<SaidaMaterial, 'id' | 'createdAt' | 'updatedAt'>
): FieldChange[] {
  return diffRecordFields([
    { label: 'Patrimônio', oldVal: prev.patrimonio, newVal: next.patrimonio },
    { label: 'Número de Série', oldVal: prev.numeroSerie || '', newVal: next.numeroSerie || '' },
    { label: 'Unidade', oldVal: prev.unidade, newVal: next.unidade },
    { label: 'Setor', oldVal: prev.setor, newVal: next.setor },
    { label: 'Equipamento', oldVal: prev.equipamento, newVal: next.equipamento },
    { label: 'Descrição', oldVal: prev.descricao, newVal: next.descricao },
    { label: 'Serviço Executado', oldVal: prev.servicoExecutado, newVal: next.servicoExecutado },
    {
      label: 'Responsável pelo Conserto',
      oldVal: prev.responsavelConserto,
      newVal: next.responsavelConserto,
    },
    { label: 'Protocolo de Saída', oldVal: prev.protocoloSaida, newVal: next.protocoloSaida },
    { label: 'Data da Saída', oldVal: prev.dataSaida, newVal: next.dataSaida },
  ]);
}

export function buildAssistenciaDiff(
  prev: AssistenciaRecord,
  next: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>
): FieldChange[] {
  return diffRecordFields([
    { label: 'Patrimônio', oldVal: prev.patrimonio, newVal: next.patrimonio },
    { label: 'Número de Série', oldVal: prev.numeroSerie || '', newVal: next.numeroSerie || '' },
    { label: 'Equipamento', oldVal: prev.equipamento, newVal: next.equipamento },
    { label: 'Descrição', oldVal: prev.descricao, newVal: next.descricao },
    { label: 'Unidade', oldVal: prev.unidade, newVal: next.unidade },
    { label: 'Setor', oldVal: prev.setor, newVal: next.setor },
    { label: 'Data de Envio', oldVal: prev.dataEnvio, newVal: next.dataEnvio },
    { label: 'Ordem de Serviço', oldVal: prev.ordemServico, newVal: next.ordemServico },
    {
      label: 'Assistência Técnica',
      oldVal: prev.assistenciaTecnica,
      newVal: next.assistenciaTecnica,
    },
    { label: 'Valor do Serviço', oldVal: prev.valorServico, newVal: next.valorServico },
    { label: 'Descrição do Serviço', oldVal: prev.descricaoServico, newVal: next.descricaoServico },
    { label: 'Data da Autorização', oldVal: prev.dataAutorizacao, newVal: next.dataAutorizacao },
    { label: 'Data de Recebimento', oldVal: prev.dataRecebimento, newVal: next.dataRecebimento },
    {
      label: 'Situação do Conserto',
      oldVal: prev.situacaoConserto,
      newVal: next.situacaoConserto,
    },
    { label: 'Situação do Serviço', oldVal: prev.situacaoServico, newVal: next.situacaoServico },
  ]);
}

export function buildOrcamentoDiff(
  prev: OrcamentoRecord,
  next: Omit<OrcamentoRecord, 'id' | 'createdAt' | 'updatedAt'>
): FieldChange[] {
  return diffRecordFields([
    { label: 'Data', oldVal: prev.data, newVal: next.data },
    {
      label: 'Tipo de Ordem',
      oldVal: prev.tipoOrdem || 'Ordem de Serviço',
      newVal: next.tipoOrdem || 'Ordem de Serviço',
    },
    { label: 'Ordem de Serviço / Compra', oldVal: prev.ordemServico, newVal: next.ordemServico },
    { label: 'Fornecedor', oldVal: prev.fornecedor, newVal: next.fornecedor },
    { label: 'Cotação N°', oldVal: prev.cotacaoNumero, newVal: next.cotacaoNumero },
    { label: 'Patrimônio', oldVal: prev.patrimonio || '', newVal: next.patrimonio || '' },
    { label: 'Número de Série', oldVal: prev.numeroSerie || '', newVal: next.numeroSerie || '' },
    { label: 'Solicitante', oldVal: prev.solicitante || '', newVal: next.solicitante || '' },
    { label: 'Responsável', oldVal: prev.responsavel || '', newVal: next.responsavel || '' },
    { label: 'Unidade', oldVal: prev.unidade || '', newVal: next.unidade || '' },
    { label: 'Setor', oldVal: prev.setor || '', newVal: next.setor || '' },
    { label: 'CNPJ', oldVal: prev.cnpj || '', newVal: next.cnpj || '' },
    { label: 'Quantidade', oldVal: prev.quantidade || '', newVal: next.quantidade || '' },
    { label: 'Valor Unitário', oldVal: prev.valorUnitario || '', newVal: next.valorUnitario || '' },
    { label: 'Frete', oldVal: prev.frete || '', newVal: next.frete || '' },
    { label: 'Descrição', oldVal: prev.descricao || '', newVal: next.descricao || '' },
    {
      label: 'Itens',
      oldVal: (prev.itens || [])
        .map((it) => `${it.quantidade || '1'}x ${it.descricao || '—'}`)
        .join(' | '),
      newVal: (next.itens || [])
        .map((it) => `${it.quantidade || '1'}x ${it.descricao || '—'}`)
        .join(' | '),
    },
    { label: 'Valor Total', oldVal: prev.valor, newVal: next.valor },
    {
      label: 'Enviado e-mail',
      oldVal: prev.enviadoEmail ? 'Sim' : 'Não',
      newVal: next.enviadoEmail ? 'Sim' : 'Não',
    },
    {
      label: 'Autorizado regional',
      oldVal: prev.autorizadoRegional ? 'Sim' : 'Não',
      newVal: next.autorizadoRegional ? 'Sim' : 'Não',
    },
    {
      label: 'Autorizado fornecedor',
      oldVal: prev.autorizadoFornecedor ? 'Sim' : 'Não',
      newVal: next.autorizadoFornecedor ? 'Sim' : 'Não',
    },
  ]);
}

