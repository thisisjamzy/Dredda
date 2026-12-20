// A sheet (sheet.ts) as an A4 PDF with pdf-lib: real, selectable text,
// the Dredda mark at the top, never a picture of the screen. Long lists
// carry on over more pages, each with its page number.

import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import type { BudgetSheet, ListSheet, ReceiptSheet, Sheet } from './sheet';

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const INK = rgb(0, 0, 0);
const MUTED = rgb(0.42, 0.44, 0.46);
const RULE = rgb(0.85, 0.86, 0.86);
const RED = rgb(233 / 255, 4 / 255, 30 / 255);

// The mark's two halves (public/brand/dredda-mark-colour.svg), 57.6 by 64.
const MARK_LEFT = 'M26.667 10.667C11.939 10.667 0 22.606 0 37.334C0 52.061 11.939 64 26.667 64L26.667 10.667Z';
const MARK_RIGHT = 'M30.933 0C45.661 0 57.6 11.939 57.6 26.667C57.6 41.394 45.661 53.333 30.933 53.333L30.933 0Z';

/** Standard PDF fonts can't write a thin space or curly quotes. */
const plain = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

function fit(text: string, font: PDFFont, size: number, width: number): string {
  let t = plain(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > width) t = t.slice(0, -1);
  return `${t}...`;
}

function drawHeader(page: PDFPage, fonts: Fonts): number {
  const top = A4.height - MARGIN;
  const scale = 18 / 64;
  page.drawSvgPath(MARK_LEFT, { x: MARGIN, y: top, scale, color: INK });
  page.drawSvgPath(MARK_RIGHT, { x: MARGIN, y: top, scale, color: RED });
  page.drawText('Dredda', { x: MARGIN + 22, y: top - 15, size: 15, font: fonts.bold, color: INK });
  return top - 48;
}

function drawRule(page: PDFPage, y: number) {
  page.drawLine({ start: { x: MARGIN, y }, end: { x: A4.width - MARGIN, y }, thickness: 0.6, color: RULE });
}

function right(page: PDFPage, text: string, x: number, y: number, size: number, font: PDFFont, color = INK) {
  const t = plain(text);
  page.drawText(t, { x: x - font.widthOfTextAtSize(t, size), y, size, font, color });
}

function drawList(pdf: PDFDocument, sheet: ListSheet, fonts: Fonts) {
  const width = A4.width - 2 * MARGIN;
  const { options } = sheet;
  // Columns: date, name, then what is switched on, then the amount.
  const cols: { key: 'date' | 'name' | 'basket' | 'wallet' | 'time' | 'note'; w: number }[] = [
    { key: 'date', w: 48 },
    ...(options.time ? [{ key: 'time' as const, w: 36 }] : []),
    { key: 'name', w: 0 },
    ...(options.basket ? [{ key: 'basket' as const, w: 92 }] : []),
    ...(options.wallet ? [{ key: 'wallet' as const, w: 96 }] : []),
    ...(options.notes ? [{ key: 'note' as const, w: 110 }] : []),
  ];
  const amountW = 70;
  const fixed = cols.reduce((s, c) => s + c.w, 0);
  const nameW = Math.max(80, width - amountW - fixed);
  const pages: PDFPage[] = [];
  let page = pdf.addPage([A4.width, A4.height]);
  pages.push(page);
  let y = drawHeader(page, fonts);
  page.drawText(fit(sheet.title, fonts.bold, 16, width), { x: MARGIN, y, size: 16, font: fonts.bold, color: INK });
  y -= 18;
  page.drawText(fit(sheet.subtitle, fonts.regular, 9, width), { x: MARGIN, y, size: 9, font: fonts.regular, color: MUTED });
  y -= 28;
  if (sheet.figures.length) {
    sheet.figures.forEach((f, i) => {
      const x = MARGIN + i * 120;
      page.drawText(f.label, { x, y, size: 8, font: fonts.regular, color: MUTED });
      page.drawText(plain(f.value), { x, y: y - 14, size: 12, font: fonts.bold, color: INK });
    });
    y -= 32;
  }
  drawRule(page, y);
  y -= 16;

  for (const line of sheet.lines) {
    if (y < MARGIN + 40) {
      page = pdf.addPage([A4.width, A4.height]);
      pages.push(page);
      y = A4.height - MARGIN;
      page.drawText(fit(`${sheet.title}, continued`, fonts.bold, 10, width), { x: MARGIN, y, size: 10, font: fonts.bold, color: INK });
      y -= 22;
    }
    let x = MARGIN;
    for (const c of cols) {
      const w = c.key === 'name' ? nameW : c.w;
      const font = c.key === 'name' ? fonts.bold : fonts.regular;
      const color = c.key === 'name' ? INK : MUTED;
      page.drawText(fit(line[c.key], font, 9, w - 6), { x, y, size: 9, font, color });
      x += w;
    }
    right(page, line.amount, A4.width - MARGIN, y, 9, fonts.bold);
    y -= 18;
  }
  drawRule(page, y + 6);
  if (sheet.total) {
    y -= 14;
    page.drawText('Total', { x: MARGIN, y, size: 10, font: fonts.bold, color: INK });
    right(page, sheet.total, A4.width - MARGIN, y, 10, fonts.bold);
  }
  if (pages.length > 1) {
    pages.forEach((p, i) => right(p, `Page ${i + 1} of ${pages.length}`, A4.width - MARGIN, MARGIN / 2, 8, fonts.regular, MUTED));
  }
}

