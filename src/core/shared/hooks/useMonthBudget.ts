'use client';

// Everything src/shared/budget/monthBudget.ts's buildMonthBudget needs for
// one month, fetched live, shared by the Budget screen, the bucket item
// month sheet, and Add Transaction's item picker so all three read the
// exact same figures (PRD-BUDGETS-V2.md section 5).
//
// The month's transactions are the ones dated in it (`month == M`), linked
// or not: a payment always counts in the month of its date (brief 2 Dec
// 2026), so nothing dated in another month can count here. Transfers have
// no stored `month`, hence the date range.

import { useMemo } from 'react';
import { query, where, limit, Timestamp } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { allocationsRef, bucketsRef, debtsRef, incomeLinesRef, investmentsRef, overspendJustificationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { incomeLineView } from '@/src/core/shared/firestore/incomeLines';
import { withDebtPlan } from '@/src/core/shared/firestore/debtPlanItems';
import { dueMonths, monthEntries } from '@/src/core/shared/budget/paidEarly';
import { plansIn } from '@/src/core/viewmodels/incomeLines';
import { withIncomeLines } from '@/src/core/shared/budget/incomeLineItems';
import { withoutWaiting, withOtherIncome, type MonthReturns } from '@/src/core/shared/budget/otherIncome';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import { returnsInMonth } from '@/src/core/shared/budget/investmentReturns';
import { useAccounts, useCategories, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { buildMonthBudget, monthKeyOf, setAsideHistory } from '@/src/core/shared/budget/monthBudget';
import { monthTotals } from '@/src/core/shared/budget/monthTotals';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import type {
  FirestoreAccount,
  FirestoreBucketLineItem,
  FirestoreCategory,
  FirestoreDebt,
  FirestoreIncomeLine,
  FirestoreInvestment,
  FirestoreAllocation,
  FirestoreBucket,
  FirestoreOverspendJustification,
  FirestoreTransaction,
  FirestoreTransfer,
} from '@/src/core/shared/firestore/types';
import { countsInFigures } from '@/src/core/shared/firestore/types';

// Generous for a household's real monthly volume, same order of magnitude
// the old Budget screen's month query used.
const MONTH_TRANSACTIONS_CAP = 1000;

// `month: null` switches every query off (hooks can't be called
// conditionally), for a screen that only sometimes needs a month's budget.
export function useMonthBudget(monthOrNull: string | null) {
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = monthOrNull ? user?.uid : undefined;
  const month = monthOrNull ?? '';

  const { data: buckets, loading: bucketsLoading } = useFirestoreCollection<FirestoreBucket>(
    // Archived ones too: buildMonthBudget keeps their items only where
    // something was recorded that month, so archiving hides no real money.
    useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid])
  );
  const { itemsByBucket, loading: itemsLoading } = useBucketLineItemsByBucket(buckets);

  const { data: datedAll, loading: datedLoading } = useFirestoreCollection<FirestoreTransaction>(
    useMemo(
      () => (uid ? query(transactionsRef(uid), where('month', '==', month), limit(MONTH_TRANSACTIONS_CAP)) : null),
      [uid, month]
    )
  );
  // Excluded transactions (a debt changed to record only) count nowhere;
  // the Transactions page lists them under "Show excluded".
  const datedTransactions = useMemo(() => datedAll.filter(countsInFigures), [datedAll]);
  const excludedTransactions = useMemo(() => datedAll.filter((t) => !countsInFigures(t)), [datedAll]);

  const { data: datedTransfers, loading: datedTransfersLoading } = useFirestoreCollection<FirestoreTransfer>(
    useMemo(() => {
      if (!uid) return null;
      const [year, monthNum] = month.split('-').map(Number);
      const start = new Date(year, monthNum - 1, 1);
      const end = new Date(year, monthNum, 0, 23, 59, 59, 999);
      return query(transfersRef(uid), where('date', '>=', Timestamp.fromDate(start)), where('date', '<=', Timestamp.fromDate(end)));
    }, [uid, month])
  );

  // Set asides add up across months: every linked transaction (the same
  // query useBucketProgress reads, so the listener is shared), for what
  // was put away and used before this month.
  const { data: linkedEver, loading: linkedEverLoading } = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid ? query(transactionsRef(uid), where('bucketItem', '!=', null)) : null), [uid])
  );

  const { data: allocations, loading: allocationsLoading } = useFirestoreCollection<FirestoreAllocation>(
    useMemo(() => (uid ? query(allocationsRef(uid), where('months', 'array-contains', month)) : null), [uid, month])
  );

  const { data: justifications, loading: justificationsLoading } = useFirestoreCollection<FirestoreOverspendJustification>(
    useMemo(() => (uid ? query(overspendJustificationsRef(uid), where('month', '==', month)) : null), [uid, month])
  );

  // Income lines (money planning 3.1): the month budget's Income items for
  // lines with no live basket item (shared/budget/incomeLineItems.ts).
  const { data: incomeLineDocsAll, loading: incomeLinesLoading } = useFirestoreCollection<FirestoreIncomeLine>(
    useMemo(() => (uid ? query(incomeLinesRef(uid)) : null), [uid])
  );
  // A deleted line is never shown or counted (James, 28 December 2026).
  const incomeLineDocs = useMemo(() => incomeLineDocsAll.filter((l) => l.visibility !== 'deleted'), [incomeLineDocsAll]);

  // Investments and the money in and out of them: their returns join the
  // month's income once something is planned from them (otherIncome.ts).
  const { data: investments, loading: investmentsLoading } = useFirestoreCollection<FirestoreInvestment>(useMemo(() => (uid ? query(investmentsRef(uid)) : null), [uid]));
  const { data: invested } = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid && investments.length ? query(transactionsRef(uid), where('linkedInvestmentId', '>', '')) : null), [uid, investments.length])
  );

  // Loans still expected: what waits for them is not in the month's plan.
  const { data: debts, loading: debtsLoading } = useFirestoreCollection<FirestoreDebt>(useMemo(() => (uid ? query(debtsRef(uid)) : null), [uid]));

  const { data: accounts, loading: accountsLoading } = useAccounts();
  const { data: categoryDocs, loading: categoriesLoading } = useCategories();
  const { ctx, loading: ctxLoading } = useCurrencyContext();

  // Debt repayments are planned on their debts only (issue 32): the basket's lines are read from the debts' plans.
  // A payment linked to a one-time item counts in the month the item is due, whenever it was made (paidEarly.ts).
  const monthTransactions = useMemo(() => {
    const due = dueMonths(itemsByBucket as Record<string, (FirestoreBucketLineItem & { id: string })[]>, buckets);
    return monthEntries(month, datedTransactions, linkedEver.filter(countsInFigures), due);
  }, [month, itemsByBucket, buckets, datedTransactions, linkedEver]);
  const planned = useMemo(
    () => withDebtPlan({ buckets, itemsByBucket: itemsByBucket as Record<string, (FirestoreBucketLineItem & { id: string })[]>, debts, transactions: monthTransactions, now: new Date() }),
    [buckets, itemsByBucket, debts, monthTransactions]
  );
  const budget = useMemo(
    () => monthBudgetFrom({ month, buckets: planned.buckets, itemsByBucket: planned.itemsByBucket, transactions: planned.transactions, transfers: datedTransfers, linkedEver, allocations, justifications, accounts, categories: categoryDocs, incomeLines: incomeLineDocs, investments, invested, ctx }),
    [month, planned, datedTransfers, linkedEver, allocations, justifications, accounts, categoryDocs, ctx, incomeLineDocs, investments, invested]
  );

  // Per flow type: expected, received, spent, saved, moved, available.
  const totals = useMemo(() => {
    const waiting = new Set([...debts.filter((d) => d.status === 'planned').map((d) => debtFundingKey(d.id)), ...incomeLineDocs.filter((l) => l.forecast?.state === 'planned').map((l) => l.id)]);
    return withoutWaiting(monthTotals(budget, new Date()), budget, waiting);
  }, [budget, debts, incomeLineDocs]);

  // For the item sheet's own payment list, ItemMonth only carries ids.
  const transactionsById = useMemo(
    () => new Map(datedTransactions.map((t) => [t.id, t])),
    [datedTransactions]
  );
  const transfersById = useMemo(
    () => new Map(datedTransfers.map((t) => [t.id, t])),
    [datedTransfers]
  );

  return {
    budget,
    totals,
    transactionsById,
    excludedTransactions,
    transfersById,
    buckets: planned.buckets,
    itemsByBucket: planned.itemsByBucket,
    /** Every income line, for pickers that offer lines with nothing this month. */
    incomeLines: incomeLineDocs,
    allocations,
    justifications,
    accounts,
    ctx,
    loading:
      authLoading ||
      bucketsLoading ||
      itemsLoading ||
      datedLoading ||
      datedTransfersLoading ||
      linkedEverLoading ||
      allocationsLoading ||
      justificationsLoading ||
      accountsLoading ||
      incomeLinesLoading ||
      investmentsLoading ||
      debtsLoading ||
      categoriesLoading ||
      ctxLoading,
  };
}

