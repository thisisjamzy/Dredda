'use client';

// The Baskets pages, read live from the same Firestore data as Dreda: every
// bucket, its line items, and every transaction or transfer linked to an
// item (plus the payments older items recorded on themselves), so a basket
// can show any month, past or coming.

import { useMemo, useState } from 'react';
import { query, where } from 'firebase/firestore';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { bucketsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import { useAccounts, useCategories, useCurrencyContext } from '@/src/core/shared/firestore/queries';
import { toDisplay, type CurrencyContext } from '@/src/core/shared/firestore/currency';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { addMonths, buildLegacyLinks, monthKeyOf, resolveLink } from '@/src/core/shared/budget/monthBudget';
import type { FirestoreBucket, FirestoreBucketLineItem, FirestoreTransaction, FirestoreTransfer } from '@/src/core/shared/firestore/types';
import { countsInFigures } from '@/src/core/shared/firestore/types';
import { usePreview } from '@/src/shared/lib/usePreview';
import { buildBasketPlans, monthsFrom, type BasketItemSource, type BasketPayment, type BasketPlan, type BasketSource, type BasketWallet } from '../model/baskets';
import { abbreviate, countsAsSavings } from '../model/wallets';
import { SAMPLE_BASKETS, SAMPLE_BASKET_CATEGORIES, SAMPLE_CATEGORY_TYPES, SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS } from './sampleBaskets';
import { SAMPLE_WALLET_VIEWS } from './sampleWallets';
import type { DreddaAccount } from './useWallets';

/** Twelve months back, twelve ahead: enough for "Usually", six months ahead and the month list. */
const BACK = 12;
const AHEAD = 12;

/**
 * Every payment linked to a basket item, in the display currency, signed
 * the way Dreda counts progress (bucketProgress.ts's buildItemSpend): money
 * out for spending and savings, money in for income, a refund takes away.
 */
export function linkedPayments(
  transactions: FirestoreTransaction[],
  transfers: FirestoreTransfer[],
  itemsByBucket: Record<string, FirestoreBucketLineItem[]>,
  buckets: FirestoreBucket[],
  accounts: DreddaAccount[],
  ctx: CurrencyContext,
): BasketPayment[] {
  const currencyOf = new Map(accounts.map((a) => [a.id, a.currency]));
  const legacy = buildLegacyLinks(itemsByBucket);
  const seen = new Set<string>();
  const out: BasketPayment[] = [];
  for (const t of transactions) {
    if (!countsInFigures(t)) continue;
    const date = t.date.toDate();
    const link = resolveLink({ ...t, month: monthKeyOf(date) }, legacy);
    if (!link) continue;
    seen.add(t.id);
    const signed = t.direction === 'Inflow' ? t.amount : -t.amount;
    const progress = t.type === 'Income' ? signed : -signed;
    out.push({ bucketId: link.bucketId, itemId: link.itemId, amount: toDisplay(ctx, progress, currencyOf.get(t.accountId) ?? ctx.base), date, walletId: t.accountId });
  }
  for (const t of transfers) {
    const date = t.date.toDate();
    const link = resolveLink({ ...t, month: monthKeyOf(date) }, legacy);
    if (!link) continue;
    seen.add(t.id);
    out.push({ bucketId: link.bucketId, itemId: link.itemId, amount: toDisplay(ctx, t.amount, currencyOf.get(t.fromAccountId) ?? ctx.base), date, walletId: t.fromAccountId });
  }
  // Older items kept their own payments list; count those not seen above.
  const bucketCurrency = new Map(buckets.map((b) => [b.id, b.currency]));
  for (const [bucketId, items] of Object.entries(itemsByBucket))
    for (const item of items) {
      for (const p of item.payments ?? []) {
        if (seen.has(p.id)) continue;
        seen.add(p.id);
        out.push({ bucketId, itemId: item.id, amount: toDisplay(ctx, p.amount, bucketCurrency.get(bucketId) ?? ctx.base), date: p.date.toDate(), walletId: item.accountId });
      }
      const legacyId = item.transferId || item.expenseId;
      // Only items from before payments[] existed: an empty list means its payments were taken away.
      if (item.payments === undefined && item.completed && legacyId && !seen.has(legacyId)) {
        seen.add(legacyId);
        out.push({ bucketId, itemId: item.id, amount: toDisplay(ctx, item.actualAmount ?? item.amount, bucketCurrency.get(bucketId) ?? ctx.base), date: item.completedAt?.toDate() ?? new Date(), walletId: item.accountId });
      }
    }
  return out;
}

export interface BasketsData {
  loading: boolean;
  now: Date;
  plans: BasketPlan[];
  wallets: BasketWallet[];
  categoryName: (id: string | null) => string;
  categories: { id: string; name: string; type: string }[];
  /** The saved baskets and items, for the edit forms (the sample ones in the preview). */
  sources: BasketSource[];
  itemSources: Record<string, BasketItemSource[]>;
  /** The raw documents, for edits that keep what the forms do not show. */
  buckets: FirestoreBucket[];
  ctx: CurrencyContext | null;
}

export function useBaskets(): BasketsData {
  const preview = usePreview();
  const [today] = useState(() => new Date());
  const now = useMemo(() => (preview ? new Date(2026, 11, 15, 10, 0) : today), [preview, today]);
  const { user, loading: authLoading } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;

  const { data: buckets, loading: bucketsLoading } = useFirestoreCollection<FirestoreBucket>(useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid]));
  const { itemsByBucket, loading: itemsLoading } = useBucketLineItemsByBucket(uid ? buckets : []);
  const { data: txs, loading: txLoading } = useFirestoreCollection<FirestoreTransaction>(useMemo(() => (uid ? query(transactionsRef(uid), where('bucketItem', '!=', null)) : null), [uid]));
  const { data: moves, loading: moveLoading } = useFirestoreCollection<FirestoreTransfer>(useMemo(() => (uid ? query(transfersRef(uid), where('bucketItem', '!=', null)) : null), [uid]));
  const { data: accounts, loading: accountsLoading } = useAccounts();
  const { data: categories } = useCategories();
  const { ctx, loading: ctxLoading } = useCurrencyContext();

  return useMemo((): BasketsData => {
    const months = monthsFrom(addMonths(monthKeyOf(now), -BACK), BACK + AHEAD + 1);
    if (preview !== false) {
      const plans =
        preview === true
          ? buildBasketPlans({ buckets: SAMPLE_BASKETS, itemsByBucket: SAMPLE_BASKET_ITEMS, payments: SAMPLE_BASKET_PAYMENTS, months, toDisplay: (n) => n })
          : [];
      return {
        loading: preview === null,
        now,
        plans,
        wallets: SAMPLE_WALLET_VIEWS.map((w) => ({ id: w.id, name: w.name, shortName: w.shortName, blocked: w.id === 'rainy', savings: w.id === 'rainy' || countsAsSavings(w), balance: w.balance })),
        categoryName: (id) => (id ? (SAMPLE_BASKET_CATEGORIES[id] ?? '') : ''),
        categories: Object.entries(SAMPLE_BASKET_CATEGORIES).map(([id, name]) => ({ id, name, type: SAMPLE_CATEGORY_TYPES[id] ?? 'Expense' })),
        sources: preview === true ? SAMPLE_BASKETS : [],
        itemSources: preview === true ? SAMPLE_BASKET_ITEMS : {},
        buckets: [],
        ctx: null,
      };
    }
    const open = (accounts as DreddaAccount[]).filter((a) => !a.isSystemWallet);
    const payments = linkedPayments(txs, moves, itemsByBucket, buckets, open, ctx);
    const plans = buildBasketPlans({
      buckets: buckets.filter((b) => b.managed !== 'debt_repayments'),
      itemsByBucket,
      payments,
      months,
      toDisplay: (n, currency) => toDisplay(ctx, n, currency ?? ctx.base),
    });
    const names = new Map(categories.map((c) => [c.id, c.name]));
    return {
      loading: authLoading || bucketsLoading || itemsLoading || txLoading || moveLoading || accountsLoading || ctxLoading,
      now,
      plans,
      wallets: open.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name, shortName: a.shortName || abbreviate(a.name), blocked: Boolean(a.notSpendable || a.frozen), savings: countsAsSavings({ type: a.type, blocked: Boolean(a.notSpendable || a.frozen) }), balance: toDisplay(ctx, a.currentBalance ?? 0, a.currency || ctx.base) })),
      categoryName: (id) => (id ? (names.get(id) ?? '') : ''),
      categories: categories.map((c) => ({ id: c.id, name: c.name, type: c.transactionType })),
      sources: buckets,
      itemSources: itemsByBucket,
      buckets,
      ctx,
    };
  }, [preview, now, buckets, itemsByBucket, txs, moves, accounts, categories, ctx, authLoading, bucketsLoading, itemsLoading, txLoading, moveLoading, accountsLoading, ctxLoading]);
}
