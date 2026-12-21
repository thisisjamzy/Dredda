import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loanBaskets, loanCoverLine, loanPurposeChanges } from '../src/entities/Money/model/loanPurpose';
import type { ItemMonth } from '../src/core/shared/budget/monthBudget';

/** Amounts use a narrow space between thousands; the tests type a plain one. */
const plain = (t: string) => t.replace(/[\u00a0\u202f\u2009]/g, ' ');

const item = (bucketId: string, itemId: string, type: string, available: number, actual: number, due: Date | null, funding: { lineId: string; amount: number }[] = []) =>
  ({ bucketId, bucketName: bucketId[0].toUpperCase() + bucketId.slice(1), itemId, type, available, actual, dueDates: due ? [due] : [], funding, archived: false, closed: false, recurring: false }) as unknown as ItemMonth;

const items = [
  item('holiday', 'h1', 'Expense', 100000, 0, new Date(2027, 0, 4)),
  item('holiday', 'h2', 'Expense', 85000, 0, new Date(2027, 0, 8)),
  item('school', 's1', 'Expense', 32000, 0, new Date(2027, 0, 30)),
  item('roof', 'r1', 'Savings', 50000, 0, null),
  item('bills', 'b1', 'Expense', 12000, 12000, new Date(2027, 0, 18)),
  item('salary', 'i1', 'Income', 180000, 0, new Date(2027, 0, 28)),
  item('debt-repayments', 'd1', 'Expense', 5000, 0, new Date(2027, 0, 12)),
];

test('loan purpose: baskets with something left in the month, soonest first', () => {
  const b = loanBaskets(items, null);
  assert.deepEqual(b.map((x) => [x.bucketId, x.need]), [['holiday', 185000], ['school', 32000], ['roof', 50000]]);
  assert.equal(b[0].picks.length, 2);
});

test('loan purpose: the loan is shared out in the order listed', () => {
  const b = loanBaskets(items, null);
  const ticked = new Set(['holiday', 'school']);
  assert.equal(plain(loanCoverLine(b, ticked, 150000, 'holiday')), 'Covers 150 000 of its 185 000');
  assert.equal(plain(loanCoverLine(b, ticked, 150000, 'school')), 'The loan is used up before this one');
  assert.equal(plain(loanCoverLine(b, ticked, 150000, 'roof')), 'Savings, 50 000 this month');
  assert.match(plain(loanCoverLine(b, new Set(), 150000, 'school')), /^32 000 due on /);
});

test('loan purpose: a linked basket starts ticked; changes are only what moved', () => {
  const withLink = items.map((i) => (i.bucketId === 'school' ? ({ ...i, funding: [{ lineId: 'debt:x', amount: 32000 }] } as ItemMonth) : i));
  const b = loanBaskets(withLink, 'debt:x');
  assert.equal(b.find((x) => x.bucketId === 'school')!.linked, true);
  const change = loanPurposeChanges(b, new Set(['holiday']));
  assert.deepEqual(change.add.map((p) => p.itemId), ['h1', 'h2']);
  assert.deepEqual(change.remove.map((p) => p.itemId), ['s1']);
});
