// Moving the old database into the ledger: each rule of the kit's section 8,
// and the proof that nothing changed that was not meant to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Timestamp } from 'firebase/firestore';
import { bookOf, debtFigures, duesOf, investmentFigures, monthFigures, refusal, unexplainedIn } from '../src/core/ledger';
import { convert, oldRecords, prove, settle, type MoveAnswers } from '../src/core/ledger/move';
import { everyOf } from '../src/core/ledger/move/schedule';
import { decodeRows, readTransferPackage } from '../src/entities/Money/model/dredaTransfer';
import { at, NOW, start } from './fixtures/oldRecordsKit';

const same: typeof assert.deepEqual = assert.deepEqual;
const is: typeof assert.equal = assert.equal;
type Went = ReturnType<ReturnType<typeof start>['go']>;
const proves = (r: Went) => same(r.proof.failures, []);
const settled = (d: ReturnType<typeof start>, a: MoveAnswers = {}) => settle(oldRecords(d.docs), a, { ledgerId: 'l', uid: 'ama', name: 'Ama', now: NOW, batchId: 'b' }, NOW.toDate());
const bookFrom = (r: Went) => bookOf(r.ledger);

test('a plain month: wallets, bills, salary and a move with a fee', () => {
  const d = start()
    .basket('Bills', 'Expense')
    .item('Bills/power', 20000, '2026-10-10')
    .basket('Pay', 'Income')
    .item('Pay/salary', 400000, '2026-10-25', { itemKind: null, incomeMode: 'lump_sum' })
    .tx('p1', 'out', '2026-10-11', 20000, { item: 'Bills/power', fundingLineId: 'salary', fundingSource: 'user' })
    .tx('s1', 'in', '2026-10-25', 400000, { item: 'Pay/salary' })
    .transfer('m1', 'cash', 'momo', '2026-10-26', 50000, { charges: 500 });
  const r = d.go();
  proves(r);
  same(r.questions, []);
  const e = r.entry('p1')!;
  same([e.type, e.forItemId, e.forPeriods, e.sourceItemId, e.sourceHow, e.fromWalletId], ['out', 'power', ['2026-10'], 'salary', 'chosen', 'cash']);
  same([r.entry('s1')!.sourcePeriods, r.entry('m1')!.fee, r.wallet('momo')!.balance], [['2026-10'], 500, 150000]);
  same([r.ledger.ledger.name, r.ledger.ledger.status, r.ledger.ledger.batchId, r.item('power')!.repeat], ["Ama's money", 'moving', 'b', [{ from: '2026-10-10', every: 'month', days: [10], until: null }]]);
});

test('salary of 24 December counts in January, as it does today', () => {
  const r = start().basket('Pay', 'Income').item('Pay/salary', 400000, '2026-12-25', { itemKind: null }).tx('s', 'in', '2026-12-24', 400000, { item: 'Pay/salary', forMonth: '2027-01' }).go();
  proves(r);
  same([r.entry('s')!.month, r.entry('s')!.sourcePeriods], ['2027-01', ['2027-01']]);
});

test('what was different in one month: skipped, changed, moved, closed, and from a month on', () => {
  const d = start()
    .basket('Bills', 'Expense', { closedMonths: { '2026-12': { at: null, note: 'Done' } } })
    .item('Bills/rent', 100000, '2026-09-05', {
      excludedMonths: ['2026-10'],
      monthOverrides: { '2026-11': { amount: 90000, dueDate: at('2026-11-20') } },
      scheduleOverrides: { '2026-12': at('2026-12-28') },
      changesFrom: { '2026-12': { amount: 120000, dueDay: 7 }, '2027-02': { itemKind: 'allowance' } },
      closedFor: { '2026-09': { closedAt: at('2026-09-30'), leftover: 0 } },
    });
  const r = d.go();
  proves(r);
  const { dues } = duesOf(bookFrom(r), r.item('rent')!, '2027-01-31');
  same(dues.map((x) => [x.period, x.due, x.plan, x.state]), [
    ['2026-09', '2026-09-05', 100000, 'closed'],
    ['2026-10', '2026-10-05', 100000, 'skipped'],
    ['2026-11', '2026-11-20', 90000, 'planned'],
    ['2026-12', '2026-12-28', 120000, 'closed'],
    ['2027-01', '2027-01-07', 120000, 'planned'],
  ]);
  same(r.item('rent')!.behaviour.map((b) => b.is), ['at_once', 'bit_by_bit']);
});

test('a month planned on its own, outside the line\'s months', () => {
  const r = start().basket('Bills', 'Expense').item('Bills/tax', 90000, '2026-09-15', { recurrence: { frequency: 'Quarterly', interval: 1 }, monthOverrides: { '2026-11': { amount: 30000, dueDate: at('2026-11-10') } } }).go();
  proves(r);
  same(duesOf(bookFrom(r), r.item('tax')!, '2026-12-31').dues.map((x) => [x.period, x.plan]), [['2026-09', 90000], ['2026-11', 30000], ['2026-12', 90000]]);
});

