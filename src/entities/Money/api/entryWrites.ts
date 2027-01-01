// Saving an entry, and an edit to one. What it is for, where the money came
// from, its charges and the month it counts in are all on the one record, so
// nothing else has to be kept in step.

import { inForce, gapOf, type Book, type Entry } from '@/src/core/ledger';
import { ledgerOpened, openLedger } from '@/src/core/ledger/client';
import { Refused } from '@/src/core/ledger/store';
import type { RepaymentDebt } from '@/src/core/shared/firestore/aggregation';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { DEFAULT_TIME_ZONE, editedTransactionTime, transactionClock, withTransactionTime } from '@/src/core/viewmodels/transactionTime';
import { dateOfDay } from '../model/basketForm';
import { firstPaymentAfter } from '../model/debts';
import { amountOfEntry, chargeOf, countsFor, gapWallet, investmentOf, isLending, itemOf, monthOfDay, paidFromIncome, type EntryDraft, type EntryLookups, type StoredEntry } from '../model/entry';
import { investedLine } from './basketWrites';
import { receivedIn } from './budgetWrites';
import { addDebt, newLoan, payDebt } from './debtWrites';
import { recordReturn } from './investmentWrites';
import { Draft, inCurrency, sideLine, sourceLine, when, type Undo } from './ledgerDraft';

/** What a planned line is paid from, when one income pays for all of it. */
export function plannedSource(d: Draft, itemId: string, day: string): Pick<Entry, 'sourceItemId' | 'sourceHow'> {
  const by = inForce(d.itemOf(itemId).paidBy, day)?.by ?? [];
  return by.length === 1 ? { sourceItemId: by[0].itemId, sourceHow: 'item' } : { sourceItemId: null, sourceHow: null };
}

/** The balance check entries an explanation answers in a wallet, oldest first. */
const gapsIn = (book: Book, walletId: string, missing: boolean) => book.active.filter((e) => e.reason === 'unexplained' && e.walletIds[0] === walletId && (missing ? gapOf(e) < 0 : gapOf(e) > 0)).map((e) => e.id);

/** A wallet, or the unexplained money of one. */
export function walletAnd(d: Draft, id: string, out: boolean): { walletId: string; explainsIds: string[] } {
  const gap = gapWallet(id);
  if (!gap) return { walletId: id, explainsIds: [] };
  const explainsIds = gapsIn(d.book, gap, out);
  if (!explainsIds.length) throw new Refused('Nothing is unexplained in that wallet any more.');
  return { walletId: gap, explainsIds };
}

/**
 * An entry just like this one, saved a short while ago: the same day,
 * amount and wallet. The form asks before saving a second.
 */
export function justSaved(d: EntryDraft, now = new Date()): { description: string; at: Date } | null {
  let book: Book;
  try {
    book = openLedger().book;
  } catch {
    return null;
  }
  const amount = amountOfEntry(d.amount);
  const wallet = gapWallet(d.type === 'income' ? d.toId : d.fromId) ?? (d.type === 'income' ? d.toId : d.fromId);
  const same = book.active.filter((e) => e.day === d.day && e.amount === amount && wallet && e.walletIds.includes(wallet) && now.getTime() - e.createdAt.toMillis() < 10 * 60_000).at(-1);
  return same ? { description: same.description, at: same.createdAt.toDate() } : null;
}

/** What the form says an expense or an income is, for a new entry and an edit alike. */
function plainEntry(d: Draft, v: EntryDraft, look: EntryLookups, was: Entry | null) {
  const income = v.type === 'income';
  const { walletId, explainsIds } = walletAnd(d, (income ? v.toId : v.fromId)!, !income);
  const item = itemOf(v, look.items);
  const amount = amountOfEntry(v.amount);
  const day = v.day;
  const month = countsFor(v);
  const base = { amount, day, month, description: v.note.trim(), categoryId: v.categoryId ?? item?.categoryId ?? null, ...inCurrency(d, { walletId, itemId: item?.itemId ?? null, amount, day }), ...(explainsIds.length || was ? { explainsIds: explainsIds.length ? explainsIds : was?.walletIds[0] === walletId ? was.explainsIds : [] } : {}) };
  if (income) {
    // Money back on something bought stays a refund of it.
    if (was?.refund) return { ...base, type: 'in' as const, toWalletId: walletId };
    return { ...base, type: 'in' as const, fromWalletId: null, toWalletId: walletId, fee: 0, forItemId: null, unplannedWhy: null, sourceItemId: item?.itemId ?? null, sourceHow: null, incomeKind: item ? null : 'other' };
  }
  const from = paidFromIncome(v, look);
  if (item) investedLine(d, item.itemId);
  const kept = was && was.forItemId === (item?.itemId ?? null) && !(was.type === 'out' && v.incomeId !== undefined && !item);
  return {
    ...base,
    type: 'out' as const,
    fromWalletId: walletId,
    toWalletId: null,
    fee: chargeOf(v, look),
    forItemId: item?.itemId ?? null,
    unplannedWhy: item ? null : (v.why ?? (v.emergency ? ('emergency' as const) : null)),
    incomeKind: null,
    refund: false,
    ...(item ? (kept ? {} : plannedSource(d, item.itemId, day)) : { sourceItemId: sourceLine(d, from.id), sourceHow: from.id ? (from.suggested ? ('suggested' as const) : ('chosen' as const)) : null }),
  };
}