export interface MonthBudgetSources {
  month: string;
  buckets: FirestoreBucket[];
  itemsByBucket: Record<string, FirestoreBucketLineItem[]>;
  /** The month's transactions that count in the figures. */
  transactions: FirestoreTransaction[];
  /** The month's transfers. */
  transfers: FirestoreTransfer[];
  /** Every transaction linked to a basket item, ever. */
  linkedEver: FirestoreTransaction[];
  allocations: FirestoreAllocation[];
  justifications: FirestoreOverspendJustification[];
  accounts: FirestoreAccount[];
  categories: FirestoreCategory[];
  incomeLines: FirestoreIncomeLine[];
  investments?: FirestoreInvestment[];
  /** Every transaction of an investment, ever (a percentage is of what was put in). */
  invested?: FirestoreTransaction[];
  ctx: CurrencyContext;
}

/** What each investment should bring in a month, in the display currency. */
export function monthReturns(month: string, investments: FirestoreInvestment[], invested: FirestoreTransaction[], inWallet: (n: number, walletId: string) => number, ctx: CurrencyContext): MonthReturns[] {
  return investments
    .filter((i) => !i.closed && i.plan)
    .map((i) => {
      const show = (n: number) => toDisplay(ctx, n, i.currency || ctx.base);
      const ends = [i.endDate, i.capitalBackOn].flatMap((d) => (d ? [d.toDate()] : [])).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
      const p = i.plan!;
      return {
        id: i.id,
        name: i.name,
        every: p.every,
        walletId: p.walletId,
        days: returnsInMonth({ mode: p.mode, value: p.mode === 'fixed' ? show(p.value) : p.value, every: p.every, first: p.first.toDate(), from: p.from.toDate() }, month, {
          opening: show(i.opening?.putIn ?? 0),
          putIns: invested.filter((t) => t.linkedInvestmentId === i.id && countsInFigures(t) && (t.investmentPart === 'put_in' || t.investmentPart === 'reinvested')).map((t) => ({ date: t.date.toDate(), amount: inWallet(t.amount, t.accountId) })),
          until: ends,
          // Also left out: days settled without an entry, and days whose entry an income of its own already counts.
          missed: [...(i.missed ?? []), ...(i.settled ?? []).map((x) => x.due), ...invested.flatMap((t) => (t.linkedInvestmentId === i.id && t.investmentDue && (t.bucketItem || t.incomeLineId) ? [t.investmentDue] : []))],
        }),
      };
    });
}

