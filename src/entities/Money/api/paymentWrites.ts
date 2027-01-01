// What the Payments calendar saves: closing one line for a month, moving a
// payment to another day, and paying several at once. Each gives back Undo.

import { ALWAYS, duesOf, monthOf } from '@/src/core/ledger';
import { Refused } from '@/src/core/ledger/store';
import { convert, round2, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import type { PlannedPayment } from '../model/payments';
import { investedLine } from './basketWrites';
import { plannedSource, walletAnd } from './entryWrites';
import { moveDue, payDebt } from './debtWrites';
import { dayFromDate, Draft, inCurrency, when, type Undo } from './ledgerDraft';
import { repeats, skip } from './planDraft';
import { receivedIn } from './budgetWrites';

/** Closes one line for the month, at what is paid so far. */
export async function closePayment(_uid: string, p: PlannedPayment, _ctx?: CurrencyContext): Promise<Undo> {
  if (!p.itemId) throw new Refused('Only a basket item can be closed for a month.');
  const d = new Draft();
  const due = duesOf(d.book, d.itemOf(p.itemId), `${p.month}-31`).dues.filter((x) => x.period?.slice(0, 7) === p.month);
  for (const period of due.length ? due.map((x) => x.period!) : [p.month]) d.setChange({ kind: 'closed', itemId: p.itemId, from: period });
  return d.save();
}

/** Moves one payment to another day, in what the action saves. Into another month, that month's budget takes it. */
function postpone(d: Draft, p: PlannedPayment, to: Date): void {
  const day = dayFromDate(to);
  const i = d.itemOf(p.itemId!);
  if (!repeats(d, i)) return void d.setItem(i.id, { dueDate: day });
  const from = dayFromDate(p.date!);
  const due = duesOf(d.book, i, `${p.month}-31`).dues.find((x) => x.due === from) ?? duesOf(d.book, i, `${p.month}-31`).dues.find((x) => x.period?.slice(0, 7) === p.month);
  if (monthOf(day) === p.month || !due) return void d.setChange({ kind: 'changed', itemId: i.id, from: due?.period ?? p.month, due: day });
  // Another month: that one time of it goes there, on its own, and this month lets it go.
  if (due.period!.length === 7) skip(d, i.id, p.month);
  else d.setChange({ kind: 'skipped', itemId: i.id, from: due.period! });
  d.addItem({ ...i, id: crypto.randomUUID(), repeat: [], dueDate: day, amounts: [{ from: ALWAYS, amount: Math.max(0, Math.round((due.plan - due.paid) * 100) / 100) }], behaviour: [{ from: ALWAYS, is: i.behaviour.at(-1)?.is ?? 'at_once' }], paidBy: due.paidBy.length ? [{ from: ALWAYS, by: due.paidBy }] : [] });
}

export async function postponePayment(uid: string, p: PlannedPayment, to: Date): Promise<Undo> {
  if (p.kind === 'debt') {
    const due = { scheduledId: p.scheduledId, amount: p.amount };
    await moveDue(uid, p.debtId!, due, to);
    return () => moveDue(uid, p.debtId!, due, p.date!);
  }
  const d = new Draft();
  postpone(d, p, to);
  return d.save();
}

/** Several at once, all of them or none. */
export async function postponeAll(uid: string, moves: { payment: PlannedPayment; to: Date }[]): Promise<Undo> {
  const undos: Undo[] = [];
  for (const m of moves.filter((x) => x.payment.kind === 'debt')) undos.push(await postponePayment(uid, m.payment, m.to));
  const d = new Draft();
  for (const m of moves.filter((x) => x.payment.kind !== 'debt')) postpone(d, m.payment, m.to);
  undos.push(await d.save());
  return async () => {
    for (const undo of undos.reverse()) await undo();
  };
}

/** One line paid: an expense, or money kept or moved for it. */
async function payItem(p: PlannedPayment, from: string, date: Date, ctx: CurrencyContext): Promise<Undo> {
  const d = new Draft();
  const { walletId, explainsIds } = walletAnd(d, from, true);
  const i = d.itemOf(p.itemId!);
  const at = when(date);
  const amount = round2(convert(p.amount, ctx.display, d.currencyOf(walletId), ctx.rates));
  const into = i.toWalletId && i.toWalletId !== walletId ? i.toWalletId : walletId;
  const type = i.direction === 'out' ? 'out' : into === walletId ? 'set_aside' : 'transfer';
  if (i.direction === 'move' && type !== 'transfer') throw new Refused('Choose the wallet this money goes to first.');
  investedLine(d, i.id);
  d.addEntry({ type, ...at, month: p.month, amount, fee: type === 'transfer' ? (i.fee ?? 0) : 0, fromWalletId: walletId, toWalletId: type === 'out' ? null : into, toAmount: type === 'transfer' ? receivedIn(d, walletId, into, amount, at.day) : null, forItemId: i.id, ...plannedSource(d, i.id, at.day), explainsIds, categoryId: p.categoryId, description: p.name, ...inCurrency(d, { walletId, itemId: i.id, amount, day: at.day }) });
  return d.save();
}

export interface PayResult {
  /** The payments recorded, by key. */
  paid: string[];
  /** Why it stopped before the end, or null. */
  problem: string | null;
  undo: Undo;
}

/**
 * Pays several, one after another, each as its own entry from its wallet.
 * If one fails it stops there: those before it stay recorded, and Undo
 * takes back exactly those.
 */
export async function payAll(uid: string, rows: { payment: PlannedPayment; walletId: string }[], now: Date, ctx: CurrencyContext): Promise<PayResult> {
  const undos: Undo[] = [];
  const paid: string[] = [];
  let problem: string | null = null;
  for (const { payment: p, walletId } of rows) {
    try {
      undos.push(p.kind === 'debt' ? await payDebt(uid, p.debtId!, { amount: p.amount, date: now, walletId, note: '', scheduledId: p.scheduledId, planned: !p.scheduledId }, ctx) : await payItem(p, walletId, now, ctx));
      paid.push(p.key);
    } catch (caught) {
      problem = caught instanceof Error ? caught.message : 'Something went wrong.';
      break;
    }
  }
  return {
    paid,
    problem,
    undo: async () => {
      while (undos.length) await undos.pop()!();
    },
  };
}
