// A report (report.ts) as an A4 PDF with pdf-lib: the investment's name at
// the top, real selectable text, and "Tracked with Dredda" with the mark in
// the footer of every page only.

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Report } from './report';

const W = 595.28;
const H = 841.89;
const M = 48;
const INK = rgb(0, 0, 0);
const MUTED = rgb(0.42, 0.44, 0.46);
const RULE = rgb(0.85, 0.86, 0.86);
const RED = rgb(233 / 255, 4 / 255, 30 / 255);
const PALE = rgb(243 / 255, 134 / 255, 143 / 255);
const GREY = rgb(205 / 255, 210 / 255, 208 / 255);
const MARK_LEFT = 'M26.667 10.667C11.939 10.667 0 22.606 0 37.334C0 52.061 11.939 64 26.667 64L26.667 10.667Z';
const MARK_RIGHT = 'M30.933 0C45.661 0 57.6 11.939 57.6 26.667C57.6 41.394 45.661 53.333 30.933 53.333L30.933 0Z';

/** Standard PDF fonts can't write a thin space or curly quotes. */
const plain = (t: string) => t.replace(/[\u202f\u00a0\u2009]/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\u2063/g, '');

type Fonts = { regular: PDFFont; bold: PDFFont };

function text(page: PDFPage, t: string, x: number, y: number, size: number, font: PDFFont, color = INK, maxWidth?: number) {
  let s = plain(t);
  if (maxWidth) while (s.length > 1 && font.widthOfTextAtSize(s, size) > maxWidth) s = `${s.slice(0, -4)}...`;
  page.drawText(s, { x, y, size, font, color });
}

function right(page: PDFPage, t: string, x: number, y: number, size: number, font: PDFFont, color = INK) {
  const s = plain(t);
  page.drawText(s, { x: x - font.widthOfTextAtSize(s, size), y, size, font, color });
}

function footer(page: PDFPage, f: Fonts, r: Report, n: number, of: number) {
  page.drawLine({ start: { x: M, y: 44 }, end: { x: W - M, y: 44 }, thickness: 0.6, color: RULE });
  const scale = 10 / 64;
  page.drawSvgPath(MARK_LEFT, { x: M, y: 34, scale, color: INK });
  page.drawSvgPath(MARK_RIGHT, { x: M, y: 34, scale, color: RED });
  text(page, r.footer, M + 14, 26, 8, f.regular, MUTED);
  right(page, `Page ${n} of ${of}`, W - M, 26, 8, f.regular, MUTED);
}

function head(page: PDFPage, f: Fonts, r: Report): number {
  let y = H - M - 10;
  text(page, r.label, M, y, 10, f.bold, RED);
  right(page, r.period, W - M, y, 10, f.bold);
  y -= 26;
  text(page, r.title, M, y, 22, f.bold, INK, W - 2 * M - 170);
  right(page, r.madeOn, W - M, y + 8, 8, f.regular, MUTED);
  y -= 20;
  if (r.byline) {
    text(page, r.byline, M, y, 10, f.regular, MUTED);
    y -= 16;
  }
  page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.4, color: INK });
  return y - 28;
}

