import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeFor, firstShare, fitPlan, planChanges, planChoices, planLine, repaymentDates, type PlanItem } from '../src/entities/Money/model/incomePlanning';
import { fillShares } from '../src/core/shared/budget/funding';
import { sampleMonthBudget } from '../src/entities/Money/api/sampleBudget';

const plain = (s: string | null) => s?.replace(/\u202f/g, ' ') ?? null;
const item = (extra: Partial<PlanItem> = {}): PlanItem => ({ itemId: 'i', bucketId: 'b', bucketName: 'Bills', name: 'Internet', type: 'Expense', planned: 15000, funding: [], recurring: true, dueDates: [], due: null, occurrences: 1, actual: 0, ...extra });
const name = (id: string) => ({ pay: 'Salary', shop: 'Shop sales' })[id] ?? id;

test('all of an item from one income follows the item when its amount changes', () => {
  assert.deepEqual(changeFor(item(), 'farm', 15000), { item: item(), entries: [{ lineId: 'farm', amount: null }], raiseTo: null });
  assert.deepEqual(changeFor(item(), 'farm', 10000).entries, [{ lineId: 'farm', amount: 10000 }]);
});

test('an expense is paid once: the other incomes give way, and the shares never pass its plan', () => {
  const i = item({ funding: [{ lineId: 'pay', amount: 10000 }, { lineId: 'shop', amount: 5000 }] });
  for (const n of [1000, 5000, 7000, 12000, 15000]) {
    const c = changeFor(i, 'farm', n);
    assert.equal(c.raiseTo, null);
    assert.equal(fillShares(c.entries, i.planned).reduce((s, e) => s + e.amount, 0), 15000, `${n}`);
  }
  assert.equal(plain(planLine(i, 'farm', 7000, name)), 'Salary then pays 8 000 of it');
  assert.equal(plain(planLine(i, 'farm', 2000, name)), 'Shop sales then pays 3 000 of it');
  assert.equal(changeFor(i, 'farm', 20000).raiseTo, 20000);
});

test('savings grow: what the income adds goes on top', () => {
  const i = item({ type: 'Savings', name: 'Roof repair', planned: 25000, funding: [{ lineId: 'pay', amount: 25000 }] });
  const c = changeFor(i, 'farm', 10000);
  assert.equal(c.raiseTo, 35000);
  assert.deepEqual(c.entries, [{ lineId: 'pay', amount: 25000 }, { lineId: 'farm', amount: 10000 }]);
  assert.equal(plain(planLine(i, 'farm', 10000, name)), 'Roof repair goes up to 35 000');
});

test('taking the income off an item keeps what else pays for it', () => {
  const i = item({ funding: [{ lineId: 'farm', amount: 5000 }, { lineId: 'pay', amount: 10000 }] });
  assert.deepEqual(changeFor(i, 'farm', 0).entries, [{ lineId: 'pay', amount: 10000 }]);
  assert.deepEqual(planChanges([i], 'farm', new Map([['i', 5000]])), []);
  assert.equal(planChanges([i], 'farm', new Map([['i', 0]])).length, 1);
});

test('what can be picked, and the amount it starts with', () => {
  const items = sampleMonthBudget('2026-12').items;
  assert.ok(planChoices(items, 'savings', new Set()).every((i) => i.type === 'Savings'));
  assert.ok(!planChoices(items, 'item', new Set(['elec'])).some((i) => i.itemId === 'elec' || i.type !== 'Expense'));
  assert.equal(firstShare(item(), 'farm', 25000), 15000);
  assert.equal(firstShare(item(), 'farm', 4000), 4000);
  assert.equal(firstShare(item({ type: 'Savings', funding: [{ lineId: 'pay', amount: 15000 }] }), 'farm', 25000), 25000);
  assert.equal(firstShare(item(), 'farm', -10), 0);
});

test('less arrived than planned: the soonest are covered first', () => {
  const at = (d: number) => new Date(2027, 0, d);
  const uses = [{ itemId: 'hotel', amount: 10000, due: at(20) }, { itemId: 'visa', amount: 35000, due: at(4) }, { itemId: 'flight', amount: 95000, due: at(8) }, { itemId: 'cover', amount: 10000, due: at(11) }];
  assert.deepEqual([...fitPlan(uses, 120000)], [['visa', 35000], ['flight', 85000], ['cover', 0], ['hotel', 0]]);
  assert.equal([...fitPlan(uses, 200000).values()].reduce((s, n) => s + n, 0), 150000);
});

test('the repayments a loan plans', () => {
  const list = repaymentDates(150000, 40000, new Date(2027, 0, 31));
  assert.deepEqual(list.map((r) => [r.date.getMonth() + 1, r.date.getDate(), r.amount]), [[1, 31, 40000], [2, 28, 40000], [3, 31, 40000], [4, 30, 30000]]);
  assert.deepEqual(repaymentDates(150000, 0, new Date()), []);
});