const goalLine = (d: Draft, goalId: string | null) => (goalId ? sideLine(d, goalId, 'hold') : null);

export async function saveEntry(uid: string, v: EntryDraft, look: EntryLookups, debt: RepaymentDebt | null, ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE): Promise<void> {
  const amount = amountOfEntry(v.amount);
  const time = withTransactionTime(v.day, v.time, new Date(), timeZone);
  const description = v.note.trim();

  if (v.type === 'expense' || v.type === 'income') {
    if (v.borrowed) {
      const lent = isLending(v);
      const item = lent ? undefined : itemOf(v, look.items);
      const walletId = (lent ? v.fromId : v.toId)!;
      const each = amountOfEntry(v.planEach);
      await addDebt(
        uid,
        { side: lent ? 'owed' : 'owe', amount, name: '', lender: v.lender, date: time.occurredAt, walletId, repayBy: v.repayBy ? dateOfDay(v.repayBy) : null, notes: description, interest: null, plan: each > 0 ? { amount: each, interval: v.planOften, first: firstPaymentAfter(time.date, v.planOften), walletId } : null },
        ctx,
        { transactionId: crypto.randomUUID(), description, categoryId: lent ? null : (v.categoryId ?? item?.categoryId ?? null), fee: chargeOf(v, look) },
      );
      return;
    }
    const investment = investmentOf(v, look);
    if (investment) {
      await recordReturn(uid, investment, { amount, date: dateOfDay(v.day)!, occurredAt: time.occurredAt, walletId: v.toId!, note: description, due: v.investmentDue }, ctx);
      return;
    }
    const d = new Draft();
    d.addEntry({ ...plainEntry(d, v, look, null), at: when(time.occurredAt).at });
    await d.save();
    return;
  }

  if (v.type === 'transfer' || v.type === 'savings') {
    const d = new Draft();
    d.addEntry({ type: 'transfer', day: v.day, at: when(time.occurredAt).at, amount, toAmount: receivedIn(d, v.fromId!, v.toId!, amount, v.day), fee: chargeOf(v, look), fromWalletId: v.fromId, toWalletId: v.toId, forItemId: v.type === 'savings' ? goalLine(d, v.goalId) : null, description, ...inCurrency(d, { walletId: v.fromId, itemId: null, amount, day: v.day }) });
    await d.save();
    return;
  }

  if (!debt) throw new Refused('Choose the debt.');
  // The planned repayment it pays (Record a repayment, issue 10): the one chosen, the soonest when none was, or none.
  const planned = look.debts.find((x) => x.id === debt.id)?.planned ?? [];
  const scheduledId = v.repaymentFor === '' ? null : (v.repaymentFor ?? planned[0]?.id ?? null);
  await payDebt(uid, debt.id, { amount, date: dateOfDay(v.day)!, occurredAt: time.occurredAt, note: description, walletId: v.fromId, scheduledId, planned: v.repaymentFor !== '', charge: chargeOf(v, look) }, ctx);
}

const dateOf = (t: { toDate(): Date } | null | undefined): Date | null => t?.toDate() ?? null;

/** A saved entry for the edit form, or null when it is gone. */
export async function readEntry(_uid: string, id: string, record: StoredEntry['record']): Promise<StoredEntry | null> {
  const { records } = await ledgerOpened();
  const r = record === 'transfer' ? records.transfers.find((t) => t.id === id) : records.transactions.find((t) => t.id === id);
  if (!r) return null;
  const t = r as unknown as Record<string, never> & { linkedInvestmentId?: string | null };
  return { ...(t as unknown as StoredEntry), id, record, date: dateOf(t.date)!, occurredAt: dateOf(t.occurredAt), loggedAt: dateOf(t.loggedAt), createdAt: dateOf(t.createdAt), investment: t.linkedInvestmentId ? { id: t.linkedInvestmentId } : null };
}

/** Its clock time when the user had set one, for the form's time field. */
export const storedTime = (s: StoredEntry, timeZone: string = DEFAULT_TIME_ZONE): number | null => (s.timeSource === 'user' ? transactionClock(s, timeZone) : null);

