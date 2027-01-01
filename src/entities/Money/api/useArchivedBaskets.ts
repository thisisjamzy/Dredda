'use client';

// Every archived basket, and bringing one back or deleting it.

import { openLedger, useRecords } from '@/src/core/ledger/client';
import { useMemo } from 'react';
import { deleteEmptyBasket, undoDeleteBasket } from './basketWrites';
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
  const { data, loading, error } = useRecords('buckets', (b) => b.archived, [], !uid);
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
  const { book } = openLedger();
  const items = new Set(book.items.filter((i) => i.basketId === basketId).map((i) => i.id));
  return book.active.filter((e) => items.has(e.forItemId ?? '') || items.has(e.sourceItemId ?? '')).length;
}

export const restoreBasket = undoDeleteBasket;
/** Refused while money is recorded in it. */
export const deleteArchivedBasket = deleteEmptyBasket;
