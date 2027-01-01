// New entry's preview (build brief B1): the row as it will show in the
// list, the key facts, and what the entry changes, each "before -> after".
// Built from the same models Home uses (paymentsLeft's bills, moneyToMove).
// Pure, tested in test/moneyEntryPreview.test.ts.

import { amountOfEntry, chargeOf, comesIn, debtOf, ENTRY_TITLE, investmentOf, isLending, itemOf, saveLabel, gapOfWallet, gapWallet, UNPLANNED_WHY, whenLabel, type EntryDraft, type EntryItem, type EntryLookups, type EntryWallet } from './entry';
import { loanName } from './debts';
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
const nameOf = (wallets: EntryWallet[], id: string | null) => (gapWallet(id) ? 'Unexplained money' : (wallets.find((w) => w.id === id)?.name ?? ''));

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
  return applyEntry(d, look, 1);
}

/** The entry's effect added (1) or taken back (-1): an edit takes back the saved entry, then adds the new one. */
export function applyEntry(d: EntryDraft, look: EntryLookups, sign: 1 | -1): EntryLookups {
  const amount = sign * amountOfEntry(d.amount);
  const charge = sign * chargeOf(d, look);
  const delta = new Map<string, number>();
  const add = (id: string | null, n: number) => id && delta.set(id, (delta.get(id) ?? 0) + n);
  if (d.type === 'income') add(d.toId, amount);
  else if (d.type === 'expense') add(d.fromId, -amount - charge);
  else if (d.type === 'debt') add(d.fromId, comesIn(d, look) ? amount : -amount - charge);
  else {
    add(d.fromId, -amount - charge);
    add(d.toId, amount);
  }
  const item = isLending(d) ? undefined : itemOf(d, look.items);
  return {
    ...look,
    wallets: look.wallets.map((w) => (delta.has(w.id) ? { ...w, balance: w.balance + delta.get(w.id)! } : w)),
    items: look.items.map((i) => (item && i.key === item.key ? { ...i, left: Math.max(0, i.left - amount) } : i)),
  };
}

/** The entry as a list row (Part A0), before it is saved. */
export function previewRow(d: EntryDraft, look: EntryLookups, now: Date): RecentRow {
  const amount = amountOfEntry(d.amount);
  const lending = isLending(d);
  const item = lending ? undefined : itemOf(d, look.items);
  const inv = investmentOf(d, look);
  const debt = debtOf(d, look);
  const category = item?.categoryName || look.categories.find((c) => c.id === d.categoryId)?.name || '';
  const goal = look.goals.find((g) => g.id === d.goalId)?.name ?? '';
  const into = comesIn(d, look);
  const title =
    d.type === 'transfer' ? `Moved to ${nameOf(look.wallets, d.toId) || 'a wallet'}` : d.type === 'savings' ? goal || 'Savings' : d.type === 'debt' ? debt?.name || 'Debt repayment' : item?.name || inv?.name || d.note.trim() || (lending ? loanName('', d.lender, 'owed') : '') || category || ENTRY_TITLE[d.type];
  const basket = item?.bucketName ?? (d.type === 'savings' ? 'Savings' : d.type === 'debt' ? 'Debts' : '');
  return {
    id: 'preview',
    kind: d.type === 'debt' ? (into ? 'income' : 'expense') : d.type,
    title,
    note: [lending ? 'It comes back' : d.notPlanned && (d.type === 'expense' || d.type === 'income') ? (d.type === 'income' ? 'Unexpected' : 'Not planned') : basket, category].filter(Boolean).join(', ') || d.note.trim(),
    basket,
    category,
    debt: lending ? 'lent' : d.type === 'income' && d.borrowed ? 'borrowed' : null,
    plan: d.type === 'expense' && !lending ? (item ? 'Planned' : 'Unplanned') : null,
    wallet: nameOf(look.wallets, d.type === 'income' ? d.toId : d.fromId) || 'Choose a wallet',
    toWallet: d.type === 'transfer' || d.type === 'savings' ? nameOf(look.wallets, d.toId) : '',
    inBasket: Boolean(item) || d.type === 'debt',
    emergency: d.type === 'expense' && !lending && d.notPlanned && d.emergency,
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
    if (isLending(d)) keys.push({ field: 'debt', label: 'Lent to', value: d.lender.trim() || 'Not said yet' });
    else if (item) keys.push({ field: 'basket', label: 'Basket', value: item.bucketName });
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
  if (!((d.type === 'expense' || d.type === 'income') && d.notPlanned && !isLending(d))) keys.push({ field: 'note', label: 'Note', value: d.note.trim() || 'No note yet' });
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

  // Unexplained money it explains: the wallet keeps what was counted.
  const gap = gapOfWallet(look, d.type === 'income' ? d.toId : d.fromId);
  if (gap && amount > 0) changes.push({ key: gap.id, field: 'wallet', label: gap.name, note: 'The wallet keeps its balance', before: Math.abs(gap.amount), after: Math.max(0, Math.abs(gap.amount) - amount - chargeOf(d, look)) });

  if (isLending(d) && amount > 0) changes.push({ key: 'lent', field: 'debt', label: `${d.lender.trim() || 'They'} owe${d.lender.trim() ? 's' : ''} you`, note: 'Not spending: it comes back', before: 0, after: amount });

  // The basket item it pays, or the income it brings in.
  const item = isLending(d) ? undefined : itemOf(d, look.items);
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
  if (d.type === 'expense' && !isLending(d) && d.notPlanned && look.unplanned && amount > 0) {
    const emergency = look.unplanned.emergency + (d.emergency ? amount : 0);
    changes.push({ key: 'unplanned', field: 'category', label: `Unplanned in ${monthName(d.day)}`, note: emergency > 0.5 ? `${fmt(emergency)}* of it was an emergency` : '', before: look.unplanned.total, after: look.unplanned.total + amount });
  }

  // A debt paid back.
  const debt = debtOf(d, look);
  if (debt && amount > 0) {
    const owed = debt.side === 'owed';
    changes.push({ key: `debt:${debt.id}`, field: 'debt', label: owed ? `${debt.name}, still owed to you` : `${debt.name}, left to pay`, note: '', before: debt.balance, after: Math.max(0, debt.balance - amount) });
  }

  // Money to move is planned in one place now (James, 27 December 2026), not in each entry's preview.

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
    fine: `${d.type === 'expense' && itemOf(d, look.items)?.invests ? 'It is also saved as money put into an investment. ' : ''}Nothing is saved until you press ${saveLabel(d)}.`,
  };
}


