// The Debts pages against the design's figures (page Debts, 15 December 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyQuery } from '../src/core/shared/listQuery/engine';
import { SAMPLE_DEBTS } from '../src/entities/Money/api/sampleDebts';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';
import {
  closeWays,
  debtFields,
  debtsCount,
  debtsSummary,
  debtView,
  DEBTS_DEFAULTS,
  firstLine,
  interestLines,
  listable,
  loanName,
  newDebtState,
  nextWords,
  planLines,
  planPreview,
  planPreviewWords,
  repaymentRows,
  repayPreview,
  settlesScheduled,
  type DebtSource,
} from '../src/entities/Money/model/debts';
import { balanceAfter, borrowedWords, emptyEntry, entryProblem, type EntryLookups } from '../src/entities/Money/model/entry';
import { debtSheet, debtsSheet } from '../src/features/ShareEntries/model/sheet';
import { sheetPdf } from '../src/features/ShareEntries/model/pdf';

const now = new Date(2026, 11, 15, 10);
const name = (id: string | null) => SAMPLE_WALLETS.find((w) => w.id === id)?.name ?? '';
const plain = (s: string) => s.replace(/\u202f/g, ' ');
const views = SAMPLE_DEBTS.map((d) => debtView(d, now));
const view = (id: string) => views.find((v) => v.id === id)!;

test('the card and figures over the list', () => {
  const s = debtsSummary(views, now);
  assert.equal(s.label, 'Total owed');
  assert.equal(s.figure, 65000);
  assert.equal(s.line, 'Across 2 debts');
  assert.deepEqual(s.rows, [
    { label: 'Owed to you', value: 23000 },
    { label: 'Due in December', value: 10000 },
  ]);
  assert.equal(s.figures[0].value, 84800);
  assert.equal(Math.round(s.figures[1].value), 1200);
  assert.equal(s.figures[1].sub, 'School fees loan');
  assert.equal(debtsCount(views, views, DEBTS_DEFAULTS), '4 open debts');
});

test('only what you owe, filtered', () => {
  const owe = views.filter((v) => v.side === 'owe');
  const query = { ...DEBTS_DEFAULTS, filters: [{ id: 'f', kind: 'rule' as const, field: 'side', op: 'any_of' as const, value: ['owe'] }] };
  assert.equal(debtsCount(owe, views, query), '2 debts you owe');
  assert.equal(debtsSummary(owe, now, true).label, 'You owe');
});

test('next payment first, the overdue one on top', () => {
  const rows = applyQuery(listable(views, DEBTS_DEFAULTS), DEBTS_DEFAULTS, debtFields(views, name), now);
  assert.deepEqual(rows.map((v) => v.id), ['machine', 'shop', 'emmanuel', 'fees-loan']);
  assert.equal(plain(nextWords(view('machine')).short), '5 000 overdue');
  assert.equal(nextWords(view('machine')).when, 'Overdue since Sat 12 Dec');
  assert.equal(nextWords(view('shop')).when, 'Expected Thu 31 Dec');
});

test('a debt with a plan and a payment missed', () => {
  const v = view('machine');
  assert.deepEqual([v.left, v.paid, v.percent, v.next?.amount, v.overdue?.amount], [25000, 20000, 44, 5000, 5000]);
  assert.equal(plain(planLines(v).title), '5 000 every 2 weeks');
  assert.equal(planLines(v).line, 'Next on Sat 26 Dec. The last one is on Sat 6 Feb.');
  assert.equal(firstLine(v, name).title, 'Bought on credit');
});

test('a payment moved once: the plan then carries on from its own dates', () => {
  // As updateDebtPlan stores it: 12 Dec moved to 18 Dec, the plan's next one 26 Dec.
  const plan = { ...SAMPLE_DEBTS[0].plan!, nextPaymentDate: new Date(2026, 11, 26), nextOverride: { amount: 5000, date: new Date(2026, 11, 18) } };
  const v = debtView({ ...SAMPLE_DEBTS[0], plan }, now);
  assert.equal(v.overdue, null);
  assert.deepEqual(v.due.map((e) => `${e.date.getDate()}/${e.date.getMonth() + 1}`), ['18/12', '26/12', '9/1', '23/1', '6/2']);
});

test('a loan with interest splits each repayment', () => {
  const v = view('fees-loan');
  assert.equal(v.left, 40000);
  assert.equal(v.percent, 60);
  assert.deepEqual(repaymentRows(v).map((r) => [Math.round(r.toInterest), Math.round(r.toPrincipal)]), [[1200, 20000], [1600, 20000], [2000, 20000]]);
  assert.deepEqual(v.due.map((e) => Math.round(e.interest)), [800, 400]);
  assert.equal(plain(interestLines(v)!.line), '4 800 paid so far. About 1 200 still to come.');
  const p = repayPreview(v.source, 20800, new Date(2027, 0, 15));
  assert.deepEqual([Math.round(p.toInterest), Math.round(p.toPrincipal), Math.round(p.left)], [800, 20000, 20000]);
  assert.equal(settlesScheduled(v, 20800), 'f4');
  assert.equal(settlesScheduled(v, 5000), null);
});

