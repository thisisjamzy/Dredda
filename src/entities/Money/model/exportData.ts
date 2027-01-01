// Export data (design page Settings, section 4): the tables, and the files
// they are written to. CSV, a zip of CSVs, and an Excel workbook are built
// here with no library (stored zip entries, inline-string sheets). Pure,
// tested in test/moneyExportData.test.ts.

import { DEFAULT_TIME_ZONE } from '@/src/core/viewmodels/transactionTime';
import type { LedgerRow } from './ledger';

export type ExportSet = 'transactions' | 'baskets' | 'wallets' | 'budgets' | 'unaccounted';
export const EXPORT_SETS: { id: ExportSet; label: string }[] = [
  { id: 'transactions', label: 'Transactions' },
  { id: 'baskets', label: 'Baskets and items' },
  { id: 'wallets', label: 'Wallets' },
  { id: 'budgets', label: 'Budgets' },
  { id: 'unaccounted', label: 'Unexplained money' },
];

export type ExportRange = 'all' | 'thisMonth' | 'lastMonth' | 'last12' | 'thisYear' | 'lastYear';
export const EXPORT_RANGES: { value: ExportRange; label: string }[] = [
  { value: 'all', label: 'All time' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'last12', label: 'The last 12 months' },
  { value: 'thisYear', label: 'This year' },
  { value: 'lastYear', label: 'Last year' },
];

export type ExportFormat = 'csv' | 'excel' | 'pdf';

/** The days a range covers, start of the first to the end of the last; null is all time. */
export function rangeWindow(range: ExportRange, now: Date): { from: Date; to: Date } | null {
  const y = now.getFullYear();
  const m = now.getMonth();
  const end = (yy: number, mm: number) => new Date(yy, mm + 1, 0, 23, 59, 59, 999);
  switch (range) {
    case 'all':
      return null;
    case 'thisMonth':
      return { from: new Date(y, m, 1), to: end(y, m) };
    case 'lastMonth':
      return { from: new Date(y, m - 1, 1), to: end(y, m - 1) };
    case 'last12':
      return { from: new Date(y, m - 11, 1), to: end(y, m) };
    case 'thisYear':
      return { from: new Date(y, 0, 1), to: end(y, 11) };
    case 'lastYear':
      return { from: new Date(y - 1, 0, 1), to: end(y - 1, 11) };
  }
}

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** The months a range covers, oldest first: all time starts at the first record, up to this month. At most 36. */
export function monthsIn(range: ExportRange, now: Date, first: Date | null): string[] {
  const w = rangeWindow(range, now);
  const from = w ? w.from : first;
  if (!from) return [];
  const to = w ? (w.to < now ? w.to : now) : now;
  const out: string[] = [];
  for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d <= to && out.length < 36; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) out.push(key(d));
  return range === 'all' ? out.slice(-36) : out;
}

// ---- Tables ----

export type Cell = string | number;
export interface Table {
  /** File and sheet name: "transactions". */
  name: string;
  title: string;
  headers: string[];
  rows: Cell[][];
}

