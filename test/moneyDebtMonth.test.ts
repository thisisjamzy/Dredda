import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ItemMonth } from '../src/core/shared/budget/monthBudget';
import { SAMPLE_DEBTS } from '../src/entities/Money/api/sampleDebts';
import { debtMonth } from '../src/entities/Money/model/debtMonth';
import { debtView, type DebtSource } from '../src/entities/Money/model/debts';

const now = new Date(2026, 11, 15, 10, 0);
const line = (itemId: string, planned: number, day: number, actual = 0) =>
  ({ bucketId: 'debt-repayments', itemId, name: itemId, due: new Date(2027, 0, day), planned, actual, accountId: null, archived: false }) as unknown as ItemMonth;

test('the Debt repayments month groups lines by debt and flags what looks wrong', () => {
  const open = SAMPLE_DEBTS.find((d) => debtView(d, now).open)!;
  const left = debtView(open, now).left;
  const closed: DebtSource = { ...SAMPLE_DEBTS[1], id: 'gone', status: 'cancelled', settled: { amount: 1, date: now } };
  const m = debtMonth(
    [line(`debt_${open.id}_a`, 1000, 20), line(`debt_${open.id}_b`, 1000, 5), line('debt_gone_x', 5000, 12), line('debt_lost_y', 300, 30), { ...line('other', 99, 1), bucketId: 'food' }],
    [open, closed],
    now,
  );
  assert.equal(m.planned, 7300);
  const mine = m.groups.find((g) => g.debtId === open.id)!;
  assert.deepEqual(mine.lines.map((l) => l.itemId), [`debt_${open.id}_b`, `debt_${open.id}_a`]);
  assert.ok(mine.flags.includes('twice'));
  assert.equal(mine.flags.includes('more_than_left'), 2000 > left + 0.5);
  const gone = m.groups.find((g) => g.debtId === 'gone')!;
  assert.deepEqual(gone.flags, ['closed']);
  assert.ok(m.doubtful >= 5000);
  assert.equal(m.groups.find((g) => g.debtId === null)!.name, 'debt_lost_y');
});

test('the plan ahead lists open debts you owe, soonest repayment first', async () => {
  const { debtsAhead } = await import('../src/entities/Money/model/debtMonth');
  const list = debtsAhead(SAMPLE_DEBTS, now);
  for (const d of list) assert.ok(d.left > 0.5);
  const firsts = list.filter((d) => d.next.length).map((d) => d.next[0].date.getTime());
  assert.deepEqual(firsts, [...firsts].sort((a, b) => a - b));
  assert.ok(list.every((d) => d.next.length <= 4));
});

test("a one-time basket's date is its latest item's", async () => {
  const { lastItemDate } = await import('../src/entities/Money/model/baskets');
  const ts = (d: Date) => ({ toDate: () => d });
  assert.equal(lastItemDate([]), null);
  const last = lastItemDate([{ dueDate: ts(new Date(2027, 0, 5)) }, { dueDate: null }, { dueDate: ts(new Date(2026, 11, 1)), scheduleOverrides: { '2026-12': ts(new Date(2027, 1, 2)) } }]);
  assert.equal(last?.getTime(), new Date(2027, 1, 2).getTime());
});

test('leftover lines: a closed debt, a deleted debt and lines of 0 are offered to take out', () => {
  const closed: DebtSource = { ...SAMPLE_DEBTS[1], id: 'chef', name: 'Chef', status: 'cancelled', settled: { amount: 1, date: now } };
  const m = debtMonth([line('debt_chef_a', 0, 23), line('debt_chef_b', 1_200_000, 23), line('debt_lost_y', 300, 30), line('debt_chef_paid', 500, 2, 500)], [closed], now);
  const chef = m.groups.find((g) => g.debtId === 'chef')!;
  assert.deepEqual(chef.lines.map((l) => l.itemId).sort(), ['debt_chef_b', 'debt_chef_paid']);
  assert.deepEqual(chef.leftovers.sort(), ['debt_chef_a', 'debt_chef_b']);
  assert.deepEqual(m.leftovers.find((x) => x.debtId === null)?.itemIds, ['debt_lost_y']);
});
