// A ledger's records, with the lookups every sum needs. Build it once when
// the records change, then pass it round. Pure.

import type { Basket, Change, Day, Entry, Item, Ledger, MonthRecord, Wallet } from './types';

export interface LedgerData {
  ledger: Pick<Ledger, 'homeCurrency'>;
  wallets: Wallet[];
  entries: Entry[];
  baskets: Basket[];
  items: Item[];
  changes: Change[];
  months: MonthRecord[];
  /** What 1 of a currency is worth in the home currency on a day. null when it is not known. */
  rateOn?: (currency: string, day: Day) => number | null;
}

export interface Book extends LedgerData {
  wallet: Map<string, Wallet>;
  basket: Map<string, Basket>;
  item: Map<string, Item>;
  /** Active entries only, oldest first. */
  active: Entry[];
  /** Active entries by the item they are for. */
  entriesFor: Map<string, Entry[]>;
  /** Active entries by the item they came from. */
  entriesFrom: Map<string, Entry[]>;
  itemsIn: Map<string, Item[]>;
  /** The baskets inside a basket. */
  inside: Map<string, Basket[]>;
  changesOf: Map<string, Change[]>;
  closed: Set<string>;
}

function groupBy<T>(list: T[], key: (x: T) => string | null): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    if (!k) continue;
    const at = out.get(k);
    if (at) at.push(x);
    else out.set(k, [x]);
  }
  return out;
}

const when = (e: Entry) => e.at?.toMillis?.() ?? 0;

export function bookOf(data: LedgerData): Book {
  const active = data.entries.filter((e) => e.status === 'active').sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : when(a) - when(b)));
  return {
    ...data,
    wallet: new Map(data.wallets.map((w) => [w.id, w])),
    basket: new Map(data.baskets.map((b) => [b.id, b])),
    item: new Map(data.items.map((i) => [i.id, i])),
    active,
    entriesFor: groupBy(active, (e) => e.forItemId),
    entriesFrom: groupBy(active, (e) => e.sourceItemId),
    itemsIn: groupBy(data.items.filter((i) => i.visibility !== 'deleted'), (i) => i.basketId),
    inside: groupBy(data.baskets.filter((b) => b.visibility !== 'deleted'), (b) => b.insideId),
    changesOf: groupBy(data.changes.filter((c) => c.status === 'active'), (c) => c.itemId ?? c.basketId),
    closed: new Set(data.months.filter((m) => m.status === 'closed').map((m) => m.id)),
  };
}

export const basketOfItem = (book: Book, itemId: string | null): Basket | null => {
  const item = itemId ? book.item.get(itemId) : undefined;
  return item ? (book.basket.get(item.basketId) ?? null) : null;
};

export const currencyOfItem = (book: Book, item: Item): string => item.currency ?? book.basket.get(item.basketId)?.currency ?? book.ledger.homeCurrency;

/** The currency an entry's `amount` is in. */
export function currencyOfEntry(book: Book, e: Entry): string {
  const wallet = book.wallet.get(e.fromWalletId ?? e.toWalletId ?? '');
  if (wallet) return wallet.currency;
  const item = book.item.get(e.forItemId ?? e.sourceItemId ?? '');
  return item ? currencyOfItem(book, item) : book.ledger.homeCurrency;
}

/** How much an entry counts for an item it is linked to, in the item's own currency. */
export function amountForItem(book: Book, e: Entry, item: Item, side: 'for' | 'source'): number {
  const arrived = side === 'for' && item.direction === 'hold' && e.toWalletId;
  const walletId = arrived ? e.toWalletId : (e.fromWalletId ?? e.toWalletId);
  const currency = walletId ? book.wallet.get(walletId)?.currency : null;
  if (currency && currency !== currencyOfItem(book, item) && e.forAmount != null) return e.forAmount;
  return arrived ? (e.toAmount ?? e.amount) : e.amount;
}

/** An amount in the home currency: with the entry's own rate when it has one, otherwise the day's. null when no rate is known. */
export function inHome(book: Book, amount: number, currency: string, day: Day, ownRate: number | null = null): number | null {
  if (currency === book.ledger.homeCurrency) return amount;
  const rate = ownRate ?? book.rateOn?.(currency, day) ?? null;
  return rate == null ? null : amount * rate;
}
