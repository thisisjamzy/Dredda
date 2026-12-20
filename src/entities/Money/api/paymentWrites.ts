// What the Payments calendar saves, on Dreda's own writes: closing one item
// for a month, moving a payment to another day, and paying several at once.
// Each gives back what Undo needs.

import { deleteField, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { deleteBucketLineItem, deleteTransactionWithAggregation, recalcBucketTotals, recordBucketLineItemPayment } from '@/src/core/shared/firestore/aggregation';
import { closeItemMonth, reopenItemMonth } from '@/src/core/shared/firestore/bucketBudget';
import { convert, round2, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { movePayment } from '@/src/core/shared/firestore/movePayment';
import { accountRef, bucketLineItemRef, bucketRef } from '@/src/core/shared/firestore/refs';
import { UNACCOUNTED, type PlannedPayment } from '../model/payments';
import { moveDue, payDebt } from './debtWrites';

type Undo = (uid: string) => Promise<void>;

async function readItem(uid: string, bucketId: string, itemId: string) {
  const data = (await getDoc(bucketLineItemRef(uid, bucketId, itemId))).data();
  if (!data) throw new Error('This item is not there any more.');
  return data;
}

/** Closes one item for the month, at what is paid so far. */
export async function closePayment(uid: string, p: PlannedPayment, ctx: CurrencyContext): Promise<Undo> {
  const { bucketId, itemId, month } = p;
  if (!bucketId || !itemId || !p.item) throw new Error('Only a basket item can be closed for a month.');
  const [item, basket] = await Promise.all([readItem(uid, bucketId, itemId), getDoc(bucketRef(uid, bucketId))]);
  const own = item.currency ?? basket.data()?.currency ?? ctx.base;
  await closeItemMonth(uid, bucketId, itemId, month, convert(Math.max(0, p.item.available - p.item.actual), ctx.display, own, ctx.rates));
  return (u) => reopenItemMonth(u, bucketId, itemId, month);
}

/** Moves one payment to another day. Into another month, that month's budget takes it. */
export async function postponePayment(uid: string, p: PlannedPayment, to: Date): Promise<Undo> {
  const from = p.date!;
  if (p.kind === 'debt') {
    const due = { scheduledId: p.scheduledId, amount: p.amount };
    await moveDue(uid, p.debtId!, due, to);
    return (u) => moveDue(u, p.debtId!, due, from);
  }
  const { month } = p;
  const bucketId = p.bucketId!;
  const itemId = p.itemId!;
  const before = await readItem(uid, bucketId, itemId);
  const { copyId } = await movePayment(uid, bucketId, itemId, { name: p.name, month, due: from, recurring: p.recurring, amount: p.amount }, to, 'month', p.kind === 'move' ? 'Savings' : 'Expense');
  return async (u) => {
    // The copy goes first: if this stops halfway the month is skipped, never planned twice.
    if (copyId) await deleteBucketLineItem(u, bucketId, copyId);
    const restore: Record<string, unknown> = {
      dueDate: before.dueDate ?? null,
      excludedMonths: before.excludedMonths ?? [],
      activeFrom: before.activeFrom ?? deleteField(),
      [`monthOverrides.${month}`]: before.monthOverrides?.[month] ?? deleteField(),
      [`scheduleOverrides.${month}`]: before.scheduleOverrides?.[month] ?? deleteField(),
      updatedAt: serverTimestamp(),
    };
    await updateDoc(bucketLineItemRef(u, bucketId, itemId), restore);
  };
}

/** One basket item paid, as its own expense. */
async function payItem(uid: string, p: PlannedPayment, walletId: string, date: Date, ctx: CurrencyContext): Promise<Undo> {
  const bucketId = p.bucketId!;
  const itemId = p.itemId!;
  const [before, wallet] = await Promise.all([readItem(uid, bucketId, itemId), getDoc(accountRef(uid, walletId))]);
  const own = round2(convert(p.amount, ctx.display, wallet.data()?.currency ?? ctx.base, ctx.rates));
  const clears = p.item ? p.item.available - p.item.actual - p.amount < 0.5 : true;
  await recordBucketLineItemPayment(
    uid,
    bucketId,
    itemId,
    own,
    clears,
    { accountId: walletId, categoryId: p.categoryId, date, description: p.name, categoryType: 'Expense', occurrenceMonth: p.month, ...(walletId === UNACCOUNTED ? { fromUnaccounted: true } : {}) },
    ctx,
  );
  // Dreda keeps the last entry's id on the item.
  const after = await readItem(uid, bucketId, itemId);
  return async (u) => {
    if (after.expenseId) await deleteTransactionWithAggregation(u, after.expenseId, ctx);
    // A one-off item was finished by this payment: open it again.
    if (after.completed && !before.completed) {
      await updateDoc(bucketLineItemRef(u, bucketId, itemId), { completed: false, completedAt: null, updatedAt: serverTimestamp() });
      await recalcBucketTotals(u, bucketId);
    }
  };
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
  for (const [n, { payment: p, walletId }] of rows.entries()) {
    // A moment apart, so two payments of the same item are never taken for a double tap.
    const date = new Date(now.getTime() + n);
    try {
      undos.push(
        p.kind === 'debt'
          ? await payDebt(uid, p.debtId!, { amount: p.amount, date, walletId, note: '', scheduledId: p.scheduledId, planned: !p.scheduledId }, ctx)
          : await payItem(uid, p, walletId, date, ctx),
      );
      paid.push(p.key);
    } catch (caught) {
      problem = caught instanceof Error ? caught.message : 'Something went wrong.';
      break;
    }
  }
  return {
    paid,
    problem,
    undo: async (u) => {
      while (undos.length) {
        await undos[undos.length - 1](u);
        undos.pop();
      }
    },
  };
}
