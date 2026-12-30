import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { debtPlanCheck, planLines, withDebtPlan } from '../src/core/shared/firestore/debtPlanItems';
import type { FirestoreBucketLineItem, FirestoreDebt, FirestoreTransaction } from '../src/core/shared/firestore/types';

const now = new Date(2026, 11, 29, 10, 0);
const ts = (y: number, m: number, d: number) => Timestamp.fromDate(new Date(y, m, d));
const debt = (id: string, extra: Partial<FirestoreDebt> = {}): FirestoreDebt =>
  ({
    id,
    name: id,
    debtType: 'cash',
    direction: 'owe',
    status: 'active',
    principalAmount: 1_000_000,
    currentBalance: 1_000_000,
    totalRepaid: 0,
    accountId: 'mtn',
    priority: 'medium',
    currency: 'XAF',
    startDate: ts(2026, 0, 1),
    archivedAt: null,
    paymentPlan: { type: 'none' },
    notes: '',
    ...extra,
  }) as unknown as FirestoreDebt;
type Item = FirestoreBucketLineItem & { id: string };
const stored = (id: string, amount: number, day: Date, extra: Partial<FirestoreBucketLineItem> = {}): Item => ({ id, name: id, amount, dueDate: Timestamp.fromDate(day), debtId: id.split('_')[1], payments: [], completed: false, ...extra }) as unknown as Item;

test('a repeating plan makes a line each time, which it never did before', () => {
  const car = debt('car', { paymentPlan: { type: 'recurring', recurring: { amount: 300_000, interval: 'monthly', nextPaymentDate: ts(2027, 0, 5), isActive: true, nextOverride: null } } as never });
  const lines = planLines(car, now);
  assert.equal(lines.length, 4);
  assert.equal(lines[0].id, 'debt_car_r20270105');
  assert.equal(lines[0].amount, 300_000);
  assert.equal(lines[3].amount, 100_000);
});

test('a paid-off or closed debt plans nothing; unpaid copies are dropped, paid ones kept', () => {
  const chef = debt('chef', { currentBalance: 0, paymentPlan: { type: 'none', scheduled: [{ id: 's1', date: ts(2027, 0, 23), amountMode: 'set', amount: 1_200_000, paidFrom: { kind: 'account', accountId: 'mtn' }, automation: 'off', note: '', repaymentId: null, itemId: 'debt_chef_s1' }] } as never });
  assert.equal(planLines(chef, now).length, 0);
  const out = withDebtPlan({
    buckets: [],
    itemsByBucket: { 'debt-repayments': [stored('debt_chef_s1', 1_200_000, new Date(2027, 0, 23)), stored('debt_chef_old', 500_000, new Date(2026, 10, 2), { payments: [{ amount: 500_000 }] as never })] },
    debts: [chef],
    transactions: [],
    now,
  });
  assert.deepEqual(out.itemsByBucket['debt-repayments'].map((i) => i.id), ['debt_chef_old']);
  assert.equal(out.buckets.length, 1);
});

test('a dated repayment keeps the id of its stored copy, and a repayment recorded with no line gets a paid line', () => {
  const loan = debt('loan', { paymentPlan: { type: 'none', scheduled: [{ id: 's9', date: ts(2027, 1, 1), amountMode: 'set', amount: 250_000, paidFrom: null, automation: 'off', note: 'rent', repaymentId: null }] } as never });
  const paid = { id: 't1', type: 'Expense', direction: 'Outflow', amount: 40_000, date: ts(2026, 11, 10), accountId: 'mtn', isDebtRepayment: true, linkedDebtId: 'loan', bucketItem: null } as unknown as FirestoreTransaction;
  const out = withDebtPlan({ buckets: [{ id: 'debt-repayments' } as never], itemsByBucket: { 'debt-repayments': [stored('debt_loan_s9', 200_000, new Date(2027, 1, 1))] }, debts: [loan], transactions: [paid], now });
  const ids = out.itemsByBucket['debt-repayments'].map((i) => i.id).sort();
  assert.deepEqual(ids, ['debt_loan_paid_t1', 'debt_loan_s9']);
  assert.equal(out.itemsByBucket['debt-repayments'].find((i) => i.id === 'debt_loan_s9')!.amount, 250_000);
  assert.equal(out.transactions[0].bucketItem?.itemId, 'debt_loan_paid_t1');
  assert.equal(out.buckets.length, 1);
});

test('the check lists copies no longer planned, changed ones and repayments that were missing', () => {
  const loan = debt('loan', {
    paymentPlan: {
      type: 'recurring',
      recurring: { amount: 500_000, interval: 'monthly', nextPaymentDate: ts(2027, 0, 5), isActive: true, nextOverride: null },
      scheduled: [{ id: 's9', date: ts(2027, 1, 1), amountMode: 'set', amount: 250_000, paidFrom: null, automation: 'off', note: '', repaymentId: null }],
    } as never,
  });
  const c = debtPlanCheck([stored('debt_loan_s9', 200_000, new Date(2027, 1, 1)), stored('debt_gone_x', 99, new Date(2027, 0, 1))], [loan], now);
  assert.deepEqual(c.stale.map((r) => r.id), ['debt_gone_x']);
  assert.deepEqual(c.changed.map((r) => [r.id, r.now?.amount]), [['debt_loan_s9', 250_000]]);
  assert.ok(c.added.length >= 1 && c.added.every((r) => r.id.startsWith('debt_loan_r')));
});

test('a paid line stops after its last payment: it never repeats into later months', () => {
  const car = debt('car', { currentBalance: 0 });
  const paid = stored('debt_car_old', 1_200_000, new Date(2026, 9, 21), { recurrence: { frequency: 'Monthly', interval: 1 } as never, payments: [{ id: 't1', kind: 'expense', amount: 1_200_000, date: ts(2026, 11, 20) }] as never });
  const out = withDebtPlan({ buckets: [{ id: 'debt-repayments' } as never], itemsByBucket: { 'debt-repayments': [paid] }, debts: [car], transactions: [], now });
  assert.equal(out.itemsByBucket['debt-repayments'][0].retiredAfter, '2026-12');
});
