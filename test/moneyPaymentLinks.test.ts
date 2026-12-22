import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ItemMonth } from '../src/core/shared/budget/monthBudget';
import type { LedgerTx } from '../src/core/viewmodels/plans/ledgerInputs';
import { incomeLedger } from '../src/core/viewmodels/plans/incomeLedger';
import { planFigures } from '../src/entities/Money/model/incomeHub';
import { plannedRepaymentFor, possiblePayments, suggestLinks } from '../src/entities/Money/model/paymentLinks';

const day = (m: number, d: number) => new Date(2026, m - 1, d);
const item = (itemId: string, name: string, planned: number, more: Partial<ItemMonth> = {}) =>
  ({ itemId, name, bucketId: 'home', bucketName: 'Home', type: 'Expense', planned, actual: 0, archived: false, accountId: 'bank', due: day(12, 21), dueDates: [day(12, 21)], funding: [{ lineId: 'pay', amount: planned }], ...more }) as ItemMonth;
const tx = (id: string, description: string, amount: number, more: Partial<LedgerTx> = {}): LedgerTx => ({ id, date: { toDate: () => day(12, 20) }, amount, direction: 'Outflow', type: 'Expense', accountId: 'bank', description, ...more });
const ids = (list: { id: string; itemId: string }[]) => list.map((m) => [m.id, m.itemId]);

const van = item('debt_d1_s1', 'Van loan, 21 Dec', 120000, { bucketId: 'debt-repayments', funding: [{ lineId: 'debt:big', amount: 120000 }] });

test('a payment on its item but marked as not from an income is offered for a regular income, and never for a loan', () => {
  const rent = item('rent', 'Rent', 120000, { actual: 120000 });
  const t = (i: ItemMonth) => tx('t', 'Paid', 120000, { bucketItem: { itemId: i.itemId }, fundingLineId: null, fundingSource: 'user' });
  assert.deepEqual(ids(suggestLinks({ items: [rent] }, [t(rent)], { lineId: 'pay' })), [['t', 'rent']]);
  // The loan's part counts by itself; one that follows the plan, or was marked in Dredda, is left alone.
  assert.deepEqual(suggestLinks({ items: [van] }, [t(van)]), []);
  assert.deepEqual(suggestLinks({ items: [rent] }, [{ ...t(rent), fundingLineId: undefined }]), []);
  assert.deepEqual(suggestLinks({ items: [rent] }, [{ ...t(rent), fundingSource: null }]), []);
});

const ledger = (funding: { lineId: string; amount: number }[], planned: number, paid: number, fundingSource: 'user' | null) =>
  incomeLedger(
    '2026-12',
    ['debt:big', 'pay'].map((lineId) => ({ lineId, name: lineId, expected: 900000, expectedDate: null, expectedWallet: null })),
    [{ itemId: 'v', bucketId: 'home', name: 'Van', planned, funding, due: null }],
    [{ id: 't', date: day(12, 20), amount: paid, kind: 'spend', accountId: 'bank', itemId: 'v', fundingLineId: null, fundingSource }],
    [],
    { today: day(12, 22) },
  );
const spentOf = (l: ReturnType<typeof ledger>, id: string) => l.lines.find((x) => x.lineId === id)!.plannedUses.reduce((s, u) => s + u.spent, 0);

test('a loan gets its part of what its items were paid, as on Dreda; a regular income and a choice made in Dredda do not', () => {
  const whole = ledger([{ lineId: 'debt:big', amount: 100000 }], 100000, 104000, 'user');
  assert.deepEqual([spentOf(whole, 'debt:big'), whole.notFromIncome.length], [104000, 0]);
  const half = ledger([{ lineId: 'debt:big', amount: 40000 }, { lineId: 'pay', amount: 60000 }], 100000, 50000, 'user');
  assert.deepEqual([spentOf(half, 'debt:big'), spentOf(half, 'pay'), half.notFromIncome[0].amount], [20000, 0, 30000]);
  assert.equal(spentOf(ledger([{ lineId: 'pay', amount: 100000 }], 100000, 100000, 'user'), 'pay'), 0);
  assert.equal(spentOf(ledger([{ lineId: 'debt:big', amount: 100000 }], 100000, 100000, null), 'debt:big'), 0);
});

