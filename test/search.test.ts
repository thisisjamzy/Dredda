import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainWords } from '../src/entities/Money/model/format';
import { buildBasketPlans, monthsFrom } from '../src/entities/Money/model/baskets';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS, SAMPLE_BASKETS } from '../src/entities/Money/api/sampleBaskets';
import { sampleLedger } from '../src/entities/Money/api/sampleLedger';
import type { PlannedPayment } from '../src/entities/Money/model/payments';
import { plain, searchHits, type SearchSource } from '../src/features/Search/model';

const electricity: PlannedPayment = {
  key: 'e', kind: 'item', name: 'Electricity', group: 'Monthly bills', bucketId: 'bills', itemId: 'electricity', debtId: null, scheduledId: null,
  month: '2026-12', date: new Date(2026, 11, 18), amount: 12000, paid: false, overdue: false, walletId: 'mtn', recurring: true, categoryId: null, item: null, canMove: true,
};
const source: SearchSource = {
  rows: sampleLedger(),
  plans: buildBasketPlans({ buckets: SAMPLE_BASKETS, itemsByBucket: SAMPLE_BASKET_ITEMS, payments: SAMPLE_BASKET_PAYMENTS, months: monthsFrom('2025-12', 25), toDisplay: (n) => n }),
  payments: [electricity],
  wallets: [{ id: 'mtn', name: 'MTN Mobile Money' }],
  pages: [{ label: 'Wallets', href: '/wallets' }, { label: 'Forecast', href: '/forecast' }],
  month: '2026-12',
};
const group = (text: string, label: string) => searchHits(text, source).find((g) => g.label === label)?.hits ?? [];

test('typing part of an item finds it, what to do with it, and what is due', () => {
  const item = group('elec', 'Baskets and items')[0];
  assert.equal(item.title, 'Electricity');
  assert.equal(plainWords(item.end!).replace(/\s/g, ' '), '12 000 a month');
  assert.match(item.href, /^\/budget\/.+\?month=2026-12$/);
  assert.deepEqual(group('elec', 'Actions').map((h) => h.title), ['New expense for Electricity', 'Pay Electricity, due Fri 18 Dec']);
  assert.match(group('elec', 'Actions')[1].href, /amount=12000/);
});

test('transactions are found by name, note, basket or category, newest first, four at most', () => {
  const hits = group('groceries', 'Transactions');
  assert.ok(hits.length > 0 && hits.length <= 4);
  assert.equal(hits[0].title, 'Groceries');
  assert.match(hits[0].href, /^\/transactions\//);
});

test('pages and wallets are found, accents and capitals do not matter', () => {
  assert.deepEqual(group('FORE', 'Go to').map((h) => h.href), ['/forecast']);
  assert.deepEqual(group('mobile', 'Go to').map((h) => h.href), ['/wallets/mtn']);
  assert.equal(plain(' Épargne '), 'epargne');
});

test('nothing typed, or nothing like it, finds nothing', () => {
  assert.deepEqual(searchHits('  ', source), []);
  assert.deepEqual(searchHits('zzzz', source), []);
});

test('a paid payment is not offered for paying again', () => {
  const hits = searchHits('elec', { ...source, payments: [{ ...electricity, paid: true }] }).flatMap((g) => g.hits);
  assert.ok(!hits.some((h) => h.icon === 'pay'));
});
