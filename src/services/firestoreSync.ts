import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  formatRecordIdentifier,
  getRecordIdentifierKey,
  identifiersMatch,
} from '../constants/catalogs';
import {
  findEntradaComputerConflict,
  normalizeComputerKey,
} from '../constants/computerCatalog';
import {
  firestore,
  handleFirestoreError,
  isMasterGoogleUser,
  OperationType,
} from '../firebase';
import {
  AppDatabase,
  AssistenciaRecord,
  DevolucaoMaterial,
  EntradaMaterial,
  EtiquetaPrintAcao,
  EtiquetaPrintLog,
  EtiquetaPrintMotivo,
  FieldChange,
  HistoryEntry,
  HistoryModule,
  OrcamentoItem,
  OrcamentoRecord,
  ProtocolItem,
  ProtocoloEnvioRecord,
  SaidaMaterial,
} from '../types/inventory';
import { EtiquetaItem } from './pimaco6180';
import {
  buildAssistenciaDiff,
  buildDevolucaoDiff,
  buildEntradaDiff,
  buildOrcamentoDiff,
  buildSaidaDiff,
  findMatchingAssistencia,
  generateId,
  getEntradaStatus,
  lookupEntradaByPatrimonio,
} from './storage';

export interface CollaboratorProfileDoc {
  id: string;
  displayName: string;
  role: 'master' | 'user';
  createdAt: string;
  lastLoginAt?: string;
  ownerUid: string;
}

export interface BlockedUserDoc {
  id: string;
  blockedByUid: string;
  reason?: string;
  blockedAt: string;
}

const sanitizeId = (raw: string): string => {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-');
  return (cleaned || `rec-${Date.now()}`).slice(0, 128);
};

const clip = (val: string | undefined | null, maxLen: number): string =>
  (val ?? '').toString().slice(0, maxLen);

const sanitizeProtocolItems = (items: ProtocolItem[]): ProtocolItem[] =>
  (items || []).slice(0, 100).map((it) => ({
    id: sanitizeId(it.id || generateId()),
    material: clip(it.material, 250),
    configuracao: clip(it.configuracao, 1000),
    servicoExecutado: clip(it.servicoExecutado, 1000),
    numeroPatrimonio: clip(it.numeroPatrimonio, 100),
  }));

const sanitizeOrcamentoItems = (items?: OrcamentoItem[]): OrcamentoItem[] =>
  (items || []).slice(0, 100).map((it) => ({
    id: sanitizeId(it.id || generateId()),
    descricao: clip(it.descricao, 1000),
    quantidade: clip(it.quantidade, 32) || '1',
    valorUnitario: clip(it.valorUnitario, 60),
    subtotal: clip(it.subtotal, 60),
  }));

