import { EquipmentStatus } from '../types/inventory';

export const EQUIPAMENTOS_LIST: string[] = [
  'Micro',
  'Notebook',
  'Impressora',
  'Netbook',
  'Mouse',
  'Teclado',
  'Monitor',
  'Estabilizador',
  'Adaptador',
  'Alicate',
  'Amplificador',
  'Base de Microfone',
  'Bastão',
  'Caixa de som',
  'Cabo',
  'Fonte',
  'Câmera',
  'Roteador',
  'Webcam',
  'Switch',
  'Nobreak',
  'Carregador',
  'Inner',
  'Controle de Acesso',
  'Conversor',
  'Extensão',
  'Gravadora',
  'Leitor',
  'Headset',
  'Headphone',
  'Mesa de som',
  'Microfone',
  'Microsystem',
  'Projetor',
  'Passador',
  'Películas',
  'TV',
  'Pendrive',
  'Tela de Projeção',
  'Rádio comunicador',
  'Placa de rede rj45',
  'Pilha recarregável',
  'Transformador',
  'Ipad',
  'Tablet',
  'Fones de ouvido',
  'Placa de video',
  'Placa Serial',
  'controle',
  'Refletor',
  'Tripé',
  'Suporte',
  'extensor',
  'Scaner',
  'Adaptador wifi',
  'Adaptador vga/hdmi',
  'Adaptador hdmi/vga',
  'Conector p10',
  'Conector p2',
  'Conector XLR macho',
  'Conector XLR Femea',
  'Chromebook',
  'Cabeçote',
  'Toner',
  'Cartucho',
  'Adaptador RJ45',
  'Placa de rede wifi',
  'Servidor',
  'DVR',
  'Power Balum',
  'Câmera dome',
  'Câmera Bullet',
  'Balum',
  'Cx de passagem',
  'All in One HP',
  'All in One LG',
  'All in One Multi',
  'All in One 3green',
  'Filtro de Linha',
  'Tec + Mouse Sem fio',
  'Base de Rádio',
  'Multímetro',
  'Testador de Cabos',
  'Teclado + Mouse USB',
  'Caixa de manutenção',
  'HD externo',
  'HD',
  'SSD',
  'Telefone',
];

export const ASSISTENCIAS_TECNICAS_LIST: string[] = [
  'Logos Informática',
  'Central Music',
  'RW Informática',
  'LW Informática',
  'Lumiled',
  'Eletrônica Pontual',
  'DS Store',
  'Eletrônica Moriá',
  'Assistência Samsung',
  'Ibyte',
  'Smart Eletron',
  'Silicontech',
  'CN Copiadoras',
  'Prodigital',
  'A2 conect',
  'Horus distribuidora',
  'DTS distribuidora',
  'NPInfo',
  'Fattax',
  'Black color',
  'Nagem',
  'Maquilar',
  'Aleph',
  'Dimep',
  'Tagus Tec',
  'Proxxi',
  'Lenovo',
  'Impremicro',
];

export const UNIDADES_ENTRADA_LIST: string[] = [
  'PA',
  'PI',
  'FA',
  '6B',
  'SD',
  'BF',
  'IM',
  'PA JD',
  'WS',
  'EB',
  'FA INF',
  'NUCLEO',
];

export interface CnpjUnidadeOption {
  unidade: string;
  cnpj: string;
  label: string;
}

export const CNPJ_UNIDADES_LIST: CnpjUnidadeOption[] = [
  { unidade: 'PA', cnpj: '07.250.616/0002-40', label: 'PA - 07.250.616/0002-40' },
  { unidade: 'PI', cnpj: '07.250.616/0001-60', label: 'PI - 07.250.616/0001-60' },
  { unidade: '6B', cnpj: '07.250.616/0003-21', label: '6B - 07.250.616/0003-21' },
  { unidade: 'FA', cnpj: '07.250.616/0004-02', label: 'FA - 07.250.616/0004-02' },
  { unidade: 'SD', cnpj: '07.250.616/0005-93', label: 'SD - 07.250.616/0005-93' },
  { unidade: 'BF', cnpj: '07.250.616/0008-36', label: 'BF - 07.250.616/0008-36' },
  { unidade: 'IM', cnpj: '07.250.616/0010-50', label: 'IM - 07.250.616/0010-50' },
  { unidade: 'WS', cnpj: '07.250.616/0012-12', label: 'WS - 07.250.616/0012-12' },
  { unidade: 'EB', cnpj: '07.250.616/0013-01', label: 'EB - 07.250.616/0013-01' },
  { unidade: 'JD', cnpj: '07.250.616/0006-74', label: 'JD - 07.250.616/0006-74' },
];

export function getCnpjForUnidade(rawUnidade: string): string {
  const norm = rawUnidade.trim().toUpperCase();
  if (!norm) return '';
  if (norm === 'JD' || norm === 'PA JD') {
    return 'JD - 07.250.616/0006-74';
  }
  if (norm === 'FA' || norm === 'FA INF') {
    return 'FA - 07.250.616/0004-02';
  }
  const exact = CNPJ_UNIDADES_LIST.find((item) => item.unidade === norm);
  if (exact) return exact.label;
  const firstToken = norm.split(/\s+/)[0] || '';
  const tokenMatch = CNPJ_UNIDADES_LIST.find((item) => item.unidade === firstToken);
  return tokenMatch ? tokenMatch.label : '';
}

