// Investment baskets: the mark on the basket, and where an investment's money came from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucketInputOf, draftOfBucket, editedBucketInput, emptyBasket } from '../src/entities/Money/model/basketForm';
import { savedBucketInput } from '../src/entities/Money/api/basketWrites';
import { incomesOfEntry, moneyFrom, type InvestmentEntry, type InvestmentSource } from '../src/entities/Money/model/investments';

const now = new Date(2026, 11, 22);

test('only things to pay for can be an investment basket, and an edit keeps or clears the mark', () => {
  const d = { ...emptyBasket('expense', now), name: 'Farm', invests: true };
  assert.equal(bucketInputOf(d, 'XAF').investment, true);
  assert.equal('investment' in bucketInputOf({ ...d, invests: false }, 'XAF'), false);
  assert.equal('investment' in bucketInputOf({ ...d, kind: 'savings' }, 'XAF'), false);
  const saved = { id: 'farm', name: 'Farm', description: '', type: 'Expense', kind: 'Variable', cadence: 'Monthly', currency: 'XAF', deadline: null, investment: true } as unknown as Parameters<typeof savedBucketInput>[0];
  const draft = draftOfBucket(saved, now);
  assert.equal(draft.invests, true);
  assert.equal(editedBucketInput(savedBucketInput(saved), draft, false).investment, true);
  assert.equal(editedBucketInput(savedBucketInput(saved), { ...draft, invests: false }, false).investment, false);
});

test('an entry was paid from what it says, else from what its item is planned from', () => {
  const item = { bucketId: 'farm', itemId: 'hens' };
  const of = (incomeId: string | null | undefined, said: boolean, plan: string[], on: typeof item | null = item) => incomesOfEntry({ item: on, incomeId, said }, plan);
  assert.deepEqual(of(undefined, true, ['pay']), ['pay']);
  assert.deepEqual(of('shop', false, ['pay']), ['shop']);
  assert.deepEqual(of(null, true, ['pay', 'debt:bank']), []);
  // Dreda's own "no income" on something planned from a loan: the loan still paid its part.
  assert.deepEqual(of(null, false, ['pay', 'debt:bank']), ['debt:bank']);
  assert.deepEqual(of(undefined, true, ['pay'], null), []);
  assert.deepEqual(incomesOfEntry(undefined, ['pay']), []);
});

test('the money put in is grouped by the income it came from, the biggest first', () => {
  const e = (id: string, amount: number, month: number, incomeId?: string | null, part: InvestmentEntry['part'] = 'put_in'): InvestmentEntry => ({ id, part, date: new Date(2026, month - 1, 5), amount, walletId: 'w', note: '', due: null, paid: { item: { bucketId: 'farm', itemId: 'hens' }, incomeId, said: true } });
  const s = { entries: [e('a', 20000, 10), e('b', 30000, 11), e('c', 15000, 11, null), e('d', 9000, 12, 'shop'), e('r', 5000, 12, 'shop', 'return')] } as unknown as InvestmentSource;
  const got = moneyFrom(s, (_, date) => (date.getMonth() === 9 ? ['pay'] : ['pay', 'debt:bank']), (id) => id.toUpperCase());
  assert.deepEqual(got.map((m) => [m.incomes.map((i) => i.name), m.amount]), [[['PAY', 'DEBT:BANK'], 30000], [['PAY'], 20000], [[], 15000], [['SHOP'], 9000]]);
});
