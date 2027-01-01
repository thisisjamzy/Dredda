// The ledger's other sums: what a line says, balance checks, paying
// yourself back, baskets inside baskets, interest, and the awkward dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALWAYS, basketFigures, debtFigures, effectOfChange, insideRefusal, itemRefusal, lineState, makeEntry, mightExplain, round, splitOver, unexplainedIn, wrongBalances, type Behaviour, type Item } from '../src/core/ledger';
import { addDays, addMonths, dayIn, lastDay, weekdayOf } from '../src/core/ledger/days';
import { base, Kit, refused, stamp, withLoan } from './fixtures/ledgerKit';

const is: typeof assert.equal = assert.equal;
const same: typeof assert.deepEqual = assert.deepEqual;
const will = (b: Behaviour) => [{ from: ALWAYS, is: b }];

/** One line in January 2027, part spent. */
function line(behaviour: Behaviour, plan: number, spent: number, today: string, g: Partial<Item> & { first?: string } = {}) {
  const d = new Kit();
  d.wallet('EVD', 1_000_000);
  d.basket('B', 'spending');
  d.item('x', 'B', 'out', { plan, every: 'month', first: '2027-01-01', behaviour: will(behaviour), ...g });
  if (spent) d.entry({ type: 'out', day: '2027-01-02', fromWalletId: 'EVD', amount: spent, forItemId: 'x' });
  return lineState(d.book, d.findItem('x'), d.last('x', '2027-01-31'), today);
}

test('days: months, short months and weekdays', () => {
  same([addMonths('2026-12', 1), addMonths('2026-01', -1), addMonths('2026-11', 14)], ['2027-01', '2025-12', '2028-01']);
  same([lastDay('2027-02'), lastDay('2028-02'), dayIn('2027-02', 31), dayIn('2027-04', 30)], ['2027-02-28', '2028-02-29', '2027-02-28', '2027-04-30']);
  same([addDays('2026-12-31', 1), weekdayOf('2027-01-01'), weekdayOf('2027-01-03')], ['2027-01-01', 5, 7]);
});

test('issue 34: a commute is never late, and says how much a day', () => {
  const commute = { spendDays: 'working' as const };
  const first = line('bit_by_bit', 20000, 0, '2027-01-01', commute);
  same([first.is, first.left, first.daysLeft, first.perDay, first.inCalendar], ['left', 20000, 21, 952, false]);
  const middle = line('bit_by_bit', 20000, 12000, '2027-01-18', commute);
  same([middle.is, middle.left, middle.daysLeft, middle.perDay], ['left', 8000, 10, 800]);
  // 31 January 2027 is a Sunday: no working day left, so no daily figure.
  const end = line('bit_by_bit', 20000, 15000, '2027-01-31', commute);
  same([end.is, end.left, end.daysLeft, end.perDay], ['left', 5000, 0, null]);
  is(line('bit_by_bit', 20000, 0, '2027-03-15', commute).is, 'left');
});

test('bit by bit with no set days: what is left, and for how long', () => {
  const s = line('bit_by_bit', 10000, 6000, '2027-01-18', { spendDays: 'any' });
  same([s.left, s.daysLeft, s.perDay, s.warn], [4000, 14, null, false]);
  is(line('bit_by_bit', 10000, 8000, '2027-01-18').warn, true);
  is(line('bit_by_bit', 10000, 10000, '2027-01-14').is, 'finished');
  const over = line('bit_by_bit', 10000, 12500, '2027-01-20');
  same([over.is, over.over, over.warn], ['over', 2500, true]);
});

test('a bill is late after its day; paid in parts, after its last day', () => {
  is(line('at_once', 150000, 0, '2027-01-05', { first: '2027-01-05' }).is, 'due');
  is(line('at_once', 150000, 0, '2027-01-08', { first: '2027-01-05' }).is, 'late');
  is(line('at_once', 150000, 150000, '2027-01-08', { first: '2027-01-05' }).is, 'paid');
  same([line('in_parts', 90000, 60000, '2027-01-20', { first: '2027-01-31' }).is, line('in_parts', 90000, 60000, '2027-02-01', { first: '2027-01-31' }).is], ['due', 'late']);
  is(line('at_once', 150000, 0, '2027-01-08', { first: '2027-01-05' }).inCalendar, true);
});

test('money kept in case stays quiet', () => {
  const s = line('if_needed', 30000, 0, '2027-01-31');
  same([s.is, s.left, s.inCalendar, s.warn], ['ready', 30000, false, false]);
  is(line('if_needed', 30000, 10000, '2027-01-31').is, 'used');
});

