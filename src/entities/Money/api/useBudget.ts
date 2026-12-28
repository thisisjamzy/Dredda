'use client';

import { useMemo, useState } from 'react';
import { query, where } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { moveResolutionsRef, transactionsRef } from '@/src/core/shared/firestore/refs';
import { useCategories } from '@/src/core/shared/firestore/queries';
import { toDisplay } from '@/src/core/shared/firestore/currency';
import { countsInFigures, type FirestoreMoveResolution, type FirestoreTransaction } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { addMonths, monthKeyOf, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { basketCadenceOf } from '@/src/core/shared/budget/cadence';
import { debtFundingKey } from '@/src/core/shared/budget/funding';
import { withoutWaiting } from '@/src/core/shared/budget/otherIncome';
import { monthTotals, type MonthTotals } from '@/src/core/shared/budget/monthTotals';
import { usePreview } from '@/src/shared/lib/usePreview';
import { quietDates, type BudgetBasketInfo, type BudgetTx, type ItemDates } from '../model/budget';
import { withMoves, type BudgetMove, type OverspendNote } from '../model/budgetMoves';
import type { MonthEntries } from '../model/incomePage';
import type { IncomeForecastLine } from '../model/incomeHub';
import { lastItemDate, type BasketItemSource } from '../model/baskets';
import type { HomeWallet } from '../model/home';
import type { Resolution, WalletTransfer } from '../model/monthMoves';
import { SAMPLE_BUDGET_BASKETS, SAMPLE_BUDGET_TXS, SAMPLE_CATEGORY_NAMES, SAMPLE_MOVES, SAMPLE_NOTES, SAMPLE_TRANSFERS, sampleMonthBudget, sampleMonthEntries } from './sampleBudget';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKETS, SAMPLE_CATEGORY_TYPES } from './sampleBaskets';
import { SAMPLE_PLANNED_LOAN } from './sampleDebts';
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
  /** The month's own entries, with the income each was paid from (the income page). */
  entries: MonthEntries;
  /** Money that might come in and is not a loan, in any month. */
  forecasts: IncomeForecastLine[];
  /** Income kept on its own, in no basket. */
  lineIds: string[];
  dates: ItemDates;
  /** Money given from one part of the plan to another, already counted in the budget and totals. */
  moves: BudgetMove[];
  notes: OverspendNote[];
  transfers: WalletTransfer[];
  resolutions: Resolution[];
  /** The saved items and baskets, for the forms. */
  items: Record<string, BasketItemSource[]>;
  buckets: { id: string; name: string; type?: string; kind?: 'Fixed' | 'Variable'; archived?: boolean; currency?: string }[];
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
  const { data: settled } = useFirestoreCollection<FirestoreMoveResolution>(useMemo(() => (uid ? query(moveResolutionsRef(uid), where('month', '==', month)) : null), [uid, month]));
  const { data: categories } = useCategories();

  return useMemo((): BudgetData => {
    if (!live) {
      const moves = preview === true ? SAMPLE_MOVES.filter((m) => m.month === month) : [];
      const raw = sampleMonthBudget(month);
      const { budget, totals } = withMoves(raw, withoutWaiting(monthTotals(raw, now), raw, new Set([debtFundingKey(SAMPLE_PLANNED_LOAN.id)])), moves);
      const names = new Map(SAMPLE_WALLETS.map((w) => [w.id, w.name]));
      return {
        loading: preview === null,
        now,
        month,
        budget,
        totals,
        wallets: SAMPLE_WALLETS,
        baskets: SAMPLE_BUDGET_BASKETS,
        txs: preview === true ? SAMPLE_BUDGET_TXS : [],
        entries: preview === true ? sampleMonthEntries(month) : { transactions: [], transfers: [] },
        forecasts: [],
        lineIds: [],
        dates: quietDates(month, SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS),
        moves,
        notes: preview === true && month === '2026-10' ? SAMPLE_NOTES : [],
        transfers: preview === true ? SAMPLE_TRANSFERS.filter((t) => monthKeyOf(t.date) === month) : [],
        resolutions: [],
        items: SAMPLE_BASKET_ITEMS,
        buckets: SAMPLE_BASKETS,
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
          itemId: t.bucketItem?.itemId ?? null,
          emergency: !t.bucketItem && Boolean(t.emergency),
        };
      });
    const moves: BudgetMove[] = cur.allocations
      .filter((a) => !a.revertedAt)
      .map((a) => ({ id: a.id, month: a.month, from: a.from, to: a.to, amount: toDisplay(ctx, a.amount, a.currency), reason: a.reason, transferId: a.transferId ?? null, at: a.createdAt?.toDate() ?? null }));
    const notes: OverspendNote[] = cur.justifications
      .filter((j) => j.status !== 'reverted')
      .map((j) => ({ id: j.id, itemIds: j.items.map((i) => i.itemId), later: j.awareness === 'discovered_later', avoidability: j.avoidability, note: j.note }));
    const transfers: WalletTransfer[] = [...cur.transfersById.values()].map((t) => ({
      id: t.id,
      date: t.date.toDate(),
      fromId: t.fromAccountId,
      toId: t.toAccountId,
      amount: toDisplay(ctx, t.amount, currency.get(t.fromAccountId) ?? ctx.base),
      itemId: t.bucketItem?.itemId ?? null,
    }));
    const shown = (n: number, walletId: string) => toDisplay(ctx, n, currency.get(walletId) ?? ctx.base);
    const entries: MonthEntries = {
      transactions: [...cur.transactionsById.values()].map((t) => ({ ...t, amount: shown(t.amount, t.accountId) })),
      transfers: [...cur.transfersById.values()].map((t) => ({ ...t, amount: shown(t.amount, t.fromAccountId) })),
    };
    const { budget, totals } = withMoves(cur.budget, cur.totals, moves);
    return {
      loading: cur.loading || txLoading,
      now,
      month,
      budget,
      totals,
      moves,
      notes,
      transfers,
      resolutions: settled.map((x) => ({ id: x.id, fromId: x.fromWalletId, toId: x.toWalletId, amount: x.amount })),
      items: cur.itemsByBucket as Record<string, BasketItemSource[]>,
      buckets: cur.buckets,
      wallets,
      baskets: cur.buckets.map((b) => ({ id: b.id, regular: basketCadenceOf(b) !== 'Once', deadline: basketCadenceOf(b) === 'Once' && b.type !== 'Savings' ? lastItemDate(cur.itemsByBucket[b.id] ?? []) : (b.deadline?.toDate() ?? null) })),
      txs,
      entries,
      forecasts: cur.incomeLines.flatMap((l) =>
        l.forecast && l.expectedOn && !l.archived ? [{ id: l.id, name: l.name, amount: toDisplay(ctx, l.amount, l.currency ?? ctx.base), date: l.expectedOn.toDate(), walletId: l.walletId || null, confidence: l.forecast.confidence, state: l.forecast.state }] : [],
      ),
      lineIds: cur.incomeLines.filter((l) => !l.archived).map((l) => l.id),
      dates: quietDates(month, cur.buckets, cur.itemsByBucket),
      categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.transactionType })),
      walletName: (id) => (id ? (walletNames.get(id) ?? 'A wallet') : ''),
      categoryName: (id) => (id ? (categoryNames.get(id) ?? '') : ''),
    };
  }, [live, preview, now, month, cur, docs, txLoading, categories, settled]);
}
