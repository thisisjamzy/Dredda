// The 41 cases of docs/build-kit/ledger/trial/cases.py, one test each, with
// the same names and figures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekdayOf } from '../src/core/ledger/days';
import { investmentFigures } from '../src/core/ledger';
import { base, refused, withLoan } from './fixtures/ledgerKit';

const is: typeof assert.equal = assert.equal;
const same: typeof assert.deepEqual = assert.deepEqual;

test('sign: transfer with fee', () => {
  const d = base();
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'MTN', amount: 50000, fee: 500 });
  same([d.balance('EVD'), d.balance('MTN'), d.month('2026-12').spending], [249500, 150000, 500]);
});

test('fee on a normal payment', () => {
  const d = base();
  d.entry({ type: 'out', day: '2026-12-01', fromWalletId: 'MTN', amount: 20000, fee: 200, forItemId: 'power' });
  is(d.month('2026-12').spending, 20200);
  is(d.last('power', '2026-12-31').paid, 20000);
});

test('exchange XAF to USD', () => {
  const d = base();
  refused(() => d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'USD', amount: 61000 }), /amount received/);
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'USD', amount: 61000, toAmount: 100 });
  same([d.balance('USD'), d.balance('EVD')], [100, 239000]);
});

test('24 USD item paid in XAF is fully paid', () => {
  const d = base();
  d.item('sub', 'Bills', 'out', { plan: 24, every: 'month', first: '2026-01-05', currency: 'USD' });
  refused(() => d.entry({ type: 'out', day: '2026-12-05', fromWalletId: 'EVD', amount: 14700, forItemId: 'sub' }), /how much of "sub"/);
  d.entry({ type: 'out', day: '2026-12-05', fromWalletId: 'EVD', amount: 14700, forItemId: 'sub', forAmount: 24 });
  same([d.last('sub', '2026-12-31').paid, d.balance('EVD')], [24, 285300]);
});

test('save, move a goal inside one wallet, spend it', () => {
  const d = base();
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'SAV', amount: 80000, forItemId: 'roof' });
  d.entry({ type: 'set_aside', day: '2026-12-02', fromWalletId: 'SAV', toWalletId: 'SAV', amount: 30000, sourceItemId: 'roof', forItemId: 'trip' });
  same([d.balance('SAV'), d.held('Roof'), d.held('Trip'), d.free('SAV')], [80000, 50000, 30000, 0]);
  d.entry({ type: 'out', day: '2026-12-03', fromWalletId: 'SAV', amount: 20000, sourceItemId: 'roof', forItemId: 'power' });
  same([d.held('Roof'), d.free('SAV')], [30000, 0]);
});

test('goal kept in the everyday wallet', () => {
  const d = base();
  d.entry({ type: 'set_aside', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'EVD', amount: 100000, forItemId: 'roof' });
  same([d.balance('EVD'), d.free('EVD'), d.month('2026-12').spending], [300000, 200000, 0]);
});

test('spending from a savings wallet with no goal named is seen', () => {
  const d = base();
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'SAV', amount: 80000, forItemId: 'roof' });
  d.entry({ type: 'out', day: '2026-12-02', fromWalletId: 'SAV', amount: 30000 });
  is(d.free('SAV'), -30000);
});

test('goal moved to another bank keeps its total', () => {
  const d = base();
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'SAV', amount: 80000, forItemId: 'roof' });
  d.entry({ type: 'transfer', day: '2026-12-02', fromWalletId: 'SAV', toWalletId: 'MTN', amount: 80000, sourceItemId: 'roof', forItemId: 'roof' });
  same([d.held('Roof'), d.held('Roof', 'MTN'), d.held('Roof', 'SAV')], [80000, 80000, 0]);
});

test('salary paid straight into a savings goal', () => {
  const d = base();
  d.entry({ type: 'in', day: '2026-12-25', toWalletId: 'SAV', amount: 400000, sourceItemId: 'salary', forItemId: 'roof' });
  same([d.held('Roof'), d.month('2026-12').income, d.source('salary').got], [400000, 400000, 400000]);
});