export function toFirestoreEntrada(item: EntradaMaterial, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    ano: clip(item.ano, 10) || String(new Date().getFullYear()),
    mes: clip(item.mes, 30) || String(new Date().getMonth() + 1).padStart(2, '0'),
    protocoloEntrada: clip(item.protocoloEntrada, 100) || '-',
    equipamento: clip(item.equipamento, 120) || 'Equipamento',
    patrimonio: clip(item.patrimonio, 100),
    numeroSerie: clip(item.numeroSerie, 100),
    nomeComputador: clip(item.nomeComputador, 120),
    dataEntrada: clip(item.dataEntrada || item.createdAt.slice(0, 10), 32),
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

export function toFirestoreDevolucao(item: DevolucaoMaterial, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    ano: clip(item.ano, 10) || String(new Date().getFullYear()),
    mes: clip(item.mes, 30) || String(new Date().getMonth() + 1).padStart(2, '0'),
    protocoloDevolucao: clip(item.protocoloDevolucao, 100) || '-',
    equipamento: clip(item.equipamento, 120) || 'Equipamento',
    patrimonio: clip(item.patrimonio, 100),
    numeroSerie: clip(item.numeroSerie, 100),
    descricao: clip(item.descricao, 1000),
    unidade: clip(item.unidade, 150) || '-',
    setor: clip(item.setor, 150) || '-',
    motivoDevolucao: clip(item.motivoDevolucao, 2000),
    acompanhaAlgo: Boolean(item.acompanhaAlgo),
    acompanhaDescricao: clip(item.acompanhaDescricao, 1000),
    status: 'Devolução da unidade' as const,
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
    patrimonio: clip(item.patrimonio, 100),
    numeroSerie: clip(item.numeroSerie, 100),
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

export function toFirestoreProtocoloEnvio(item: ProtocoloEnvioRecord, ownerUid: string) {
  return {
    id: sanitizeId(item.id),
    protocolCode: clip(item.protocolCode, 100) || '-',
    items: sanitizeProtocolItems(item.items),
    observacoes: clip(item.observacoes, 3000),
    sedeRemetente: clip(item.sedeRemetente, 150) || '-',
    sedeDestino: clip(item.sedeDestino, 150) || '-',
    createdAtISO: clip(item.createdAtISO || item.createdAt, 64),
    createdByName: clip(item.createdByName, 120),
    motoristaName: clip(item.motoristaName, 120),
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
    patrimonio: clip(item.patrimonio, 100),
    numeroSerie: clip(item.numeroSerie, 100),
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
    situacaoConserto:
      item.situacaoConserto === 'Sem conserto'
        ? 'Sem conserto'
        : item.situacaoConserto === 'Pendente'
          ? 'Pendente'
          : 'Conserto realizado',
    situacaoServico: item.situacaoServico === 'Recebido' ? 'Recebido' : 'Na autorizada',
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
    tipoOrdem:
      item.tipoOrdem === 'Ordem de Compra'
        ? ('Ordem de Compra' as const)
        : ('Ordem de Serviço' as const),
    ordemServico: clip(item.ordemServico, 100) || '-',
    fornecedor: clip(item.fornecedor, 150) || '-',
    cotacaoNumero: clip(item.cotacaoNumero, 100),
    patrimonio: clip(item.patrimonio, 100),
    numeroSerie: clip(item.numeroSerie, 100),
    solicitante: clip(item.solicitante, 150),
    responsavel: clip(item.responsavel, 150),
    setor: clip(item.setor, 150),
    unidade: clip(item.unidade, 150),
    cnpj: clip(item.cnpj, 60),
    quantidade: clip(item.quantidade, 32),
    valorUnitario: clip(item.valorUnitario, 60),
    frete: clip(item.frete, 60),
    descricao: clip(item.descricao, 2000),
    itens: sanitizeOrcamentoItems(item.itens),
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

function buildHistoryDoc(
  module: HistoryModule,
  recordId: string,
  action: 'criado' | 'editado' | 'excluido',
  recordTitle: string,
  performedBy: string,
  ownerUid: string,
  changes: FieldChange[],
  timestamp: string
) {
  const id = sanitizeId(`h-${generateId()}`);
  const entry: HistoryEntry = {
    id,
    module,
    recordId: sanitizeId(recordId),
    action,
    recordTitle: clip(recordTitle, 300) || 'Registro',
    performedBy: clip(performedBy, 120),
    timestamp,
    changes: changes.slice(0, 25),
  };
  return { id, data: toFirestoreHistorico(entry, ownerUid) };
}

export function toFirestoreEtiquetaPrintLog(item: EtiquetaPrintLog, ownerUid: string) {
  const safeQtd = Math.max(1, Math.min(300, Math.floor(Number(item.qtd) || 1)));
  return {
    id: sanitizeId(item.id),
    nome: clip(item.nome.trim(), 120) || 'Computador',
    pat: clip(item.pat, 100),
    cfg: clip(item.cfg, 500),
    loc: clip(item.loc, 200),
    sede: clip(item.sede.trim(), 16) || 'PA',
    data: clip(item.data, 32),
    qtd: safeQtd,
    motivo: item.motivo,
    acao: item.acao,
    printedBy: clip(item.printedBy, 120),
    printedAt: clip(item.printedAt, 64),
    ownerUid,
  };
}

export async function saveEtiquetasPrintLogCloud(
  items: EtiquetaItem[],
  acao: EtiquetaPrintAcao,
  motivo: EtiquetaPrintMotivo,
  actorName: string,
  actorUid: string
): Promise<void> {
  if (!items || items.length === 0) return;
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  for (const it of items) {
    const id = sanitizeId(`etq-${generateId()}`);
    const entry: EtiquetaPrintLog = {
      id,
      nome: it.nome.trim(),
      pat: it.pat.trim(),
      cfg: it.cfg.trim(),
      loc: it.loc.trim(),
      sede: it.sede || 'PA',
      data: it.data.trim(),
      qtd: Math.max(1, Math.min(300, Math.floor(Number(it.qtd) || 1))),
      motivo,
      acao,
      printedBy: actorName,
      printedAt: now,
    };
    batch.set(doc(firestore, 'etiquetasImpressas', id), toFirestoreEtiquetaPrintLog(entry, actorUid));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'etiquetasImpressas');
  }
}

export async function deleteEtiquetaPrintLogCloud(id: string): Promise<void> {
  const safeId = sanitizeId(id);
  try {
    await deleteDoc(doc(firestore, 'etiquetasImpressas', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `etiquetasImpressas/${safeId}`);
  }
}

export async function checkIsUserBlocked(user: User): Promise<boolean> {
  if (isMasterGoogleUser(user)) return false;
  const uid = sanitizeId(user.uid);
  try {
    const snap = await getDoc(doc(firestore, 'blockedUsers', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `blockedUsers/${uid}`);
  }
}

export async function upsertCollaboratorProfile(user: User): Promise<CollaboratorProfileDoc> {
  const uid = sanitizeId(user.uid);
  const now = new Date().toISOString();
  const displayName =
    clip(user.displayName?.trim() || user.email?.split('@')[0] || 'Colaborador', 120) ||
    'Colaborador';
  const role: 'master' | 'user' = isMasterGoogleUser(user) ? 'master' : 'user';
  const ref = doc(firestore, 'collaborators', uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: CollaboratorProfileDoc = {
        id: uid,
        displayName,
        role,
        createdAt: now,
        lastLoginAt: now,
        ownerUid: uid,
      };
      await setDoc(ref, payload);
      return payload;
    }

    const existing = snap.data() as CollaboratorProfileDoc;
    await updateDoc(ref, {
      displayName,
      lastLoginAt: now,
    });
    return {
      ...existing,
      displayName,
      lastLoginAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `collaborators/${uid}`);
  }
}

export async function setCollaboratorBlocked(
  targetUid: string,
  blocked: boolean,
  masterUid: string,
  reason = ''
): Promise<void> {
  const safeUid = sanitizeId(targetUid);
  const ref = doc(firestore, 'blockedUsers', safeUid);
  try {
    if (blocked) {
      const payload: BlockedUserDoc = {
        id: safeUid,
        blockedByUid: sanitizeId(masterUid),
        reason: clip(reason, 300),
        blockedAt: new Date().toISOString(),
      };
      await setDoc(ref, payload);
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, blocked ? OperationType.CREATE : OperationType.DELETE, `blockedUsers/${safeUid}`);
  }
}

export async function deleteCollaboratorProfile(targetUid: string): Promise<void> {
  const safeUid = sanitizeId(targetUid);
  try {
    await deleteDoc(doc(firestore, 'collaborators', safeUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `collaborators/${safeUid}`);
  }
}

// ==========================================
// ENTRADAS
// ==========================================

export async function saveEntradaCloud(
  db: AppDatabase,
  data: Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
    confirmComputerReassignment?: boolean;
  },
  actorName: string,
  actorUid: string,
  editing?: EntradaMaterial | null
): Promise<{ ok: boolean; error?: string }> {
  const pat = (data.patrimonio || '').trim();
  const serial = (data.numeroSerie || '').trim();
  const equip = (data.equipamento || '').trim();
  const unidade = (data.unidade || '').trim();
  const setor = (data.setor || '').trim();
  const proto = (data.protocoloEntrada || '').trim();
  const nomeComp = (data.nomeComputador || '').trim();

  if (!proto || !equip || (!pat && !serial) || !unidade || !setor) {
    return {
      ok: false,
      error: 'Preencha Protocolo, Equipamento, Unidade, Setor e informe o Patrimônio ou o Número de Série.',
    };
  }

  const idLabel = formatRecordIdentifier(pat, serial);
  const protoKey = proto.toLowerCase();

  const dupProtoPat = db.entradas.find(
    (e) =>
      e.id !== editing?.id &&
      e.protocoloEntrada.trim().toLowerCase() === protoKey &&
      identifiersMatch(e, { patrimonio: pat, numeroSerie: serial })
  );
  if (dupProtoPat) {
    return {
      ok: false,
      error: `Já existe uma entrada para ${idLabel} no protocolo ${proto}.`,
    };
  }

  if (!editing) {
    const openSamePat = db.entradas.find(
      (e) =>
        identifiersMatch(e, { patrimonio: pat, numeroSerie: serial }) &&
        getEntradaStatus(e, db) !== 'concluido'
    );
    if (openSamePat) {
      return {
        ok: false,
        error: `O equipamento ${idLabel} já possui uma entrada em aberto (Protocolo ${openSamePat.protocoloEntrada}). Conclua a saída antes de abrir nova entrada.`,
      };
    }
  }

  if (nomeComp && pat && !data.confirmComputerReassignment) {
    const conflict = findEntradaComputerConflict(nomeComp, pat, db.entradas, editing?.id);
    if (conflict) {
      return {
        ok: false,
        error: `O nome de computador "${nomeComp}" já está vinculado ao patrimônio ${conflict.patrimonio}. Confirme a reatribuição antes de salvar.`,
      };
    }
  }

  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  const cleanPayload = {
    ano: (data.ano || '').trim() || String(new Date().getFullYear()),
    mes: (data.mes || '').trim() || String(new Date().getMonth() + 1).padStart(2, '0'),
    protocoloEntrada: proto,
    equipamento: equip,
    patrimonio: pat,
    numeroSerie: serial,
    nomeComputador: nomeComp,
    dataEntrada:
      (data.dataEntrada || '').trim() ||
      (editing?.dataEntrada || editing?.createdAt.slice(0, 10) || now.slice(0, 10)),
    descricao: (data.descricao || '').trim(),
    unidade,
    setor,
    defeitoRelatado: (data.defeitoRelatado || '').trim(),
    acompanhaAlgo: Boolean(data.acompanhaAlgo),
    acompanhaDescricao: data.acompanhaAlgo ? (data.acompanhaDescricao || '').trim() : '',
  };

  if (editing) {
    const id = sanitizeId(editing.id);
    const diffs = buildEntradaDiff(editing, cleanPayload);
    const patch = {
      ano: clip(cleanPayload.ano, 10),
      mes: clip(cleanPayload.mes, 30),
      protocoloEntrada: clip(cleanPayload.protocoloEntrada, 100),
      equipamento: clip(cleanPayload.equipamento, 120),
      patrimonio: clip(cleanPayload.patrimonio, 100),
      numeroSerie: clip(cleanPayload.numeroSerie, 100),
      nomeComputador: clip(cleanPayload.nomeComputador, 120),
      dataEntrada: clip(cleanPayload.dataEntrada, 32),
      descricao: clip(cleanPayload.descricao, 1000),
      unidade: clip(cleanPayload.unidade, 150),
      setor: clip(cleanPayload.setor, 150),
      defeitoRelatado: clip(cleanPayload.defeitoRelatado, 2000),
      acompanhaAlgo: cleanPayload.acompanhaAlgo,
      acompanhaDescricao: clip(cleanPayload.acompanhaDescricao, 1000),
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    };
    batch.update(doc(firestore, 'entradas', id), patch);
    const h = buildHistoryDoc(
      'entrada',
      id,
      'editado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      diffs.length > 0 ? diffs : [{ field: 'Registro', from: 'Salvo', to: 'Regravado' }],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: EntradaMaterial = {
      id,
      ...cleanPayload,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'entradas', id), toFirestoreEntrada(rec, actorUid));
    const h = buildHistoryDoc(
      'entrada',
      id,
      'criado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Protocolo de Entrada', from: '', to: proto },
        { field: 'Unidade / Setor', from: '', to: `${unidade} · ${setor}` },
        ...(nomeComp ? [{ field: 'Nome do Computador', from: '', to: nomeComp }] : []),
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, editing ? OperationType.UPDATE : OperationType.CREATE, 'entradas');
  }
}

export async function saveEntradasBatchCloud(
  db: AppDatabase,
  items: (Omit<EntradaMaterial, 'id' | 'createdAt' | 'updatedAt'> & {
    confirmComputerReassignment?: boolean;
  })[],
  actorName: string,
  actorUid: string
): Promise<{ ok: boolean; error?: string }> {
  if (!items.length) {
    return { ok: false, error: 'Adicione pelo menos um item para salvar.' };
  }

  const seenProtoPat = new Set<string>();
  const seenComp = new Map<string, string>();
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);

  for (const raw of items) {
    const pat = (raw.patrimonio || '').trim();
    const serial = (raw.numeroSerie || '').trim();
    const equip = (raw.equipamento || '').trim();
    const unidade = (raw.unidade || '').trim();
    const setor = (raw.setor || '').trim();
    const proto = (raw.protocoloEntrada || '').trim();
    const nomeComp = (raw.nomeComputador || '').trim();

    if (!proto || !equip || (!pat && !serial) || !unidade || !setor) {
      return {
        ok: false,
        error: 'Todos os itens devem ter Protocolo, Equipamento, Unidade, Setor e Patrimônio ou Número de Série.',
      };
    }

    const idLabel = formatRecordIdentifier(pat, serial);
    const idKey = getRecordIdentifierKey(pat, serial);
    const protoPatKey = `${proto.toLowerCase()}::${idKey}`;
    if (seenProtoPat.has(protoPatKey)) {
      return {
        ok: false,
        error: `O item ${idLabel} está repetido no mesmo lote de envio.`,
      };
    }
    seenProtoPat.add(protoPatKey);

    const dupExisting = db.entradas.find(
      (e) =>
        e.protocoloEntrada.trim().toLowerCase() === proto.toLowerCase() &&
        identifiersMatch(e, { patrimonio: pat, numeroSerie: serial })
    );
    if (dupExisting) {
      return {
        ok: false,
        error: `O equipamento ${idLabel} já está registrado no protocolo ${proto}.`,
      };
    }

    const openSamePat = db.entradas.find(
      (e) =>
        identifiersMatch(e, { patrimonio: pat, numeroSerie: serial }) &&
        getEntradaStatus(e, db) !== 'concluido'
    );
    if (openSamePat) {
      return {
        ok: false,
        error: `O equipamento ${idLabel} já possui uma entrada em aberto (Protocolo ${openSamePat.protocoloEntrada}).`,
      };
    }

    if (nomeComp) {
      const compKey = normalizeComputerKey(nomeComp);
      const prevPatInBatch = seenComp.get(compKey);
      if (prevPatInBatch && prevPatInBatch !== idKey) {
        return {
          ok: false,
          error: `O nome de computador "${nomeComp}" está repetido para equipamentos diferentes neste protocolo.`,
        };
      }
      seenComp.set(compKey, idKey);

      if (pat && !raw.confirmComputerReassignment) {
        const conflict = findEntradaComputerConflict(nomeComp, pat, db.entradas);
        if (conflict) {
          return {
            ok: false,
            error: `O nome de computador "${nomeComp}" já está vinculado ao patrimônio ${conflict.patrimonio}.`,
          };
        }
      }
    }

    const id = sanitizeId(generateId());
    const rec: EntradaMaterial = {
      id,
      ano: (raw.ano || '').trim() || String(new Date().getFullYear()),
      mes: (raw.mes || '').trim() || String(new Date().getMonth() + 1).padStart(2, '0'),
      protocoloEntrada: proto,
      equipamento: equip,
      patrimonio: pat,
      numeroSerie: serial,
      nomeComputador: nomeComp,
      dataEntrada: (raw.dataEntrada || '').trim() || now.slice(0, 10),
      descricao: (raw.descricao || '').trim(),
      unidade,
      setor,
      defeitoRelatado: (raw.defeitoRelatado || '').trim(),
      acompanhaAlgo: Boolean(raw.acompanhaAlgo),
      acompanhaDescricao: raw.acompanhaAlgo ? (raw.acompanhaDescricao || '').trim() : '',
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'entradas', id), toFirestoreEntrada(rec, actorUid));
    const h = buildHistoryDoc(
      'entrada',
      id,
      'criado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Protocolo de Entrada', from: '', to: proto },
        { field: 'Unidade / Setor', from: '', to: `${unidade} · ${setor}` },
        ...(nomeComp ? [{ field: 'Nome do Computador', from: '', to: nomeComp }] : []),
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'entradas_batch');
  }
}

