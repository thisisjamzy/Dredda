// A wallet over a window (src/core/shared/budget/walletWindow.ts): its
// balance on a past date, the window's statement, the presets, and the
// screens built on them (a wallet's audit, reconciling for a window,
// selecting transactions to delete).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balanceAt, endsNow, reconciliationAdjustments, walletFlows, windowFor, windowStatement } from '../src/core/shared/budget/walletWindow';

const d = (m: number, day: number, h = 12) => new Date(2026, m - 1, day, h);
const now = d(10, 14);

// MTN: salary in on 25 Sep, a transfer out with charges on 2 Oct, an
// expense on 9 Oct; a reconciliation took 5,000 off on 11 Oct.
const flows = walletFlows(
  'mtn',
  [
    { accountId: 'mtn', date: d(9, 25), amount: 100_000, direction: 'Inflow' },
    { accountId: 'mtn', date: d(10, 9), amount: 20_000, direction: 'Outflow' },
    { accountId: 'mtn', date: d(10, 10), amount: 999, direction: 'Outflow', excluded: true },
    { accountId: 'mtn', date: d(10, 10), amount: 5_000, direction: 'Outflow', isFrozenSavings: true },
    { accountId: 'uba', date: d(10, 3), amount: 7_000, direction: 'Outflow' },
  ],
  [
    { fromAccountId: 'mtn', toAccountId: 'uba', date: d(10, 2), amount: 30_000, charges: 500 },
    { fromAccountId: 'uba', toAccountId: 'mtn', date: d(10, 12), amount: 10_000 },
  ]
);
const adjustments = [{ at: d(10, 11), amount: -5_000 }];
const balanceNow = 100_000 - 30_500 - 20_000 - 5_000 + 10_000; // 54,500

test('flows: transactions on the wallet and both sides of its transfers, nothing excluded or frozen', () => {
  assert.deepEqual(flows.map((f) => f.amount).sort((a, b) => a - b), [-30_500, -20_000, 10_000, 100_000]);
});

test('the balance on a past date is now less everything after it', () => {
  assert.equal(balanceAt(balanceNow, flows, adjustments, d(9, 30, 23)), 100_000);
  assert.equal(balanceAt(balanceNow, flows, adjustments, d(10, 10)), 49_500);
  assert.equal(balanceAt(balanceNow, flows, adjustments, now), balanceNow);
});

test('a window statement: opening + in − out + reconciliation changes = closing', () => {
  const october = windowFor('thisMonth', now);
  const st = windowStatement(balanceNow, flows, adjustments, october);
  assert.deepEqual(st, { opening: 100_000, moneyIn: 10_000, moneyOut: 50_500, adjusted: -5_000, closing: balanceNow });
  const september = windowStatement(balanceNow, flows, adjustments, windowFor('lastMonth', now));
  assert.deepEqual(september, { opening: 0, moneyIn: 100_000, moneyOut: 0, adjusted: 0, closing: 100_000 });
});

test('presets: last month is a whole month, custom dates never end after now', () => {
  const last = windowFor('lastMonth', now);
  assert.equal(last.from?.getDate(), 1);
  assert.equal(last.to.getMonth(), 8);
  assert.equal(last.to.getDate(), 30);
  assert.equal(endsNow(windowFor('thisMonth', now), now), true);
  assert.equal(endsNow(last, now), false);
  const custom = windowFor('custom', now, { from: '2026-10-01', to: '2027-01-01' });
  assert.equal(custom.to.getTime(), now.getTime());
});

test('reconciliation changes: kept when stored, else reported less ledger', () => {
  const checks = [
    { performedAt: d(9, 7), reportedBalances: { mtn: 8_000 }, ledgerBalancesAtTime: { mtn: 10_000 } },
    { performedAt: d(10, 11), reportedBalances: { mtn: 1 }, ledgerBalancesAtTime: { mtn: 2 }, adjustments: { mtn: -5_000 } },
  ];
  assert.deepEqual(reconciliationAdjustments(checks, 'mtn'), [{ at: d(9, 7), amount: -2_000 }, { at: d(10, 11), amount: -5_000 }]);
});
