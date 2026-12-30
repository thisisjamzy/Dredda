// A payment linked to an item counts towards that item (James, 30 December
// 2026: TV Stand, due 31 March, paid 55 000 on 22 December and linked to it,
// showed "Paid 0" in March and a separate ticked TV Stand row in December).
//
// For a one-time item, every payment linked to it counts in the month the
// item is due, whenever it was made, so the item shows what was paid for it
// (several payments add up) and the month it was paid in does not count it
// again as spending off the plan. An item that repeats keeps counting each
// payment in its own month, as before: that payment is that month's bill.
//
// This only changes which month a linked payment is read in; wallets and
// entries keep their real dates. Pure.

import { itemSchedule, type CadenceBasket, type CadenceItem } from './cadence';
import type { FirestoreTransaction } from '../firestore/types';

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

type Item = CadenceItem & { id: string };

/** The month a one-time item is due in; null for an item that repeats or has no date. */
export function oneTimeMonth(item: Item, bucket: CadenceBasket | null | undefined): string | null {
  const spec = itemSchedule(item, bucket ?? null);
  if (!spec || spec.frequency !== 'Once' || spec.rule) return null;
  return monthKey(spec.anchor);
}

/** Every one-time item's due month, by item id. */
export function dueMonths(itemsByBucket: Record<string, Item[]>, buckets: (CadenceBasket & { id: string })[]): Map<string, string> {
  const basketOf = new Map(buckets.map((b) => [b.id, b]));
  const out = new Map<string, string>();
  for (const [bucketId, items] of Object.entries(itemsByBucket)) {
    for (const item of items) {
      const m = oneTimeMonth(item, basketOf.get(bucketId));
      if (m) out.set(item.id, m);
    }
  }
  return out;
}

/** The month a payment counts in: its one-time item's month, else its own (or the month it was said to be for). */
export function paymentMonth(t: Pick<FirestoreTransaction, 'bucketItem' | 'date' | 'forMonth'> & { month?: string }, due: ReadonlyMap<string, string>): string {
  const own = t.forMonth || t.month || monthKey(t.date.toDate());
  const itemId = t.bucketItem?.itemId;
  return (itemId && due.get(itemId)) || own;
}

/**
 * A month's entries for the budget: the month's own, less payments for a
 * one-time item due in another month, plus payments made in other months
 * for a one-time item due in this one (from `linkedEver`). Each carries the
 * month it counts in.
 */
export function monthEntries<T extends FirestoreTransaction>(month: string, own: T[], linkedEver: T[], due: ReadonlyMap<string, string>): T[] {
  // Other entries stay exactly as they were.
  const elsewhere = (t: T) => Boolean(t.bucketItem && due.has(t.bucketItem.itemId) && due.get(t.bucketItem.itemId) !== month);
  const kept = own.filter((t) => !elsewhere(t)).map((t) => (t.bucketItem && due.get(t.bucketItem.itemId) === month ? { ...t, month } : t));
  const ids = new Set(own.map((t) => t.id));
  const brought = linkedEver.filter((t) => !ids.has(t.id) && t.bucketItem && due.get(t.bucketItem.itemId) === month).map((t) => ({ ...t, month }));
  return [...kept, ...brought];
}
