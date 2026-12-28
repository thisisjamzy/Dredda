'use client';

// Join two items that are really the same payment (James, 27 and 28
// December 2026: two TV items in one basket, each holding part of the
// payments). Every payment and money move linked to the extra item moves to
// the one kept, then the extra item is deleted for good. The kept item's
// plan stays as it is. Moves of budget between items must be undone first.

import { getDocs, query, where } from 'firebase/firestore';
import { assignTransactionToItem, deleteBucketLineItemPermanently, recalcBucketTotals, updateTransferWithAggregation } from '@/src/core/shared/firestore/aggregation';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { allocationsRef, transactionsRef, transfersRef } from '@/src/core/shared/firestore/refs';

export interface JoinPreview {
  payments: number;
  moves: number;
  /** Budget moved into or out of the extra item, still in force: join refuses until they are undone. */
  blocked: number;
}

async function linked(uid: string, itemId: string) {
  const [txs, trs, from, to] = await Promise.all([
    getDocs(query(transactionsRef(uid), where('bucketItem.itemId', '==', itemId))),
    getDocs(query(transfersRef(uid), where('bucketItem.itemId', '==', itemId))),
    getDocs(query(allocationsRef(uid), where('from.itemId', '==', itemId))),
    getDocs(query(allocationsRef(uid), where('to.itemId', '==', itemId))),
  ]);
  return { txs: txs.docs, trs: trs.docs, blocked: [...from.docs, ...to.docs].filter((d) => !d.data().revertedAt).length };
}

/** What joining `extraId` into the kept item would move. */
export async function joinPreview(uid: string, extraId: string): Promise<JoinPreview> {
  const l = await linked(uid, extraId);
  return { payments: l.txs.length, moves: l.trs.length, blocked: l.blocked };
}

/** Joins `extraId` into `keepId` (same basket). */
export async function joinItems(uid: string, basketId: string, keepId: string, extraId: string, ctx: CurrencyContext): Promise<void> {
  if (keepId === extraId) throw new Error('Choose another item to join.');
  const l = await linked(uid, extraId);
  if (l.blocked > 0) throw new Error('Budget was moved into or out of that item. Undo those moves first, then join them.');
  const to = { bucketId: basketId, itemId: keepId };
  for (const d of l.txs) await assignTransactionToItem(uid, { ...d.data(), id: d.id }, to, ctx);
  for (const d of l.trs) {
    const t = d.data();
    await updateTransferWithAggregation(uid, { id: d.id, date: t.date.toDate(), description: t.description, fromAccountId: t.fromAccountId, toAccountId: t.toAccountId, amount: t.amount, charges: t.charges ?? 0, kind: t.kind, bucketItem: to });
  }
  await deleteBucketLineItemPermanently(uid, basketId, extraId);
  await recalcBucketTotals(uid, basketId);
}
