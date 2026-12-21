import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  basketLabel,
  byDay,
  categoryLabel,
  dayTitle,
  deleteEffects,
  itemTotals,
  joinNames,
  ledgerTotals,
  listedAmount,
} from '../src/entities/Money/model/ledger';
import { applyQuery } from '../src/core/shared/listQuery/engine';
import { dateWindow, ledgerFields, LEDGER_DEFAULTS } from '../src/entities/Money/model/ledgerFields';
import { periodLabel, periodOf, periodValue } from '../src/features/SortAndFilter/model/periods';
import { SAMPLE_LOOKUPS, sampleLedger } from '../src/entities/Money/api/sampleLedger';

const now = new Date(2026, 11, 15, 10, 0);
const december = () => sampleLedger().filter((r) => r.date.getMonth() === 11);

test('rows read as the design lists them', () => {
  const rows = december();
  const airtime = rows.find((r) => r.id === 'airtime-14')!;
  assert.equal(airtime.title, 'Extra data for a call', 'outside a basket an entry is named by what it was (build brief B2), else its category');
  assert.equal(airtime.category, 'Phone and internet');
  assert.equal(basketLabel(airtime), 'Not planned');
  assert.equal(airtime.assignable, true);
  const groceries = rows.find((r) => r.id === 'groceries-15')!;
  assert.equal(groceries.title, 'Groceries');
  assert.equal(groceries.note, 'Tomatoes, rice and oil');
  assert.equal(basketLabel(groceries), 'Food');
  assert.equal(categoryLabel(groceries), 'Home cooking');
  assert.equal(groceries.plan, 'Planned');
  assert.equal(listedAmount(groceries), 6500);
  const move = rows.find((r) => r.id === 'move-13')!;
  assert.equal(move.title, 'Moved to Everyday');
  assert.equal(categoryLabel(move), 'MTN Mobile Money to Everyday');
  assert.equal(listedAmount(move), 50000);
  const sales = rows.find((r) => r.id === 'sales-14')!;
  assert.equal(listedAmount(sales), 45000);
  assert.equal(basketLabel(sales), 'Shop sales');
});

test('days add up money in and out, leaving moves out', () => {
  const days = byDay(december());
  assert.deepEqual(
    days.map((d) => [dayTitle(d.date, now), d.net]),
    [
      ['Today, Tue 15 Dec', -7500],
      ['Mon 14 Dec', 43000],
      ['Sun 13 Dec', -8000],
      ['Sat 12 Dec', -8000],
      ['Fri 11 Dec', 20000],
      ['Wed 9 Dec', -3000],
    ],
  );
  assert.equal(dayTitle(new Date(2025, 8, 18), now), 'Thu 18 Sep 2025');
});

test('the figures above the list', () => {
  assert.deepEqual(ledgerTotals(december()), { moneyIn: 70000, moneyOut: 33500, moved: 50000, count: 10 });
});

test('one basket item: paid, usually and highest', () => {
  const electricity = sampleLedger().filter((r) => r.itemId === 'elec');
  assert.deepEqual(itemTotals(electricity), { paid: 35500, usually: 11800, highest: 12100, count: 3 });
});

test('what deleting three transactions changes', () => {
  const chosen = december().filter((r) => ['groceries-15', 'taxi-15', 'airtime-14'].includes(r.id));
  const effects = deleteEffects(chosen);
  assert.equal(effects.total, 9500);
  assert.equal(joinNames(effects.names), 'Groceries, Taxi fares and Extra data for a call');
  assert.deepEqual(effects.wallets, [
    { name: 'Cash bag', change: 7500 },
    { name: 'MTN Mobile Money', change: 2000 },
  ]);
  assert.deepEqual(effects.baskets, [{ month: 'December', names: ['Food', 'Transport'], amount: 7500 }]);
  assert.equal(effects.unplanned, 2000);
});

test('deleting a move gives the charge back too', () => {
  const move = { ...december().find((r) => r.id === 'move-13')!, charge: 500 };
  assert.deepEqual(deleteEffects([move]).wallets, [
    { name: 'MTN Mobile Money', change: 50500 },
    { name: 'Everyday', change: -50000 },
  ]);
});

test('filters run through Dreda’s list engine', () => {
  const fields = ledgerFields(SAMPLE_LOOKUPS);
  const rows = sampleLedger();
  const mtnThisMonth = applyQuery(
    rows,
    {
      ...LEDGER_DEFAULTS,
      filters: [
        { id: 'a', kind: 'rule', field: 'method', op: 'any_of', value: ['mtn'] },
        { id: 'b', kind: 'rule', field: 'date', op: 'within', value: { from: '2026-12-01', to: '2026-12-15' } },
      ],
    },
    fields,
    now,
  );
  assert.deepEqual(
    mtnThisMonth.map((r) => r.id),
    ['sales-14', 'airtime-14', 'move-13', 'eating-13', 'customer-11', 'data-9'],
  );
  assert.deepEqual(ledgerTotals(mtnThisMonth), { moneyIn: 70000, moneyOut: 13000, moved: 50000, count: 6 });
  const notPlanned = applyQuery(rows, { ...LEDGER_DEFAULTS, filters: [{ id: 'c', kind: 'rule', field: 'kind', op: 'any_of', value: ['notPlanned'] }] }, fields, now);
  assert.deepEqual(notPlanned.map((r) => r.id), ['airtime-14', 'eating-13']);
  const taxi = applyQuery(rows, { ...LEDGER_DEFAULTS, search: 'douala' }, fields, now);
  assert.deepEqual(taxi.map((r) => r.id), ['bus-11']);
});

test('date choices and their labels', () => {
  assert.equal(periodLabel({ from: '2026-12-01', to: '2026-12-15' }, now), '1 to 15 Dec');
  assert.equal(periodLabel({ preset: 'this_month' }, now), 'This month');
  assert.equal(periodOf(periodValue('last_month', now), now), 'last_month');
  assert.deepEqual(periodValue('last_month', now), { from: '2026-11-01', to: '2026-11-30' });
  assert.equal(periodLabel(periodValue('this_year', now), now), 'This year');
  assert.equal(periodLabel({ from: '2026-11-28', to: '2026-12-03' }, now), '28 Nov to 3 Dec');
  const window = dateWindow({ ...LEDGER_DEFAULTS, filters: [{ id: 'd', kind: 'rule', field: 'date', op: 'within', value: { preset: 'today' } }] }, now)!;
  assert.equal(new Date(window.from).getDate(), 15);
  assert.equal(dateWindow(LEDGER_DEFAULTS, now), null);
});

test('basket filter: "Not in a basket" finds expenses with no basket, never income or transfers', () => {
  const fields = ledgerFields(SAMPLE_LOOKUPS);
  const rows = sampleLedger();
  const none = applyQuery(rows, { ...LEDGER_DEFAULTS, filters: [{ id: 'a', kind: 'rule', field: 'bucket', op: 'any_of', value: ['none'] }] }, fields, now);
  assert.ok(none.length > 0);
  assert.ok(none.every((r) => r.kind === 'expense' && !r.bucketId));
  const unplanned = rows.filter((r) => r.kind === 'expense' && !r.bucketId);
  assert.equal(none.length, unplanned.length);
});