test('a line that starts later, one that stops, and one in a basket that ends', () => {
  const d = start()
    .basket('Bills', 'Expense')
    .item('Bills/late', 10, '2026-09-31'.replace('31', '30'), { activeFrom: '2026-11' })
    .item('Bills/gone', 10, '2026-09-10', { retiredAfter: '2026-10' })
    .basket('Course', 'Expense', { deadline: at('2026-11-15') })
    .item('Course/fee', 10, '2026-09-20');
  const r = d.go();
  proves(r);
  const months = (id: string) => duesOf(bookFrom(r), r.item(id)!, '2026-12-31').dues.map((x) => x.period);
  same([months('late'), months('gone'), months('fee')], [['2026-11', '2026-12'], ['2026-09', '2026-10'], ['2026-09', '2026-10', '2026-11']]);
});

test('an archived basket plans nothing after its last payment', () => {
  const r = start().basket('Old', 'Expense', { archived: true }).item('Old/rent', 100, '2026-09-05').tx('a', 'out', '2026-10-05', 100, { item: 'Old/rent' }).go();
  proves(r);
  same(duesOf(bookFrom(r), r.item('rent')!, '2027-03-31').dues.map((x) => x.period), ['2026-09', '2026-10']);
  is(r.basket('Old')!.visibility, 'archived');
});

test('a one-time line takes its payments whenever made, and is closed when finished for less', () => {
  const d = start().basket('Trip', 'Expense', { cadence: 'Once' }).item('Trip/tv', 50000, '2027-03-31').item('Trip/taxi', 25000, '2026-10-10', { completed: true }).tx('tv1', 'out', '2026-12-22', 55000, { item: 'Trip/tv' }).tx('t1', 'out', '2026-10-09', 10000, { item: 'Trip/taxi' });
  const r = d.go();
  proves(r);
  is(duesOf(bookFrom(r), r.item('tv')!, '2026-12-31').dues[0].paid, 55000);
  is(duesOf(bookFrom(r), r.item('taxi')!, '2026-12-31').dues[0].state, 'closed');
  same(r.proof.late, []);
});

test('the kind of a line: as it was, from its payments, from its name, and the person has the last word', () => {
  const d = start().basket('Bills', 'Expense').item('Bills/bus', 20000, '2026-10-01').item('Bills/food', 50000, '2026-10-01', { itemKind: 'allowance' }).item('Bills/Emergencies', 30000, '2026-10-01', { itemKind: 'allowance' }).item('Bills/net', 15000, '2026-10-01');
  for (const n of [5, 12, 19]) d.tx(`b${n}`, 'out', `2026-10-${String(n).padStart(2, '0')}`, 1000, { item: 'Bills/bus' });
  const kinds = (r: Went) => r.report.kinds.map((k) => [k.name, k.now, k.differs]);
  same(kinds(d.go()), [['bus', 'Spent bit by bit', true], ['food', 'Spent bit by bit', false], ['Emergencies', 'Only if needed', true], ['net', 'Paid at once', false]]);
  same(kinds(d.go({ behaviour: { bus: 'at_once', food: 'at_once' } })).slice(0, 2), [['bus', 'Paid at once', false], ['food', 'Paid at once', true]]);
  assert.ok(d.go().proof.late.every((l) => !/bus|food/.test(l.name)));
});

test('an income kept twice is one line, and one kept outside baskets gets a basket', () => {
  const line = { kind: 'salary', mode: 'lump_sum', amount: 410000, cadence: 'Monthly', expectedOn: at('2026-10-25'), walletId: 'cash', currency: 'XAF', archived: false, createdAt: at('2026-09-01') };
  const d = start()
    .basket('Pay', 'Income')
    .item('Pay/salary', 400000, '2026-10-25', { itemKind: null })
    .add('incomeLines/salary', { ...line, name: 'salary' })
    .add('incomeLines/tips', { ...line, name: 'tips', kind: 'other', amount: 5000 })
    .tx('t', 'in', '2026-11-25', 4000, { incomeLineId: 'tips' });
  const r = d.go();
  proves(r);
  same([r.item('salary')!.incomeKind, r.item('tips')!.basketId, r.basket('other-income')!.name, r.entry('t')!.sourceItemId], ['salary', 'other-income', 'Other income', 'tips']);
  same(r.asked, ['income_twice']);
});

