import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowBudget, rowChip, rowFigure, rowSecondLine, rowWallet } from '../src/entities/Money/model/entryRow';
import type { RecentRow } from '../src/entities/Money/model/recent';

const base: RecentRow = { id: 'x', kind: 'expense', title: 'Groceries', note: '', basket: 'Food', category: 'Home cooking', plan: 'Planned', wallet: 'Cash bag', toWallet: '', inBasket: true, amount: -6500, date: new Date(2026, 11, 15, 9, 12), href: '/transactions/x' };

test('the second line is the description, else the category', () => {
  assert.equal(rowSecondLine(base), 'Home cooking');
  assert.equal(rowSecondLine({ ...base, note: 'Tomatoes, rice and oil' }), 'Tomatoes, rice and oil');
});

test('a transfer names both wallets and carries no sign', () => {
  const move: RecentRow = { ...base, kind: 'transfer', plan: null, inBasket: false, wallet: 'MTN Mobile Money', toWallet: 'Everyday', amount: -50000 };
  assert.equal(rowWallet(move), 'MTN Mobile Money → Everyday');
  assert.equal(rowFigure(move), 50000);
  assert.equal(rowChip(move), null);
  assert.equal(rowWallet(base), 'Cash bag');
  assert.equal(rowFigure(base), -6500);
});

test('the chip: basket, Not planned, or Unexpected', () => {
  assert.deepEqual(rowChip(base), { label: 'Food', tone: 'plain' });
  assert.deepEqual(rowChip({ ...base, plan: 'Unplanned', inBasket: false }), { label: 'Not planned', tone: 'off' });
  const income: RecentRow = { ...base, kind: 'income', plan: null, basket: 'Shop sales', amount: 45000 };
  assert.deepEqual(rowChip(income), { label: 'Shop sales', tone: 'plain' });
  assert.deepEqual(rowChip({ ...income, inBasket: false, basket: 'Income' }), { label: 'Unexpected', tone: 'plain' });
});

test('the budget column on computers', () => {
  assert.deepEqual(rowBudget(base), { label: 'Planned', tone: 'plain' });
  assert.deepEqual(rowBudget({ ...base, plan: 'Unplanned' }), { label: 'Not planned', tone: 'off' });
  assert.deepEqual(rowBudget({ ...base, kind: 'income', plan: null }), { label: 'Expected', tone: 'plain' });
  assert.deepEqual(rowBudget({ ...base, kind: 'income', plan: null, inBasket: false }), { label: 'Unexpected', tone: 'plain' });
  assert.equal(rowBudget({ ...base, kind: 'transfer', plan: null }), null);
});

test('an emergency keeps Not planned, with an asterisk', () => {
  assert.deepEqual(rowChip({ ...base, plan: 'Unplanned', inBasket: false, emergency: true }), { label: 'Not planned*', tone: 'off' });
  assert.deepEqual(rowBudget({ ...base, plan: 'Unplanned', inBasket: false, emergency: true }), { label: 'Not planned*', tone: 'off' });
});
