import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hubNotes, incomeBars, incomeFacts, incomeHub, nextIncome, plannedSpends, shortAmount, statusOf, type HubInput } from '../src/entities/Money/model/incomeHub';
import { incomePage } from '../src/entities/Money/model/incomePage';
import { plainWords } from '../src/entities/Money/model/format';
import { quietDates } from '../src/entities/Money/model/budget';
import { monthTotals } from '../src/core/shared/budget/monthTotals';
import { sampleMonthBudget, sampleMonthEntries } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';
import { SAMPLE_DEBTS, SAMPLE_PLANNED_LOAN } from '../src/entities/Money/api/sampleDebts';
import { SAMPLE_INVESTMENTS } from '../src/entities/Money/api/sampleInvestments';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';

const now = new Date(2026, 11, 15, 10);
const plain = (s: string) => plainWords(s).replace(/\u202f/g, ' ');
const hub = (month: string, extra: Partial<HubInput> = {}) => {
  const budget = sampleMonthBudget(month);
  return incomeHub({ month, now, budget, totals: monthTotals(budget, now), dates: quietDates(month, SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS), investments: SAMPLE_INVESTMENTS, debts: [...SAMPLE_DEBTS, SAMPLE_PLANNED_LOAN], forecasts: [], walletName: (id) => SAMPLE_WALLETS.find((w) => w.id === id)?.name ?? '', ...extra });
};

test('December: regular income first, returns with no plan beside it and not counted', () => {
  const h = hub('2026-12');
  assert.equal(h.sub, '3 regular, 2 from investments');
  const by = Object.fromEntries(h.rows.map((r) => [r.id, r]));
  assert.deepEqual([by.takings.received, by.takings.expected, by.takings.percent, plain(by.takings.status), by.takings.note], [90000, 180000, 50, 'Still expecting 90 000', 'Every week, MTN Mobile Money']);
  assert.equal(by.pay.status, 'Expected Mon 28 Dec');
  assert.equal(by['tenant-rent'].status, 'Completed');
  assert.deepEqual([by['investment:poultry'].counted, by['investment:poultry'].note, by['investment:poultry'].status], [false, 'Investment, on the 1st', 'Completed']);
  assert.equal(by['investment:taxi'].note, 'Investment, on Mondays');
  assert.equal(h.returnsLeftOut, 73000);
  assert.equal(h.rows.filter((r) => r.counted).reduce((s, r) => s + r.expected, 0), monthTotals(sampleMonthBudget('2026-12'), now).income.expected);
});

test('January: a loan that might come is a forecast, never in the total', () => {
  const h = hub('2027-01');
  const loan = h.rows.find((r) => r.id === 'debt:njangi')!;
  assert.deepEqual([loan.kind, loan.status, loan.note, loan.percent, loan.expected, loan.planned, loan.free, loan.counted], ['loan', 'Forecast, likely', 'Loan, might come Fri 8 Jan', null, 150000, 150000, 0, false]);
  const expected = monthTotals(sampleMonthBudget('2027-01'), now).income.expected;
  assert.equal(h.forecast.withIt, expected + 150000);
  assert.match(plain(hubNotes(h, '2027-01', expected)[0].text), /^150 000 more might come in on Fri 8 Jan\. January would then be \d+ 000\. It is not counted yet\.$/);
  assert.ok(!hub('2026-12').rows.some((r) => r.id === 'debt:njangi'));
});

test('another kind of forecast: a gift, and one marked as not coming', () => {
  const gift = { id: 'gift', name: 'Gift from Dad', amount: 50000, date: new Date(2026, 11, 24), walletId: 'cash', confidence: 'uncertain' as const, state: 'planned' as const };
  const h = hub('2026-12', { forecasts: [gift, { ...gift, id: 'no', state: 'not_happened' }] });
  const row = h.rows.find((r) => r.id === 'gift')!;
  assert.deepEqual([row.kind, row.status, row.note], ['once', 'Forecast, not sure', 'One time, might come Thu 24 Dec']);
  assert.ok(!h.rows.some((r) => r.id === 'no'));
});