export async function deleteEntradaCloud(
  record: EntradaMaterial,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'entradas', id));
  const h = buildHistoryDoc(
    'entrada',
    id,
    'excluido',
    `${record.equipamento} · ${formatRecordIdentifier(record.patrimonio, record.numeroSerie)}`,
    actorName,
    actorUid,
    [{ field: 'Protocolo de Entrada', from: record.protocoloEntrada, to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `entradas/${id}`);
  }
}

// ==========================================
// DEVOLUÇÕES
// ==========================================

export async function saveDevolucaoCloud(
  db: AppDatabase,
  data: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>,
  actorName: string,
  actorUid: string,
  editing?: DevolucaoMaterial | null
): Promise<{ ok: boolean; error?: string }> {
  const pat = (data.patrimonio || '').trim();
  const serial = (data.numeroSerie || '').trim();
  const equip = (data.equipamento || '').trim();
  const unidade = (data.unidade || '').trim();
  const setor = (data.setor || '').trim();
  const proto = (data.protocoloDevolucao || '').trim();

  if (!proto || !equip || (!pat && !serial) || !unidade || !setor) {
    return {
      ok: false,
      error: 'Preencha Protocolo, Equipamento, Unidade, Setor e informe o Patrimônio ou o Número de Série.',
    };
  }

  const idLabel = formatRecordIdentifier(pat, serial);
  const dup = db.devolucoes.find(
    (d) =>
      d.id !== editing?.id &&
      d.protocoloDevolucao.trim().toLowerCase() === proto.toLowerCase() &&
      identifiersMatch(d, { patrimonio: pat, numeroSerie: serial })
  );
  if (dup) {
    return {
      ok: false,
      error: `Já existe uma devolução para ${idLabel} no protocolo ${proto}.`,
    };
  }

  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  const cleanPayload = {
    ano: (data.ano || '').trim() || String(new Date().getFullYear()),
    mes: (data.mes || '').trim() || String(new Date().getMonth() + 1).padStart(2, '0'),
    protocoloDevolucao: proto,
    equipamento: equip,
    patrimonio: pat,
    numeroSerie: serial,
    descricao: (data.descricao || '').trim(),
    unidade,
    setor,
    motivoDevolucao: (data.motivoDevolucao || '').trim(),
    acompanhaAlgo: Boolean(data.acompanhaAlgo),
    acompanhaDescricao: data.acompanhaAlgo ? (data.acompanhaDescricao || '').trim() : '',
    status: 'Devolução da unidade' as const,
  };

  if (editing) {
    const id = sanitizeId(editing.id);
    const diffs = buildDevolucaoDiff(editing, cleanPayload);
    batch.update(doc(firestore, 'devolucoes', id), {
      ano: clip(cleanPayload.ano, 10),
      mes: clip(cleanPayload.mes, 30),
      protocoloDevolucao: clip(cleanPayload.protocoloDevolucao, 100),
      equipamento: clip(cleanPayload.equipamento, 120),
      patrimonio: clip(cleanPayload.patrimonio, 100),
      numeroSerie: clip(cleanPayload.numeroSerie, 100),
      descricao: clip(cleanPayload.descricao, 1000),
      unidade: clip(cleanPayload.unidade, 150),
      setor: clip(cleanPayload.setor, 150),
      motivoDevolucao: clip(cleanPayload.motivoDevolucao, 2000),
      acompanhaAlgo: cleanPayload.acompanhaAlgo,
      acompanhaDescricao: clip(cleanPayload.acompanhaDescricao, 1000),
      status: 'Devolução da unidade',
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    });
    const h = buildHistoryDoc(
      'devolucao',
      id,
      'editado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      diffs.length > 0 ? diffs : [{ field: 'Registro', from: 'Salvo', to: 'Regravado' }],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: DevolucaoMaterial = {
      id,
      ...cleanPayload,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'devolucoes', id), toFirestoreDevolucao(rec, actorUid));
    const h = buildHistoryDoc(
      'devolucao',
      id,
      'criado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Protocolo de Devolução', from: '', to: proto },
        { field: 'Unidade / Setor', from: '', to: `${unidade} · ${setor}` },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, editing ? OperationType.UPDATE : OperationType.CREATE, 'devolucoes');
  }
}

