// What people do with a debt, on Dreda's own writes (src/core/shared/
// firestore): adding and changing one, paying it back, planning payments,
// closing it and deleting it. Each gives back what Undo needs.

import { getDoc } from 'firebase/firestore';
import { createDebt, deleteBucketLineItemPermanently, deleteRepayment, recalcBucketTotals, recordRepayment, type CreateDebtInput, type DebtInterestInput } from '@/src/core/shared/firestore/aggregation';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import {
  changeDebtWalletEffect,
  deleteDebt,
  reopenDebt,
  settleDebt,
  updateDebtDetails,
  updateDebtInterest,
  updateDebtPlan,
} from '@/src/core/shared/firestore/debtWrites';
import { deleteScheduledRepayment, planLikeOf, recordScheduledLine, REPAYMENTS_BASKET_ID, saveScheduledRepayment, syncScheduledLines } from '@/src/core/shared/firestore/debtSchedule';
import { recordsOn } from './itemVisibility';
import { createPlannedDebt, deletePlannedDebt, linkPlannedItems, markPlannedDebtNotHappened, recordPlannedDebtIncome, unlinkPlannedItem } from '@/src/core/shared/firestore/plannedDebt';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import type { LoanPick } from '../model/loanPurpose';
import { plannedRepaymentFor } from '../model/paymentLinks';
import { bucketLineItemRef, debtRef } from '@/src/core/shared/firestore/refs';
import type { DebtPaidFrom, FirestoreDebt, FirestoreScheduledRepayment } from '@/src/core/shared/firestore/types';
import type { PlanInterval } from '@/src/core/viewmodels/debt';
import { amount as say } from '../model/format';
import { loanName, type CloseWay, type DebtSide } from '../model/debts';

type Undo = (uid: string) => Promise<void>;

async function readDebt(uid: string, id: string): Promise<FirestoreDebt> {
  const data = (await getDoc(debtRef(uid, id))).data();
  if (!data) throw new Error('This debt no longer exists.');
  return { ...data, id };
}

export interface DebtPlanDraft {
  amount: number;
  interval: PlanInterval;
  first: Date;
  walletId: string | null;
}

export interface DebtDraft {
  side: DebtSide;
  amount: number;
  name: string;
  lender: string;
  date: Date;
  walletId: string | null;
  repayBy: Date | null;
  notes: string;
  interest: Omit<DebtInterestInput, 'startDate'> | null;
  plan: DebtPlanDraft | null;
}

const fromWallet = (id: string | null) => (id ? { kind: 'account' as const, accountId: id } : null);
/** The note on the dated repayment that stands for "Repay by": all of what is left on that day. */
const REPAY_BY = 'Repay by';

const everythingOn = (date: Date, walletId: string | null, id?: string) => ({ id, date, amountMode: 'everything' as const, amount: null, paidFrom: fromWallet(walletId), automation: 'off' as const, note: REPAY_BY });