test('a loan: joined by name and amount, part kept by the lender, repaid, and the planned repayments', () => {
  const d = start()
    .debt('Paul', 200000, 150000, { paymentPlan: { type: 'none', scheduled: [{ id: 's1', amount: 50000, amountMode: 'set', date: at('2026-11-15'), itemId: 'debt_Paul_s1', repaymentId: 'r1', paidFrom: null, note: '' }, { id: 's2', amount: null, amountMode: 'everything', date: at('2027-02-15'), itemId: 'debt_Paul_s2', repaymentId: null, paidFrom: { kind: 'account', accountId: 'cash' }, note: '' }] } })
    .tx('in', 'in', '2026-10-01', 200000, { description: 'Loan received: Paul', incomeSubtype: 'debt_financing' })
    .tx('out', 'out', '2026-11-15', 50000, { linkedDebtId: 'Paul', isDebtRepayment: true, description: 'Repayment: Paul' })
    .add('debts/Paul/repayments/r1', { amount: 50000, date: at('2026-11-15'), method: 'planned', notes: 'By phone', transactionId: 'out' })
    .basket('debt-repayments', 'Expense', { managed: 'debt_repayments' })
    .item('debt-repayments/debt_Paul_s1', 50000, '2026-11-15', { debtId: 'Paul', payments: [{ id: 'out', amount: 50000 }], completed: true })
    .item('debt-repayments/stale', 70000, '2026-12-15', { debtId: 'Paul' })
    .debt('Bank', 100000, 100000)
    .tx('bank', 'in', '2026-10-02', 99000, { linkedDebtId: 'Bank', incomeSubtype: 'debt_financing' })
    .debt('Old', 30000, 30000);
  const r = d.go();
  proves(r);
  same(r.questions, []);
  const book = bookFrom(r);
  same(['Paul', 'Bank', 'Old'].map((id) => debtFigures(book, id, '2026-12-31').left), [150000, 100000, 30000]);
  same([r.entry('start:Bank')!.reason, r.entry('start:Bank')!.amount, r.entry('start:Old')!.reason], ['kept_by_lender', 1000, 'already_owed']);
  same([r.entry('out')!.forItemId, r.entry('out')!.description, r.entry('r1')], ['debt_Paul_s1', 'Repayment: Paul. By phone', undefined]);
  same([r.item('debt_Paul_s2')!.dueDate, r.item('debt_Paul_s2')!.amounts[0].amount, r.item('stale')], ['2027-02-15', 150000, undefined]);
  same([monthFigures(book, '2026-10').income, monthFigures(book, '2026-11').spending], [0, 0]);
});

test('a repeating plan ends when the debt does, and its last payment is what is left', () => {
  const r = start().debt('Car', 250000, 250000, { paymentPlan: { type: 'recurring', recurring: { amount: 100000, interval: 'monthly', nextPaymentDate: at('2027-01-28'), isActive: true, paidFrom: { kind: 'account', accountId: 'cash' } } } }).go();
  proves(r);
  same(duesOf(bookFrom(r), r.item('Car:plan')!, '2028-12-31').dues.map((x) => [x.due, x.plan]), [['2027-01-28', 100000], ['2027-02-28', 100000], ['2027-03-28', 50000]]);
});

test('a loan whose amounts differ, and borrowed money with no debt, must be answered', () => {
  const d = start()
    .debt('Manu', 350000, 350000)
    .tx('m', 'in', '2026-10-01', 370000, { description: 'Loan received: Manu', incomeSubtype: 'debt_financing' })
    .tx('x', 'in', '2026-10-02', 80000, { description: 'Loan received: School', incomeSubtype: 'debt_financing' })
    .tx('y', 'out', '2026-11-02', 85000, { description: 'Repayment: School' });
  same(d.go().questions.map((q) => [q.kind, q.needed]), [['loan_amount', true], ['borrowed_no_debt', true], ['deleted_debt', false]]);
  const r = d.go({ joinLoans: [{ debtId: 'Manu', entryIds: ['m'], borrowed: 370000, writtenOff: 20000 }], rebuildDebts: [{ newId: 'school', name: 'School', direction: 'owe', moneyInEntryIds: ['x'], repaymentEntryIds: ['y'], interest: 5000 }] });
  proves(r);
  same(r.questions, []);
  const book = bookFrom(r);
  same([debtFigures(book, 'Manu', '2026-12-31').left, debtFigures(book, 'school', '2026-12-31').left, r.basket('school')!.status, monthFigures(book, '2026-11').spending], [350000, 0, 'closed', 5000]);
});