export async function reportPdf(r: Report): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(plain(`${r.title}, ${r.label.toLowerCase()}`));
  pdf.setProducer('Dredda');
  const f: Fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  const pages: PDFPage[] = [];
  const newPage = () => {
    const p = pdf.addPage([W, H]);
    pages.push(p);
    return p;
  };
  let page = newPage();
  let y = head(page, f, r);

  // The four figures.
  const colW = (W - 2 * M) / 4;
  r.figures.forEach((fig, i) => {
    const x = M + i * colW;
    text(page, fig.label, x, y, 9, f.regular, MUTED, colW - 8);
    text(page, fig.value, x, y - 20, 16, f.bold, INK, colW - 8);
    text(page, fig.note, x, y - 34, 8, f.regular, MUTED, colW - 8);
  });
  y -= 64;

  // Bars: due as an outline, what was paid filled.
  if (r.bars.length) {
    text(page, r.barsTitle, M, y, 11, f.bold);
    y -= 14;
    const chartH = 110;
    const top = Math.max(1, ...r.bars.map((b) => b.due));
    const slot = (W - 2 * M) / r.bars.length;
    const bw = Math.min(36, slot * 0.6);
    const base = y - chartH;
    r.bars.forEach((b, i) => {
      const x = M + i * slot + (slot - bw) / 2;
      const dh = (b.due / top) * chartH;
      const ph = (b.paid / top) * chartH;
      page.drawRectangle({ x, y: base, width: bw, height: dh, borderColor: MUTED, borderWidth: 0.6, borderDashArray: [2, 2] });
      const bh = (b.before / top) * chartH;
      if (ph > 0) page.drawRectangle({ x, y: base, width: bw, height: ph, color: PALE });
      // Paid before Dredda at the bottom, in grey.
      if (bh > 0) page.drawRectangle({ x, y: base, width: bw, height: bh, color: GREY });
      const lab = plain(b.label);
      text(page, lab, x + bw / 2 - f.regular.widthOfTextAtSize(lab, 8) / 2, base - 12, 8, f.regular, MUTED);
      if (b.missed) {
        const m = `${b.missed} missed`;
        text(page, m, x + bw / 2 - f.bold.widthOfTextAtSize(m, 7) / 2, base + dh + 4, 7, f.bold);
      }
    });
    const keys: [string, ReturnType<typeof rgb> | null][] = [['Paid in Dredda', PALE], ['Paid before Dredda', GREY], ['Due', null]];
    let kx = M;
    for (const [label, color] of keys) {
      if (color) page.drawRectangle({ x: kx, y: base - 30, width: 8, height: 8, color });
      else page.drawRectangle({ x: kx, y: base - 30, width: 8, height: 8, borderColor: MUTED, borderWidth: 0.6, borderDashArray: [2, 2] });
      text(page, label, kx + 12, base - 29, 8, f.regular, MUTED);
      kx += 24 + f.regular.widthOfTextAtSize(label, 8) + 12;
    }
    y = base - 52;
  }

  const ensure = (need: number) => {
    if (y - need >= 64) return;
    page = newPage();
    y = H - M - 10;
  };

  // A statement's month by month table.
  if (r.months.length) {
    ensure(40);
    text(page, 'Month by month', M, y, 11, f.bold);
    y -= 18;
    const cols = [M, W - M - 240, W - M - 120, W - M];
    text(page, 'Month', cols[0], y, 8, f.bold, MUTED);
    right(page, 'Due', cols[1], y, 8, f.bold, MUTED);
    right(page, 'Paid', cols[2], y, 8, f.bold, MUTED);
    right(page, 'Missed', cols[3], y, 8, f.bold, MUTED);
    y -= 6;
    for (const m of r.months) {
      ensure(20);
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: RULE });
      y -= 14;
      text(page, m.label, cols[0], y, 9, f.regular);
      right(page, m.due, cols[1], y, 9, f.regular);
      right(page, m.paid, cols[2], y, 9, f.bold);
      right(page, m.missed, cols[3], y, 9, f.regular);
      y -= 6;
    }
    y -= 22;
  }

  if (r.gaps.length) {
    ensure(40);
    text(page, 'Gaps and earlier payments', M, y, 11, f.bold);
    y -= 18;
    for (const g of r.gaps) {
      ensure(18);
      text(page, g.title, M, y, 9, f.bold);
      text(page, `${g.dates}${g.note ? `, ${g.note}` : ''}`, M + 110, y, 9, f.regular, MUTED, W - 2 * M - 110);
      y -= 16;
    }
    y -= 14;
  }

  // Every day, carried over as many pages as it needs.
  ensure(40);
  text(page, r.rowsTitle, M, y, 11, f.bold);
  y -= 18;
  const headRow = () => {
    text(page, 'Day', M, y, 8, f.bold, MUTED);
    text(page, 'What happened', M + 130, y, 8, f.bold, MUTED);
    right(page, 'Amount', W - M, y, 8, f.bold, MUTED);
    y -= 6;
  };
  headRow();
  for (const row of r.rows) {
    if (y - 20 < 64) {
      page = newPage();
      y = H - M - 10;
      headRow();
    }
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: RULE });
    y -= 13;
    const color = row.tone === 'open' ? MUTED : INK;
    text(page, row.date, M, y, 9, f.regular, color);
    text(page, row.what, M + 130, y, 9, row.tone === 'missed' ? f.bold : f.regular, color, W - 2 * M - 230);
    right(page, row.amount, W - M, y, 9, row.tone === 'paid' ? f.bold : f.regular, color);
    y -= 5;
  }

  pages.forEach((p, i) => footer(p, f, r, i + 1, pages.length));
  return pdf.save();
}
