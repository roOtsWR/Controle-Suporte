export type EquipmentStatus = 'pendente' | 'assistencia' | 'concluido';

export type UserRole = 'master' | 'user';

export interface AppUser {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  blocked: boolean;
  passwordResetRequired: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type AppSection =
  | 'dashboard'
  | 'entrada'
  | 'devolucao'
  | 'saida'
  | 'protocoloEnvio'
  | 'assistencias'
  | 'orcamentos'
  | 'pesquisa'
  | 'usuarios';

export interface EntradaMaterial {
  id: string;
  ano: string;
  mes: string;
  protocoloEntrada: string;
  equipamento: string;
  patrimonio: string;
  numeroSerie?: string;
  nomeComputador?: string;
  dataEntrada?: string;
  descricao: string;
  unidade: string;
  setor: string;
  defeitoRelatado: string;
  acompanhaAlgo: boolean;
  acompanhaDescricao: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DevolucaoMaterial {
  id: string;
  ano: string;
  mes: string;
  protocoloDevolucao: string;
  equipamento: string;
  patrimonio: string;
  numeroSerie?: string;
  descricao: string;
  unidade: string;
  setor: string;
  motivoDevolucao: string;
  acompanhaAlgo: boolean;
  acompanhaDescricao: string;
  status: 'Devolução da unidade';
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SaidaMaterial {
  id: string;
  patrimonio: string;
  numeroSerie?: string;
  unidade: string;
  setor: string;
  equipamento: string;
  descricao: string;
  servicoExecutado: string;
  responsavelConserto: string;
  protocoloSaida: string;
  dataSaida: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProtocolItem {
  id: string;
  material: string;
  configuracao: string;
  servicoExecutado: string;
  numeroPatrimonio: string;
}

export interface ProtocoloEnvioRecord {
  id: string;
  protocolCode: string;
  items: ProtocolItem[];
  observacoes: string;
  sedeRemetente: string;
  sedeDestino: string;
  createdAtISO: string;
  createdByName: string;
  motoristaName: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type SituacaoConserto = 'Conserto realizado' | 'Sem conserto' | 'Pendente';
export type SituacaoServico = 'Na autorizada' | 'Recebido';

export interface AssistenciaRecord {
  id: string;
  patrimonio: string;
  numeroSerie?: string;
  equipamento: string;
  descricao: string;
  unidade: string;
  setor: string;
  dataEnvio: string;
  ordemServico: string;
  assistenciaTecnica: string;
  valorServico: string;
  descricaoServico: string;
  dataAutorizacao: string;
  dataRecebimento: string;
  situacaoConserto: SituacaoConserto;
  situacaoServico: SituacaoServico;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrcamentoTipoOrdem = 'Ordem de Serviço' | 'Ordem de Compra';

export interface OrcamentoItem {
  id: string;
  descricao: string;
  quantidade: string;
  valorUnitario: string;
  subtotal?: string;
}

export interface OrcamentoRecord {
  id: string;
  data: string;
  tipoOrdem?: OrcamentoTipoOrdem;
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
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type HistoryModule =
  | 'entrada'
  | 'devolucao'
  | 'saida'
  | 'protocoloEnvio'
  | 'assistencias'
  | 'orcamentos';

export type HistoryAction = 'criado' | 'editado' | 'excluido';

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

export interface HistoryEntry {
  id: string;
  module: HistoryModule;
  recordId: string;
  action: HistoryAction;
  recordTitle: string;
  performedBy?: string;
  timestamp: string;
  changes: FieldChange[];
}

export type EtiquetaPrintMotivo =
  | 'Primeira impressão'
  | 'Reimpressão — rasgada/danificada'
  | 'Reimpressão — troca de local/nome'
  | 'Outro';

export type EtiquetaPrintAcao = 'pdf_baixado' | 'pdf_visualizado';

export interface EtiquetaPrintLog {
  id: string;
  nome: string;
  pat: string;
  cfg: string;
  loc: string;
  sede: string;
  data: string;
  qtd: number;
  motivo: EtiquetaPrintMotivo;
  acao: EtiquetaPrintAcao;
  printedBy?: string;
  printedAt: string;
  ownerUid?: string;
}

export interface AppDatabase {
  entradas: EntradaMaterial[];
  devolucoes: DevolucaoMaterial[];
  saidas: SaidaMaterial[];
  protocolosEnvio: ProtocoloEnvioRecord[];
  assistencias: AssistenciaRecord[];
  orcamentos: OrcamentoRecord[];
  historico: HistoryEntry[];
  etiquetasImpressas: EtiquetaPrintLog[];
  users: AppUser[];
}

export interface GlobalSearchMatch {
  id: string;
  module: AppSection;
  moduleLabel: string;
  title: string;
  subtitle: string;
  patrimonio?: string;
  status?: EquipmentStatus | string;
  matchedFields: { label: string; value: string }[];
  updatedAt: string;
}
