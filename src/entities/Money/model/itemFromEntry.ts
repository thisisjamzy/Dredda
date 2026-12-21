// New basket item from an entry (build brief C2): which step to show, the
// baskets to choose from, the item filled in from the entry, and what saving
// it does. The writes are Dreda's (createBucketLineItem, then
// assignTransactionToItem in one step). Pure.

import type { BasketPlan } from './baskets';
import { emptyItem, type ItemDraft } from './basketForm';
import { dayOf, type StoredEntry } from './entry';
import { amount, monthName } from './format';

export interface BasketChoice {
  id: string;
  name: string;
  /** "7 items, 96 000 a month"; "December, 2 items so far"; "185 000 in January" */
  line: string;
}

/** The window's step: still loading, one of the three dead ends, or choosing a basket. */
export type FromEntryState =
  | { kind: 'loading' }
  | { kind: 'gone' }
  | { kind: 'inBasket'; basket: string }
  | { kind: 'noBasket'; flow: 'expense' | 'income' }
  | { kind: 'choose'; flow: 'expense' | 'income'; choices: BasketChoice[] };

const items = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** A basket's second line in "Which basket?". */
export function choiceLine(p: BasketPlan, now: Date): string {
  const month = monthOf(now);
  if (p.shape === 'once' || p.shape === 'month_by_month') {
    const months = Object.keys(p.planned).filter((m) => (p.planned[m] ?? 0) > 0).sort();
    const later = months.find((m) => m > month);
    if (p.shape === 'once' && !months.includes(month) && later) {
      const [y, m] = later.split('-').map(Number);
      return `${amount(p.planned[later])} in ${monthName(new Date(y, m - 1, 1))}`;
    }
    return `${monthName(now)}, ${items(p.itemCount)} so far`;
  }
  if (p.shape === 'seasonal') {
    const next = Object.keys(p.planned).filter((m) => m >= month && (p.planned[m] ?? 0) > 0).sort()[0];
    if (!next) return items(p.itemCount);
    const [y, m] = next.split('-').map(Number);
    return `${items(p.itemCount)}, ${amount(p.planned[next])} in ${monthName(new Date(y, m - 1, 1))}`;
  }
  return `${items(p.itemCount)}, ${amount(p.planned[month] ?? 0)} a month`;
}

/**
 * Which step to show. `entry` is null while it loads and 'gone' once it is
 * known not to be there. A transfer, or a debt payment, is never turned into
 * an item, so it counts as gone.
 */
export function fromEntryState(entry: StoredEntry | 'gone' | null, plans: BasketPlan[], now: Date): FromEntryState {
  if (entry === null) return { kind: 'loading' };
  if (entry === 'gone' || entry.record !== 'transaction' || entry.isDebtRepayment) return { kind: 'gone' };
  if (entry.bucketItem) {
    const basket = plans.find((p) => p.id === entry.bucketItem!.bucketId);
    return { kind: 'inBasket', basket: basket?.name ?? 'a basket' };
  }
  const flow = entry.direction === 'Inflow' ? 'income' : 'expense';
  const choices = plans.filter((p) => p.flow === flow).map((p) => ({ id: p.id, name: p.name, line: choiceLine(p, now) }));
  return choices.length ? { kind: 'choose', flow, choices } : { kind: 'noBasket', flow };
}

/** The item, filled in from the entry: its words (or category), amount, day, wallet and category. */
export function itemOfEntry(entry: StoredEntry, categoryName: string | undefined): ItemDraft {
  return {
    ...emptyItem(entry.accountId ?? null, entry.categoryId ?? null),
    name: entry.description?.trim() || categoryName || '',
    amount: String(entry.amount),
    due: dayOf(entry.date),
  };
}

/** "Filled in from Eating out." */
export const filledFrom = (entry: StoredEntry, categoryName: string | undefined) => entry.description?.trim() || categoryName || 'the entry';

/**
 * What happens (as drawn): the basket gets the item, the entry counts as
 * planned, and for spending the month's unplanned total drops by the entry.
 */
export function whatHappens(basket: string, item: ItemDraft, entry: StoredEntry, unplanned: number | null): string[] {
  const lines = [`${basket} gets a new item, ${item.name.trim() || 'with no name yet'}, ${amount(Number(item.amount.replace(/\D/g, '')) || 0)}.`, 'The entry goes into it and counts as planned.'];
  if (entry.direction !== 'Inflow' && unplanned !== null) {
    lines.push(`Unplanned in ${monthName(entry.date)} goes from ${amount(unplanned)} to ${amount(Math.max(0, unplanned - entry.amount))}.`);
  }
  return lines;
}

/** The message on Transactions once it is saved. */
export const itemAddedMessage = (item: ItemDraft, basket: string) => `${item.name.trim()} added to ${basket}. It now counts as planned.`;
