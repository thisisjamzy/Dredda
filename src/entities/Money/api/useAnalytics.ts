'use client';

// Everything Analytics reads, live from the same Firestore data as Dreda:
// entries and transfers since the start of last year, the baskets, the
// income lines, the balance checks and the debts. Each month's expected
// income comes from Dreda's buildMonthBudget, built when it is asked for,
// so it always matches Budget (as Dreda's useFinanceData did).

import { useMemo, useState } from 'react';
import { query, Timestamp, where } from 'firebase/firestore';
import { incomeSubtypeOfTransaction } from '@/src/core/shared/budget/flow';
import { withIncomeLines } from '@/src/core/shared/budget/incomeLineItems';
import { addMonths, buildLegacyLinks, buildMonthBudget, monthKeyOf, resolveLink, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { incomeLineView } from '@/src/core/shared/firestore/incomeLines';
import { useAccounts, useCategories, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { allocationsRef, bucketsRef, incomeLinesRef, reconciliationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { countsInFigures, type FirestoreAllocation, type FirestoreBucket, type FirestoreIncomeLine, type FirestoreReconciliation, type FirestoreTransaction, type FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { plansIn } from '@/src/core/viewmodels/incomeLines';
import { usePreview } from '@/src/shared/lib/usePreview';
import { plannedSpendingLeft, type AnalyticsIncome, type AnalyticsInput, type AnalyticsTx } from '../model/analytics';
import { sampleAnalytics } from './sampleAnalytics';
import { useBaskets } from './useBaskets';
import { useDebts } from './useDebts';

export interface AnalyticsData {
  loading: boolean;
  failed: boolean;
  input: AnalyticsInput;
}

const SAVINGS = 'Savings Account';

export function useAnalytics(): AnalyticsData {
  const preview = usePreview();
  const [now] = useState(() => new Date());
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const since = useMemo(() => Timestamp.fromDate(new Date(now.getFullYear() - 1, 0, 1)), [now]);

  const txs = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid ? query(transactionsRef(uid), where('date', '>=', since)) : null), [uid, since]));
  const transfers = useFirestoreCollection<FirestoreTransfer>(useMemo(() => (uid ? query(transfersRef(uid), where('date', '>=', since)) : null), [uid, since]));
  const checks = useFirestoreCollection<FirestoreReconciliation>(useMemo(() => (uid ? query(reconciliationsRef(uid), where('performedAt', '>=', since)) : null), [uid, since]));
  const allocations = useFirestoreCollection<FirestoreAllocation>(useMemo(() => (uid ? query(allocationsRef(uid)) : null), [uid]));
  const buckets = useFirestoreCollection<FirestoreBucket>(useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid]));
  const lines = useFirestoreCollection<FirestoreIncomeLine>(useMemo(() => (uid ? query(incomeLinesRef(uid)) : null), [uid]));
  const { itemsByBucket, loading: itemsLoading } = useBucketLineItemsByBucket(buckets.data);
  const { data: accounts, loading: accountsLoading } = useAccounts();
  const { data: categories, loading: categoriesLoading } = useCategories();
  const { ctx, loading: ctxLoading } = useCurrencyContext();
  const { plans, loading: plansLoading } = useBaskets();
  const { debts, loading: debtsLoading, failed: debtsFailed } = useDebts();

  return useMemo((): AnalyticsData => {
    if (preview) return { loading: false, failed: false, input: sampleAnalytics() };
    const display = (n: number, currency: string) => toDisplay(ctx, n, currency);
    const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
    const typeOf = new Map(accounts.map((a) => [a.id, a.type]));
    const inWallet = (n: number, walletId: string) => display(n, currencyOf.get(walletId) ?? ctx.base);
    const categoryName = new Map(categories.map((c) => [c.id, c.name]));
    const basketName = new Map(buckets.data.map((b) => [b.id, b.name]));
    const legacy = buildLegacyLinks(itemsByBucket);
    const dated = txs.data.filter(countsInFigures).map((t) => ({ ...t, month: monthKeyOf(t.date.toDate()) }));
    const moved = transfers.data.map((t) => ({ ...t, month: monthKeyOf(t.date.toDate()) }));

    const rows = dated
      .filter((t) => !t.pairedTransferId && (t.type === 'Expense' || (t.type === 'Income' && incomeSubtypeOfTransaction(t) !== 'debt_financing')))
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
    const budgetOf = (month: string): MonthBudget => {
      const hit = built.get(month);
      if (hit) return hit;
      const here = dated.filter((t) => t.month === month);
      const budget = withIncomeLines(
        buildMonthBudget({
          month,
          buckets: buckets.data,
          itemsByBucket,
          transactions: here,
          transfers: moved.filter((t) => t.month === month),
          allocations: allocations.data.filter((a) => a.months?.includes(month)),
          justifications: [],
          accountCurrency: currencyOf,
          accountType: typeOf,
          categories: new Map(categories.map((c) => [c.id, { name: c.name, transactionType: c.transactionType }])),
          baseCurrency: ctx.base,
          toDisplay: display,
        }),
        lines.data.map((d) => {
          const v = incomeLineView(d.id, d);
          const cur = d.currency ?? currencyOf.get(d.walletId) ?? ctx.display;
          return { ...v, amount: display(v.amount, cur), trickleAmount: v.trickleAmount == null ? null : display(v.trickleAmount, cur), changesFrom: plansIn(v.changesFrom, (n) => display(n, cur)), monthOverrides: plansIn(v.monthOverrides, (n) => display(n, cur)) };
        }),
        here
          .filter((t) => t.type === 'Income' && t.incomeLineId && t.incomeSubtype !== 'debt_financing' && !t.bucketItem)
          .map((t) => ({ lineId: t.incomeLineId!, transactionId: t.id, amount: inWallet(t.amount, t.accountId) })),
      );
      built.set(month, budget);
      return budget;
    };
    const income = (month: string): AnalyticsIncome[] =>
      budgetOf(month)
        // Money to be borrowed is not income.
        .items.filter((i) => i.type === 'Income' && i.incomeSubtype !== 'debt_financing' && !i.archived && !i.closed)
        .map((i) => ({ itemId: i.itemId, name: i.name, month, walletId: i.accountId ?? i.toAccountId, available: i.available, actual: i.actual, unitAmount: i.unitAmount, dueDates: i.dueDates }));

    const loading =
      preview === null || authLoading || txs.loading || transfers.loading || checks.loading || allocations.loading || buckets.loading || lines.loading || itemsLoading || accountsLoading || categoriesLoading || ctxLoading || plansLoading || debtsLoading;
    const failed = debtsFailed || [txs, transfers, checks, allocations, buckets, lines].some((x) => x.error);
    const month = monthKeyOf(now);
    const goal = plans
      .filter((p) => p.flow === 'savings' && (p.target ?? 0) > 0)
      .map((p) => ({ id: p.id, name: p.name, target: p.target!, saved: p.paidEver, monthly: p.planned[month] ?? p.planned[addMonths(month, 1)] ?? 0 }))
      .sort((a, b) => b.saved - a.saved)[0];
    return {
      loading: loading && !failed,
      failed,
      input: {
        now,
        txs: rows,
        transfers: moved.map((t) => ({ id: t.id, date: t.date.toDate(), fromId: t.fromAccountId, charges: inWallet(t.charges ?? 0, t.fromAccountId) })),
        savingsFlows,
        wallets: accounts.map((a) => ({ id: a.id, name: a.name, balance: inWallet(a.currentBalance, a.id), savings: a.type === SAVINGS })),
        debts,
        checks: checks.data.map((c) => ({
          at: c.performedAt.toDate(),
          missing: Object.fromEntries(Object.entries(c.reportedBalances ?? {}).map(([id, counted]) => [id, inWallet((c.ledgerBalancesAtTime?.[id] ?? counted) - counted, id)])),
        })),
        income,
        plannedLeft: loading || failed ? 0 : plannedSpendingLeft(budgetOf(month).items),
        goal: goal ?? null,
      },
    };
  }, [preview, now, authLoading, txs, transfers, checks, allocations, buckets, lines, itemsByBucket, itemsLoading, accounts, accountsLoading, categories, categoriesLoading, ctx, ctxLoading, plans, plansLoading, debts, debtsLoading, debtsFailed]);
}
