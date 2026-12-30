'use client';

// Money over several months, live from the same Firestore data as Dreda:
// entries and transfers since a day, the baskets and the income lines. Any
// month's budget comes from Dreda's buildMonthBudget, built when it is
// asked for, so it always matches Budget (as Dreda's useFinanceData did).
// Analytics and Forecast read from here.

import { useMemo } from 'react';
import { query, Timestamp, where } from 'firebase/firestore';
import { incomeSubtypeOfTransaction } from '@/src/core/shared/budget/flow';
import { withDebtPlan } from '@/src/core/shared/firestore/debtPlanItems';
import { dueMonths, monthEntries } from '@/src/core/shared/budget/paidEarly';
import { withIncomeLines } from '@/src/core/shared/budget/incomeLineItems';
import { withOtherIncome } from '@/src/core/shared/budget/otherIncome';
import { monthReturns } from '@/src/core/shared/hooks/useMonthBudget';
import { buildLegacyLinks, buildMonthBudget, monthKeyOf, resolveLink, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { incomeLineView } from '@/src/core/shared/firestore/incomeLines';
import { useAccounts, useCategories, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { allocationsRef, bucketsRef, debtsRef, incomeLinesRef, investmentsRef, reconciliationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { countsInFigures, type FirestoreAllocation, type FirestoreBucket, type FirestoreBucketLineItem, type FirestoreDebt, type FirestoreIncomeLine, type FirestoreInvestment, type FirestoreReconciliation, type FirestoreTransaction, type FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { plansIn } from '@/src/core/viewmodels/incomeLines';
import { usePreview } from '@/src/shared/lib/usePreview';
import type { AnalyticsTx } from '../model/analytics';
import type { HomeWallet } from '../model/home';
import type { MonthEntries } from '../model/incomePage';

export interface FinanceData {
  loading: boolean;
  failed: boolean;
  /** Income, loans received (`borrowed`) and spending since the day asked for. */
  txs: AnalyticsTx[];
  transfers: { id: string; date: Date; fromId: string; charges: number }[];
  savingsFlows: { date: Date; walletId: string; amount: number }[];
  wallets: HomeWallet[];
  checks: { at: Date; missing: Record<string, number> }[];
  buckets: FirestoreBucket[];
  budgetOf: (month: string) => MonthBudget;
  /** A month's own entries, with the income each was paid from. */
  entriesOf: (month: string) => MonthEntries;
}

const SAVINGS = 'Savings Account';

/** `from` is the first day to read; pass the same Date each time. */
export function useFinance(from: Date): FinanceData {
  const preview = usePreview();
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const since = useMemo(() => Timestamp.fromDate(from), [from]);

  const txs = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid ? query(transactionsRef(uid), where('date', '>=', since)) : null), [uid, since]));
  const transfers = useFirestoreCollection<FirestoreTransfer>(useMemo(() => (uid ? query(transfersRef(uid), where('date', '>=', since)) : null), [uid, since]));
  const checks = useFirestoreCollection<FirestoreReconciliation>(useMemo(() => (uid ? query(reconciliationsRef(uid), where('performedAt', '>=', since)) : null), [uid, since]));
  const allocations = useFirestoreCollection<FirestoreAllocation>(useMemo(() => (uid ? query(allocationsRef(uid)) : null), [uid]));
  const buckets = useFirestoreCollection<FirestoreBucket>(useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid]));
  const lines = useFirestoreCollection<FirestoreIncomeLine>(useMemo(() => (uid ? query(incomeLinesRef(uid)) : null), [uid]));
  const investments = useFirestoreCollection<FirestoreInvestment>(useMemo(() => (uid ? query(investmentsRef(uid)) : null), [uid]));
  const anyInvestment = investments.data.length > 0;
  const invested = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid && anyInvestment ? query(transactionsRef(uid), where('linkedInvestmentId', '>', '')) : null), [uid, anyInvestment]));
  const { itemsByBucket: storedItems, loading: itemsLoading } = useBucketLineItemsByBucket(buckets.data);
  const debts = useFirestoreCollection<FirestoreDebt>(useMemo(() => (uid ? query(debtsRef(uid)) : null), [uid]));
  const { data: accounts, loading: accountsLoading } = useAccounts();
  const { data: categories, loading: categoriesLoading } = useCategories();
  const { ctx, loading: ctxLoading } = useCurrencyContext();

  return useMemo((): FinanceData => {
    const display = (n: number, currency: string) => toDisplay(ctx, n, currency);
    const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
    const typeOf = new Map(accounts.map((a) => [a.id, a.type]));
    const inWallet = (n: number, walletId: string) => display(n, currencyOf.get(walletId) ?? ctx.base);
    const categoryName = new Map(categories.map((c) => [c.id, c.name]));
    const basketName = new Map(buckets.data.map((b) => [b.id, b.name]));
    // An entry counts for the month it was for: salary paid on 24 December can be January's (forMonth).
    // Debt repayments are read from the debts' plans (issue 32), as on Budget.
    const plan = withDebtPlan({ buckets: buckets.data, itemsByBucket: storedItems, debts: debts.data, transactions: txs.data.filter(countsInFigures), now: new Date() });
    const itemsByBucket = plan.itemsByBucket;
    const bucketDocs = plan.buckets;
    const legacy = buildLegacyLinks(itemsByBucket);
    const dated = plan.transactions.map((t) => ({ ...t, month: t.forMonth || monthKeyOf(t.date.toDate()) }));
    const moved = transfers.data.map((t) => ({ ...t, month: monthKeyOf(t.date.toDate()) }));

    const rows = dated
      .filter((t) => !t.pairedTransferId && (t.type === 'Expense' || t.type === 'Income'))
      .map((t): AnalyticsTx => {
        const link = resolveLink(t, legacy);
        const income = t.type === 'Income';
        const out = t.direction === 'Outflow' ? t.amount : -t.amount;
        return {
          id: t.id,
          date: t.date.toDate(),
          kind: income ? 'income' : 'expense',
          amount: inWallet(income ? -out : out, t.accountId),
          name: t.description?.trim() || categoryName.get(t.categoryId ?? '') || t.type,
          walletId: t.accountId,
          basketId: link?.bucketId ?? null,
          basketName: link ? (basketName.get(link.bucketId) ?? 'A deleted basket') : null,
          itemId: link?.itemId ?? null,
          categoryId: t.categoryId ?? null,
          categoryName: categoryName.get(t.categoryId ?? '') ?? '',
          borrowed: income && incomeSubtypeOfTransaction(t) === 'debt_financing',
          emergency: !income && !link && Boolean(t.emergency),
        };
      });

    const savingsFlows = [
      ...dated.filter((t) => !t.isFrozenSavings && typeOf.get(t.accountId) === SAVINGS).map((t) => ({ date: t.date.toDate(), walletId: t.accountId, amount: inWallet(t.direction === 'Inflow' ? t.amount : -t.amount, t.accountId) })),
      ...moved.flatMap((t) => [
        ...(typeOf.get(t.toAccountId) === SAVINGS ? [{ date: t.date.toDate(), walletId: t.toAccountId, amount: inWallet(t.amount, t.fromAccountId) }] : []),
        ...(typeOf.get(t.fromAccountId) === SAVINGS ? [{ date: t.date.toDate(), walletId: t.fromAccountId, amount: -inWallet(t.amount + (t.charges ?? 0), t.fromAccountId) }] : []),
      ]),
    ];

    const built = new Map<string, MonthBudget>();
    const dueOf = dueMonths(itemsByBucket as Record<string, (FirestoreBucketLineItem & { id: string })[]>, bucketDocs);
    const savedItemIds = new Set(bucketDocs.filter((b) => !b.archived).flatMap((b) => (itemsByBucket[b.id] ?? []).map((i) => i.id)));
    const budgetOf = (month: string): MonthBudget => {
      const hit = built.get(month);
      if (hit) return hit;
      // A payment made early or late belongs to the month it was for, too.
      // A payment linked to a one-time item counts in the item's month (paidEarly.ts), as on Budget.
      const here = monthEntries(month, dated.filter((t) => t.month === month || t.bucketItem?.month === month), dated.filter((t) => t.bucketItem), dueOf);
      const own = withIncomeLines(
        buildMonthBudget({
          month,
          buckets: bucketDocs,
          itemsByBucket,
          transactions: here,
          transfers: moved.filter((t) => t.month === month || t.bucketItem?.month === month),
          allocations: allocations.data.filter((a) => a.months?.includes(month)),
          justifications: [],
          accountCurrency: currencyOf,
          accountType: typeOf,
          categories: new Map(categories.map((c) => [c.id, { name: c.name, transactionType: c.transactionType }])),
          baseCurrency: ctx.base,
          toDisplay: display,
        }),
        lines.data.filter((d) => d.visibility !== 'deleted').map((d) => {
          const v = incomeLineView(d.id, d);
          const cur = d.currency ?? currencyOf.get(d.walletId) ?? ctx.display;
          return { ...v, amount: display(v.amount, cur), trickleAmount: v.trickleAmount == null ? null : display(v.trickleAmount, cur), changesFrom: plansIn(v.changesFrom, (n) => display(n, cur)), monthOverrides: plansIn(v.monthOverrides, (n) => display(n, cur)) };
        }),
        here
          .filter((t) => t.type === 'Income' && t.incomeLineId && t.incomeSubtype !== 'debt_financing' && !t.bucketItem)
          .map((t) => ({ lineId: t.incomeLineId!, transactionId: t.id, amount: inWallet(t.amount, t.accountId) })),
        savedItemIds,
      );
      const budget = withOtherIncome(
        own,
        dated.filter((t) => t.month === month).map((t) => ({ ...t, date: t.date.toDate(), amount: inWallet(t.amount, t.accountId) })),
        monthReturns(month, investments.data, invested.data, inWallet, ctx),
      );
      built.set(month, budget);
      return budget;
    };
    const failed = [txs, transfers, checks, allocations, buckets, lines, investments, invested].some((x) => x.error);
    const loading =
      preview === null || authLoading || txs.loading || transfers.loading || checks.loading || allocations.loading || buckets.loading || lines.loading || investments.loading || invested.loading || itemsLoading || accountsLoading || categoriesLoading || ctxLoading;
    return {
      loading: loading && !failed,
      failed,
      txs: rows,
      transfers: moved.map((t) => ({ id: t.id, date: t.date.toDate(), fromId: t.fromAccountId, charges: inWallet(t.charges ?? 0, t.fromAccountId) })),
      savingsFlows,
      wallets: accounts
        .filter((a) => !a.archived)
        .map((a) => ({ id: a.id, name: a.name, type: a.type, balance: inWallet(a.currentBalance, a.id), locked: inWallet(a.lockedAmount ?? 0, a.id), frozen: Boolean(a.frozen), notSpendable: Boolean(a.notSpendable) })),
      checks: checks.data.map((c) => ({
        at: c.performedAt.toDate(),
        missing: Object.fromEntries(Object.entries(c.reportedBalances ?? {}).map(([id, counted]) => [id, inWallet((c.ledgerBalancesAtTime?.[id] ?? counted) - counted, id)])),
      })),
      buckets: buckets.data,
      budgetOf,
      entriesOf: (month) => ({
        transactions: dated.filter((t) => t.month === month).map((t) => ({ ...t, amount: inWallet(t.amount, t.accountId) })),
        transfers: moved.filter((t) => t.month === month).map((t) => ({ ...t, amount: inWallet(t.amount, t.fromAccountId) })),
      }),
    };
  }, [preview, authLoading, txs, transfers, checks, allocations, buckets, lines, investments, invested, storedItems, debts.data, itemsLoading, accounts, accountsLoading, categories, categoriesLoading, ctx, ctxLoading]);
}