/** A new debt, with its money going into (or out of) a wallet when one is chosen. */
export async function addDebt(uid: string, d: DebtDraft, ctx: CurrencyContext, credit?: CreateDebtInput['credit']): Promise<string> {
  const id = await createDebt(
    uid,
    {
      name: loanName(d.name, d.lender, d.side),
      direction: d.side,
      description: '',
      debtType: d.walletId ? 'cash' : 'existing',
      accountId: d.walletId,
      principalAmount: d.amount,
      currency: ctx.base,
      priority: 'medium',
      startDate: d.date,
      notes: d.notes.trim(),
      lender: d.lender.trim(),
      recurring: d.plan ? { amount: d.plan.amount, interval: d.plan.interval, nextPaymentDate: d.plan.first, paidFrom: fromWallet(d.plan.walletId), automation: 'off' } : null,
      interest: d.interest,
      credit,
    },
    ctx,
  );
  if (d.repayBy) await saveScheduledRepayment(uid, id, everythingOn(d.repayBy, d.plan?.walletId ?? d.walletId), say);
  return id;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Saves an edited debt. The amount is only changed before the first repayment (the form locks it). */
export async function editDebt(uid: string, id: string, d: DebtDraft, ctx: CurrencyContext): Promise<void> {
  const before = await readDebt(uid, id);
  const had = before.debtType === 'cash' ? (before.accountId ?? null) : null;
  const amountChanged = Math.abs(before.principalAmount - d.amount) > 0.005;
  const dateChanged = !sameDay(before.startDate.toDate(), d.date);
  if (had && !d.walletId) await changeDebtWalletEffect(uid, id, { kind: 'toRecordOnly', repayments: 'keep' }, ctx, say);
  if (!had && d.walletId) await changeDebtWalletEffect(uid, id, { kind: 'toCash', accountId: d.walletId, receivedOn: d.date, repayments: { fromAccounts: false } }, ctx, say);
  const movedWallet = had && d.walletId && had !== d.walletId;
  if (amountChanged || dateChanged || movedWallet) {
    await changeDebtWalletEffect(uid, id, { kind: 'edit', ...(amountChanged ? { amount: d.amount } : {}), ...(dateChanged ? { date: d.date } : {}), ...(movedWallet ? { accountId: d.walletId! } : {}) }, ctx, say);
  }
  await updateDebtDetails(uid, id, { name: loanName(d.name, d.lender, d.side), lender: d.lender.trim(), notes: d.notes.trim() });

  const i = before.interest && before.interest.rate > 0 ? before.interest : null;
  const same = (!i && !d.interest) || (i && d.interest && i.rate === d.interest.rate && i.ratePeriod === d.interest.ratePeriod && i.method === d.interest.method && (i.compounding ?? null) === (d.interest.compounding ?? null));
  if (!same || (d.interest && dateChanged)) await updateDebtInterest(uid, id, d.interest);

  const p = planLikeOf(before);
  const wallet = before.paymentPlan.recurring?.paidFrom;
  const planSame =
    (!p?.isActive && !d.plan) ||
    (p?.isActive && d.plan && p.amount === d.plan.amount && p.interval === d.plan.interval && sameDay(p.nextPaymentDate, d.plan.first) && (wallet?.kind === 'account' ? wallet.accountId : null) === d.plan.walletId);
  // A plan Dreda paid from another loan keeps that source unless a wallet is chosen.
  if (!planSame) await savePlan(uid, id, d.plan, wallet?.kind === 'loan' ? wallet : null);

  const by = repayByOf(before.paymentPlan.scheduled);
  if (d.repayBy && (!by || !sameDay(by.date.toDate(), d.repayBy))) await saveScheduledRepayment(uid, id, everythingOn(d.repayBy, d.plan?.walletId ?? d.walletId, by?.id), say);
  if (!d.repayBy && by) await deleteScheduledRepayment(uid, id, by.id);
}

/** The dated repayment the forms show as "Repay by": everything left, not paid yet. */
export const repayByOf = <T extends { amountMode: 'set' | 'everything'; repaymentId?: string | null; recorded?: boolean }>(scheduled: T[] | undefined): T | undefined =>
  (scheduled ?? []).find((s) => s.amountMode === 'everything' && !s.repaymentId && !s.recorded);

/** Regular payments from here on; null stops them. Dated repayments stay. */
export async function savePlan(uid: string, id: string, plan: DebtPlanDraft | null, legacy: DebtPaidFrom | null = null): Promise<void> {
  await updateDebtPlan(uid, id, plan ? { amount: plan.amount, interval: plan.interval, firstPayment: plan.first, paidFrom: fromWallet(plan.walletId) ?? legacy, automation: 'off' } : null, 'future', say);
}

export async function planRepayment(uid: string, id: string, input: { date: Date; amount: number; walletId: string | null; note?: string }): Promise<Undo> {
  const made = await saveScheduledRepayment(uid, id, { date: input.date, amountMode: 'set', amount: input.amount, paidFrom: fromWallet(input.walletId), automation: 'off', note: input.note?.trim() ?? '' }, say);
  return (u) => deleteScheduledRepayment(u, id, made);
}

export const unplanRepayment = deleteScheduledRepayment;

/** Moves the next payment to a new date; the ones after it keep theirs. */
export async function moveDue(uid: string, id: string, due: { scheduledId: string | null; amount: number }, date: Date): Promise<void> {
  const debt = await readDebt(uid, id);
  if (due.scheduledId) {
    const s = debt.paymentPlan.scheduled?.find((x) => x.id === due.scheduledId);
    if (!s) throw new Error('This payment is no longer planned.');
    await saveScheduledRepayment(uid, id, { id: s.id, date, amountMode: s.amountMode, amount: s.amount, paidFrom: s.paidFrom, automation: s.automation, note: s.note }, say);
    return;
  }
  const r = debt.paymentPlan.recurring;
  if (!r) throw new Error('This payment is no longer planned.');
  // The plan's own amount, not a last payment cut short to what is left.
  await updateDebtPlan(uid, id, { amount: r.nextOverride?.amount ?? r.amount, interval: r.interval, firstPayment: date, paidFrom: r.paidFrom ?? null, automation: r.automation ?? 'off' }, 'next', say);
}

/**
 * Changes one planned repayment's amount or date (the Debt repayments page,
 * issue 26). Its budget line follows; Undo puts it back as it was.
 */
export async function changeRepayment(uid: string, id: string, scheduledId: string, change: { amount?: number; date?: Date }): Promise<Undo> {
  const s = (await readDebt(uid, id)).paymentPlan.scheduled?.find((x) => x.id === scheduledId);
  if (!s) throw new Error('This repayment is no longer planned.');
  if (s.repaymentId) throw new Error('This repayment was already paid.');
  await saveScheduledRepayment(
    uid,
    id,
    { id: s.id, date: change.date ?? s.date.toDate(), amountMode: change.amount === undefined ? s.amountMode : 'set', amount: change.amount ?? s.amount, paidFrom: s.paidFrom, automation: s.automation, note: s.note },
    say,
  );
  return async (u) => {
    await putBack(u, id, s);
  };
}

/** Takes one planned repayment out (with its budget line). Undo puts it back. */
export async function dropRepayment(uid: string, id: string, scheduledId: string): Promise<Undo> {
  const s = (await readDebt(uid, id)).paymentPlan.scheduled?.find((x) => x.id === scheduledId);
  if (!s) throw new Error('This repayment is no longer planned.');
  if (s.repaymentId) throw new Error('This repayment was already paid.');
  await deleteScheduledRepayment(uid, id, s.id);
  return async (u) => {
    await putBack(u, id, s);
  };
}

/** Dated repayments not paid yet go (with their budget lines), and can be put back. */
async function clearDated(uid: string, id: string): Promise<Undo> {
  const open = ((await readDebt(uid, id)).paymentPlan.scheduled ?? []).filter((s) => !s.repaymentId);
  for (const s of open) await deleteScheduledRepayment(uid, id, s.id);
  return async (u) => {
    for (const s of open) await putBack(u, id, s);
  };
}

const putBack = (uid: string, id: string, s: FirestoreScheduledRepayment) =>
  saveScheduledRepayment(uid, id, { id: s.id, date: s.date.toDate(), amountMode: s.amountMode, amount: s.amount, paidFrom: s.paidFrom, automation: s.automation, note: s.note }, say);

export interface RepaymentDraft {
  amount: number;
  date: Date;
  walletId: string | null;
  note: string;
  /** The dated repayment this pays, when it does (model/debts.ts settlesScheduled). */
  scheduledId: string | null;
  /** It pays the plan's next payment as planned, so the plan keeps its own dates. */
  planned: boolean;
}

/** Records money paid back, with its entry in a wallet when one is chosen. */
export async function payDebt(uid: string, id: string, r: RepaymentDraft, ctx: CurrencyContext): Promise<Undo> {
  const debt = await readDebt(uid, id);
  const scheduled = debt.paymentPlan.scheduled ?? [];
  // The planned repayment it answers, whichever way it was recorded, so it
  // counts on that budget line and on the income planned to pay for it.
  const chosen = scheduled.find((s) => s.id === r.scheduledId) ?? plannedRepaymentFor(scheduled.map((s) => ({ ...s, date: s.date.toDate(), recorded: Boolean(s.repaymentId) })), r.amount, r.date);
  const line = scheduled.find((s) => s.id === chosen?.id);
  const item = line?.itemId ? (await getDoc(bucketLineItemRef(uid, REPAYMENTS_BASKET_ID, line.itemId))).data() : undefined;
  const settles = Boolean(line && (line.id === r.scheduledId || (item?.actualAmount ?? 0) + r.amount >= (item?.amount ?? line.amount ?? Infinity) - 0.5));
  // Part of "everything left" stays off the line: the line shrinks to what is left instead.
  const onLine = line && item && r.walletId && (settles || line.amountMode === 'set');
  const made =
    onLine
      ? await recordScheduledLine(uid, { bucketId: REPAYMENTS_BASKET_ID, itemId: line.itemId!, month: monthKeyOf(line.date.toDate()) }, { amount: r.amount, accountId: r.walletId, date: r.date, notes: r.note.trim(), settles }, ctx)
      : await recordRepayment(
          uid,
          debt,
          { amount: r.amount, date: r.date, notes: r.note.trim(), method: r.planned ? 'planned' : 'manual', accountId: r.walletId, categoryId: null, checkFunds: true, scheduledId: settles ? line!.id : null },
          ctx,
        );
  const after = await readDebt(uid, id);
  const cleared = after.currentBalance <= 0.5;
  const restore = cleared ? await clearDated(uid, id) : null;
  return async (u) => {
    await deleteRepayment(u, id, made.repaymentId, ctx);
    await restore?.(u);
  };
}

/** Takes a recorded repayment back, with its entry. */
export async function removeRepayment(uid: string, id: string, repaymentId: string, ctx: CurrencyContext): Promise<void> {
  await deleteRepayment(uid, id, repaymentId, ctx);
}

/** Closes a debt: paid in full, the rest let off, or settled for less. Undo puts everything back. */
export async function closeDebt(uid: string, id: string, input: { way: CloseWay; side: DebtSide; amount: number; date: Date; walletId: string | null }, ctx: CurrencyContext): Promise<Undo> {
  const undos: Undo[] = [];
  if (input.way !== 'off') undos.push(await payDebt(uid, id, { amount: input.amount, date: input.date, walletId: input.walletId, note: input.way === 'less' ? 'Settled for less' : '', scheduledId: null, planned: false }, ctx));
  if (input.way !== 'full') {
    undos.push(await clearDated(uid, id));
    await settleDebt(uid, id, { kind: input.side === 'owe' ? 'cancelled' : 'forgiven', date: input.date, note: '' });
    undos.push((u) => reopenDebt(u, id));
  }
  return async (u) => {
    for (const undo of undos.reverse()) await undo(u);
  };
}

/** Deletes a debt and its plan. With repayments, every entry stays in Transactions as an ordinary one. */
export async function removeDebt(uid: string, id: string, ctx: CurrencyContext): Promise<void> {
  await clearDated(uid, id);
  await deleteDebt(uid, id, ctx, true);
}

// ---- A loan you expect ----

export interface ExpectedDraft {
  amount: number;
  name: string;
  lender: string;
  date: Date;
  walletId: string | null;
  confirmed: boolean;
  notes: string;
  /** Items of the baskets it will pay for, in its month. */
  picks?: LoanPick[];
}

export async function addExpectedLoan(uid: string, d: ExpectedDraft, ctx: CurrencyContext): Promise<string> {
  const { debtId } = await createPlannedDebt(uid, {
    name: loanName(d.name, d.lender),
    lender: d.lender,
    notes: d.notes.trim(),
    expectedAmount: d.amount,
    expectedDate: d.date,
    walletId: d.walletId,
    confidence: d.confirmed ? 'confirmed' : 'likely',
    currency: ctx.base,
    plannedRepayments: [],
    purpose: d.picks?.length ? { kind: 'link', items: d.picks.map((p) => ({ bucketId: p.bucketId, itemId: p.itemId })) } : { kind: 'later' },
  });
  return debtId;
}

/** Changes what an expected loan pays for in its month: Dreda's link and unlink, item by item. */
export async function setLoanPurpose(uid: string, debtId: string, month: string, change: { add: LoanPick[]; remove: LoanPick[] }): Promise<void> {
  const lineId = debtFundingKey(debtId);
  if (change.add.length) await linkPlannedItems(uid, lineId, month, change.add);
  for (const pick of change.remove) await unlinkPlannedItem(uid, lineId, month, pick);
}

export { debtFundingKey };

/** "It came in": records the money in the wallet and the loan becomes a debt. */
export const loanCameIn = recordPlannedDebtIncome;
export const loanNotComing = (uid: string, id: string) => markPlannedDebtNotHappened(uid, id);
/** Removes it, unlinking the items it paid for in its month. */
export const removeExpectedLoan = (uid: string, id: string, ctx: CurrencyContext, funded: LoanPick[] = []) => deletePlannedDebt(uid, id, funded, ctx);

/**
 * Takes leftover lines out of the Debt repayments basket (James, 29
 * December 2026): a paid-off or closed debt's planned repayments, and lines
 * its debt no longer plans. The debt's own plan is tidied first; then each
 * line in `itemIds` that nothing was recorded against is removed for good.
 * A line with a payment stays, as the record of what was paid. Returns how
 * many lines went.
 */
export async function clearDebtLines(uid: string, debtId: string | null, itemIds: string[]): Promise<number> {
  if (debtId) await syncScheduledLines(uid, debtId).catch(() => undefined);
  let gone = 0;
  for (const id of itemIds) {
    const snap = await getDoc(bucketLineItemRef(uid, REPAYMENTS_BASKET_ID, id));
    if (!snap.exists()) {
      gone += 1;
      continue;
    }
    const d = snap.data();
    if (d.payments?.length || d.completed || (await recordsOn(uid, id)) > 0) continue;
    await deleteBucketLineItemPermanently(uid, REPAYMENTS_BASKET_ID, id);
    gone += 1;
  }
  await recalcBucketTotals(uid, REPAYMENTS_BASKET_ID).catch(() => undefined);
  return gone;
}
