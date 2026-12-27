import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemOccurrenceDetail } from '../src/core/shared/budget/monthBudget';
import { oftenOf, recurrenceOf } from '../src/entities/Money/model/basketForm';
import { inTab, stoppedIncome, type IncomeRow } from '../src/entities/Money/model/incomeHub';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';

const bills = SAMPLE_BASKETS.find((b) => b.id === 'bills')!;
const rent = SAMPLE_BASKET_ITEMS.bills.find((i) => i.name === 'Rent')!;

test("a repeating basket's end date stops its items", () => {
  const ending = { ...bills, cadence: 'Monthly' as const, deadline: new Date(2027, 2, 31) };
  assert.ok(itemOccurrenceDetail(rent, '2027-03', ending));
  assert.equal(itemOccurrenceDetail(rent, '2027-04', ending), null);
  assert.ok(itemOccurrenceDetail(rent, '2027-04', { ...ending, deadline: null }));
});

test('an item can be one time, or every 3 months, in a monthly basket', () => {
  const monthly = { ...bills, cadence: 'Monthly' as const };
  const due = rent.dueDate!.toDate();
  const month = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}`;
  const next = `${due.getMonth() === 11 ? due.getFullYear() + 1 : due.getFullYear()}-${String(((due.getMonth() + 1) % 12) + 1).padStart(2, '0')}`;
  const once = { ...rent, recurrence: recurrenceOf('once') };
  assert.ok(itemOccurrenceDetail(once, month, monthly));
  assert.equal(itemOccurrenceDetail(once, next, monthly), null);
  const quarter = { ...rent, recurrence: recurrenceOf('quarter') };
  assert.equal(itemOccurrenceDetail(quarter, next, monthly), null);
  assert.equal(oftenOf(recurrenceOf('quarter')), 'quarter');
  assert.equal(oftenOf(null), 'basket');
  assert.equal(oftenOf({ frequency: 'Monthly', interval: 3 }), 'quarter');
  assert.equal(oftenOf({ frequency: 'Weekly', interval: 2 }), undefined);
});

test('Income shows active income first; stopped and archived only under Stopped', () => {
  const row = (extra: Partial<IncomeRow>): IncomeRow => ({ id: 'a', kind: 'monthly', name: 'Salary', status: '', note: '', percent: 0, received: 0, expected: 100000, planned: 0, free: 100000, forecast: false, counted: true, state: 'none', walletId: null, due: null, ...extra });
  const stopped = row({ stopped: true });
  assert.equal(inTab(stopped, 'active'), false);
  assert.equal(inTab(stopped, 'stopped'), true);
  assert.equal(inTab(row({ forecast: true }), 'active'), false);
  assert.equal(inTab(row({ received: 100000, state: 'in', free: 40000 }), 'toplan'), true);
  assert.equal(inTab(row({ received: 100000, state: 'in' }), 'coming'), false);
  const list = stoppedIncome(
    [{ id: 'job', name: 'Job', type: 'Income' }, { id: 'old', name: 'Old shop', type: 'Income', archived: true }],
    { job: [{ id: 's', name: 'Salary', amount: 1, accountId: null }, { id: 'b', name: 'Bonus', amount: 1, accountId: null, retiredAfter: '2026-06' }], old: [{ id: 'o', name: 'Sales', amount: 1, accountId: null }] },
    '2026-12',
    new Set(),
  );
  assert.deepEqual(list.map((r) => `${r.name}:${r.status}`), ['Bonus:Stopped after June', 'Sales:Archived']);
});

test('saving by a date plans what each month needs, not 0, and says how it moves', async () => {
  const { emptyBasket, itemInputsOf, savingEach } = await import('../src/entities/Money/model/basketForm');
  const d = { ...emptyBasket('savings', new Date(2026, 11, 27)), name: 'Trust Fund', target: '3600000', growth: 'by_date' as const, byDate: '2029-12-28', startMonth: '2027-01', fromId: 'bali', toId: 'limbe', saveAuto: true };
  assert.equal(savingEach(d), 100000);
  const [item] = itemInputsOf(d, null);
  assert.equal(item.amount, 100000);
  assert.equal(item.automation?.mode, 'prepare');
  assert.equal(itemInputsOf({ ...d, saveAuto: false }, null)[0].automation?.mode, 'remind');
});
