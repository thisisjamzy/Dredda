// New entry's preview (build brief B1): the row as it will show in the
// list, the key facts, and what the entry changes, each "before -> after".
// Built from the same models Home uses (paymentsLeft's bills, moneyToMove).
// Pure, tested in test/moneyEntryPreview.test.ts.

import { amountOfEntry, comesIn, debtOf, ENTRY_TITLE, investmentOf, itemOf, SAVE_LABEL, whenLabel, type EntryDraft, type EntryItem, type EntryLookups, type EntryWallet } from './entry';
import { amount as fmt } from './format';
import { moneyToMove, type HomeWallet, type Payment } from './home';
import { rowBudget, rowChip, type RowChip } from './entryRow';
import type { RecentRow } from './recent';

export interface PreviewKey {
  /** Which field it shows, so a change can be marked. */
  field: 'wallet' | 'from' | 'to' | 'basket' | 'category' | 'goal' | 'debt' | 'when' | 'note';
  label: string;
  value: string;
}

export interface PreviewChange {
  key: string;
  /** The field that moves it, so a change can be marked. */
  field: PreviewKey['field'] | 'item' | 'amount';
  label: string;
  /** A second line: "Paid in full", "4 payments left". */
  note: string;
  before: number;
  after: number;
  /** How full the item is after: 0 to 1. */
  share?: number;
}