export async function saveDevolucoesBatchCloud(
  db: AppDatabase,
  items: Omit<DevolucaoMaterial, 'id' | 'createdAt' | 'updatedAt'>[],
  actorName: string,
  actorUid: string
): Promise<{ ok: boolean; error?: string }> {
  if (!items.length) {
    return { ok: false, error: 'Adicione pelo menos um item para salvar a devolução.' };
  }

  const seen = new Set<string>();
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);

  for (const raw of items) {
    const pat = (raw.patrimonio || '').trim();
    const serial = (raw.numeroSerie || '').trim();
    const equip = (raw.equipamento || '').trim();
    const unidade = (raw.unidade || '').trim();
    const setor = (raw.setor || '').trim();
    const proto = (raw.protocoloDevolucao || '').trim();

    if (!proto || !equip || (!pat && !serial) || !unidade || !setor) {
      return {
        ok: false,
        error: 'Todos os itens da devolução devem ter Protocolo, Equipamento, Unidade, Setor e Patrimônio ou Número de Série.',
      };
    }

    const idLabel = formatRecordIdentifier(pat, serial);
    const key = `${proto.toLowerCase()}::${getRecordIdentifierKey(pat, serial)}`;
    if (seen.has(key)) {
      return { ok: false, error: `Equipamento ${idLabel} repetido no mesmo lote de devolução.` };
    }
    seen.add(key);

    const dupExisting = db.devolucoes.find(
      (d) =>
        d.protocoloDevolucao.trim().toLowerCase() === proto.toLowerCase() &&
        identifiersMatch(d, { patrimonio: pat, numeroSerie: serial })
    );
    if (dupExisting) {
      return {
        ok: false,
        error: `O equipamento ${idLabel} já está registrado na devolução ${proto}.`,
      };
    }

    const id = sanitizeId(generateId());
    const rec: DevolucaoMaterial = {
      id,
      ano: (raw.ano || '').trim() || String(new Date().getFullYear()),
      mes: (raw.mes || '').trim() || String(new Date().getMonth() + 1).padStart(2, '0'),
      protocoloDevolucao: proto,
      equipamento: equip,
      patrimonio: pat,
      numeroSerie: serial,
      descricao: (raw.descricao || '').trim(),
      unidade,
      setor,
      motivoDevolucao: (raw.motivoDevolucao || '').trim(),
      acompanhaAlgo: Boolean(raw.acompanhaAlgo),
      acompanhaDescricao: raw.acompanhaAlgo ? (raw.acompanhaDescricao || '').trim() : '',
      status: 'Devolução da unidade',
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'devolucoes', id), toFirestoreDevolucao(rec, actorUid));
    const h = buildHistoryDoc(
      'devolucao',
      id,
      'criado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Protocolo de Devolução', from: '', to: proto },
        { field: 'Unidade / Setor', from: '', to: `${unidade} · ${setor}` },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'devolucoes_batch');
  }
}

export async function deleteDevolucaoCloud(
  record: DevolucaoMaterial,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'devolucoes', id));
  const h = buildHistoryDoc(
    'devolucao',
    id,
    'excluido',
    `${record.equipamento} · ${formatRecordIdentifier(record.patrimonio, record.numeroSerie)}`,
    actorName,
    actorUid,
    [{ field: 'Protocolo de Devolução', from: record.protocoloDevolucao, to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `devolucoes/${id}`);
  }
}

// ==========================================
// SAÍDAS
// ==========================================