function drawBudget(pdf: PDFDocument, sheet: BudgetSheet, fonts: Fonts) {
  const width = A4.width - 2 * MARGIN;
  const end = A4.width - MARGIN;
  const ends = [end - 150, end - 72, end];
  const pages: PDFPage[] = [];
  let page = pdf.addPage([A4.width, A4.height]);
  pages.push(page);
  let y = drawHeader(page, fonts);
  right(page, sheet.subtitle, end, A4.height - MARGIN - 14, 9, fonts.regular, MUTED);
  page.drawText(fit(sheet.title, fonts.bold, 18, width), { x: MARGIN, y, size: 18, font: fonts.bold, color: INK });
  if (sheet.lead) {
    y -= 16;
    page.drawText(fit(sheet.lead, fonts.regular, 10, width), { x: MARGIN, y, size: 10, font: fonts.regular, color: MUTED });
  }
  y -= 30;
  sheet.figures.forEach((f, i) => {
    const x = MARGIN + i * (width / sheet.figures.length);
    page.drawText(f.label, { x, y, size: 8, font: fonts.regular, color: MUTED });
    page.drawText(plain(f.value), { x, y: y - 15, size: 13, font: fonts.bold, color: INK });
  });
  y -= 46;
  // Starts a new page when fewer than `rows` more lines fit.
  const room = (rows: number) => {
    if (y - rows * 16 >= MARGIN + 16) return;
    page = pdf.addPage([A4.width, A4.height]);
    pages.push(page);
    y = A4.height - MARGIN;
    page.drawText(fit(`${sheet.title}, continued`, fonts.bold, 10, width), { x: MARGIN, y, size: 10, font: fonts.bold, color: INK });
    y -= 26;
  };
  for (const s of sheet.sections) {
    room(3);
    page.drawText(s.title, { x: MARGIN, y, size: 11, font: fonts.bold, color: INK });
    s.columns.forEach((c, i) => right(page, c, ends[i], y, 8, fonts.regular, MUTED));
    drawRule(page, y - 6);
    y -= 20;
    for (const r of s.rows) {
      room(1);
      const x = MARGIN + (r.item ? 12 : 0);
      const color = r.item ? MUTED : INK;
      page.drawText(fit(r.name, fonts.regular, 9, ends[0] - 60 - x), { x, y, size: 9, font: fonts.regular, color });
      r.values.forEach((v, i) => right(page, v, ends[i], y, 9, fonts.regular, color));
      y -= 16;
    }
    room(1);
    drawRule(page, y + 10);
    y -= 3;
    page.drawText(s.totalLabel ?? 'Total', { x: MARGIN, y, size: 9, font: fonts.bold, color: RED });
    s.total.forEach((v, i) => right(page, v, ends[i], y, 9, fonts.bold, RED));
    y -= 30;
  }
  if (sheet.unplanned !== null) {
    room(1);
    page.drawText('Spent without a plan', { x: MARGIN, y, size: 9, font: fonts.regular, color: INK });
    right(page, sheet.unplanned, end, y, 9, fonts.regular);
  }
  if (sheet.fields?.length) {
    room(2);
    page.drawText('Details', { x: MARGIN, y, size: 11, font: fonts.bold, color: INK });
    drawRule(page, y - 6);
    y -= 20;
    for (const f of sheet.fields) {
      room(1);
      page.drawText(f.label, { x: MARGIN, y, size: 9, font: fonts.regular, color: MUTED });
      right(page, fit(f.value, fonts.regular, 9, width - 110), end, y, 9, fonts.regular);
      y -= 16;
    }
  }
  pages.forEach((p, i) => {
    p.drawText(sheet.footer, { x: MARGIN, y: MARGIN / 2, size: 8, font: fonts.regular, color: MUTED });
    if (pages.length > 1) right(p, `Page ${i + 1} of ${pages.length}`, end, MARGIN / 2, 8, fonts.regular, MUTED);
  });
}

function drawReceipt(pdf: PDFDocument, sheet: ReceiptSheet, fonts: Fonts) {
  const width = 320;
  const left = (A4.width - width) / 2;
  const page = pdf.addPage([A4.width, A4.height]);
  let y = drawHeader(page, fonts);
  page.drawText(sheet.title, { x: left, y, size: 13, font: fonts.bold, color: INK });
  y -= 30;
  page.drawText(plain(sheet.amount), { x: left, y, size: 24, font: fonts.bold, color: INK });
  y -= 18;
  page.drawLine({ start: { x: left, y }, end: { x: left + width, y }, thickness: 0.6, color: RULE });
  y -= 20;
  for (const f of sheet.fields) {
    page.drawText(f.label, { x: left, y, size: 10, font: fonts.regular, color: MUTED });
    right(page, fit(f.value, fonts.regular, 10, width - 110), left + width, y, 10, fonts.regular);
    y -= 20;
  }
  page.drawLine({ start: { x: left, y: y + 6 }, end: { x: left + width, y: y + 6 }, thickness: 0.6, color: RULE });
  page.drawText(plain(sheet.footer), { x: left, y: y - 10, size: 8, font: fonts.regular, color: MUTED });
}

export async function sheetPdf(sheet: Sheet): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(plain(sheet.title));
  pdf.setProducer('Dredda');
  const fonts = { regular: await pdf.embedFont(StandardFonts.Helvetica), bold: await pdf.embedFont(StandardFonts.HelveticaBold) };
  if (sheet.kind === 'list') drawList(pdf, sheet, fonts);
  else if (sheet.kind === 'budget') drawBudget(pdf, sheet, fonts);
  else drawReceipt(pdf, sheet, fonts);
  return pdf.save();
}
