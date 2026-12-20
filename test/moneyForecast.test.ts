import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleForecast } from '../src/entities/Money/api/sampleForecast';
import { cushionLine, forecastRows, forecastView, moveTo, movedWords, NO_MOVES, paceChoices, shakyIncome, usualPace, whatIfView, withMove, type ForecastInput } from '../src/entities/Money/model/forecast';
import { plainWords } from '../src/entities/Money/model/format';
import { SAMPLE_DEBTS } from '../src/entities/Money/api/sampleDebts';
import { sampleMonthBudget } from '../src/entities/Money/api/sampleBudget';

// The design's sample: Ama, Tuesday 15 December 2026. Her December ends
// 1 000 higher here than in the design (516 000), so every month after does too.
const input = sampleForecast();
const view = forecastView(input);
const words = (s: string) => plainWords(s).replace(/\u202f/g, ' ');
const month = (v: typeof view, key: string) => v.months.find((m) => m.month === key)!;
const planned = (pace = input.pace) => ({ pace, moneyIn: 'planned' as const });

test('six months ahead, from the baskets and the usual pace', () => {
  assert.deepEqual(view.months.map((m) => m.left), [516000, 342000, 253000, 114000, 125000, 76000, 87000]);
  assert.deepEqual({ ...view.totals, savingsFor: '' }, { income: 2400000, monthly: 1764000, savings: 300000, savingsFor: '', unplanned: 270000, oneOffs: 495000, oneOffCount: 4, left: 87000 });
  assert.deepEqual(view.lowest, { amount: 76000, month: '2027-05' });
  assert.equal(words(cushionLine(view, input.cushion)), 'Below your 100 000 cushion in May and June');
  assert.equal(view.span, 'Jan to Jun');
});

test('a one-off basket is one payment, whatever is in it', () => {
  const [trip] = month(view, '2027-01').oneOffs;
  assert.deepEqual([trip.name, trip.amount, trip.due, trip.walletId, trip.canMove, trip.rows.length], ['Holiday trip', 185000, 'Due 4 to 20 Jan', 'everyday', true, 5]);
  const later = forecastView(input, withMove(input, NO_MOVES, moveTo(trip.rows, '2027-07')));
  assert.equal(month(later, '2027-01').oneOffs.length, 0);
  assert.equal(later.later.oneOffs[0].amount, 185000);
  assert.equal(later.totals.left, 87000 + 185000);
});

test('trying a move changes the sum, and moving it back changes nothing', () => {
  const [phone] = month(view, '2027-03').oneOffs;
  const moves = withMove(input, NO_MOVES, moveTo(phone.rows, '2027-07'));
  const tried = forecastView(input, moves);
  assert.deepEqual(tried.lowest, { amount: 226000, month: '2027-05' });
  assert.deepEqual(tried.below, []);
  assert.deepEqual(movedWords(input, moves).map((m) => m.full), ['New phone from March to July']);
  assert.equal(withMove(input, moves, moveTo(tried.later.oneOffs[0].rows, '2027-03')).size, 0);
  // Another day of the same month only changes the days in between.
  const day = withMove(input, NO_MOVES, [[phone.rows[0].key, new Date(2027, 2, 12)]]);
  assert.equal(forecastView(input, day).totals.left, 87000);
  assert.equal(movedWords(input, day)[0].full, 'New phone to Fri 12 Mar');
});

test('faster spending: when the money runs out, and what would help', () => {
  assert.deepEqual(paceChoices(45000), [45000, 60000, 70000, 90000]);
  const { ends, verdict } = whatIfView(input, NO_MOVES, planned(70000));
  assert.deepEqual(ends.map((e) => e.left), [516000, 317000, 203000, 39000, 25000, -49000, -63000]);
  assert.equal(verdict.title, 'You run out of money in May 2027');
  assert.equal(words(verdict.text), 'At 70 000 a month you are 49 000 short in May and 63 000 short in June. Spending 11 000 less each month, or moving New phone to July, keeps you above zero.');
  // The advice holds: 59 000 a month does end above zero.
  assert.ok(whatIfView(input, NO_MOVES, planned(59000)).ends.every((e) => e.left >= 0));
});

test('less money in, or none from the income that comes bit by bit', () => {
  assert.equal(shakyIncome(input)?.name, 'Shop sales');
  assert.equal(whatIfView(input, NO_MOVES, { pace: 45000, moneyIn: 'less' }).ends[1].left, 342000 - 40000);
  assert.equal(whatIfView(input, NO_MOVES, { pace: 45000, moneyIn: 'without' }).ends[1].left, 342000 - 180000);
});

test('a month can end above zero and still run dry before payday', () => {
  const { verdict } = whatIfView(input, NO_MOVES, planned());
  assert.equal(verdict.good, true);
  assert.equal(verdict.title, 'You end every month above zero');
  assert.match(words(verdict.dip!), /^Within May you could be about 38 000 short around Thu 27 May/);
  const rich: ForecastInput = { ...input, spendable: 900000 };
  const calm = whatIfView(rich, NO_MOVES, planned()).verdict;
  assert.deepEqual([calm.title, calm.dip], ['You stay above zero for 6 months', null]);
});

test('debts are paid, money between your own wallets is not spending, and nothing paid counts twice', () => {
  const december = sampleMonthBudget('2026-12');
  const rows = forecastRows(december, SAMPLE_DEBTS, input.now, new Set());
  const debts = rows.filter((r) => r.group === 'Debt repayment');
  assert.ok(debts.length > 0 && debts.every((r) => r.lane === 'monthly' && r.payment === null));
  // Rent was paid on the 1st, and half of the shop sales are in.
  assert.equal(rows.some((r) => r.name === 'Rent'), false);
  assert.equal(rows.find((r) => r.name === 'Shop sales')?.amount, 90000);
});

test('the usual pace weighs recent months more', () => {
  assert.equal(usualPace([30000, 30000, 30000]), 30000);
  assert.equal(usualPace([0, 0, 60000]), 30000);
  assert.equal(usualPace([]), 0);
});

test('with nothing planned there is still an answer', () => {
  const bare: ForecastInput = { ...input, months: input.months.map((m) => ({ ...m, rows: [] })), pace: 0, unplannedSpent: 0, cushion: 0 };
  assert.ok(forecastView(bare).months.every((m) => m.left === 412000));
  assert.doesNotMatch(JSON.stringify([forecastView(bare), whatIfView(bare, NO_MOVES, planned(0))]), /NaN|undefined|Infinity/);
});