export async function saveSaidaCloud(
  data: Omit<SaidaMaterial, 'id' | 'createdAt' | 'updatedAt'>,
  actorName: string,
  actorUid: string,
  editing?: SaidaMaterial | null
): Promise<{ ok: boolean; error?: string }> {
  const pat = (data.patrimonio || '').trim();
  const serial = (data.numeroSerie || '').trim();
  const unidade = (data.unidade || '').trim();
  const setor = (data.setor || '').trim();
  const equip = (data.equipamento || '').trim();
  const servico = (data.servicoExecutado || '').trim();
  const responsavel = (data.responsavelConserto || '').trim();

  if ((!pat && !serial) || !unidade || !setor || !equip || !servico || !responsavel) {
    return {
      ok: false,
      error: 'Preencha todos os campos obrigatórios da saída de material (informe Patrimônio ou Número de Série).',
    };
  }

  const idLabel = formatRecordIdentifier(pat, serial);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  const cleanPayload = {
    patrimonio: pat,
    numeroSerie: serial,
    unidade,
    setor,
    equipamento: equip,
    descricao: (data.descricao || '').trim(),
    servicoExecutado: servico,
    responsavelConserto: responsavel,
    protocoloSaida: (data.protocoloSaida || '').trim(),
    dataSaida: (data.dataSaida || '').trim() || now.slice(0, 10),
  };

  if (editing) {
    const id = sanitizeId(editing.id);
    const diffs = buildSaidaDiff(editing, cleanPayload);
    batch.update(doc(firestore, 'saidas', id), {
      patrimonio: clip(cleanPayload.patrimonio, 100),
      numeroSerie: clip(cleanPayload.numeroSerie, 100),
      unidade: clip(cleanPayload.unidade, 150),
      setor: clip(cleanPayload.setor, 150),
      equipamento: clip(cleanPayload.equipamento, 120),
      descricao: clip(cleanPayload.descricao, 1000),
      servicoExecutado: clip(cleanPayload.servicoExecutado, 2000),
      responsavelConserto: clip(cleanPayload.responsavelConserto, 150),
      protocoloSaida: clip(cleanPayload.protocoloSaida, 100),
      dataSaida: clip(cleanPayload.dataSaida, 32),
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    });
    const h = buildHistoryDoc(
      'saida',
      id,
      'editado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      diffs.length > 0 ? diffs : [{ field: 'Registro', from: 'Salvo', to: 'Regravado' }],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: SaidaMaterial = {
      id,
      ...cleanPayload,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'saidas', id), toFirestoreSaida(rec, actorUid));
    const h = buildHistoryDoc(
      'saida',
      id,
      'criado',
      `${equip} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Responsável pelo Conserto', from: '', to: responsavel },
        { field: 'Serviço Executado', from: '', to: servico },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(error, editing ? OperationType.UPDATE : OperationType.CREATE, 'saidas');
  }
}

export async function deleteSaidaCloud(
  record: SaidaMaterial,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'saidas', id));
  const h = buildHistoryDoc(
    'saida',
    id,
    'excluido',
    `${record.equipamento} · ${formatRecordIdentifier(record.patrimonio, record.numeroSerie)}`,
    actorName,
    actorUid,
    [{ field: 'Protocolo de Saída', from: record.protocoloSaida || '—', to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `saidas/${id}`);
  }
}

// ==========================================
// PROTOCOLOS DE ENVIO
// ==========================================

export async function saveProtocoloEnvioCloud(
  db: AppDatabase,
  data: Omit<ProtocoloEnvioRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actorName: string,
  actorUid: string,
  editing?: ProtocoloEnvioRecord | null
): Promise<{ ok: boolean; error?: string }> {
  const code = (data.protocolCode || '').trim();
  const rem = (data.sedeRemetente || '').trim();
  const dest = (data.sedeDestino || '').trim();
  const items = sanitizeProtocolItems(data.items || []);

  if (!code || !rem || !dest) {
    return { ok: false, error: 'Informe o número do protocolo, unidade remetente e destino.' };
  }
  if (items.length === 0) {
    return { ok: false, error: 'Preencha pelo menos um item no protocolo de envio.' };
  }

  const dup = db.protocolosEnvio.find(
    (p) =>
      p.id !== editing?.id && p.protocolCode.trim().toLowerCase() === code.toLowerCase()
  );
  if (dup) {
    return {
      ok: false,
      error: `Já existe um protocolo de envio salvo com o número "${code}".`,
    };
  }

  const now = new Date().toISOString();
  const batch = writeBatch(firestore);

  if (editing) {
    const id = sanitizeId(editing.id);
    batch.update(doc(firestore, 'protocolosEnvio', id), {
      protocolCode: clip(code, 100),
      items,
      observacoes: clip(data.observacoes, 3000),
      sedeRemetente: clip(rem, 150),
      sedeDestino: clip(dest, 150),
      createdAtISO: clip(data.createdAtISO || editing.createdAtISO || editing.createdAt, 64),
      createdByName: clip(data.createdByName || actorName, 120),
      motoristaName: clip(data.motoristaName, 120),
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    });
    const h = buildHistoryDoc(
      'protocoloEnvio',
      id,
      'editado',
      `Protocolo ${code}`,
      actorName,
      actorUid,
      [
        { field: 'Destino', from: editing.sedeDestino, to: dest },
        { field: 'Qtd. de itens', from: String(editing.items?.length || 0), to: String(items.length) },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: ProtocoloEnvioRecord = {
      id,
      protocolCode: code,
      items,
      observacoes: (data.observacoes || '').trim(),
      sedeRemetente: rem,
      sedeDestino: dest,
      createdAtISO: data.createdAtISO || now,
      createdByName: (data.createdByName || actorName).trim(),
      motoristaName: (data.motoristaName || '').trim(),
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'protocolosEnvio', id), toFirestoreProtocoloEnvio(rec, actorUid));
    const h = buildHistoryDoc(
      'protocoloEnvio',
      id,
      'criado',
      `Protocolo ${code}`,
      actorName,
      actorUid,
      [
        { field: 'Remetente → Destino', from: '', to: `${rem} → ${dest}` },
        { field: 'Qtd. de itens', from: '', to: String(items.length) },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(
      error,
      editing ? OperationType.UPDATE : OperationType.CREATE,
      'protocolosEnvio'
    );
  }
}

export async function deleteProtocoloEnvioCloud(
  record: ProtocoloEnvioRecord,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'protocolosEnvio', id));
  const h = buildHistoryDoc(
    'protocoloEnvio',
    id,
    'excluido',
    `Protocolo ${record.protocolCode}`,
    actorName,
    actorUid,
    [{ field: 'Destino', from: record.sedeDestino, to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `protocolosEnvio/${id}`);
  }
}

// ==========================================
// ASSISTÊNCIAS
// ==========================================

export async function saveAssistenciaCloud(
  data: Omit<AssistenciaRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actorName: string,
  actorUid: string,
  editing?: AssistenciaRecord | null
): Promise<{ ok: boolean; error?: string }> {
  const pat = (data.patrimonio || '').trim();
  const serial = (data.numeroSerie || '').trim();
  const equip = (data.equipamento || '').trim();
  const unidade = (data.unidade || '').trim();
  const setor = (data.setor || '').trim();
  const dataEnvio = (data.dataEnvio || '').trim();
  const assistencia = (data.assistenciaTecnica || '').trim();

  if ((!pat && !serial) || !equip || !unidade || !setor || !dataEnvio || !assistencia) {
    return {
      ok: false,
      error: 'Preencha os campos obrigatórios da assistência técnica (informe Patrimônio ou Número de Série).',
    };
  }

  const idLabel = formatRecordIdentifier(pat, serial);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  const cleanPayload = {
    patrimonio: pat,
    numeroSerie: serial,
    equipamento: equip,
    descricao: (data.descricao || '').trim(),
    unidade,
    setor,
    dataEnvio,
    ordemServico: (data.ordemServico || '').trim(),
    assistenciaTecnica: assistencia,
    valorServico: (data.valorServico || '').trim(),
    descricaoServico: (data.descricaoServico || '').trim(),
    dataAutorizacao: (data.dataAutorizacao || '').trim(),
    dataRecebimento: (data.dataRecebimento || '').trim(),
    situacaoConserto:
      data.situacaoConserto === 'Sem conserto'
        ? ('Sem conserto' as const)
        : data.situacaoConserto === 'Pendente'
          ? ('Pendente' as const)
          : ('Conserto realizado' as const),
    situacaoServico:
      data.situacaoServico === 'Recebido' ? ('Recebido' as const) : ('Na autorizada' as const),
  };

  if (editing) {
    const id = sanitizeId(editing.id);
    const diffs = buildAssistenciaDiff(editing, cleanPayload);
    batch.update(doc(firestore, 'assistencias', id), {
      patrimonio: clip(cleanPayload.patrimonio, 100),
      numeroSerie: clip(cleanPayload.numeroSerie, 100),
      equipamento: clip(cleanPayload.equipamento, 120),
      descricao: clip(cleanPayload.descricao, 1000),
      unidade: clip(cleanPayload.unidade, 150),
      setor: clip(cleanPayload.setor, 150),
      dataEnvio: clip(cleanPayload.dataEnvio, 32),
      ordemServico: clip(cleanPayload.ordemServico, 100),
      assistenciaTecnica: clip(cleanPayload.assistenciaTecnica, 150),
      valorServico: clip(cleanPayload.valorServico, 60),
      descricaoServico: clip(cleanPayload.descricaoServico, 2000),
      dataAutorizacao: clip(cleanPayload.dataAutorizacao, 32),
      dataRecebimento: clip(cleanPayload.dataRecebimento, 32),
      situacaoConserto: cleanPayload.situacaoConserto,
      situacaoServico: cleanPayload.situacaoServico,
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    });
    const h = buildHistoryDoc(
      'assistencias',
      id,
      'editado',
      `${assistencia} · ${idLabel}`,
      actorName,
      actorUid,
      diffs.length > 0 ? diffs : [{ field: 'Registro', from: 'Salvo', to: 'Regravado' }],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: AssistenciaRecord = {
      id,
      ...cleanPayload,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'assistencias', id), toFirestoreAssistencia(rec, actorUid));
    const h = buildHistoryDoc(
      'assistencias',
      id,
      'criado',
      `${assistencia} · ${idLabel}`,
      actorName,
      actorUid,
      [
        { field: 'Ordem de Serviço', from: '', to: cleanPayload.ordemServico || '—' },
        { field: 'Situação do Serviço', from: '', to: cleanPayload.situacaoServico },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  try {
    await batch.commit();
    return { ok: true };
  } catch (error) {
    handleFirestoreError(
      error,
      editing ? OperationType.UPDATE : OperationType.CREATE,
      'assistencias'
    );
  }
}

export async function deleteAssistenciaCloud(
  record: AssistenciaRecord,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'assistencias', id));
  const h = buildHistoryDoc(
    'assistencias',
    id,
    'excluido',
    `${record.assistenciaTecnica} · ${formatRecordIdentifier(record.patrimonio, record.numeroSerie)}`,
    actorName,
    actorUid,
    [{ field: 'Ordem de Serviço', from: record.ordemServico || '—', to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `assistencias/${id}`);
  }
}

// ==========================================
// ORÇAMENTOS
// ==========================================

export async function saveOrcamentoCloud(
  db: AppDatabase,
  data: Omit<OrcamentoRecord, 'id' | 'createdAt' | 'updatedAt'>,
  actorName: string,
  actorUid: string,
  editing?: OrcamentoRecord | null
): Promise<{ ok: boolean; error?: string; syncedAssistencia?: boolean }> {
  const dataStr = (data.data || '').trim() || new Date().toISOString().slice(0, 10);
  const tipoOrdem =
    data.tipoOrdem === 'Ordem de Compra'
      ? ('Ordem de Compra' as const)
      : ('Ordem de Serviço' as const);
  const os = (data.ordemServico || '').trim();
  const fornecedor = (data.fornecedor || '').trim();
  const cotacao = (data.cotacaoNumero || '').trim();
  const valor = (data.valor || '').trim();
  const descricao = (data.descricao || '').trim();

  const itens = sanitizeOrcamentoItems(data.itens);
  const hasAnyItemDesc = itens.some((it) => it.descricao.trim() !== '');

  if (!fornecedor || !valor || (!os && !cotacao && !descricao && !hasAnyItemDesc)) {
    return {
      ok: false,
      error:
        'Preencha pelo menos Fornecedor, Valor Total e informe um item/descrição, Ordem (OS/OC) ou Cotação N°.',
    };
  }

  const effectiveOs = os || 'S/N';
  const summaryDescricao =
    descricao ||
    itens
      .map((it) => it.descricao.trim())
      .filter(Boolean)
      .join(' · ');

  if (cotacao && cotacao !== '-') {
    const dup = db.orcamentos.find(
      (o) =>
        o.id !== editing?.id &&
        o.cotacaoNumero.trim().toLowerCase() === cotacao.toLowerCase() &&
        o.fornecedor.trim().toLowerCase() === fornecedor.toLowerCase()
    );
    if (dup) {
      return {
        ok: false,
        error: `Já existe um orçamento salvo para o fornecedor "${fornecedor}" com a cotação "${cotacao}".`,
      };
    }
  }

  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  const cleanPayload = {
    data: dataStr,
    tipoOrdem,
    ordemServico: effectiveOs,
    fornecedor,
    cotacaoNumero: cotacao,
    patrimonio: (data.patrimonio || '').trim(),
    numeroSerie: (data.numeroSerie || '').trim(),
    solicitante: (data.solicitante || '').trim() || actorName,
    responsavel: (data.responsavel || '').trim(),
    setor: (data.setor || '').trim(),
    unidade: (data.unidade || '').trim(),
    cnpj: (data.cnpj || '').trim(),
    quantidade: (data.quantidade || '').trim(),
    valorUnitario: (data.valorUnitario || '').trim(),
    frete: (data.frete || '').trim(),
    descricao: summaryDescricao,
    itens,
    valor,
    enviadoEmail: Boolean(data.enviadoEmail),
    autorizadoRegional: Boolean(data.autorizadoRegional),
    autorizadoFornecedor: Boolean(data.autorizadoFornecedor),
  };

  const titleSuffix = cotacao || effectiveOs;

  if (editing) {
    const id = sanitizeId(editing.id);
    const diffs = buildOrcamentoDiff(editing, cleanPayload);
    batch.update(doc(firestore, 'orcamentos', id), {
      data: clip(cleanPayload.data, 32),
      tipoOrdem: cleanPayload.tipoOrdem,
      ordemServico: clip(cleanPayload.ordemServico, 100),
      fornecedor: clip(cleanPayload.fornecedor, 150),
      cotacaoNumero: clip(cleanPayload.cotacaoNumero, 100),
      patrimonio: clip(cleanPayload.patrimonio, 100),
      numeroSerie: clip(cleanPayload.numeroSerie, 100),
      solicitante: clip(cleanPayload.solicitante, 150),
      responsavel: clip(cleanPayload.responsavel, 150),
      setor: clip(cleanPayload.setor, 150),
      unidade: clip(cleanPayload.unidade, 150),
      cnpj: clip(cleanPayload.cnpj, 60),
      quantidade: clip(cleanPayload.quantidade, 32),
      valorUnitario: clip(cleanPayload.valorUnitario, 60),
      frete: clip(cleanPayload.frete, 60),
      descricao: clip(cleanPayload.descricao, 2000),
      itens: cleanPayload.itens,
      valor: clip(cleanPayload.valor, 60),
      enviadoEmail: cleanPayload.enviadoEmail,
      autorizadoRegional: cleanPayload.autorizadoRegional,
      autorizadoFornecedor: cleanPayload.autorizadoFornecedor,
      updatedBy: clip(actorName, 120),
      updatedAt: now,
    });
    const h = buildHistoryDoc(
      'orcamentos',
      id,
      'editado',
      `${fornecedor} · ${titleSuffix}`,
      actorName,
      actorUid,
      diffs.length > 0 ? diffs : [{ field: 'Registro', from: 'Salvo', to: 'Regravado' }],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  } else {
    const id = sanitizeId(generateId());
    const rec: OrcamentoRecord = {
      id,
      ...cleanPayload,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };
    batch.set(doc(firestore, 'orcamentos', id), toFirestoreOrcamento(rec, actorUid));
    const h = buildHistoryDoc(
      'orcamentos',
      id,
      'criado',
      `${fornecedor} · ${titleSuffix}`,
      actorName,
      actorUid,
      [
        { field: cleanPayload.tipoOrdem, from: '', to: effectiveOs },
        { field: 'Valor Total', from: '', to: valor },
      ],
      now
    );
    batch.set(doc(firestore, 'historico', h.id), h.data);
  }

  let syncedAssistencia = false;
  if (cleanPayload.patrimonio || cleanPayload.numeroSerie) {
    let targetAssistencia = findMatchingAssistencia(
      db.assistencias,
      cleanPayload.patrimonio,
      cleanPayload.numeroSerie
    );
    if (!targetAssistencia) {
      const linkedEntrada = lookupEntradaByPatrimonio(
        cleanPayload.patrimonio || cleanPayload.numeroSerie,
        db
      );
      if (linkedEntrada) {
        targetAssistencia = findMatchingAssistencia(
          db.assistencias,
          linkedEntrada.patrimonio,
          linkedEntrada.numeroSerie
        );
      }
    }

    if (targetAssistencia) {
      const nextOs = clip(cleanPayload.ordemServico, 100);
      const nextValor = clip(cleanPayload.valor, 60);
      const assistChanges: FieldChange[] = [];
      if (targetAssistencia.ordemServico !== nextOs) {
        assistChanges.push({
          field: 'Ordem de Serviço',
          from: targetAssistencia.ordemServico || '—',
          to: nextOs,
        });
      }
      if (targetAssistencia.valorServico !== nextValor) {
        assistChanges.push({
          field: 'Valor do Serviço',
          from: targetAssistencia.valorServico || '—',
          to: nextValor,
        });
      }

      if (assistChanges.length > 0) {
        const assistId = sanitizeId(targetAssistencia.id);
        batch.update(doc(firestore, 'assistencias', assistId), {
          ordemServico: nextOs,
          valorServico: nextValor,
          updatedBy: clip(actorName, 120),
          updatedAt: now,
        });
        const assistLabel = formatRecordIdentifier(
          targetAssistencia.patrimonio,
          targetAssistencia.numeroSerie
        );
        const hAssist = buildHistoryDoc(
          'assistencias',
          assistId,
          'editado',
          `${targetAssistencia.assistenciaTecnica} · ${assistLabel}`,
          actorName,
          actorUid,
          assistChanges,
          now
        );
        batch.set(doc(firestore, 'historico', hAssist.id), hAssist.data);
        syncedAssistencia = true;
      }
    }
  }

  try {
    await batch.commit();
    return { ok: true, syncedAssistencia };
  } catch (error) {
    handleFirestoreError(
      error,
      editing ? OperationType.UPDATE : OperationType.CREATE,
      'orcamentos'
    );
  }
}

export async function toggleOrcamentoChecklistCloud(
  record: OrcamentoRecord,
  field: 'enviadoEmail' | 'autorizadoRegional' | 'autorizadoFornecedor',
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const nextVal = !record[field];
  const labelMap = {
    enviadoEmail: 'Enviado e-mail',
    autorizadoRegional: 'Autorizado regional',
    autorizadoFornecedor: 'Autorizado fornecedor',
  };
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'orcamentos', id), {
    [field]: nextVal,
    updatedBy: clip(actorName, 120),
    updatedAt: now,
  });
  const h = buildHistoryDoc(
    'orcamentos',
    id,
    'editado',
    `${record.fornecedor} · ${record.cotacaoNumero}`,
    actorName,
    actorUid,
    [{ field: labelMap[field], from: record[field] ? 'Sim' : 'Não', to: nextVal ? 'Sim' : 'Não' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orcamentos/${id}`);
  }
}

