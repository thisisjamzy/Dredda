import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOfReturn, returnsInMonth } from '../src/core/shared/budget/investmentReturns';
import { dayKeyOf } from '../src/entities/Money/model/basketForm';
import { firstReturnAfter, historyRows, investmentView, type InvestmentEntry, type InvestmentSource } from '../src/entities/Money/model/investments';
import { expectedDays, matchReturns, nextReturn, pastChoices, pastTotals } from '../src/entities/Money/model/pastReturns';

const day = (m: number, d: number) => new Date(2026, m - 1, d);
const key = dayKeyOf;
const got = (id: string, date: Date, amount = 5000) => ({ id, date, amount });

test('Monday to Friday: no weekend, from any first day', () => {
  // 1 December 2026 is a Tuesday.
  for (const first of [day(12, 1), day(12, 4), day(12, 5), day(12, 6), day(12, 7)]) {
    const list = Array.from({ length: 30 }, (_, n) => dayOfReturn(first, 'weekday', n));
    assert.ok(list.every((d) => d.getDay() >= 1 && d.getDay() <= 5));
    assert.ok(list.every((d, i) => i === 0 || (d > list[i - 1] && d.getTime() - list[i - 1].getTime() <= 3.1 * 86400000)));
  }
  assert.equal(key(dayOfReturn(day(12, 4), 'weekday', 0)), '2026-12-04');
  assert.equal(key(dayOfReturn(day(12, 4), 'weekday', 1)), '2026-12-07');
  assert.equal(key(dayOfReturn(day(12, 5), 'weekday', 0)), '2026-12-07');
  assert.equal(key(firstReturnAfter(day(12, 4), 'weekday')), '2026-12-07');
  assert.equal(key(firstReturnAfter(day(12, 5), 'weekday')), '2026-12-07');
  assert.equal(key(nextReturn(day(12, 1), 'weekday', new Date(2026, 11, 18, 10))), '2026-12-21');
  // December 2026 has 23 weekdays.
  assert.equal(returnsInMonth({ mode: 'fixed', value: 5000, every: 'weekday', first: day(11, 2), from: day(11, 2) }, '2026-12', { putIns: [], opening: 0, until: null, missed: [] }).length, 23);
});

test('recorded payments answer their own day first, then the closest one open', () => {
  const days = expectedDays(day(12, 1), 'weekday', day(12, 9));
  assert.equal(days.length, 7);
  const m = matchReturns(days, [got('a', day(12, 1)), got('sat', day(12, 5)), got('c', day(12, 8))], 'weekday', 5000);
  assert.deepEqual([...m.answers].sort(), [['a', '2026-12-01'], ['c', '2026-12-08'], ['sat', '2026-12-04']]);
  assert.deepEqual(m.open.map((d) => d.key), ['2026-12-02', '2026-12-03', '2026-12-07', '2026-12-09']);
});

test('one payment for three days answers the open days before it, and never reaches past a paid one', () => {
  const days = expectedDays(day(12, 7), 'weekday', day(12, 11));
  const m = matchReturns(days, [got('a', day(12, 8)), got('b', day(12, 11), 20000)], 'weekday', 5000);
  assert.deepEqual(m.covered, ['2026-12-09', '2026-12-10']);
  assert.deepEqual(m.open.map((d) => d.key), ['2026-12-07']);
});

test('what is said about all of them, and about one', () => {
  const open = expectedDays(day(12, 1), 'weekday', day(12, 4));
  const t = pastTotals(pastChoices(open, 'owed', { '2026-12-02': 'paid', '2026-12-03': 'missed' }, { '2026-12-02': 4000 }, 5000));
  assert.deepEqual(t, { owed: { days: 2, amount: 10000 }, paid: { days: 1, amount: 4000 }, missed: { days: 1, amount: 5000 } });
});

const entry = (id: string, date: Date, amount: number, more: Partial<InvestmentEntry> = {}): InvestmentEntry => ({ id, part: 'return', amount, date, walletId: 'bank', note: '', due: key(date), ...more });
const source = (entries: InvestmentEntry[], missed: string[] = []): InvestmentSource => ({
  id: 'i', name: 'Bikes', runBy: '', notes: '', startDate: day(3, 2), endDate: null, capitalBackOn: null, opening: { putIn: 2000000, returned: 0, walletId: null },
  plan: { mode: 'fixed', value: 5000, every: 'weekday', first: day(3, 2), from: day(3, 2), walletId: 'bank' }, missed, closed: null, entries,
});

test('every past day is counted: recorded, already in the wallets, missed, and the rest owed', () => {
  const now = new Date(2026, 11, 15, 10);
  const all = expectedDays(day(3, 2), 'weekday', day(12, 14));
  const v = investmentView(source([entry('a', day(3, 2), 5000), entry('settled:2026-03-03', day(3, 3), 5000, { walletId: '' }), entry('settled:2026-03-04', day(3, 4), 0, { walletId: '' })], ['2026-03-05']), now);
  assert.equal(v.returned, 10000);
  assert.equal(v.overdue.length, all.length - 4);
  assert.equal(v.overdue.reduce((s, e) => s + e.amount, 0), (all.length - 4) * 5000);
  assert.ok(v.due.some((e) => !e.overdue), 'the ones ahead still show after hundreds of late ones');
  assert.deepEqual(historyRows(v, (id) => id ?? '').map((r) => r.note), ['5 Mar', '3 Mar, already in your wallets', '2 Mar, into bank']);
});
