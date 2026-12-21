// Import data (design page Settings, section 3): a CSV statement read into
// expenses and income. Reading dates and times is Dreda's
// (core/shared/import/cells.ts). Pure, tested in test/moneyCsvImport.test.ts.

import { detectOrder, parseDateCell, type DateOrder } from '@/src/core/shared/import/cells';

// ---- The file ----

/** Splits CSV text into rows of cells: quoted cells, commas or semicolons, any line ending. */
export function parseCsv(text: string): string[][] {
  const body = text.replace(/^\ufeff/, '');
  const firstLine = body.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && body[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some((x) => x !== ''));
}

export interface CsvFile {
  name: string;
  headers: string[];
  rows: string[][];
}

export function csvFile(name: string, text: string): CsvFile | null {
  const [headers, ...rows] = parseCsv(text);
  if (!headers || rows.length === 0) return null;
  return { name, headers, rows };
}

/** "42 rows, 6 columns" */
export const fileLine = (f: CsvFile) => `${f.rows.length} ${f.rows.length === 1 ? 'row' : 'rows'}, ${f.headers.length} ${f.headers.length === 1 ? 'column' : 'columns'}`;

// ---- Matching columns ----

export type ImportField = 'id' | 'type' | 'date' | 'time' | 'name' | 'out' | 'in' | 'amount' | 'wallet' | 'to' | 'received' | 'fee' | 'category' | 'note' | 'skip';

export const IMPORT_FIELDS: { id: ImportField; label: string }[] = [
  { id: 'id', label: 'ID' },
  { id: 'type', label: 'Type: expense, income, transfer or savings' },
  { id: 'date', label: 'Date and time' },
  { id: 'time', label: 'Time' },
  { id: 'name', label: 'Name' },
  { id: 'out', label: 'Money out' },
  { id: 'in', label: 'Money in' },
  { id: 'amount', label: 'Amount, minus is money out' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'to', label: 'To wallet, for transfers' },
  { id: 'received', label: 'Amount received, for transfers' },
  { id: 'fee', label: 'Fee, for transfers' },
  { id: 'category', label: 'Category' },
  { id: 'note', label: 'Note' },
  { id: 'skip', label: 'Not used' },
];

