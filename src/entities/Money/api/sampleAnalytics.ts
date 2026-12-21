// The design's Analytics sample (Ama, Tuesday 15 December 2026), for the
// development preview only (?preview, never in production). November and
// December are the Budget sample's own entries; the months before get the
// income and spending that bring them to the design's bars, so nothing
// changes on the pages that already read that sample.

import { plannedSpendingLeft, type AnalyticsIncome, type AnalyticsInput, type AnalyticsTx } from '../model/analytics';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKETS } from './sampleBaskets';
import { SAMPLE_BUDGET_TXS, SAMPLE_CATEGORY_NAMES, sampleMonthBudget } from './sampleBudget';
import { SAMPLE_DEBTS } from './sampleDebts';
import { SAMPLE_WALLETS } from './sampleHome';

const at = (month: number, day: number) => new Date(2026, month, day, 11, 0);
const basketOfItem = new Map(Object.entries(SAMPLE_BASKET_ITEMS).flatMap(([id, items]) => items.map((i) => [i.id, id] as const)));
const basketName = new Map(SAMPLE_BASKETS.map((b) => [b.id, b.name]));

const entry = (id: string, date: Date, kind: AnalyticsTx['kind'], amount: number, itemId: string, walletId: string): AnalyticsTx => {
  const basketId = basketOfItem.get(itemId)!;
  const item = SAMPLE_BASKET_ITEMS[basketId].find((i) => i.id === itemId)!;
  return { id, date, kind, amount, name: item.name, walletId, basketId, basketName: basketName.get(basketId)!, itemId, categoryId: item.categoryId ?? null, categoryName: SAMPLE_CATEGORY_NAMES[item.categoryId ?? ''] ?? '' };
};

/** month, came in, and what food, transport and school add to the entries already there. */
const EARLIER: [month: number, income: number, food: number, taxi: number, school: number][] = [
  [6, 380000, 86000, 35000, 32000],
  [7, 395000, 88000, 34000, 48000],
  [8, 410000, 84000, 36000, 75000],
  [9, 400000, 88000, 0, 50000],
];

const history = EARLIER.flatMap(([mo, income, food, taxi, school]) =>
  [
    entry(`h-pay-${mo}`, at(mo, 28), 'income', 180000, 'pay', 'everyday'),
    entry(`h-rent-${mo}`, at(mo, 5), 'income', 40000, 'tenant-rent', 'cash'),
    entry(`h-shop-a-${mo}`, at(mo, 9), 'income', 80000, 'takings', 'mtn'),
    entry(`h-shop-b-${mo}`, at(mo, 23), 'income', income - 300000, 'takings', 'mtn'),
    entry(`h-food-a-${mo}`, at(mo, 7), 'expense', food / 2, 'groceries', 'everyday'),
    entry(`h-food-b-${mo}`, at(mo, 21), 'expense', food / 2, 'market', 'cash'),
    entry(`h-taxi-${mo}`, at(mo, 2), 'expense', taxi, 'taxi', 'cash'),
    entry(`h-school-${mo}`, at(mo, 8), 'expense', school, 'fees', 'mtn'),
  ].filter((t) => t.amount > 0),
);

const charge = (id: string, month: number, day: number, charges: number) => ({ id, date: at(month, day), fromId: 'mtn', charges });

export function sampleAnalytics(): AnalyticsInput {
  const txs: AnalyticsTx[] = SAMPLE_BUDGET_TXS.filter((t) => t.type === 'Income' || t.type === 'Expense').map((t) => {
    const basketId = t.itemId ? (basketOfItem.get(t.itemId) ?? null) : null;
    return { id: t.id, date: t.date, kind: t.type === 'Income' ? 'income' : 'expense', amount: t.amount, name: t.name, walletId: t.walletId, basketId, basketName: basketId ? basketName.get(basketId)! : null, itemId: t.itemId ?? null, categoryId: t.categoryId, categoryName: SAMPLE_CATEGORY_NAMES[t.categoryId ?? ''] ?? '', emergency: Boolean(t.emergency) };
  });
  // June has only its bills, so the story starts in July.
  const all = [...txs.filter((t) => t.date >= new Date(2026, 6, 1)), ...history];
  const income = (month: string): AnalyticsIncome[] =>
    sampleMonthBudget(month)
      .items.filter((i) => i.type === 'Income')
      .map((i) => {
        const got = all.filter((t) => t.kind === 'income' && t.itemId === i.itemId && t.date.getMonth() + 1 === Number(month.slice(5))).reduce((s, t) => s + t.amount, 0);
        return { itemId: i.itemId, name: i.name, month, walletId: i.accountId, available: i.available, actual: got, unitAmount: i.unitAmount, dueDates: i.dueDates };
      })
      // Before November the shop has no basket in the Budget sample; here it came in as planned.
      .concat(month >= '2026-07' && month < '2026-11' ? [shopBefore(month)] : []);
  const shopBefore = (month: string): AnalyticsIncome => {
    const got = all.filter((t) => t.itemId === 'takings' && t.date.getMonth() + 1 === Number(month.slice(5))).reduce((s, t) => s + t.amount, 0);
    return { itemId: 'takings', name: 'Shop sales', month, walletId: 'mtn', available: got, actual: got, unitAmount: got, dueDates: [] };
  };
  return {
    now: new Date(2026, 11, 15, 10, 0),
    txs: all,
    transfers: [charge('c1', 8, 10, 1000), charge('c2', 9, 6, 1000), charge('c3', 9, 13, 750), charge('c4', 10, 6, 750), charge('c5', 10, 12, 750), charge('c6', 11, 2, 500), charge('c7', 11, 8, 250), charge('c8', 11, 13, 500)],
    savingsFlows: SAMPLE_BUDGET_TXS.filter((t) => t.type === 'Savings').map((t) => ({ date: t.date, walletId: 'rainy', amount: t.amount })),
    wallets: SAMPLE_WALLETS.map((w) => ({ id: w.id, name: w.name, balance: w.balance, savings: w.id === 'rainy' })),
    debts: SAMPLE_DEBTS,
    checks: [
      { at: at(8, 30), missing: { cash: 14000 } },
      { at: at(9, 31), missing: { cash: 9000, mtn: 6000 } },
      { at: at(10, 14), missing: { cash: 8000 } },
      { at: at(11, 15), missing: { cash: 5000, mtn: 6500 } },
    ],
    income,
    plannedLeft: plannedSpendingLeft(sampleMonthBudget('2026-12').items),
    goal: { id: 'roof', name: 'Roof repair', target: 500000, saved: 188000, monthly: 50000 },
  };
}
