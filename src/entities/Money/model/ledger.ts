// The Transactions page's rows: every transaction and transfer as the
// design lists them (basket item, basket and category, in the budget or
// not, wallet, amount and time), grouped by day, with the figures above the
// list and what deleting some of them would change. Pure; tested in
// test/moneyLedger.test.ts.

import type { UnplannedWhy } from './entry';
import { shortMonth } from './format';
import type { InvestmentPart } from '@/src/core/shared/firestore/types';
import type { EntryKind, RecentRow } from './recent';
import type { DebtPart } from '@/src/core/shared/firestore/types';

export interface LedgerRow extends RecentRow {
  record: 'transaction' | 'transfer';
  /** Every wallet it touches: one, or from and to for a transfer. */
  walletIds: string[];
  bucketId: string | null;
  itemId: string | null;
  categoryId: string | null;
  /** Transfers: "MTN Mobile Money to Everyday". */
  route: string;
  /** What it cost on top, display currency: a move's charge, or a Mobile Money fee. */
  charge: number;
  /** What kind of unplanned spending it was, when it was said. */
  why?: UnplannedWhy | null;
  /** An expense that can still be added to a basket. */
  assignable: boolean;
  /** Money put into an investment, or that came back from one. */
  investment?: { id: string; part: InvestmentPart } | null;
}

export interface LedgerTx {
  id: string;
  type: string;
  direction: 'Inflow' | 'Outflow';
  description: string;
  accountId: string;
  categoryId: string | null;
  amount: number;
  date: Date;
  bucketItem: { bucketId: string; itemId: string } | null;
  /** Debt repayments and balance fixes never go in a basket. */
  fixed?: boolean;
  investment?: { id: string; part: InvestmentPart } | null;
  /** Dredda's own: a not planned expense that was an emergency. */
  emergency?: boolean;
  /** Taken on top of the amount, such as a Mobile Money fee. */
  charges?: number;
  unplannedWhy?: UnplannedWhy | null;
  debtPart?: DebtPart | null;
}

export interface LedgerTransfer {
  id: string;
  description: string;
  notes: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  charges?: number;
  date: Date;
}

export interface LedgerNames {
  wallet: (id: string) => string;
  category: (id: string | null) => string;
  basket: (id: string) => string;
  item: (bucketId: string, itemId: string) => string | null;
  /** Native amount to display currency, by the wallet it moved through, at
   *  the entry's own day and kept rate when it is given (build brief D4). */
  display: (amount: number, walletId: string, at?: { date: Date; rateToBase?: number | null }) => number;
}

/** What an entry of a debt is, in a list. */
export const DEBT_WORD: Record<DebtPart, string> = { borrowed: 'Borrowed', repaid: 'Debt repayment', lent: 'Lent', back: 'Paid back to you' };

function kindOf(t: LedgerTx): EntryKind {
  if (t.type === 'Income') return 'income';
  if (t.type === 'Savings') return 'savings';
  return 'expense';
}

export function ledgerRows(txs: LedgerTx[], transfers: LedgerTransfer[], names: LedgerNames): LedgerRow[] {
  const fromTx = txs.map((t): LedgerRow => {
    const kind = kindOf(t);
    const item = t.bucketItem ? names.item(t.bucketItem.bucketId, t.bucketItem.itemId) : null;
    const category = names.category(t.categoryId);
    // Not on a basket item: what it was (the description), else its category (build brief B2).
    const title = item ?? (t.description.trim() || category || 'Entry');
    const value = names.display(t.amount, t.accountId, t);
    const inflow = t.direction === 'Inflow';
    return {
      id: t.id,
      record: 'transaction',
      kind,
      title,
      note: title === t.description ? '' : t.description,
      basket: t.bucketItem ? names.basket(t.bucketItem.bucketId) : t.debtPart ? DEBT_WORD[t.debtPart] : kind === 'income' ? 'Income' : 'Not in a basket',
      category,
      plan: kind !== 'expense' || t.debtPart === 'lent' ? null : t.bucketItem || t.debtPart ? 'Planned' : 'Unplanned',
      wallet: names.wallet(t.accountId),
      amount: inflow ? value : -value,
      date: t.date,
      href: `/transactions/${t.id}`,
      walletIds: [t.accountId],
      bucketId: t.bucketItem?.bucketId ?? null,
      itemId: t.bucketItem?.itemId ?? null,
      categoryId: t.categoryId,
      route: '',
      toWallet: '',
      inBasket: Boolean(t.bucketItem),
      debt: t.debtPart ?? null,
      emergency: kind === 'expense' && !t.bucketItem && !t.debtPart && Boolean(t.emergency),
      charge: names.display(t.charges ?? 0, t.accountId, t),
      ...(t.unplannedWhy && !t.bucketItem ? { why: t.unplannedWhy } : {}),
      assignable: kind === 'expense' && !t.bucketItem && !t.debtPart && !t.fixed && Boolean(t.categoryId),
      investment: t.investment ?? null,
    };
  });
  const fromTransfers = transfers.map((t): LedgerRow => {
    const to = names.wallet(t.toAccountId);
    const from = names.wallet(t.fromAccountId);
    return {
      id: t.id,
      record: 'transfer',
      kind: 'transfer',
      title: `Moved to ${to}`,
      note: t.description || t.notes,
      basket: 'Transfer',
      category: 'Between wallets',
      plan: null,
      wallet: from,
      amount: -names.display(t.amount, t.fromAccountId, t),
      date: t.date,
      href: `/transactions/${t.id}?kind=transfer`,
      walletIds: [t.fromAccountId, t.toAccountId],
      bucketId: null,
      itemId: null,
      categoryId: null,
      route: `${from} to ${to}`,
      toWallet: to,
      inBasket: false,
      charge: names.display(t.charges ?? 0, t.fromAccountId, t),
      assignable: false,
    };
  });
  return [...fromTx, ...fromTransfers].sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** What the design writes in the basket column. */
export function basketLabel(row: LedgerRow): string {
  if (row.kind === 'transfer') return 'Transfer';
  if (row.plan === 'Unplanned') return 'Not planned';
  return row.basket;
}

/** What the design writes under the basket: the category, or a transfer's route. */
export function categoryLabel(row: LedgerRow): string {
  return row.kind === 'transfer' ? row.route : row.category;
}

/** The amount as listed: money in signed, money out and moves plain. */
export function listedAmount(row: LedgerRow): number {
  return row.kind === 'income' ? row.amount : Math.abs(row.amount);
}

export interface LedgerDay {
  key: string;
  date: Date;
  /** Money in less money out that day; moves between wallets are left out. */
  net: number;
  rows: LedgerRow[];
}

/** Rows grouped by day, in the order they come. */
export function byDay(rows: LedgerRow[]): LedgerDay[] {
  const days = new Map<string, LedgerDay>();
  for (const row of rows) {
    const d = row.date;
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const day = days.get(key) ?? { key, date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), net: 0, rows: [] };
    day.rows.push(row);
    if (row.kind !== 'transfer') day.net += row.amount;
    days.set(key, day);
  }
  return [...days.values()];
}

