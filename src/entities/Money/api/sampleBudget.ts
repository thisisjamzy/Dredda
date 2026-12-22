// The design's budget months (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview, never in production). The sample
// baskets and their payments go through Dreda's buildMonthBudget, exactly
// as live data does, with the unplanned spending the design lists.

import { buildMonthBudget, monthKeyOf, type MonthBudgetInput } from '@/src/core/shared/budget/monthBudget';
import { basketCadenceOf } from '@/src/core/shared/budget/cadence';
import type { BudgetBasketInfo, BudgetTx } from '../model/budget';
import type { MonthEntries } from '../model/incomePage';
import type { BudgetMove, OverspendNote } from '../model/budgetMoves';
import type { WalletTransfer } from '../model/monthMoves';
import { SAMPLE_BASKET_CATEGORIES, SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS, SAMPLE_BASKETS, SAMPLE_CATEGORY_TYPES } from './sampleBaskets';
import { SAMPLE_WALLETS } from './sampleHome';

const UNPLANNED_CATEGORIES: Record<string, string> = {
  'cat-eating': 'Restaurants',
  'cat-repairs': 'Repairs',
  'cat-clothes': 'Clothes',
  'cat-health': 'Health',
  'cat-snacks': 'Snacks',
};

type Spend = [month: number, day: number, name: string, amount: number, wallet: string, category: string, emergency?: boolean];

/** Spending with no basket: December as the design lists it, November's
 *  biggest surprises, and the months before adding up to the design's bars. */
const UNPLANNED: Spend[] = [
  [11, 14, 'Airtime', 2000, 'mtn', 'cat-phone'],
  [11, 13, 'Eating out', 8000, 'mtn', 'cat-eating'],
  [11, 10, 'Airtime', 2000, 'cash', 'cat-phone'],
  [11, 8, 'Shoe repair', 2000, 'cash', 'cat-repairs'],
  [11, 6, 'Airtime', 2000, 'cash', 'cat-phone'],
  [11, 5, 'Birthday gift', 6000, 'everyday', 'cat-gifts'],
  [11, 3, 'Taxi at night', 4000, 'cash', 'cat-transport', true],
  [10, 12, 'Phone repair', 15000, 'everyday', 'cat-repairs', true],
  [10, 21, 'Eating out', 12000, 'mtn', 'cat-eating'],
  [10, 7, 'Wedding gift', 10000, 'everyday', 'cat-gifts'],
  [10, 25, 'Taxi at night', 5000, 'cash', 'cat-transport'],
  [10, 3, 'Airtime', 4000, 'mtn', 'cat-phone'],
  [10, 17, 'Airtime', 4000, 'mtn', 'cat-phone'],
  [10, 27, 'Snacks', 2000, 'cash', 'cat-snacks'],
  ...(
    [
      [6, 72000, 'Clothes', 'cat-clothes'],
      [7, 68000, 'Shoes', 'cat-clothes'],
      [8, 61000, 'Doctor', 'cat-health'],
      [9, 57000, 'Gift', 'cat-gifts'],
    ] as const
  ).flatMap(([m, total, big, bigCat]): Spend[] => [
    [m, 4, 'Eating out', 15000, 'mtn', 'cat-eating'],
    [m, 9, 'Airtime', 6000, 'mtn', 'cat-phone'],
    [m, 14, big, total - 15000 - 6000 - 8000 - 10000, 'everyday', bigCat],
    [m, 19, 'Taxi at night', 8000, 'cash', 'cat-transport'],
    [m, 24, 'Snacks', 10000, 'cash', 'cat-snacks'],
  ]),
];

const bucketType = new Map(SAMPLE_BASKETS.map((b) => [b.id, b.type ?? 'Expense']));

/** Every sample entry, as the page lists them. */
export const SAMPLE_BUDGET_TXS: BudgetTx[] = [
  ...SAMPLE_BASKET_PAYMENTS.map((p, n) => {
    const item = SAMPLE_BASKET_ITEMS[p.bucketId]?.find((i) => i.id === p.itemId);
    return {
      id: `paid-${n}`,
      date: p.date,
      month: monthKeyOf(p.date),
      name: item?.name ?? 'Payment',
      amount: p.amount,
      walletId: p.walletId ?? '',
      categoryId: item?.categoryId ?? null,
      type: bucketType.get(p.bucketId) ?? 'Expense',
      linked: true,
      itemId: p.itemId,
    };
  }),
  ...UNPLANNED.map(([m, d, name, amount, walletId, categoryId, emergency], n) => {
    const date = new Date(2026, m, d, 12, 0);
    return { id: `spent-${n}`, date, month: monthKeyOf(date), name, amount, walletId, categoryId, type: 'Expense', linked: false, emergency: Boolean(emergency) };
  }),
];

export const SAMPLE_BUDGET_BASKETS: BudgetBasketInfo[] = SAMPLE_BASKETS.map((b) => ({
  id: b.id,
  regular: basketCadenceOf(b) !== 'Once',
  deadline: b.deadline?.toDate() ?? null,
}));

export const SAMPLE_CATEGORY_NAMES: Record<string, string> = { ...SAMPLE_BASKET_CATEGORIES, ...UNPLANNED_CATEGORIES };

