// New basket item from an entry (build brief C2): the choices, the item
// filled in from the entry, what happens, and the three dead ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBasketPlans, monthsFrom } from '../src/entities/Money/model/baskets';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS, SAMPLE_BASKETS } from '../src/entities/Money/api/sampleBaskets';
import { sampleStoredEntry } from '../src/entities/Money/api/sampleLedger';
import { fromEntryState, itemAddedMessage, itemOfEntry, whatHappens } from '../src/entities/Money/model/itemFromEntry';
import { amount, setNumberStyle } from '../src/entities/Money/model/format';

setNumberStyle('space');
const plans = buildBasketPlans({ buckets: SAMPLE_BASKETS, itemsByBucket: SAMPLE_BASKET_ITEMS, payments: SAMPLE_BASKET_PAYMENTS, months: monthsFrom('2025-12', 25), toDisplay: (n) => n });
const now = new Date(2026, 11, 15, 10);
const eating = sampleStoredEntry('eating-13')!;

test('an unplanned expense chooses among spending baskets only', () => {
  const s = fromEntryState(eating, plans, now);
  assert.equal(s.kind, 'choose');
  if (s.kind !== 'choose') return;
  assert.equal(s.flow, 'expense');
  const spending = plans.filter((p) => p.flow === 'expense').map((p) => p.id);
  assert.deepEqual(s.choices.map((c) => c.id), spending);
  assert.ok(s.choices.every((c) => c.line.length > 0));
});

test('the item is filled in from the entry, and what happens is said as drawn', () => {
  const item = itemOfEntry(eating, 'Restaurants');
  assert.equal(item.name, 'Lunch with family');
  assert.equal(item.amount, '8000');
  assert.equal(item.due, '2026-12-13');
  assert.equal(item.walletId, 'mtn');
  assert.equal(item.categoryId, 'restaurants');
  const named = { ...item, name: 'Eating out' };
  assert.deepEqual(whatHappens('One-time', named, eating, 26000), [
    `One-time gets a new item, Eating out, ${amount(8000)}.`,
    'The entry goes into it and counts as planned.',
    `Unplanned in December goes from ${amount(26000)} to ${amount(18000)}.`,
  ]);
  assert.equal(itemAddedMessage(named, 'One-time'), 'Eating out added to One-time. It now counts as planned.');
  assert.equal(itemOfEntry({ ...eating, description: '' }, 'Restaurants').name, 'Restaurants');
});

test('dead end 1: the entry is already in a basket', () => {
  const s = fromEntryState({ ...eating, bucketItem: { bucketId: plans[0].id, itemId: 'x' } }, plans, now);
  assert.deepEqual(s, { kind: 'inBasket', basket: plans[0].name });
});

test('dead end 2: the entry was deleted (or is not an entry that can become an item)', () => {
  assert.deepEqual(fromEntryState('gone', plans, now), { kind: 'gone' });
  assert.deepEqual(fromEntryState({ ...eating, record: 'transfer' }, plans, now), { kind: 'gone' });
  assert.deepEqual(fromEntryState(null, plans, now), { kind: 'loading' });
});

test('dead end 3: no spending basket yet', () => {
  assert.deepEqual(fromEntryState(eating, plans.filter((p) => p.flow !== 'expense'), now), { kind: 'noBasket', flow: 'expense' });
  assert.deepEqual(fromEntryState({ ...eating, direction: 'Inflow' }, [], now), { kind: 'noBasket', flow: 'income' });
});
