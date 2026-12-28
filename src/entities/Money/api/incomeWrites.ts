// What people do with an income: say what it pays for, note money that
// might come in, record it once it arrives, stop it, or make it an
// investment. Links, amounts and loans go through Dreda's own writes
// (src/core/shared/firestore). Each write gives back what Undo needs.

import { doc, getDoc, getDocs, query, serverTimestamp, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';
import { getFirebaseFirestore } from '@/src/core/shared/config/firebaseClient';
import { assignTransactionToItem, createTransactionWithAggregation, deleteBucketLineItemPermanently, deleteTransactionWithAggregation } from '@/src/core/shared/firestore/aggregation';
import { editMonthLine, restoreItem, retireItem } from '@/src/core/shared/firestore/bucketBudget';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { linkItems } from '@/src/core/shared/firestore/funding';
import { createIncomeLine, getIncomeLine, saveIncomeLine, setIncomeLinePlan } from '@/src/core/shared/firestore/incomeLines';
import { changePlannedDebtDate, createPlannedDebt, deletePlannedDebt, markPlannedDebtNotHappened, recordPlannedDebtIncome, resolveFunded } from '@/src/core/shared/firestore/plannedDebt';
import { bucketLineItemRef, debtRef, incomeLineRef, transactionRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import type { PlannedDebtConfidence } from '@/src/core/shared/firestore/types';
import { guardWrite } from '@/src/core/shared/firestore/writeGuard';
import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import { investmentLineKey } from '@/src/core/shared/budget/otherIncome';
import { loanName } from '../model/debts';
import { changeFor, fitRepayments, forLine, storedShares, type PlanChange, type PlanItem } from '../model/incomePlanning';
import { addInvestment, recordPastReturns, removeInvestment, type InvestmentDraft, type PastReturn } from './investmentWrites';
import { deleteItem } from './itemVisibility';

type Undo = (uid: string) => Promise<void>;
export type PlanScope = 'month' | 'future';

const asPicks = (list: { item: PlanItem; entries: PlanChange['entries'] }[]) => list.map(({ item, entries }) => ({ bucketId: item.bucketId, itemId: item.itemId, recurring: item.recurring, entries }));
/** The items paid for as they were before. */
const before = (changes: PlanChange[]) => asPicks(changes.map(({ item }) => ({ item, entries: storedShares(item.funding, item.planned) })));

/** Saves what an income pays for: this month only, or from this month on, until a month when one is given. */
export async function saveIncomePlan(uid: string, input: { month: string; scope: PlanScope; until: string | null; changes: PlanChange[] }): Promise<Undo> {
  const { month, scope, until, changes } = input;
  const raised = changes.filter((c) => c.raiseTo !== null);
  const current = (i: PlanItem) => ({ amount: i.planned, due: i.dueDates[0] ?? i.due, recurring: i.recurring });
  for (const c of raised) await editMonthLine(uid, c.item.bucketId, c.item.itemId, month, { amount: c.raiseTo! }, scope, current(c.item));
  await linkItems(uid, month, asPicks(changes), scope);
  // After the last month, everything is as it was. A one-time item has no later months.
  const later = until && scope === 'future' ? addMonths(until, 1) : null;
  const repeating = changes.filter((c) => c.item.recurring);
  if (later) {
    for (const c of repeating) if (c.raiseTo !== null) await editMonthLine(uid, c.item.bucketId, c.item.itemId, later, { amount: c.item.planned }, 'future', current(c.item));
    await linkItems(uid, later, before(repeating), 'future');
  }
  return async (u) => {
    for (const c of raised) await editMonthLine(u, c.item.bucketId, c.item.itemId, month, { amount: c.item.planned }, scope, current(c.item));
    await linkItems(u, month, before(changes), scope);
  };
}

/** Stands for an income that is not saved yet, in the plan typed for it. */
export const NEW_LINE = 'new-income';

export interface ForecastDraft {
  amount: number;
  date: Date;
  walletId: string | null;
  confidence: PlannedDebtConfidence;
  /** What it would pay for, with NEW_LINE as its income. */
  changes: PlanChange[];
}

/** Links a new forecast to what it would pay for, in its month only. */
const planForecast = async (uid: string, lineId: string, d: ForecastDraft) => {
  if (d.changes.length) await saveIncomePlan(uid, { month: monthKeyOf(d.date), scope: 'month', until: null, changes: forLine(d.changes, NEW_LINE, lineId) });
};

/** A loan that might come in: nothing is owed and nothing is counted until it arrives. */
async function addLoanForecastWrite(uid: string, d: ForecastDraft & { lender: string; repayments: { date: Date; amount: number }[] }, ctx: CurrencyContext): Promise<string> {
  const { debtId } = await createPlannedDebt(uid, {
    name: loanName('', d.lender),
    lender: d.lender,
    notes: '',
    expectedAmount: d.amount,
    expectedDate: d.date,
    walletId: d.walletId,
    confidence: d.confidence,
    currency: ctx.base,
    plannedRepayments: d.repayments,
    purpose: { kind: 'later' },
  });
  const key = debtFundingKey(debtId);
  await planForecast(uid, key, d);
  return key;
}
export const addLoanForecast = guardWrite('addLoanForecast', addLoanForecastWrite);

/** Any other money that might come in: an income of its own, marked as a forecast. */
async function addIncomeForecastWrite(uid: string, d: ForecastDraft & { name: string }, ctx: CurrencyContext): Promise<string> {
  const id = await createIncomeLine(uid, {
    name: d.name,
    kind: 'other',
    mode: 'lump_sum',
    amount: d.amount,
    trickleEvery: null,
    trickleAmount: null,
    cadence: 'Once',
    expectedOn: d.date,
    walletId: d.walletId ?? '',
    currency: ctx.base,
    linkedExpenseId: null,
    forecast: { state: 'planned', confidence: d.confidence },
  });
  await planForecast(uid, id, d);
  return id;
}
export const addIncomeForecast = guardWrite('addIncomeForecast', addIncomeForecastWrite);

const pickOf = (i: PlanItem) => ({ bucketId: i.bucketId, itemId: i.itemId, due: i.dueDates[0] ?? i.due, recurring: i.recurring });

const oneTime = (items: PlanItem[]) => items.filter((i) => !i.recurring && i.actual <= 0.5);
/** After a forecast moved to another month: what repeats stays where it is, and waits for it no more. The one-time things move with their links. */
const freeRepeating = (uid: string, id: string, month: string, items: PlanItem[]) => linkItems(uid, month, asPicks(items.filter((i) => i.recurring).map((i) => changeFor(i, id, 0))), 'month');

/** It arrived: the money goes into the wallet, a loan becomes a debt, and its plan is fitted to what came. */
export async function forecastArrived(
  uid: string,
  f: { debtId: string | null; id: string; name: string; expectedOn: Date; repayments: { date: Date; amount: number }[] },
  got: { amount: number; date: Date; walletId: string },
  plan: { items: PlanItem[]; changes: PlanChange[] },
  ctx: CurrencyContext,
): Promise<void> {
  const planned = monthKeyOf(f.expectedOn);
  if (plan.changes.length) await saveIncomePlan(uid, { month: planned, scope: 'month', until: null, changes: plan.changes });
  if (f.debtId) {
    // A later month: the one-time things it pays for move there with it.
    if (monthKeyOf(got.date) > planned) {
      await changePlannedDebtDate(uid, f.debtId, got.date, oneTime(plan.items).map(pickOf));
      await freeRepeating(uid, f.id, planned, plan.items);
    }
    if (f.repayments.length) await updateDoc(debtRef(uid, f.debtId), { plannedRepayments: fitRepayments(f.repayments, got.amount).map((r) => ({ date: Timestamp.fromDate(r.date), amount: r.amount })) });
    await recordPlannedDebtIncome(uid, f.debtId, { amount: got.amount, date: got.date, accountId: got.walletId }, ctx);
    return;
  }
  if (monthKeyOf(got.date) > planned) {
    await resolveFunded(uid, planned, oneTime(plan.items).map((i) => ({ ...pickOf(i), choice: { kind: 'postpone' as const, month: monthKeyOf(got.date) } })));
    await freeRepeating(uid, f.id, planned, plan.items);
  }
  // It stops being a forecast first: if the entry then fails, the page still shows it as expected.
  await updateDoc(incomeLineRef(uid, f.id), { forecast: null, amount: got.amount, expectedOn: Timestamp.fromDate(got.date), walletId: got.walletId, updatedAt: serverTimestamp() });
  await createTransactionWithAggregation(
    { id: doc(transactionsRef(uid)).id, date: got.date, type: 'Income', description: f.name, accountId: got.walletId, categoryId: null, amount: got.amount, direction: 'Inflow', createdBy: uid, incomeSubtype: 'other', incomeLineId: f.id },
    ctx,
  );
}

/** It comes later: its day changes, and the one-time things it pays for move with it. */
export async function forecastLater(uid: string, f: { debtId: string | null; id: string; expectedOn: Date }, to: Date, items: PlanItem[]): Promise<void> {
  const from = monthKeyOf(f.expectedOn);
  const month = monthKeyOf(to);
  if (f.debtId) {
    await changePlannedDebtDate(uid, f.debtId, to, month === from ? null : oneTime(items).map(pickOf));
    if (month !== from) await freeRepeating(uid, f.id, from, items);
    return;
  }
  await updateDoc(incomeLineRef(uid, f.id), { expectedOn: Timestamp.fromDate(to), updatedAt: serverTimestamp() });
  if (month === from) return;
  await resolveFunded(uid, from, oneTime(items).map((i) => ({ ...pickOf(i), choice: { kind: 'postpone' as const, month } })));
  await freeRepeating(uid, f.id, from, items);
}

/** It is not coming. What it would have paid for stays, waiting for another income, or comes out for that month. */
export async function forecastNotComing(uid: string, f: { debtId: string | null; id: string; expectedOn: Date }, plan: { changes: PlanChange[]; takeOut: boolean }): Promise<void> {
  const month = monthKeyOf(f.expectedOn);
  await linkItems(uid, month, asPicks(plan.changes), 'month');
  if (plan.takeOut) await resolveFunded(uid, month, plan.changes.map((c) => ({ ...pickOf(c.item), choice: { kind: 'retire' as const } })));
  if (f.debtId) await markPlannedDebtNotHappened(uid, f.debtId);
  else await updateDoc(incomeLineRef(uid, f.id), { 'forecast.state': 'not_happened', updatedAt: serverTimestamp() });
}

/** Stops an income after a month. What came in stays. */
export async function stopIncome(uid: string, income: { id: string; bucketId: string | null; amount: number }, lastMonth: string): Promise<Undo> {
  if (income.bucketId) {
    await retireItem(uid, income.bucketId, income.id, lastMonth);
    return (u) => restoreItem(u, income.bucketId!, income.id);
  }
  const next = addMonths(lastMonth, 1);
  await setIncomeLinePlan(uid, income.id, next, 0, 'future');
  return (u) => setIncomeLinePlan(u, income.id, next, income.amount, 'future');
}

/**
 * An income becomes an investment. The investment is made with what was put
 * in; the money that already came in can count as its returns; from `from`
 * on its plan is paid by the investment, and the old income stops the month
 * before. Wallets and past entries keep their amounts.
 */
export async function turnIntoInvestment(
  uid: string,
  income: { id: string; bucketId: string | null; amount: number },
  input: {
    draft: InvestmentDraft;
    countPast: boolean;
    /** The expected day each past payment answers (model/pastReturns.ts); one with none is an extra. */
    answers?: Map<string, string>;
    /** Past returns that came in and were never recorded, for a wallet. */
    add?: PastReturn[];
    from: string;
    plan: PlanItem[];
  },
  ctx: CurrencyContext,
): Promise<{ id: string; undo: Undo }> {
  const db = getFirebaseFirestore();
  const id = await addInvestment(uid, input.draft, ctx);
  const key = investmentLineKey(id);

  const past = input.countPast ? (await getDocs(query(transactionsRef(uid), where(income.bucketId ? 'bucketItem.itemId' : 'incomeLineId', '==', income.id)))).docs.filter((d) => d.data().type === 'Income' && !d.data().linkedInvestmentId) : [];
  const mark = async (fields: (id: string) => Record<string, unknown>) => {
    for (let i = 0; i < past.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of past.slice(i, i + 400)) batch.update(transactionRef(uid, d.id), fields(d.id));
      await batch.commit();
    }
  };
  await mark((t) => ({ linkedInvestmentId: id, investmentPart: 'return', investmentDue: input.answers?.get(t) ?? null, updatedAt: serverTimestamp() }));
  const added = await recordPastReturns(uid, { id, name: input.draft.name.trim() }, input.add ?? [], ctx);

  const moved = input.plan.map((item) => ({ item, entries: storedShares(item.funding.map((f) => (f.lineId === income.id ? { ...f, lineId: key } : f)), item.planned) }));
  await linkItems(uid, input.from, asPicks(moved), 'future');
  const restart = await stopIncome(uid, income, addMonths(input.from, -1));
  return {
    id,
    undo: async (u) => {
      await restart(u);
      await linkItems(u, input.from, asPicks(input.plan.map((item) => ({ item, entries: storedShares(item.funding, item.planned) }))), 'future');
      await added(u);
      await mark(() => ({ linkedInvestmentId: null, investmentPart: null, investmentDue: null, updatedAt: serverTimestamp() }));
      const made = await getDocs(query(transactionsRef(u), where('linkedInvestmentId', '==', id)));
      for (const d of made.docs) if (d.data().investmentPart === 'put_in') await deleteTransactionWithAggregation(u, d.id, ctx);
      await removeInvestment(u, id);
    },
  };
}

/** What Edit income changes on an income kept outside baskets (issue 25). */
export interface IncomeLineEdit {
  name: string;
  amount: number;
  /** One time (on `expectedOn`) or every month (on its day). */
  often: 'once' | 'month';
  expectedOn: Date | null;
  walletId: string;
}

/** Edits an income kept outside baskets. Months with their own amount keep it. */
export async function editIncomeLine(uid: string, id: string, edit: IncomeLineEdit): Promise<void> {
  const line = await getIncomeLine(uid, id);
  if (!line) throw new Error('This income was not found.');
  await saveIncomeLine(
    uid,
    id,
    {
      name: edit.name,
      kind: line.kind,
      mode: line.mode,
      amount: line.mode === 'trickle' ? line.amount : edit.amount,
      trickleEvery: line.trickleEvery,
      trickleAmount: line.mode === 'trickle' ? edit.amount : line.trickleAmount,
      cadence: edit.often === 'once' ? 'Once' : 'Monthly',
      expectedOn: edit.expectedOn,
      walletId: edit.walletId,
      currency: line.currency,
      linkedExpenseId: line.linkedExpenseId,
    },
    line.legacyBucketId,
  );
}

/**
 * Archives an income that money was recorded against (issue 25): it stops
 * after the last month money came in (never later than this month), so it
 * leaves the months ahead and moves to Stopped, and what came in stays.
 */
export async function archiveIncome(uid: string, income: { id: string; bucketId: string | null; amount: number }, lastIn: Date | null, now: Date): Promise<Undo> {
  const current = monthKeyOf(now);
  const last = lastIn ? monthKeyOf(lastIn) : addMonths(current, -1);
  return stopIncome(uid, income, last > current ? current : last);
}

/**
 * Deletes an income set up by mistake (issue 25). Only when nothing was
 * recorded against it; then its basket item goes for good, and the income
 * line of the same id, which used to take its place, is archived (income
 * lines are never deleted), so it leaves every month.
 */
export async function deleteIncome(uid: string, income: { id: string; bucketId: string | null }): Promise<void> {
  const [byLine, byItem, moves] = await Promise.all([
    getDocs(query(transactionsRef(uid), where('incomeLineId', '==', income.id))),
    getDocs(query(transactionsRef(uid), where('bucketItem.itemId', '==', income.id))),
    getDocs(query(transfersRef(uid), where('bucketItem.itemId', '==', income.id))),
  ]);
  if (!byLine.empty || !byItem.empty || !moves.empty) throw new Error('Money was recorded against this income. Stop it instead.');
  if (income.bucketId && (await getDoc(bucketLineItemRef(uid, income.bucketId, income.id))).exists()) await deleteBucketLineItemPermanently(uid, income.bucketId, income.id);
  if ((await getDoc(incomeLineRef(uid, income.id))).exists()) await updateDoc(incomeLineRef(uid, income.id), { archived: true, updatedAt: serverTimestamp() });
}

/** Removes a forecast added by mistake. What it would have paid for waits for another income. */
export async function archiveForecast(uid: string, f: { debtId: string | null; id: string; date: Date }, items: PlanItem[], ctx: CurrencyContext): Promise<void> {
  await linkItems(uid, monthKeyOf(f.date), asPicks(items.map((i) => changeFor(i, f.id, 0))), 'month');
  if (f.debtId) await deletePlannedDebt(uid, f.debtId, [], ctx);
  else await updateDoc(incomeLineRef(uid, f.id), { archived: true, updatedAt: serverTimestamp() });
}

/**
 * Joins an income into an investment that already exists (James, 28
 * December 2026: Blvrd, an income, and Blvrd 1, the investment made for the
 * same money, were counted twice). Every payment that came in from the
 * income becomes a return of the investment (on the due day `answers` gives,
 * or an extra one), what the income was paying for is paid by the
 * investment from `from` on, and the income is deleted (hidden, when
 * something stays linked to it). Payments already linked to an investment
 * are left alone. Cannot be undone.
 */
export async function joinIncomeIntoInvestment(
  uid: string,
  income: { id: string; bucketId: string | null },
  investmentId: string,
  input: { answers: Map<string, string>; from: string; plan: PlanItem[] },
  ctx: CurrencyContext,
): Promise<{ moved: number }> {
  const [byItem, byLine] = await Promise.all([
    getDocs(query(transactionsRef(uid), where('bucketItem.itemId', '==', income.id))),
    getDocs(query(transactionsRef(uid), where('incomeLineId', '==', income.id))),
  ]);
  const seen = new Map([...byItem.docs, ...byLine.docs].map((d) => [d.id, d]));
  const past = [...seen.values()].filter((d) => d.data().type === 'Income' && !d.data().linkedInvestmentId);
  for (const d of past) {
    const t = d.data();
    // Out of the income first (so its basket item no longer counts it), then a return of the investment.
    if (t.bucketItem) await assignTransactionToItem(uid, { ...t, id: d.id }, null, ctx);
    await updateDoc(transactionRef(uid, d.id), { incomeLineId: null, linkedInvestmentId: investmentId, investmentPart: 'return', investmentDue: input.answers.get(d.id) ?? null, updatedAt: serverTimestamp() });
  }
  const key = investmentLineKey(investmentId);
  const moved = input.plan.map((item) => ({ item, entries: storedShares(item.funding.map((f) => (f.lineId === income.id ? { ...f, lineId: key } : f)), item.planned) }));
  if (moved.length) await linkItems(uid, input.from, asPicks(moved), 'future');
  await deleteItem(uid, income.bucketId, income.id);
  return { moved: past.length };
}