/** Saves the edited entry. It keeps its address, and everything worked out from it follows. Undo puts it back. */
export async function saveEdit(_uid: string, original: StoredEntry, v: EntryDraft, look: EntryLookups, _ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE): Promise<Undo> {
  const d = new Draft();
  const was = d.entryOf(original.id);
  const at = when(editedTransactionTime(original, v.day, v.time, timeZone).occurredAt).at;
  // Salary of 24 December that counted for January still does, unless the day or the month was changed.
  const month = v.forMonth || (v.day === was.day ? was.month : monthOfDay(v.day));
  if (original.record === 'transfer') {
    const amount = amountOfEntry(v.amount);
    const goal = v.type === 'savings' && v.goalId ? goalLine(d, v.goalId) : was.forItemId && d.hasItem(was.forItemId) && d.itemOf(was.forItemId).direction === 'hold' ? null : was.forItemId;
    const moved = amount !== was.amount || v.fromId !== was.fromWalletId || v.toId !== was.toWalletId;
    d.setEntry(was.id, { type: v.fromId === v.toId ? 'set_aside' : 'transfer', day: v.day, at, month, amount, ...(moved ? { toAmount: receivedIn(d, v.fromId!, v.toId!, amount, v.day), ...inCurrency(d, { walletId: v.fromId, itemId: null, amount, day: v.day }) } : {}), fee: chargeOf(v, look), fromWalletId: v.fromId, toWalletId: v.toId, forItemId: goal, description: v.note.trim() });
    return d.save();
  }
  // Spending that turns out to be money lent: the entry stays, and belongs to a new debt owed to the person.
  if (isLending(v)) {
    const amount = amountOfEntry(v.amount);
    const line = newLoan(d, { side: 'owed', lender: v.lender, day: v.day, notes: '', repayBy: v.repayBy || null, plan: amountOfEntry(v.planEach) > 0 ? { amount: amountOfEntry(v.planEach), interval: v.planOften, first: firstPaymentAfter(dateOfDay(v.day)!, v.planOften), walletId: v.fromId } : null, walletId: v.fromId });
    d.setEntry(was.id, { type: 'out', day: v.day, at, month, amount, fee: chargeOf(v, look), fromWalletId: v.fromId, toWalletId: null, forItemId: line, sourceItemId: null, sourceHow: null, unplannedWhy: null, categoryId: null, description: v.note.trim(), ...inCurrency(d, { walletId: v.fromId, itemId: line, amount, day: v.day }) });
    return d.save();
  }
  const next = plainEntry(d, v, look, was);
  // A rate it already has stays with it, while the wallet and the day are the same.
  const rate = was.walletIds[0] === (next.toWalletId ?? ('fromWalletId' in next ? next.fromWalletId : null)) && was.day === v.day ? { rateToBase: was.rateToBase, rateSource: was.rateSource } : {};
  d.setEntry(was.id, { ...next, ...rate, month, at });
  return d.save();
}

/** An unplanned entry put into a basket's line (a new one, from Add to a basket): it counts as planned there. */
export async function linkEntryToItem(_uid: string, id: string, link: { itemId: string }, _ctx?: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  const e = d.entryOf(id);
  if (e.status === 'deleted') throw new Refused('The entry is not there any more, so the item was added on its own.');
  if (e.type === 'in') d.setEntry(id, { sourceItemId: link.itemId, incomeKind: null });
  else {
    investedLine(d, link.itemId);
    d.setEntry(id, { forItemId: link.itemId, unplannedWhy: null, ...plannedSource(d, link.itemId, e.day), forAmount: inCurrency(d, { walletId: e.fromWalletId, itemId: link.itemId, amount: e.amount, day: e.day }).forAmount });
  }
  return d.save();
}

/** Undo for a new line made from an entry: the entry comes back out, and the empty line goes. */
export async function undoItemFromEntry(_uid: string, id: string, link: { itemId: string }, _ctx?: CurrencyContext): Promise<void> {
  const d = new Draft();
  d.setEntry(id, { forItemId: null, forAmount: null });
  d.setItem(link.itemId, { visibility: 'deleted' });
  await d.save();
}

/** Deletes entries, each with what was recorded beside it. Undo brings them back. */
export async function deleteEntries(ids: string[]): Promise<Undo> {
  const undos: Undo[] = [];
  // In small parts: one save can only touch so many wallets and months.
  for (let n = 0; n < ids.length; n += 8) {
    const d = new Draft();
    for (const id of ids.slice(n, n + 8)) if (d.entryOf(id).status === 'active') d.removeEntry(id);
    undos.push(await d.save());
  }
  return async () => {
    for (const undo of undos.reverse()) await undo();
  };
}