test('the words for where an income stands', () => {
  const s = (received: number, dates: Date[], month = '2026-12', expected = 48000) => plain(statusOf({ expected, received, dates, month, now }));
  const mondays = [7, 14, 21, 28].map((d) => new Date(2026, 11, d));
  assert.equal(s(12000, mondays), '12 000 is late');
  assert.equal(s(24000, mondays), 'Still expecting 24 000');
  assert.equal(s(0, [new Date(2027, 0, 4), new Date(2027, 0, 11)], '2027-01'), 'First one Mon 4 Jan');
  assert.equal(s(0, []), 'Expected in December');
  assert.equal(s(48000, mondays), 'Completed');
  assert.equal(s(40000, [], '2026-11'), '8 000 did not come in');
});

test('planned against spent: more, less, as planned and not paid yet', () => {
  const month = '2026-12';
  const budget = sampleMonthBudget(month);
  const entries = sampleMonthEntries(month);
  // The groceries come to 50 000 against 46 000 planned.
  entries.transactions.push({ ...entries.transactions.find((t) => t.bucketItem?.itemId === 'groceries')!, id: 'more', amount: 27000 });
  const v = incomePage('takings', { month, now, budget, entries, wallets: SAMPLE_WALLETS, fmt: String })!;
  const rows = Object.fromEntries(plannedSpends({ uses: v.uses, payments: v.payments, budget, ended: false }).map((r) => [r.itemId, r]));
  assert.deepEqual([rows.groceries.planned, rows.groceries.spent, plain(rows.groceries.word), rows.groceries.differs], [46000, 50000, '4 000 more', true]);
  assert.deepEqual([rows.net.spent, rows.net.word, rows.net.differs, rows.net.note], [0, 'Not paid yet', false, 'Monthly bills, due Sun 20 Dec']);
  assert.deepEqual([plain(rows.taxi.word), rows.taxi.note], ['8 000 to go', 'Transport, Wed 2 Dec']);
  assert.deepEqual([plain(rows.groceries.how), rows.net.how, rows.net.day, plain(rows.taxi.how), rows.taxi.day], ['4 000 more than planned', 'Not paid yet', 'Due Sun 20 Dec', '8 000 to go', 'Wed 2 Dec']);
  const after = plannedSpends({ uses: v.uses, payments: v.payments, budget, ended: true }).find((r) => r.itemId === 'taxi')!;
  assert.equal(plain(after.how), '8 000 less than planned', 'once the month is over');
});

test('months, facts and the next payment of one income', () => {
  const at = (m: number, d: number, amount: number) => ({ id: `${m}-${d}`, date: new Date(2026, m - 1, d), amount, walletId: 'mtn', name: 'Sales' });
  const list = [at(10, 5, 40000), at(11, 2, 41000), at(11, 9, 44000), at(12, 7, 45000)];
  const bars = incomeBars(list, '2026-12', 180000);
  assert.deepEqual(bars.map((b) => [b.label, b.value, b.expected]), [['Oct', 40000, null], ['Nov', 85000, null], ['Dec', 45000, 180000]]);
  const facts = incomeFacts({ receipts: list, frequency: 'Weekly', when: 'on Mondays' }).map((f) => plain(f.value));
  assert.deepEqual(facts, ['Mon 5 Oct 2026', 'Every week, on Mondays', '44 000 a week', '170 000']);
  assert.deepEqual(nextIncome([7, 14, 21, 28].map((d) => new Date(2026, 11, d)), 180000, 90000, now), { date: new Date(2026, 11, 21), amount: 45000 });
  assert.equal(nextIncome([new Date(2026, 11, 5)], 40000, 40000, now), null);
  assert.deepEqual([shortAmount(200000), shortAmount(1250000), shortAmount(850)], ['200k', '1.3M', '850']);
});