test('salary of 24 Dec counts in January', () => {
  const d = base();
  d.entry({ type: 'in', day: '2026-12-24', month: '2027-01', toWalletId: 'EVD', amount: 400000, sourceItemId: 'salary', sourcePeriods: ['2027-01'] });
  same([d.month('2026-12').income, d.month('2027-01').income, d.last('salary', '2027-01-31').paid, d.balance('EVD')], [0, 400000, 400000, 700000]);
  d.entry({ type: 'out', day: '2026-12-26', month: '2027-01', fromWalletId: 'EVD', amount: 50000, sourceItemId: 'salary', sourcePeriods: ['2027-01'] });
  same([d.source('salary', '2027-01').used, d.source('salary', '2026-12').used], [50000, 0]);
});

test('issue 33: TV stand bought in December for a March item', () => {
  const d = base();
  d.item('tv', 'Bills', 'out', { plan: 50000, dueDate: '2027-03-31' });
  d.entry({ type: 'out', day: '2026-12-22', fromWalletId: 'EVD', amount: 55000, forItemId: 'tv' });
  const { dues, unmatched } = d.dues('tv', '2027-12-31');
  is(dues[0].paid, 55000);
  same(unmatched, []);
});

test('issue 16: deleting the payment un-pays the item', () => {
  const d = base();
  const e = d.entry({ type: 'out', day: '2026-12-10', fromWalletId: 'EVD', amount: 20000, forItemId: 'power' });
  d.edit(e, 1, { status: 'deleted' });
  same([d.last('power', '2026-12-31').paid, d.balance('EVD')], [0, 300000]);
});

test('issue 18: skip then bring back', () => {
  const d = base();
  d.change({ kind: 'skipped', itemId: 'power', from: '2026-12' });
  is(d.last('power', '2026-12-31').state, 'skipped');
  d.changes[0].status = 'undone';
  is(d.last('power', '2026-12-31').state, 'planned');
});

test('two phones skip the same month: one record', () => {
  const d = base();
  d.change({ kind: 'skipped', itemId: 'power', from: '2026-12' });
  d.change({ kind: 'skipped', itemId: 'power', from: '2026-12' });
  is(d.changes.length, 1);
});

test('issue 22: due date moved into the next month, payment stays with it', () => {
  const d = base();
  d.change({ kind: 'changed', itemId: 'power', from: '2026-12', due: '2027-01-03' });
  d.entry({ type: 'out', day: '2027-01-03', fromWalletId: 'EVD', amount: 20000, forItemId: 'power', forPeriods: ['2026-12'] });
  const { dues } = d.dues('power', '2027-01-31');
  same([dues[11].paid, dues[11].due, dues[12].paid], [20000, '2027-01-03', 0]);
});

test('new amount from June leaves the past alone', () => {
  const d = base();
  d.findItem('power').amounts.push({ from: '2026-06-01', amount: 25000 });
  const { dues } = d.dues('power', '2026-12-31');
  same([dues[4].plan, dues[5].plan], [20000, 25000]);
});

test('rent paid 3 months at once', () => {
  const d = base();
  d.entry({ type: 'out', day: '2026-10-10', fromWalletId: 'EVD', amount: 60000, forItemId: 'power', forPeriods: ['2026-10', '2026-11', '2026-12'] });
  same(d.dues('power', '2026-12-31').dues.slice(-3).map((x) => x.paid), [20000, 20000, 20000]);
});

test('part payments', () => {
  const d = base();
  for (const day of ['2026-12-10', '2026-12-20']) d.entry({ type: 'out', day, fromWalletId: 'EVD', amount: 8000, forItemId: 'power' });
  is(d.last('power', '2026-12-31').paid, 16000);
});

test('refund lowers spending, is not income', () => {
  const d = base();
  d.entry({ type: 'out', day: '2026-12-10', fromWalletId: 'EVD', amount: 20000, forItemId: 'power' });
  refused(() => d.entry({ type: 'in', day: '2026-12-12', toWalletId: 'EVD', amount: 5000, forItemId: 'power' }), /refund/);
  d.entry({ type: 'in', day: '2026-12-12', toWalletId: 'EVD', amount: 5000, forItemId: 'power', refund: true });
  same([d.month('2026-12').spending, d.month('2026-12').income, d.last('power', '2026-12-31').paid], [15000, 0, 15000]);
});

