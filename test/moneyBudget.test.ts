import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthTotals } from '../src/core/shared/budget/monthTotals';
import { budgetView, monthChoices, quietDates, unplannedView } from '../src/entities/Money/model/budget';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';
import { SAMPLE_BUDGET_BASKETS, SAMPLE_BUDGET_TXS, sampleMonthBudget } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';

const now = new Date(2026, 11, 15, 10);
const inputOf = (month: string) => {
  const budget = sampleMonthBudget(month);
  return { month, now, budget, totals: monthTotals(budget, now), wallets: SAMPLE_WALLETS, baskets: SAMPLE_BUDGET_BASKETS, txs: SAMPLE_BUDGET_TXS, dates: quietDates(month, SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS) };
};
const view = (month: string) => budgetView(inputOf(month));
const bar = (month: string, key: string) => view(month).chart.bars.find((b) => b.key === key)!;
const day = (d: Date | null) => d && `${d.getDate()}/${d.getMonth() + 1}`;

test('December adds up to the design figures', () => {
  const v = view('2026-12');
  assert.equal(v.card.figure, 400000);
  assert.deepEqual(v.card.rows.map((r) => r.value), [130000, 270000]);
  assert.deepEqual(v.figures.map((f) => [f.key, f.value]), [['not-planned', 56000], ['unplanned', 26000]]);
  assert.deepEqual(v.chart.bars.map((b) => b.total), [294000, 50000, 56000, 400000]);
  assert.equal(bar('2026-12', 'expenses').parts[0].value, 172000);
});

test('Coming up includes income that comes bit by bit, on its next day', () => {
  assert.deepEqual(
    view('2026-12').dated.rows.map((r) => `${day(r.date)} ${r.name} ${r.amount}`),
    ['18/12 Electricity 12000', '20/12 Internet 15000', '21/12 Shop sales 45000', '22/12 Water 5000', '28/12 Salary 180000'],
  );
});

test('money to move: savings by their own day, and the wallet that is short', () => {
  assert.deepEqual(
    view('2026-12').moves.map((m) => [m.toName, m.amount, day(m.by)]),
    [['Rainy day', 25000, '28/12'], ['MTN Mobile Money', 26000, '30/12']],
  );
});

test('no bar is drawn taller than its own total, over plan or not', () => {
  for (const month of ['2026-11', '2026-12', '2027-01', '2027-05'])
    for (const b of view(month).chart.bars) assert.equal(b.parts.reduce((s, p) => s + p.value, 0), b.total, `${month} ${b.key}`);
  assert.equal(bar('2027-01', 'open').label, 'Over');
  assert.equal(bar('2027-01', 'all').total, 511000);
});

test('a past month shows what happened, and its chart agrees with Left over', () => {
  const v = view('2026-11');
  assert.equal(v.when, 'past');
  assert.equal(v.chart.toGo, false);
  assert.equal(bar('2026-11', 'open').total, v.figures.find((f) => f.key === 'left')!.value);
  assert.deepEqual(v.dated.rows.map((r) => r.amount), [15000, 12000, 10000, 5000]);
  assert.equal(v.baskets.find((b) => b.id === 'food')!.over, 4000);
  assert.ok(v.lessons.some((l) => l.text.startsWith('Food went over by')));
});

test('the month picker: next month, this one and the four before', () => {
  const c = monthChoices(now, SAMPLE_BUDGET_TXS);
  assert.deepEqual(c.map((x) => x.month), ['2027-01', '2026-12', '2026-11', '2026-10', '2026-09', '2026-08']);
  assert.ok(c.slice(2).every((x) => x.line.endsWith('% planned')));
});

test('unplanned spending in December, and airtime worth planning', () => {
  const v = unplannedView(inputOf('2026-12'));
  assert.equal(v.total, 26000);
  assert.equal(Math.round(v.share * 100), 13);
  assert.deepEqual(v.stats.map((s) => [s.key, s.text ?? s.value]), [['times', '7'], ['biggest', 8000], ['often', 'Airtime'], ['before', 52000]]);
  assert.deepEqual(v.bars.map((b) => b.value), [72000, 68000, 61000, 57000, 52000, 26000]);
  assert.equal(v.trend, 'Going down since July.');
  assert.equal(v.rows[0].date.getDate(), 14);
  assert.deepEqual([v.idea?.name, v.idea?.count, v.idea?.total, v.idea?.basketId], ['Airtime', 3, 6000, 'bills']);
});

test('a past month offers nothing to plan', () => {
  assert.equal(unplannedView(inputOf('2026-11')).idea, null);
});

test('unplanned spending names the part that was an emergency (build brief B2)', () => {
  const dec = view('2026-12').figures.find((f) => f.key === 'unplanned')!;
  assert.equal(dec.emergency?.value, 4000, "December's taxi at night");
  assert.ok(dec.emergency!.share > 0 && dec.emergency!.share < 1);
});
