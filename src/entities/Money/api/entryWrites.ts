// Saving a new entry, one path per type, as Dreda's
// logic/addTransaction/useLogic.ts handleConfirm and logic/debtRepay do it:
// - a basket item: recordBucketLineItemPayment (the item's month counts it);
// - not planned: createTransactionWithAggregation with the category;
// - a transfer: createTransferWithAggregation ("Wallet to wallet", with its charge);
// - savings: a transfer "Wallet to savings", counted by the savings basket;
// - borrowed money: the debt and the income it came in as, together (addDebt);
// - a debt repayment: payDebt (the debt, its expense and the planned repayment it answers).

import { getDoc } from 'firebase/firestore';
import { assignTransactionToItem, createTransactionWithAggregation, deleteBucketLineItem, createTransferWithAggregation, recordBucketLineItemPayment, updateTransactionWithAggregation, updateTransferWithAggregation, type RepaymentDebt } from '@/src/core/shared/firestore/aggregation';
import { transactionRef, transferRef } from '@/src/core/shared/firestore/refs';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { rateFor } from '@/src/entities/Currency';
import { DEFAULT_TIME_ZONE, editedTransactionTime, transactionClock, withTransactionTime } from '@/src/core/viewmodels/transactionTime';
import { firstPaymentAfter } from '../model/debts';
import { addDebt, payDebt } from './debtWrites';
import { recordReturn } from './investmentWrites';
import { dateOfDay } from '../model/basketForm';
import { OTHER_INCOME_BASKET } from '@/src/core/shared/budget/otherIncome';
import { amountOfEntry, countsFor, investmentOf, itemOf, monthOfDay, paidFromIncome, UNACCOUNTED_WALLET, type EntryDraft, type EntryLookups, type StoredEntry } from '../model/entry';

export async function saveEntry(uid: string, d: EntryDraft, look: EntryLookups, debt: RepaymentDebt | null, ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE): Promise<void> {
  const amount = amountOfEntry(d.amount);
  const when = withTransactionTime(d.day, d.time, new Date(), timeZone);
  const time = { occurredAt: when.occurredAt, timeSource: when.timeSource };
  const description = d.note.trim();
  const id = crypto.randomUUID();

  if (d.type === 'expense' || d.type === 'income') {
    const walletId = (d.type === 'income' ? d.toId : d.fromId)!;
    const item = itemOf(d, look.items);
    if (d.type === 'income' && d.borrowed) {
      const each = amountOfEntry(d.planEach);
      const by = d.repayBy ? dateOfDay(d.repayBy) : null;
      await addDebt(
        uid,
        {
          side: 'owe',
          amount,
          name: '',
          lender: d.lender,
          date: when.date,
          walletId,
          repayBy: by,
          notes: description,
          interest: null,
          plan: each > 0 ? { amount: each, interval: d.planOften, first: firstPaymentAfter(when.date, d.planOften), walletId } : null,
        },
        ctx,
        { transactionId: id, description, categoryId: d.categoryId ?? item?.categoryId ?? null, bucketItem: item ? { bucketId: item.bucketId, itemId: item.itemId } : null },
      );
      return;
    }
    const investment = investmentOf(d, look);
    if (investment) {
      await recordReturn(uid, investment, { amount, date: when.date, ...time, walletId, note: description, due: d.investmentDue }, ctx);
      return;
    }
    const from = paidFromIncome(d, look);
    // Income in no basket keeps its own link.
    const line = item && item.bucketId === OTHER_INCOME_BASKET ? item.itemId : null;
    if (item && !line) {
      await recordBucketLineItemPayment(
        uid,
        item.bucketId,
        item.itemId,
        amount,
        // Fully paid only when this clears what is still due this month; income keeps coming in.
        d.type === 'expense' && amount >= item.left - 0.5,
        {
          accountId: walletId,
          categoryId: d.categoryId ?? item.categoryId,
          date: when.date,
          ...time,
          description,
          categoryType: d.type === 'income' ? 'Income' : 'Expense',
          // The month it counts for: salary paid on 24 December can be January's.
          occurrenceMonth: countsFor(d),
          // Paid from Unaccounted money: it explains part of the gap.
          ...(walletId === UNACCOUNTED_WALLET.id ? { fromUnaccounted: true } : {}),
        },
        ctx,
      );
      return;
    }
    await createTransactionWithAggregation(
      {
        id,
        date: when.date,
        ...time,
        type: d.type === 'income' ? 'Income' : 'Expense',
        description,
        accountId: walletId,
        categoryId: d.categoryId,
        amount,
        direction: d.type === 'income' ? 'Inflow' : 'Outflow',
        createdBy: uid,
        emergency: d.type === 'expense' && d.notPlanned && d.emergency,
        rate: await rateFor(uid, walletId, when.date, ctx),
        ...(from.id || d.incomeId === null ? { fundingLineId: from.id, fundingSource: from.suggested ? ('suggested' as const) : ('user' as const) } : {}),
        ...(line ? { incomeLineId: line, incomeSubtype: 'other' as const } : {}),
        ...(countsFor(d) !== monthOfDay(d.day) ? { forMonth: countsFor(d) } : {}),
      },
      ctx,
    );
    return;
  }

  if (d.type === 'transfer' || d.type === 'savings') {
    await createTransferWithAggregation({
      id,
      date: when.date,
      ...time,
      description,
      fromAccountId: d.fromId!,
      toAccountId: d.toId!,
      amount,
      charges: d.type === 'transfer' ? amountOfEntry(d.charge) : 0,
      kind: d.type === 'savings' ? 'Wallet to savings' : 'Wallet to wallet',
      createdBy: uid,
      rate: await rateFor(uid, d.fromId!, when.date, ctx),
      ...(d.type === 'savings' && d.goalId ? { goalId: d.goalId, forMonth: monthOfDay(d.day) } : {}),
    });
    return;
  }

  if (!debt) throw new Error('Choose the debt.');
  // The planned repayment it pays (Record a repayment, issue 10): the one chosen, the soonest when none was, or none.
  const planned = look.debts.find((x) => x.id === debt.id)?.planned ?? [];
  const scheduledId = d.repaymentFor === '' ? null : (d.repaymentFor ?? planned[0]?.id ?? null);
  await payDebt(uid, debt.id, { amount, date: when.date, note: description, walletId: d.fromId, scheduledId, planned: Boolean(scheduledId) }, ctx);
}