test('savings are behind, never late; income that adds up is never late', () => {
  const d = base();
  d.item('save', 'Roof', 'hold', { plan: 25000, every: 'month', first: '2026-12-05' });
  d.item('tips', 'Pay', 'in', { plan: 120000, every: 'month', first: '2026-12-01', behaviour: will('bit_by_bit') });
  const say = (id: string) => lineState(d.book, d.findItem(id), d.last(id, '2026-12-31'), '2026-12-30').is;
  same([say('save'), say('tips'), say('salary')], ['behind', 'left', 'late']);
});

test('only the part of a payment above the plan is over', () => {
  same([splitOver(10000, 9000, 2500), splitOver(10000, 11500, 1000)], [{ within: 1000, over: 1500 }, { within: 0, over: 1000 }]);
});

test('a line that changes kind in June keeps the old kind before', () => {
  const d = base();
  const item = d.findItem('power');
  item.behaviour = [{ from: ALWAYS, is: 'at_once' }, { from: '2026-06-01', is: 'bit_by_bit' }];
  const { dues } = d.dues('power', '2026-06-30');
  same([lineState(d.book, item, dues[4], '2026-12-31').is, lineState(d.book, item, dues[5], '2026-12-31').is], ['late', 'left']);
});

test('day 31 falls on the last day of a shorter month', () => {
  const d = base();
  d.item('rent', 'Bills', 'out', { plan: 1, every: 'month', first: '2026-12-31' });
  same(d.dues('rent', '2027-04-30').dues.map((x) => x.due), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('a line follows its basket, also after the basket changes', () => {
  const d = base();
  d.basket('Home', 'spending', { repeat: [{ from: '2026-10-10', every: 'month', days: [10], until: null }, { from: '2026-12-01', every: 'month', days: [5], until: null }] });
  d.item('water', 'Home', 'out', { plan: 10000, repeat: null });
  same(d.dues('water', '2027-01-31').dues.map((x) => x.due), ['2026-10-10', '2026-11-10', '2026-12-05', '2027-01-05']);
});

test('a due day changed in the middle of a month gives that month one due day, not none or two', () => {
  const d = base();
  const due = (days: [number, number]) => {
    d.findItem('power').repeat = [{ from: '2026-11-01', every: 'month', days: [days[0]], until: null }, { from: '2026-12-15', every: 'month', days: [days[1]], until: null }];
    return d.dues('power', '2027-01-31').dues.map((x) => x.due);
  };
  same(due([25, 5]), ['2026-11-25', '2026-12-05', '2027-01-05']);
  same(due([5, 25]), ['2026-11-05', '2026-12-05', '2027-01-25']);
});

test('a new line with a day already gone this month starts next month', () => {
  const d = base();
  d.item('net', 'Bills', 'out', { plan: 15000, repeat: [{ from: '2026-11-15', every: 'month', days: [5], until: null }] });
  same(d.dues('net', '2027-01-31').dues.map((x) => x.due), ['2026-12-05', '2027-01-05']);
});

test('a line that stops, and a basket that ends', () => {
  const d = base();
  d.findItem('power').repeat![0].until = '2026-03-31';
  is(d.dues('power', '2026-12-31').dues.length, 3);
  d.basket('Course', 'spending', { endsOn: '2026-10-31' });
  d.item('fee', 'Course', 'out', { plan: 5, every: 'month', first: '2026-09-01' });
  is(d.dues('fee', '2026-12-31').dues.length, 2);
});

test('a quarterly payment made the month before still pays its quarter', () => {
  const d = base();
  d.item('tax', 'Bills', 'out', { plan: 90000, every: 'quarter', first: '2026-12-15' });
  d.entry({ type: 'out', day: '2026-11-28', fromWalletId: 'EVD', amount: 90000, forItemId: 'tax' });
  is(d.last('tax', '2026-12-31').paid, 90000);
});

test('a payment made ahead is not a mismatch', () => {
  const d = base();
  d.entry({ type: 'out', day: '2026-12-10', fromWalletId: 'EVD', amount: 40000, forItemId: 'power', forPeriods: ['2026-12', '2027-01'] });
  const { dues, unmatched } = d.dues('power', '2026-12-31');
  same([dues.at(-1)!.paid, unmatched], [20000, []]);
});

test('plan moved from one line to another, in any month', () => {
  const d = base();
  d.item('food', 'Bills', 'out', { plan: 50000, every: 'month', first: '2026-01-01' });
  d.change({ id: 'm1', kind: 'plan_moved', itemId: 'food', from: '2026-12', toItemId: 'power', toPeriod: '2026-12', amount: 5000 });
  same([d.last('food', '2026-12-31').plan, d.last('power', '2026-12-31').plan, d.last('power', '2026-11-30').plan], [45000, 25000, 20000]);
});

test('closing a basket for a month closes each of its lines', () => {
  const d = base();
  d.item('bus', 'Bills', 'out', { plan: 500, every: 'weekday', first: '2026-11-30' });
  d.change({ kind: 'closed', basketId: 'Bills', from: '2026-12' });
  is(d.last('power', '2026-12-31').state, 'closed');
  same([d.dues('bus', '2026-12-31').dues[0].state, d.dues('bus', '2026-12-31').dues[1].state], ['planned', 'closed']);
});

test('one forgotten transfer explains two gaps', () => {
  const d = base();
  const a = d.entry({ type: 'adjustment', day: '2026-12-15', fromWalletId: 'MTN', amount: 10000, reason: 'unexplained' });
  const b = d.entry({ type: 'adjustment', day: '2026-12-15', toWalletId: 'EVD', amount: 10000, reason: 'unexplained' });
  same([...unexplainedIn(d.book)], [['MTN', -10000], ['EVD', 10000]]);
  const late = makeEntry({ id: 't', type: 'transfer', day: '2026-12-12', fromWalletId: 'MTN', toWalletId: 'EVD', amount: 10000 }, stamp);
  same(mightExplain(d.book, late).map((e) => e.id), [a, b]);
  d.entry({ ...late, explainsIds: [a, b] });
  d.explain(a, 10000);
  d.explain(b, 10000);
  same([d.balance('MTN'), d.balance('EVD'), d.month('2026-12').spending, unexplainedIn(d.book).size], [90000, 310000, 0, 0]);
});

test('an entry after the check, or money in for money missing, explains nothing', () => {
  const d = base();
  d.entry({ type: 'adjustment', day: '2026-12-15', fromWalletId: 'MTN', amount: 10000, reason: 'unexplained' });
  const late = (g: object) => mightExplain(d.book, makeEntry({ id: 'n', type: 'out', day: '2026-12-16', fromWalletId: 'MTN', amount: 1, ...g }, stamp)).length;
  same([late({}), late({ day: '2026-12-14' }), late({ day: '2026-12-14', type: 'in', fromWalletId: null, toWalletId: 'MTN' })], [0, 1, 0]);
});

test('a stored balance that is not what its entries add up to is shown', () => {
  const d = base();
  for (const w of d.wallets) w.balance = d.balance(w.id)!;
  same(wrongBalances(d.book), []);
  d.wallets[0].balance += 1;
  same(wrongBalances(d.book), [{ walletId: 'EVD', stored: 300001, worked: 300000 }]);
});

test('an edit from one wallet to another puts both right', () => {
  const before = makeEntry({ id: 'e', type: 'out', day: '2026-12-01', fromWalletId: 'EVD', amount: 1000, fee: 50 }, stamp);
  same([...effectOfChange(before, makeEntry({ ...before, fromWalletId: 'MTN', amount: 900 }, stamp))], [['EVD', 1050], ['MTN', -950]]);
  same([...effectOfChange(before, { ...before, description: 'Airtime' })], []);
  same([...effectOfChange(before, { ...before, status: 'deleted' })], [['EVD', 1050]]);
});

test('what cannot be saved says why', () => {
  const d = base();
  const out = { type: 'out' as const, day: '2026-12-01', amount: 10 };
  refused(() => d.entry({ ...out, amount: 0, fromWalletId: 'EVD' }), /more than 0/);
  refused(() => d.entry({ ...out }), /wallet it left/);
  refused(() => d.entry({ ...out, type: 'transfer', fromWalletId: 'EVD', toWalletId: 'EVD' }), /two different wallets/);
  refused(() => d.entry({ ...out, type: 'in', toWalletId: 'EVD', fee: 5 }), /fee/);
  refused(() => d.entry({ ...out, type: 'off_book' }), /what this was for/);
  refused(() => d.entry({ ...out, type: 'set_aside', fromWalletId: 'EVD', toWalletId: 'EVD' }), /kept for/);
  refused(() => d.entry({ ...out, fromWalletId: 'EVD', forItemId: 'gone' }), /no longer exists/);
  refused(() => d.entry({ ...out, fromWalletId: 'EVD', forItemId: 'salary' }), /cannot be for/);
  refused(() => d.entry({ ...out, fromWalletId: 'EVD', sourceItemId: 'power' }), /cannot come from/);
});

test('interest: worked out from the terms, and the lender has the last word', () => {
  const d = base();
  withLoan(d);
  const loan = d.baskets.find((b) => b.id === 'Loan')!;
  loan.startsOn = '2026-10-01';
  loan.debt!.interest = { rate: 2, ratePeriod: 'month', method: 'simple', compounding: null, startsOn: null };
  d.entry({ type: 'in', day: '2026-10-01', toWalletId: 'EVD', amount: 200000, sourceItemId: 'lin' });
  const e = d.entry({ type: 'out', day: '2026-11-01', fromWalletId: 'EVD', amount: 50000, forItemId: 'rep' });
  const worked = debtFigures(d.book, 'Loan', '2026-11-01');
  same([worked.interest, worked.left, d.month('2026-11').spending], [4000, 154000, 4000]);
  d.edit(e, 1, { interest: 5000 });
  const said = debtFigures(d.book, 'Loan', '2026-11-01');
  same([said.interest, said.left, d.month('2026-11').spending], [5000, 155000, 5000]);
});

test('a loan repaid for more than was borrowed is paid off once the extra is interest', () => {
  const d = base();
  withLoan(d);
  d.entry({ type: 'in', day: '2026-10-01', toWalletId: 'EVD', amount: 100000, sourceItemId: 'lin' });
  const e = d.entry({ type: 'out', day: '2026-11-15', fromWalletId: 'EVD', amount: 101000, forItemId: 'rep' });
  is(d.left('Loan'), -1000);
  d.edit(e, 1, { interest: 1000 });
  is(d.left('Loan'), 0);
});

test('two currencies in one month add up in the home currency, and a missing rate is said', () => {
  const d = base();
  d.entry({ type: 'in', day: '2026-12-01', toWalletId: 'USD', amount: 100, rateToBase: 610 });
  d.entry({ type: 'out', day: '2026-12-02', fromWalletId: 'USD', amount: 10 });
  same([d.month('2026-12').income, d.month('2026-12').spending], [61000, 6000]);
  d.rates = {};
  const m = d.month('2026-12');
  same([m.income, m.spending, m.unrated.length], [61000, 0, 1]);
});

test('unplanned spending, and how much of it was an emergency', () => {
  const d = base();
  d.entry({ type: 'out', day: '2026-12-01', fromWalletId: 'EVD', amount: 3000 });
  d.entry({ type: 'out', day: '2026-12-02', fromWalletId: 'EVD', amount: 7000, unplannedWhy: 'emergency' });
  d.entry({ type: 'out', day: '2026-12-03', fromWalletId: 'EVD', amount: 20000, forItemId: 'power' });
  const m = d.month('2026-12');
  same([m.spending, m.unplanned, m.emergencies], [30000, 10000, 7000]);
});

test('pay yourself back: spent once, kept aside, used again, let go', () => {
  const d = new Kit();
  d.wallet('EVD', 300000);
  d.basket('B', 'spending');
  d.item('pocket', 'B', 'out', { plan: 30000, every: 'month', first: '2027-01-01' });
  d.basket('Me', 'debt', { debt: { direction: 'owe', toYourself: true, with: null, interest: null, priority: null, confidence: null } });
  d.item('owe', 'Me', 'in');
  d.item('back', 'Me', 'hold');
  const spent = d.entry({ type: 'out', day: '2027-01-10', fromWalletId: 'EVD', amount: 40000, unplannedWhy: 'necessary', groupId: 'g' });
  const owed = d.entry({ type: 'off_book', day: '2027-01-10', amount: 40000, sourceItemId: 'owe', reason: 'pay_myself_back', groupId: 'g' });
  const left = () => d.left('Me', '2027-12-31');
  same([d.balance('EVD'), d.month('2027-01').spending, d.month('2027-01').income, left(), d.free('EVD')], [260000, 40000, 0, 40000, 260000]);
  d.entry({ type: 'set_aside', day: '2027-02-28', fromWalletId: 'EVD', toWalletId: 'EVD', amount: 10000, forItemId: 'back' });
  same([d.balance('EVD'), d.month('2027-02').spending, left(), d.free('EVD'), d.held('Me')], [260000, 0, 30000, 250000, 10000]);
  d.entry({ type: 'out', day: '2027-03-02', fromWalletId: 'EVD', amount: 8000, sourceItemId: 'back' });
  same([d.held('Me'), left()], [2000, 30000]);
  d.entry({ type: 'off_book', day: '2027-03-03', amount: 30000, forItemId: 'back', reason: 'let_go' });
  same([left(), d.held('Me'), d.balance('EVD')], [0, 2000, 252000]);
  is(basketFigures(d.book, 'Me', '2027-01', '2027-01-31').owed, 0);
  d.edit(spent, 1, { status: 'deleted' });
  d.edit(owed, 1, { status: 'deleted' });
  is(d.month('2027-01').spending, 0);
});

/** The example given to James: monthly, variable and quarterly lines under one House. */
function house() {
  const d = new Kit();
  d.wallet('EVD', 1_000_000);
  d.basket('House', 'spending');
  for (const id of ['Monthly', 'Variable', 'Quarterly']) d.basket(id, 'spending', { insideId: 'House' });
  d.item('rent', 'Monthly', 'out', { plan: 160000, every: 'month', first: '2026-12-05' });
  d.item('net', 'Monthly', 'out', { plan: 40000, every: 'month', first: '2026-12-25' });
  d.item('food', 'Variable', 'out', { plan: 100000, every: 'month', first: '2026-12-01', behaviour: will('bit_by_bit'), spendDays: 'every' });
  d.item('tax', 'Quarterly', 'out', { plan: 90000, every: 'quarter', first: '2026-12-15' });
  d.entry({ type: 'out', day: '2027-02-05', fromWalletId: 'EVD', amount: 160000, forItemId: 'rent' });
  d.entry({ type: 'out', day: '2027-02-10', fromWalletId: 'EVD', amount: 45000, forItemId: 'food' });
  return d;
}

test('baskets inside a basket: one total, what is promised, and what it costs a month', () => {
  const f = basketFigures(house().book, 'House', '2027-02', '2027-02-18');
  same([f.spending.planned, f.spending.done, f.spending.left, f.spending.promised, f.spending.free, f.monthlyCost], [300000, 205000, 95000, 40000, 55000, 330000]);
  same(f.inside.map((x) => [x.basketId, x.spending.planned, x.spending.done]), [['Monthly', 200000, 160000], ['Variable', 100000, 45000], ['Quarterly', 0, 0]]);
  same([f.inside[1].lines[0].state.daysLeft, f.inside[1].lines[0].state.perDay], [11, 5000]);
});

test('one part going over is not hidden by money left on another', () => {
  const d = house();
  d.entry({ type: 'out', day: '2027-02-11', fromWalletId: 'EVD', amount: 60000, forItemId: 'food' });
  const { spending } = basketFigures(d.book, 'House', '2027-02', '2027-02-18');
  same([spending.over, spending.left, spending.planned - spending.done], [5000, 40000, 35000]);
});

test('a basket holding a debt and a spending basket keeps spent and owed apart', () => {
  const d = base();
  withLoan(d);
  d.basket('Wedding', 'spending');
  d.item('hall', 'Wedding', 'out', { plan: 70000, dueDate: '2026-11-20' });
  for (const b of d.baskets) if (b.id === 'Loan' || b.id === 'Bills') b.insideId = 'Wedding';
  d.entry({ type: 'in', day: '2026-10-01', toWalletId: 'EVD', amount: 200000, sourceItemId: 'lin' });
  d.entry({ type: 'out', day: '2026-11-15', fromWalletId: 'EVD', amount: 50000, forItemId: 'rep' });
  d.entry({ type: 'out', day: '2026-11-20', fromWalletId: 'EVD', amount: 70000, forItemId: 'hall' });
  const f = basketFigures(d.book, 'Wedding', '2026-11', '2026-11-30');
  same([f.spending.planned, f.spending.done, f.repaying.done, f.owed], [90000, 70000, 50000, 150000]);
  is(d.month('2026-11').spending, 70000);
});

test('one level only, and never a loop', () => {
  const d = house();
  d.basket('Home', 'spending');
  const why = (a: string, b: string) => insideRefusal(d.book, a, b);
  is(why('Home', 'House'), null);
  assert.match(why('House', 'Home')!, /already has baskets/);
  assert.match(why('Home', 'Monthly')!, /already inside/);
  assert.match(why('Home', 'Home')!, /inside itself/);
});

test('each type holds only its own lines', () => {
  const d = base();
  const [pay, bills, roof] = d.baskets;
  same([itemRefusal(pay, 'in'), itemRefusal(bills, 'out'), itemRefusal(roof, 'hold')], [null, null, null]);
  assert.match(itemRefusal(bills, 'in')!, /cannot hold/);
});

test('centimes do not drift over 1 000 entries', () => {
  const d = new Kit();
  d.wallet('EVD', 100);
  for (let i = 0; i < 1000; i += 1) d.entries.push(makeEntry({ id: `c${i}`, type: 'in', day: '2026-12-01', toWalletId: 'EVD', amount: 0.1 }, stamp));
  same([d.balance('EVD'), d.month('2026-12').income], [200, 100]);
  same([round(1.005), round(-2.345), round(0.1 + 0.2)], [1.01, -2.35, 0.3]);
});