export interface EntryPreview {
  row: RecentRow;
  /** Planned, Not planned, Unexpected or the basket; none on a debt repayment. */
  chip: RowChip | null;
  keys: PreviewKey[];
  changes: PreviewChange[];
  /** "Nothing is saved until you press Save expense." */
  fine: string;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (day: string) => MONTHS[Number(day.slice(5, 7)) - 1];
const nameOf = (wallets: EntryWallet[], id: string | null) => wallets.find((w) => w.id === id)?.name ?? '';

/** The wallets as Home's money-to-move reads them. */
const homeWallets = (wallets: EntryWallet[]): HomeWallet[] =>
  wallets.map((w) => ({ id: w.id, name: w.name, type: w.savings ? 'Savings Account' : 'Wallet', balance: w.balance, locked: w.locked ?? 0, frozen: w.frozen, notSpendable: false }));

/** Bills still to pay this month: items with a due date and something left. */
const billsOf = (items: EntryItem[]): Payment[] =>
  items
    .filter((i) => i.type === 'Expense' && i.due && i.left > 0.5)
    .map((i) => ({ key: i.key, name: i.name, due: i.due!, amount: i.left, accountId: i.accountId }))
    .sort((a, b) => a.due.getTime() - b.due.getTime());

/** The wallets and items as they will be once the entry is saved. */
export function lookAfter(d: EntryDraft, look: EntryLookups): EntryLookups {
  const amount = amountOfEntry(d.amount);
  const charge = d.type === 'transfer' ? amountOfEntry(d.charge) : 0;
  const delta = new Map<string, number>();
  const add = (id: string | null, n: number) => id && delta.set(id, (delta.get(id) ?? 0) + n);
  if (d.type === 'income') add(d.toId, amount);
  else if (d.type === 'expense') add(d.fromId, -amount);
  else if (d.type === 'debt') add(d.fromId, comesIn(d, look) ? amount : -amount);
  else {
    add(d.fromId, -amount - charge);
    add(d.toId, amount);
  }
  const item = itemOf(d, look.items);
  return {
    ...look,
    wallets: look.wallets.map((w) => (delta.has(w.id) ? { ...w, balance: w.balance + delta.get(w.id)! } : w)),
    items: look.items.map((i) => (item && i.key === item.key ? { ...i, left: Math.max(0, i.left - amount) } : i)),
  };
}

/** The entry as a list row (Part A0), before it is saved. */
export function previewRow(d: EntryDraft, look: EntryLookups, now: Date): RecentRow {
  const amount = amountOfEntry(d.amount);
  const item = itemOf(d, look.items);
  const inv = investmentOf(d, look);
  const debt = debtOf(d, look);
  const category = item?.categoryName || look.categories.find((c) => c.id === d.categoryId)?.name || '';
  const goal = look.goals.find((g) => g.id === d.goalId)?.name ?? '';
  const into = comesIn(d, look);
  const title =
    d.type === 'transfer' ? `Moved to ${nameOf(look.wallets, d.toId) || 'a wallet'}` : d.type === 'savings' ? goal || 'Savings' : d.type === 'debt' ? debt?.name || 'Debt repayment' : item?.name || inv?.name || d.note.trim() || category || ENTRY_TITLE[d.type];
  const basket = item?.bucketName ?? (d.type === 'savings' ? 'Savings' : d.type === 'debt' ? 'Debts' : '');
  return {
    id: 'preview',
    kind: d.type === 'debt' ? (into ? 'income' : 'expense') : d.type,
    title,
    note: [d.notPlanned && (d.type === 'expense' || d.type === 'income') ? (d.type === 'income' ? 'Unexpected' : 'Not planned') : basket, category].filter(Boolean).join(', ') || d.note.trim(),
    basket,
    category,
    plan: d.type === 'expense' ? (item ? 'Planned' : 'Unplanned') : null,
    wallet: nameOf(look.wallets, d.type === 'income' ? d.toId : d.fromId) || 'Choose a wallet',
    toWallet: d.type === 'transfer' || d.type === 'savings' ? nameOf(look.wallets, d.toId) : '',
    inBasket: Boolean(item) || d.type === 'debt',
    emergency: d.type === 'expense' && d.notPlanned && d.emergency,
    amount: into || d.type === 'income' ? amount : -amount,
    date: now,
    href: '',
  };
}

function keysOf(d: EntryDraft, look: EntryLookups, now: Date): PreviewKey[] {
  const item = itemOf(d, look.items);
  const keys: PreviewKey[] = [];
  const wallet = (field: PreviewKey['field'], label: string, id: string | null) => keys.push({ field, label, value: nameOf(look.wallets, id) || 'Not chosen yet' });
  if (d.type === 'expense' || d.type === 'income') {
    wallet('wallet', 'Wallet', d.type === 'income' ? d.toId : d.fromId);
    if (item) keys.push({ field: 'basket', label: 'Basket', value: item.bucketName });
    else keys.push({ field: 'category', label: 'Category', value: look.categories.find((c) => c.id === d.categoryId)?.name ?? 'Not chosen yet' });
  } else if (d.type === 'debt') {
    keys.push({ field: 'debt', label: 'Debt', value: debtOf(d, look)?.name ?? 'Not chosen yet' });
    wallet('wallet', 'Wallet', d.fromId);
  } else {
    wallet('from', 'From', d.fromId);
    wallet('to', 'To', d.toId);
    if (d.type === 'savings') keys.push({ field: 'goal', label: 'Savings basket', value: look.goals.find((g) => g.id === d.goalId)?.name ?? 'None' });
  }
  keys.push({ field: 'when', label: 'Date and time', value: whenLabel(d.day, d.time, now) });
  // Not planned and Unexpected: the note is what it was, already the row's name.
  if (!((d.type === 'expense' || d.type === 'income') && d.notPlanned)) keys.push({ field: 'note', label: 'Note', value: d.note.trim() || 'No note yet' });
  return keys;
}

function changesOf(d: EntryDraft, look: EntryLookups): PreviewChange[] {
  const amount = amountOfEntry(d.amount);
  const after = lookAfter(d, look);
  const changes: PreviewChange[] = [];

  // Every wallet that moves.
  for (const w of look.wallets) {
    const next = after.wallets.find((x) => x.id === w.id)!;
    if (Math.abs(next.balance - w.balance) < 0.5) continue;
    const field = d.type === 'transfer' || d.type === 'savings' ? (w.id === d.toId ? 'to' : 'from') : 'wallet';
    changes.push({ key: `wallet:${w.id}`, field, label: w.name, note: '', before: w.balance, after: next.balance });
  }

  // The basket item it pays, or the income it brings in.
  const item = itemOf(d, look.items);
  if (item && item.planned !== undefined && amount > 0) {
    const paid = Math.max(0, item.planned - item.left);
    const total = paid + amount;
    const left = Math.max(0, item.planned - total);
    const income = d.type === 'income';
    const note = left < 0.5 ? (income ? 'All in' : 'Paid in full') : `${fmt(left)} ${income ? 'to come' : 'left'}`;
    changes.push({ key: `item:${item.key}`, field: 'item', label: `${item.name} in ${monthName(d.day)}`, note, before: paid, after: total, share: item.planned > 0 ? Math.min(1, total / item.planned) : 1 });
  }

  // Bills still due this month.
  const billsBefore = billsOf(look.items);
  const billsAfter = billsOf(after.items);
  const sum = (ps: Payment[]) => ps.reduce((s, p) => s + p.amount, 0);
  if (Math.abs(sum(billsBefore) - sum(billsAfter)) >= 0.5) {
    const n = billsAfter.length;
    changes.push({ key: 'bills', field: 'item', label: 'Bills still due', note: n === 0 ? 'All paid' : `${n} ${n === 1 ? 'payment' : 'payments'} left`, before: sum(billsBefore), after: sum(billsAfter) });
  }

  // Unplanned spending this month, and the emergency part of it (build brief B2).
  if (d.type === 'expense' && d.notPlanned && look.unplanned && amount > 0) {
    const emergency = look.unplanned.emergency + (d.emergency ? amount : 0);
    changes.push({ key: 'unplanned', field: 'category', label: `Unplanned in ${monthName(d.day)}`, note: emergency > 0.5 ? `${fmt(emergency)}* of it was an emergency` : '', before: look.unplanned.total, after: look.unplanned.total + amount });
  }

  // A debt paid back.
  const debt = debtOf(d, look);
  if (debt && amount > 0) {
    const owed = debt.side === 'owed';
    changes.push({ key: `debt:${debt.id}`, field: 'debt', label: owed ? `${debt.name}, still owed to you` : `${debt.name}, left to pay`, note: '', before: debt.balance, after: Math.max(0, debt.balance - amount) });
  }

  // Money to move to cover the bills, as Home works it out.
  const moveOf = (l: EntryLookups) => moneyToMove(homeWallets(l.wallets), billsOf(l.items));
  const moveBefore = moveOf(look);
  const moveAfter = moveOf(after);
  const short = moveAfter ?? moveBefore;
  if (Math.abs((moveBefore?.amount ?? 0) - (moveAfter?.amount ?? 0)) >= 0.5)
    changes.push({ key: 'move', field: 'wallet', label: 'Money to move', note: moveAfter ? `${nameOf(look.wallets, short!.toId)} needs ${fmt(moveAfter.billsDue)} for bills` : 'Every bill is covered', before: moveBefore?.amount ?? 0, after: moveAfter?.amount ?? 0 });

  return changes;
}

/** Everything the preview shows for this draft. */
export function previewOf(d: EntryDraft, look: EntryLookups, now: Date): EntryPreview {
  const row = previewRow(d, look, now);
  return {
    row,
    chip: d.type === 'debt' ? null : (rowBudget(row) ?? rowChip(row)),
    keys: keysOf(d, look, now),
    changes: amountOfEntry(d.amount) > 0 ? changesOf(d, look) : [],
    fine: `Nothing is saved until you press ${SAVE_LABEL[d.type]}.`,
  };
}

