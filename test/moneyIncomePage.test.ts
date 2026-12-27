import { test } from 'node:test';
import assert from 'node:assert/strict';
import { incomePage, type MonthEntries } from '../src/entities/Money/model/incomePage';
import { incomePlan } from '../src/entities/Money/model/budgetPlan';
import { monthTotals } from '../src/core/shared/budget/monthTotals';
import { sampleMonthBudget, sampleMonthEntries } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';

const now = new Date(2026, 11, 15, 10);
const page = (id: string, month: string, entries: MonthEntries = sampleMonthEntries(month)) =>
  incomePage(id, { month, now, budget: sampleMonthBudget(month), entries, wallets: SAMPLE_WALLETS, fmt: (n) => String(n) });
const sum = (list: number[]) => list.reduce((s, n) => s + n, 0);

test('every income: its payments add up to what was spent, and the figures match the income plan', () => {
  for (const month of ['2026-11', '2026-12']) {
    const budget = sampleMonthBudget(month);
    const plan = incomePlan(budget, monthTotals(budget, now), new Map(), () => '');
    assert.ok(plan.rows.length);
    for (const row of plan.rows) {
      const v = page(row.id, month)!;
      assert.deepEqual([v.expected, v.received, v.planned], [row.expected, row.received, row.given], `${row.name} ${month}`);
      // Not planned also takes what went over a plan and what was spent off it (James, 27 December 2026).
      const used = sum(v.uses.map((u) => Math.max(u.planned, u.spent))) + v.spentOffPlan;
      assert.equal(v.notPlanned, Math.round((Math.max(v.expected, v.received) - used) * 100) / 100, `${row.name} ${month}`);
      assert.ok(v.notPlanned <= row.free + 0.5, `${row.name} ${month}`);
      assert.equal(sum(v.receipts.map((r) => r.amount)), v.received);
      assert.equal(sum(v.uses.map((u) => u.planned)), v.planned);
      assert.equal(sum(v.payments.map((p) => p.amount)), v.spent);
      assert.equal(sum(v.uses.map((u) => u.spent)) + v.spentOffPlan, v.spent);
      assert.equal(v.left, v.received - v.spent);
    }
  }
});

test('a payment shared by two incomes counts once, split between them', () => {
  const elec = (id: string) => page(id, '2026-11')!.payments.find((p) => p.name === 'Electricity')!;
  assert.equal(elec('takings').amount + elec('tenant-rent').amount, 12000);
  assert.equal(elec('takings').id, elec('tenant-rent').id);
});

test('spending that names the income counts against it, outside its plan', () => {
  const v = page('tenant-rent', '2026-12')!;
  const shoes = v.payments.find((p) => p.name === 'Shoe repair')!;
  assert.deepEqual([shoes.amount, shoes.asPlanned, v.spentOffPlan], [2000, false, 2000]);
  assert.ok(v.payments.some((p) => p.asPlanned));
});

test('a payment that says "Not from an income" leaves the income alone, even on an item linked to it', () => {
  const entries = sampleMonthEntries('2026-12');
  const before = page('pay', '2026-12')!;
  const rent = before.payments.find((p) => p.name === 'Rent')!;
  const after = page('pay', '2026-12', { ...entries, transactions: entries.transactions.map((t) => (t.id === rent.id ? { ...t, fundingLineId: null } : t)) })!;
  assert.equal(after.spent, before.spent - rent.amount);
  assert.ok(!after.payments.some((p) => p.id === rent.id));
});

test('a transfer that names the income is listed with its payments; an income not in the month has no page', () => {
  const entries = sampleMonthEntries('2026-12');
  const before = page('pay', '2026-12')!;
  const v = page('pay', '2026-12', { ...entries, transfers: [{ id: 'tr', date: { toDate: () => new Date(2026, 11, 9) }, amount: 5000, fromAccountId: 'everyday', toAccountId: 'nowhere', fundingLineId: 'pay', fundingSource: 'user' }] })!;
  assert.equal(v.spent, before.spent + 5000);
  assert.deepEqual(v.payments.filter((p) => p.id === 'tr').map((p) => [p.name, p.amount, p.asPlanned]), [['Transfer', 5000, false]]);
  assert.equal(page('gone', '2026-12'), null);
});

test('not planned: 11 000 in, 5 000 planned, 7 000 spent leaves 4 000, not 6 000', async () => {
  // The rule on its own, as the page works it out.
  const uses = [{ planned: 5000, spent: 7000 }];
  const used = uses.reduce((t, u) => t + Math.max(u.planned, u.spent), 0);
  assert.equal(11000 - used, 4000);
});
