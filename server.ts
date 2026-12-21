import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  findCatalogPatrimonioForComputer,
  findEntradaComputerConflict,
  normalizeComputerKey,
  normalizePatLookupKey,
} from './src/constants/computerCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'antares-db.json');
const INTEGRATIONS_FILE = path.join(DATA_DIR, 'antares-integrations.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

const MASTER_USERNAME = 'admin';
const DEFAULT_MASTER_HASH =
  '1408e74c7d6c0bcb32c0b4d9a5765603a35fac9a0042e1aa20d101390923ac9d';

type EquipmentStatus = 'pendente' | 'assistencia' | 'concluido';
type UserRole = 'master' | 'user';
type SituacaoConserto = 'Conserto realizado' | 'Sem conserto' | 'Pendente';
type SituacaoServico = 'Na autorizada' | 'Recebido';
type HistoryModule =
  | 'entrada'
  | 'devolucao'
  | 'saida'
  | 'protocoloEnvio'
  | 'assistencias'
  | 'orcamentos';
type HistoryAction = 'criado' | 'editado' | 'excluido';

interface AppUser {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  blocked: boolean;
  passwordResetRequired: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

interface EntradaMaterial {
  id: string;
  ano: string;
  mes: string;
  protocoloEntrada: string;
  equipamento: string;
  patrimonio: string;
  numeroSerie?: string;
  nomeComputador?: string;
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

interface DevolucaoMaterial {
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

interface SaidaMaterial {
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

interface ProtocolItem {
  id: string;
  material: string;
  configuracao: string;
  servicoExecutado: string;
  numeroPatrimonio: string;
}

interface ProtocoloEnvioRecord {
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

interface AssistenciaRecord {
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

interface OrcamentoRecord {
  id: string;
  data: string;
  ordemServico: string;
  fornecedor: string;
  cotacaoNumero: string;
  patrimonio?: string;
  numeroSerie?: string;
  valor: string;
  enviadoEmail: boolean;
  autorizadoRegional: boolean;
  autorizadoFornecedor: boolean;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

interface FieldChange {
  field: string;
  from: string;
  to: string;
}

interface HistoryEntry {
  id: string;
  module: HistoryModule;
  recordId: string;
  action: HistoryAction;
  recordTitle: string;
  performedBy?: string;
  timestamp: string;
  changes: FieldChange[];
}

interface AppDatabase {
  entradas: EntradaMaterial[];
  devolucoes: DevolucaoMaterial[];
  saidas: SaidaMaterial[];
  protocolosEnvio: ProtocoloEnvioRecord[];
  assistencias: AssistenciaRecord[];
  orcamentos: OrcamentoRecord[];
  historico: HistoryEntry[];
  users: AppUser[];
}

interface AuthedRequest extends Request {
  authUser?: AppUser;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_FILE)) {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
  return generated;
}

const SESSION_SECRET = loadSessionSecret();

function hashPasswordServer(password: string): string {
  return crypto.createHash('sha256').update(password, 'utf8').digest('hex');
}

function ensureMasterUserServer(users: AppUser[]): AppUser[] {
  const existingMaster = users.find(
    (u) => u.role === 'master' || u.username.trim().toLowerCase() === MASTER_USERNAME
  );
  if (existingMaster) {
    return users.map((u) =>
      u.id === existingMaster.id
        ? {
            ...u,
            username: MASTER_USERNAME,
            role: 'master',
            blocked: false,
          }
        : u
    );
  }
  const master: AppUser = {
    id: 'master-admin',
    username: MASTER_USERNAME,
    passwordHash: DEFAULT_MASTER_HASH,
    role: 'master',
    blocked: false,
    passwordResetRequired: false,
    createdAt: new Date().toISOString(),
  };
  return [master, ...users];
}

function loadDatabaseFromDisk(): AppDatabase {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    const initial: AppDatabase = {
      entradas: [],
      devolucoes: [],
      saidas: [],
      protocolosEnvio: [],
      assistencias: [],
      orcamentos: [],
      historico: [],
      users: ensureMasterUserServer([]),
    };
    persistDatabaseToDisk(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      entradas: Array.isArray(parsed.entradas) ? parsed.entradas : [],
      devolucoes: Array.isArray(parsed.devolucoes) ? parsed.devolucoes : [],
      saidas: Array.isArray(parsed.saidas) ? parsed.saidas : [],
      protocolosEnvio: Array.isArray(parsed.protocolosEnvio) ? parsed.protocolosEnvio : [],
      assistencias: Array.isArray(parsed.assistencias) ? parsed.assistencias : [],
      orcamentos: Array.isArray(parsed.orcamentos) ? parsed.orcamentos : [],
      historico: Array.isArray(parsed.historico) ? parsed.historico : [],
      users: ensureMasterUserServer(Array.isArray(parsed.users) ? parsed.users : []),
    };
  } catch (err) {
    console.error('Erro ao ler banco de dados do disco, iniciando base limpa:', err);
    return {
      entradas: [],
      devolucoes: [],
      saidas: [],
      protocolosEnvio: [],
      assistencias: [],
      orcamentos: [],
      historico: [],
      users: ensureMasterUserServer([]),
    };
  }
}

function persistDatabaseToDisk(db: AppDatabase): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

let serverDb: AppDatabase = loadDatabaseFromDisk();

interface SheetsIntegrationConfig {
  webhookUrl: string;
  autoSyncEnabled: boolean;
  feedKey: string;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  lastSyncRows: number;
}

function loadIntegrationsConfig(): SheetsIntegrationConfig {
  ensureDataDir();
  const defaultCfg: SheetsIntegrationConfig = {
    webhookUrl: '',
    autoSyncEnabled: true,
    feedKey: crypto.randomBytes(18).toString('hex'),
    lastSyncAt: null,
    lastSyncError: null,
    lastSyncRows: 0,
  };
  if (!fs.existsSync(INTEGRATIONS_FILE)) {
    fs.writeFileSync(INTEGRATIONS_FILE, JSON.stringify(defaultCfg, null, 2), { mode: 0o600 });
    return defaultCfg;
  }
  try {
    const raw = fs.readFileSync(INTEGRATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SheetsIntegrationConfig>;
    return {
      webhookUrl: typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl : '',
      autoSyncEnabled: parsed.autoSyncEnabled !== false,
      feedKey:
        typeof parsed.feedKey === 'string' && parsed.feedKey.length >= 16
          ? parsed.feedKey
          : defaultCfg.feedKey,
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
      lastSyncError: typeof parsed.lastSyncError === 'string' ? parsed.lastSyncError : null,
      lastSyncRows: typeof parsed.lastSyncRows === 'number' ? parsed.lastSyncRows : 0,
    };
  } catch {
    return defaultCfg;
  }
}

function saveIntegrationsConfig(cfg: SheetsIntegrationConfig): void {
  ensureDataDir();
  const tmpFile = `${INTEGRATIONS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.renameSync(tmpFile, INTEGRATIONS_FILE);
}

let integrationsConfig: SheetsIntegrationConfig = loadIntegrationsConfig();

const GOOGLE_APPS_SCRIPT_CODE = `function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheets = payload.sheets || {};
    var names = Object.keys(sheets);
    for (var i = 0; i < names.length; i++) {
      var tabName = names[i];
      var rows = sheets[tabName];
      if (!rows || !rows.length) continue;
      var sheet = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
      sheet.clearContents();
      sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
      sheet.getRange(1, 1, 1, rows[0].length)
        .setFontWeight('bold')
        .setBackground('#b91c1c')
        .setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;

function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:') return false;
    return (
      u.hostname === 'script.google.com' ||
      u.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

function buildSheetsPayload(db: AppDatabase) {
  const entradasRows: string[][] = [
    [
      'Patrimônio',
      'Nome do Computador',
      'Protocolo Entrada',
      'Ano',
      'Mês',
      'Equipamento',
      'Descrição',
      'Unidade',
      'Setor',
      'Defeito Relatado',
      'Acompanha',
      'Status Atual',
      'Criado Por',
      'Editado Por',
      'Atualizado Em',
    ],
    ...db.entradas.map((e) => [
      e.patrimonio,
      e.nomeComputador || '',
      e.protocoloEntrada,
      e.ano,
      e.mes,
      e.equipamento,
      e.descricao,
      e.unidade,
      e.setor,
      e.defeitoRelatado,
      e.acompanhaAlgo ? `Sim: ${e.acompanhaDescricao}` : 'Não',
      STATUS_LABELS[getEntradaStatus(e, db)],
      e.createdBy || '',
      e.updatedBy || '',
      e.updatedAt,
    ]),
  ];

  const saidasRows: string[][] = [
    [
      'Patrimônio',
      'Protocolo Saída',
      'Data Saída',
      'Equipamento',
      'Descrição',
      'Unidade',
      'Setor',
      'Serviço Executado',
      'Responsável Conserto',
      'Criado Por',
      'Editado Por',
      'Atualizado Em',
    ],
    ...db.saidas.map((s) => [
      s.patrimonio,
      s.protocoloSaida || '',
      s.dataSaida || '',
      s.equipamento,
      s.descricao,
      s.unidade,
      s.setor,
      s.servicoExecutado,
      s.responsavelConserto,
      s.createdBy || '',
      s.updatedBy || '',
      s.updatedAt,
    ]),
  ];

  const assistenciasRows: string[][] = [
    [
      'Patrimônio',
      'Ordem de Serviço',
      'Assistência Técnica',
      'Equipamento',
      'Unidade',
      'Setor',
      'Data Envio',
      'Data Autorização',
      'Data Recebimento',
      'Valor (R$)',
      'Situação Conserto',
      'Situação Serviço',
      'Descrição Serviço',
      'Criado Por',
      'Editado Por',
    ],
    ...db.assistencias.map((a) => [
      a.patrimonio,
      a.ordemServico || '',
      a.assistenciaTecnica,
      a.equipamento,
      a.unidade,
      a.setor,
      a.dataEnvio,
      a.dataAutorizacao || '',
      a.dataRecebimento || '',
      a.valorServico || '',
      a.situacaoConserto,
      a.situacaoServico,
      a.descricaoServico || '',
      a.createdBy || '',
      a.updatedBy || '',
    ]),
  ];

  const orcamentosRows: string[][] = [
    [
      'Data',
      'Ordem de Serviço',
      'Fornecedor',
      'Cotação N°',
      'Valor (R$)',
      'Enviado E-mail',
      'Aut. Regional',
      'Aut. Fornecedor',
      'Criado Por',
      'Editado Por',
    ],
    ...db.orcamentos.map((o) => [
      o.data,
      o.ordemServico,
      o.fornecedor,
      o.cotacaoNumero,
      o.valor,
      o.enviadoEmail ? 'Sim' : 'Não',
      o.autorizadoRegional ? 'Sim' : 'Não',
      o.autorizadoFornecedor ? 'Sim' : 'Não',
      o.createdBy || '',
      o.updatedBy || '',
    ]),
  ];

  const historicoRows: string[][] = [
    ['Data/Hora', 'Usuário', 'Módulo', 'Ação', 'Registro', 'Alterações'],
    ...db.historico.slice(0, 300).map((h) => [
      h.timestamp,
      h.performedBy || 'Sistema',
      h.module,
      h.action,
      h.recordTitle,
      h.changes.map((c) => `${c.field}: ${c.from || '—'} -> ${c.to}`).join(' | '),
    ]),
  ];

  const devolucoesRows: string[][] = [
    [
      'Patrimônio',
      'Protocolo Devolução',
      'Ano',
      'Mês',
      'Equipamento',
      'Descrição',
      'Unidade',
      'Setor',
      'Motivo da Devolução',
      'Acompanha',
      'Status Atual',
      'Criado Por',
      'Editado Por',
      'Atualizado Em',
    ],
    ...db.devolucoes.map((d) => [
      d.patrimonio,
      d.protocoloDevolucao,
      d.ano,
      d.mes,
      d.equipamento,
      d.descricao,
      d.unidade,
      d.setor,
      d.motivoDevolucao,
      d.acompanhaAlgo ? `Sim: ${d.acompanhaDescricao}` : 'Não',
      d.status || 'Devolução da unidade',
      d.createdBy || '',
      d.updatedBy || '',
      d.updatedAt,
    ]),
  ];

  const protocolosRows: string[][] = [
    [
      'Protocolo Nº',
      'Unidade Remetente',
      'Unidade Destino',
      'Qtd Itens',
      'Itens Movimentados',
      'Observações',
      'Responsável Confecção',
      'Motorista do Malote',
      'Data/Hora Protocolo',
      'Criado Por',
      'Editado Por',
      'Atualizado Em',
    ],
    ...db.protocolosEnvio.map((p) => [
      p.protocolCode,
      p.sedeRemetente,
      p.sedeDestino,
      String((p.items || []).length),
      (p.items || [])
        .map((it) =>
          [it.material, it.configuracao, it.servicoExecutado, it.numeroPatrimonio]
            .filter(Boolean)
            .join(' | ')
        )
        .join(' || '),
      p.observacoes || '',
      p.createdByName || '',
      p.motoristaName || '',
      p.createdAtISO || p.createdAt,
      p.createdBy || '',
      p.updatedBy || '',
      p.updatedAt,
    ]),
  ];

  const totalRows =
    db.entradas.length +
    db.devolucoes.length +
    db.saidas.length +
    db.protocolosEnvio.length +
    db.assistencias.length +
    db.orcamentos.length;

  return {
    totalRows,
    sheets: {
      Entradas: entradasRows,
      Devolucoes: devolucoesRows,
      Saidas: saidasRows,
      ProtocolosEnvio: protocolosRows,
      Assistencias: assistenciasRows,
      Orcamentos: orcamentosRows,
      Historico: historicoRows,
    },
  };
}

async function pushToGoogleSheetNow(): Promise<{ ok: boolean; error?: string }> {
  if (!integrationsConfig.webhookUrl) {
    return { ok: false, error: 'Nenhuma URL do Apps Script configurada.' };
  }
  const { totalRows, sheets } = buildSheetsPayload(serverDb);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const resp = await fetch(integrationsConfig.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'CONTROLE SUPORTE ANTARES',
        syncedAt: new Date().toISOString(),
        sheets,
      }),
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      const msg = `Erro HTTP ${resp.status} ao enviar dados para a Planilha Google.`;
      integrationsConfig = { ...integrationsConfig, lastSyncError: msg };
      saveIntegrationsConfig(integrationsConfig);
      return { ok: false, error: msg };
    }

    integrationsConfig = {
      ...integrationsConfig,
      lastSyncAt: new Date().toISOString(),
      lastSyncError: null,
      lastSyncRows: totalRows,
    };
    saveIntegrationsConfig(integrationsConfig);
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error
        ? `Falha ao conectar com a planilha no Drive: ${err.message}`
        : 'Falha ao enviar dados para a planilha no Google Drive.';
    integrationsConfig = { ...integrationsConfig, lastSyncError: msg };
    saveIntegrationsConfig(integrationsConfig);
    return { ok: false, error: msg };
  }
}

let pendingSheetsPushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleSheetsPush(): void {
  if (!integrationsConfig.webhookUrl || !integrationsConfig.autoSyncEnabled) return;
  if (pendingSheetsPushTimer) clearTimeout(pendingSheetsPushTimer);
  pendingSheetsPushTimer = setTimeout(() => {
    pendingSheetsPushTimer = null;
    void pushToGoogleSheetNow();
  }, 400);
}

function sanitizeUserForClient(user: AppUser): AppUser {
  return {
    id: user.id,
    username: user.username,
    passwordHash: '',
    role: user.role,
    blocked: user.blocked,
    passwordResetRequired: user.passwordResetRequired,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function getClientSafeDb(): AppDatabase {
  return {
    entradas: serverDb.entradas,
    devolucoes: serverDb.devolucoes,
    saidas: serverDb.saidas,
    protocolosEnvio: serverDb.protocolosEnvio,
    assistencias: serverDb.assistencias,
    orcamentos: serverDb.orcamentos,
    historico: serverDb.historico.slice(0, 1000),
    users: serverDb.users.map(sanitizeUserForClient),
  };
}

function createToken(user: AppUser): string {
  const pwdVer = user.passwordHash ? user.passwordHash.slice(0, 12) : 'reset';
  const payload = Buffer.from(
    JSON.stringify({
      uid: user.id,
      pwdVer,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined | null): AppUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid: string;
      pwdVer: string;
      exp: number;
    };
    if (!parsed.uid || Date.now() > parsed.exp) return null;
    const found = serverDb.users.find((u) => u.id === parsed.uid);
    if (!found || found.blocked || found.passwordResetRequired) return null;
    const currentPwdVer = found.passwordHash ? found.passwordHash.slice(0, 12) : 'reset';
    if (parsed.pwdVer !== currentPwdVer) return null;
    return found;
  } catch {
    return null;
  }
}

function generateId(): string {
  return crypto.randomUUID();
}

function normalizePatrimonio(value: string): string {
  return (value || '').trim().toUpperCase().replace(/\s+/g, '');
}

function normalizeKey(value: string): string {
  return (value || '').trim().toLowerCase();
}

function isSaidaCompleta(saida: SaidaMaterial): boolean {
  return Boolean(
    saida.patrimonio.trim() &&
      saida.unidade.trim() &&
      saida.setor.trim() &&
      saida.equipamento.trim() &&
      saida.descricao.trim() &&
      saida.servicoExecutado.trim() &&
      saida.responsavelConserto.trim()
  );
}

function getEntradaStatus(entrada: EntradaMaterial, db: AppDatabase): EquipmentStatus {
  const targetPat = normalizePatrimonio(entrada.patrimonio);
  if (!targetPat) return 'pendente';

  const samePatEntradas = db.entradas.filter(
    (item) => normalizePatrimonio(item.patrimonio) === targetPat
  );
  const hasMultipleCycles = samePatEntradas.length > 1;

  const matchingSaidas = db.saidas.filter((s) => {
    if (normalizePatrimonio(s.patrimonio) !== targetPat) return false;
    if (!isSaidaCompleta(s)) return false;
    if (hasMultipleCycles) {
      return new Date(s.createdAt).getTime() >= new Date(entrada.createdAt).getTime();
    }
    return true;
  });

  if (matchingSaidas.length > 0) return 'concluido';

  const matchingAssistencias = db.assistencias.filter((a) => {
    if (normalizePatrimonio(a.patrimonio) !== targetPat) return false;
    if (hasMultipleCycles) {
      return new Date(a.createdAt).getTime() >= new Date(entrada.createdAt).getTime();
    }
    return true;
  });

  if (matchingAssistencias.length > 0) return 'assistencia';

  return 'pendente';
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

const STATUS_LABELS: Record<EquipmentStatus, string> = {
  pendente: 'Pendente',
  assistencia: 'Assistência',
  concluido: 'Concluído',
};

const wsClients = new Set<WebSocket>();

function broadcastSync(message?: string, actor?: string): void {
  persistDatabaseToDisk(serverDb);
  if (message) {
    scheduleSheetsPush();
  }
  const payload = JSON.stringify({
    type: 'db:sync',
    db: getClientSafeDb(),
    event: message ? { message, actor: actor || 'Sistema', timestamp: new Date().toISOString() } : undefined,
  });
  for (const client of wsClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireMaster(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'master') {
    res.status(403).json({ error: 'Acesso permitido apenas para o administrador Master.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/auth/status', (_req, res) => {
    const hasStandardUsers = serverDb.users.some((u) => u.role === 'user');
    res.json({ hasStandardUsers });
  });

  app.post('/api/auth/check-user', (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    if (!username) {
      res.json({ passwordResetRequired: false });
      return;
    }
    const matched = serverDb.users.find(
      (u) => u.username.trim().toLowerCase() === username && !u.blocked
    );
    if (matched && matched.passwordResetRequired) {
      res.json({
        passwordResetRequired: true,
        user: sanitizeUserForClient(matched),
      });
      return;
    }
    res.json({ passwordResetRequired: false });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = serverDb.users.find((u) => u.username.trim().toLowerCase() === username);
    if (!user) {
      res.status(401).json({
        error: 'Usuário não encontrado. Verifique o nome ou crie uma conta.',
      });
      return;
    }
    if (user.blocked) {
      res.status(403).json({
        error: 'Este usuário está bloqueado pelo administrador Master.',
      });
      return;
    }
    if (user.passwordResetRequired || !user.passwordHash) {
      res.status(200).json({
        ok: false,
        needsNewPasswordFor: sanitizeUserForClient(user),
      });
      return;
    }

    const inputHash = hashPasswordServer(password);
    if (inputHash !== user.passwordHash) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }

    const now = new Date().toISOString();
    serverDb = {
      ...serverDb,
      users: serverDb.users.map((u) => (u.id === user.id ? { ...u, lastLoginAt: now } : u)),
    };
    const updatedUser = serverDb.users.find((u) => u.id === user.id)!;
    const token = createToken(updatedUser);
    broadcastSync();
    res.json({
      ok: true,
      token,
      user: sanitizeUserForClient(updatedUser),
      db: getClientSafeDb(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username) {
      res.status(400).json({ error: 'Informe o Nome do usuário.' });
      return;
    }
    if (!password.trim() || password.trim().length < 4) {
      res.status(400).json({ error: 'Informe uma Senha com pelo menos 4 caracteres.' });
      return;
    }
    const exists = serverDb.users.some(
      (u) => u.username.trim().toLowerCase() === username.toLowerCase()
    );
    if (exists) {
      res.status(409).json({
        error:
          'Já existe um usuário cadastrado com este nome. Escolha outro nome ou clique em Entrar.',
      });
      return;
    }

    const now = new Date().toISOString();
    const newUser: AppUser = {
      id: generateId(),
      username,
      passwordHash: hashPasswordServer(password),
      role: 'user',
      blocked: false,
      passwordResetRequired: false,
      createdAt: now,
      lastLoginAt: now,
    };

    serverDb = {
      ...serverDb,
      users: ensureMasterUserServer([...serverDb.users, newUser]),
    };
    const token = createToken(newUser);
    broadcastSync();
    res.status(201).json({
      ok: true,
      token,
      user: sanitizeUserForClient(newUser),
      db: getClientSafeDb(),
    });
  });

  app.post('/api/auth/set-new-password', (req, res) => {
    const userId = String(req.body?.userId || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!newPassword.trim() || newPassword.trim().length < 4) {
      res.status(400).json({ error: 'Crie uma nova senha com pelo menos 4 caracteres.' });
      return;
    }

    const target = serverDb.users.find((u) => u.id === userId);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    if (target.blocked) {
      res.status(403).json({ error: 'Este usuário está bloqueado pelo administrador Master.' });
      return;
    }
    if (!target.passwordResetRequired) {
      res.status(403).json({
        error: 'Redefinição não autorizada. Solicite ao administrador Master.',
      });
      return;
    }

    const now = new Date().toISOString();
    const hash = hashPasswordServer(newPassword);
    serverDb = {
      ...serverDb,
      users: serverDb.users.map((u) =>
        u.id === userId
          ? { ...u, passwordHash: hash, passwordResetRequired: false, lastLoginAt: now }
          : u
      ),
    };
    const updatedUser = serverDb.users.find((u) => u.id === userId)!;
    const token = createToken(updatedUser);
    broadcastSync();
    res.json({
      ok: true,
      token,
      user: sanitizeUserForClient(updatedUser),
      db: getClientSafeDb(),
    });
  });

  app.get('/api/db', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: sanitizeUserForClient(req.authUser!),
      db: getClientSafeDb(),
    });
  });

  // Master user administration endpoints
  app.post('/api/users', requireAuth, requireMaster, (req: AuthedRequest, res) => {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');
    if (!username) {
      res.status(400).json({ error: 'Informe o Nome do usuário.' });
      return;
    }
    if (!password.trim() || password.trim().length < 4) {
      res.status(400).json({ error: 'Informe uma Senha com pelo menos 4 caracteres.' });
      return;
    }
    const exists = serverDb.users.some(
      (u) => u.username.trim().toLowerCase() === username.toLowerCase()
    );
    if (exists) {
      res.status(409).json({ error: 'Já existe um usuário com este nome.' });
      return;
    }

    const newUser: AppUser = {
      id: generateId(),
      username,
      passwordHash: hashPasswordServer(password),
      role: 'user',
      blocked: false,
      passwordResetRequired: false,
      createdAt: new Date().toISOString(),
    };
    serverDb = {
      ...serverDb,
      users: ensureMasterUserServer([...serverDb.users, newUser]),
    };
    broadcastSync();
    res.status(201).json({ ok: true, user: sanitizeUserForClient(newUser), db: getClientSafeDb() });
  });

  app.patch('/api/users/:id/block', requireAuth, requireMaster, (req, res) => {
    const target = serverDb.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'master') {
      res.status(400).json({ error: 'Não é possível bloquear este usuário.' });
      return;
    }
    const nextBlocked = !target.blocked;
    serverDb = {
      ...serverDb,
      users: serverDb.users.map((u) => (u.id === target.id ? { ...u, blocked: nextBlocked } : u)),
    };
    broadcastSync();
    res.json({ ok: true, blocked: nextBlocked, db: getClientSafeDb() });
  });

  app.patch('/api/users/:id/password', requireAuth, requireMaster, (req, res) => {
    const target = serverDb.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }
    const newPassword = String(req.body?.newPassword || '');
    if (!newPassword.trim() || newPassword.trim().length < 4) {
      res.status(400).json({ error: 'A nova senha deve ter pelo menos 4 caracteres.' });
      return;
    }
    const hash = hashPasswordServer(newPassword);
    serverDb = {
      ...serverDb,
      users: serverDb.users.map((u) =>
        u.id === target.id ? { ...u, passwordHash: hash, passwordResetRequired: false } : u
      ),
    };
    broadcastSync();
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.patch('/api/users/:id/remove-password', requireAuth, requireMaster, (req, res) => {
    const target = serverDb.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'master') {
      res.status(400).json({ error: 'Não é possível remover a senha deste usuário.' });
      return;
    }
    serverDb = {
      ...serverDb,
      users: serverDb.users.map((u) =>
        u.id === target.id ? { ...u, passwordHash: '', passwordResetRequired: true } : u
      ),
    };
    broadcastSync();
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/users/:id', requireAuth, requireMaster, (req, res) => {
    const target = serverDb.users.find((u) => u.id === req.params.id);
    if (!target || target.role === 'master') {
      res.status(400).json({ error: 'Não é possível remover este usuário.' });
      return;
    }
    serverDb = {
      ...serverDb,
      users: serverDb.users.filter((u) => u.id !== target.id),
    };
    broadcastSync();
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // ENTRADAS
  app.post('/api/entradas', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const ano = String(body.ano || '').trim();
    const mes = String(body.mes || '').trim();
    const protocoloEntrada = String(body.protocoloEntrada || '').trim();
    const equipamento = String(body.equipamento || '').trim();
    const patrimonio = String(body.patrimonio || '').trim();
    const nomeComputador = String(body.nomeComputador || '').trim();
    const confirmComputerReassignment = Boolean(body.confirmComputerReassignment);
    const descricao = String(body.descricao || '').trim();
    const unidade = String(body.unidade || '').trim();
    const setor = String(body.setor || '').trim();
    const defeitoRelatado = String(body.defeitoRelatado || '').trim();
    const acompanhaAlgo = Boolean(body.acompanhaAlgo);
    const acompanhaDescricao = acompanhaAlgo ? String(body.acompanhaDescricao || '').trim() : '';

    if (!protocoloEntrada || !equipamento || !patrimonio || !descricao || !unidade || !setor) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios da Entrada (incluindo Descrição / Configuração).' });
      return;
    }

    if (nomeComputador) {
      const systemConflict = findEntradaComputerConflict(
        nomeComputador,
        patrimonio,
        serverDb.entradas
      );
      if (systemConflict) {
        res.status(409).json({
          error: `O nome do computador "${systemConflict.nomeComputador}" já está registrado no sistema para o patrimônio "${systemConflict.patrimonio}". Não é permitido vincular dois patrimônios ao mesmo nome de computador.`,
          db: getClientSafeDb(),
        });
        return;
      }

      const catalogConflictPat = findCatalogPatrimonioForComputer(nomeComputador, patrimonio);
      if (catalogConflictPat && !confirmComputerReassignment) {
        res.status(409).json({
          error: `O nome do computador "${nomeComputador}" consta na base registrada vinculado ao patrimônio "${catalogConflictPat}". Corrija ou confirme a mudança de patrimônio.`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const patKey = normalizePatrimonio(patrimonio);
    const dupSameProtoPat = serverDb.entradas.find(
      (e) =>
        normalizeKey(e.protocoloEntrada) === normalizeKey(protocoloEntrada) &&
        normalizePatrimonio(e.patrimonio) === patKey
    );
    if (dupSameProtoPat) {
      res.status(409).json({
        error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo "${dupSameProtoPat.protocoloEntrada}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const openSamePat = serverDb.entradas.find((e) => {
      if (normalizePatrimonio(e.patrimonio) !== patKey) return false;
      const st = getEntradaStatus(e, serverDb);
      return st === 'pendente' || st === 'assistencia';
    });
    if (openSamePat) {
      const stLabel = STATUS_LABELS[getEntradaStatus(openSamePat, serverDb)];
      res.status(409).json({
        error: `O patrimônio "${openSamePat.patrimonio}" já possui um atendimento em aberto (${stLabel}, Protocolo ${openSamePat.protocoloEntrada}). Conclua a saída antes de abrir nova entrada.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const now = new Date().toISOString();
    const novo: EntradaMaterial = {
      id: generateId(),
      ano: ano || String(new Date().getFullYear()),
      mes: mes || String(new Date().getMonth() + 1).padStart(2, '0'),
      protocoloEntrada,
      equipamento,
      patrimonio,
      nomeComputador,
      descricao,
      unidade,
      setor,
      defeitoRelatado,
      acompanhaAlgo,
      acompanhaDescricao,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'entrada',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `${novo.equipamento} · ${novo.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Protocolo de Entrada', from: '', to: novo.protocoloEntrada },
        ...(novo.nomeComputador
          ? [{ field: 'Nome do Computador', from: '', to: novo.nomeComputador }]
          : []),
        { field: 'Unidade / Setor', from: '', to: `${novo.unidade} · ${novo.setor}` },
        ...(novo.defeitoRelatado
          ? [{ field: 'Defeito Relatado', from: '', to: novo.defeitoRelatado }]
          : []),
      ],
    };

    serverDb = {
      ...serverDb,
      entradas: [novo, ...serverDb.entradas],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Nova entrada: ${novo.equipamento} (${novo.patrimonio})`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.post('/api/entradas/batch', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Adicione pelo menos um equipamento ao protocolo antes de salvar.' });
      return;
    }
    if (rawItems.length > 100) {
      res.status(400).json({ error: 'Limite máximo de 100 itens por lote.' });
      return;
    }

    const baseTime = Date.now();
    const seenBatchPats = new Set<string>();
    const seenBatchComputers = new Map<string, string>();
    const novos: EntradaMaterial[] = [];
    const logs: HistoryEntry[] = [];

    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const body = rawItems[idx] || {};
      const ano = String(body.ano || '').trim();
      const mes = String(body.mes || '').trim();
      const protocoloEntrada = String(body.protocoloEntrada || '').trim();
      const equipamento = String(body.equipamento || '').trim();
      const patrimonio = String(body.patrimonio || '').trim();
      const nomeComputador = String(body.nomeComputador || '').trim();
      const confirmComputerReassignment = Boolean(body.confirmComputerReassignment);
      const descricao = String(body.descricao || '').trim();
      const unidade = String(body.unidade || '').trim();
      const setor = String(body.setor || '').trim();
      const defeitoRelatado = String(body.defeitoRelatado || '').trim();
      const acompanhaAlgo = Boolean(body.acompanhaAlgo);
      const acompanhaDescricao = acompanhaAlgo ? String(body.acompanhaDescricao || '').trim() : '';

      if (!protocoloEntrada || !equipamento || !patrimonio || !descricao || !unidade || !setor) {
        res.status(400).json({
          error: `O item #${idx + 1} está com campos obrigatórios em branco.`,
        });
        return;
      }

      if (acompanhaAlgo && !acompanhaDescricao) {
        res.status(400).json({
          error: `Informe o que acompanha o item #${idx + 1} (${patrimonio}).`,
        });
        return;
      }

      const patKey = normalizePatrimonio(patrimonio);
      if (seenBatchPats.has(patKey)) {
        res.status(409).json({
          error: `O patrimônio "${patrimonio}" está duplicado na lista deste protocolo.`,
        });
        return;
      }
      seenBatchPats.add(patKey);

      if (nomeComputador) {
        const compKey = normalizeComputerKey(nomeComputador);
        const batchPat = seenBatchComputers.get(compKey);
        if (batchPat && normalizePatLookupKey(batchPat) !== normalizePatLookupKey(patrimonio)) {
          res.status(409).json({
            error: `O nome do computador "${nomeComputador}" está duplicado entre os patrimônios "${batchPat}" e "${patrimonio}" neste protocolo.`,
          });
          return;
        }
        seenBatchComputers.set(compKey, patrimonio);

        const systemConflict = findEntradaComputerConflict(
          nomeComputador,
          patrimonio,
          serverDb.entradas
        );
        if (systemConflict) {
          res.status(409).json({
            error: `O nome do computador "${systemConflict.nomeComputador}" já está registrado no sistema para o patrimônio "${systemConflict.patrimonio}".`,
            db: getClientSafeDb(),
          });
          return;
        }

        const catalogConflictPat = findCatalogPatrimonioForComputer(nomeComputador, patrimonio);
        if (catalogConflictPat && !confirmComputerReassignment) {
          res.status(409).json({
            error: `O nome do computador "${nomeComputador}" consta na base registrada vinculado ao patrimônio "${catalogConflictPat}".`,
            db: getClientSafeDb(),
          });
          return;
        }
      }

      const dupSameProtoPat = serverDb.entradas.find(
        (e) =>
          normalizeKey(e.protocoloEntrada) === normalizeKey(protocoloEntrada) &&
          normalizePatrimonio(e.patrimonio) === patKey
      );
      if (dupSameProtoPat) {
        res.status(409).json({
          error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo "${dupSameProtoPat.protocoloEntrada}".`,
          db: getClientSafeDb(),
        });
        return;
      }

      const openSamePat = serverDb.entradas.find((e) => {
        if (normalizePatrimonio(e.patrimonio) !== patKey) return false;
        const st = getEntradaStatus(e, serverDb);
        return st === 'pendente' || st === 'assistencia';
      });
      if (openSamePat) {
        const stLabel = STATUS_LABELS[getEntradaStatus(openSamePat, serverDb)];
        res.status(409).json({
          error: `O patrimônio "${openSamePat.patrimonio}" já possui um atendimento em aberto (${stLabel}, Protocolo ${openSamePat.protocoloEntrada}). Conclua a saída antes de abrir nova entrada.`,
          db: getClientSafeDb(),
        });
        return;
      }

      const itemTs = new Date(baseTime + idx).toISOString();
      const novo: EntradaMaterial = {
        id: generateId(),
        ano: ano || String(new Date().getFullYear()),
        mes: mes || String(new Date().getMonth() + 1).padStart(2, '0'),
        protocoloEntrada,
        equipamento,
        patrimonio,
        nomeComputador,
        descricao,
        unidade,
        setor,
        defeitoRelatado,
        acompanhaAlgo,
        acompanhaDescricao,
        createdBy: actorName,
        updatedBy: actorName,
        createdAt: itemTs,
        updatedAt: itemTs,
      };

      const logEntry: HistoryEntry = {
        id: generateId(),
        module: 'entrada',
        recordId: novo.id,
        action: 'criado',
        recordTitle: `${novo.equipamento} · ${novo.patrimonio}`,
        performedBy: actorName,
        timestamp: itemTs,
        changes: [
          { field: 'Protocolo de Entrada', from: '', to: novo.protocoloEntrada },
          ...(novo.nomeComputador
            ? [{ field: 'Nome do Computador', from: '', to: novo.nomeComputador }]
            : []),
          { field: 'Unidade / Setor', from: '', to: `${novo.unidade} · ${novo.setor}` },
          ...(novo.defeitoRelatado
            ? [{ field: 'Defeito Relatado', from: '', to: novo.defeitoRelatado }]
            : []),
        ],
      };

      novos.push(novo);
      logs.push(logEntry);
    }

    serverDb = {
      ...serverDb,
      entradas: [...novos.slice().reverse(), ...serverDb.entradas],
      historico: [...logs.slice().reverse(), ...serverDb.historico],
    };

    const protoLabel = novos[0]?.protocoloEntrada || '';
    broadcastSync(
      `Nova entrada (${novos.length} ${novos.length === 1 ? 'item' : 'itens'} · Protocolo ${protoLabel})`,
      actorName
    );
    res.status(201).json({ ok: true, items: novos, db: getClientSafeDb() });
  });

  app.put('/api/entradas/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.entradas.find((e) => e.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Entrada não encontrada (pode ter sido excluída por outro usuário).', db: getClientSafeDb() });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: este registro foi alterado recentemente por ${existing.updatedBy || 'outro usuário'}. Atualize e revise os dados antes de salvar.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const confirmComputerReassignment = Boolean(body.confirmComputerReassignment);
    const data = {
      ano: String(body.ano || existing.ano).trim(),
      mes: String(body.mes || existing.mes).trim(),
      protocoloEntrada: String(body.protocoloEntrada || '').trim(),
      equipamento: String(body.equipamento || '').trim(),
      patrimonio: String(body.patrimonio || '').trim(),
      nomeComputador: String(body.nomeComputador || '').trim(),
      descricao: String(body.descricao || '').trim(),
      unidade: String(body.unidade || '').trim(),
      setor: String(body.setor || '').trim(),
      defeitoRelatado: String(body.defeitoRelatado || '').trim(),
      acompanhaAlgo: Boolean(body.acompanhaAlgo),
      acompanhaDescricao: Boolean(body.acompanhaAlgo)
        ? String(body.acompanhaDescricao || '').trim()
        : '',
    };

    if (!data.protocoloEntrada || !data.equipamento || !data.patrimonio || !data.descricao || !data.unidade || !data.setor) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios da Entrada (incluindo Descrição / Configuração).' });
      return;
    }

    if (data.nomeComputador) {
      const systemConflict = findEntradaComputerConflict(
        data.nomeComputador,
        data.patrimonio,
        serverDb.entradas,
        id
      );
      if (systemConflict) {
        res.status(409).json({
          error: `O nome do computador "${systemConflict.nomeComputador}" já está registrado no sistema para o patrimônio "${systemConflict.patrimonio}". Não é permitido vincular dois patrimônios ao mesmo nome de computador.`,
          db: getClientSafeDb(),
        });
        return;
      }

      const catalogConflictPat = findCatalogPatrimonioForComputer(
        data.nomeComputador,
        data.patrimonio
      );
      if (catalogConflictPat && !confirmComputerReassignment) {
        res.status(409).json({
          error: `O nome do computador "${data.nomeComputador}" consta na base registrada vinculado ao patrimônio "${catalogConflictPat}". Corrija ou confirme a mudança de patrimônio.`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const dupSameProtoPat = serverDb.entradas.find(
      (e) =>
        e.id !== id &&
        normalizeKey(e.protocoloEntrada) === normalizeKey(data.protocoloEntrada) &&
        normalizePatrimonio(e.patrimonio) === normalizePatrimonio(data.patrimonio)
    );
    if (dupSameProtoPat) {
      res.status(409).json({
        error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo "${dupSameProtoPat.protocoloEntrada}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const changes = diffRecordFields([
      { label: 'Ano', oldVal: existing.ano, newVal: data.ano },
      { label: 'Mês', oldVal: existing.mes, newVal: data.mes },
      { label: 'Protocolo de Entrada', oldVal: existing.protocoloEntrada, newVal: data.protocoloEntrada },
      { label: 'Equipamento', oldVal: existing.equipamento, newVal: data.equipamento },
      { label: 'Patrimônio', oldVal: existing.patrimonio, newVal: data.patrimonio },
      { label: 'Nome do Computador', oldVal: existing.nomeComputador || '', newVal: data.nomeComputador },
      { label: 'Descrição / Configuração', oldVal: existing.descricao, newVal: data.descricao },
      { label: 'Unidade', oldVal: existing.unidade, newVal: data.unidade },
      { label: 'Setor', oldVal: existing.setor, newVal: data.setor },
      { label: 'Defeito Relatado', oldVal: existing.defeitoRelatado, newVal: data.defeitoRelatado },
      {
        label: 'Acompanha Algo',
        oldVal: existing.acompanhaAlgo ? 'Sim' : 'Não',
        newVal: data.acompanhaAlgo ? 'Sim' : 'Não',
      },
      {
        label: 'Descrição do que Acompanha',
        oldVal: existing.acompanhaDescricao,
        newVal: data.acompanhaDescricao,
      },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'entrada',
            recordId: id,
            action: 'editado',
            recordTitle: `${data.equipamento} · ${data.patrimonio}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      entradas: serverDb.entradas.map((item) =>
        item.id === id ? { ...item, ...data, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Entrada editada: ${data.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/entradas/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.entradas.find((e) => e.id === id);
    if (!target) {
      res.status(404).json({ error: 'Entrada já removida.', db: getClientSafeDb() });
      return;
    }
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'entrada',
      recordId: id,
      action: 'excluido',
      recordTitle: `${target.equipamento} · ${target.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Protocolo de Entrada', from: '', to: target.protocoloEntrada },
        { field: 'Unidade / Setor', from: '', to: `${target.unidade} · ${target.setor}` },
      ],
    };
    serverDb = {
      ...serverDb,
      entradas: serverDb.entradas.filter((e) => e.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Entrada excluída: ${target.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // DEVOLUÇÕES
  app.post('/api/devolucoes', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const ano = String(body.ano || '').trim();
    const mes = String(body.mes || '').trim();
    const protocoloDevolucao = String(body.protocoloDevolucao || '').trim();
    const equipamento = String(body.equipamento || '').trim();
    const patrimonio = String(body.patrimonio || '').trim();
    const descricao = String(body.descricao || '').trim();
    const unidade = String(body.unidade || '').trim();
    const setor = String(body.setor || '').trim();
    const motivoDevolucao = String(body.motivoDevolucao || '').trim();
    const acompanhaAlgo = Boolean(body.acompanhaAlgo);
    const acompanhaDescricao = acompanhaAlgo ? String(body.acompanhaDescricao || '').trim() : '';

    if (
      !protocoloDevolucao ||
      !equipamento ||
      !patrimonio ||
      !descricao ||
      !unidade ||
      !setor
    ) {
      res.status(400).json({
        error:
          'Preencha todos os campos obrigatórios da Devolução (incluindo Descrição / Configuração).',
      });
      return;
    }

    if (acompanhaAlgo && !acompanhaDescricao) {
      res.status(400).json({
        error: 'Descreva o que acompanha o equipamento ou selecione "Não".',
      });
      return;
    }

    const patKey = normalizePatrimonio(patrimonio);
    const dupSameProtoPat = serverDb.devolucoes.find(
      (d) =>
        normalizeKey(d.protocoloDevolucao) === normalizeKey(protocoloDevolucao) &&
        normalizePatrimonio(d.patrimonio) === patKey
    );
    if (dupSameProtoPat) {
      res.status(409).json({
        error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo de devolução "${dupSameProtoPat.protocoloDevolucao}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const now = new Date().toISOString();
    const novo: DevolucaoMaterial = {
      id: generateId(),
      ano: ano || String(new Date().getFullYear()),
      mes: mes || String(new Date().getMonth() + 1).padStart(2, '0'),
      protocoloDevolucao,
      equipamento,
      patrimonio,
      descricao,
      unidade,
      setor,
      motivoDevolucao,
      acompanhaAlgo,
      acompanhaDescricao,
      status: 'Devolução da unidade',
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'devolucao',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `${novo.equipamento} · ${novo.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Protocolo de Devolução', from: '', to: novo.protocoloDevolucao },
        { field: 'Unidade / Setor', from: '', to: `${novo.unidade} · ${novo.setor}` },
        { field: 'Status', from: '', to: novo.status },
        ...(novo.motivoDevolucao
          ? [{ field: 'Motivo da Devolução', from: '', to: novo.motivoDevolucao }]
          : []),
      ],
    };

    serverDb = {
      ...serverDb,
      devolucoes: [novo, ...serverDb.devolucoes],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Nova devolução: ${novo.equipamento} (${novo.patrimonio})`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.post('/api/devolucoes/batch', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (rawItems.length === 0) {
      res.status(400).json({
        error: 'Adicione pelo menos um equipamento ao protocolo de devolução antes de salvar.',
      });
      return;
    }
    if (rawItems.length > 100) {
      res.status(400).json({ error: 'Limite máximo de 100 itens por lote.' });
      return;
    }

    const baseTime = Date.now();
    const seenBatchPats = new Set<string>();
    const novos: DevolucaoMaterial[] = [];
    const logs: HistoryEntry[] = [];

    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const body = rawItems[idx] || {};
      const ano = String(body.ano || '').trim();
      const mes = String(body.mes || '').trim();
      const protocoloDevolucao = String(body.protocoloDevolucao || '').trim();
      const equipamento = String(body.equipamento || '').trim();
      const patrimonio = String(body.patrimonio || '').trim();
      const descricao = String(body.descricao || '').trim();
      const unidade = String(body.unidade || '').trim();
      const setor = String(body.setor || '').trim();
      const motivoDevolucao = String(body.motivoDevolucao || '').trim();
      const acompanhaAlgo = Boolean(body.acompanhaAlgo);
      const acompanhaDescricao = acompanhaAlgo ? String(body.acompanhaDescricao || '').trim() : '';

      if (
        !protocoloDevolucao ||
        !equipamento ||
        !patrimonio ||
        !descricao ||
        !unidade ||
        !setor
      ) {
        res.status(400).json({
          error: `O item #${idx + 1} está com campos obrigatórios em branco.`,
        });
        return;
      }

      if (acompanhaAlgo && !acompanhaDescricao) {
        res.status(400).json({
          error: `Informe o que acompanha o item #${idx + 1} (${patrimonio}).`,
        });
        return;
      }

      const patKey = normalizePatrimonio(patrimonio);
      if (seenBatchPats.has(patKey)) {
        res.status(409).json({
          error: `O patrimônio "${patrimonio}" está duplicado na lista deste protocolo.`,
        });
        return;
      }
      seenBatchPats.add(patKey);

      const dupSameProtoPat = serverDb.devolucoes.find(
        (d) =>
          normalizeKey(d.protocoloDevolucao) === normalizeKey(protocoloDevolucao) &&
          normalizePatrimonio(d.patrimonio) === patKey
      );
      if (dupSameProtoPat) {
        res.status(409).json({
          error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo "${dupSameProtoPat.protocoloDevolucao}".`,
          db: getClientSafeDb(),
        });
        return;
      }

      const itemTs = new Date(baseTime + idx).toISOString();
      const novo: DevolucaoMaterial = {
        id: generateId(),
        ano: ano || String(new Date().getFullYear()),
        mes: mes || String(new Date().getMonth() + 1).padStart(2, '0'),
        protocoloDevolucao,
        equipamento,
        patrimonio,
        descricao,
        unidade,
        setor,
        motivoDevolucao,
        acompanhaAlgo,
        acompanhaDescricao,
        status: 'Devolução da unidade',
        createdBy: actorName,
        updatedBy: actorName,
        createdAt: itemTs,
        updatedAt: itemTs,
      };

      const logEntry: HistoryEntry = {
        id: generateId(),
        module: 'devolucao',
        recordId: novo.id,
        action: 'criado',
        recordTitle: `${novo.equipamento} · ${novo.patrimonio}`,
        performedBy: actorName,
        timestamp: itemTs,
        changes: [
          { field: 'Protocolo de Devolução', from: '', to: novo.protocoloDevolucao },
          { field: 'Unidade / Setor', from: '', to: `${novo.unidade} · ${novo.setor}` },
          { field: 'Status', from: '', to: novo.status },
          ...(novo.motivoDevolucao
            ? [{ field: 'Motivo da Devolução', from: '', to: novo.motivoDevolucao }]
            : []),
        ],
      };

      novos.push(novo);
      logs.push(logEntry);
    }

    serverDb = {
      ...serverDb,
      devolucoes: [...novos.slice().reverse(), ...serverDb.devolucoes],
      historico: [...logs.slice().reverse(), ...serverDb.historico],
    };

    const protoLabel = novos[0]?.protocoloDevolucao || '';
    broadcastSync(
      `Nova devolução (${novos.length} ${novos.length === 1 ? 'item' : 'itens'} · Protocolo ${protoLabel})`,
      actorName
    );
    res.status(201).json({ ok: true, items: novos, db: getClientSafeDb() });
  });

  app.put('/api/devolucoes/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.devolucoes.find((d) => d.id === id);
    if (!existing) {
      res.status(404).json({
        error: 'Devolução não encontrada (pode ter sido excluída por outro usuário).',
        db: getClientSafeDb(),
      });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: este registro foi alterado recentemente por ${existing.updatedBy || 'outro usuário'}. Atualize e revise os dados antes de salvar.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const data = {
      ano: String(body.ano || existing.ano).trim(),
      mes: String(body.mes || existing.mes).trim(),
      protocoloDevolucao: String(body.protocoloDevolucao || '').trim(),
      equipamento: String(body.equipamento || '').trim(),
      patrimonio: String(body.patrimonio || '').trim(),
      descricao: String(body.descricao || '').trim(),
      unidade: String(body.unidade || '').trim(),
      setor: String(body.setor || '').trim(),
      motivoDevolucao: String(body.motivoDevolucao || '').trim(),
      acompanhaAlgo: Boolean(body.acompanhaAlgo),
      acompanhaDescricao: Boolean(body.acompanhaAlgo)
        ? String(body.acompanhaDescricao || '').trim()
        : '',
      status: 'Devolução da unidade' as const,
    };

    if (
      !data.protocoloDevolucao ||
      !data.equipamento ||
      !data.patrimonio ||
      !data.descricao ||
      !data.unidade ||
      !data.setor
    ) {
      res.status(400).json({
        error:
          'Preencha todos os campos obrigatórios da Devolução (incluindo Descrição / Configuração).',
      });
      return;
    }

    if (data.acompanhaAlgo && !data.acompanhaDescricao) {
      res.status(400).json({
        error: 'Descreva o que acompanha o equipamento ou selecione "Não".',
      });
      return;
    }

    const dupSameProtoPat = serverDb.devolucoes.find(
      (d) =>
        d.id !== id &&
        normalizeKey(d.protocoloDevolucao) === normalizeKey(data.protocoloDevolucao) &&
        normalizePatrimonio(d.patrimonio) === normalizePatrimonio(data.patrimonio)
    );
    if (dupSameProtoPat) {
      res.status(409).json({
        error: `O patrimônio "${dupSameProtoPat.patrimonio}" já está registrado no protocolo "${dupSameProtoPat.protocoloDevolucao}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const changes = diffRecordFields([
      { label: 'Ano', oldVal: existing.ano, newVal: data.ano },
      { label: 'Mês', oldVal: existing.mes, newVal: data.mes },
      {
        label: 'Protocolo de Devolução',
        oldVal: existing.protocoloDevolucao,
        newVal: data.protocoloDevolucao,
      },
      { label: 'Equipamento', oldVal: existing.equipamento, newVal: data.equipamento },
      { label: 'Patrimônio', oldVal: existing.patrimonio, newVal: data.patrimonio },
      { label: 'Descrição / Configuração', oldVal: existing.descricao, newVal: data.descricao },
      { label: 'Unidade', oldVal: existing.unidade, newVal: data.unidade },
      { label: 'Setor', oldVal: existing.setor, newVal: data.setor },
      {
        label: 'Motivo da Devolução',
        oldVal: existing.motivoDevolucao,
        newVal: data.motivoDevolucao,
      },
      {
        label: 'Acompanha Algo',
        oldVal: existing.acompanhaAlgo ? 'Sim' : 'Não',
        newVal: data.acompanhaAlgo ? 'Sim' : 'Não',
      },
      {
        label: 'Descrição do que Acompanha',
        oldVal: existing.acompanhaDescricao,
        newVal: data.acompanhaDescricao,
      },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'devolucao',
            recordId: id,
            action: 'editado',
            recordTitle: `${data.equipamento} · ${data.patrimonio}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      devolucoes: serverDb.devolucoes.map((item) =>
        item.id === id ? { ...item, ...data, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Devolução editada: ${data.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/devolucoes/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.devolucoes.find((d) => d.id === id);
    if (!target) {
      res.status(404).json({ error: 'Devolução já removida.', db: getClientSafeDb() });
      return;
    }
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'devolucao',
      recordId: id,
      action: 'excluido',
      recordTitle: `${target.equipamento} · ${target.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Protocolo de Devolução', from: '', to: target.protocoloDevolucao },
        { field: 'Unidade / Setor', from: '', to: `${target.unidade} · ${target.setor}` },
      ],
    };
    serverDb = {
      ...serverDb,
      devolucoes: serverDb.devolucoes.filter((d) => d.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Devolução excluída: ${target.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // SAÍDAS
  app.post('/api/saidas', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const patrimonio = String(body.patrimonio || '').trim();
    const unidade = String(body.unidade || '').trim();
    const setor = String(body.setor || '').trim();
    const equipamento = String(body.equipamento || '').trim();
    const descricao = String(body.descricao || '').trim();
    const servicoExecutado = String(body.servicoExecutado || '').trim();
    const responsavelConserto = String(body.responsavelConserto || '').trim();
    const protocoloSaida = String(body.protocoloSaida || '').trim();
    const dataSaida = String(body.dataSaida || new Date().toISOString().slice(0, 10)).trim();

    if (
      !patrimonio ||
      !unidade ||
      !setor ||
      !equipamento ||
      !descricao ||
      !servicoExecutado ||
      !responsavelConserto
    ) {
      res.status(400).json({ error: 'Preencha todos os campos obrigatórios da Saída.' });
      return;
    }

    if (protocoloSaida) {
      const dupProto = serverDb.saidas.find(
        (s) => s.protocoloSaida && normalizeKey(s.protocoloSaida) === normalizeKey(protocoloSaida)
      );
      if (dupProto) {
        res.status(409).json({
          error: `Já existe uma saída com o protocolo "${dupProto.protocoloSaida}".`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const patKey = normalizePatrimonio(patrimonio);
    const matchingEntradas = serverDb.entradas
      .filter((e) => normalizePatrimonio(e.patrimonio) === patKey)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (matchingEntradas.length > 0 && getEntradaStatus(matchingEntradas[0], serverDb) === 'concluido') {
      const existingSaida = serverDb.saidas.find(
        (s) => normalizePatrimonio(s.patrimonio) === patKey
      );
      res.status(409).json({
        error: `A saída do patrimônio "${patrimonio}" já foi concluída${
          existingSaida?.updatedBy ? ` por ${existingSaida.updatedBy}` : ''
        }. Não é permitido duplicar a conclusão.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const now = new Date().toISOString();
    const novo: SaidaMaterial = {
      id: generateId(),
      patrimonio,
      unidade,
      setor,
      equipamento,
      descricao,
      servicoExecutado,
      responsavelConserto,
      protocoloSaida,
      dataSaida,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'saida',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `${novo.equipamento} · ${novo.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Responsável pelo Conserto', from: '', to: novo.responsavelConserto },
        { field: 'Serviço Executado', from: '', to: novo.servicoExecutado },
        ...(novo.protocoloSaida
          ? [{ field: 'Protocolo de Saída', from: '', to: novo.protocoloSaida }]
          : []),
      ],
    };

    serverDb = {
      ...serverDb,
      saidas: [novo, ...serverDb.saidas],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Saída concluída: ${novo.patrimonio}`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.put('/api/saidas/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.saidas.find((s) => s.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Saída não encontrada.', db: getClientSafeDb() });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: esta saída foi alterada recentemente por ${existing.updatedBy || 'outro usuário'}.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const data = {
      patrimonio: String(body.patrimonio || '').trim(),
      unidade: String(body.unidade || '').trim(),
      setor: String(body.setor || '').trim(),
      equipamento: String(body.equipamento || '').trim(),
      descricao: String(body.descricao || '').trim(),
      servicoExecutado: String(body.servicoExecutado || '').trim(),
      responsavelConserto: String(body.responsavelConserto || '').trim(),
      protocoloSaida: String(body.protocoloSaida || '').trim(),
      dataSaida: String(body.dataSaida || existing.dataSaida).trim(),
    };

    if (data.protocoloSaida) {
      const dupProto = serverDb.saidas.find(
        (s) =>
          s.id !== id &&
          s.protocoloSaida &&
          normalizeKey(s.protocoloSaida) === normalizeKey(data.protocoloSaida)
      );
      if (dupProto) {
        res.status(409).json({
          error: `Já existe outra saída com o protocolo "${dupProto.protocoloSaida}".`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const changes = diffRecordFields([
      { label: 'Patrimônio', oldVal: existing.patrimonio, newVal: data.patrimonio },
      { label: 'Unidade', oldVal: existing.unidade, newVal: data.unidade },
      { label: 'Setor', oldVal: existing.setor, newVal: data.setor },
      { label: 'Equipamento', oldVal: existing.equipamento, newVal: data.equipamento },
      { label: 'Descrição', oldVal: existing.descricao, newVal: data.descricao },
      { label: 'Serviço Executado', oldVal: existing.servicoExecutado, newVal: data.servicoExecutado },
      {
        label: 'Responsável pelo Conserto',
        oldVal: existing.responsavelConserto,
        newVal: data.responsavelConserto,
      },
      { label: 'Protocolo de Saída', oldVal: existing.protocoloSaida, newVal: data.protocoloSaida },
      { label: 'Data da Saída', oldVal: existing.dataSaida, newVal: data.dataSaida },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'saida',
            recordId: id,
            action: 'editado',
            recordTitle: `${data.equipamento} · ${data.patrimonio}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      saidas: serverDb.saidas.map((item) =>
        item.id === id ? { ...item, ...data, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Saída editada: ${data.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/saidas/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.saidas.find((s) => s.id === id);
    if (!target) {
      res.status(404).json({ error: 'Saída já removida.', db: getClientSafeDb() });
      return;
    }
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'saida',
      recordId: id,
      action: 'excluido',
      recordTitle: `${target.equipamento} · ${target.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Responsável', from: '', to: target.responsavelConserto },
        { field: 'Serviço Executado', from: '', to: target.servicoExecutado },
      ],
    };
    serverDb = {
      ...serverDb,
      saidas: serverDb.saidas.filter((s) => s.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Saída excluída: ${target.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // PROTOCOLOS DE ENVIO
  const sanitizeProtocolItems = (raw: unknown): ProtocolItem[] => {
    if (!Array.isArray(raw)) return [];
    return raw
      .slice(0, 100)
      .map((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          id: String(obj.id || generateId()).slice(0, 120),
          material: String(obj.material || '').trim().slice(0, 150),
          configuracao: String(obj.configuracao || '').trim().slice(0, 500),
          servicoExecutado: String(obj.servicoExecutado || '').trim().slice(0, 500),
          numeroPatrimonio: String(obj.numeroPatrimonio || '').trim().slice(0, 100),
        };
      })
      .filter(
        (it) => it.material || it.configuracao || it.servicoExecutado || it.numeroPatrimonio
      );
  };

  app.post('/api/protocolos-envio', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const protocolCode = String(body.protocolCode || '').trim().slice(0, 80);
    const items = sanitizeProtocolItems(body.items);
    const observacoes = String(body.observacoes || '').trim().slice(0, 2000);
    const sedeRemetente = String(body.sedeRemetente || '').trim().slice(0, 150);
    const sedeDestino = String(body.sedeDestino || '').trim().slice(0, 150);
    const createdAtISO =
      String(body.createdAtISO || new Date().toISOString()).trim().slice(0, 64);
    const createdByName = String(body.createdByName || actorName).trim().slice(0, 150);
    const motoristaName = String(body.motoristaName || '').trim().slice(0, 150);

    if (!protocolCode || items.length === 0 || !sedeRemetente || !sedeDestino) {
      res.status(400).json({
        error:
          'Informe o Número do Protocolo, Unidade Remetente, Unidade Destino e pelo menos um item.',
      });
      return;
    }

    const dupCode = serverDb.protocolosEnvio.find(
      (p) => normalizeKey(p.protocolCode) === normalizeKey(protocolCode)
    );
    if (dupCode) {
      res.status(409).json({
        error: `Já existe um Protocolo de Envio salvo com o número "${dupCode.protocolCode}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const now = new Date().toISOString();
    const novo: ProtocoloEnvioRecord = {
      id: generateId(),
      protocolCode,
      items,
      observacoes,
      sedeRemetente,
      sedeDestino,
      createdAtISO,
      createdByName,
      motoristaName,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'protocoloEnvio',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `Protocolo Nº ${novo.protocolCode}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Rota', from: '', to: `${novo.sedeRemetente} → ${novo.sedeDestino}` },
        {
          field: 'Itens',
          from: '',
          to: `${novo.items.length} ${novo.items.length === 1 ? 'item' : 'itens'}`,
        },
        ...(novo.motoristaName
          ? [{ field: 'Motorista do Malote', from: '', to: novo.motoristaName }]
          : []),
      ],
    };

    serverDb = {
      ...serverDb,
      protocolosEnvio: [novo, ...serverDb.protocolosEnvio],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Novo Protocolo de Envio Nº ${novo.protocolCode}`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.put('/api/protocolos-envio/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.protocolosEnvio.find((p) => p.id === id);
    if (!existing) {
      res.status(404).json({
        error: 'Protocolo de envio não encontrado (pode ter sido excluído por outro usuário).',
        db: getClientSafeDb(),
      });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: este protocolo foi alterado recentemente por ${existing.updatedBy || 'outro usuário'}.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const nextData = {
      protocolCode: String(body.protocolCode || '').trim().slice(0, 80),
      items: sanitizeProtocolItems(body.items),
      observacoes: String(body.observacoes || '').trim().slice(0, 2000),
      sedeRemetente: String(body.sedeRemetente || '').trim().slice(0, 150),
      sedeDestino: String(body.sedeDestino || '').trim().slice(0, 150),
      createdAtISO: String(body.createdAtISO || existing.createdAtISO).trim().slice(0, 64),
      createdByName: String(body.createdByName || existing.createdByName).trim().slice(0, 150),
      motoristaName: String(body.motoristaName || '').trim().slice(0, 150),
    };

    if (
      !nextData.protocolCode ||
      nextData.items.length === 0 ||
      !nextData.sedeRemetente ||
      !nextData.sedeDestino
    ) {
      res.status(400).json({
        error:
          'Informe o Número do Protocolo, Unidade Remetente, Unidade Destino e pelo menos um item.',
      });
      return;
    }

    const dupCode = serverDb.protocolosEnvio.find(
      (p) => p.id !== id && normalizeKey(p.protocolCode) === normalizeKey(nextData.protocolCode)
    );
    if (dupCode) {
      res.status(409).json({
        error: `Já existe outro protocolo salvo com o número "${dupCode.protocolCode}".`,
        db: getClientSafeDb(),
      });
      return;
    }

    const formatItemsSummary = (list: ProtocolItem[]) =>
      list
        .map((it) => `${it.material || '-'}(${it.numeroPatrimonio || '-'})`)
        .join(', ');

    const changes = diffRecordFields([
      { label: 'Protocolo Nº', oldVal: existing.protocolCode, newVal: nextData.protocolCode },
      { label: 'Unidade Remetente', oldVal: existing.sedeRemetente, newVal: nextData.sedeRemetente },
      { label: 'Unidade Destino', oldVal: existing.sedeDestino, newVal: nextData.sedeDestino },
      {
        label: 'Itens',
        oldVal: formatItemsSummary(existing.items || []),
        newVal: formatItemsSummary(nextData.items),
      },
      { label: 'Observações', oldVal: existing.observacoes, newVal: nextData.observacoes },
      { label: 'Motorista do Malote', oldVal: existing.motoristaName, newVal: nextData.motoristaName },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'protocoloEnvio',
            recordId: id,
            action: 'editado',
            recordTitle: `Protocolo Nº ${nextData.protocolCode}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      protocolosEnvio: serverDb.protocolosEnvio.map((item) =>
        item.id === id ? { ...item, ...nextData, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Protocolo de Envio atualizado: ${nextData.protocolCode}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/protocolos-envio/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.protocolosEnvio.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'Protocolo de envio já removido.', db: getClientSafeDb() });
      return;
    }

    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'protocoloEnvio',
      recordId: id,
      action: 'excluido',
      recordTitle: `Protocolo Nº ${target.protocolCode}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Rota', from: '', to: `${target.sedeRemetente} → ${target.sedeDestino}` },
        {
          field: 'Itens',
          from: '',
          to: `${(target.items || []).length} ${(target.items || []).length === 1 ? 'item' : 'itens'}`,
        },
      ],
    };

    serverDb = {
      ...serverDb,
      protocolosEnvio: serverDb.protocolosEnvio.filter((p) => p.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Protocolo de Envio excluído: ${target.protocolCode}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // ASSISTÊNCIAS
  app.post('/api/assistencias', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const patrimonio = String(body.patrimonio || '').trim();
    const equipamento = String(body.equipamento || '').trim();
    const descricao = String(body.descricao || '').trim();
    const unidade = String(body.unidade || '').trim();
    const setor = String(body.setor || '').trim();
    const dataEnvio = String(body.dataEnvio ?? '').trim();
    const ordemServico = String(body.ordemServico || '').trim();
    const assistenciaTecnica = String(body.assistenciaTecnica || '').trim();
    const valorServico = String(body.valorServico || '').trim();
    const descricaoServico = String(body.descricaoServico || '').trim();
    const dataAutorizacao = String(body.dataAutorizacao || '').trim();
    const dataRecebimento = String(body.dataRecebimento || '').trim();
    const situacaoConserto: SituacaoConserto =
      body.situacaoConserto === 'Sem conserto'
        ? 'Sem conserto'
        : body.situacaoConserto === 'Pendente'
          ? 'Pendente'
          : 'Conserto realizado';
    const situacaoServico: SituacaoServico =
      body.situacaoServico === 'Recebido' ? 'Recebido' : 'Na autorizada';

    if (!patrimonio || !assistenciaTecnica) {
      res.status(400).json({ error: 'Informe pelo menos o Patrimônio e a Assistência Técnica.' });
      return;
    }

    if (ordemServico) {
      const dupOS = serverDb.assistencias.find(
        (a) => a.ordemServico && normalizeKey(a.ordemServico) === normalizeKey(ordemServico)
      );
      if (dupOS) {
        res.status(409).json({
          error: `Já existe uma assistência registrada com a Ordem de Serviço "${dupOS.ordemServico}".`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const patKey = normalizePatrimonio(patrimonio);
    const matchingEntradas = serverDb.entradas
      .filter((e) => normalizePatrimonio(e.patrimonio) === patKey)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    if (
      matchingEntradas.length > 0 &&
      getEntradaStatus(matchingEntradas[0], serverDb) === 'assistencia'
    ) {
      res.status(409).json({
        error: `O patrimônio "${patrimonio}" já está em Assistência Técnica neste ciclo. Edite o registro existente na tabela abaixo.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const now = new Date().toISOString();
    const novo: AssistenciaRecord = {
      id: generateId(),
      patrimonio,
      equipamento,
      descricao,
      unidade,
      setor,
      dataEnvio,
      ordemServico,
      assistenciaTecnica,
      valorServico,
      descricaoServico,
      dataAutorizacao,
      dataRecebimento,
      situacaoConserto,
      situacaoServico,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'assistencias',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `${novo.assistenciaTecnica} · ${novo.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: novo.ordemServico || '—' },
        { field: 'Situação do Serviço', from: '', to: novo.situacaoServico },
        { field: 'Situação do Conserto', from: '', to: novo.situacaoConserto },
      ],
    };

    serverDb = {
      ...serverDb,
      assistencias: [novo, ...serverDb.assistencias],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Assistência registrada: ${novo.patrimonio}`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.put('/api/assistencias/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.assistencias.find((a) => a.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Assistência não encontrada.', db: getClientSafeDb() });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: este registro foi alterado recentemente por ${existing.updatedBy || 'outro usuário'}.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const data = {
      patrimonio: String(body.patrimonio || '').trim(),
      equipamento: String(body.equipamento || '').trim(),
      descricao: String(body.descricao || '').trim(),
      unidade: String(body.unidade || '').trim(),
      setor: String(body.setor || '').trim(),
      dataEnvio:
        body.dataEnvio !== undefined ? String(body.dataEnvio || '').trim() : existing.dataEnvio,
      ordemServico: String(body.ordemServico || '').trim(),
      assistenciaTecnica: String(body.assistenciaTecnica || '').trim(),
      valorServico: String(body.valorServico || '').trim(),
      descricaoServico: String(body.descricaoServico || '').trim(),
      dataAutorizacao: String(body.dataAutorizacao || '').trim(),
      dataRecebimento: String(body.dataRecebimento || '').trim(),
      situacaoConserto: (body.situacaoConserto === 'Sem conserto'
        ? 'Sem conserto'
        : body.situacaoConserto === 'Pendente'
          ? 'Pendente'
          : 'Conserto realizado') as SituacaoConserto,
      situacaoServico: (body.situacaoServico === 'Recebido'
        ? 'Recebido'
        : 'Na autorizada') as SituacaoServico,
    };

    if (data.ordemServico) {
      const dupOS = serverDb.assistencias.find(
        (a) =>
          a.id !== id &&
          a.ordemServico &&
          normalizeKey(a.ordemServico) === normalizeKey(data.ordemServico)
      );
      if (dupOS) {
        res.status(409).json({
          error: `Já existe outra assistência com a Ordem de Serviço "${dupOS.ordemServico}".`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const changes = diffRecordFields([
      { label: 'Patrimônio', oldVal: existing.patrimonio, newVal: data.patrimonio },
      { label: 'Equipamento', oldVal: existing.equipamento, newVal: data.equipamento },
      { label: 'Descrição', oldVal: existing.descricao, newVal: data.descricao },
      { label: 'Unidade', oldVal: existing.unidade, newVal: data.unidade },
      { label: 'Setor', oldVal: existing.setor, newVal: data.setor },
      { label: 'Data de Envio', oldVal: existing.dataEnvio, newVal: data.dataEnvio },
      { label: 'Ordem de Serviço', oldVal: existing.ordemServico, newVal: data.ordemServico },
      {
        label: 'Assistência Técnica',
        oldVal: existing.assistenciaTecnica,
        newVal: data.assistenciaTecnica,
      },
      { label: 'Valor do Serviço', oldVal: existing.valorServico, newVal: data.valorServico },
      {
        label: 'Descrição do Serviço',
        oldVal: existing.descricaoServico,
        newVal: data.descricaoServico,
      },
      {
        label: 'Data da Autorização',
        oldVal: existing.dataAutorizacao,
        newVal: data.dataAutorizacao,
      },
      {
        label: 'Data de Recebimento',
        oldVal: existing.dataRecebimento,
        newVal: data.dataRecebimento,
      },
      {
        label: 'Situação do Conserto',
        oldVal: existing.situacaoConserto,
        newVal: data.situacaoConserto,
      },
      {
        label: 'Situação do Serviço',
        oldVal: existing.situacaoServico,
        newVal: data.situacaoServico,
      },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'assistencias',
            recordId: id,
            action: 'editado',
            recordTitle: `${data.assistenciaTecnica} · ${data.patrimonio}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      assistencias: serverDb.assistencias.map((item) =>
        item.id === id ? { ...item, ...data, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Assistência atualizada: ${data.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/assistencias/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.assistencias.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Assistência já removida.', db: getClientSafeDb() });
      return;
    }
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'assistencias',
      recordId: id,
      action: 'excluido',
      recordTitle: `${target.assistenciaTecnica} · ${target.patrimonio}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: target.ordemServico || '—' },
        { field: 'Equipamento', from: '', to: target.equipamento },
      ],
    };
    serverDb = {
      ...serverDb,
      assistencias: serverDb.assistencias.filter((a) => a.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Assistência excluída: ${target.patrimonio}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // ORÇAMENTOS
  app.post('/api/orcamentos', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const body = req.body || {};
    const data = String(body.data || '').trim();
    const ordemServico = String(body.ordemServico || '').trim();
    const fornecedor = String(body.fornecedor || '').trim();
    const cotacaoNumero = String(body.cotacaoNumero || '').trim();
    const valor = String(body.valor || '').trim();
    const enviadoEmail = Boolean(body.enviadoEmail);
    const autorizadoRegional = Boolean(body.autorizadoRegional);
    const autorizadoFornecedor = Boolean(body.autorizadoFornecedor);

    if (!data || !ordemServico || !fornecedor || !cotacaoNumero || !valor) {
      res.status(400).json({
        error:
          'Para salvar um novo orçamento, preencha todos os campos obrigatórios (Data, Ordem de Serviço, Fornecedor, Cotação N° e Valor).',
      });
      return;
    }

    if (cotacaoNumero) {
      const dupCot = serverDb.orcamentos.find(
        (o) => o.cotacaoNumero && normalizeKey(o.cotacaoNumero) === normalizeKey(cotacaoNumero)
      );
      if (dupCot) {
        res.status(409).json({
          error: `Já existe um orçamento cadastrado com a Cotação "${dupCot.cotacaoNumero}" (${dupCot.fornecedor}).`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const novo: OrcamentoRecord = {
      id: generateId(),
      data,
      ordemServico,
      fornecedor,
      cotacaoNumero,
      valor,
      enviadoEmail,
      autorizadoRegional,
      autorizadoFornecedor,
      createdBy: actorName,
      updatedBy: actorName,
      createdAt: now,
      updatedAt: now,
    };

    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'orcamentos',
      recordId: novo.id,
      action: 'criado',
      recordTitle: `${novo.fornecedor} · ${novo.cotacaoNumero}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: novo.ordemServico },
        { field: 'Valor', from: '', to: novo.valor },
      ],
    };

    serverDb = {
      ...serverDb,
      orcamentos: [novo, ...serverDb.orcamentos],
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Orçamento cadastrado: ${novo.cotacaoNumero}`, actorName);
    res.status(201).json({ ok: true, item: novo, db: getClientSafeDb() });
  });

  app.put('/api/orcamentos/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const existing = serverDb.orcamentos.find((o) => o.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Orçamento não encontrado.', db: getClientSafeDb() });
      return;
    }

    const body = req.body || {};
    if (body.expectedUpdatedAt && body.expectedUpdatedAt !== existing.updatedAt) {
      res.status(409).json({
        error: `Conflito de edição: este orçamento foi alterado recentemente por ${existing.updatedBy || 'outro usuário'}.`,
        db: getClientSafeDb(),
      });
      return;
    }

    const nextData = {
      data: body.data !== undefined ? String(body.data || '').trim() : existing.data,
      ordemServico: String(body.ordemServico || '').trim(),
      fornecedor: String(body.fornecedor || '').trim(),
      cotacaoNumero: String(body.cotacaoNumero || '').trim(),
      valor: String(body.valor || '').trim(),
      enviadoEmail: Boolean(body.enviadoEmail),
      autorizadoRegional: Boolean(body.autorizadoRegional),
      autorizadoFornecedor: Boolean(body.autorizadoFornecedor),
    };

    if (!nextData.ordemServico && !nextData.fornecedor && !nextData.cotacaoNumero) {
      res.status(400).json({
        error: 'Informe pelo menos a Ordem de Serviço, o Fornecedor ou o N° da Cotação.',
      });
      return;
    }

    if (nextData.cotacaoNumero) {
      const dupCot = serverDb.orcamentos.find(
        (o) =>
          o.id !== id &&
          o.cotacaoNumero &&
          normalizeKey(o.cotacaoNumero) === normalizeKey(nextData.cotacaoNumero)
      );
      if (dupCot) {
        res.status(409).json({
          error: `Já existe outro orçamento com a Cotação "${dupCot.cotacaoNumero}".`,
          db: getClientSafeDb(),
        });
        return;
      }
    }

    const changes = diffRecordFields([
      { label: 'Data', oldVal: existing.data, newVal: nextData.data },
      { label: 'Ordem de Serviço', oldVal: existing.ordemServico, newVal: nextData.ordemServico },
      { label: 'Fornecedor', oldVal: existing.fornecedor, newVal: nextData.fornecedor },
      { label: 'Cotação N°', oldVal: existing.cotacaoNumero, newVal: nextData.cotacaoNumero },
      { label: 'Valor', oldVal: existing.valor, newVal: nextData.valor },
      {
        label: 'Enviado e-mail',
        oldVal: existing.enviadoEmail ? 'Sim' : 'Não',
        newVal: nextData.enviadoEmail ? 'Sim' : 'Não',
      },
      {
        label: 'Autorizado regional',
        oldVal: existing.autorizadoRegional ? 'Sim' : 'Não',
        newVal: nextData.autorizadoRegional ? 'Sim' : 'Não',
      },
      {
        label: 'Autorizado fornecedor',
        oldVal: existing.autorizadoFornecedor ? 'Sim' : 'Não',
        newVal: nextData.autorizadoFornecedor ? 'Sim' : 'Não',
      },
    ]);

    const now = new Date().toISOString();
    const logEntry: HistoryEntry | null =
      changes.length > 0
        ? {
            id: generateId(),
            module: 'orcamentos',
            recordId: id,
            action: 'editado',
            recordTitle: `${nextData.fornecedor} · ${nextData.cotacaoNumero}`,
            performedBy: actorName,
            timestamp: now,
            changes,
          }
        : null;

    serverDb = {
      ...serverDb,
      orcamentos: serverDb.orcamentos.map((item) =>
        item.id === id ? { ...item, ...nextData, updatedBy: actorName, updatedAt: now } : item
      ),
      historico: logEntry ? [logEntry, ...serverDb.historico] : serverDb.historico,
    };
    broadcastSync(`Orçamento atualizado: ${nextData.cotacaoNumero}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.patch('/api/orcamentos/:id/checklist', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const field = req.body?.field as
      | 'enviadoEmail'
      | 'autorizadoRegional'
      | 'autorizadoFornecedor';
    if (!['enviadoEmail', 'autorizadoRegional', 'autorizadoFornecedor'].includes(field)) {
      res.status(400).json({ error: 'Campo inválido.' });
      return;
    }

    const target = serverDb.orcamentos.find((o) => o.id === id);
    if (!target) {
      res.status(404).json({ error: 'Orçamento não encontrado.', db: getClientSafeDb() });
      return;
    }

    const fieldLabelMap = {
      enviadoEmail: 'Enviado e-mail',
      autorizadoRegional: 'Autorizado regional',
      autorizadoFornecedor: 'Autorizado fornecedor',
    };
    const nextVal = !target[field];
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'orcamentos',
      recordId: id,
      action: 'editado',
      recordTitle: `${target.fornecedor} · ${target.cotacaoNumero}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        {
          field: fieldLabelMap[field],
          from: target[field] ? 'Sim' : 'Não',
          to: nextVal ? 'Sim' : 'Não',
        },
      ],
    };

    serverDb = {
      ...serverDb,
      orcamentos: serverDb.orcamentos.map((o) =>
        o.id === id ? { ...o, [field]: nextVal, updatedBy: actorName, updatedAt: now } : o
      ),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync();
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.delete('/api/orcamentos/:id', requireAuth, (req: AuthedRequest, res) => {
    const actorName = req.authUser!.username;
    const id = req.params.id;
    const target = serverDb.orcamentos.find((o) => o.id === id);
    if (!target) {
      res.status(404).json({ error: 'Orçamento já removido.', db: getClientSafeDb() });
      return;
    }
    const now = new Date().toISOString();
    const logEntry: HistoryEntry = {
      id: generateId(),
      module: 'orcamentos',
      recordId: id,
      action: 'excluido',
      recordTitle: `${target.fornecedor} · ${target.cotacaoNumero}`,
      performedBy: actorName,
      timestamp: now,
      changes: [
        { field: 'Ordem de Serviço', from: '', to: target.ordemServico },
        { field: 'Valor', from: '', to: target.valor },
      ],
    };
    serverDb = {
      ...serverDb,
      orcamentos: serverDb.orcamentos.filter((o) => o.id !== id),
      historico: [logEntry, ...serverDb.historico],
    };
    broadcastSync(`Orçamento excluído: ${target.cotacaoNumero}`, actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // Restore JSON backup (Master only) & Demo seed (only when empty)
  app.post('/api/db/import', requireAuth, requireMaster, (req: AuthedRequest, res) => {
    const parsed = req.body as Partial<AppDatabase>;
    if (!parsed || !Array.isArray(parsed.entradas)) {
      res.status(400).json({ error: 'Arquivo de backup inválido.' });
      return;
    }
    serverDb = {
      entradas: parsed.entradas ?? [],
      devolucoes: Array.isArray(parsed.devolucoes) ? parsed.devolucoes : [],
      saidas: Array.isArray(parsed.saidas) ? parsed.saidas : [],
      protocolosEnvio: Array.isArray(parsed.protocolosEnvio) ? parsed.protocolosEnvio : [],
      assistencias: Array.isArray(parsed.assistencias) ? parsed.assistencias : [],
      orcamentos: Array.isArray(parsed.orcamentos) ? parsed.orcamentos : [],
      historico: Array.isArray(parsed.historico) ? parsed.historico : [],
      users: ensureMasterUserServer(
        Array.isArray(parsed.users) && parsed.users.every((u) => u.passwordHash)
          ? parsed.users
          : serverDb.users
      ),
    };
    broadcastSync('Backup JSON restaurado no servidor compartilhado', req.authUser!.username);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  app.post('/api/db/demo', requireAuth, (req: AuthedRequest, res) => {
    if (serverDb.entradas.length > 0 || serverDb.orcamentos.length > 0) {
      res.status(409).json({
        error: 'Já existem registros na planilha compartilhada.',
        db: getClientSafeDb(),
      });
      return;
    }

    const actorName = req.authUser!.username;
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
        createdBy: actorName,
        updatedBy: actorName,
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
    ];

    serverDb = {
      ...serverDb,
      entradas,
      saidas,
      assistencias,
      orcamentos,
      historico,
    };
    broadcastSync('Dados de exemplo carregados', actorName);
    res.json({ ok: true, db: getClientSafeDb() });
  });

  // Google Sheets (Drive) Integration — Master only config + live key-protected CSV feed
  app.get('/api/integrations/sheets', requireAuth, requireMaster, (_req, res) => {
    res.json({
      connected: Boolean(integrationsConfig.webhookUrl),
      webhookUrl: integrationsConfig.webhookUrl,
      autoSyncEnabled: integrationsConfig.autoSyncEnabled,
      feedKey: integrationsConfig.feedKey,
      lastSyncAt: integrationsConfig.lastSyncAt,
      lastSyncError: integrationsConfig.lastSyncError,
      lastSyncRows: integrationsConfig.lastSyncRows,
      appsScriptCode: GOOGLE_APPS_SCRIPT_CODE,
    });
  });

  app.post('/api/integrations/sheets', requireAuth, requireMaster, async (req, res) => {
    const webhookUrl = String(req.body?.webhookUrl || '').trim();
    const autoSyncEnabled = req.body?.autoSyncEnabled !== false;

    if (!webhookUrl || !isValidAppsScriptUrl(webhookUrl)) {
      res.status(400).json({
        error:
          'Informe a URL válida do App da Web do Google Apps Script (deve iniciar com https://script.google.com/...).',
      });
      return;
    }

    integrationsConfig = {
      ...integrationsConfig,
      webhookUrl,
      autoSyncEnabled,
      lastSyncError: null,
    };
    saveIntegrationsConfig(integrationsConfig);

    const syncResult = await pushToGoogleSheetNow();
    if (!syncResult.ok) {
      res.status(400).json({
        error: syncResult.error || 'Não foi possível enviar os dados para a planilha.',
        status: {
          connected: Boolean(integrationsConfig.webhookUrl),
          webhookUrl: integrationsConfig.webhookUrl,
          autoSyncEnabled: integrationsConfig.autoSyncEnabled,
          feedKey: integrationsConfig.feedKey,
          lastSyncAt: integrationsConfig.lastSyncAt,
          lastSyncError: integrationsConfig.lastSyncError,
          lastSyncRows: integrationsConfig.lastSyncRows,
          appsScriptCode: GOOGLE_APPS_SCRIPT_CODE,
        },
      });
      return;
    }

    res.json({
      ok: true,
      status: {
        connected: true,
        webhookUrl: integrationsConfig.webhookUrl,
        autoSyncEnabled: integrationsConfig.autoSyncEnabled,
        feedKey: integrationsConfig.feedKey,
        lastSyncAt: integrationsConfig.lastSyncAt,
        lastSyncError: integrationsConfig.lastSyncError,
        lastSyncRows: integrationsConfig.lastSyncRows,
        appsScriptCode: GOOGLE_APPS_SCRIPT_CODE,
      },
    });
  });

  app.post('/api/integrations/sheets/sync-now', requireAuth, requireMaster, async (_req, res) => {
    const syncResult = await pushToGoogleSheetNow();
    if (!syncResult.ok) {
      res.status(400).json({ error: syncResult.error || 'Falha ao sincronizar com a planilha.' });
      return;
    }
    res.json({
      ok: true,
      lastSyncAt: integrationsConfig.lastSyncAt,
      lastSyncRows: integrationsConfig.lastSyncRows,
    });
  });

  app.post('/api/integrations/sheets/regenerate-key', requireAuth, requireMaster, (_req, res) => {
    integrationsConfig = {
      ...integrationsConfig,
      feedKey: crypto.randomBytes(18).toString('hex'),
    };
    saveIntegrationsConfig(integrationsConfig);
    res.json({ ok: true, feedKey: integrationsConfig.feedKey });
  });

  app.delete('/api/integrations/sheets', requireAuth, requireMaster, (_req, res) => {
    integrationsConfig = {
      ...integrationsConfig,
      webhookUrl: '',
      lastSyncError: null,
    };
    saveIntegrationsConfig(integrationsConfig);
    res.json({ ok: true });
  });

  app.get('/api/sheets/feed.csv', (req, res) => {
    const key = String(req.query.key || '');
    const keyBuf = Buffer.from(key);
    const expectedBuf = Buffer.from(integrationsConfig.feedKey);
    if (
      !key ||
      keyBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(keyBuf, expectedBuf)
    ) {
      res.status(401).type('text/plain').send('Chave de acesso inválida.');
      return;
    }

    const sheetParam = String(req.query.sheet || 'entradas').toLowerCase();
    const { sheets } = buildSheetsPayload(serverDb);
    const rows =
      sheetParam === 'devolucoes'
        ? sheets.Devolucoes
        : sheetParam === 'saidas'
          ? sheets.Saidas
          : sheetParam === 'protocolos'
            ? sheets.ProtocolosEnvio
            : sheetParam === 'assistencias'
              ? sheets.Assistencias
              : sheetParam === 'orcamentos'
                ? sheets.Orcamentos
                : sheetParam === 'historico'
                  ? sheets.Historico
                  : sheets.Entradas;

    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(csv);
  });

  // Live Newsletter (Brasil, Mundo & Tecnologia via Google News RSS)
  type NewsCategory = 'brasil' | 'mundo' | 'tecnologia';
  interface NewsArticle {
    id: string;
    category: NewsCategory;
    title: string;
    source: string;
    link: string;
    publishedAt: string;
  }

  interface NewsCacheState {
    fetchedAt: number;
    items: NewsArticle[];
  }

  const NEWS_CACHE_TTL_MS = 10 * 60 * 1000;
  let newsCache: NewsCacheState | null = null;

  const decodeXmlEntities = (raw: string): string =>
    raw
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/\s+/g, ' ')
      .trim();

  const extractTagText = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return match ? decodeXmlEntities(match[1]) : '';
  };

  const isSafeHttpUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const fetchCategoryRss = async (
    category: NewsCategory,
    topic: 'NATION' | 'WORLD' | 'TECHNOLOGY'
  ): Promise<NewsArticle[]> => {
    const url = `https://news.google.com/rss/headlines/section/topic/${topic}?hl=pt-BR&gl=BR&ceid=BR:pt-419`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AntaresSupportPortal/1.0)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const xml = await resp.text();
      const items: NewsArticle[] = [];
      const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
      let match: RegExpExecArray | null;
      while ((match = itemRegex.exec(xml)) !== null && items.length < 10) {
        const block = match[1];
        const rawTitle = extractTagText(block, 'title');
        const link = extractTagText(block, 'link');
        const pubDateRaw = extractTagText(block, 'pubDate');
        const sourceTag = extractTagText(block, 'source');

        if (!rawTitle || !isSafeHttpUrl(link)) continue;

        let title = rawTitle;
        let source = sourceTag;
        if (source && title.endsWith(` - ${source}`)) {
          title = title.slice(0, title.length - ` - ${source}`.length).trim();
        } else {
          const lastDash = title.lastIndexOf(' - ');
          if (lastDash > 18) {
            if (!source) source = title.slice(lastDash + 3).trim();
            title = title.slice(0, lastDash).trim();
          }
        }

        const parsedTime = Date.parse(pubDateRaw);
        const publishedAt = Number.isNaN(parsedTime)
          ? new Date().toISOString()
          : new Date(parsedTime).toISOString();

        items.push({
          id: crypto.createHash('sha1').update(`${category}:${link}`).digest('hex').slice(0, 14),
          category,
          title,
          source:
            source ||
            (category === 'brasil'
              ? 'Brasil'
              : category === 'mundo'
                ? 'Mundo'
                : 'Tecnologia'),
          link,
          publishedAt,
        });
      }
      return items;
    } finally {
      clearTimeout(timer);
    }
  };

  app.get('/api/news', requireAuth, async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    const now = Date.now();
    if (!forceRefresh && newsCache && now - newsCache.fetchedAt < NEWS_CACHE_TTL_MS) {
      res.json({
        ok: true,
        updatedAt: new Date(newsCache.fetchedAt).toISOString(),
        items: newsCache.items,
      });
      return;
    }

    const [brasilRes, mundoRes, techRes] = await Promise.allSettled([
      fetchCategoryRss('brasil', 'NATION'),
      fetchCategoryRss('mundo', 'WORLD'),
      fetchCategoryRss('tecnologia', 'TECHNOLOGY'),
    ]);

    const brasilItems = brasilRes.status === 'fulfilled' ? brasilRes.value : [];
    const mundoItems = mundoRes.status === 'fulfilled' ? mundoRes.value : [];
    const techItems = techRes.status === 'fulfilled' ? techRes.value : [];

    // Sort newest-first across all columns
    const combined = [...brasilItems, ...mundoItems, ...techItems].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
    );

    if (combined.length === 0) {
      if (newsCache && newsCache.items.length > 0) {
        res.json({
          ok: true,
          updatedAt: new Date(newsCache.fetchedAt).toISOString(),
          items: newsCache.items,
        });
        return;
      }
      res.status(502).json({
        error: 'Não foi possível carregar as notícias agora. Tente atualizar em instantes.',
      });
      return;
    }

    newsCache = {
      fetchedAt: now,
      items: combined,
    };

    res.json({
      ok: true,
      updatedAt: new Date(now).toISOString(),
      items: combined,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname !== '/ws') {
        return;
      }
      const token = parsedUrl.searchParams.get('token');
      const authed = verifyToken(token);
      if (!authed) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, authed);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    wsClients.add(ws);
    ws.send(JSON.stringify({ type: 'db:sync', db: getClientSafeDb() }));
    ws.on('close', () => {
      wsClients.delete(ws);
    });
    ws.on('error', () => {
      wsClients.delete(ws);
    });
  });

  const isProd =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.join(__dirname, 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('/{*path}', async (req, res, next) => {
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(htmlPath, 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CONTROLE SUPORTE ANTARES servidor ativo na porta ${PORT}`);
  });
}

void startServer();
