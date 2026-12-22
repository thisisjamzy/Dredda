// The design's 11 baskets (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview, never in production). They are
// written as Dreda's own bucket and item documents so they go through the
// same plan builder as live data.

import type { BasketItemSource, BasketPayment, BasketSource } from '../model/baskets';

const stamp = (y: number, m: number, d: number) => ({ toDate: () => new Date(y, m, d) }) as unknown as NonNullable<BasketItemSource['dueDate']>;
const ONCE = { frequency: 'Once' as const, interval: 1 };

const basket = (id: string, name: string, type: BasketSource['type'], cadence: BasketSource['cadence'], extra: Partial<BasketSource> = {}): BasketSource => ({
  id,
  name,
  type,
  cadence,
  archived: false,
  deadline: null,
  currency: 'XAF',
  ...extra,
});

const item = (
  goalId: string,
  id: string,
  name: string,
  amount: number,
  due: [number, number, number],
  categoryId: string,
  accountId: string,
  extra: Partial<BasketItemSource> = {},
): BasketItemSource =>
  ({
    id,
    goalId,
    name,
    amount,
    categoryId,
    accountId,
    dueDate: stamp(...due),
    recurrence: null,
    excludedMonths: [],
    monthOverrides: {},
    completed: false,
    charges: null,
    ...extra,
  }) as BasketItemSource;

export const SAMPLE_BASKETS: BasketSource[] = [
  basket('bills', 'Monthly bills', 'Expense', 'Monthly'),
  basket('food', 'Food', 'Expense', 'Monthly'),
  basket('transport', 'Transport', 'Expense', 'Monthly'),
  basket('school', 'School', 'Expense', 'Monthly'),
  basket('onetime', 'One-time', 'Expense', 'Monthly', { description: 'Extras for this month' }),
  basket('holiday', 'Holiday trip', 'Expense', 'Once', { deadline: stamp(2027, 0, 20), description: 'The day you fly' }),
  basket('car', 'Car insurance', 'Expense', 'Yearly'),
  basket('roof', 'Roof repair', 'Savings', 'Monthly', { targetAmount: 500000, description: 'For the roof' }),
  basket('salary', 'Salary', 'Income', 'Monthly'),
  basket('shop', 'Shop sales', 'Income', 'Weekly'),
  basket('tenant', 'Rent from tenant', 'Income', 'Monthly'),
];

/** Which income pays for an item (Dreda's funding); null takes all of it. */
const from = (...shares: [lineId: string, amount: number | null][]) => ({ funding: shares.map(([lineId, amount]) => ({ lineId, amount })) }) as Partial<BasketItemSource>;

export const SAMPLE_BASKET_ITEMS: Record<string, BasketItemSource[]> = {
  bills: [
    item('bills', 'elec', 'Electricity', 12000, [2026, 0, 18], 'cat-utilities', 'mtn', from(['takings', 6000], ['tenant-rent', 6000])),
    item('bills', 'net', 'Internet', 15000, [2026, 0, 20], 'cat-phone', 'mtn', from(['takings', null])),
    item('bills', 'water', 'Water', 5000, [2026, 0, 22], 'cat-utilities', 'cash', from(['takings', null])),
    item('bills', 'tv', 'TV subscription', 12000, [2026, 0, 28], 'cat-fun', 'mtn', { itemKind: 'payment', expenseKind: 'fixed', ...from(['takings', null]) }),
    item('bills', 'data', 'Phone data', 3000, [2026, 0, 9], 'cat-phone', 'mtn', from(['pay', null])),
    item('bills', 'gas', 'Cooking gas', 10000, [2026, 0, 5], 'cat-utilities', 'cash', from(['tenant-rent', null])),
    item('bills', 'rent', 'Rent', 75000, [2026, 0, 1], 'cat-home', 'everyday', from(['pay', null])),
  ],
  food: [
    item('food', 'groceries', 'Groceries', 46000, [2026, 0, 6], 'cat-food', 'everyday', from(['takings', null])),
    item('food', 'market', 'Market', 30000, [2026, 0, 19], 'cat-food', 'cash', from(['takings', null])),
  ],
  transport: [item('transport', 'taxi', 'Taxi fares', 36000, [2026, 0, 2], 'cat-transport', 'cash', from(['takings', null]))],
  school: [item('school', 'fees', 'School fees', 32000, [2026, 0, 8], 'cat-school', 'mtn', { ...from(['pay', null]), monthOverrides: { '2026-12': { amount: 32000, dueDate: stamp(2026, 11, 30) } } })],
  onetime: [
    item('onetime', 'party', 'Party food', 6000, [2026, 11, 24], 'cat-food', 'cash', { recurrence: ONCE, ...from(['tenant-rent', null]) }),
    item('onetime', 'village', 'Taxi to the village', 4000, [2026, 11, 31], 'cat-transport', 'cash', { recurrence: ONCE, ...from(['tenant-rent', null]) }),
    item('onetime', 'gifts', 'Gifts', 8000, [2026, 11, 12], 'cat-gifts', 'everyday', { recurrence: ONCE, ...from(['tenant-rent', null]) }),
  ],
  holiday: [
    item('holiday', 'visa', 'Visa fee', 35000, [2027, 0, 4], 'cat-travel-papers', 'everyday', from(['debt:njangi', null])),
    item('holiday', 'flight', 'Flight ticket', 95000, [2027, 0, 8], 'cat-travel', 'everyday', from(['debt:njangi', null])),
    item('holiday', 'cover', 'Travel insurance', 10000, [2027, 0, 11], 'cat-insurance', 'everyday', from(['debt:njangi', null])),
    item('holiday', 'hotel', 'Hotel', 40000, [2027, 0, 20], 'cat-travel', 'everyday', from(['debt:njangi', 10000])),
    item('holiday', 'airport', 'Taxi to the airport', 5000, [2027, 0, 20], 'cat-transport', 'cash'),
  ],
  car: [item('car', 'carcover', 'Car insurance', 60000, [2026, 4, 10], 'cat-insurance', 'everyday')],
  roof: [
    item('roof', 'roof-start', 'Start of the month', 25000, [2026, 8, 1], 'cat-savings', 'everyday', { toAccountId: 'rainy', ...from(['pay', null]) }),
    item('roof', 'roof-end', 'End of the month', 25000, [2026, 8, 28], 'cat-savings', 'everyday', { toAccountId: 'rainy', ...from(['pay', null]) }),
  ],
  salary: [item('salary', 'pay', 'Salary', 180000, [2026, 0, 28], 'cat-salary', 'everyday', { toAccountId: 'everyday', incomeMode: 'lump_sum' })],
  shop: [item('shop', 'takings', 'Shop sales', 45000, [2026, 10, 2], 'cat-business', 'mtn', { toAccountId: 'mtn', incomeMode: 'trickle' })],
  tenant: [item('tenant', 'tenant-rent', 'Rent from tenant', 40000, [2026, 0, 5], 'cat-rent-in', 'cash', { toAccountId: 'cash', incomeMode: 'lump_sum' })],
};