test('more repaid than borrowed is interest, unless the person says not', () => {
  const d = start().debt('Yem', 20000, 0).tx('i', 'in', '2026-10-01', 20000, { linkedDebtId: 'Yem', incomeSubtype: 'debt_financing' }).tx('o', 'out', '2026-11-01', 20300, { linkedDebtId: 'Yem', isDebtRepayment: true });
  const r = d.go();
  proves(r);
  same([r.entry('o')!.interest, r.asked], [300, ['extra_repaid']]);
  is(debtFigures(bookFrom(d.go({ extraRepaid: { Yem: 'mistake' } })), 'Yem', '2026-12-31').left, -300);
  const fee = d.go({ extraRepaid: { Yem: 'charges' } });
  proves(fee);
  same([fee.entry('o')!.amount, fee.entry('o')!.fee, fee.entry('o')!.interest, fee.wallet('cash')!.balance, fee.asked], [20000, 300, null, r.wallet('cash')!.balance, []]);
  same([debtFigures(bookFrom(fee), 'Yem', '2026-12-31').left, monthFigures(bookFrom(fee), '2026-11').spending], [0, 300]);
});

test('money lent as an expense becomes money owed to you: paid back, and cancelled', () => {
  const d = start().basket('Me', 'Expense').item('Me/pocket', 30000, '2026-10-01').tx('k', 'out', '2026-11-01', 20000, { item: 'Me/pocket', description: 'Loan to Kofi', accountId: 'momo' }).tx('e', 'out', '2026-11-02', 30000, { description: 'Lent to Esi' });
  d.check('c', '2026-12-30', { momo: 15000 });
  same(d.go().asked, ['money_lent', 'money_lent']);
  const r = d.go({ moneyLent: [{ newId: 'kofi', name: 'Kofi', lentEntryIds: ['k'], paidBack: { amount: 20000, day: '2026-12-27', walletId: 'momo' } }, { newId: 'esi', name: 'Esi', lentEntryIds: ['e'], cancelled: 30000 }] });
  proves(r);
  const book = bookFrom(r);
  same([debtFigures(book, 'kofi', '2026-12-31').left, debtFigures(book, 'esi', '2026-12-31').left, monthFigures(book, '2026-11').spending, monthFigures(book, '2026-12').income], [0, 0, 0, 0]);
  // 15 000 extra was found. Kofi's 20 000 explains it, and 5 000 is missing instead.
  same([...unexplainedIn(book)], [['momo', -5000]]);
  assert.match(r.proof.compared.find((c) => c.key === 'line:pocket')!.reason!, /Kofi/);
});

test('balance checks: each wallet keeps its own missing money, and what explains it lowers it', () => {
  const d = start();
  // An early check, from before each wallet's part was kept.
  d.check('c0', '2026-09-10', { cash: -7000 }, false);
  d.get('accounts/unjustified').unaccountedClears = [{ at: at('2026-10-14'), amount: 7000 }];
  d.move('unjustified', -7000);
  d.check('c1', '2026-11-12', { cash: -50000, momo: 400 });
  d.tx('school', 'out', '2026-11-03', 30000, { accountId: 'unjustified' });
  d.transfer('back', 'unjustified', 'cash', '2026-11-05', 5000).tx('found', 'out', '2026-11-05', 5000, { pairedTransferId: 'back', isUnjustifiedAdjustment: true });
  same(d.go().questions.map((q) => [q.kind, q.needed]), [['wallet_unknown', true]]);
  const r = d.go({ walletOf: { school: 'cash' } });
  proves(r);
  same([r.entry('gap:early:cash')!.reason, r.entry('gap:early:cash')!.amount, r.entry('gap:c1:cash')!.amount, r.entry('gap:c1:cash')!.checkId], ['accepted', 7000, 15000, 'c1']);
  same([r.entry('school')!.explainsIds, r.entry('found')!.explainsIds, r.entry('back')], [['gap:c1:cash'], ['gap:c1:cash'], undefined]);
  same([...unexplainedIn(bookFrom(r))], [['cash', -15000], ['momo', 400]]);
  is(d.go({ walletOf: { school: 'cash' }, acceptCleared: false }).entry('gap:early:cash')!.reason, 'unexplained');
});

test('a gap explained in full is kept in the history only', () => {
  const d = start();
  d.check('c1', '2026-11-12', { cash: -5000 });
  d.transfer('back', 'unjustified', 'cash', '2026-11-05', 5000).tx('found', 'out', '2026-11-05', 5000, { pairedTransferId: 'back' });
  const r = d.go();
  proves(r);
  same([r.entry('gap:c1:cash')!.status, unexplainedIn(bookFrom(r)).size, r.ledger.history.some((h) => h.recordId === 'entries/gap:c1:cash')], ['deleted', 0, true]);
});

const plan = { mode: 'fixed', value: 5000, every: 'weekday', first: at('2026-12-14'), from: at('2026-12-14'), walletId: 'cash' };

