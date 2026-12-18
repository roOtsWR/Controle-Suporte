import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { firestore, handleFirestoreError, OperationType } from '../firebase';
import { ensureMasterUser } from './auth';
import {
  AppDatabase,
  AppUser,
  AssistenciaRecord,
  EntradaMaterial,
  HistoryEntry,
  OrcamentoRecord,
  SaidaMaterial,
} from '../types/inventory';

const sanitizeId = (raw: string): string => {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return (cleaned || `rec-${Date.now()}`).slice(0, 128);
};

const clip = (val: string | undefined, maxLen: number): string =>
  (val ?? '').toString().slice(0, maxLen);

export function toFirestoreEntrada(item: EntradaMaterial, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    ano: clip(item.ano, 10) || '2026',
    mes: clip(item.mes, 30) || '01',
    protocoloEntrada: clip(item.protocoloEntrada, 100) || '-',
    equipamento: clip(item.equipamento, 120) || 'Equipamento',
    patrimonio: clip(item.patrimonio, 100) || '-',
    nomeComputador: clip(item.nomeComputador, 120),
    descricao: clip(item.descricao, 1000),
    unidade: clip(item.unidade, 150) || '-',
    setor: clip(item.setor, 150) || '-',
    defeitoRelatado: clip(item.defeitoRelatado, 2000),
    acompanhaAlgo: Boolean(item.acompanhaAlgo),
    acompanhaDescricao: clip(item.acompanhaDescricao, 1000),
    createdBy: clip(item.createdBy, 120),
    updatedBy: clip(item.updatedBy, 120),
    createdAt: clip(item.createdAt, 64),
    updatedAt: clip(item.updatedAt, 64),
    ownerUid,
  };
}

export function toFirestoreSaida(item: SaidaMaterial, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    patrimonio: clip(item.patrimonio, 100) || '-',
    unidade: clip(item.unidade, 150) || '-',
    setor: clip(item.setor, 150) || '-',
    equipamento: clip(item.equipamento, 120) || 'Equipamento',
    descricao: clip(item.descricao, 1000),
    servicoExecutado: clip(item.servicoExecutado, 2000) || '-',
    responsavelConserto: clip(item.responsavelConserto, 150) || '-',
    protocoloSaida: clip(item.protocoloSaida, 100),
    dataSaida: clip(item.dataSaida, 32),
    createdBy: clip(item.createdBy, 120),
    updatedBy: clip(item.updatedBy, 120),
    createdAt: clip(item.createdAt, 64),
    updatedAt: clip(item.updatedAt, 64),
    ownerUid,
  };
}

export function toFirestoreAssistencia(item: AssistenciaRecord, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    patrimonio: clip(item.patrimonio, 100) || '-',
    equipamento: clip(item.equipamento, 120) || 'Equipamento',
    descricao: clip(item.descricao, 1000),
    unidade: clip(item.unidade, 150) || '-',
    setor: clip(item.setor, 150) || '-',
    dataEnvio: clip(item.dataEnvio, 32) || '-',
    ordemServico: clip(item.ordemServico, 100),
    assistenciaTecnica: clip(item.assistenciaTecnica, 150) || '-',
    valorServico: clip(item.valorServico, 60),
    descricaoServico: clip(item.descricaoServico, 2000),
    dataAutorizacao: clip(item.dataAutorizacao, 32),
    dataRecebimento: clip(item.dataRecebimento, 32),
    situacaoConserto: item.situacaoConserto,
    situacaoServico: item.situacaoServico,
    createdBy: clip(item.createdBy, 120),
    updatedBy: clip(item.updatedBy, 120),
    createdAt: clip(item.createdAt, 64),
    updatedAt: clip(item.updatedAt, 64),
    ownerUid,
  };
}

export function toFirestoreOrcamento(item: OrcamentoRecord, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    data: clip(item.data, 32) || '-',
    ordemServico: clip(item.ordemServico, 100) || '-',
    fornecedor: clip(item.fornecedor, 150) || '-',
    cotacaoNumero: clip(item.cotacaoNumero, 100) || '-',
    valor: clip(item.valor, 60) || '0,00',
    enviadoEmail: Boolean(item.enviadoEmail),
    autorizadoRegional: Boolean(item.autorizadoRegional),
    autorizadoFornecedor: Boolean(item.autorizadoFornecedor),
    createdBy: clip(item.createdBy, 120),
    updatedBy: clip(item.updatedBy, 120),
    createdAt: clip(item.createdAt, 64),
    updatedAt: clip(item.updatedAt, 64),
    ownerUid,
  };
}

export function toFirestoreHistorico(item: HistoryEntry, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    module: item.module,
    recordId: clip(item.recordId, 128) || 'unknown',
    action: item.action,
    recordTitle: clip(item.recordTitle, 300) || 'Registro',
    performedBy: clip(item.performedBy, 120),
    timestamp: clip(item.timestamp, 64),
    changes: (item.changes || []).slice(0, 25).map((c) => ({
      field: clip(c.field, 120),
      from: clip(c.from, 500),
      to: clip(c.to, 500),
    })),
    ownerUid,
  };
}

