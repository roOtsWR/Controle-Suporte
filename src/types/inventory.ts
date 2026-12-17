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
  | 'saida'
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

export interface SaidaMaterial {
  id: string;
  patrimonio: string;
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

export type SituacaoConserto = 'Conserto realizado' | 'Sem conserto';
export type SituacaoServico = 'Na autorizada' | 'Recebido';

export interface AssistenciaRecord {
  id: string;
  patrimonio: string;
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

export interface OrcamentoRecord {
  id: string;
  data: string;
  ordemServico: string;
  fornecedor: string;
  cotacaoNumero: string;
  valor: string;
  enviadoEmail: boolean;
  autorizadoRegional: boolean;
  autorizadoFornecedor: boolean;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type HistoryModule = 'entrada' | 'saida' | 'assistencias' | 'orcamentos';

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

export interface AppDatabase {
  entradas: EntradaMaterial[];
  saidas: SaidaMaterial[];
  assistencias: AssistenciaRecord[];
  orcamentos: OrcamentoRecord[];
  historico: HistoryEntry[];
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