/** "Today, Tue 15 Dec", "Mon 14 Dec", "Fri 18 Sep 2025". */
export function dayTitle(date: Date, now: Date): string {
  const sameYear = date.getFullYear() === now.getFullYear();
  const base = `${date.toLocaleString('en-GB', { weekday: 'short' })} ${date.getDate()} ${shortMonth(date)}${sameYear ? '' : ` ${date.getFullYear()}`}`;
  const today = date.toDateString() === now.toDateString();
  return today ? `Today, ${base}` : base;
}

export interface LedgerTotals {
  moneyIn: number;
  moneyOut: number;
  moved: number;
  count: number;
}

export function ledgerTotals(rows: LedgerRow[]): LedgerTotals {
  let moneyIn = 0;
  let moneyOut = 0;
  let moved = 0;
  for (const row of rows) {
    // Charges left a wallet for good, whatever they were for.
    moneyOut += row.charge;
    if (row.kind === 'transfer') moved += Math.abs(row.amount);
    else if (row.amount > 0) moneyIn += row.amount;
    else moneyOut -= row.amount;
  }
  return { moneyIn, moneyOut, moved, count: rows.length };
}

/** One basket item's payments: paid in all, the usual amount (the median) and the highest. */
export function itemTotals(rows: LedgerRow[]): { paid: number; usually: number; highest: number; count: number } {
  const amounts = rows.map((r) => Math.abs(r.amount)).sort((a, b) => a - b);
  const paid = amounts.reduce((sum, n) => sum + n, 0);
  const mid = amounts.length / 2;
  const usually = amounts.length === 0 ? 0 : amounts.length % 2 ? amounts[Math.floor(mid)] : (amounts[mid - 1] + amounts[mid]) / 2;
  return { paid, usually, highest: amounts.at(-1) ?? 0, count: amounts.length };
}

export interface DeleteEffects {
  total: number;
  names: string[];
  /** Per wallet: positive gets money back, negative loses it. */
  wallets: { name: string; change: number }[];
  /** Planned baskets that show less paid, per month name. */
  baskets: { month: string; names: string[]; amount: number }[];
  unplanned: number;
}

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long' });

/** What deleting these rows changes, for the confirm dialog. */
export function deleteEffects(rows: LedgerRow[]): DeleteEffects {
  const wallets = new Map<string, number>();
  const add = (name: string, n: number) => wallets.set(name, (wallets.get(name) ?? 0) + n);
  const baskets = new Map<string, { names: Set<string>; amount: number }>();
  let unplanned = 0;
  let total = 0;
  for (const row of rows) {
    total += Math.abs(row.amount);
    if (row.kind === 'transfer') {
      add(row.wallet, Math.abs(row.amount) + row.charge);
      add(row.toWallet, -Math.abs(row.amount));
      continue;
    }
    add(row.wallet, -row.amount);
    if (row.kind !== 'expense' || row.debt) continue;
    if (row.plan === 'Unplanned') {
      unplanned += Math.abs(row.amount);
      continue;
    }
    const month = MONTH.format(row.date);
    const entry = baskets.get(month) ?? { names: new Set<string>(), amount: 0 };
    entry.names.add(row.basket);
    entry.amount += Math.abs(row.amount);
    baskets.set(month, entry);
  }
  return {
    total,
    names: rows.map((r) => r.title),
    wallets: [...wallets].filter(([, n]) => Math.abs(n) > 0.5).map(([name, change]) => ({ name, change })),
    baskets: [...baskets].map(([month, b]) => ({ month, names: [...b.names], amount: b.amount })),
    unplanned,
  };
}

/** "Groceries, Taxi fares and Airtime". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
