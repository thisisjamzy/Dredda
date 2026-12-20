'use client';

import { useMemo, useState } from 'react';
import { query, where } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { transactionsRef } from '@/src/core/shared/firestore/refs';
import { useCategories } from '@/src/core/shared/firestore/queries';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { countsInFigures, type FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { addMonths, monthKeyOf, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { basketCadenceOf } from '@/src/core/shared/budget/cadence';
import { monthTotals, type MonthTotals } from '@/src/core/shared/budget/monthTotals';
import { usePreview } from '@/src/shared/lib/usePreview';
import { quietDates, type BudgetBasketInfo, type BudgetTx, type ItemDates } from '../model/budget';
import type { HomeWallet } from '../model/home';
import { SAMPLE_BUDGET_BASKETS, SAMPLE_BUDGET_TXS, SAMPLE_CATEGORY_NAMES, sampleMonthBudget } from './sampleBudget';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKETS, SAMPLE_CATEGORY_TYPES } from './sampleBaskets';
import { SAMPLE_WALLETS } from './sampleHome';

export interface BudgetData {
  loading: boolean;
  now: Date;
  month: string;
  budget: MonthBudget;
  totals: MonthTotals;
  wallets: HomeWallet[];
  baskets: BudgetBasketInfo[];
  /** Entries in the month and the five before it, and in the months the picker lists. */
  txs: BudgetTx[];
  dates: ItemDates;
  categories: { id: string; name: string; type: string }[];
  walletName: (id: string | null) => string;
  categoryName: (id: string | null) => string;
}

/** The months of entries the page reads: the one shown and the five before it,
 *  and the same from today, which the month picker describes. At most 12. */
const windowOf = (month: string, current: string) => [...new Set([month, current].flatMap((m) => Array.from({ length: 6 }, (_, n) => addMonths(m, n - 5))))];

/** One month's budget, live from the same Firestore data as Dreda (or the sample month in the preview). */
export function useBudget(monthOrNull: string | null): BudgetData {
  const preview = usePreview();
  const [today] = useState(() => new Date());
  const now = useMemo(() => (preview ? new Date(2026, 11, 15, 10, 0) : today), [preview, today]);
  const month = monthOrNull && /^\d{4}-\d{2}$/.test(monthOrNull) ? monthOrNull : monthKeyOf(now);
  const live = preview === false;
  const cur = useMonthBudget(live ? month : null);
  const { user } = useFirebaseUser();
  const uid = live ? user?.uid : undefined;
  const { data: docs, loading: txLoading } = useFirestoreCollection<FirestoreTransaction>(
    useMemo(() => (uid ? query(transactionsRef(uid), where('month', 'in', windowOf(month, monthKeyOf(now)))) : null), [uid, month, now]),
  );
  const { data: categories } = useCategories();

  return useMemo((): BudgetData => {
    if (!live) {
      const budget = sampleMonthBudget(month);
      const names = new Map(SAMPLE_WALLETS.map((w) => [w.id, w.name]));
      return {
        loading: preview === null,
        now,
        month,
        budget,
        totals: monthTotals(budget, now),
        wallets: SAMPLE_WALLETS,
        baskets: SAMPLE_BUDGET_BASKETS,
        txs: preview === true ? SAMPLE_BUDGET_TXS : [],
        dates: quietDates(month, SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS),
        categories: Object.entries(SAMPLE_CATEGORY_NAMES).map(([id, name]) => ({ id, name, type: SAMPLE_CATEGORY_TYPES[id] ?? 'Expense' })),
        walletName: (id) => (id ? (names.get(id) ?? 'A wallet') : ''),
        categoryName: (id) => (id ? (SAMPLE_CATEGORY_NAMES[id] ?? '') : ''),
      };
    }
    const { ctx } = cur;
    const currency = new Map(cur.accounts.map((a) => [a.id, a.currency]));
    const wallets: HomeWallet[] = cur.accounts
      .filter((a) => !a.archived)
      .map((a) => ({
        id: a.id,
        name: a.name,
        type: a.type,
        balance: toDisplay(ctx, a.currentBalance, a.currency),
        locked: toDisplay(ctx, a.lockedAmount ?? 0, a.currency),
        frozen: Boolean(a.frozen),
        notSpendable: Boolean(a.notSpendable),
      }));
    const walletNames = new Map(cur.accounts.map((a) => [a.id, a.name]));
    const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
    const txs: BudgetTx[] = docs
      .filter(countsInFigures)
      .filter((t) => !t.pairedTransferId)
      .map((t) => {
        const date = t.date.toDate();
        return {
          id: t.id,
          date,
          month: t.month ?? monthKeyOf(date),
          name: t.description?.trim() || categoryNames.get(t.categoryId ?? '') || t.type,
          amount: toDisplay(ctx, t.amount, currency.get(t.accountId) ?? ctx.base),
          walletId: t.accountId,
          categoryId: t.categoryId ?? null,
          type: t.type,
          linked: Boolean(t.bucketItem),
        };
      });
    return {
      loading: cur.loading || txLoading,
      now,
      month,
      budget: cur.budget,
      totals: cur.totals,
      wallets,
      baskets: cur.buckets.map((b) => ({ id: b.id, regular: basketCadenceOf(b) !== 'Once', deadline: b.deadline?.toDate() ?? null })),
      txs,
      dates: quietDates(month, cur.buckets, cur.itemsByBucket),
      categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.transactionType })),
      walletName: (id) => (id ? (walletNames.get(id) ?? 'A wallet') : ''),
      categoryName: (id) => (id ? (categoryNames.get(id) ?? '') : ''),
    };
  }, [live, preview, now, month, cur, docs, txLoading, categories]);
}
