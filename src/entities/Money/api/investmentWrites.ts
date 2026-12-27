// What people do with an investment. The record says what it is and what it
// should pay (users/{uid}/investments); the money is ordinary transactions
// pointing at it, written through Dreda's own contribution code so wallets
// and monthly figures stay right. Each write gives back what Undo needs.

import { arrayRemove, arrayUnion, deleteDoc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, type Transaction } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { createTransactionWithAggregation, deleteTransactionWithAggregation, updateTransactionWithAggregation, writeTransactionContribution, type CreateTransactionInput } from '@/src/core/shared/firestore/aggregation';
import { convert, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { accountRef, bucketLineItemRef, categoryRef, investmentRef, transactionRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreInvestmentPlan, InvestmentPart } from '@/src/core/shared/firestore/types';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { runRefTransaction, setDocWithRef } from '@/src/core/shared/refs/registry';
import { firstPutIn, type CloseInvestmentWay, type InvestmentPlan, type InvestmentSource } from '../model/investments';
import type { PaymentPeriod, PutPlan } from '../model/investmentDays';

type Undo = (uid: string) => Promise<void>;

/** Returns are income in their own category; what goes in is money out in another. Made the first time. */
export const RETURNS_CATEGORY_ID = 'investment-returns';
const PUT_IN_CATEGORY_ID = 'investments';

async function ensureCategory(uid: string, part: InvestmentPart): Promise<string> {
  const out = part === 'put_in' || part === 'reinvested';
  const id = out ? PUT_IN_CATEGORY_ID : RETURNS_CATEGORY_ID;
  const ref = categoryRef(uid, id);
  if (!(await getDoc(ref)).exists()) await saveCategory(uid, id, out);
  return id;
}

const saveCategory = (uid: string, id: string, out: boolean) =>
  setDocWithRef(uid, 'category', categoryRef(uid, id), { name: out ? 'Investments' : 'Investment returns', transactionType: out ? 'Expense' : 'Income', group: null, archived: false });

export interface InvestmentMove {
  amount: number;
  date: Date;
  walletId: string;
  note: string;
}

async function entryOf(uid: string, investment: { id: string; name: string }, part: InvestmentPart, m: InvestmentMove & { due?: string | null; occurredAt?: Date; timeSource?: 'user' | 'recorded' }): Promise<CreateTransactionInput> {
  const out = part === 'put_in' || part === 'reinvested';
  const words: Record<InvestmentPart, string> = { put_in: 'Put into', reinvested: 'Reinvested in', return: 'Return from', closing: 'Came back from' };
  return {
    id: crypto.randomUUID(),
    date: m.date,
    ...(m.occurredAt ? { occurredAt: m.occurredAt, timeSource: m.timeSource } : {}),
    type: out ? 'Expense' : 'Income',
    description: m.note.trim() || `${words[part]} ${investment.name}`,
    accountId: m.walletId,
    categoryId: await ensureCategory(uid, part),
    amount: m.amount,
    direction: out ? 'Outflow' : 'Inflow',
    incomeSubtype: out ? null : 'other',
    investment: { id: investment.id, part, due: m.due ?? null },
    createdBy: uid,
  };
}

export interface InvestmentDraft {
  name: string;
  runBy: string;
  notes: string;
  amount: number;
  startDate: Date;
  walletId: string | null;
  endDate: Date | null;
  capitalBackOn: Date | null;
  /** It was running before it was added: no wallet moves, and this much had already come back. */
  already: { returned: number } | null;
  plan: InvestmentPlan | null;
  /** Past days said to be missed, and the ones settled without an entry. New investments only. */
  missed?: string[];
  settled?: SettledReturn[];
}

/** A past return already in the wallets' balances, or (0) covered by a bigger one. */
export type SettledReturn = { due: string; amount: number };

const stamp = (d: Date | null) => (d ? Timestamp.fromDate(d) : null);
const storedPlan = (p: InvestmentPlan | null): FirestoreInvestmentPlan | null => p && { mode: p.mode, value: p.value, every: p.every, first: Timestamp.fromDate(p.first), from: Timestamp.fromDate(p.from), walletId: p.walletId };

const fieldsOf = (d: InvestmentDraft) => ({
  name: d.name.trim(),
  runBy: d.runBy.trim(),
  notes: d.notes.trim(),
  startDate: Timestamp.fromDate(d.startDate),
  endDate: stamp(d.endDate),
  capitalBackOn: stamp(d.capitalBackOn),
  opening: d.already ? { putIn: d.amount, returned: d.already.returned, walletId: d.walletId } : null,
  plan: storedPlan(d.plan),
  updatedAt: serverTimestamp() as Timestamp,
});

/** A new investment, and the money leaving its wallet when it starts now, together. */
async function addInvestmentWrite(uid: string, d: InvestmentDraft, ctx: CurrencyContext): Promise<string> {
  const id = crypto.randomUUID();
  if (!d.already && !d.walletId) throw new Error('Choose the wallet it is paid from.');
  const money = d.already ? null : await entryOf(uid, { id, name: d.name.trim() }, 'put_in', { amount: d.amount, date: d.startDate, walletId: d.walletId!, note: '' });
  await withEntry(uid, money, ctx, (tx) => tx.set(investmentRef(uid, id), { ...fieldsOf(d), currency: ctx.base, missed: d.missed ?? [], settled: d.settled ?? [], closed: null, createdAt: serverTimestamp() as Timestamp }));
  return id;
}
export const addInvestment = guardWrite('addInvestment', addInvestmentWrite);

/** An entry and a change to the investment in one go: both are saved, or neither. */
async function withEntry(uid: string, money: CreateTransactionInput | null, ctx: CurrencyContext, change: (tx: Transaction) => void): Promise<void> {
  await runRefTransaction(getFirebaseFirestore(), async (tx) => {
    const account = money ? await tx.get(accountRef(uid, money.accountId)) : null;
    if (money) writeTransactionContribution(tx, uid, money, account!.data(), ctx);
    change(tx);
  });
}

/** Saves an edited investment. Its first money in follows when the amount, day or wallet changed. */
export async function editInvestment(uid: string, before: InvestmentSource, d: InvestmentDraft, ctx: CurrencyContext): Promise<void> {
  const first = before.opening ? null : firstPutIn(before);
  if (first && d.walletId && (Math.abs(first.amount - d.amount) > 0.005 || first.walletId !== d.walletId || first.date.toDateString() !== d.startDate.toDateString())) {
    const note = first.note === `Put into ${before.name}` ? `Put into ${d.name.trim()}` : first.note;
    // An expense of an investment basket keeps the category its item gave it.
    const saved = first.paid?.item ? (await getDoc(transactionRef(uid, first.id))).data() : undefined;
    await updateTransactionWithAggregation(uid, { id: first.id, date: d.startDate, type: 'Expense', description: note, accountId: d.walletId, categoryId: saved ? (saved.categoryId ?? null) : await ensureCategory(uid, 'put_in'), amount: d.amount, direction: 'Outflow' }, ctx);
  }
  // Nothing was put in yet (James, 25 December 2026): the amount typed now is
  // the money put in. From a wallet it is an entry; with no wallet it went in
  // before Dredda, and no wallet moves.
  const nothingYet = !before.opening && !first && !before.entries.some((e) => e.part === 'put_in' || e.part === 'reinvested');
  if (nothingYet && d.amount > 0.004 && !d.already) {
    if (d.walletId) await putMoreIn(uid, { id: before.id, name: d.name.trim(), basketItem: before.basketItem }, 'put_in', { amount: d.amount, date: d.startDate, walletId: d.walletId, note: '' }, ctx);
    else {
      await updateDoc(investmentRef(uid, before.id), { ...fieldsOf(d), opening: { putIn: d.amount, returned: 0, walletId: null } });
      return;
    }
  }
  await updateDoc(investmentRef(uid, before.id), fieldsOf(d));
}

const takeBack =
  (id: string, ctx: CurrencyContext): Undo =>
  (uid) =>
    deleteTransactionWithAggregation(uid, id, ctx);

/** Money that came back, against the day it was expected (or none, for an extra one). */
export async function recordReturn(uid: string, investment: { id: string; name: string }, m: InvestmentMove & { due: string | null; occurredAt?: Date; timeSource?: 'user' | 'recorded' }, ctx: CurrencyContext): Promise<Undo> {
  const money = await entryOf(uid, investment, 'return', m);
  await createTransactionWithAggregation(money, ctx);
  return takeBack(money.id, ctx);
}

export interface PastReturn {
  due: string;
  amount: number;
  date: Date;
  walletId: string;
}

/** Past returns that came in and were never recorded, each as its own entry on its own day. */
export async function recordPastReturns(uid: string, investment: { id: string; name: string }, list: PastReturn[], ctx: CurrencyContext): Promise<Undo> {
  const made: string[] = [];
  const undo: Undo = async (u) => {
    for (const id of [...made].reverse()) await deleteTransactionWithAggregation(u, id, ctx);
  };
  try {
    for (let i = 0; i < list.length; i += 40) {
      const entries: CreateTransactionInput[] = [];
      for (const r of list.slice(i, i + 40)) entries.push(await entryOf(uid, investment, 'return', { ...r, note: '' }));
      await runRefTransaction(getFirebaseFirestore(), async (tx) => {
        const ids = [...new Set(entries.map((e) => e.accountId))];
        const wallets = new Map(await Promise.all(ids.map(async (id) => [id, (await tx.get(accountRef(uid, id))).data()] as const)));
        for (const e of entries) writeTransactionContribution(tx, uid, e, wallets.get(e.accountId), ctx);
      });
      made.push(...entries.map((e) => e.id));
    }
  } catch (caught) {
    await undo(uid);
    throw caught;
  }
  return undo;
}

/** Sorts out an investment's late returns in one go: the ones that came in, and the ones that never will. */
export async function catchUpReturns(uid: string, investment: { id: string; name: string }, past: { add: PastReturn[]; settled: SettledReturn[]; missed: string[] }, ctx: CurrencyContext): Promise<Undo> {
  const undo = await recordPastReturns(uid, investment, past.add, ctx);
  const change = (u: string, way: typeof arrayUnion) =>
    updateDoc(investmentRef(u, investment.id), {
      ...(past.missed.length ? { missed: way(...past.missed) } : {}),
      ...(past.settled.length ? { settled: way(...past.settled) } : {}),
      updatedAt: serverTimestamp(),
    });
  await change(uid, arrayUnion);
  return async (u) => {
    await change(u, arrayRemove);
    await undo(u);
  };
}

/** A past return settled without an entry is expected again. */
export async function unsettleReturn(uid: string, id: string, due: string): Promise<void> {
  const settled = (await getDoc(investmentRef(uid, id))).data()?.settled ?? [];
  await updateDoc(investmentRef(uid, id), { settled: settled.filter((s) => s.due !== due), updatedAt: serverTimestamp() });
}

/** More money in: fresh from a wallet, or its own returns going back in. Fresh money for a basket's investment counts in its basket item.
 *  `covers`: the due days one payment pays for (Payments over time). */
export async function putMoreIn(uid: string, investment: { id: string; name: string; basketItem?: { bucketId: string; itemId: string } | null }, part: 'put_in' | 'reinvested', m: InvestmentMove, ctx: CurrencyContext, covers?: string[]): Promise<Undo> {
  const money = await entryOf(uid, investment, part, m);
  const link = part === 'put_in' ? investment.basketItem : null;
  const item = link ? (await getDoc(bucketLineItemRef(uid, link.bucketId, link.itemId))).data() : undefined;
  await createTransactionWithAggregation(link && item ? { ...money, categoryId: item.categoryId || money.categoryId, bucketItem: link } : money, ctx);
  if (covers?.length) await updateDoc(investmentRef(uid, investment.id), { covers: arrayUnion({ entryId: money.id, days: covers }), updatedAt: serverTimestamp() });
  return takeBack(money.id, ctx);
}

// ---- Payments over time (design: Investments, section 6) ----

/** The schedule money goes in on, and every stretch marked, saved together. Null stops the schedule. */
export async function saveSchedule(uid: string, id: string, plan: PutPlan | null, periods: PaymentPeriod[], ctx: CurrencyContext, currency: string): Promise<void> {
  // Amounts are typed in the currency shown; the record keeps its own.
  const back = (n: number) => (currency === ctx.display ? n : convert(n, ctx.display, currency, ctx.rates));
  await updateDoc(investmentRef(uid, id), {
    putPlan: plan ? { amounts: plan.amounts.map((a) => ({ from: a.from, amount: back(a.amount) })), every: plan.every, first: Timestamp.fromDate(plan.first), walletId: plan.walletId } : null,
    periods,
    updatedAt: serverTimestamp(),
  });
}

/** Marks a stretch as missed or paid before Dredda. Where it overlaps an older one, it wins. */
export async function addPeriod(uid: string, id: string, period: PaymentPeriod): Promise<Undo> {
  const ref = investmentRef(uid, id);
  const periods = ((await getDoc(ref)).data()?.periods ?? []).filter((p) => p.id !== period.id);
  await updateDoc(ref, { periods: [...periods, period], updatedAt: serverTimestamp() });
  return (u) => removePeriod(u, id, period.id);
}

export async function removePeriod(uid: string, id: string, periodId: string): Promise<void> {
  const ref = investmentRef(uid, id);
  const periods = (await getDoc(ref)).data()?.periods ?? [];
  await updateDoc(ref, { periods: periods.filter((p) => p.id !== periodId), updatedAt: serverTimestamp() });
}

/** Takes one of its entries back; the wallet follows. */
export const removeInvestmentEntry = deleteTransactionWithAggregation;

/** A return that will not come: it stops showing as overdue. */
export async function markMissed(uid: string, id: string, due: string): Promise<Undo> {
  await updateDoc(investmentRef(uid, id), { missed: arrayUnion(due), updatedAt: serverTimestamp() });
  return (u) => unmarkMissed(u, id, due);
}

export async function unmarkMissed(uid: string, id: string, due: string): Promise<void> {
  await updateDoc(investmentRef(uid, id), { missed: arrayRemove(due), updatedAt: serverTimestamp() });
}

/** Closes it, with what came back going into a wallet. Undo puts it back. */
export async function closeInvestment(uid: string, investment: { id: string; name: string }, c: { way: CloseInvestmentWay; amount: number; date: Date; walletId: string | null }, ctx: CurrencyContext): Promise<Undo> {
  const money = c.amount > 0 && c.walletId ? await entryOf(uid, investment, 'closing', { amount: c.amount, date: c.date, walletId: c.walletId, note: '' }) : null;
  await withEntry(uid, money, ctx, (tx) => tx.update(investmentRef(uid, investment.id), { closed: { way: c.way, date: Timestamp.fromDate(c.date) }, updatedAt: serverTimestamp() }));
  return async (u) => {
    if (money) await deleteTransactionWithAggregation(u, money.id, ctx);
    await updateDoc(investmentRef(u, investment.id), { closed: null, updatedAt: serverTimestamp() });
  };
}

/** Deletes the investment and its plan. Every entry stays in Transactions. */
export const removeInvestment = (uid: string, id: string) => deleteDoc(investmentRef(uid, id));

// ---- From an expense already recorded (James, 25 December 2026) ----

/** Counts an expense already recorded as money put into an investment. No wallet moves: the money left when it was recorded. */
export async function linkExpenseToInvestment(uid: string, investmentId: string, transactionId: string): Promise<Undo> {
  await updateDoc(transactionRef(uid, transactionId), { linkedInvestmentId: investmentId, investmentPart: 'put_in', investmentDue: null, updatedAt: serverTimestamp() } as never);
  return (u) => unlinkExpense(u, transactionId);
}

export async function unlinkExpense(uid: string, transactionId: string): Promise<void> {
  await updateDoc(transactionRef(uid, transactionId), { linkedInvestmentId: null, investmentPart: null, investmentDue: null, updatedAt: serverTimestamp() } as never);
}

/** A new investment whose money put in is an expense already recorded. */
export async function investmentFromExpense(
  uid: string,
  expense: { id: string; date: Date },
  d: { name: string; runBy: string; notes: string; plan: InvestmentPlan | null },
  ctx: CurrencyContext,
): Promise<{ id: string; undo: Undo }> {
  const id = crypto.randomUUID();
  const draft: InvestmentDraft = { name: d.name, runBy: d.runBy, notes: d.notes, amount: 0, startDate: expense.date, walletId: null, endDate: null, capitalBackOn: null, already: null, plan: d.plan };
  await setDoc(investmentRef(uid, id), { ...fieldsOf(draft), currency: ctx.base, missed: [], settled: [], closed: null, createdAt: serverTimestamp() as Timestamp } as never);
  await linkExpenseToInvestment(uid, id, expense.id);
  return {
    id,
    undo: async (u) => {
      await unlinkExpense(u, expense.id);
      await deleteDoc(investmentRef(u, id));
    },
  };
}

/** An investment's entry changed in place (James, 27 December 2026): its
 *  amount, day, wallet or note. Wallets and months follow, as for any edit. */
export async function editInvestmentEntry(uid: string, entryId: string, m: { amount: number; date: Date; walletId: string; note: string }, ctx: CurrencyContext): Promise<void> {
  const saved = (await getDoc(transactionRef(uid, entryId))).data();
  if (!saved) throw new Error('This entry is not there any more.');
  await updateTransactionWithAggregation(
    uid,
    { id: entryId, date: m.date, type: saved.type, description: m.note.trim(), accountId: m.walletId, categoryId: saved.categoryId ?? null, amount: m.amount, direction: saved.direction },
    ctx,
  );
}
