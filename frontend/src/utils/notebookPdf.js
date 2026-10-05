/**
 * Institutional light PDF for the Desk Notebook.
 * Native jsPDF — not an HTML screenshot. Abort-safe.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  computePerformance,
  impliedPnlPct,
  outcomeOf,
  periodRange,
  whyBullets,
  numOrEmpty,
} from './notebookStore';
import { formatLocalDateTime } from './localTime';

const BLUE = [41, 98, 255];
const INK = [22, 28, 36];
const MUTED = [90, 98, 110];
const LINE = [210, 216, 224];
const WIN = [8, 153, 129];
const LOSS = [242, 54, 69];

function fmtPct(n) {
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

function fmtUsd(n) {
  if (!Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}$${n.toFixed(2)}`;
}

function wrap(doc, text, x, y, maxW, lineH = 5) {
  const lines = doc.splitTextToSize(String(text || '—'), maxW);
  doc.text(lines, x, y);
  return y + lines.length * lineH;
}

function headerBar(doc, pageW) {
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, pageW, 8, 'F');
}

function footer(doc, pageW, pageH, page, pages) {
  doc.setDrawColor(...LINE);
  doc.line(18, pageH - 14, pageW - 18, pageH - 14);
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text('QuantumNeuronalView · Desk Notebook · uso interno del trader', 18, pageH - 8);
  doc.text(`${page} / ${pages}`, pageW - 18, pageH - 8, { align: 'right' });
}

/**
 * @param {{ cancelled: () => boolean }} abort
 */
