import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleMonthBudget } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_DEBTS } from '../src/entities/Money/api/sampleDebts';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';
import { amount } from '../src/entities/Money/model/format';
import { applyQuery } from '../src/core/shared/listQuery/engine';
import { coverFrom, laterDay, lateWords, moveProblem, moveWords, onDay, paymentFields, paymentMarks, PAYMENTS_DEFAULTS, paymentSections, paymentsOf, paymentsSummary, readyPlan, sumOf, unpaid, walletUses } from '../src/entities/Money/model/payments';

const NOW = new Date(2026, 11, 15, 10, 0);
const of = (month: string, now = NOW) => paymentsOf(sampleMonthBudget(month), SAMPLE_DEBTS, now);
const december = of('2026-12');
const one = (name: string) => unpaid(december).find((p) => p.name === name)!;

test('December has 81 000 still to pay and 5 000 overdue, 7 payments in all', () => {
  const s = paymentsSummary(december, '2026-12');
  assert.deepEqual([s.left, s.overdue, s.count, s.line, s.split], [81000, 5000, 7, '7 payments left in December', '1 overdue, 6 to come']);
  // The design's 172 000 from baskets, and the school fees loan repaid on the 15th.
  assert.equal(s.paid, 172000 + 21200);
});

test('overdue first, then to Sunday, then the rest', () => {
  const s = paymentSections(december, '2026-12', NOW);
  assert.deepEqual(
    s.map((x) => [x.title, x.total, x.rows.map((p) => `${p.name} ${p.date!.getDate()}`)]),
    [
      ['Overdue', 5000, ['Sewing machine 12']],
      ['This week', 27000, ['Electricity 18', 'Internet 20']],
      ['Later in December', 54000, ['Water 22', 'Sewing machine 26', 'TV subscription 28', 'School fees 30']],
    ],
  );
  assert.equal(lateWords(s[0].rows[0], NOW), 'Overdue by 3 days');
  // On a Sunday the week ends that day.
  assert.deepEqual(paymentSections(of('2026-12', new Date(2026, 11, 20)), '2026-12', new Date(2026, 11, 20))[1].rows.map((p) => p.name), ['Internet']);
});

test('dots: black for overdue, red for due, grey for paid', () => {
  const m = paymentMarks(december, '2026-12');
  assert.deepEqual([m.get(12), m.get(18), m.get(5), m.get(19)], ['overdue', 'due', 'paid', undefined]);
  assert.deepEqual(onDay(december, '2026-12', 18).map((p) => p.name), ['Electricity']);
});

test('a filter by wallet changes the figures', () => {
  const fields = paymentFields(december, (id) => id ?? '');
  const mtn = applyQuery(december, { ...PAYMENTS_DEFAULTS, filters: [{ id: 'w', kind: 'rule', field: 'wallet', op: 'any_of', value: ['mtn'] }] }, fields, NOW);
  const s = paymentsSummary(mtn, '2026-12', december);
  assert.deepEqual([s.left, s.overdue, s.line], [71000, 0, '4 of 7 payments left in December']);
});

test('ready to pay: 54 000 is covered, school fees are 26 000 short', () => {
  const plan = readyPlan(december, SAMPLE_WALLETS);
  assert.equal(sumOf(plan.ready.map((r) => r.payment)), 54000);
  assert.deepEqual(plan.notCovered.map((r) => [r.payment.name, r.short]), [['School fees', 26000]]);
  assert.deepEqual(walletUses(plan.ready, SAMPLE_WALLETS).map((u) => [u.walletId, u.amount, u.after]).sort(), [
    ['cash', 15000, 20000],
    ['mtn', 39000, 6000],
  ]);
  assert.equal(coverFrom(plan.notCovered[0], plan, SAMPLE_WALLETS)?.id, 'everyday');
  // Leaving one out.
  const some = plan.ready.filter((r) => r.payment.name !== 'TV subscription');
  assert.deepEqual([sumOf(some.map((r) => r.payment)), walletUses(some, SAMPLE_WALLETS).find((u) => u.walletId === 'mtn')?.after], [42000, 18000]);
});

test('another wallet, or money that cannot be traced, can pay', () => {
  const fees = one('School fees');
  assert.equal(readyPlan(december, SAMPLE_WALLETS, { [fees.key]: 'everyday' }).notCovered.length, 0);
  const plan = readyPlan(december, SAMPLE_WALLETS, { [fees.key]: 'unexplained:x' }, [{ id: 'unexplained:x', name: 'Unexplained in X', missing: 1e9 }]);
  assert.equal(walletUses(plan.ready, SAMPLE_WALLETS).find((u) => u.walletId === 'unexplained:x')?.after, null);
  // A savings wallet is not spent from.
  assert.equal(readyPlan(december, SAMPLE_WALLETS, { [fees.key]: 'rainy' }).notCovered[0].short, 32000);
});

test('postpone: a week later, and what that does to the plan', () => {
  const tv = one('TV subscription');
  const to = laterDay(tv, NOW);
  assert.deepEqual([to.getFullYear(), to.getMonth(), to.getDate()], [2027, 0, 4]);
  assert.equal(moveWords(tv, to), `Moving it to January takes ${amount(12000)} out of December and adds it to January in Monthly bills.`);
  assert.equal(moveProblem(tv, to), null);
  assert.match(moveProblem(tv, tv.date!)!, /another day/);
  assert.match(moveProblem({ ...tv, item: { ...tv.item!, actual: 4000 } }, to)!, /Part of it is paid/);
  // One already overdue starts from today.
  assert.equal(laterDay(one('Sewing machine'), NOW).getDate(), 22);
});

test('a payment split or part paid shows what is left of each day', () => {
  const budget = sampleMonthBudget('2026-12');
  const i = budget.items.find((x) => x.name === 'Electricity')!;
  const weekly = { ...i, dueDates: [4, 11, 18, 25].map((d) => new Date(2026, 11, d)), available: 12000, actual: 4000 };
  const rows = paymentsOf({ ...budget, items: [weekly] }, [], NOW);
  assert.deepEqual(
    rows.map((p) => [p.date!.getDate(), p.amount, p.paid, p.overdue]),
    [
      [4, 3000, true, false],
      [11, 1000, true, false],
      [11, 2000, false, true],
      [18, 3000, false, false],
      [25, 3000, false, false],
    ],
  );
  assert.equal(rows.some((p) => p.canMove), false);
  assert.deepEqual(unpaid(paymentsOf({ ...budget, items: [{ ...weekly, closed: true }] }, [], NOW)), []);
});

test('other months: a missed repeating payment is not overdue, a missed debt follows you', () => {
  const february = new Date(2027, 1, 10);
  const past = paymentSections(of('2026-12', february), '2026-12', february);
  assert.equal(past.find((s) => s.key === 'later')?.title, 'Not paid in December');
  assert.ok(past.find((s) => s.key === 'overdue')!.rows.every((p) => p.kind === 'debt'));
  assert.ok(of('2027-02', february).some((p) => p.kind === 'debt' && p.date!.getMonth() === 11));
  assert.equal(paymentSections(of('2027-01'), '2027-01', NOW)[0].title, 'In January');
});

test('the budget line of a debt repayment is not counted twice', () => {
  const budget = sampleMonthBudget('2026-12');
  const line = { ...budget.items.find((x) => x.name === 'Electricity')!, bucketId: 'debt-repayments' };
  assert.equal(paymentsOf({ ...budget, items: [line] }, [], NOW).length, 0);
});
