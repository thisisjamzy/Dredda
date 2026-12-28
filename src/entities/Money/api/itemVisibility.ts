'use client';

// Visible, archived or deleted (James, 28 December 2026), for basket items
// and income kept outside baskets. Delete always works:
//   - nothing recorded against it: it is removed for good;
//   - money recorded against it: it is marked deleted. It is then never
//     shown or counted anywhere, not even among archived items, and the
//     money itself stays where it is (its entries count as not planned).
// Archive keeps what was recorded and shows it among archived items.

import { deleteField, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { deleteBucketLineItemPermanently, recalcBucketTotals } from '@/src/core/shared/firestore/aggregation';
import { restoreItem, retireItem } from '@/src/core/shared/firestore/bucketBudget';
import { allocationsRef, bucketLineItemRef, incomeLineRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';
import type { ItemVisibility } from '@/src/core/shared/firestore/types';

type Undo = (uid: string) => Promise<void>;

export const visibilityOf = (i: { visibility?: ItemVisibility | null; archived?: boolean | null }): ItemVisibility =>
  i.visibility === 'deleted' ? 'deleted' : i.visibility === 'archived' || i.archived ? 'archived' : 'visible';

/** How many records point at the item: entries, money moves and budget moves. */
export async function recordsOn(uid: string, itemId: string): Promise<number> {
  const snaps = await Promise.all([
    getDocs(query(transactionsRef(uid), where('bucketItem.itemId', '==', itemId))),
    getDocs(query(transactionsRef(uid), where('incomeLineId', '==', itemId))),
    getDocs(query(transfersRef(uid), where('bucketItem.itemId', '==', itemId))),
    getDocs(query(allocationsRef(uid), where('from.itemId', '==', itemId))),
    getDocs(query(allocationsRef(uid), where('to.itemId', '==', itemId))),
  ]);
  return new Set(snaps.flatMap((s) => s.docs.map((d) => `${d.ref.parent.id}/${d.id}`))).size;
}

/**
 * Deletes a basket item or an income line. Returns 'gone' when it was
 * removed for good, 'hidden' when it was kept, marked deleted, for the
 * money recorded against it.
 */
export async function deleteItem(uid: string, basketId: string | null, itemId: string): Promise<'gone' | 'hidden'> {
  const records = await recordsOn(uid, itemId);
  const item = basketId ? await getDoc(bucketLineItemRef(uid, basketId, itemId)) : null;
  const line = await getDoc(incomeLineRef(uid, itemId));
  if (records === 0) {
    if (item?.exists()) await deleteBucketLineItemPermanently(uid, basketId!, itemId);
    // Income lines are never removed from the database (firestore.rules): marked deleted they are gone everywhere.
    if (line.exists()) await updateDoc(line.ref, { visibility: 'deleted', archived: true, updatedAt: serverTimestamp() });
    return 'gone';
  }
  if (item?.exists()) {
    await updateDoc(item.ref, { visibility: 'deleted', updatedAt: serverTimestamp() });
    await recalcBucketTotals(uid, basketId!);
  }
  if (line.exists()) await updateDoc(line.ref, { visibility: 'deleted', archived: true, updatedAt: serverTimestamp() });
  return 'hidden';
}

/** Brings a deleted or archived item back to visible (Undo). */
export async function showItem(uid: string, basketId: string | null, itemId: string): Promise<void> {
  const item = basketId ? await getDoc(bucketLineItemRef(uid, basketId, itemId)) : null;
  if (item?.exists()) {
    await updateDoc(item.ref, { visibility: deleteField(), updatedAt: serverTimestamp() });
    await recalcBucketTotals(uid, basketId!);
  }
  const line = await getDoc(incomeLineRef(uid, itemId));
  if (line.exists()) await updateDoc(line.ref, { visibility: deleteField(), archived: false, updatedAt: serverTimestamp() });
}

/**
 * Archives an item: it stops after `lastMonth` (what was recorded stays in
 * its months) and shows among archived items. Undo brings it back.
 */
export async function archiveItem(uid: string, basketId: string | null, itemId: string, lastMonth: string): Promise<Undo> {
  const item = basketId ? await getDoc(bucketLineItemRef(uid, basketId, itemId)) : null;
  if (item?.exists()) {
    await retireItem(uid, basketId!, itemId, lastMonth);
    await updateDoc(item.ref, { visibility: 'archived', updatedAt: serverTimestamp() });
  }
  const line = await getDoc(incomeLineRef(uid, itemId));
  if (line.exists() && !item?.exists()) await updateDoc(line.ref, { visibility: 'archived', [`changesFrom.${nextMonth(lastMonth)}`]: { amount: 0 }, updatedAt: serverTimestamp() });
  return async (u) => {
    if (item?.exists()) {
      await restoreItem(u, basketId!, itemId);
      await updateDoc(bucketLineItemRef(u, basketId!, itemId), { visibility: deleteField(), updatedAt: serverTimestamp() });
    }
    if (line.exists() && !item?.exists()) await updateDoc(incomeLineRef(u, itemId), { visibility: deleteField(), [`changesFrom.${nextMonth(lastMonth)}`]: deleteField(), updatedAt: serverTimestamp() });
  };
}

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