export function toFirestoreAppUser(item: AppUser, ownerUid: string) {
  const payload: Record<string, unknown> = {
    id: sanitizeId(item.id),
    username: clip(item.username, 120),
    passwordHash: clip(item.passwordHash, 128),
    role: item.role,
    blocked: Boolean(item.blocked),
    passwordResetRequired: Boolean(item.passwordResetRequired),
    createdAt: clip(item.createdAt, 64),
    ownerUid,
  };
  if (item.lastLoginAt) {
    payload.lastLoginAt = clip(item.lastLoginAt, 64);
  }
  return payload;
}

export async function createCloudDoc(
  colName: string,
  id: string,
  payload: Record<string, unknown>
): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await setDoc(doc(firestore, colName, safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${colName}/${safeId}`);
  }
}

export async function updateCloudDoc(
  colName: string,
  id: string,
  patch: Record<string, unknown>
): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await updateDoc(doc(firestore, colName, safeId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${colName}/${safeId}`);
  }
}

export async function deleteCloudDoc(colName: string, id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(firestore, colName, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${colName}/${safeId}`);
  }
}

export async function uploadFullDatabaseToCloud(
  dbData: AppDatabase,
  ownerUid: string
): Promise<void> {
  const getExistingIds = async (colName: string, maxDocs = 500): Promise<Set<string>> => {
    try {
      const snap = await getDocs(query(collection(firestore, colName), limit(maxDocs)));
      return new Set(snap.docs.map((d) => d.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [
    existingEntradas,
    existingSaidas,
    existingAssistencias,
    existingOrcamentos,
    existingHistorico,
    existingUsers,
  ] = await Promise.all([
    getExistingIds('entradas', 500),
    getExistingIds('saidas', 500),
    getExistingIds('assistencias', 500),
    getExistingIds('orcamentos', 500),
    getExistingIds('historico', 500),
    getExistingIds('appUsers', 200),
  ]);

  type BatchOp = {
    type: 'set' | 'update';
    col: string;
    id: string;
    data: Record<string, unknown>;
  };

  const operations: BatchOp[] = [];

  for (const e of dbData.entradas) {
    const id = sanitizeId(e.id);
    const full = toFirestoreEntrada(e, ownerUid);
    if (existingEntradas.has(id)) {
      operations.push({
        type: 'update',
        col: 'entradas',
        id,
        data: {
          ano: full.ano,
          mes: full.mes,
          protocoloEntrada: full.protocoloEntrada,
          equipamento: full.equipamento,
          patrimonio: full.patrimonio,
          descricao: full.descricao,
          unidade: full.unidade,
          setor: full.setor,
          defeitoRelatado: full.defeitoRelatado,
          acompanhaAlgo: full.acompanhaAlgo,
          acompanhaDescricao: full.acompanhaDescricao,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'entradas', id, data: full });
    }
  }

  for (const s of dbData.saidas) {
    const id = sanitizeId(s.id);
    const full = toFirestoreSaida(s, ownerUid);
    if (existingSaidas.has(id)) {
      operations.push({
        type: 'update',
        col: 'saidas',
        id,
        data: {
          patrimonio: full.patrimonio,
          unidade: full.unidade,
          setor: full.setor,
          equipamento: full.equipamento,
          descricao: full.descricao,
          servicoExecutado: full.servicoExecutado,
          responsavelConserto: full.responsavelConserto,
          protocoloSaida: full.protocoloSaida,
          dataSaida: full.dataSaida,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'saidas', id, data: full });
    }
  }

  for (const a of dbData.assistencias) {
    const id = sanitizeId(a.id);
    const full = toFirestoreAssistencia(a, ownerUid);
    if (existingAssistencias.has(id)) {
      operations.push({
        type: 'update',
        col: 'assistencias',
        id,
        data: {
          patrimonio: full.patrimonio,
          equipamento: full.equipamento,
          descricao: full.descricao,
          unidade: full.unidade,
          setor: full.setor,
          dataEnvio: full.dataEnvio,
          ordemServico: full.ordemServico,
          assistenciaTecnica: full.assistenciaTecnica,
          valorServico: full.valorServico,
          descricaoServico: full.descricaoServico,
          dataAutorizacao: full.dataAutorizacao,
          dataRecebimento: full.dataRecebimento,
          situacaoConserto: full.situacaoConserto,
          situacaoServico: full.situacaoServico,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'assistencias', id, data: full });
    }
  }

  for (const o of dbData.orcamentos) {
    const id = sanitizeId(o.id);
    const full = toFirestoreOrcamento(o, ownerUid);
    if (existingOrcamentos.has(id)) {
      operations.push({
        type: 'update',
        col: 'orcamentos',
        id,
        data: {
          data: full.data,
          ordemServico: full.ordemServico,
          fornecedor: full.fornecedor,
          cotacaoNumero: full.cotacaoNumero,
          valor: full.valor,
          enviadoEmail: full.enviadoEmail,
          autorizadoRegional: full.autorizadoRegional,
          autorizadoFornecedor: full.autorizadoFornecedor,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'orcamentos', id, data: full });
    }
  }

  for (const h of dbData.historico) {
    const id = sanitizeId(h.id);
    if (!existingHistorico.has(id)) {
      operations.push({
        type: 'set',
        col: 'historico',
        id,
        data: toFirestoreHistorico(h, ownerUid),
      });
    }
  }

  for (const u of dbData.users) {
    const id = sanitizeId(u.id);
    const full = toFirestoreAppUser(u, ownerUid);
    if (existingUsers.has(id)) {
      const userPatch: Record<string, unknown> = {
        passwordHash: full.passwordHash,
        blocked: u.role === 'master' ? false : Boolean(full.blocked),
        passwordResetRequired: Boolean(full.passwordResetRequired),
      };
      if (full.lastLoginAt) {
        userPatch.lastLoginAt = full.lastLoginAt;
      }
      operations.push({
        type: 'update',
        col: 'appUsers',
        id,
        data: userPatch,
      });
    } else {
      operations.push({ type: 'set', col: 'appUsers', id, data: full });
    }
  }

  const CHUNK_SIZE = 400;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const chunk = operations.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const ref = doc(firestore, op.col, op.id);
      if (op.type === 'set') {
        batch.set(ref, op.data);
      } else {
        batch.update(ref, op.data);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'batch_upload');
    }
  }
}

export async function fetchFullDatabaseFromCloud(): Promise<AppDatabase> {
  const fetchCol = async <T,>(colName: string, maxDocs = 500): Promise<T[]> => {
    try {
      const snap = await getDocs(query(collection(firestore, colName), limit(maxDocs)));
      return snap.docs.map((d) => d.data() as T);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [entradas, saidas, assistencias, orcamentos, historico, users] = await Promise.all([
    fetchCol<EntradaMaterial>('entradas', 500),
    fetchCol<SaidaMaterial>('saidas', 500),
    fetchCol<AssistenciaRecord>('assistencias', 500),
    fetchCol<OrcamentoRecord>('orcamentos', 500),
    fetchCol<HistoryEntry>('historico', 500),
    fetchCol<AppUser>('appUsers', 200),
  ]);

  return {
    entradas,
    devolucoes: [],
    saidas,
    protocolosEnvio: [],
    assistencias,
    orcamentos,
    historico,
    users: ensureMasterUser(users),
  };
}

export function subscribeToCloudCollections(
  onUpdate: (partial: Partial<AppDatabase>) => void,
  onSyncReady?: () => void
): () => void {
  const readyState = {
    entradas: false,
    saidas: false,
    assistencias: false,
    orcamentos: false,
    historico: false,
    users: false,
  };
  let notified = false;
  const markReady = (key: keyof typeof readyState) => {
    readyState[key] = true;
    if (!notified && Object.values(readyState).every(Boolean)) {
      notified = true;
      onSyncReady?.();
    }
  };

  const unsubEntradas = onSnapshot(
    query(collection(firestore, 'entradas'), limit(500)),
    (snap) => {
      onUpdate({
        entradas: snap.docs.map((d) => d.data() as EntradaMaterial),
      });
      markReady('entradas');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'entradas')
  );

  const unsubSaidas = onSnapshot(
    query(collection(firestore, 'saidas'), limit(500)),
    (snap) => {
      onUpdate({
        saidas: snap.docs.map((d) => d.data() as SaidaMaterial),
      });
      markReady('saidas');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'saidas')
  );

  const unsubAssistencias = onSnapshot(
    query(collection(firestore, 'assistencias'), limit(500)),
    (snap) => {
      onUpdate({
        assistencias: snap.docs.map((d) => d.data() as AssistenciaRecord),
      });
      markReady('assistencias');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'assistencias')
  );

  const unsubOrcamentos = onSnapshot(
    query(collection(firestore, 'orcamentos'), limit(500)),
    (snap) => {
      onUpdate({
        orcamentos: snap.docs.map((d) => d.data() as OrcamentoRecord),
      });
      markReady('orcamentos');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'orcamentos')
  );

  const unsubHistorico = onSnapshot(
    query(collection(firestore, 'historico'), limit(500)),
    (snap) => {
      onUpdate({
        historico: snap.docs.map((d) => d.data() as HistoryEntry),
      });
      markReady('historico');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'historico')
  );

  const unsubUsers = onSnapshot(
    query(collection(firestore, 'appUsers'), limit(200)),
    (snap) => {
      onUpdate({
        users: snap.docs.map((d) => d.data() as AppUser),
      });
      markReady('users');
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'appUsers')
  );

  return () => {
    unsubEntradas();
    unsubSaidas();
    unsubAssistencias();
    unsubOrcamentos();
    unsubHistorico();
    unsubUsers();
  };
}