/** October's taxi fares went over: covered from what was not planned, and explained. */
export const SAMPLE_MOVES: BudgetMove[] = [
  { id: 'move-1', month: '2026-10', from: { kind: 'pool' }, to: { kind: 'item', bucketId: 'transport', itemId: 'taxi', month: '2026-10' }, amount: 2000, reason: 'cover_overspend', transferId: null, at: new Date(2026, 9, 30, 18) },
];

export const SAMPLE_NOTES: OverspendNote[] = [{ id: 'note-1', itemIds: ['taxi'], later: true, avoidability: 'unavoidable', note: 'Fares went up after the rains' }];

/** December's transfers between wallets: to Cash bag on the 1st, and the first half of the roof savings. */
export const SAMPLE_TRANSFERS: WalletTransfer[] = [
  { id: 'move-cash', date: new Date(2026, 11, 1, 9), fromId: 'everyday', toId: 'cash', amount: 20000 },
  { id: 'move-roof', date: new Date(2026, 11, 1, 10), fromId: 'everyday', toId: 'rainy', amount: 25000, itemId: 'roof-start' },
];

const PAID_FROM: Record<string, string> = { 'Shoe repair': 'tenant-rent', 'Eating out': 'takings', Airtime: 'takings' };

/** The month's entries for the income page. Two unplanned ones say which income paid for them. */
export const sampleMonthEntries = (month: string): MonthEntries => ({
  transactions: SAMPLE_BUDGET_TXS.filter((t) => t.month === month).map((t) => ({
    id: t.id,
    date: { toDate: () => t.date },
    amount: t.amount,
    direction: t.type === 'Income' ? 'Inflow' : 'Outflow',
    type: t.type,
    accountId: t.walletId,
    description: t.name,
    bucketItem: t.itemId ? { itemId: t.itemId } : null,
    ...(PAID_FROM[t.name] ? { fundingLineId: PAID_FROM[t.name], fundingSource: 'user' as const } : {}),
  })),
  transfers: [],
});

/** One month of the sample, built by Dreda's engine. */
export const sampleMonthBudget = (month: string) => buildMonthBudget(sampleMonthInput(month));

/** What that engine is given. */
export function sampleMonthInput(month: string, items: typeof SAMPLE_BASKET_ITEMS = SAMPLE_BASKET_ITEMS): MonthBudgetInput {
  const wallets = SAMPLE_WALLETS;
  const savings = SAMPLE_BASKET_PAYMENTS.map((p, n) => ({ p, n })).filter(({ p }) => bucketType.get(p.bucketId) === 'Savings');
  const links = new Map(SAMPLE_BASKET_PAYMENTS.map((p, n) => [`paid-${n}`, { bucketId: p.bucketId, itemId: p.itemId }]));
  const input: MonthBudgetInput = {
    month,
    buckets: SAMPLE_BASKETS.map((b) => ({
      id: b.id,
      name: b.name,
      currency: 'XAF',
      type: b.type ?? 'Expense',
      kind: basketCadenceOf(b) === 'Once' ? 'Variable' : 'Fixed',
      cadence: b.cadence ?? null,
    })) as unknown as MonthBudgetInput['buckets'],
    itemsByBucket: items as MonthBudgetInput['itemsByBucket'],
    transactions: SAMPLE_BUDGET_TXS.filter((t) => t.type !== 'Savings').map(
      (t) =>
        ({
          id: t.id,
          accountId: t.walletId,
          amount: t.amount,
          direction: t.type === 'Income' ? 'Inflow' : 'Outflow',
          type: t.type,
          categoryId: t.categoryId ?? '',
          bucketItem: links.get(t.id) ?? null,
          month: t.month,
        }) as MonthBudgetInput['transactions'][number],
    ),
    transfers: savings.map(({ p, n }) => {
      const item = SAMPLE_BASKET_ITEMS[p.bucketId]?.find((i) => i.id === p.itemId);
      return {
        id: `saved-${n}`,
        fromAccountId: p.walletId,
        toAccountId: item?.toAccountId ?? 'rainy',
        amount: p.amount,
        charges: 0,
        kind: 'Savings',
        bucketItem: { bucketId: p.bucketId, itemId: p.itemId },
        month: monthKeyOf(p.date),
      };
    }) as MonthBudgetInput['transfers'],
    accountType: new Map(wallets.map((w) => [w.id, w.type])),
    allocations: SAMPLE_MOVES.filter((m) => m.month === month).map((m) => ({ ...m, currency: 'XAF', revertedAt: null })) as unknown as MonthBudgetInput['allocations'],
    justifications: [],
    accountCurrency: new Map(wallets.map((w) => [w.id, w.currency])),
    categories: new Map(
      Object.entries(SAMPLE_CATEGORY_NAMES).map(([id, name]) => [id, { name, transactionType: (SAMPLE_CATEGORY_TYPES[id] ?? 'Expense') as 'Expense' | 'Income' | 'Savings' }]),
    ),
    baseCurrency: 'XAF',
    toDisplay: (n) => n,
  };
  return input;
}