test('an investment inside an investment basket: returns, days covered, missed, and before Dredda', () => {
  const d = start()
    .basket('Bikes', 'Expense', { investment: true, cadence: 'Once' })
    .item('Bikes/one', 300000, '2026-12-10', { investmentId: 'bike' })
    .item('Bikes/two', 300000, '2027-02-10')
    .add('investments/bike', { name: 'Bike', runBy: 'Joe', notes: '', currency: 'XAF', startDate: at('2026-12-10'), endDate: null, capitalBackOn: null, opening: null, closed: null, plan, missed: ['2026-12-18'], settled: [{ due: '2026-12-14', amount: 5000 }, { due: '2026-12-15', amount: 0 }] })
    .tx('buy', 'out', '2026-12-10', 300000, { linkedInvestmentId: 'bike', investmentPart: 'put_in', item: 'Bikes/one' })
    .tx('r1', 'in', '2026-12-16', 10000, { linkedInvestmentId: 'bike', investmentPart: 'return', investmentDue: '2026-12-16' })
    .tx('r2', 'in', '2026-12-21', 10000, { linkedInvestmentId: 'bike', investmentPart: 'return', investmentDue: '2026-12-21' });
  const r = d.go();
  proves(r);
  same([r.basket('bike')!.insideId, r.basket('Bikes')!.type, r.item('one')!.basketId, r.item('two')!.basketId], ['Bikes', 'investment', 'bike', 'Bikes']);
  same([r.entry('r1')!.sourcePeriods, r.asked], [['2026-12-15', '2026-12-16'], ['extra_return']]);
  const book = bookFrom(r);
  const f = investmentFigures(book, 'bike');
  same([f.putIn, f.returned, monthFigures(book, '2026-12').spending, monthFigures(book, '2026-12').income], [300000, 25000, 0, 20000]);
  const dues = duesOf(book, r.item('bike:in')!, '2026-12-22').dues;
  same(dues.map((x) => [x.period!.slice(8), x.state === 'planned' ? x.paid : x.state]), [['14', 5000], ['15', 5000], ['16', 5000], ['17', 0], ['18', 'missed'], ['21', 10000], ['22', 0]]);
  // Told which day the second large one was for.
  const told = d.go({ periodsOf: { r2: ['2026-12-17', '2026-12-21'] } });
  same([told.asked, duesOf(bookFrom(told), told.item('bike:in')!, '2026-12-22').dues[3].paid], [[], 5000]);
  // And when it was for a day already counted, that day is counted once.
  const once = d.go({ periodsOf: { r2: ['2026-12-14', '2026-12-21'] } });
  proves(once);
  same([investmentFigures(bookFrom(once), 'bike').returned, once.entry('had:bike:2026-12-14')], [20000, undefined]);
});

test('an income line that is really an investment\'s returns, with days that never came', () => {
  const d = start()
    .add('investments/bike', { name: 'Bike', runBy: '', notes: '', currency: 'XAF', startDate: at('2026-12-10'), endDate: null, capitalBackOn: null, opening: { putIn: 300000, returned: 0, walletId: null }, closed: null, plan, missed: [], settled: [] })
    .add('incomeLines/rides', { name: 'Rides', kind: 'other', mode: 'trickle', amount: 100000, cadence: 'Monthly', expectedOn: at('2026-12-01'), walletId: 'cash', currency: 'XAF', archived: true, createdAt: at('2026-09-01') })
    .tx('r1', 'in', '2026-12-14', 5000, { linkedInvestmentId: 'bike', investmentPart: 'return', investmentDue: '2026-12-14', incomeLineId: 'rides' });
  const r = d.go({ returnsLine: [{ lineId: 'rides', investmentId: 'bike' }], missedReturns: { bike: ['2026-12-15', '2026-12-16'] } });
  proves(r);
  same([r.entry('r1')!.sourceItemId, r.item('rides')!.basketId, r.entry('start:bike')!.reason], ['rides', 'bike', 'before_dredda']);
  assert.match(r.proof.compared.find((c) => c.key === 'open:bike')!.reason!, /2 of them were never paid/);
});

test('savings: a share of a wallet, an amount in one, money kept in a wallet, and a basket with no line', () => {
  const d = start()
    .basket('Rainy', 'Savings', { savingsPlan: { start: { walletId: 'momo', mode: 'all', value: 0 }, growth: 'whenever', floor: 1000 } })
    .basket('Roof', 'Savings', { savingsPlan: { start: { walletId: 'cash', mode: 'amount', value: 40000 }, growth: 'by_date', floor: null }, targetAmount: 500000, deadline: at('2027-06-30') });
  d.get('accounts/cash').lockedAmount = 60000;
  const r = d.go();
  proves(r);
  same([r.basket('Rainy')!.savings, r.basket('Roof')!.target, r.item('line:Rainy')!.direction], [{ how: 'whenever', floor: 1000, share: { walletId: 'momo', percent: 100 } }, { amount: 500000, by: '2027-06-30' }, 'hold']);
  same([r.entry('saved:Roof')!.amount, r.entry('locked:cash')!.amount, r.wallet('cash')!.balance], [40000, 20000, 500000]);
});

