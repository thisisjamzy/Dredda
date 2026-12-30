import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { dueMonths, monthEntries } from '../src/core/shared/budget/paidEarly';
import { buildBasketPlans } from '../src/entities/Money/model/baskets';
import type { FirestoreTransaction } from '../src/core/shared/firestore/types';

const ts = (y: number, m: number, d: number) => Timestamp.fromDate(new Date(y, m, d));
const tvStand = { id: 'tv', name: 'TV Stand', amount: 50_000, dueDate: ts(2027, 2, 31), recurrence: null, accountId: 'lb' };
const rent = { id: 'rent', name: 'Rent', amount: 100_000, dueDate: ts(2026, 9, 1), recurrence: { frequency: 'Monthly', interval: 1 }, accountId: 'lb' };
const buckets = [{ id: 'limbe', name: 'Limbe House Furnishing', cadence: 'Once', type: 'Expense', kind: 'Variable', archived: false }, { id: 'home', name: 'Home', cadence: 'Monthly', type: 'Expense', kind: 'Fixed', archived: false }];
const items = { limbe: [tvStand], home: [rent] } as never;
const tx = (id: string, itemId: string, bucketId: string, amount: number, d: Timestamp) => ({ id, type: 'Expense', direction: 'Outflow', amount, date: d, accountId: 'lb', bucketItem: { bucketId, itemId } }) as unknown as FirestoreTransaction;

test('a payment for a one-time item counts in the month the item is due, whenever it was made', () => {
  const due = dueMonths(items, buckets as never);
  assert.equal(due.get('tv'), '2027-03');
  assert.equal(due.has('rent'), false);
  const early = tx('t1', 'tv', 'limbe', 55_000, ts(2026, 11, 22));
  const deposit = tx('t2', 'tv', 'limbe', 5_000, ts(2027, 0, 10));
  const december = monthEntries('2026-12', [early, tx('t3', 'rent', 'home', 100_000, ts(2026, 11, 1))], [early, deposit], due);
  assert.deepEqual(december.map((t) => t.id), ['t3']);
  const march = monthEntries('2027-03', [], [early, deposit], due);
  assert.deepEqual(march.map((t) => [t.id, (t as { month?: string }).month]), [['t1', '2027-03'], ['t2', '2027-03']]);
});

test('the basket shows a one-time item once, with every payment made for it', () => {
  const months = ['2026-12', '2027-01', '2027-02', '2027-03'];
  const [limbe] = buildBasketPlans({
    buckets: [buckets[0]] as never,
    itemsByBucket: items,
    payments: [{ bucketId: 'limbe', itemId: 'tv', amount: 55_000, date: new Date(2026, 11, 22), walletId: 'lb' }],
    months,
    toDisplay: (n) => n,
  });
  assert.equal(limbe.rows['2026-12'], undefined);
  const row = limbe.rows['2027-03'][0];
  assert.equal(row.paid, 50_000);
  assert.equal(row.done, true);
  assert.equal(limbe.paid['2027-03'], 55_000);
});