// ---- Editing a saved entry (build brief B3) ----

export interface EditChange {
  key: string;
  label: string;
  before: string;
  after: string;
}

export interface EditPreview {
  row: RecentRow;
  chip: RowChip | null;
  keys: PreviewKey[];
  /** "Your changes": each field that changed, old and new. */
  yours: EditChange[];
  /** "What it does": wallets, the basket, bills and money to move. */
  does: PreviewChange[];
  fine: string;
}

const LONG_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Tue 15 Dec 2026" */
export function longDayOf(day: string): string {
  const [y, m, dd] = day.split('-').map(Number);
  const date = new Date(y, m - 1, dd);
  return `${LONG_DAYS[date.getDay()]} ${dd} ${SHORT_MONTHS[m - 1]} ${y}`;
}
const clockOfMinutes = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

/** The fields that differ between the saved entry and the form, in words. */
export function editChanges(original: EntryDraft, d: EntryDraft, look: EntryLookups): EditChange[] {
  const out: EditChange[] = [];
  const push = (key: string, label: string, before: string, after: string) => before !== after && out.push({ key, label, before: before || 'None', after: after || 'None' });
  const wallet = (x: EntryDraft) => nameOf(look.wallets, x.type === 'income' ? x.toId : x.fromId);
  push('type', 'Kind', ENTRY_TITLE[original.type], ENTRY_TITLE[d.type]);
  if (amountOfEntry(original.amount) !== amountOfEntry(d.amount)) push('amount', 'Amount', fmt(amountOfEntry(original.amount)), fmt(amountOfEntry(d.amount)));
  if (d.type === 'transfer' || d.type === 'savings') {
    push('from', 'From', nameOf(look.wallets, original.fromId), nameOf(look.wallets, d.fromId));
    push('to', 'To', nameOf(look.wallets, original.toId), nameOf(look.wallets, d.toId));
  } else push('wallet', 'Wallet', wallet(original), wallet(d));
  const itemName = (x: EntryDraft) => itemOf(x, look.items)?.name ?? '';
  const basketName = (x: EntryDraft) => isLending(x) ? 'Lent, not spending' : itemOf(x, look.items)?.bucketName ?? (x.notPlanned ? 'Not planned' : '');
  push('basket', 'Basket', basketName(original), basketName(d));
  push('item', 'Item', itemName(original), itemName(d));
  const category = (x: EntryDraft) => look.categories.find((c) => c.id === x.categoryId)?.name ?? '';
  push('lent', 'Lent to', isLending(original) ? original.lender.trim() : '', isLending(d) ? d.lender.trim() || 'Not said yet' : '');
  if (!isLending(d) && (d.notPlanned || original.notPlanned)) push('category', 'Category', category(original), category(d));
  const why = (x: EntryDraft) => UNPLANNED_WHY.find((w) => w.value === (x.why ?? (x.emergency ? 'emergency' : null)))?.label ?? 'Not said';
  if (d.type === 'expense' && !isLending(d)) push('emergency', 'What kind it was', why(original), why(d));
  push('charge', 'Charges', amountOfEntry(original.charge) ? fmt(amountOfEntry(original.charge)) : '', chargeOf(d, look) ? fmt(chargeOf(d, look)) : '');
  push('date', 'Date', longDayOf(original.day), longDayOf(d.day));
  if (original.time !== d.time && d.time !== null) push('time', 'Time', original.time === null ? '' : clockOfMinutes(original.time), clockOfMinutes(d.time));
  push('note', d.notPlanned ? 'What it was' : 'Note', original.note.trim(), d.note.trim());
  return out;
}

