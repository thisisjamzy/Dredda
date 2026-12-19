// What a printed or shared page says: a list of transactions (some chosen,
// or a period) or one transaction's receipt. The on-screen preview, the
// print and the PDF all draw from this. Pure; tested in
// test/shareSheet.test.ts.

import { amount, basketLabel, categoryLabel, ledgerTotals, listedAmount, signed, type LedgerRow } from '@/src/entities/Money';
import { clockTime, dayMonthYear, shortMonth } from '@/src/shared/lib/dates';

export interface ListOptions {
  basket: boolean;
  wallet: boolean;
  time: boolean;
  notes: boolean;
}

export interface SheetLine {
  date: string;
  name: string;
  basket: string;
  wallet: string;
  time: string;
  note: string;
  amount: string;
}

export interface ListSheet {
  kind: 'list';
  title: string;
  subtitle: string;
  /** A period shows money in, out and moved; chosen rows show a total. */
  figures: { label: string; value: string }[];
  lines: SheetLine[];
  total: string | null;
  options: ListOptions;
}

export interface ReceiptSheet {
  kind: 'receipt';
  title: string;
  amount: string;
  fields: { label: string; value: string }[];
  footer: string;
}

export type Sheet = ListSheet | ReceiptSheet;

const day = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

function lines(rows: LedgerRow[]): SheetLine[] {
  return rows.map((r) => ({
    date: day(r.date),
    name: r.title,
    basket: basketLabel(r),
    wallet: r.kind === 'transfer' ? categoryLabel(r) : r.wallet,
    time: clockTime(r.date),
    note: r.note,
    amount: r.kind === 'income' ? signed(r.amount) : amount(listedAmount(r)),
  }));
}

/** Some chosen rows: "3 transactions", with a total of what they come to. */
export function chosenSheet(rows: LedgerRow[], owner: string, now: Date, options: ListOptions): ListSheet {
  const t = ledgerTotals(rows);
  const net = t.moneyIn - t.moneyOut;
  return {
    kind: 'list',
    title: rows.length === 1 ? '1 transaction' : `${rows.length} transactions`,
    subtitle: `${owner ? `${owner}, ` : ''}chosen on ${dayMonthYear(now)}`,
    figures: [],
    lines: lines(rows),
    // Money out only reads as a plain total; a mix reads signed.
    total: t.moneyIn === 0 ? amount(t.moneyOut + t.moved) : signed(net),
    options,
  };
}

/** A period's rows: "Transactions, 1 to 15 Dec 2026", with money in, out and moved. */
export function periodSheet(rows: LedgerRow[], period: string, walletName: string | null, owner: string, options: ListOptions): ListSheet {
  const t = ledgerTotals(rows);
  return {
    kind: 'list',
    title: `Transactions, ${period}`,
    subtitle: [owner, walletName ?? 'all wallets'].filter(Boolean).join(', '),
    figures: [
      { label: 'Money in', value: amount(t.moneyIn) },
      { label: 'Money out', value: amount(t.moneyOut) },
      { label: 'Moved', value: amount(t.moved) },
    ],
    lines: lines(rows),
    total: null,
    options,
  };
}

export interface ReceiptOptions {
  wallet: boolean;
  notes: boolean;
  budget: boolean;
}

const RECEIPT_TITLE = { expense: 'Expense receipt', income: 'Income receipt', savings: 'Savings receipt', transfer: 'Transfer receipt' } as const;

/** One transaction as a receipt. */
export function receiptSheet(row: LedgerRow, owner: string, options: ReceiptOptions): ReceiptSheet {
  const fields: { label: string; value: string }[] = [];
  if (row.kind === 'transfer') {
    fields.push({ label: 'From', value: row.wallet }, { label: 'To', value: row.toWallet });
    if (row.charge > 0) fields.push({ label: 'Charge', value: amount(row.charge) });
  } else {
    fields.push({ label: 'Item', value: row.title });
    if (row.bucketId) fields.push({ label: 'Basket', value: row.basket });
    if (row.category) fields.push({ label: 'Category', value: row.category });
    if (options.wallet) fields.push({ label: 'Wallet', value: row.wallet });
  }
  fields.push(
    { label: 'Date', value: `${row.date.toLocaleString('en-GB', { weekday: 'short' })} ${dayMonthYear(row.date)}` },
    { label: 'Time', value: clockTime(row.date) },
  );
  if (options.notes && row.note) fields.push({ label: 'Note', value: row.note });
  if (options.budget && row.plan) fields.push({ label: 'In the budget', value: row.plan === 'Planned' ? 'Yes' : 'No' });
  return {
    kind: 'receipt',
    title: RECEIPT_TITLE[row.kind],
    amount: `${amount(listedAmount(row))} FCFA`,
    fields,
    footer: `Recorded in Dredda${owner ? ` by ${owner}` : ''}`,
  };
}

/** A file name such as "dredda-transactions-1-to-15-dec-2026.pdf". */
export function fileName(sheet: Sheet): string {
  const base = sheet.kind === 'receipt' ? `${sheet.title} ${sheet.amount}` : sheet.title;
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `dredda-${slug}.pdf`;
}
