// Reconcile wallets and Balance checks: the design's figures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_STORED_CHECKS } from '../src/entities/Money/api/sampleChecks';
import { checkPlan, checkSummary, countRows, gapWords, unaccountedReport } from '../src/entities/Money/model/balanceChecks';

const now = new Date(2026, 11, 15, 12);
const money = (n: number) => String(n);
const wallets = [
  { id: 'everyday', name: 'Everyday', expected: 332000 },
  { id: 'mtn', name: 'MTN Mobile Money', expected: 45000 },
  { id: 'cash', name: 'Cash bag', expected: 35000 },
  { id: 'rainy', name: 'Rainy day', expected: 188000 },
];

test('counting shows each gap, and an empty box is not counted', () => {
  const rows = countRows(wallets, { everyday: '334000', mtn: '38500', cash: '30000', rainy: '188000' });
  assert.deepEqual(rows.map((r) => r.gap), [2000, -6500, -5000, 0]);
  assert.equal(countRows(wallets, { cash: '' })[2].gap, null);
  assert.equal(countRows(wallets, { cash: '0' })[2].gap, -35000);
  assert.equal(gapWords(-6500, money), '6500 less than expected. Money went out without a record.');
});

test('the check step adds up what is recorded, as drawn', () => {
  const rows = countRows(wallets, { everyday: '334000', mtn: '38500', cash: '30000', rainy: '188000' });
  const plan = checkPlan(rows, {});
  assert.deepEqual(plan.reported, { everyday: 334000, mtn: 38500, cash: 30000 });
  assert.deepEqual([plan.spending, plan.moneyIn, plan.matching.length], [11500, 2000, 1]);
  const some = checkPlan(rows, { mtn: 'add' });
  assert.deepEqual(Object.keys(some.reported), ['everyday', 'cash']);
  assert.deepEqual([some.spending, some.toAdd[0].id], [5000, 'mtn']);
});

test('the report adds up every count this year', () => {
  const checks = SAMPLE_STORED_CHECKS.map(checkSummary);
  assert.deepEqual([checks[0].wallets, checks[0].out, checks[0].in], [3, 11500, 2000]);
  const r = unaccountedReport(checks, now);
  assert.deepEqual([r.spending, r.counts, r.moneyIn, r.inCounts], [48500, 4, 12000, 2]);
  assert.deepEqual(r.biggest, { amount: 15000, month: 'October' });
  assert.deepEqual(r.often, { walletId: 'cash', times: 3, of: 4 });
  assert.equal(r.last?.days, 0);
});