export async function deleteOrcamentoCloud(
  record: OrcamentoRecord,
  actorName: string,
  actorUid: string
): Promise<void> {
  const id = sanitizeId(record.id);
  const now = new Date().toISOString();
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, 'orcamentos', id));
  const h = buildHistoryDoc(
    'orcamentos',
    id,
    'excluido',
    `${record.fornecedor} · ${record.cotacaoNumero}`,
    actorName,
    actorUid,
    [{ field: 'Ordem de Serviço', from: record.ordemServico, to: 'Excluído' }],
    now
  );
  batch.set(doc(firestore, 'historico', h.id), h.data);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orcamentos/${id}`);
  }
}

// ==========================================
// BULK BACKUP IMPORT
// ==========================================

export async function uploadFullDatabaseToCloud(
  dbData: Partial<AppDatabase>,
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
    existingDevolucoes,
    existingSaidas,
    existingProtocolos,
    existingAssistencias,
    existingOrcamentos,
    existingHistorico,
    existingEtiquetas,
  ] = await Promise.all([
    getExistingIds('entradas', 500),
    getExistingIds('devolucoes', 500),
    getExistingIds('saidas', 500),
    getExistingIds('protocolosEnvio', 500),
    getExistingIds('assistencias', 500),
    getExistingIds('orcamentos', 500),
    getExistingIds('historico', 500),
    getExistingIds('etiquetasImpressas', 500),
  ]);

  type BatchOp = {
    type: 'set' | 'update';
    col: string;
    id: string;
    data: Record<string, unknown>;
  };

  const operations: BatchOp[] = [];

  for (const e of dbData.entradas || []) {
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
          numeroSerie: full.numeroSerie,
          nomeComputador: full.nomeComputador,
          dataEntrada: full.dataEntrada,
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

  for (const d of dbData.devolucoes || []) {
    const id = sanitizeId(d.id);
    const full = toFirestoreDevolucao(d, ownerUid);
    if (existingDevolucoes.has(id)) {
      operations.push({
        type: 'update',
        col: 'devolucoes',
        id,
        data: {
          ano: full.ano,
          mes: full.mes,
          protocoloDevolucao: full.protocoloDevolucao,
          equipamento: full.equipamento,
          patrimonio: full.patrimonio,
          numeroSerie: full.numeroSerie,
          descricao: full.descricao,
          unidade: full.unidade,
          setor: full.setor,
          motivoDevolucao: full.motivoDevolucao,
          acompanhaAlgo: full.acompanhaAlgo,
          acompanhaDescricao: full.acompanhaDescricao,
          status: full.status,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'devolucoes', id, data: full });
    }
  }

  for (const s of dbData.saidas || []) {
    const id = sanitizeId(s.id);
    const full = toFirestoreSaida(s, ownerUid);
    if (existingSaidas.has(id)) {
      operations.push({
        type: 'update',
        col: 'saidas',
        id,
        data: {
          patrimonio: full.patrimonio,
          numeroSerie: full.numeroSerie,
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

  for (const p of dbData.protocolosEnvio || []) {
    const id = sanitizeId(p.id);
    const full = toFirestoreProtocoloEnvio(p, ownerUid);
    if (existingProtocolos.has(id)) {
      operations.push({
        type: 'update',
        col: 'protocolosEnvio',
        id,
        data: {
          protocolCode: full.protocolCode,
          items: full.items,
          observacoes: full.observacoes,
          sedeRemetente: full.sedeRemetente,
          sedeDestino: full.sedeDestino,
          createdAtISO: full.createdAtISO,
          createdByName: full.createdByName,
          motoristaName: full.motoristaName,
          updatedBy: full.updatedBy,
          updatedAt: full.updatedAt,
        },
      });
    } else {
      operations.push({ type: 'set', col: 'protocolosEnvio', id, data: full });
    }
  }

  for (const a of dbData.assistencias || []) {
    const id = sanitizeId(a.id);
    const full = toFirestoreAssistencia(a, ownerUid);
    if (existingAssistencias.has(id)) {
      operations.push({
        type: 'update',
        col: 'assistencias',
        id,
        data: {
          patrimonio: full.patrimonio,
          numeroSerie: full.numeroSerie,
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

  for (const o of dbData.orcamentos || []) {
    const id = sanitizeId(o.id);
    const full = toFirestoreOrcamento(o, ownerUid);
    if (existingOrcamentos.has(id)) {
      operations.push({
        type: 'update',
        col: 'orcamentos',
        id,
        data: {
          data: full.data,
          tipoOrdem: full.tipoOrdem,
          ordemServico: full.ordemServico,
          fornecedor: full.fornecedor,
          cotacaoNumero: full.cotacaoNumero,
          patrimonio: full.patrimonio,
          numeroSerie: full.numeroSerie,
          solicitante: full.solicitante,
          responsavel: full.responsavel,
          setor: full.setor,
          unidade: full.unidade,
          cnpj: full.cnpj,
          quantidade: full.quantidade,
          valorUnitario: full.valorUnitario,
          frete: full.frete,
          descricao: full.descricao,
          itens: full.itens,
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

  for (const h of dbData.historico || []) {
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

  for (const et of dbData.etiquetasImpressas || []) {
    const id = sanitizeId(et.id);
    if (!existingEtiquetas.has(id)) {
      operations.push({
        type: 'set',
        col: 'etiquetasImpressas',
        id,
        data: toFirestoreEtiquetaPrintLog(et, ownerUid),
      });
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

// ==========================================
// REAL-TIME LISTENERS
// ==========================================

export interface CloudSubscriptionCallbacks {
  currentUid: string;
  isMaster: boolean;
  onData: (partial: {
    entradas?: EntradaMaterial[];
    devolucoes?: DevolucaoMaterial[];
    saidas?: SaidaMaterial[];
    protocolosEnvio?: ProtocoloEnvioRecord[];
    assistencias?: AssistenciaRecord[];
    orcamentos?: OrcamentoRecord[];
    historico?: HistoryEntry[];
    etiquetasImpressas?: EtiquetaPrintLog[];
    collaborators?: CollaboratorProfileDoc[];
    blockedIds?: Set<string>;
  }) => void;
  onBlockedSelf?: () => void;
  onRemoteUpdate?: (message: string) => void;
  onReady?: () => void;
}

export function subscribeToCloudCollections(cb: CloudSubscriptionCallbacks): () => void {
  let disposed = false;
  const readyState = {
    entradas: false,
    devolucoes: false,
    saidas: false,
    protocolosEnvio: false,
    assistencias: false,
    orcamentos: false,
    historico: false,
    etiquetasImpressas: false,
    collaborators: false,
  };
  let notifiedReady = false;

  const markReady = (key: keyof typeof readyState) => {
    readyState[key] = true;
    if (!notifiedReady && Object.values(readyState).every(Boolean)) {
      notifiedReady = true;
      cb.onReady?.();
    }
  };

  const labelMap: Record<keyof typeof readyState, string> = {
    entradas: 'Entradas de material atualizadas por outro colaborador.',
    devolucoes: 'Devoluções atualizadas por outro colaborador.',
    saidas: 'Saídas atualizadas por outro colaborador.',
    protocolosEnvio: 'Protocolos de envio atualizados por outro colaborador.',
    assistencias: 'Assistências atualizadas por outro colaborador.',
    orcamentos: 'Orçamentos atualizados por outro colaborador.',
    historico: '',
    etiquetasImpressas: '',
    collaborators: '',
  };

  const attachCol = <T,>(
    key: keyof typeof readyState,
    colName: string,
    maxDocs: number,
    mapper: (items: T[]) => void
  ) => {
    let initialized = false;
    return onSnapshot(
      query(collection(firestore, colName), limit(maxDocs)),
      (snap) => {
        if (disposed) return;
        const docs = snap.docs.map((d) => d.data() as T);
        mapper(docs);
        if (
          initialized &&
          !snap.metadata.hasPendingWrites &&
          snap.docChanges().length > 0 &&
          labelMap[key]
        ) {
          cb.onRemoteUpdate?.(labelMap[key]);
        }
        initialized = true;
        markReady(key);
      },
      (err) => {
        if (disposed) return;
        handleFirestoreError(err, OperationType.LIST, colName);
      }
    );
  };

  const unsubs: (() => void)[] = [
    attachCol<EntradaMaterial>('entradas', 'entradas', 500, (entradas) =>
      cb.onData({ entradas })
    ),
    attachCol<DevolucaoMaterial>('devolucoes', 'devolucoes', 500, (devolucoes) =>
      cb.onData({ devolucoes })
    ),
    attachCol<SaidaMaterial>('saidas', 'saidas', 500, (saidas) => cb.onData({ saidas })),
    attachCol<ProtocoloEnvioRecord>(
      'protocolosEnvio',
      'protocolosEnvio',
      500,
      (protocolosEnvio) => cb.onData({ protocolosEnvio })
    ),
    attachCol<AssistenciaRecord>('assistencias', 'assistencias', 500, (assistencias) =>
      cb.onData({ assistencias })
    ),
    attachCol<OrcamentoRecord>('orcamentos', 'orcamentos', 500, (orcamentos) =>
      cb.onData({ orcamentos })
    ),
    attachCol<HistoryEntry>('historico', 'historico', 500, (historico) =>
      cb.onData({
        historico: historico.sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        ),
      })
    ),
    attachCol<EtiquetaPrintLog>(
      'etiquetasImpressas',
      'etiquetasImpressas',
      500,
      (etiquetasImpressas) =>
        cb.onData({
          etiquetasImpressas: etiquetasImpressas.sort(
            (a, b) => new Date(b.printedAt).getTime() - new Date(a.printedAt).getTime()
          ),
        })
    ),
    attachCol<CollaboratorProfileDoc>(
      'collaborators',
      'collaborators',
      200,
      (collaborators) => cb.onData({ collaborators })
    ),
  ];

  if (cb.isMaster) {
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'blockedUsers'), limit(200)),
        (snap) => {
          if (disposed) return;
          cb.onData({ blockedIds: new Set(snap.docs.map((d) => d.id)) });
        },
        (err) => {
          if (disposed) return;
          handleFirestoreError(err, OperationType.LIST, 'blockedUsers');
        }
      )
    );
  } else {
    const safeUid = sanitizeId(cb.currentUid);
    unsubs.push(
      onSnapshot(
        doc(firestore, 'blockedUsers', safeUid),
        (snap) => {
          if (disposed) return;
          if (snap.exists()) {
            disposed = true;
            cb.onBlockedSelf?.();
          }
        },
        (err) => {
          if (disposed) return;
          handleFirestoreError(err, OperationType.GET, `blockedUsers/${safeUid}`);
        }
      )
    );
  }

  return () => {
    disposed = true;
    for (const u of unsubs) {
      u();
    }
  };
}