const pad = (n: number) => String(n).padStart(2, '0');
/** "14/12/2026 12:05" in the Settings time zone, which is how Import data reads it back. */
export function stamp(d: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${pad(+p.day)}/${pad(+p.month)}/${p.year} ${pad(+p.hour % 24)}:${pad(+p.minute)}`;
}
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Expenses and income, newest first, with the columns Import data matches by itself. */
export function transactionsTable(rows: LedgerRow[], timeZone: string = DEFAULT_TIME_ZONE): Table {
  return {
    name: 'transactions',
    title: 'Transactions',
    headers: ['ID', 'Date', 'Name', 'Money out', 'Money in', 'Wallet', 'Category', 'Basket', 'Note', 'Charge'],
    rows: rows
      .filter((r) => r.record === 'transaction')
      .map((r) => [r.id, stamp(r.date, timeZone), r.title, r.amount < 0 ? r2(-r.amount) : '', r.amount > 0 ? r2(r.amount) : '', r.wallet, r.category, r.basket, r.note, r.charge ? r2(r.charge) : '']),
  };
}

/** Moves between wallets and into savings. */
export function transfersTable(rows: LedgerRow[], timeZone: string = DEFAULT_TIME_ZONE): Table {
  return {
    name: 'transfers',
    title: 'Transfers',
    headers: ['ID', 'Date', 'Name', 'Amount', 'From', 'To', 'Charge', 'Note'],
    rows: rows.filter((r) => r.record === 'transfer').map((r) => [r.id, stamp(r.date, timeZone), r.title, r2(Math.abs(r.amount)), r.wallet, r.toWallet, r.charge ? r2(r.charge) : '', r.note]),
  };
}

export interface ExportBasket {
  name: string;
  type: string;
  repeats: string;
  archived: boolean;
  items: { name: string; amount: number; category: string; done: boolean }[];
}

export function basketsTable(baskets: ExportBasket[]): Table {
  const rows: Cell[][] = [];
  for (const b of baskets) {
    if (b.items.length === 0) rows.push([b.name, b.type, b.repeats, b.archived ? 'Yes' : 'No', '', '', '', '']);
    for (const i of b.items) rows.push([b.name, b.type, b.repeats, b.archived ? 'Yes' : 'No', i.name, r2(i.amount), i.category, i.done ? 'Yes' : 'No']);
  }
  return { name: 'baskets', title: 'Baskets and items', headers: ['Basket', 'Type', 'Repeats', 'Archived', 'Item', 'Amount', 'Category', 'Done'], rows };
}

export interface ExportWallet {
  name: string;
  type: string;
  currency: string;
  balance: number;
  archived: boolean;
}

export const walletsTable = (wallets: ExportWallet[]): Table => ({
  name: 'wallets',
  title: 'Wallets',
  headers: ['Wallet', 'Type', 'Currency', 'Balance', 'Archived'],
  rows: wallets.map((w) => [w.name, w.type, w.currency, r2(w.balance), w.archived ? 'Yes' : 'No']),
});

export interface ExportBudgetLine {
  month: string;
  basket: string;
  item: string;
  type: string;
  planned: number;
  done: number;
}

export const budgetsTable = (lines: ExportBudgetLine[]): Table => ({
  name: 'budgets',
  title: 'Budgets',
  headers: ['Month', 'Basket', 'Item', 'Type', 'Planned', 'Done', 'Left'],
  rows: lines.map((l) => [l.month, l.basket, l.item, l.type, r2(l.planned), r2(l.done), r2(Math.max(0, l.planned - l.done))]),
});

export interface ExportCheck {
  date: Date;
  wallets: number;
  out: number;
  in: number;
  changes: { wallet: string; change: number }[];
}

export const unaccountedTable = (checks: ExportCheck[], timeZone: string = DEFAULT_TIME_ZONE): Table => ({
  name: 'unaccounted',
  title: 'Unexplained money',
  headers: ['Date', 'Wallets', 'Money out', 'Money in', 'Each wallet'],
  rows: checks.map((c) => [stamp(c.date, timeZone), c.wallets, r2(c.out), r2(c.in), c.changes.map((x) => `${x.wallet} ${x.change > 0 ? '+' : ''}${r2(x.change)}`).join('; ')]),
});

// ---- Files ----

const csvCell = (c: Cell) => {
  const s = String(c);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** With a byte order mark, so Excel reads the accents. */
export const toCsv = (t: Table) => '\ufeff' + [t.headers, ...t.rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

const CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip with every file stored as it is. */
export function zip(files: { name: string; bytes: Uint8Array }[], when: Date = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1);
  const date = ((Math.max(1980, when.getFullYear()) - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.bytes);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(6, 0x0800, true);
    head.setUint16(10, time, true);
    head.setUint16(12, date, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, f.bytes.length, true);
    head.setUint32(22, f.bytes.length, true);
    head.setUint16(26, name.length, true);
    parts.push(new Uint8Array(head.buffer), name, f.bytes);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, f.bytes.length, true);
    dir.setUint32(24, f.bytes.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + f.bytes.length;
  }
  const dirSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, dirSize, true);
  end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const colName = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : colName(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));

function sheetXml(t: Table): string {
  const row = (cells: Cell[], r: number, bold: boolean) =>
    `<row r="${r}">${cells
      .map((c, i) => {
        const ref = `${colName(i)}${r}`;
        if (typeof c === 'number') return `<c r="${ref}"><v>${c}</v></c>`;
        if (c === '') return '';
        return `<c r="${ref}" t="inlineStr"${bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xml(c)}</t></is></c>`;
      })
      .join('')}</row>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${[row(t.headers, 1, true), ...t.rows.map((r, i) => row(r, i + 2, false))].join('')}</sheetData></worksheet>`;
}

/** An Excel workbook, one sheet a table. */
export function xlsx(tables: Table[]): Uint8Array {
  const enc = new TextEncoder();
  const f = (name: string, text: string) => ({ name, bytes: enc.encode(text) });
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    f('[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tables.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    f('_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    f('xl/workbook.xml', `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${tables.map((t, i) => `<sheet name="${xml(t.title.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    f('xl/_rels/workbook.xml.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${tables.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tables.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    f('xl/styles.xml', `${head}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`),
    ...tables.map((t, i) => f(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(t))),
  ]);
}

/** "dredda-export-16-12-2026" */
export const exportName = (d: Date) => `dredda-export-${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;

/** "84 KB" */
export const sizeWords = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
