// Edit entry: the form filled from a saved entry, and the entries changed elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, draftOfStored, editableTypes, editElsewhere, type StoredEntry } from '../src/entities/Money/model/entry';

const date = new Date(2026, 11, 14, 12);
const tx = (extra: Partial<StoredEntry> = {}): StoredEntry => ({ id: 't1', record: 'transaction', date, amount: 2000, description: 'Airtime', type: 'Expense', direction: 'Outflow', accountId: 'mtn', categoryId: 'phone', bucketItem: null, ...extra });

test('an unplanned expense fills the form as it was saved', () => {
  const d = draftOfStored(tx(), null);
  assert.equal(d.type, 'expense');
  assert.equal(d.amount, '2000');
  assert.equal(d.note, 'Airtime');
  assert.equal(d.fromId, 'mtn');
  assert.equal(d.toId, null);
  assert.equal(d.categoryId, 'phone');
  assert.equal(d.notPlanned, true);
  assert.equal(d.day, '2026-12-14');
});

test('income paid into a basket item keeps its item and wallet', () => {
  const d = draftOfStored(tx({ direction: 'Inflow', type: 'Income', accountId: 'mtn', bucketItem: { bucketId: 'shop', itemId: 'takings' } }), 1080);
  assert.equal(d.type, 'income');
  assert.equal(d.toId, 'mtn');
  assert.equal(d.bucketId, 'shop');
  assert.equal(d.itemId, 'takings');
  assert.equal(d.notPlanned, false);
  assert.equal(d.time, 1080);
});

test('a transfer and a saving fill their wallets and charge', () => {
  const move = draftOfStored({ id: 'm1', record: 'transfer', date, amount: 50000, fromAccountId: 'mtn', toAccountId: 'everyday', charges: 500, kind: 'Wallet to wallet' }, null);
  assert.equal(move.type, 'transfer');
  assert.equal(move.charge, '500');
  assert.equal(draftOfStored({ id: 'm2', record: 'transfer', date, amount: 25000, fromAccountId: 'everyday', toAccountId: 'rainy', kind: 'Wallet to savings' }, null).type, 'savings');
  assert.deepEqual(editableTypes('transfer'), ['transfer', 'savings']);
  assert.deepEqual(editableTypes('transaction'), ['expense', 'income']);
});

test('debt, investment and balance check entries are changed from their own page', () => {
  assert.equal(editElsewhere(tx()), null);
  assert.equal(editElsewhere(tx({ isDebtRepayment: true, linkedDebtId: 'd1' }))?.href, '/debts/d1');
  assert.equal(editElsewhere(tx({ incomeSubtype: 'debt_financing', linkedDebtId: 'd2' }))?.href, '/debts/d2');
  assert.equal(editElsewhere(tx({ investment: { id: 'v1' } }))?.href, `/investments/v1?day=${dayOf(date)}&side=put`);
  assert.equal(editElsewhere(tx({ investment: { id: 'v1' }, direction: 'Inflow' }))?.href, `/investments/v1?day=${dayOf(date)}&side=return`);
  assert.equal(editElsewhere(tx({ isUnjustifiedAdjustment: true }))?.href, '/settings/balance-check');
});
