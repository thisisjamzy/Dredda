import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basketProblems, bucketInputOf, draftOfBucket, editedBucketInput, emptyBasket, emptyItem, itemInputsOf, keptOfItem, savingsForecast } from '../src/entities/Money/model/basketForm';

const now = new Date(2026, 11, 15, 10);
const at = (y: number, m: number, d: number) => ({ toDate: () => new Date(y, m, d) });

test('a one-time basket is Dreda Variable, Once, with its needed-by day as the deadline', () => {
  const d = { ...emptyBasket('expense', now), name: ' Holiday trip ', often: 'once' as const, neededBy: '2027-01-20', walletId: 'everyday' };
  const b = bucketInputOf(d, 'XAF');
  assert.equal(b.name, 'Holiday trip');
  assert.equal(b.kind, 'Variable');
  assert.equal(b.cadence, 'Once');
  assert.equal(b.repeats, 'once');
  assert.equal(b.deadline?.getDate(), 20);
  assert.equal(b.defaultPaidFrom, 'account:everyday');
  assert.equal(b.type, 'Expense');
});

test('only finished items are saved, each on the basket kind', () => {
  const d = { ...emptyBasket('expense', now), name: 'Trip', items: [{ ...emptyItem('everyday'), name: 'Visa fee', amount: '35 000', due: '2027-01-04' }, { ...emptyItem(), name: '', amount: '5000' }] };
  const items = itemInputsOf(d, null);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 35000);
  assert.equal(items[0].categoryType, 'Expense');
  assert.equal(items[0].dueDate?.getDate(), 4);
});

test('a weekly income makes one item on the chosen weekday', () => {
  const d = { ...emptyBasket('income', now), name: 'Shop sales', often: 'week' as const, incomeMode: 'trickle' as const, each: '45000', expectedOn: 1, walletId: 'mtn' };
  const b = bucketInputOf(d, 'XAF');
  assert.equal(b.cadence, 'Weekly');
  assert.equal(b.type, 'Income');
  const [item] = itemInputsOf(d, null);
  assert.equal(item.incomeMode, 'trickle');
  assert.equal(item.toAccountId, 'mtn');
  assert.equal(item.dueDate?.getDay(), 1);
});

test('saving twice a month makes two items, from one wallet into the savings one', () => {
  const d = { ...emptyBasket('savings', now), name: 'Roof repair', target: '500000', saveOften: 'twice' as const, each: '25000', fromId: 'everyday', toId: 'rainy' };
  const b = bucketInputOf(d, 'XAF');
  assert.equal(b.targetAmount, 500000);
  assert.equal(b.cadence, 'Monthly');
  const items = itemInputsOf(d, 'cat-savings');
  assert.deepEqual(
    items.map((i) => [i.name, i.dueDate?.getDate(), i.accountId, i.toAccountId, i.categoryId]),
    [
      ['Start of the month', 1, 'everyday', 'rainy', 'cat-savings'],
      ['End of the month', 28, 'everyday', 'rainy', 'cat-savings'],
    ],
  );
  assert.equal(savingsForecast(d, 0, now), 'At this pace you reach 500\u202f000 in October 2027.');
});

test('problems in plain words', () => {
  const d = { ...emptyBasket('savings', now), name: 'Food', fromId: 'everyday', toId: 'everyday' };
  const p = basketProblems(d, ['Food']);
  assert.equal(p.name, 'You already have a basket called Food.');
  assert.equal(p.each, 'Say how much you put aside each time.');
  assert.equal(p.to, 'Keep it in a different wallet from the one it comes from.');
  assert.equal(basketProblems({ ...d, name: 'Food' }, ['Food'], 'Food').name, null);
});

test('editing an older basket with no cadence keeps it unless how often changes', () => {
  const old = { name: 'Bills', type: 'Expense', kind: 'Fixed' as const, deadline: null };
  const draft = draftOfBucket(old, now);
  assert.equal(draft.often, 'month');
  assert.equal(draft.startMonth, '');
  const saved = { name: 'Bills', description: 'Ours', deadline: null, currency: 'XAF', kind: 'Fixed' as const, type: 'Expense' as const };
  const same = editedBucketInput(saved, { ...draft, name: 'House bills' }, false);
  assert.equal(same.name, 'House bills');
  assert.equal(same.cadence, undefined);
  assert.equal(same.startMonth, undefined);
  assert.equal(same.description, 'Ours');
  const changed = editedBucketInput(saved, { ...draft, often: 'year' }, true);
  assert.equal(changed.cadence, 'Yearly');
});

test('an item edit keeps what the form does not show', () => {
  const kept = keptOfItem({ priority: 'High', toAccountId: 'rainy', recurrence: { frequency: 'Weekly', interval: 2 }, subItems: [] });
  assert.equal(kept.priority, 'High');
  assert.equal(kept.toAccountId, 'rainy');
  assert.deepEqual(kept.recurrence, { frequency: 'Weekly', interval: 2, rule: null });
  assert.equal(draftOfBucket({ name: 'Trip', type: 'Expense', cadence: 'Once', deadline: at(2027, 0, 20) }, now).neededBy, '2027-01-20');
});
