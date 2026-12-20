// Saving a new entry, one path per type, as Dreda's
// logic/addTransaction/useLogic.ts handleConfirm and logic/debtRepay do it:
// - a basket item: recordBucketLineItemPayment (the item's month counts it);
// - not planned: createTransactionWithAggregation with the category;
// - a transfer: createTransferWithAggregation ("Wallet to wallet", with its charge);
// - savings: a transfer "Wallet to savings", counted by the savings basket;
// - borrowed money: the debt and the income it came in as, together (addDebt);
// - a debt repayment: recordRepayment (the debt and its expense together).

import { createTransactionWithAggregation, createTransferWithAggregation, recordBucketLineItemPayment, recordRepayment, type RepaymentDebt } from '@/src/core/shared/firestore/aggregation';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { DEFAULT_TIME_ZONE, withTransactionTime } from '@/src/core/viewmodels/transactionTime';
import { firstPaymentAfter } from '../model/debts';
import { addDebt } from './debtWrites';
import { recordReturn } from './investmentWrites';
import { dateOfDay } from '../model/basketForm';
import { amountOfEntry, investmentOf, itemOf, monthOfDay, type EntryDraft, type EntryLookups } from '../model/entry';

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
    if (item) {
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
          occurrenceMonth: monthOfDay(d.day),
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
      ...(d.type === 'savings' && d.goalId ? { goalId: d.goalId, forMonth: monthOfDay(d.day) } : {}),
    });
    return;
  }

  if (!debt) throw new Error('Choose the debt.');
  await recordRepayment(uid, debt, { amount, date: when.date, notes: description, method: 'manual', accountId: d.fromId, categoryId: null, checkFunds: true }, ctx);
}
