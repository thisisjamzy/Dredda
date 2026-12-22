// Loans and investment returns in the month budget (James, 22 December 2026).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withoutWaiting, withOtherIncome, type MonthReturns, type OtherIncomeTx } from '../src/core/shared/budget/otherIncome';
import { returnsInMonth } from '../src/core/shared/budget/investmentReturns';
import { monthTotals } from '../src/core/shared/budget/monthTotals';
import { buildMonthBudget } from '../src/core/shared/budget/monthBudget';
import { fundingView } from '../src/core/shared/budget/funding';
import { sampleMonthBudget, sampleMonthInput } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';

const now = new Date(2026, 11, 15, 10);
const loan = (extra: Partial<OtherIncomeTx> = {}): OtherIncomeTx => ({ id: 'l1', type: 'Income', direction: 'Inflow', amount: 100000, date: new Date(2026, 11, 3), accountId: 'everyday', description: 'School fees loan', incomeSubtype: 'debt_financing', linkedDebtId: 'fees', ...extra });
const farm: MonthReturns = { id: 'poultry', name: 'Poultry farm', every: 'month', walletId: 'everyday', days: [{ key: '2026-12-01', date: new Date(2026, 11, 1), amount: 25000 }] };
const back = (id: string, amount: number): OtherIncomeTx => ({ id, type: 'Income', direction: 'Inflow', amount, date: new Date(2026, 11, 1), accountId: 'everyday', linkedInvestmentId: 'poultry', investmentPart: 'return' });
/** December with Electricity paid by the farm. */
const fromFarm = () => buildMonthBudget(sampleMonthInput('2026-12', { ...SAMPLE_BASKET_ITEMS, bills: SAMPLE_BASKET_ITEMS.bills.map((i) => (i.id === 'elec' ? { ...i, funding: [{ lineId: 'investment:poultry', amount: null }] } : i)) }));

test('a loan is income in the month it arrives, for what arrived', () => {
  const before = monthTotals(sampleMonthBudget('2026-12'), now);
  // Its entry is in the budget it is built from, as in live data.
  const input = sampleMonthInput('2026-12');
  input.transactions = [...input.transactions, { ...loan(), month: '2026-12', categoryId: '', bucketItem: null } as unknown as (typeof input.transactions)[number]];
  const b = withOtherIncome(buildMonthBudget(input), [loan()], []);
  const after = monthTotals(b, now);
  assert.equal(after.income.expected, before.income.expected + 100000);
  assert.equal(after.income.received, before.income.received + 100000);
  assert.equal(after.leftToPlan, before.leftToPlan + 100000);
  const row = fundingView(b).rows.find((r) => r.lineId === 'debt:fees')!;
  assert.deepEqual([row.name, row.expected, row.received], ['School fees loan', 100000, 100000]);
});

test('a loan an income already holds is not counted twice, and lending is not income', () => {
  const b = sampleMonthBudget('2026-12');
  const taken = b.items.find((i) => i.type === 'Income' && i.transactionIds.length)!.transactionIds[0];
  assert.equal(withOtherIncome(b, [loan({ id: taken })], []), b);
  assert.equal(withOtherIncome(b, [loan({ direction: 'Outflow', type: 'Expense' })], []), b);
});

test('returns join the month only once something is planned from them', () => {
  const plain = sampleMonthBudget('2026-12');
  assert.equal(withOtherIncome(plain, [back('r1', 25000)], [farm]), plain);
  const b = withOtherIncome(fromFarm(), [back('r1', 25000)], [farm]);
  assert.equal(b.plannedIncome, plain.plannedIncome + 25000);
  const row = fundingView(b).rows.find((r) => r.lineId === 'investment:poultry')!;
  assert.deepEqual([row.expected, row.received, row.assigned, row.free], [25000, 25000, 12000, 13000]);
});

test('its own page can show an investment with no plan', () => {
  const b = withOtherIncome(sampleMonthBudget('2026-12'), [], [farm], 'investment:poultry');
  assert.ok(b.items.some((i) => i.itemId === 'investment:poultry'));
});

test('the days an investment pays in a month, missed ones and a percentage included', () => {
  const plan = { mode: 'fixed' as const, value: 12000, every: 'week' as const, first: new Date(2026, 8, 14), from: new Date(2026, 8, 7) };
  const opts = { putIns: [], opening: 0, until: null, missed: [] };
  assert.deepEqual(returnsInMonth(plan, '2026-12', opts).map((d) => d.key), ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
  assert.equal(returnsInMonth(plan, '2026-12', { ...opts, missed: ['2026-12-14'] }).length, 3);
  assert.equal(returnsInMonth(plan, '2026-12', { ...opts, until: new Date(2026, 11, 15) }).length, 2);
  const share = { mode: 'percent' as const, value: 6, every: 'month' as const, first: new Date(2026, 5, 30), from: new Date(2026, 5, 1) };
  assert.deepEqual(returnsInMonth(share, '2026-12', { ...opts, opening: 100000, putIns: [{ date: new Date(2026, 11, 30, 18), amount: 50000 }, { date: new Date(2026, 11, 31), amount: 9 }] }).map((d) => d.amount), [9000]);
  assert.deepEqual(returnsInMonth(null, '2026-12', opts), []);
});

test('what waits for a loan is no part of the plan until the loan arrives, unless it was paid', () => {
  const b = sampleMonthBudget('2027-01');
  const all = monthTotals(b, now);
  const t = withoutWaiting(all, b, new Set(['debt:njangi']));
  assert.equal(t.expenses.planned, all.expenses.planned - 150000);
  assert.equal(t.leftToPlan, all.leftToPlan + 150000);
  assert.equal(t.income.expected - t.expenses.planned - t.savings.planned, t.leftToPlan);
  assert.equal(withoutWaiting(all, b, new Set()), all);
  const paid = { items: b.items.map((i) => (i.itemId === 'visa' ? { ...i, actual: 35000 } : i)) };
  assert.equal(withoutWaiting(all, paid, new Set(['debt:njangi'])).leftToPlan, all.leftToPlan + 115000);
});
