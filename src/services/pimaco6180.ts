import { jsPDF } from 'jspdf';

export interface EtiquetaItem {
  id: string;
  nome: string;
  pat: string;
  cfg: string;
  loc: string;
  sede: string;
  data: string;
  qtd: number;
}

export const SEDE_CORES: Record<string, { hex: string; label: string }> = {
  PA: { hex: '#E00000', label: 'PA — Vermelho' },
  JD: { hex: '#E00000', label: 'JD — Vermelho' },
  '6B': { hex: '#FF8C00', label: '6B — Laranja' },
  FA: { hex: '#1A9A3A', label: 'FA — Verde' },
  SD: { hex: '#F5D000', label: 'SD — Amarelo' },
  BF: { hex: '#7B2CBF', label: 'BF — Roxo' },
  IM: { hex: '#0A4FD6', label: 'IM — Azul' },
  PI: { hex: '#808080', label: 'PI — Cinza' },
  WS: { hex: '#800020', label: 'WS — Bordô' },
  EB: { hex: '#89CFF0', label: 'EB — Azul Bebê' },
};

export const SEDES_LIST = Object.keys(SEDE_CORES);

// Especificações Pimaco 6180 (Carta, 30 etiquetas de 66,7 x 25,4 mm)
const MM = 72 / 25.4;
const LW = 66.7 * MM;
const LH = 25.4 * MM;
const ML = 4.8 * MM;
const MT = 12.7 * MM;
const PX = 69.8 * MM;
const PY = 25.4 * MM;
const COLUNAS = 3;
const LINHAS = 10;

const ETIQUETAS_STORAGE_KEY = 'etiquetas_pimaco_6180_lista_v1';

export function loadEtiquetasQueue(): EtiquetaItem[] {
  try {
    const raw = localStorage.getItem(ETIQUETAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEtiquetasQueue(items: EtiquetaItem[]): void {
  try {
    localStorage.setItem(ETIQUETAS_STORAGE_KEY, JSON.stringify(items));
  } catch (err) {
    console.error('Erro ao salvar fila de etiquetas:', err);
  }
}

function drawEtiqueta(doc: jsPDF, x: number, yTop: number, it: EtiquetaItem): void {
  const corHex = SEDE_CORES[it.sede]?.hex || '#0A4FD6';
  doc.setDrawColor(corHex);
  doc.setLineWidth(2.4);
  doc.roundedRect(x + 1.0 * MM, yTop + 1.0 * MM, LW - 2 * MM, LH - 2 * MM, 3, 3, 'S');

  const pad = 2.8 * MM;
  const W = LW - 2 * pad;
  const topY = yTop + pad;
  const botY = yTop + LH - pad;

  const nome = it.nome.trim();
  let s = 18.0;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(s);
  while (s > 8 && doc.getTextWidth(nome) > W) {
    s -= 0.25;
    doc.setFontSize(s);
  }

  doc.setTextColor('#000000');
  doc.text(nome, x + LW / 2, topY + s * 0.85, { align: 'center' });

  const rows: string[] = [];
  if (it.pat) rows.push(`Patrimônio: ${it.pat}`);
  if (it.cfg) rows.push(`Config.: ${it.cfg}`);
  if (it.loc) rows.push(`Local: ${it.loc}`);
  const sd: string[] = [];
  if (it.sede) sd.push(`Sede: ${it.sede}`);
  if (it.data) sd.push(`Data: ${it.data}`);
  if (sd.length > 0) rows.push(sd.join('      '));

  if (rows.length === 0) return;

  const dtopY = topY + s * 1.1 + 1.5;
  const avail = botY - dtopY;

  let fs = 12.0;
  let lines: string[] = [];
  let h = 0;

  doc.setFont('helvetica', 'normal');
  while (true) {
    doc.setFontSize(fs);
    lines = [];
    for (const r of rows) {
      const split = doc.splitTextToSize(r, W) as string[];
      lines.push(...split);
    }
    h = lines.length * fs * 1.18;
    const larguraOk = lines.every((l) => doc.getTextWidth(l) <= W);
    if ((h <= avail && larguraOk) || fs <= 4.5) {
      break;
    }
    fs -= 0.25;
  }

  doc.setFontSize(fs);
  let yy = dtopY + (avail - h) / 2 + fs * 0.95;
  for (const l of lines) {
    doc.text(l, x + pad, yy);
    yy += fs * 1.18;
  }
}

export function buildPimaco6180Pdf(items: EtiquetaItem[], inicio: number): jsPDF {
  const safeInicio = Math.max(1, Math.min(30, Math.floor(inicio) || 1));
  const cells: (EtiquetaItem | null)[] = new Array(safeInicio - 1).fill(null);
  for (const it of items) {
    const qtd = Math.max(1, Math.min(300, Math.floor(it.qtd) || 1));
    for (let k = 0; k < qtd; k += 1) {
      cells.push(it);
    }
  }

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  doc.setProperties({
    title: 'Etiquetas Pimaco 6180',
  });

  const totalPerPage = COLUNAS * LINHAS;
  cells.forEach((it, i) => {
    const pos = i % totalPerPage;
    if (i > 0 && pos === 0) {
      doc.addPage('letter', 'portrait');
    }
    if (it) {
      const col = pos % COLUNAS;
      const row = Math.floor(pos / COLUNAS);
      const x = ML + col * PX;
      const yTop = MT + row * PY;
      drawEtiqueta(doc, x, yTop, it);
    }
  });

  return doc;
}