test('a deleted line with payments, an excluded entry, an exchange and a dollar wallet', () => {
  const d = start()
    .wallet('usd', 0, { currency: 'USD' })
    .basket('Bills', 'Expense')
    .item('Bills/gone', 1000, '2026-10-10', { visibility: 'deleted' })
    .tx('g', 'out', '2026-10-10', 1000, { item: 'Bills/gone' })
    .tx('x', 'out', '2026-10-11', 9999, { excluded: true, excludedReason: 'Record only', excludedAt: at('2026-10-12') })
    .transfer('swap', 'cash', 'usd', '2026-10-12', 61000, { toAmount: 100, toCurrency: 'USD', rateSource: 'exchange', exchangeId: 'ex' })
    .add('exchanges/ex', { transferId: 'swap', toAmount: 100 });
  const r = d.go();
  proves(r);
  same(r.questions, []);
  same([r.item('gone')!.visibility, r.entry('x')!.status, r.entry('swap')!.toAmount, r.entry('swap')!.rateSource, r.wallet('usd')!.balance], ['deleted', 'deleted', 100, 'own', 100]);
});

test('plans moved, one undone, one from money not planned yet, and one the person takes back', () => {
  const d = start().basket('Bills', 'Expense').item('Bills/food', 50000, '2026-10-01').item('Bills/net', 15000, '2026-10-01');
  const end = (itemId: string) => ({ kind: 'item', bucketId: 'Bills', itemId, month: '2026-12' });
  const a = { month: '2026-12', months: ['2026-12'], currency: 'XAF', reason: 'reallocate_leftover', transferId: null, note: '', createdBy: 'ama' };
  d.add('allocations/a1', { ...a, from: end('food'), to: end('net'), amount: 5000 }).add('allocations/a2', { ...a, from: { kind: 'pool' }, to: end('net'), amount: 7000 }).add('allocations/a3', { ...a, from: end('food'), to: end('net'), amount: 100, revertedAt: at('2026-12-02') });
  const plans = (r: Went) => ['food', 'net'].map((id) => duesOf(bookFrom(r), r.item(id)!, '2026-12-31').dues.at(-1)!.plan);
  const r = d.go();
  proves(r);
  same(plans(r), [45000, 27000]);
  const back = d.go({ undoMoves: ['a2'] });
  proves(back);
  same(plans(back), [45000, 20000]);
});

test('sources: an entry and a line paid from a salary or a loan', () => {
  const d = start()
    .debt('Loan', 100000, 100000)
    .tx('l', 'in', '2026-10-01', 100000, { linkedDebtId: 'Loan', incomeSubtype: 'debt_financing' })
    .basket('Pay', 'Income')
    .item('Pay/salary', 400000, '2026-10-25', { itemKind: null })
    .basket('Bills', 'Expense')
    .item('Bills/fees', 60000, '2026-10-10', { funding: [{ lineId: 'salary', amount: null }], changesFrom: { '2026-12': { funding: [{ debtId: 'Loan', amount: null }] } }, fundingOverrides: { '2026-11': [] } })
    .tx('f', 'out', '2026-10-10', 60000, { item: 'Bills/fees', fundingLineId: 'debt:Loan' });
  const r = d.go();
  proves(r);
  same(r.entry('f')!.sourceItemId, 'Loan:in');
  same(duesOf(bookFrom(r), r.item('fees')!, '2026-12-31').dues.map((x) => x.paidBy.map((p) => p.itemId)), [['salary'], [], ['Loan:in']]);
});

test('quick entries, checks and small records come across', () => {
  const d = start()
    .add('transactionTemplates/bus', { name: 'Bus', type: 'expense', categoryId: 'c', description: '', amount: 500, accountId: 'cash', toAccountId: null, charges: null, savingsMode: null })
    .add('categories/c', { name: 'Transport', transactionType: 'Expense', archived: false })
    .add('budgetMonths/2026-10', { setupAt: at('2026-10-01'), reviewedAt: at('2026-10-31') })
    .add('rateHistory/2026-12-22', { rates: { USD: 613 }, source: 'market' })
    .add('exchangeRates/USD', { rateToBase: 605, notes: '', updatedAt: at('2026-12-30') })
    .add('auditReports/r', {});
  const r = d.go();
  proves(r);
  same([r.item('bus')!.isTemplate, r.basket('quick-entries')!.visibility, r.ledger.months[0].id, r.ledger.rates.map((x) => x.id), r.report.left], [true, 'archived', '2026-10', ['2026-12-22', '2026-12-30'], { auditReports: 1 }]);
});

