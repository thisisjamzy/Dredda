// The design's Transactions sample (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview on a page, never in production). It
// goes through the same row builder as live data.

import { ledgerRows, type LedgerNames, type LedgerTransfer, type LedgerTx } from '../model/ledger';
import type { LedgerLookups } from '../model/ledgerFields';
import type { StoredEntry } from '../model/entry';
import { SAMPLE_WALLETS } from './sampleHome';

const at = (month: number, day: number, h: number, m: number) => new Date(2026, month, day, h, m);
const DEC = 11;

export const SAMPLE_LOOKUPS: LedgerLookups = {
  wallets: SAMPLE_WALLETS.map(({ id, name }) => ({ id, name })),
  baskets: [
    { id: 'food', name: 'Food' },
    { id: 'transport', name: 'Transport' },
    { id: 'shop', name: 'Shop sales' },
    { id: 'onetime', name: 'One-time' },
    { id: 'bills', name: 'Monthly bills' },
  ],
  items: [
    { id: 'groceries', name: 'Groceries', bucketId: 'food' },
    { id: 'taxi', name: 'Taxi fares', bucketId: 'transport' },
    { id: 'bus', name: 'Bus fare', bucketId: 'transport' },
    { id: 'sales', name: 'Shop sales', bucketId: 'shop' },
    { id: 'customer', name: 'Customer payment', bucketId: 'shop' },
    { id: 'gifts', name: 'Gifts', bucketId: 'onetime' },
    { id: 'data', name: 'Phone data', bucketId: 'bills' },
    { id: 'elec', name: 'Electricity', bucketId: 'bills' },
  ],
  categories: [
    { id: 'cooking', name: 'Home cooking' },
    { id: 'commute', name: 'Commute' },
    { id: 'travel', name: 'Travel' },
    { id: 'business', name: 'Business' },
    { id: 'phone', name: 'Phone and internet' },
    { id: 'restaurants', name: 'Restaurants' },
    { id: 'gifts', name: 'Gifts' },
    { id: 'utilities', name: 'Utilities' },
  ],
};

const tx = (id: string, type: string, day: Date, amount: number, accountId: string, categoryId: string, description: string, link: [string, string] | null): LedgerTx => ({
  id,
  type,
  direction: type === 'Income' ? 'Inflow' : 'Outflow',
  description,
  accountId,
  categoryId,
  amount,
  date: day,
  bucketItem: link ? { bucketId: link[0], itemId: link[1] } : null,
});

export const SAMPLE_TXS: LedgerTx[] = [
  tx('groceries-15', 'Expense', at(DEC, 15, 9, 12), 6500, 'cash', 'cooking', 'Tomatoes, rice and oil', ['food', 'groceries']),
  tx('taxi-15', 'Expense', at(DEC, 15, 7, 45), 1000, 'cash', 'commute', 'Ride to work', ['transport', 'taxi']),
  tx('sales-14', 'Income', at(DEC, 14, 18, 20), 45000, 'mtn', 'business', "Monday's takings", ['shop', 'sales']),
  tx('airtime-14', 'Expense', at(DEC, 14, 12, 5), 2000, 'mtn', 'phone', 'Extra data for a call', null),
  tx('eating-13', 'Expense', at(DEC, 13, 13, 15), 8000, 'mtn', 'restaurants', 'Lunch with family', null),
  tx('gifts-12', 'Expense', at(DEC, 12, 10, 0), 8000, 'everyday', 'gifts', 'For the family', ['onetime', 'gifts']),
  tx('customer-11', 'Income', at(DEC, 11, 10, 32), 25000, 'mtn', 'business', 'Two dresses', ['shop', 'customer']),
  tx('bus-11', 'Expense', at(DEC, 11, 8, 10), 5000, 'cash', 'travel', 'Trip to Douala', ['transport', 'bus']),
  tx('data-9', 'Expense', at(DEC, 9, 19, 5), 3000, 'mtn', 'phone', 'Weekly bundle', ['bills', 'data']),
  tx('elec-nov', 'Expense', at(10, 18, 8, 30), 11800, 'mtn', 'utilities', 'November bill', ['bills', 'elec']),
  tx('elec-oct', 'Expense', at(9, 18, 9, 2), 12100, 'mtn', 'utilities', 'October bill', ['bills', 'elec']),
  tx('elec-sep', 'Expense', at(8, 18, 7, 55), 11600, 'mtn', 'utilities', 'September bill', ['bills', 'elec']),
];

export const SAMPLE_TRANSFERS: LedgerTransfer[] = [
  { id: 'move-13', description: 'For the week ahead', notes: '', fromAccountId: 'mtn', toAccountId: 'everyday', amount: 50000, date: at(DEC, 13, 16, 40) },
];

export const SAMPLE_NAMES: LedgerNames = {
  wallet: (id) => SAMPLE_LOOKUPS.wallets.find((w) => w.id === id)?.name ?? 'A wallet',
  category: (id) => SAMPLE_LOOKUPS.categories.find((c) => c.id === id)?.name ?? '',
  basket: (id) => SAMPLE_LOOKUPS.baskets.find((b) => b.id === id)?.name ?? 'A basket',
  item: (_b, i) => SAMPLE_LOOKUPS.items.find((x) => x.id === i)?.name ?? null,
  display: (n) => n,
};

export function sampleLedger() {
  return ledgerRows(SAMPLE_TXS, SAMPLE_TRANSFERS, SAMPLE_NAMES);
}

/** A sample entry as Edit transaction reads it (?preview only; it is never saved). */
export function sampleStoredEntry(id: string): StoredEntry | null {
  const t = SAMPLE_TXS.find((x) => x.id === id);
  if (t) return { id, record: 'transaction', date: t.date, timeSource: 'user', amount: t.amount, description: t.description, type: t.type, direction: t.direction, accountId: t.accountId, categoryId: t.categoryId, bucketItem: t.bucketItem, emergency: t.emergency };
  const m = SAMPLE_TRANSFERS.find((x) => x.id === id);
  if (m) return { id, record: 'transfer', date: m.date, timeSource: 'user', amount: m.amount, description: m.description, fromAccountId: m.fromAccountId, toAccountId: m.toAccountId, charges: m.charges ?? 0, kind: 'Wallet to wallet' };
  return null;
}

/** The sample's basket progress for the details panel: paid and planned this month. */
export const SAMPLE_BASKET_PROGRESS: Record<string, { paid: number; planned: number }> = {
  food: { paid: 48000, planned: 76000 },
  transport: { paid: 22000, planned: 30000 },
  bills: { paid: 96000, planned: 140000 },
  onetime: { paid: 8000, planned: 20000 },
  shop: { paid: 70000, planned: 120000 },
};