test('loan received, spent, repaid', () => {
  const d = base();
  withLoan(d);
  d.entry({ type: 'in', day: '2026-10-01', toWalletId: 'EVD', amount: 200000, sourceItemId: 'lin' });
  d.entry({ type: 'out', day: '2026-10-05', fromWalletId: 'EVD', amount: 20000, sourceItemId: 'lin', forItemId: 'power' });
  d.entry({ type: 'out', day: '2026-11-15', fromWalletId: 'EVD', amount: 50000, forItemId: 'rep', interest: 4000 });
  // 200 000 borrowed, 4 000 of interest charged and paid, 46 000 off the loan.
  same([d.left('Loan'), d.month('2026-10').income, d.month('2026-11').spending], [154000, 0, 4000]);
});

test('repayment made outside Dredda', () => {
  const d = base();
  withLoan(d);
  d.entry({ type: 'off_book', day: '2026-01-01', amount: 200000, sourceItemId: 'lin', reason: 'already_owed' });
  d.entry({ type: 'off_book', day: '2026-11-15', amount: 50000, forItemId: 'rep', reason: 'outside_dredda' });
  same([d.left('Loan'), d.balance('EVD'), d.last('rep', '2026-11-30').paid], [150000, 300000, 50000]);
});

test('lender pays the shop directly', () => {
  const d = base();
  withLoan(d);
  d.item('car', 'Bills', 'out', { plan: 900000, dueDate: '2026-10-01' });
  d.entry({ type: 'off_book', day: '2026-10-01', amount: 900000, sourceItemId: 'lin', forItemId: 'car' });
  same([d.left('Loan'), d.last('car', '2026-12-31').paid, d.balance('EVD'), d.month('2026-10').spending], [900000, 900000, 300000, 900000]);
});

test('money lent and paid back', () => {
  const d = base();
  withLoan(d, 'owed');
  d.entry({ type: 'out', day: '2026-10-01', fromWalletId: 'EVD', amount: 100000, forItemId: 'lin' });
  d.entry({ type: 'in', day: '2026-11-15', toWalletId: 'EVD', amount: 50000, sourceItemId: 'rep' });
  same([d.left('Loan'), d.month('2026-11').income, d.month('2026-10').spending], [50000, 0, 0]);
});

test('Akwa tontine: 168 due, 146 paid, 21 missed', () => {
  const d = base();
  d.basket('Akwa', 'investment');
  d.item('ak', 'Akwa', 'out', { plan: 5050, every: 'day', first: '2026-07-01' });
  d.change({ kind: 'before_dredda', itemId: 'ak', from: '2026-07-01', to: '2026-10-05' });
  d.change({ kind: 'missed', itemId: 'ak', from: '2026-08-10', to: '2026-08-23' });
  d.change({ kind: 'missed', itemId: 'ak', from: '2026-11-16', to: '2026-11-22' });
  const covered = ['02', '03', '04', '10', '11', '12'].map((x) => `2026-12-${x}`);
  for (let day = '2026-10-06'; day < '2026-12-15'; day = addDays(day, 1)) {
    if ((day >= '2026-11-16' && day <= '2026-11-22') || covered.includes(day)) continue;
    d.entry({ type: 'out', day, fromWalletId: 'MTN', amount: 5050, forItemId: 'ak' });
  }
  d.entry({ type: 'out', day: '2026-12-04', fromWalletId: 'MTN', amount: 15150, forItemId: 'ak', forPeriods: covered.slice(0, 3) });
  d.entry({ type: 'out', day: '2026-12-10', fromWalletId: 'MTN', amount: 15150, forItemId: 'ak', forPeriods: covered.slice(3) });
  const { dues, unmatched } = d.dues('ak', '2026-12-15');
  const paid = dues.filter((x) => x.state === 'before_dredda' || x.paid >= x.plan);
  same([dues.length, paid.length, dues.filter((x) => x.state === 'missed').length, unmatched], [168, 146, 21, []]);
});

test('issue 31: a weekday return keeps its own day', () => {
  const d = base();
  d.basket('Bike', 'investment');
  d.item('ret', 'Bike', 'in', { plan: 5050, every: 'weekday', first: '2026-12-21' });
  d.entry({ type: 'in', day: '2026-12-29', toWalletId: 'EVD', amount: 5050, sourceItemId: 'ret', sourcePeriods: ['2026-12-24'] });
  const { dues } = d.dues('ret', '2026-12-31');
  const paid = new Map(dues.map((x) => [x.period, x.paid]));
  same([dues.length, paid.get('2026-12-24'), paid.get('2026-12-21')], [9, 5050, 0]);
  assert.ok(dues.every((x) => weekdayOf(x.due!) <= 5));
});