/**
 * One month's budget from records already read: what useMonthBudget
 * shows, and what Export data writes for each month it covers.
 */
export function monthBudgetFrom(src: MonthBudgetSources) {
  const { month, buckets, itemsByBucket, linkedEver, allocations, justifications, accounts, ctx } = src;
  const datedTransactions = src.transactions;
  const datedTransfers = src.transfers;
  const categoryDocs = src.categories;
  const incomeLineDocs = src.incomeLines;
  // Items saved in a live basket: their own schedule decides their months, never an old income line of the same id.
  const savedItemIds = new Set(buckets.filter((b) => !b.archived).flatMap((b) => (itemsByBucket[b.id] ?? []).map((i) => i.id)));
  const accountCurrency = new Map(accounts.map((account) => [account.id, account.currency]));
  const categories = new Map(
    categoryDocs.map((category) => [category.id, { name: category.name, transactionType: category.transactionType }])
  );
  const toMonthed = (t: FirestoreTransfer) => ({ ...t, month: monthKeyOf(t.date.toDate()) });
  const accountType = new Map(accounts.map((account) => [account.id, account.type]));
  const display = (amount: number, currency: string) => toDisplay(ctx, amount, currency);
  const built = buildMonthBudget({
    setAsideHistory: setAsideHistory({
      month,
      transactions: linkedEver.filter(countsInFigures),
      accountType,
      accountCurrency,
      baseCurrency: ctx.base,
      toDisplay: display,
    }),
    month,
    buckets,
    itemsByBucket: itemsByBucket,
    transactions: datedTransactions.map((t) => ({
      ...t,
      month: t.month ?? monthKeyOf(t.date.toDate()),
    })),
    transfers: datedTransfers.map(toMonthed),
    allocations,
    justifications,
    accountCurrency,
    accountType,
    categories,
    baseCurrency: ctx.base,
    toDisplay: display,
  });
  const lines = incomeLineDocs.map((d) => {
    const v = incomeLineView(d.id, d);
    const cur = d.currency ?? accountCurrency.get(d.walletId) ?? ctx.display;
    return { ...v, amount: display(v.amount, cur), trickleAmount: v.trickleAmount == null ? null : display(v.trickleAmount, cur), changesFrom: plansIn(v.changesFrom, (n) => display(n, cur)), monthOverrides: plansIn(v.monthOverrides, (n) => display(n, cur)) };
  });
  const receipts = datedTransactions
    .filter((t) => t.type === 'Income' && t.incomeLineId && t.incomeSubtype !== 'debt_financing' && !t.bucketItem)
    .map((t) => ({ lineId: t.incomeLineId!, transactionId: t.id, amount: display(t.amount, accountCurrency.get(t.accountId) ?? ctx.base) }));
  const inWallet = (n: number, walletId: string) => display(n, accountCurrency.get(walletId) ?? ctx.base);
  return withOtherIncome(
    withIncomeLines(built, lines, receipts, savedItemIds),
    datedTransactions.map((t) => ({ ...t, date: t.date.toDate(), amount: inWallet(t.amount, t.accountId) })),
    monthReturns(month, src.investments ?? [], src.invested ?? [], inWallet, ctx)
  );
}
