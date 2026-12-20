'use client';

// Every archived basket, live (Dreda's buckets where archived == true), and
// Dreda's restore and delete (aggregation.ts).

import { useMemo } from 'react';
import { getCountFromServer, query, where } from 'firebase/firestore';
import { deleteBucket, restoreBucket } from '@/src/core/shared/firestore/aggregation';
import { useFirestoreCollection } from '@/src/core/shared/firestore/hooks';
import { bucketsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import type { FirestoreBucket } from '@/src/core/shared/firestore/types';
import { useFirebaseUser } from '@/src/core/shared/hooks/useFirebaseUser';
import { usePreview } from '@/src/shared/lib/usePreview';
import { byArchived, repeatsOf, type ArchivedBasket } from '../model/archivedBaskets';

const at = (m: number, d: number) => new Date(2026, m - 1, d, 12);
export const SAMPLE_ARCHIVED: ArchivedBasket[] = [
  { id: 'wedding', name: 'Wedding gift', repeats: 'once', archivedOn: at(11, 2) },
  { id: 'phone', name: 'Phone repair', repeats: 'once', archivedOn: at(9, 14) },
  { id: 'old-rent', name: 'Old rent', repeats: 'monthly', archivedOn: at(7, 1) },
];
/** Payments linked in the sample: Wedding gift's six, as drawn. */
const SAMPLE_LINKED: Record<string, number> = { wedding: 6 };

export function useArchivedBaskets(): { loading: boolean; failed: boolean; baskets: ArchivedBasket[] } {
  const preview = usePreview();
  const { user } = useFirebaseUser();
  const uid = preview === false ? user?.uid : undefined;
  const { data, loading, error } = useFirestoreCollection<FirestoreBucket>(useMemo(() => (uid ? query(bucketsRef(uid), where('archived', '==', true)) : null), [uid]));
  return useMemo(() => {
    if (preview) return { loading: false, failed: false, baskets: SAMPLE_ARCHIVED };
    return {
      loading: preview === null || !uid || loading,
      failed: Boolean(error),
      baskets: data
        .filter((b) => !b.managed)
        .map((b) => ({ id: b.id, name: b.name, repeats: repeatsOf(b.repeats, b.kind), archivedOn: b.updatedAt?.toDate() ?? null }))
        .sort(byArchived),
    };
  }, [preview, uid, data, loading, error]);
}

/** Payments (transactions and transfers) linked to the basket's items. */
export async function linkedPayments(uid: string | null, basketId: string): Promise<number> {
  if (!uid) return SAMPLE_LINKED[basketId] ?? 0;
  const [tx, tr] = await Promise.all([
    getCountFromServer(query(transactionsRef(uid), where('bucketItem.bucketId', '==', basketId))),
    getCountFromServer(query(transfersRef(uid), where('bucketItem.bucketId', '==', basketId))),
  ]);
  return tx.data().count + tr.data().count;
}

export const restoreBasket = (uid: string, id: string) => restoreBucket(uid, id);
/** Dreda's delete: refused while payments or budget moves point at its items. */
export const deleteArchivedBasket = (uid: string, id: string) => deleteBucket(uid, id);
