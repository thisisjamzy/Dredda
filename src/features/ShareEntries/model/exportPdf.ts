// Export data as a PDF: one sheet a part, the same sheets Share makes
// (transactions for a period, a month's budget), merged into one file.

import { PDFDocument } from 'pdf-lib';
import { monthTotals } from '@/src/core/shared/budget/monthTotals';
import { amount, type ExportResult, type ExportSet, type Table } from '@/src/entities/Money';
import { dayMonthYear } from '@/src/shared/lib/dates';
import { sheetPdf } from './pdf';
import { budgetSheet, periodSheet, type BudgetSection, type BudgetSheet, type Sheet } from './sheet';

const money = (c: string | number) => (typeof c === 'number' ? amount(c) : c);

/** A table as a sheet of three-value rows: the first column names the row. */
function tableSheet(t: Table, columns: [number, number, number], owner: string, now: Date, group?: number): BudgetSheet {
  const head = t.headers;
  const sections: BudgetSection[] = [];
  const groups = new Map<string, BudgetSection['rows']>();
  for (const r of t.rows) {
    const g = group === undefined ? '' : String(r[group]);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push({ name: String(r[group === undefined ? 0 : 4] || r[0]), values: columns.map((i) => money(r[i] ?? '')) as [string, string, string], item: group !== undefined });
  }
  for (const [title, rows] of groups) sections.push({ title: title || t.title, columns: columns.map((i) => head[i]) as [string, string, string], rows, total: ['', '', ''], totalLabel: `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}` });
  return { kind: 'budget', title: t.title, subtitle: `${owner ? `${owner}, ` : ''}${dayMonthYear(now)}`, figures: [], sections, unplanned: null, footer: 'All amounts are in FCFA. Made with Dredda.' };
}

export async function exportPdf(sets: ExportSet[], data: ExportResult, period: string, owner: string, now: Date, walletName: (id: string | null) => string): Promise<Uint8Array> {
  const sheets: Sheet[] = [];
  const table = (name: string) => data.tables.find((t) => t.name === name);
  for (const s of sets) {
    if (s === 'transactions') sheets.push(periodSheet(data.ledger, period, null, owner, { basket: true, wallet: true, time: true, notes: true }));
    if (s === 'budgets')
      for (const { month, budget } of data.budgets) sheets.push(budgetSheet({ month, budget, totals: monthTotals(budget, now), walletName }, owner, now, { income: true, expenses: true, items: true, savings: true, unplanned: true, wallet: false }));
    if (s === 'baskets' && table('baskets')) sheets.push(tableSheet(table('baskets')!, [6, 7, 5], owner, now, 0));
    if (s === 'wallets' && table('wallets')) sheets.push(tableSheet(table('wallets')!, [1, 2, 3], owner, now));
    if (s === 'unaccounted' && table('unaccounted')) sheets.push(tableSheet(table('unaccounted')!, [1, 2, 3], owner, now));
  }
  const out = await PDFDocument.create();
  out.setTitle('Dredda export');
  out.setProducer('Dredda');
  for (const sheet of sheets) {
    const part = await PDFDocument.load(await sheetPdf(sheet));
    for (const page of await out.copyPages(part, part.getPageIndices())) out.addPage(page);
  }
  return out.save();
}
