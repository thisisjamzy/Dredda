import { test } from 'node:test';
import assert from 'node:assert/strict';
import { returnsOf, paymentMarks } from '../src/entities/Money/model/payments';
import type { InvestmentSource } from '../src/entities/Money/model/investments';

const now = new Date(2026, 11, 15, 10);
const shop: InvestmentSource = {
  id: 'shop',
  name: 'Shop',
  runBy: '',
  notes: '',
  startDate: new Date(2026, 8, 1),
  endDate: null,
  capitalBackOn: null,
  opening: null,
  plan: { every: 'month', mode: 'fixed', value: 10000, walletId: 'mtn', first: new Date(2026, 9, 5), from: new Date(2026, 9, 5) },
  missed: [],
  closed: null,
  entries: [
    { id: 'in', part: 'put_in', amount: 100000, date: new Date(2026, 8, 1), walletId: 'mtn', note: '', due: null },
    { id: 'r1', part: 'return', amount: 10000, date: new Date(2026, 9, 5), walletId: 'mtn', note: '', due: '2026-10-05' },
  ],
} as InvestmentSource;

test('returns: a missed one is carried into this month, this month\'s is due, none are payments', () => {
  const dec = returnsOf([shop], '2026-12', now);
  assert.deepEqual(dec.map((r) => [r.date.getMonth(), r.date.getDate(), r.overdue, r.paid]), [
    [10, 5, true, false],
    [11, 5, true, false],
  ]);
  const jan = returnsOf([shop], '2027-01', now);
  assert.equal(jan.length, 1);
  assert.equal(jan[0].overdue, false);
});

test('returns: one received shows in its own month, and the calendar marks it', () => {
  const oct = returnsOf([shop], '2026-10', now);
  assert.equal(oct.filter((r) => r.paid).length, 1);
  assert.equal(paymentMarks(oct, '2026-10').get(5), 'paid');
});

test('returns: a closed investment expects nothing', () => {
  assert.equal(returnsOf([{ ...shop, closed: { way: 'out', date: new Date(2026, 10, 1) } } as InvestmentSource], '2026-12', now).length, 0);
});

test('forecast: returns still to come are money in, a late one from today', async () => {
  const { returnRows } = await import('../src/entities/Money/model/forecast');
  const rows = returnRows([shop], '2026-12', now);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.lane === 'income' && r.itemId === null));
  assert.ok(rows.every((r) => r.date!.getTime() >= new Date(2026, 11, 15).getTime()));
});
