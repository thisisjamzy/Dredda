'use client';

// The lines of the baskets asked for, by basket. A deleted one is never shown
// or counted anywhere (James, 28 December 2026).

import { useMemo } from 'react';
import { useAllRecords } from '@/src/core/ledger/client';
import type { FirestoreBucketLineItem } from '@/src/core/shared/firestore/types';

export function useBucketLineItemsByBucket(buckets: { id: string }[]) {
  const { records, loading } = useAllRecords();
  const key = buckets.map((b) => b.id).sort().join(',');
  const itemsByBucket = useMemo((): Record<string, (FirestoreBucketLineItem & { id: string })[]> => Object.fromEntries(key.split(',').filter(Boolean).map((id) => [id, records?.itemsByBucket[id] ?? []])), [records, key]);
  return { itemsByBucket, loading };
}