export const SAMPLE_BASKET_CATEGORIES: Record<string, string> = {
  'cat-utilities': 'Utilities',
  'cat-phone': 'Phone and internet',
  'cat-fun': 'Entertainment',
  'cat-home': 'Home',
  'cat-food': 'Food',
  'cat-transport': 'Transport',
  'cat-school': 'School',
  'cat-gifts': 'Gifts',
  'cat-travel-papers': 'Travel papers',
  'cat-travel': 'Travel',
  'cat-insurance': 'Insurance',
  'cat-savings': 'Savings',
  'cat-salary': 'Salary',
  'cat-business': 'Business',
  'cat-rent-in': 'Rent',
};

export const SAMPLE_CATEGORY_TYPES: Record<string, string> = { 'cat-savings': 'Savings', 'cat-salary': 'Income', 'cat-business': 'Income', 'cat-rent-in': 'Income' };

const pay = (bucketId: string, itemId: string, amount: number, y: number, m: number, d: number, walletId: string): BasketPayment => ({ bucketId, itemId, amount, date: new Date(y, m, d, 10, 0), walletId });

/** Six months of bills before December, all paid on their day, the water twice missed. */
function pastBills(): BasketPayment[] {
  const out: BasketPayment[] = [];
  for (let m = 5; m <= 10; m += 1)
    for (const it of SAMPLE_BASKET_ITEMS.bills) {
      if (it.id === 'water' && (m === 6 || m === 9)) continue;
      const day = it.dueDate!.toDate().getDate();
      out.push(pay('bills', it.id, it.amount, 2026, m, day, it.accountId ?? 'mtn'));
    }
  return out;
}

export const SAMPLE_BASKET_PAYMENTS: BasketPayment[] = [
  ...pastBills(),
  pay('bills', 'rent', 75000, 2026, 11, 1, 'everyday'),
  pay('bills', 'gas', 10000, 2026, 11, 5, 'cash'),
  pay('bills', 'data', 3000, 2026, 11, 9, 'mtn'),
  pay('food', 'groceries', 50000, 2026, 10, 7, 'everyday'),
  pay('food', 'market', 30000, 2026, 10, 21, 'cash'),
  pay('transport', 'taxi', 38000, 2026, 9, 2, 'cash'),
  pay('transport', 'taxi', 34000, 2026, 10, 2, 'cash'),
  pay('school', 'fees', 30000, 2026, 10, 8, 'mtn'),
  pay('food', 'groceries', 23000, 2026, 11, 6, 'everyday'),
  pay('food', 'market', 25000, 2026, 11, 12, 'cash'),
  pay('transport', 'taxi', 28000, 2026, 11, 2, 'cash'),
  pay('onetime', 'gifts', 8000, 2026, 11, 12, 'everyday'),
  pay('roof', 'roof-start', 13000, 2026, 7, 15, 'everyday'),
  ...[8, 9, 10].flatMap((m) => [pay('roof', 'roof-start', 25000, 2026, m, 1, 'everyday'), pay('roof', 'roof-end', 25000, 2026, m, 28, 'everyday')]),
  pay('roof', 'roof-start', 25000, 2026, 11, 1, 'everyday'),
  pay('salary', 'pay', 180000, 2026, 10, 28, 'everyday'),
  ...[
    [2, 41000],
    [9, 44000],
    [16, 39000],
    [23, 52000],
    [30, 43000],
  ].map(([d, a]) => pay('shop', 'takings', a, 2026, 10, d, 'mtn')),
  pay('shop', 'takings', 45000, 2026, 11, 7, 'mtn'),
  pay('shop', 'takings', 45000, 2026, 11, 14, 'mtn'),
  pay('tenant', 'tenant-rent', 40000, 2026, 10, 5, 'cash'),
  pay('tenant', 'tenant-rent', 40000, 2026, 11, 5, 'cash'),
];