test('one return covers several days', () => {
  const d = base();
  d.basket('Bike', 'investment');
  d.item('ret', 'Bike', 'in', { plan: 5050, every: 'weekday', first: '2026-12-21' });
  d.entry({ type: 'in', day: '2026-12-22', toWalletId: 'EVD', amount: 10100, sourceItemId: 'ret', sourcePeriods: ['2026-12-21', '2026-12-22'] });
  same(d.dues('ret', '2026-12-31').dues.slice(0, 3).map((x) => x.paid), [5050, 5050, 0]);
});

test('reinvest returns', () => {
  const d = base();
  d.basket('Farm', 'investment');
  d.item('cap', 'Farm', 'out');
  d.item('ret', 'Farm', 'in', { plan: 25000, every: 'month', first: '2026-07-01' });
  d.entry({ type: 'out', day: '2026-06-01', fromWalletId: 'EVD', amount: 200000, forItemId: 'cap' });
  d.entry({ type: 'in', day: '2026-07-01', toWalletId: 'EVD', amount: 25000, sourceItemId: 'ret' });
  d.entry({ type: 'out', day: '2026-07-02', fromWalletId: 'EVD', amount: 25000, sourceItemId: 'ret', forItemId: 'cap' });
  const f = investmentFigures(d.book, 'Farm');
  same([f.putIn, f.returned, d.source('ret').left, d.month('2026-06').spending, d.month('2026-07').income], [225000, 25000, 0, 0, 25000]);
});

test('issue 30: income turned into a return keeps its payments', () => {
  const d = base();
  d.item('bl', 'Pay', 'in', { plan: 5000, every: 'month', first: '2026-10-01' });
  d.entry({ type: 'in', day: '2026-11-01', toWalletId: 'EVD', amount: 5000, sourceItemId: 'bl' });
  d.basket('Bike', 'investment');
  d.findItem('bl').basketId = 'Bike';
  is(investmentFigures(d.book, 'Bike').returned, 5000);
});

test('balance check gap, later explained', () => {
  const d = base();
  const gap = d.entry({ type: 'adjustment', day: '2026-12-15', fromWalletId: 'MTN', amount: 10000, checkId: 'c1', reason: 'unexplained' });
  same([d.balance('MTN'), d.month('2026-12').spending], [90000, 0]);
  d.entry({ type: 'out', day: '2026-12-13', fromWalletId: 'MTN', amount: 7000, explainsIds: [gap] });
  d.explain(gap, 7000);
  same([d.balance('MTN'), d.month('2026-12').spending], [90000, 7000]);
});

test('same entry sent twice by a bad connection', () => {
  const d = base();
  for (let i = 0; i < 2; i += 1) d.entry({ id: 'x1', type: 'out', day: '2026-12-01', fromWalletId: 'EVD', amount: 1000 });
  is(d.balance('EVD'), 299000);
});

test('two phones edit one entry', () => {
  const d = base();
  const e = d.entry({ type: 'out', day: '2026-12-01', fromWalletId: 'EVD', amount: 1000 });
  d.edit(e, 1, { amount: 2000 });
  refused(() => d.edit(e, 1, { amount: 3000 }), /Someone else changed this/);
  same([d.balance('EVD'), d.history.length], [298000, 1]);
});

test('schedule changed after payments: unmatched payment is seen', () => {
  const d = base();
  d.item('gym', 'Bills', 'out', { plan: 1000, every: 'week', first: '2026-12-07' });
  const e = d.entry({ type: 'out', day: '2026-12-07', fromWalletId: 'EVD', amount: 1000, forItemId: 'gym' });
  d.findItem('gym').repeat![0].from = '2026-12-09';
  same(d.dues('gym', '2026-12-31').unmatched, [{ entryId: e, period: '2026-12-07', amount: 1000 }]);
});

test('late entry in a closed month', () => {
  const d = base();
  d.months.push({ id: '2026-11', status: 'closed', wallets: null, baskets: null, snoozed: [], reviewedAt: null, closedAt: null });
  refused(() => d.entry({ type: 'out', day: '2026-11-30', fromWalletId: 'EVD', amount: 1000 }), /closed/);
});