const asDate = (v: unknown): Date | null => (v && typeof (v as { toDate?: unknown }).toDate === 'function' ? (v as { toDate(): Date }).toDate() : v instanceof Date ? v : null);

/** A saved entry for the edit form, or null when it is gone. */
export async function readEntry(uid: string, id: string, record: StoredEntry['record']): Promise<StoredEntry | null> {
  const snap = record === 'transfer' ? await getDoc(transferRef(uid, id)) : await getDoc(transactionRef(uid, id));
  const data = snap.data() as Record<string, unknown> | undefined;
  if (!data) return null;
  return { ...(data as unknown as StoredEntry), id, record, date: asDate(data.date)!, occurredAt: asDate(data.occurredAt), loggedAt: asDate(data.loggedAt), createdAt: asDate(data.createdAt) };
}

/** Its clock time when the user had set one, for the form's time field. */
export const storedTime = (s: StoredEntry, timeZone: string = DEFAULT_TIME_ZONE): number | null => (s.timeSource === 'user' ? transactionClock(s, timeZone) : null);

/**
 * Saves the edited entry with Dreda's own edits: the old wallet, month,
 * category and basket amounts are taken back and the new ones applied, in
 * one write. Changing only the day keeps the stored clock time.
 */
export async function saveEdit(uid: string, original: StoredEntry, d: EntryDraft, look: EntryLookups, ctx: CurrencyContext, timeZone: string = DEFAULT_TIME_ZONE): Promise<void> {
  const amount = amountOfEntry(d.amount);
  const when = editedTransactionTime(original, d.day, d.time, timeZone);
  const time = { occurredAt: when.occurredAt, timeSource: when.timeSource };
  const description = d.note.trim();
  if (original.record === 'transfer') {
    await updateTransferWithAggregation(uid, {
      id: original.id,
      date: when.date,
      ...time,
      description,
      fromAccountId: d.fromId!,
      toAccountId: d.toId!,
      amount,
      charges: d.type === 'transfer' ? amountOfEntry(d.charge) : 0,
      kind: d.type === 'savings' ? 'Wallet to savings' : 'Wallet to wallet',
    });
    return;
  }
  const income = d.type === 'income';
  const item = itemOf(d, look.items);
  await updateTransactionWithAggregation(
    uid,
    {
      id: original.id,
      date: when.date,
      ...time,
      type: income ? 'Income' : 'Expense',
      description,
      accountId: (income ? d.toId : d.fromId)!,
      categoryId: d.categoryId ?? item?.categoryId ?? null,
      amount,
      direction: income ? 'Inflow' : 'Outflow',
      bucketItem: item && item.bucketId !== OTHER_INCOME_BASKET ? { bucketId: item.bucketId, itemId: item.itemId } : null,
      // Only a change is written, so an entry nobody asked about stays as it was.
      ...(!income && item && item.itemId !== original.bucketItem?.itemId && original.fundingLineId === null ? { followsPlan: true } : {}),
      ...(!income && !item && (d.incomeId ?? null) !== (original.fundingLineId ?? null) ? { fundingLineId: d.incomeId ?? null, fundingSource: 'user' as const } : {}),
      emergency: !income && !item && d.emergency,
    },
    ctx,
  );
}

/** An unplanned entry put into a basket item (a new one, from Add to a basket):
 *  Dreda's assignTransactionToItem, so it counts as planned there for its month. */
export async function linkEntryToItem(uid: string, transactionId: string, link: { bucketId: string; itemId: string }, ctx: CurrencyContext): Promise<void> {
  const snap = await getDoc(transactionRef(uid, transactionId));
  const data = snap.data();
  if (!data) throw new Error('The entry is not there any more, so the item was added on its own.');
  await assignTransactionToItem(uid, { ...data, id: transactionId } as Parameters<typeof assignTransactionToItem>[1], link, ctx);
}

/** Undo for a new item from an entry: Dreda's assignTransactionToItem with
 *  no item takes the entry back out, then the item, now empty, is deleted. */
export async function undoItemFromEntry(uid: string, transactionId: string, link: { bucketId: string; itemId: string }, ctx: CurrencyContext): Promise<void> {
  const snap = await getDoc(transactionRef(uid, transactionId));
  const data = snap.data();
  if (data) await assignTransactionToItem(uid, { ...data, id: transactionId } as Parameters<typeof assignTransactionToItem>[1], null, ctx);
  await deleteBucketLineItem(uid, link.bucketId, link.itemId);
}
