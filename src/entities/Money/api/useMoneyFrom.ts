'use client';

// Where an investment's money came from (James, 22 December 2026): the
// income each amount put in was paid from. An expense of an investment
// basket follows its item's plan for its month, as every expense does.

import { useMemo } from 'react';
import { query } from 'firebase/firestore';
import { debtFundingKey, storedFundingIn, type FundingBasket, type FundingItem } from '@/src/core/shared/budget/funding';
import { investmentLineKey } from '@/src/core/shared/budget/otherIncome';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { bucketsRef, debtsRef, incomeLinesRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreBucket, FirestoreDebt, FirestoreIncomeLine } from '@/src/core/shared/firestore/types';
import { useBucketLineItemsByBucket } from '@/src/core/shared/hooks/useBucketLineItemsByBucket';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { monthKeyOfDate } from '../model/basketForm';
import { moneyFrom, type InvestmentSource, type MoneyFrom } from '../model/investments';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKETS } from './sampleBaskets';

const NO_BASKETS: FirestoreBucket[] = [];

export function useMoneyFrom(source: InvestmentSource | undefined, investments: InvestmentSource[]): { money: MoneyFrom[]; loading: boolean } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data: buckets, loading: bucketsLoading } = useFirestoreCollection<FirestoreBucket>(useMemo(() => (uid ? query(bucketsRef(uid)) : null), [uid]));
  const { itemsByBucket, loading: itemsLoading } = useBucketLineItemsByBucket(uid ? buckets : NO_BASKETS);
  const { data: allLines, loading: linesLoading } = useFirestoreCollection<FirestoreIncomeLine>(useMemo(() => (uid ? query(incomeLinesRef(uid)) : null), [uid]));
  const lines = useMemo(() => allLines.filter((l) => l.visibility !== 'deleted'), [allLines]);
  const { data: debts, loading: debtsLoading } = useFirestoreCollection<FirestoreDebt>(useMemo(() => (uid ? query(debtsRef(uid)) : null), [uid]));

  return useMemo(() => {
    const loading = preview === null || (preview === false && (bucketsLoading || itemsLoading || linesLoading || debtsLoading));
    if (!source || loading) return { money: [], loading };
    const baskets = (preview ? SAMPLE_BASKETS : buckets) as { id: string; type?: string | null }[];
    const items = (preview ? SAMPLE_BASKET_ITEMS : itemsByBucket) as Record<string, ({ id: string; name: string } & FundingItem)[]>;
    const names = new Map<string, string>([
      ...baskets.filter((b) => b.type === 'Income').flatMap((b) => (items[b.id] ?? []).map((i) => [i.id, i.name] as const)),
      ...lines.map((l) => [l.id, l.name] as const),
      ...debts.map((d) => [debtFundingKey(d.id), d.name] as const),
      ...investments.map((i) => [investmentLineKey(i.id), i.name] as const),
    ]);
    const planOf = (link: { bucketId: string; itemId: string }, date: Date) => {
      const item = items[link.bucketId]?.find((i) => i.id === link.itemId);
      return item ? storedFundingIn(item, monthKeyOfDate(date), baskets.find((b) => b.id === link.bucketId) as FundingBasket).map((f) => f.lineId) : [];
    };
    return { loading, money: moneyFrom(source, planOf, (id) => names.get(id) ?? 'An income no longer here') };
  }, [preview, source, investments, buckets, itemsByBucket, lines, debts, bucketsLoading, itemsLoading, linesLoading, debtsLoading]);
}