test('goal spent with a fee', () => {
  const d = base();
  d.entry({ type: 'transfer', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'SAV', amount: 50000, forItemId: 'roof' });
  d.entry({ type: 'transfer', day: '2026-12-02', fromWalletId: 'SAV', toWalletId: 'EVD', amount: 49500, fee: 500, sourceItemId: 'roof' });
  same([d.held('Roof'), d.balance('SAV')], [0, 0]);
});

test('weekly payment made a day late, no period named', () => {
  const d = base();
  d.item('gym', 'Bills', 'out', { plan: 1000, every: 'week', first: '2026-12-07' });
  d.entry({ type: 'out', day: '2026-12-08', fromWalletId: 'EVD', amount: 1000, forItemId: 'gym' });
  is(d.dues('gym', '2026-12-31').dues[0].paid, 1000);
});

test('paid twice a month', () => {
  const d = base();
  d.item('wage', 'Pay', 'in', { plan: 90000, every: 'twice_a_month', first: '2026-12-15' });
  for (const day of ['2026-12-15', '2026-12-29']) d.entry({ type: 'in', day, toWalletId: 'EVD', amount: 90000, sourceItemId: 'wage' });
  same(d.dues('wage', '2026-12-31').dues.map((x) => x.paid), [90000, 90000]);
});

test('extra payment with nothing open', () => {
  const d = base();
  d.item('gym', 'Bills', 'out', { plan: 1000, every: 'week', first: '2026-12-07' });
  for (let i = 0; i < 2; i += 1) d.entry({ type: 'out', day: '2026-12-07', fromWalletId: 'EVD', amount: 1000, forItemId: 'gym' });
  const { dues, unmatched } = d.dues('gym', '2026-12-08');
  same([dues[0].paid, unmatched], [2000, []]);
});

test('one receipt, two baskets', () => {
  const d = base();
  d.item('gift', 'Bills', 'out', { plan: 5000, dueDate: '2026-12-20' });
  d.entry({ type: 'out', day: '2026-12-20', fromWalletId: 'EVD', amount: 20000, forItemId: 'power', groupId: 'g1' });
  d.entry({ type: 'out', day: '2026-12-20', fromWalletId: 'EVD', amount: 5000, forItemId: 'gift', groupId: 'g1' });
  is(d.month('2026-12').spending, 25000);
});

test('expense part from salary, part from savings', () => {
  const d = base();
  d.entry({ type: 'set_aside', day: '2026-12-01', fromWalletId: 'EVD', toWalletId: 'EVD', amount: 10000, forItemId: 'roof' });
  d.entry({ type: 'out', day: '2026-12-20', fromWalletId: 'EVD', amount: 12000, sourceItemId: 'salary', forItemId: 'power', groupId: 'g' });
  d.entry({ type: 'out', day: '2026-12-20', fromWalletId: 'EVD', amount: 8000, sourceItemId: 'roof', forItemId: 'power', groupId: 'g' });
  same([d.held('Roof'), d.last('power', '2026-12-31').paid], [2000, 20000]);
});

test('loan used to repay another loan', () => {
  const d = base();
  withLoan(d);
  d.basket('L2', 'debt');
  d.item('l2in', 'L2', 'in');
  d.entry({ type: 'in', day: '2026-10-01', toWalletId: 'EVD', amount: 200000, sourceItemId: 'lin' });
  d.entry({ type: 'in', day: '2026-11-01', toWalletId: 'EVD', amount: 150000, sourceItemId: 'l2in' });
  d.entry({ type: 'out', day: '2026-11-15', fromWalletId: 'EVD', amount: 150000, sourceItemId: 'l2in', forItemId: 'rep' });
  same([d.left('Loan'), d.left('L2'), d.month('2026-11').spending, d.month('2026-11').income], [50000, 150000, 0, 0]);
});

test('forgiven debt', () => {
  const d = base();
  withLoan(d);
  d.entry({ type: 'off_book', day: '2026-01-01', amount: 200000, sourceItemId: 'lin', reason: 'already_owed' });
  d.entry({ type: 'off_book', day: '2026-12-01', amount: 200000, forItemId: 'rep', reason: 'written_off' });
  same([d.left('Loan'), d.month('2026-12').spending, d.last('rep', '2026-12-31').paid], [0, 0, 0]);
});