test('a link to something gone is asked about, never dropped', () => {
  const r = start().tx('a', 'out', '2026-10-10', 1000, { bucketItem: { bucketId: 'x', itemId: 'y', month: '2026-10' } }).go();
  same([r.asked, r.entry('a')!.forItemId], [['no_place'], null]);
});

test('the same records give the same ledger, and a broken ledger fails the proof', () => {
  const d = start().basket('Bills', 'Expense').item('Bills/power', 20000, '2026-10-10').tx('p', 'out', '2026-10-11', 20000, { item: 'Bills/power' });
  is(JSON.stringify(d.go().ledger), JSON.stringify(d.go().ledger));
  const old = oldRecords(d.docs);
  const moved = convert(old, {}, { ledgerId: 'l', uid: 'ama', name: 'Ama', now: NOW, batchId: 'b' });
  moved.ledger.entries.find((e) => e.id === 'p')!.amount = 19000;
  const groups = new Set(prove(old, moved, NOW.toDate()).failures.map((f) => f.group));
  same([...groups].sort(), ['Each month, as recorded', 'Paid on each line', 'Paid on each line, month by month', 'Wallet balances']);
  moved.ledger.entries = moved.ledger.entries.filter((e) => e.id !== 'p');
  assert.ok(prove(old, moved, NOW.toDate()).failures.some((f) => f.group === 'Records kept'));
});

test('how often, in the ledger\'s words', () => {
  const on = (rule: string, day = '2026-12-14') => everyOf('Monthly', 1, rule, day);
  same(on('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'), { every: 'weekday', days: [] });
  same(on('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO'), { every: 'two_weeks', days: [] });
  same(on('FREQ=MONTHLY;BYMONTHDAY=15,-1'), { every: 'twice_a_month', days: [15, 31] });
  same(on('FREQ=MONTHLY;INTERVAL=3'), { every: 'quarter', days: [14] });
  same([on('FREQ=MONTHLY;BYDAY=2TU'), on('FREQ=WEEKLY;BYDAY=MO,WE'), everyOf('Monthly', 2, null, '2026-12-14')], [null, null, null]);
  const r = start().basket('B', 'Expense').item('B/odd', 10, '2026-12-08', { recurrence: { frequency: 'Monthly', interval: 1, rule: 'FREQ=MONTHLY;BYDAY=2TU' } }).go();
  same(r.asked, ['no_place']);
});

test('the golden package from Dreda converts, and every difference is explained', async () => {
  const read = await readTransferPackage(new Uint8Array(readFileSync('test/fixtures/dreda-transfer-v1/dreda-transfer-2026-12-21.zip')));
  assert.ok(read.ok);
  const old = oldRecords(decodeRows(read.pkg.rows, { timestamp: (s, n) => new Timestamp(s, n), reference: (p) => p }));
  const now = Timestamp.fromDate(new Date(read.pkg.manifest.exportedAt));
  const moved = convert(old, {}, { ledgerId: 'l', uid: 'ama', name: 'Ama', now, batchId: 'b' });
  const proof = prove(old, moved, now.toDate());
  same(proof.failures.map((f) => `${f.group}: ${f.label} ${f.today} / ${f.ledger}`), []);
  // It sends francs to a dollar card with one amount only.
  same(moved.questions.filter((q) => q.needed).map((q) => q.ids), [['tr-usd']]);
});

test('an edit keeps its link to a line deleted since, and a new entry cannot make one', () => {
  const r = start().basket('B', 'Expense').item('B/gone', 1000, '2026-10-10', { visibility: 'deleted' }).tx('g', 'out', '2026-10-10', 1000, { item: 'B/gone' }).go();
  const book = bookFrom(r);
  const e = r.entry('g')!;
  is(refusal(book, { ...e, amount: 900 }, e), null);
  assert.ok(refusal(book, { ...e, id: 'new' }));
});

test('a weekly payment answers the day it is nearest to, and a day is answered once', () => {
  const d = start().basket('B', 'Expense').item('B/lessons', 2000, '2026-11-02', { recurrence: { frequency: 'Weekly', interval: 1 } });
  for (const day of ['2026-11-04', '2026-11-08', '2026-11-10']) d.tx(`l${day.slice(8)}`, 'out', day, 2000, { item: 'B/lessons' });
  const r = d.go();
  same(['l04', 'l08', 'l10'].map((id) => r.entry(id)!.forPeriods), [['2026-11-02'], ['2026-11-09'], []]);
});