test('a new debt with interest says what the plan comes to', () => {
  const terms = { rate: 5, ratePeriod: 'year' as const, method: 'simple' as const, compounding: null, startDate: now };
  const p = planPreview(newDebtState(50000, now, terms, now), { amount: 10000, interval: 'monthly', nextPaymentDate: new Date(2027, 0, 15), isActive: true, nextOverride: null }, []);
  assert.equal(p.payments, 6);
  assert.match(plain(planPreviewWords(p, true)), /^6 payments, the last on .* interest in all\.$/);
  const never = planPreview(newDebtState(50000, now, { ...terms, rate: 50, ratePeriod: 'month' }, now), { amount: 1000, interval: 'monthly', nextPaymentDate: new Date(2027, 0, 15), isActive: true, nextOverride: null }, []);
  assert.equal(never.clears, false);
});

test('closed debts leave the list and the totals', () => {
  const off: DebtSource = { ...SAMPLE_DEBTS[0], status: 'cancelled', settled: { amount: 25000, date: now } };
  const all = [debtView(off, now), ...views.slice(1)];
  assert.equal(all[0].open, false);
  assert.equal(listable(all, DEBTS_DEFAULTS).length, 3);
  assert.equal(debtsSummary(all, now).figure, 40000);
  assert.equal(nextWords(all[0]).when, 'Closed Tue 15 Dec');
  assert.equal(debtsSummary(all.filter((v) => v.side === 'owed'), now).label, 'Owed to you');
});

test('closing, in the words for each side', () => {
  assert.equal(plain(closeWays(view('machine'))[1].title), 'Aunty Grace let me off the rest');
  assert.equal(closeWays(view('emmanuel'))[1].title, 'I let Emmanuel off the rest');
  assert.equal(loanName('', 'Njangi group'), 'Loan from Njangi group');
});

test('one debt and the list on paper', async () => {
  const s = debtSheet(view('fees-loan'), name, 'Ama', now);
  assert.equal(s.subtitle, 'Ama, 15 Dec 2026');
  assert.deepEqual(s.sections[0].total.map(plain), ['4 800', '60 000', '64 800']);
  assert.deepEqual(s.sections[1].total.map(plain), ['1 200', '40 000', '41 200']);
  assert.equal((await sheetPdf(s)).length > 1000, true);
  const list = debtsSheet(views, 'Ama', now);
  assert.deepEqual(list.figures.map((f) => plain(f.value)), ['65 000', '23 000', '1 200']);
  assert.equal((await sheetPdf(list)).length > 1000, true);
});

test('New entry: borrowed money, and a debt owed to you', () => {
  const look: EntryLookups = {
    wallets: [{ id: 'cash', name: 'Cash bag', balance: 1000, savings: false, frozen: false }],
    items: [],
    categories: [],
    goals: [],
    debts: [{ id: 'emmanuel', name: 'Loan to Emmanuel', lender: 'Emmanuel', balance: 15000, side: 'owed' }],
  };
  const loan = { ...emptyEntry(now, 'income'), borrowed: true, amount: '150000', toId: 'cash' };
  assert.equal(entryProblem(loan, look), 'Say who lent it to you.');
  assert.equal(entryProblem({ ...loan, lender: 'Njangi group' }, look), null);
  assert.equal(plain(borrowedWords({ ...loan, lender: 'Njangi group' })), 'Saving also creates the debt Loan from Njangi group, with 150 000 to pay back.');
  const back = { ...emptyEntry(now, 'debt'), debtId: 'emmanuel', amount: '5000', fromId: 'cash' };
  assert.equal(entryProblem(back, look), null);
  assert.deepEqual(balanceAfter(back, look), { walletId: 'cash', balance: 6000 });
});

test("Dreda's legacy 'paid from another loan' reads without crashing, shown read only", () => {
  const base = SAMPLE_DEBTS.find((d) => d.plan?.isActive && d.status === 'active')!;
  const withLoan: DebtSource = {
    ...base,
    id: 'legacy-loan',
    planWalletId: null,
    planFromLoan: true,
    scheduled: base.scheduled.map((s) => ({ ...s, walletId: null, fromLoan: true })),
  };
  const v = debtView(withLoan, now);
  assert.ok(v.due.length > 0);
  assert.ok(v.due.every((e) => e.fromLoan));
  assert.ok(debtView(base, now).due.every((e) => !e.fromLoan));
});
