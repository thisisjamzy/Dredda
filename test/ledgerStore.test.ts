// The store's own sums: what explaining a gap does, when the phone reads
// everything again, rates, and the figures a closed month keeps. Saving and
// the rules are tested on the emulator (test/rules/ledgerStore.test.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { closeRefusal, explained, gapOf, makeEntry, monthEnd, rateOnFrom, withGap, type Entry } from '../src/core/ledger';
import { entriesPlan } from '../src/core/ledger/store';
import { Kit, stamp } from './fixtures/ledgerKit';

const same: typeof assert.deepEqual = assert.deepEqual;
const gap = (id: string, n: number, day = '2026-12-01') => makeEntry({ id, type: 'adjustment', day, amount: Math.abs(n), ...(n < 0 ? { fromWalletId: 'cash' } : { toWalletId: 'cash' }), reason: 'unexplained' }, stamp);
const spent = (amount: number, ids: string[], g: Partial<Entry> = {}) => makeEntry({ id: 'e', type: 'out', day: '2026-11-20', amount, fromWalletId: 'cash', explainsIds: ids, ...g }, stamp);
const after = (gaps: Entry[], b: Entry | null, a: Entry | null) => [...explained(gaps, b, a).values()];

test('explaining: part of it, all of it, more than it, and the other way', () => {
  same(after([gap('a', -5000)], null, spent(2000, ['a'])), [-3000]);
  same(after([gap('a', -5000)], null, spent(5000, ['a'])), [0]);
  same(after([gap('a', -5000)], null, spent(6800, ['a'], { fee: 200 })), [2000]);
  // An income forgotten while money was missing: more is missing than it seemed.
  same(after([gap('a', -5000)], null, spent(1000, ['a'], { type: 'in', fromWalletId: null, toWalletId: 'cash', walletIds: ['cash'] })), [-6000]);
  // One in another wallet is not touched.
  same(after([gap('a', -5000)], null, spent(1000, ['a'], { fromWalletId: 'momo' })), [-5000]);
});

test('two gaps in one wallet: the oldest first, and the same total when it is taken back', () => {
  const gaps = [gap('new', -4000, '2026-12-10'), gap('old', -3000)];
  same(after(gaps, null, spent(5000, ['new', 'old'])), [-2000, 0]);
  const then = [withGap(gaps[0], -2000), withGap(gaps[1], 0)];
  const back = after(then, spent(5000, ['new', 'old']), null);
  assert.equal(back[0] + back[1], -7000);
  // An edit takes the old amount off before the new one goes on.
  same(after([withGap(gap('a', -5000), -3000)], spent(2000, ['a']), spent(4500, ['a'])), [-500]);
});

test('a gap keeps its last amount when it is gone, and comes back on either side', () => {
  const gone = withGap(gap('a', -5000), 0);
  same([gone.status, gone.amount, gapOf(gone)], ['deleted', 5000, 0]);
  const extra = withGap(gone, 250);
  same([extra.status, extra.fromWalletId, extra.toWalletId, gapOf(extra)], ['active', null, 'cash', 250]);
});

test('the phone asks only for what is new, unless something is missing', () => {
  const t = (ms: number) => ({ updatedAt: Timestamp.fromMillis(ms) });
  const M = 60_000;
  same(entriesPlan([], 0), { all: true, after: null });
  same(entriesPlan([t(50 * M), t(90 * M)], 3), { all: true, after: null });
  same(entriesPlan([t(50 * M), t(90 * M)], 2).after!.toMillis(), 80 * M);
  // With no connection, what is kept is what there is.
  same(entriesPlan([t(50 * M)], null), { all: false, after: Timestamp.fromMillis(40 * M) });
});

test('a rate is the last one before the day', () => {
  const on = rateOnFrom([{ id: '2026-12-10', rates: { USD: 610 }, source: '' }, { id: '2026-12-01', rates: { USD: 600, EUR: 656 }, source: '' }]);
  same([on('USD', '2026-12-05'), on('USD', '2026-12-10'), on('EUR', '2026-12-31'), on('USD', '2025-01-01'), on('GBP', '2026-12-05')], [600, 610, 656, 600, null]);
});

test('a month\'s last figures: each basket on its own, and what is owed, saved and still out', () => {
  const k = new Kit();
  k.wallet('cash', 500000);
  k.basket('house', 'spending');
  k.basket('bills', 'spending', { insideId: 'house' });
  k.item('rent', 'house', 'out', { plan: 90000, every: 'month', first: '2026-10-05' });
  k.item('power', 'bills', 'out', { plan: 20000, every: 'month', first: '2026-10-05' });
  k.basket('loan', 'debt');
  k.item('got', 'loan', 'in');
  k.item('repay', 'loan', 'out', { plan: 10000, every: 'month', first: '2026-11-15' });
  k.basket('roof', 'savings');
  k.item('keep', 'roof', 'hold');
  k.basket('shop', 'investment');
  k.item('in', 'shop', 'out');
  k.item('back', 'shop', 'in');
  k.entry({ type: 'in', day: '2026-10-01', amount: 100000, toWalletId: 'cash', sourceItemId: 'got' });
  k.entry({ type: 'out', day: '2026-11-05', amount: 90000, fromWalletId: 'cash', forItemId: 'rent' });
  k.entry({ type: 'out', day: '2026-11-06', amount: 25000, fromWalletId: 'cash', forItemId: 'power' });
  k.entry({ type: 'out', day: '2026-11-15', amount: 10000, fromWalletId: 'cash', forItemId: 'repay' });
  k.entry({ type: 'set_aside', day: '2026-11-20', amount: 7000, fromWalletId: 'cash', toWalletId: 'cash', forItemId: 'keep' });
  k.entry({ type: 'out', day: '2026-11-21', amount: 40000, fromWalletId: 'cash', forItemId: 'in' });
  k.entry({ type: 'in', day: '2026-11-28', amount: 5000, toWalletId: 'cash', sourceItemId: 'back' });
  k.entry({ type: 'out', day: '2026-12-15', amount: 10000, fromWalletId: 'cash', forItemId: 'repay' });
  const m = monthEnd(k.book, '2026-11');
  same(m.wallets, { cash: 440000 });
  same(m.baskets.house, { planned: 90000, actual: 90000, total: null });
  same(m.baskets.bills, { planned: 20000, actual: 25000, total: null });
  same(m.baskets.loan, { planned: 10000, actual: 10000, total: 90000 });
  same([m.baskets.roof.actual, m.baskets.roof.total, m.baskets.shop.total], [7000, 7000, 35000]);
  assert.match(closeRefusal(k.book, '2026-12', '2026-12-20')!, /not over/);
});