test('an income that goes on after its basket was archived is still planned', () => {
  const line = { name: 'salary', kind: 'salary', mode: 'lump_sum', amount: 410000, cadence: 'Monthly', expectedOn: at('2026-10-25'), walletId: 'cash', currency: 'XAF', createdAt: at('2026-09-01') };
  const d = start()
    .basket('Streams', 'Income', { archived: true })
    .item('Streams/salary', 410000, '2026-10-25', { itemKind: null })
    .add('incomeLines/salary', { ...line, archived: false })
    .tx('s', 'in', '2026-11-24', 410000, { item: 'Streams/salary' });
  const r = d.go();
  proves(r);
  const i = r.item('salary')!;
  same([r.basket(i.basketId)!.visibility, i.incomeKind, r.entry('s')!.sourceItemId], ['visible', 'salary', 'salary']);
  same(duesOf(bookFrom(r), i, '2027-02-28').dues.map((x) => [x.period, x.paid]), [['2026-10', 0], ['2026-11', 410000], ['2026-12', 0], ['2027-01', 0], ['2027-02', 0]]);
  // Archived itself, it stops at its last payment.
  const gone = start().basket('Streams', 'Income', { archived: true }).item('Streams/salary', 410000, '2026-10-25', { itemKind: null }).add('incomeLines/salary', { ...line, archived: true }).tx('s', 'in', '2026-11-24', 410000, { item: 'Streams/salary' }).go();
  is(duesOf(bookFrom(gone), gone.item('salary')!, '2027-02-28').dues.length, 2);
});

test('nobody to ask: what is open is settled, no balance changes, and it is listed', () => {
  const d = start();
  d.check('c1', '2026-11-12', { cash: -5000, momo: -40000 });
  d.tx('school', 'out', '2026-11-03', 30000, { accountId: 'unjustified' });
  d.tx('got', 'in', '2026-07-01', 50000, { incomeSubtype: 'debt_financing', description: 'Loan received: Kofi' });
  d.tx('back', 'out', '2026-08-01', 52000, { description: 'Repayment: Kofi' });
  d.tx('half', 'in', '2026-07-02', 9000, { incomeSubtype: 'debt_financing', description: 'Loan received: Esi' });
  d.tx('half-back', 'out', '2026-08-02', 4000, { description: 'Repayment: Esi' });
  assert.ok(d.go().questions.some((q) => q.needed));
  const { moved, proof, assumed } = settled(d);
  same(proof.failures, []);
  same(moved.questions.filter((q) => q.needed), []);
  const entry = (id: string) => moved.ledger.entries.find((e) => e.id === id)!;
  // The wallet whose count was short by enough, not simply the first.
  is(entry('school').fromWalletId, 'momo');
  same(entry('school').explainsIds, ['gap:c1:momo']);
  const debts = moved.ledger.baskets.filter((b) => b.type === 'debt');
  // Repaid in full: back, and closed. Not repaid in full: never made up.
  same(debts.map((b) => [b.name, b.status]), [['Kofi', 'closed']]);
  is(entry('back').interest, 2000);
  assert.ok(assumed.some((a) => a.entryId === 'school' && /momo/i.test(a.did)));
  assert.ok(assumed.some((a) => /Kofi/.test(a.words)) && assumed.some((a) => /Esi/.test(a.words)));
  // What the person did answer is used as it is.
  is(settled(d, { walletOf: { school: 'cash' } }).moved.ledger.entries.find((e) => e.id === 'school')!.fromWalletId, 'cash');
});

test('nobody to ask: an exchange with one amount moves the same as today', () => {
  const d = start();
  d.wallet('usd', 0, { currency: 'USD' }).transfer('swap', 'cash', 'usd', '2026-10-12', 61000);
  const { moved, proof } = settled(d);
  same([proof.failures, moved.questions.filter((q) => q.needed), moved.ledger.wallets.find((w) => w.id === 'usd')!.balance], [[], [], 61000]);
});

test('nobody to ask: money lent and saved as spending is owed to the person instead', () => {
  const d = start();
  d.tx('l1', 'out', '2026-10-01', 20000, { description: 'Loan to Ama' }).tx('l2', 'out', '2026-10-09', 5000, { description: 'Lent to ama' });
  d.tx('b1', 'in', '2026-11-01', 8000, { description: 'Paid back: Ama' }).tx('tea', 'out', '2026-10-09', 700);
  const { moved, proof, assumed } = settled(d);
  same(proof.failures, []);
  const book = bookOf(moved.ledger);
  const debt = moved.ledger.baskets.find((b) => b.type === 'debt')!;
  same([debt.name, debt.debt!.direction, debt.status, debt.visibility, debtFigures(book, debt.id, '2026-12-31').left], ['Loan to Ama', 'owed', 'active', 'visible', 17000]);
  const oct = monthFigures(book, '2026-10');
  same([oct.spending, oct.unplanned], [700, 700]);
  assert.ok(assumed.some((a) => a.entryId === 'l1' && /owed to you/.test(a.did)));
});