const GUESSES: [ImportField, RegExp][] = [
  ['id', /^(txn|transaction|trans|ref|reference)?\s*(id|ref|reference|no|number|#)$|^id$/],
  ['type', /^(transaction |entry )?(type|kind)$/],
  ['time', /^time$|^heure$/],
  ['date', /date|^when$|^day$|^jour$/],
  // A transfer's own columns come first: "To wallet" is not the wallet,
  // "Amount received" is not money in, and a fee is not the amount.
  ['to', /^to$|^to (wallet|account)|^destination|^vers$/],
  ['received', /amount received|received amount|montant re[çc]u/],
  ['fee', /fee|charge|frais/],
  ['out', /debit|withdraw|money out|paid out|^out$|spent|expense|sortie/],
  ['in', /credit|deposit|money in|paid in|^in$|received|income|entr[ée]e/],
  ['amount', /amount|montant|value|sum/],
  ['wallet', /account|wallet|compte|portefeuille|^from$/],
  ['category', /categor/],
  ['note', /note|memo|comment/],
  ['name', /detail|description|name|narration|libell|payee|merchant|particulars/],
];

/** "Wallet ID", "To wallet ID", "Category ID": a link to another record, never the wallet or category itself. */
const linkColumn = (text: string) => /\s(id)$/.test(text);

/** Each column's best guess; a field is used by one column at most. A
 *  column ending in ID can only be the row's own ID. */
export function guessFields(headers: string[]): ImportField[] {
  const used = new Set<ImportField>();
  return headers.map((h) => {
    const text = h.trim().toLowerCase();
    const hit = GUESSES.find(([field, re]) => !used.has(field) && (!linkColumn(text) || field === 'id') && re.test(text));
    if (!hit) return 'skip';
    used.add(hit[0]);
    return hit[0];
  });
}

/** What the match step still needs, or null when it is enough. */
export function matchProblem(fields: ImportField[], hasWallet: boolean): string | null {
  const has = (f: ImportField) => fields.includes(f);
  if (!has('date')) return 'Choose the column with the date.';
  if (!has('amount') && !has('out') && !has('in')) return 'Choose the column with the amount, or the money out and money in columns.';
  if (!has('wallet') && !hasWallet) return 'Choose the wallet every row goes into.';
  if ((has('received') || has('fee')) && !has('to')) return 'Choose the To wallet column too, or set the transfer columns to Not used.';
  const twice = fields.filter((f, i) => f !== 'skip' && fields.indexOf(f) !== i);
  if (twice.length) return `Two columns are matched to ${IMPORT_FIELDS.find((x) => x.id === twice[0])!.label}. Keep one.`;
  return null;
}

// ---- Reading rows ----

/** "2 000", "2,000.50", "2.000,50", "-1500", "(1 500)", "XAF 2 000" to a number, or null. */
export function parseAmount(text: string): number | null {
  let t = text.replace(/[\s\u00a0\u202f\u2009']/g, '').replace(/[a-z€$£]+/gi, '');
  if (!t) return null;
  let sign = 1;
  if (/^\(.*\)$/.test(t)) {
    sign = -1;
    t = t.slice(1, -1);
  }
  if (t.startsWith('-')) {
    sign = -sign;
    t = t.slice(1);
  } else if (t.endsWith('-')) {
    sign = -sign;
    t = t.slice(0, -1);
  } else if (t.startsWith('+')) t = t.slice(1);
  const comma = t.lastIndexOf(',');
  const dot = t.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) t = comma > dot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (comma >= 0) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return sign * Number(t);
}

export interface ImportRow {
  /** Line in the file, counting the header as 1. */
  line: number;
  importId: string | null;
  /** yyyy-mm-dd */
  day: string;
  minutes: number | null;
  name: string;
  note: string;
  amount: number;
  direction: 'Inflow' | 'Outflow';
  walletId: string;
  categoryId: string | null;
  /** A category name Dredda does not know: created on the Check step, or left blank. */
  newCategory?: NewCategory | null;
  /** Type Savings with no To wallet: money out of the wallet into savings. */
  savings?: boolean;
  /** The wallet (or To wallet) is frozen: listed with a note, not added until it is unfrozen. */
  frozen?: boolean;
  /** A row with a To wallet: money moved from walletId to another wallet of the user's own. */
  transfer?: ImportTransfer | null;
}

export interface ImportTransfer {
  toWalletId: string;
  /** In the To wallet's currency; differs from amount only when the currencies differ. */
  received: number;
  /** Paid on top by the From wallet, counted as spending. */
  fee: number;
  /** The To wallet's currency, when it is not the From wallet's. */
  toCurrency: string | null;
  /** Type Savings: Dredda's "Wallet to savings". */
  savings?: boolean;
}

export interface NewCategory {
  name: string;
  type: 'Expense' | 'Income' | 'Savings';
}

export const newCategoryKey = (c: NewCategory) => `${c.type}:${c.name.trim().toLowerCase()}`;

export interface RowProblem {
  line: number;
  message: string;
}

export interface ReadContext {
  wallets: { id: string; name: string; currency?: string; frozen?: boolean }[];
  categories: { id: string; name: string; type: string }[];
  /** Rows with no wallet go here. A wallet name Dredda does not know is a problem, never this. */
  fallbackWalletId: string | null;
  today: { y: number; m: number; d: number };
}

const key = (s: string) => s.trim().toLowerCase();

type RowType = 'Expense' | 'Income' | 'Transfer' | 'Savings';
const TYPES: Record<string, RowType> = { expense: 'Expense', expenses: 'Expense', income: 'Income', transfer: 'Transfer', transfers: 'Transfer', savings: 'Savings', saving: 'Savings' };

export function readRows(file: CsvFile, fields: ImportField[], c: ReadContext): { rows: ImportRow[]; problems: RowProblem[]; order: DateOrder; newCategories: NewCategory[] } {
  const col = (f: ImportField) => fields.indexOf(f);
  const at = (r: string[], f: ImportField) => (col(f) >= 0 ? (r[col(f)] ?? '').trim() : '');
  const order = detectOrder(file.rows.map((r) => at(r, 'date'))).order;
  const wallets = new Map(c.wallets.map((w) => [key(w.name), w.id]));
  const currencyOf = (id: string) => c.wallets.find((w) => w.id === id)?.currency ?? null;
  const nameOf = (id: string) => c.wallets.find((w) => w.id === id)?.name ?? 'a wallet';
  const frozen = (id: string) => Boolean(c.wallets.find((w) => w.id === id)?.frozen);
  const rows: ImportRow[] = [];
  const problems: RowProblem[] = [];
  const newCategories = new Map<string, NewCategory>();
  // The brief's transfer: two different wallets, the amount sent and, when
  // the currencies differ, the amount received; nothing converted silently.
  const readTransfer = (r: string[], fromId: string, toName: string): ImportTransfer | string => {
    const toWalletId = wallets.get(key(toName));
    if (!toWalletId) return `There is no wallet called "${toName}".`;
    if (toWalletId === fromId) return 'A transfer needs two different wallets.';
    const sent = Math.abs(parseAmount(at(r, 'out') || at(r, 'in') || at(r, 'amount')) ?? 0);
    const feeText = at(r, 'fee');
    const fee = feeText ? parseAmount(feeText) : 0;
    if (fee === null) return `The fee "${feeText}" cannot be read.`;
    const receivedText = at(r, 'received');
    const received = receivedText ? parseAmount(receivedText) : null;
    if (receivedText && !received) return `The amount received "${receivedText}" cannot be read.`;
    const from = currencyOf(fromId);
    const to = currencyOf(toWalletId);
    const differ = Boolean(from && to && from !== to);
    if (differ && received === null) return `${nameOf(fromId)} is in ${from} and ${nameOf(toWalletId)} in ${to}: give the amount received too.`;
    if (!differ && received !== null && Math.abs(Math.abs(received) - sent) > 0.005) return 'Both wallets are in the same currency, so the amount received must be the amount sent.';
    const r2 = (n: number) => Math.round(Math.abs(n) * 100) / 100;
    return { toWalletId, received: r2(differ ? received! : sent), fee: r2(fee), toCurrency: differ ? to : null };
  };
  file.rows.forEach((r, i) => {
    const line = i + 2;
    const date = parseDateCell(at(r, 'date'), order, c.today);
    if (!date.date) return problems.push({ line, message: at(r, 'date') ? `The date "${at(r, 'date')}" cannot be read.` : 'There is no date.' });
    let minutes = date.minutes;
    if (col('time') >= 0 && at(r, 'time')) {
      const t = parseDateCell(`${date.date} ${at(r, 'time')}`, order, c.today);
      if (t.minutes !== null) minutes = t.minutes;
    }
    let signed: number | null = null;
    const out = at(r, 'out') ? parseAmount(at(r, 'out')) : null;
    const inn = at(r, 'in') ? parseAmount(at(r, 'in')) : null;
    if (out) signed = -Math.abs(out);
    else if (inn) signed = Math.abs(inn);
    else if (at(r, 'amount')) signed = parseAmount(at(r, 'amount'));
    const amountText = at(r, 'out') || at(r, 'in') || at(r, 'amount');
    if (signed === null || signed === 0) return problems.push({ line, message: amountText && signed === null ? `The amount "${amountText}" cannot be read.` : 'There is no amount.' });
    // A Type column sets the direction; the sign counts only without one.
    const typeText = at(r, 'type');
    const type: RowType | null = typeText ? (TYPES[key(typeText)] ?? null) : null;
    if (typeText && !type) return problems.push({ line, message: `The type "${typeText}" is not Expense, Income, Transfer or Savings.` });
    // A wallet the file names must be one Dredda knows; only a row with no
    // wallet goes into the wallet chosen for them.
    const walletName = at(r, 'wallet');
    const walletId = walletName ? wallets.get(key(walletName)) : c.fallbackWalletId;
    if (!walletId) return problems.push({ line, message: walletName ? `There is no wallet called "${walletName}".` : 'There is no wallet.' });
    const toName = type === 'Expense' || type === 'Income' ? '' : at(r, 'to');
    if (type === 'Transfer' && !toName) return problems.push({ line, message: 'A transfer needs a To wallet.' });
    if (toName) {
      const moved = readTransfer(r, walletId, toName);
      if (typeof moved === 'string') return problems.push({ line, message: moved });
      if (type === 'Savings') moved.savings = true;
      return rows.push({
        line,
        importId: at(r, 'id') || null,
        day: date.date,
        minutes,
        name: at(r, 'name') || at(r, 'note') || `Moved to ${nameOf(moved.toWalletId)}`,
        note: at(r, 'note'),
        amount: Math.round(Math.abs(signed) * 100) / 100,
        direction: 'Outflow',
        walletId,
        categoryId: null,
        transfer: moved,
        ...(frozen(walletId) || frozen(moved.toWalletId) ? { frozen: true } : {}),
      });
    }
    const direction = type ? (type === 'Income' ? 'Inflow' : 'Outflow') : signed < 0 ? 'Outflow' : 'Inflow';
    const catType: NewCategory['type'] = type === 'Savings' ? 'Savings' : direction === 'Outflow' ? 'Expense' : 'Income';
    const catName = at(r, 'category');
    const category = catName ? c.categories.find((x) => key(x.name) === key(catName) && x.type === catType) : undefined;
    let newCategory: NewCategory | null = null;
    if (catName && !category) {
      newCategory = { name: catName, type: catType };
      if (!newCategories.has(newCategoryKey(newCategory))) newCategories.set(newCategoryKey(newCategory), newCategory);
    }
    rows.push({
      line,
      importId: at(r, 'id') || null,
      day: date.date,
      minutes,
      name: at(r, 'name') || at(r, 'note') || (direction === 'Outflow' ? 'Money out' : 'Money in'),
      note: at(r, 'note'),
      amount: Math.round(Math.abs(signed) * 100) / 100,
      direction,
      walletId,
      categoryId: category?.id ?? null,
      ...(newCategory ? { newCategory } : {}),
      ...(type === 'Savings' ? { savings: true } : {}),
      ...(frozen(walletId) ? { frozen: true } : {}),
    });
  });
  return { rows, problems, order, newCategories: [...newCategories.values()] };
}

// ---- Checking against what is already in Dredda ----

export interface ExistingEntry {
  importId: string | null;
  /** The record's own ID: what Export data writes in the ID column. */
  docId?: string;
  day: string;
  amount: number;
  accountId: string;
  /** A transfer, its From wallet in accountId: only a transfer row can repeat it. */
  transfer?: boolean;
}

export interface CheckedRows {
  fresh: ImportRow[];
  /** Same ID as one already in Dredda (or earlier in the file): skipped. */
  already: ImportRow[];
  /** Same day, amount and wallet as one already in Dredda: skipped unless added. */
  repeats: ImportRow[];
  /** Into or out of a frozen wallet: listed with a note, added once it is unfrozen. */
  frozen: ImportRow[];
}

const same = (r: ImportRow, e: ExistingEntry) => e.day === r.day && e.accountId === r.walletId && Boolean(e.transfer) === Boolean(r.transfer) && Math.abs(e.amount - r.amount) < 0.005;

export function checkRows(rows: ImportRow[], existing: ExistingEntry[]): CheckedRows {
  const ids = new Set(existing.flatMap((e) => [e.importId, e.docId]).filter(Boolean));
  const out: CheckedRows = { fresh: [], already: [], repeats: [], frozen: [] };
  // Each entry already in Dredda explains one row at most.
  const left = [...existing];
  for (const r of rows) {
    if (r.importId && ids.has(r.importId)) {
      out.already.push(r);
      continue;
    }
    if (r.importId) ids.add(r.importId);
    if (r.frozen) {
      out.frozen.push(r);
      continue;
    }
    const i = left.findIndex((e) => !e.importId && same(r, e));
    if (i >= 0) {
      left.splice(i, 1);
      out.repeats.push(r);
    } else out.fresh.push(r);
  }
  return out;
}

/** The rows to add: every new one, and the repeats chosen. */
export const rowsToAdd = (c: CheckedRows, added: Set<number>) => [...c.fresh, ...c.repeats.filter((r) => added.has(r.line))].sort((a, b) => a.day.localeCompare(b.day) || (a.minutes ?? 0) - (b.minutes ?? 0));

// ---- Done ----

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dm = (day: string) => {
  const [, m, d] = day.split('-').map(Number);
  return { d, m: MONTHS[m - 1] };
};

/** "from 1 to 14 December", "from 28 November to 3 December", "on 5 December". */
export function spanWords(days: string[]): string {
  if (days.length === 0) return '';
  const sorted = [...days].sort();
  const a = dm(sorted[0]);
  const b = dm(sorted[sorted.length - 1]);
  if (sorted[0] === sorted[sorted.length - 1]) return `on ${a.d} ${a.m}`;
  return a.m === b.m && sorted[0].slice(0, 4) === sorted[sorted.length - 1].slice(0, 4) ? `from ${a.d} to ${b.d} ${b.m}` : `from ${a.d} ${a.m} to ${b.d} ${b.m}`;
}

/** "6 rows were skipped: 3 already in Dredda and 3 repeats." */
export function skippedWords(already: number, repeats: number, problems: number, frozen = 0): string {
  const parts = [already && `${already} already in Dredda`, repeats && `${repeats} ${repeats === 1 ? 'repeat' : 'repeats'}`, problems && `${problems} that could not be read`, frozen && `${frozen} for a frozen wallet`].filter(Boolean) as string[];
  const total = already + repeats + problems + frozen;
  if (total === 0) return 'No rows were skipped.';
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  return `${total} ${total === 1 ? 'row was' : 'rows were'} skipped: ${list}.`;
}

export const IMPORT_TEMPLATE = 'ID,Date,Name,Money out,Money in,Wallet,To wallet,Amount received,Fee,Category,Note\nMP261214.1205,14/12/2026 12:05,Airtime,2000,,MTN Mobile Money,,,,Phone,\nMP261201.0900,01/12/2026 09:00,Salary,,350000,Everyday,,,,Salary,December\nMP261202.1000,02/12/2026 10:00,To MoMo,50000,,Everyday,MTN Mobile Money,,100,,\n';
