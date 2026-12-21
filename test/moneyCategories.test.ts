import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryGroups, categoryInput, categoryProblem, withMade } from '../src/entities/Money/model/categories';

const list = [
  { id: 'a', name: 'Food', type: 'Expense' as const, notes: '' },
  { id: 'b', name: 'Business', type: 'Income' as const, notes: 'Shop takings' },
  { id: 'c', name: 'Eating out', type: 'Expense' as const, notes: '' },
];

test('a name is needed, and two of one type cannot share it', () => {
  assert.equal(categoryProblem('  ', 'Expense', list), 'Give it a name.');
  assert.equal(categoryProblem(' food ', 'Expense', list), 'You already have a spending category called Food.');
  assert.equal(categoryProblem('Food', 'Income', list), null);
  assert.equal(categoryProblem('FOOD', 'Expense', list, 'a'), null);
  assert.match(categoryProblem('x'.repeat(41), 'Expense', list) ?? '', /40 letters/);
});

test('saved tidy, listed by type and name, made ones shown at once', () => {
  assert.deepEqual(categoryInput(' Rent ', 'Expense', ' The flat \n'), { name: 'Rent', transactionType: 'Expense', notes: 'The flat' });
  const g = categoryGroups(list, { a: 3 });
  assert.deepEqual(g.map((x) => [x.label, x.rows.map((r) => `${r.name}:${r.used}`)]), [
    ['Spending', ['Eating out:0', 'Food:3']],
    ['Money in', ['Business:0']],
    ['Savings', []],
  ]);
  assert.equal(withMade(list, [list[0], { id: 'd', name: 'Rent', type: 'Expense', notes: '' }]).length, 4);
});