export async function exportNotebookPdf({
  profile,
  entries,
  period,
  customFrom,
  customTo,
  abort,
}) {
  const range = periodRange(period, customFrom, customTo);
  const stats = computePerformance(entries);
  const bullets = whyBullets(entries, 5);
  const generated = new Date();
  const ymd = generated.toISOString().slice(0, 10);
  const filename = `QuantumNeuronalView_Notebook_${ymd}.pdf`;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const tick = () => {
    if (abort?.cancelled?.()) {
      const err = new Error('Export cancelado');
      err.aborted = true;
      throw err;
    }
  };

  tick();

  // ——— Cover ———
  headerBar(doc, pageW);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...BLUE);
  doc.text('QUANTUMNEURONALVIEW', 18, 28);
  doc.setFontSize(22);
  doc.setTextColor(...INK);
  doc.text('Trading Performance Report', 18, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...MUTED);
  doc.text('Desk Notebook · reporte interno de edge y ejecución', 18, 50);

  doc.setDrawColor(...LINE);
  doc.line(18, 56, pageW - 18, 56);

  const meta = [
    ['Trader', profile.traderName || '—'],
    ['Desk', profile.desk || '—'],
    ['Empresa', profile.firm || '—'],
    ['Periodo', range.label],
    ['Generado', formatLocalDateTime(generated)],
    ['Trades en reporte', String(entries.length)],
  ];
  let y = 66;
  meta.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(k, 18, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...INK);
    doc.text(String(v), 52, y);
    y += 8;
  });

  doc.setFillColor(245, 247, 250);
  doc.roundedRect(18, 118, pageW - 36, 36, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text('Net PnL % del periodo', 24, 130);
  doc.setFontSize(22);
  const netColor = stats.netPct >= 0 ? WIN : LOSS;
  doc.setTextColor(...netColor);
  doc.text(stats.scored ? fmtPct(stats.netPct) : 'Sin % registrados', 24, 144);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(
    'Las cifras salen solo de anotaciones con PnL %. No se inventan resultados.',
    18,
    170
  );

  // ——— Executive ———
  doc.addPage();
  tick();
  headerBar(doc, pageW);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text('Resumen ejecutivo', 18, 22);

  const tiles = [
    ['Net PnL %', stats.scored ? fmtPct(stats.netPct) : '—'],
    ['Win rate', stats.winRate != null ? `${stats.winRate.toFixed(1)}%` : '—'],
    ['# trades', String(stats.count)],
    ['Net PnL $', stats.netUsd != null ? fmtUsd(stats.netUsd) : '—'],
    ['Avg win %', stats.avgWinPct != null ? fmtPct(stats.avgWinPct) : '—'],
    ['Avg loss %', stats.avgLossPct != null ? fmtPct(stats.avgLossPct) : '—'],
    [
      'Profit factor',
      stats.profitFactor == null ? '—' : stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2),
    ],
    [
      'Mejor / peor',
      stats.best
        ? `${stats.best.symbol || '—'} ${fmtPct(stats.best.pct)}  /  ${stats.worst ? `${stats.worst.symbol || '—'} ${fmtPct(stats.worst.pct)}` : '—'}`
        : '—',
    ],
  ];

  autoTable(doc, {
    startY: 28,
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 3, textColor: INK },
    columnStyles: { 0: { fontStyle: 'bold', textColor: MUTED, cellWidth: 42 } },
    body: tiles,
  });

  y = (doc.lastAutoTable?.finalY || 80) + 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text('Por qué se logró ese resultado', 18, y);
  y += 7;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...INK);

  const summary = String(profile.executiveSummary || '').trim();
  if (summary) {
    y = wrap(doc, summary, 18, y, pageW - 36, 5) + 4;
  }
  const points = bullets.length ? bullets : ['Sin campo “por qué” en las anotaciones del periodo.'];
  points.forEach((b, i) => {
    if (y > pageH - 28) {
      doc.addPage();
      headerBar(doc, pageW);
      y = 22;
    }
    y = wrap(doc, `${i + 1}. ${b}`, 18, y, pageW - 36, 5) + 2;
  });

  if (stats.bySetup.length) {
    y += 6;
    if (y > pageH - 50) {
      doc.addPage();
      headerBar(doc, pageW);
      y = 22;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text('Breakdown por setup', 18, y);
    autoTable(doc, {
      startY: y + 4,
      head: [['Setup', 'Suma PnL %']],
      body: stats.bySetup.slice(0, 8).map(([k, v]) => [k, fmtPct(v)]),
      theme: 'grid',
      headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
      styles: { fontSize: 8, textColor: INK },
    });
    y = doc.lastAutoTable.finalY + 8;
  }

  // ——— Trades ———
  doc.addPage();
  tick();
  headerBar(doc, pageW);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text('Detalle de trades', 18, 22);

  const rows = entries.map((e) => {
    const pct = impliedPnlPct(e);
    const usd = numOrEmpty(e.pnlUsd);
    const oc = outcomeOf(e);
    return [
      e.sessionDate || '—',
      e.symbol || '—',
      e.side || '—',
      e.setup || '—',
      pct == null ? '—' : fmtPct(pct),
      usd == null ? '—' : fmtUsd(usd),
      oc === 'win' ? 'Win' : oc === 'loss' ? 'Loss' : oc === 'be' ? 'BE' : 'Open',
    ];
  });

  autoTable(doc, {
    startY: 28,
    head: [['Fecha', 'Símbolo', 'Side', 'Setup', 'PnL %', 'PnL $', 'Res.']],
    body: rows.length ? rows : [['—', 'Sin trades en el filtro', '', '', '', '', '']],
    theme: 'grid',
    headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, textColor: INK, cellPadding: 2.2 },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  y = (doc.lastAutoTable?.finalY || 40) + 10;
  entries.forEach((e, idx) => {
    tick();
    const why = String(e.why || '').trim();
    if (y > pageH - 40) {
      doc.addPage();
      headerBar(doc, pageW);
      y = 22;
    }
    const pct = impliedPnlPct(e);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(
      `${idx + 1}. ${e.title || e.symbol || 'Trade'}  ·  ${e.symbol || ''}  ${e.side || ''}  ${pct == null ? '' : fmtPct(pct)}`,
      18,
      y
    );
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const conf = (e.confluences || []).join(', ') || 'sin confluencias marcadas';
    y = wrap(doc, `Confluencias: ${conf}`, 18, y, pageW - 36, 4);
    doc.setTextColor(...INK);
    y = wrap(doc, why ? `Por qué: ${why}` : 'Por qué: (sin justificación — no presentable)', 18, y + 1, pageW - 36, 4);
    y += 5;
  });

  // ——— Close ———
  doc.addPage();
  tick();
  headerBar(doc, pageW);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text('Lecciones y cierre', 18, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lessons = String(profile.lessons || '').trim() || 'Sin lecciones clave escritas en este periodo.';
  wrap(doc, lessons, 18, 32, pageW - 36, 5.2);

  doc.setFillColor(245, 247, 250);
  doc.roundedRect(18, pageH - 52, pageW - 36, 28, 2, 2, 'F');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  wrap(
    doc,
    'Disclaimer: este documento es un reporte interno del trader. No constituye consejo financiero, oferta ni recomendación de inversión. Las cifras reflejan únicamente las anotaciones del Notebook de QuantumNeuronalView (paper o live según declare el operador).',
    22,
    pageH - 42,
    pageW - 44,
    4
  );

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    footer(doc, pageW, pageH, i, pages);
  }

  tick();
  doc.save(filename);
  return filename;
}
