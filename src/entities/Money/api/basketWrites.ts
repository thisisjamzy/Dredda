// Saving baskets with Dreda's own write functions (aggregation.ts), so the
// documents are exactly what Dreda writes: createBucket and
// createBucketLineItem (both guarded against double submits), updateBucket,
// updateBucketLineItem, deleteBucketLineItem, and archive or restore for
// delete and its Undo.

import {
  archiveBucket,
  deleteBucket,
  createBucket,
  createBucketLineItem,
  deleteBucketLineItem,
  restoreBucket,
  updateBucket,
  updateBucketLineItem,
  type CreateBucketInput,
  type CreateBucketLineItemInput,
} from '@/src/core/shared/firestore/aggregation';
import { planItem } from '@/src/core/shared/firestore/bucketBudget';
import { bringInPastExpenses } from '@/src/core/shared/firestore/basketInvestments';
import type { FirestoreBucket } from '@/src/core/shared/firestore/types';
import { updateDoc } from 'firebase/firestore';
import { bucketLineItemRef, bucketRef } from '@/src/core/shared/firestore/refs';
import { planPatch } from '@/src/core/shared/budget/planPatch';
import type { CadenceBasket } from '@/src/core/shared/budget/cadence';
import type { BasketItemSource, SavingsPlan } from '../model/baskets';
import { itemInputsOf, savingAutomation, savingEach, type BasketDraft } from '../model/basketForm';

/** A new basket and the items it starts with. */
export async function createBasket(uid: string, input: CreateBucketInput, items: CreateBucketLineItemInput[]): Promise<string> {
  const id = await createBucket(uid, input);
  for (const item of items) await createBucketLineItem(uid, id, input.kind, item);
  return id;
}

/** Add an item, or save changes to one. */
export async function saveBasketItem(uid: string, basketId: string, basketKind: 'Fixed' | 'Variable', itemId: string | null, input: CreateBucketLineItemInput): Promise<string> {
  if (itemId) {
    await updateBucketLineItem(uid, basketId, itemId, input);
    return itemId;
  }
  return createBucketLineItem(uid, basketId, basketKind, input);
}

/** Delete an item. Dreda refuses one with payments recorded against it, and says why. */
export async function removeBasketItem(uid: string, basketId: string, itemId: string): Promise<void> {
  await deleteBucketLineItem(uid, basketId, itemId);
}

/** What a saved bucket holds, as the input updateBucket takes. Fields it never had stay unset. */
export function savedBucketInput(b: FirestoreBucket): CreateBucketInput {
  const keep = <K extends keyof FirestoreBucket>(k: K) => (b[k] === undefined ? {} : { [k]: b[k] });
  return {
    name: b.name,
    description: b.description ?? '',
    deadline: b.deadline?.toDate() ?? null,
    currency: b.currency,
    kind: b.kind ?? 'Variable',
    type: b.type ?? 'Expense',
    ...keep('categoryId'),
    ...keep('startMonth'),
    ...keep('repeats'),
    ...keep('defaultPaidFrom'),
    ...keep('automationDefault'),
    ...keep('targetAmount'),
    ...keep('cadence'),
    ...keep('cadenceRule'),
    ...keep('investment'),
  } as CreateBucketInput;
}

/** `past`: the expenses it already holds become investments too, in the currency amounts are kept in. */
export async function editBasket(uid: string, basketId: string, input: CreateBucketInput, past?: { currency: string } | null): Promise<void> {
  await updateBucket(uid, basketId, input);
  if (past && input.investment) await bringInPastExpenses(uid, basketId, past.currency);
}

/** Delete is an archive: what was paid stays, and Undo (or Settings, archived baskets) brings it back. */
export async function deleteBasket(uid: string, basketId: string): Promise<void> {
  await archiveBucket(uid, basketId);
}

/** A basket with nothing recorded against it, removed for good with its items (James, 27 December 2026).
 *  Refused, with a message, if anything is linked to it after all. */
export async function deleteEmptyBasket(uid: string, basketId: string): Promise<void> {
  await deleteBucket(uid, basketId);
}

export async function undoDeleteBasket(uid: string, basketId: string): Promise<void> {
  await restoreBucket(uid, basketId);
}

/** Fixed or variable on the list, as people chose it; 'auto' leaves it to Dredda. Dredda's own field. */
export async function setAmountsKind(uid: string, basketId: string, choice: 'auto' | 'fixed' | 'variable'): Promise<void> {
  await updateDoc(bucketRef(uid, basketId), { amountsKind: choice === 'auto' ? null : choice });
}

/** A savings basket's plan: what is already set aside and how it grows. Dredda's own field. */
export async function setSavingsPlan(uid: string, basketId: string, plan: SavingsPlan): Promise<void> {
  await updateDoc(bucketRef(uid, basketId), { savingsPlan: plan });
}

/** Income: the days it arrives between, or null for a set day. Dredda's own field. */
export async function setIncomeWindow(uid: string, basketId: string, window: { from: number; to: number } | null): Promise<void> {
  await updateDoc(bucketRef(uid, basketId), { incomeWindow: window });
}

/** The last month an item applies, or no end (James, 27 December 2026). */
export async function setItemUntil(uid: string, basketId: string, itemId: string, until: string | null): Promise<void> {
  await planItem(uid, basketId, itemId, until ? { month: until, set: { retiredAfter: until }, clear: [], unskip: false } : { month: '', set: {}, clear: ['retiredAfter'], unskip: false });
}

/** A savings basket's monthly saving kept in step with its plan (James, 27 December 2026):
 *  "By a date" plans what each month needs, from this month on; with no saving
 *  yet, one is made. Whenever I can plans nothing, so it is left alone. */
export async function syncSavingsItem(
  uid: string,
  basket: { id: string; cadence: CadenceBasket | null },
  items: BasketItemSource[],
  d: BasketDraft,
  saved: number,
  month: string,
  savingsCategoryId: string | null,
): Promise<void> {
  if (d.kind !== 'savings' || d.growth === 'whenever') return;
  const live = items.filter((i) => !(i as { archived?: boolean }).archived && !((i as { retiredAfter?: string | null }).retiredAfter && (i as { retiredAfter?: string | null }).retiredAfter! < month));
  const automation = savingAutomation(d);
  if (!live.length) {
    const start = d.startMonth && d.startMonth > month ? d.startMonth : month;
    const [input] = itemInputsOf({ ...d, startMonth: start, each: d.growth === 'by_date' ? String(savingEach(d, saved, month)) : d.each }, savingsCategoryId);
    if (input) await saveBasketItem(uid, basket.id, 'Fixed', null, input);
    return;
  }
  for (const i of live) {
    if (d.growth === 'by_date') {
      const each = savingEach(d, saved, month) / live.length;
      if (each > 0.5) await planItem(uid, basket.id, i.id, planPatch(i, month, { amount: Math.ceil(each), dueDay: null }, 'future', basket.cadence));
    }
    await updateDoc(bucketLineItemRef(uid, basket.id, i.id), { automation });
  }
}