/** Whether anything would change: Save changes waits for this. */
export const hasEdits = (original: EntryDraft, d: EntryDraft, look: EntryLookups) => editChanges(original, d, look).length > 0 || original.charge !== d.charge || original.goalId !== d.goalId;

/** What the edit does: the saved entry taken back, the edited one added. */
export function editPreviewOf(original: EntryDraft, d: EntryDraft, look: EntryLookups, now: Date): EditPreview {
  const row = previewRow(d, look, now);
  const after = applyEntry(d, applyEntry(original, look, -1), 1);
  const does: PreviewChange[] = [];
  const origWallets = new Set([original.fromId, original.toId].filter(Boolean));
  const newWallets = new Set([d.fromId, d.toId].filter(Boolean));
  const origAmount = amountOfEntry(original.amount);

  for (const w of look.wallets) {
    const next = after.wallets.find((x) => x.id === w.id)!;
    if (Math.abs(next.balance - w.balance) < 0.5) continue;
    const back = origWallets.has(w.id) && !newWallets.has(w.id) && original.type !== 'income' && next.balance > w.balance;
    does.push({ key: `wallet:${w.id}`, field: 'wallet', label: w.name, note: back ? `Gets the ${fmt(origAmount)} back` : '', before: w.balance, after: next.balance });
  }

  // Each basket the entry was or is in: paid so far, of what was planned.
  const buckets = [...new Set([itemOf(original, look.items)?.bucketId, itemOf(d, look.items)?.bucketId].filter((x): x is string => Boolean(x)))];
  for (const id of buckets) {
    const paid = (l: EntryLookups) => l.items.filter((i) => i.bucketId === id).reduce((s, i) => s + Math.max(0, (i.planned ?? i.left) - i.left), 0);
    const planned = look.items.filter((i) => i.bucketId === id).reduce((s, i) => s + (i.planned ?? 0), 0);
    const before = paid(look);
    const next = paid(after);
    if (Math.abs(before - next) < 0.5) continue;
    const name = look.items.find((i) => i.bucketId === id)!.bucketName;
    does.push({ key: `basket:${id}`, field: 'basket', label: `${name} basket`, note: planned > 0 ? `Of ${fmt(planned)} planned` : '', before, after: next, ...(planned > 0 ? { share: Math.min(1, next / planned) } : {}) });
  }

  const moveOf = (l: EntryLookups) => moneyToMove(homeWallets(l.wallets), billsOf(l.items));
  const moveBefore = moveOf(look);
  const moveAfter = moveOf(after);
  if (Math.abs((moveBefore?.amount ?? 0) - (moveAfter?.amount ?? 0)) >= 0.5)
    does.push({ key: 'move', field: 'wallet', label: 'Money to move', note: moveAfter ? `${nameOf(look.wallets, moveAfter.toId)} needs ${fmt(moveAfter.billsDue)} for bills` : 'Every bill is covered', before: moveBefore?.amount ?? 0, after: moveAfter?.amount ?? 0 });

  return {
    row,
    chip: d.type === 'debt' ? null : (rowBudget(row) ?? rowChip(row)),
    keys: keysOf(d, look, now),
    yours: editChanges(original, d, look),
    does,
    fine: 'Nothing is saved until you press Save changes.',
  };
}