export function getUnidadeFromCnpj(rawCnpj: string): string {
  const norm = rawCnpj.trim().toUpperCase();
  if (!norm) return '';
  const found = CNPJ_UNIDADES_LIST.find(
    (item) => item.label.toUpperCase() === norm || item.cnpj.toUpperCase() === norm
  );
  return found ? found.unidade : '';
}

export const MESES_LIST = [
  { value: '01', label: '01 - Janeiro' },
  { value: '02', label: '02 - Fevereiro' },
  { value: '03', label: '03 - Março' },
  { value: '04', label: '04 - Abril' },
  { value: '05', label: '05 - Maio' },
  { value: '06', label: '06 - Junho' },
  { value: '07', label: '07 - Julho' },
  { value: '08', label: '08 - Agosto' },
  { value: '09', label: '09 - Setembro' },
  { value: '10', label: '10 - Outubro' },
  { value: '11', label: '11 - Novembro' },
  { value: '12', label: '12 - Dezembro' },
];

export const STATUS_LABELS: Record<EquipmentStatus, string> = {
  pendente: 'Pendente',
  assistencia: 'Em Assistência',
  concluido: 'Concluído',
};

export function formatCurrencyBRL(rawValue: string | number): string {
  const num = typeof rawValue === 'number' ? rawValue : parseCurrencyValue(rawValue);
  if (Number.isNaN(num)) return 'R$ 0,00';
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(num);
}

export function parseCurrencyValue(rawValue: string): number {
  if (!rawValue) return 0;
  const cleaned = rawValue
    .replace(/R\$/g, '')
    .replace(/\s/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const parsed = Number.parseFloat(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function parseQuantityValue(rawValue: string): number {
  if (!rawValue) return 0;
  const cleaned = rawValue.trim().replace(/\s/g, '').replace(',', '.');
  const parsed = Number.parseFloat(cleaned);
  return Number.isNaN(parsed) || parsed < 0 ? 0 : parsed;
}

export function formatBRLInput(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0,00';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('pt-BR');
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function normalizePatrimonio(value: string): string {
  return value.trim().toLowerCase();
}

export function getRecordIdentifierKey(patrimonio?: string, numeroSerie?: string): string {
  const pat = normalizePatrimonio(patrimonio || '');
  if (pat) return `pat:${pat}`;
  const serial = normalizePatrimonio(numeroSerie || '');
  if (serial) return `sn:${serial}`;
  return '';
}

export function identifiersMatch(
  a: { patrimonio?: string; numeroSerie?: string },
  b: { patrimonio?: string; numeroSerie?: string }
): boolean {
  const patA = normalizePatrimonio(a.patrimonio || '');
  const patB = normalizePatrimonio(b.patrimonio || '');
  if (patA && patB) {
    return patA === patB;
  }
  const snA = normalizePatrimonio(a.numeroSerie || '');
  const snB = normalizePatrimonio(b.numeroSerie || '');
  if (snA && snB) {
    return snA === snB;
  }
  return false;
}

export function formatRecordIdentifier(patrimonio?: string, numeroSerie?: string): string {
  const pat = (patrimonio || '').trim();
  const sn = (numeroSerie || '').trim();
  if (pat && sn) return `${pat} · S/N: ${sn}`;
  if (pat) return pat;
  if (sn) return `S/N: ${sn}`;
  return '—';
}

export function formatDateTimePtBR(isoStr: string): string {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getEntradaDateISO(entrada: { dataEntrada?: string; createdAt: string }): string {
  if (entrada.dataEntrada && /^\d{4}-\d{2}-\d{2}$/.test(entrada.dataEntrada)) {
    return entrada.dataEntrada;
  }
  if (entrada.createdAt && entrada.createdAt.length >= 10) {
    return entrada.createdAt.slice(0, 10);
  }
  return '';
}

export function getEntradaStartMs(
  entrada: { dataEntrada?: string; createdAt: string },
  fallbackMs = Date.now()
): number {
  const createdMs = new Date(entrada.createdAt).getTime();
  if (entrada.dataEntrada && /^\d{4}-\d{2}-\d{2}$/.test(entrada.dataEntrada)) {
    if (!Number.isNaN(createdMs) && entrada.createdAt.startsWith(entrada.dataEntrada)) {
      return createdMs;
    }
    const localMs = new Date(`${entrada.dataEntrada}T08:00:00`).getTime();
    if (!Number.isNaN(localMs)) return localMs;
  }
  return Number.isNaN(createdMs) ? fallbackMs : createdMs;
}

export function getDateOnlyStartMs(dateStr: string | undefined, fallbackMs: number): number {
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const ms = new Date(`${dateStr}T08:00:00`).getTime();
    if (!Number.isNaN(ms)) return ms;
  }
  return fallbackMs;
}

export function formatPendingDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.floor(safeMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return mins > 0 ? `${mins}m` : '< 1m';
}

export function getDaysElapsed(ms: number): number {
  return Math.floor(Math.max(0, ms) / 86400000);
}