test('planned and spent: the whole plan and each basket, over on one never covering another', () => {
  const u = (bucketId: string, planned: number, spent: number) => ({ bucketId, basket: bucketId.toUpperCase(), planned, spent });
  assert.deepEqual(planFigures([u('a', 100, 104), u('b', 50, 0), u('a', 50, 30)]), {
    planned: 200, spent: 134, percent: 67, left: 70, over: 4, overCount: 1,
    baskets: [{ id: 'a', name: 'A', planned: 150, spent: 134 }, { id: 'b', name: 'B', planned: 50, spent: 0 }],
  });
});

test('a repayment in no item goes to its own debt only, whatever the amount', () => {
  const other = item('debt_d2_s1', 'Shop loan, 21 Dec', 50000, { bucketId: 'debt-repayments' });
  const t = tx('t', 'Repayment: Shop loan', 50000, { linkedDebtId: 'd1' });
  assert.deepEqual(ids(suggestLinks({ items: [other, van] }, [t])), [['t', van.itemId]]);
});

test('an ordinary expense needs more than its amount', () => {
  const rent = item('rent', 'House rent', 75000);
  const offered = (t: LedgerTx) => suggestLinks({ items: [rent] }, [t]).length;
  assert.equal(offered(tx('a', 'Rent of the house', 75000)), 1);
  assert.equal(offered(tx('b', 'Something', 75000)), 1); // The same amount, wallet and week.
  assert.equal(offered(tx('c', 'Something', 75000, { accountId: 'cash' })), 0);
  assert.equal(offered(tx('d', 'Something', 9000)), 0);
  assert.equal(offered(tx('e', 'House rent', 75000, { fundingLineId: 'gift', fundingSource: 'user' })), 0);
  assert.equal(offered(tx('f', 'House rent', 75000, { type: 'Income', direction: 'Inflow' })), 0);
  assert.equal(suggestLinks({ items: [{ ...rent, actual: 75000 }] }, [tx('a', 'House rent', 75000)]).length, 0);
});

test('each payment is offered once, and no more than an item still needs', () => {
  const a = item('a', 'Rent', 50000);
  const b = item('b', 'Rent shop', 50000);
  const list = suggestLinks({ items: [a, b] }, [tx('1', 'Rent', 50000), tx('2', 'Rent', 50000), tx('3', 'Rent', 50000)]);
  assert.equal(new Set(list.map((m) => m.id)).size, list.length);
  assert.deepEqual(list.map((m) => m.itemId).sort(), ['a', 'b']);
});

test('choosing by hand lists every payment that is not on another item, the likeliest first', () => {
  const rent = item('rent', 'House rent', 75000);
  const list = possiblePayments({ items: [rent] }, [tx('x', 'Bread', 500), tx('y', 'House rent', 75000), tx('z', 'Bus', 200, { bucketItem: { itemId: 'bus' } })], 'rent');
  assert.deepEqual(list.map((m) => m.id), ['y', 'x']);
});

test('the planned repayment a new one answers: same month, same amount first, then the closest day', () => {
  const s = (id: string, date: Date, amount: number, recorded = false) => ({ id, date, amount, recorded });
  const list = [s('nov', day(11, 20), 100), s('early', day(12, 5), 100), s('late', day(12, 26), 200), s('done', day(12, 20), 100, true)];
  assert.equal(plannedRepaymentFor(list, 200, day(12, 6))?.id, 'late');
  assert.equal(plannedRepaymentFor(list, 60, day(12, 6))?.id, 'early');
  assert.equal(plannedRepaymentFor(list, 60, day(10, 6)), null);
});
