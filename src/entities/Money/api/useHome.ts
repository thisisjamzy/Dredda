'use client';

import { newest, useAllRecords, useRecords } from '@/src/core/ledger/client';
import { useMemo, useState } from 'react';
import { useCategories } from '@/src/core/shared/firestore/queries';
import { toDisplay, toDisplayAt } from '@/src/core/shared/firestore/currency';
import { countsInFigures } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { recordedAt } from '@/src/core/shared/time/recordedAt';
import { useMonthBudget } from '@/src/core/shared/hooks/useMonthBudget';
import { monthKeyOf, type ItemMonth } from '@/src/core/shared/budget/monthBudget';
import { balanceOf, billsOf, moneyToMove, orderWallets, unaccountedOf, paymentsLeft, whereItWent, type HomeItem, type HomeWallet } from '../model/home';
import { recentRows } from '../model/recent';
import { customColourOf, toneOf } from '../model/wallets';
import { returnsOf } from '../model/payments';
import { useInvestments } from './useInvestments';
import { usePreview } from '@/src/shared/lib/usePreview';
import { sampleHome } from './sampleHome';

const RECENT = 6;

export function toHomeItem(i: ItemMonth): HomeItem {
  return {
    key: i.key,
    bucketId: i.bucketId,
    bucketName: i.bucketName,
    name: i.name,
    type: i.type,
    archived: i.archived,
    closed: i.closed,
    due: i.due,
    dueDates: i.dueDates,
    unitAmount: i.unitAmount,
    available: i.available,
    actual: i.actual,
    accountId: i.accountId,
  };
}

/** Everything Home shows, from the open ledger. */
export function useHome() {
  const { user } = useFirebaseUser();
  const [now] = useState(() => new Date());
  const month = monthKeyOf(now);
  const cur = useMonthBudget(month);
  const { ctx } = cur;
  const { data: categories } = useCategories();

  const { data: txAll, loading: txLoading } = useRecords('transactions');
  const { data: trAll, loading: trLoading } = useRecords('transfers');
  const txDocs = useMemo(() => newest(txAll, RECENT * 2), [txAll]);
  const trDocs = useMemo(() => newest(trAll, RECENT), [trAll]);

  // What balance checks found missing and no entry has explained yet.
  const gap = useAllRecords().records?.unaccounted ?? null;

  const preview = usePreview();
  const live = useMemo(() => {
    const wallets: (HomeWallet & { currency: string })[] = orderWallets(
      cur.accounts
        .filter((a) => !a.archived)
        .map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          tone: toneOf(a.type, (a as { cardTone?: string | null }).cardTone),
          colour: customColourOf((a as { cardTone?: string | null }).cardTone),
          currency: a.currency,
          balance: toDisplay(ctx, a.currentBalance, a.currency),
          locked: toDisplay(ctx, a.lockedAmount ?? 0, a.currency),
          frozen: Boolean(a.frozen),
          notSpendable: Boolean(a.notSpendable),
        })),
    );
    const walletById = new Map(wallets.map((w) => [w.id, w]));
    const items: HomeItem[] = cur.budget.items.map(toHomeItem);
    const payments = paymentsLeft(items);
    const categoryName = new Map(categories.map((c) => [c.id, c.name]));
    const basketName = new Map(cur.buckets.map((b) => [b.id, b.name]));
    const recent = recentRows(
      txDocs.filter(countsInFigures).filter((t) => !t.pairedTransferId).map((t) => ({ ...t, date: recordedAt(t).date, bucketItem: t.bucketItem ?? null })),
      trDocs.map((t) => ({ ...t, date: recordedAt(t).date })),
      {
        wallet: (id) => walletById.get(id)?.name ?? 'A wallet',
        category: (id) => (id ? (categoryName.get(id) ?? '') : ''),
        basket: (id) => basketName.get(id) ?? 'A basket',
        item: (b, i) => cur.itemsByBucket[b]?.find((x) => x.id === i)?.name ?? null,
        display: (n, walletId, at) => toDisplayAt(ctx, n, walletById.get(walletId)?.currency ?? ctx.base, at),
      },
      RECENT,
    );
    return {
      loading: cur.loading || txLoading || trLoading,
      now,
      name: user?.displayName ?? '',
      wallets,
      balance: balanceOf(wallets),
      payments,
      bills: billsOf(payments),
      unaccounted: unaccountedOf(gap ? toDisplay(ctx, gap.currentBalance, gap.currency) : 0),
      move: moneyToMove(wallets, payments),
      spending: whereItWent(items, cur.budget.flows.unplannedSpent),
      items,
      recent,
    };
  }, [cur, ctx, categories, txDocs, trDocs, txLoading, trLoading, gap, now, user]);
  const sample = useMemo(() => (preview ? sampleHome() : null), [preview]);
  const base = sample ?? live;
  // Investment returns still to come in this month, late ones first: money in, never in Bills due.
  const inv = useInvestments();
  return useMemo(
    () => ({ ...base, loading: base.loading || inv.loading, returns: inv.loading ? [] : returnsOf(inv.investments, monthKeyOf(base.now), base.now).filter((r) => !r.paid) }),
    [base, inv],
  );
}

/** Calendar dots for another month than this one. */
export function useMonthItems(month: string | null): HomeItem[] {
  const other = useMonthBudget(month);
  return useMemo(
    () =>
      other.budget.items.map(toHomeItem),
    [other.budget.items],
  );
}
