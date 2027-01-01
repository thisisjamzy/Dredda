// Every save the pages make, on the emulator, through the real rules. Each
// one is checked in the records and, where a page shows it, in what the
// page works out. After each test every wallet is the sum of its entries.
import { test, before, beforeEach, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { debtFigures, investmentFigures, savedIn, unexplainedIn, wrongBalances } from '../../src/core/ledger';
import { openLedger } from '../../src/core/ledger/client/current';
import { Refused } from '../../src/core/ledger/store';
import * as basket from '../../src/entities/Money/api/basketWrites';
import * as budget from '../../src/entities/Money/api/budgetWrites';
import * as check from '../../src/entities/Money/api/checkWrites';
import * as csv from '../../src/entities/Money/api/csvImportWrites';
import * as debt from '../../src/entities/Money/api/debtWrites';
import * as entry from '../../src/entities/Money/api/entryWrites';
import * as income from '../../src/entities/Money/api/incomeWrites';
import * as invest from '../../src/entities/Money/api/investmentWrites';
import * as item from '../../src/entities/Money/api/itemVisibility';
import { joinItems } from '../../src/entities/Money/api/joinWrites';
import { linkPayment } from '../../src/entities/Money/api/paymentLinkWrites';
import * as pay from '../../src/entities/Money/api/paymentWrites';
import * as wallets from '../../src/entities/Money/api/walletWrites';
import { debtSourceOf } from '../../src/entities/Money/api/useDebts';
import { recordExchange } from '../../src/entities/Currency/api/currencyData';
import { emptyEntry, gapId, type EntryDraft, type EntryItem, type EntryLookups } from '../../src/entities/Money/model/entry';
import { changeFor } from '../../src/entities/Money/model/incomePlanning';
import { paymentsOf } from '../../src/entities/Money/model/payments';
import { book, close, CTX, held, month, newPerson, pages, start, UID } from './ledgerApp';

process.env.TZ = 'Africa/Douala';
const NOW = new Date();
const pad = (n: number) => String(n).padStart(2, '0');
const shift = (by: number) => { const d = new Date(NOW.getFullYear(), NOW.getMonth() + by, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const M = shift(0), NEXT = shift(1), LAST = shift(-1);
const on = (m: string, day: number) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, day);
const today = `${M}-${pad(NOW.getDate())}`;

let round = 0;
let cash = '', momo = '';
const ids: Record<string, string> = {};

before(() => start('writes'));
after(close);
afterEach(() => assert.deepEqual(wrongBalances(book()), []));
beforeEach(async () => {
  round++;
  await newPerson();
  const w = (name: string, type: string, n: number, currency = 'XAF') => wallets.createWallet(UID, { name, shortName: '', type, startingBalance: n, use: null, tone: 'red', blocked: false, currency } as never);
  cash = await w('Cash', 'Cash', 200000);
  momo = await w('MoMo', 'Mobile Money', 50000);
  await settle(() => book().wallets.length === 2 && book().wallet.get(momo)!.balance === 50000);
  ids.home = await basket.createBasket(UID, bucket('Home', 'Expense', 'Monthly'), [line('Power', 30000, 10), line('Food', 60000, null, { behaviour: 'bit_by_bit', spendDays: 'every' })]);
  ids.pay = await basket.createBasket(UID, bucket('Work', 'Income', 'Monthly'), [line('Salary', 250000, 1)]);
  ids.goal = await basket.createBasket(UID, bucket('New laptop', 'Savings', 'Monthly'), []);
  for (const n of ['Power', 'Food', 'Salary']) ids[n] = book().items.find((i) => i.name === n)!.id;
});
const settle = async (done: () => boolean) => { for (let n = 0; n < 60 && !done(); n++) await new Promise((r) => setTimeout(r, 50)); assert.ok(done(), 'the save did not come back'); };
const bucket = (name: string, type: string, cadence: string, more = {}) => ({ name, description: '', deadline: null, currency: 'XAF', kind: 'Fixed', type, cadence, startMonth: LAST, ...more }) as never;
const line = (name: string, amount: number, day: number | null, more = {}) => ({ name, description: '', amount, priority: 'Medium', necessity: 'MustHave', categoryId: '', accountId: cash, dueDate: day ? on(LAST, day) : null, recurrence: { frequency: 'Monthly', interval: 1 }, ...more }) as never;

function look(more: Partial<EntryLookups> = {}): EntryLookups {
  const b = month(M).budget;
  const items: EntryItem[] = b.items.map((i) => ({ key: i.key, itemId: i.itemId, bucketId: i.bucketId, bucketName: i.bucketName, name: i.name, type: i.type, categoryId: i.categoryId, categoryName: i.categoryName, left: Math.max(0, i.available - i.actual), accountId: i.accountId }));
  const names = [...unexplainedIn(book())].map(([w, n]) => ({ id: gapId(w), walletId: w, name: 'Unexplained', amount: n }));
  return { wallets: [], items, categories: [], goals: [{ id: ids.goal, name: 'New laptop' }], debts: [], investments: [], unexplained: names, ...more };
}
const spend = (v: Partial<EntryDraft>, more?: Partial<EntryLookups>, d: { id: string } | null = null) => entry.saveEntry(UID, { ...emptyEntry(NOW, v.type ?? 'expense'), ...v }, look(more), d as never, CTX);
const newest = () => [...book().active].sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis()).at(-1)!;
const source = (id: string) => debtSourceOf(pages().debts.find((d) => d.id === id)!, pages().repayments[id] ?? [], () => null, CTX as never);
const payments = (m = M) => paymentsOf(month(m).budget, pages().debts.map((d) => source(d.id)), NOW);

test('spending on a line: the wallet, its charges, the line, its income; then edited, deleted and brought back', async () => {
  await spend({ amount: '30000', charge: '350', fromId: momo, bucketId: ids.home, itemId: ids.Power, note: 'December' });
  assert.equal(held(momo), 50000 - 30350);
  const e = newest();
  assert.equal(e.fee, 350);
  assert.deepEqual(e.forPeriods, [M]);
  // The charge is a cost, and never part of what paid the line.
  assert.equal(month(M).line('Power')!.actual, 30000);

  const stored = (await entry.readEntry(UID, e.id, 'transaction'))!;
  const { draftOfStored } = await import('../../src/entities/Money/model/entry');
  const draft = draftOfStored(stored, null);
  assert.equal(draft.charge, '350');
  const undo = await entry.saveEdit(UID, stored, { ...draft, amount: '28000', fromId: cash }, look(), CTX);
  assert.equal(held(momo), 50000);
  assert.equal(held(cash), 200000 - 28350);
  assert.equal(newest().id, e.id);
  await undo();
  assert.equal(held(momo), 50000 - 30350);

  const back = await entry.deleteEntries([e.id]);
  assert.equal(held(momo), 50000);
  assert.equal(month(M).line('Power')!.actual, 0);
  await back();
  assert.equal(month(M).line('Power')!.actual, 30000);
});

test('unplanned spending keeps what kind it was; the same entry again is noticed', async () => {
  const v = { amount: '4000', fromId: cash, notPlanned: true, why: 'could_have_waited' as const, note: 'Cinema' };
  assert.equal(entry.justSaved({ ...emptyEntry(NOW), ...v }), null);
  await spend(v);
  assert.equal(newest().unplannedWhy, 'could_have_waited');
  assert.equal(entry.justSaved({ ...emptyEntry(NOW), ...v })!.description, 'Cinema');
  const undo = await entry.linkEntryToItem(UID, newest().id, { itemId: ids.Food });
  assert.equal(newest().unplannedWhy, null);
  assert.equal(month(M).line('Food')!.actual, 4000);
  await undo();
  assert.equal(newest().unplannedWhy, 'could_have_waited');
});

test('a balance check, then the money missing is explained; what is left is accepted; and the check is taken back', async () => {
  await check.reconcileWallets(UID, { [momo]: 45000 });
  await settle(() => held(momo) === 45000);
  assert.equal(unexplainedIn(book()).get(momo), -5000);
  await spend({ amount: '3000', charge: '100', fromId: gapId(momo), notPlanned: true, note: 'Taxi' });
  // It was counted after the taxi, so it stays as counted.
  assert.equal(held(momo), 45000);
  assert.equal(unexplainedIn(book()).get(momo), -1900);
  const gap = book().active.find((e) => e.reason === 'unexplained')!;
  const undo = await check.acceptUnexplained([gap.id]);
  assert.equal(unexplainedIn(book()).size, 0);
  assert.equal(held(momo), 45000);
  await undo();
  assert.equal(unexplainedIn(book()).get(momo), -1900);
  await assert.rejects(entry.deleteEntries([gap.id]), Refused);

  // Taking the check back: what it found goes, and what was recorded since stays.
  await check.revertCheck(UID, gap.checkId!);
  await settle(() => unexplainedIn(book()).size === 0);
  assert.equal(held(momo), 50000 - 3100);
});

test('saving for a goal, and spending from a line another income pays', async () => {
  const save = await wallets.createWallet(UID, { name: 'Savings', shortName: '', type: 'Savings Account', startingBalance: 0, use: null, tone: 'red', blocked: true, currency: 'XAF' } as never);
  await settle(() => book().wallet.has(save));
  await spend({ type: 'savings', amount: '15000', fromId: cash, toId: save, goalId: ids.goal });
  assert.equal([...savedIn(book(), ids.goal).values()].reduce((a, b) => a + b, 0), 15000);
  assert.equal(held(cash), 185000);
  const plan = month(M).line('Power')!;
  const undo = await income.saveIncomePlan(UID, { month: M, scope: 'future', until: null, changes: [changeFor(plan, ids.Salary, 30000)] });
  assert.deepEqual(month(NEXT).line('Power')!.funding.map((f) => [f.lineId, f.amount]), [[ids.Salary, 30000]]);
  assert.deepEqual(month(LAST).line('Power')!.funding.filter((f) => f.lineId === ids.Salary), []);
  await spend({ amount: '30000', fromId: cash, bucketId: ids.home, itemId: ids.Power });
  assert.equal(newest().sourceItemId, ids.Salary);
  await undo();
  assert.deepEqual(month(NEXT).line('Power')!.funding, []);
});

test('a month changed, moved, skipped and closed; the past stays', async () => {
  const power = month(M).line('Power')!;
  await budget.changeMonthAmount(UID, { bucketId: ids.home, itemId: ids.Power, month: M, due: null, recurring: true, occurrences: 1, planned: 30000, currency: 'XAF' }, 36000, 'month', CTX as never);
  assert.deepEqual([LAST, M, NEXT].map((m) => month(m).line('Power')!.planned), [30000, 36000, 30000]);
  await budget.changeMonthAmount(UID, { bucketId: ids.home, itemId: ids.Power, month: NEXT, due: null, recurring: true, occurrences: 1, planned: 30000, currency: 'XAF' }, 40000, 'future', CTX as never);
  assert.deepEqual([LAST, M, NEXT, shift(2)].map((m) => month(m).line('Power')!.planned), [30000, 36000, 40000, 40000]);
  const src = pages().itemsByBucket[ids.home].find((i) => i.id === ids.Power)!;
  await budget.moveItemDates(UID, ids.home, [src as never], M, 20, 'future', null);
  assert.equal(month(NEXT).line('Power')!.dueDates[0].getDate(), 20);
  assert.equal(month(LAST).line('Power')!.dueDates[0].getDate(), 10);
  await budget.skipMonth(UID, ids.home, [ids.Power, ids.Food], NEXT);
  assert.equal(month(NEXT).line('Power'), null);
  await budget.unskipMonth(UID, ids.home, [ids.Power, ids.Food], NEXT);
  assert.equal(month(NEXT).line('Power')!.planned, 40000);
  await budget.closeBasketMonth(UID, ids.home, M, 'Enough');
  assert.ok(Object.keys(pages().buckets.find((b) => b.id === ids.home)!.closedMonths ?? {}).includes(M));
  await budget.reopenBasketMonth(UID, ids.home, M);
  assert.equal(Object.keys(pages().buckets.find((b) => b.id === ids.home)!.closedMonths ?? {}).length, 0);
  assert.ok(power);
});

test('plan moved between lines, a wallet counted on, and an overspend explained', async () => {
  await budget.saveMoves(UID, [{ month: M, from: { kind: 'item', bucketId: ids.home, itemId: ids.Food, month: M }, to: { kind: 'item', bucketId: ids.home, itemId: ids.Power, month: M }, amount: 5000 } as never], 'cover_overspend' as never, CTX as never);
  assert.deepEqual([month(M).line('Food')!.available, month(M).line('Power')!.available], [55000, 35000]);
  await budget.undoMoves(UID, pages().allocations.map((a) => a.id));
  assert.deepEqual([month(M).line('Food')!.available, month(M).line('Power')!.available], [60000, 30000]);
  await budget.countOnWallet(UID, cash, NEXT, 10000, [{ place: { kind: 'item', bucketId: ids.home, itemId: ids.Power, month: NEXT } as never, room: 30000 }], CTX as never);
  const a = pages().allocations.find((x) => !x.revertedAt)!;
  assert.deepEqual(a.from, { kind: 'savings', accountId: cash });
  await budget.explainOverspend(UID, { bucketId: ids.home, itemId: ids.Power, month: M, over: 2000, toCover: 0 }, { later: false, avoidability: 'unavoidable' as never, note: 'Cold month' }, null, CTX as never);
  assert.equal(pages().justifications.length, 1);
  const s = await budget.settleMove(UID, { fromId: cash, toId: momo, month: M, amount: 100, how: 'other' as never });
  await settle(() => Boolean(openLedger().book.months.find((m) => m.id === M)?.settled?.length));
  await budget.unsettleMove(UID, [s]);
});

test('payments: several paid at once and undone, one put off inside the month and into the next', async () => {
  const p = payments().find((x) => x.name === 'Power' && !x.paid)!;
  const r = await pay.payAll(UID, [{ payment: p, walletId: cash }], NOW, CTX as never);
  assert.deepEqual([r.paid.length, r.problem], [1, null]);
  assert.equal(held(cash), 170000);
  await r.undo();
  assert.equal(held(cash), 200000);
  const inside = await pay.postponePayment(UID, p, on(M, 25));
  assert.equal(month(M).line('Power')!.dueDates[0].getDate(), 25);
  await inside();
  const out = await pay.postponePayment(UID, p, on(NEXT, 3));
  assert.equal(month(M).line('Power'), null);
  const next = month(NEXT).budget.items.filter((i) => i.name === 'Power').map((i) => i.planned).sort();
  assert.deepEqual(next, [30000, 30000]);
  await out();
  assert.equal(month(NEXT).budget.items.filter((i) => i.name === 'Power').length, 1);
  const closed = await pay.closePayment(UID, p);
  assert.equal(payments().filter((x) => x.name === 'Power' && !x.paid).length, 0);
  await closed();
});

test('money owed: borrowed, planned, paid in part, paid, and settled for less', async () => {
  const id = await debt.addDebt(UID, { side: 'owe', amount: 90000, name: 'Roof', lender: 'Kofi', date: NOW, walletId: cash, repayBy: null, notes: '', interest: null, plan: { amount: 30000, interval: 'monthly', first: on(NEXT, 5), walletId: cash } }, CTX as never);
  assert.equal(held(cash), 290000);
  let s = source(id);
  assert.deepEqual([s.balance, s.principal, s.plan?.amount, s.plan?.nextPaymentDate.getDate()], [90000, 90000, 30000, 5]);
  const undo = await debt.payDebt(UID, id, { amount: 30000, date: NOW, walletId: momo, note: '', scheduledId: null, planned: true, charge: 300 });
  assert.equal(held(momo), 50000 - 30300);
  s = source(id);
  assert.equal(s.balance, 60000);
  assert.equal(s.plan?.nextPaymentDate.getMonth(), on(shift(2), 5).getMonth());
  await undo();
  assert.equal(source(id).balance, 90000);

  await debt.planRepayment(UID, id, { date: on(NEXT, 20), amount: 20000, walletId: cash });
  const dated = source(id).scheduled[0];
  await debt.payDebt(UID, id, { amount: 12000, date: NOW, walletId: cash, note: '', scheduledId: dated.id, planned: false });
  // Paid in part, it is still planned for the rest.
  assert.deepEqual([source(id).scheduled[0].amount, source(id).balance], [8000, 78000]);
  const back = await debt.closeDebt(UID, id, { way: 'less', side: 'owe', amount: 70000, date: NOW, walletId: cash });
  s = source(id);
  assert.deepEqual([s.balance, s.status], [0, 'cancelled']);
  assert.equal(debtFigures(book(), id, today).left, 0);
  assert.equal(payments(NEXT).filter((p) => p.kind === 'debt').length, 0);
  await back();
  assert.equal(source(id).balance, 78000);
  await debt.removeDebt(UID, id);
  assert.equal(pages().debts.length, 0);
  assert.ok(book().active.some((e) => e.description === 'Loan received: Roof'));
});

test('money lent, an old debt, everything back by a day, and a debt edited', async () => {
  const id = await debt.addDebt(UID, { side: 'owed', amount: 25000, name: 'Shoes', lender: 'Esi', date: NOW, walletId: cash, repayBy: on(NEXT, 15), notes: '', interest: null, plan: null }, CTX as never);
  assert.equal(held(cash), 175000);
  const all = source(id).scheduled[0];
  assert.deepEqual([all.amountMode, all.amount, all.date.getDate()], ['everything', null, 15]);
  await debt.payDebt(UID, id, { amount: 10000, date: NOW, walletId: momo, note: '', scheduledId: null, planned: false });
  assert.deepEqual([source(id).balance, source(id).scheduled[0].amountMode, held(momo)], [15000, 'everything', 60000]);
  await debt.editDebt(UID, id, { side: 'owed', amount: 27000, name: 'Shoes', lender: 'Esi', date: NOW, walletId: cash, repayBy: on(NEXT, 18), notes: 'Blue', interest: null, plan: null }, CTX as never);
  assert.deepEqual([source(id).balance, source(id).scheduled[0].date.getDate(), held(cash)], [17000, 18, 173000]);
  await debt.payDebt(UID, id, { amount: 17000, date: NOW, walletId: momo, note: '', scheduledId: source(id).scheduled[0].id, planned: false });
  assert.equal(source(id).balance, 0);

  const old = await debt.addDebt(UID, { side: 'owe', amount: 40000, name: 'Before', lender: '', date: on(LAST, 3), walletId: null, repayBy: null, notes: '', interest: { rate: 10, ratePeriod: 'month', method: 'simple' } as never, plan: null }, CTX as never);
  assert.equal(held(cash), 173000);
  assert.ok(source(old).balance >= 40000);
});

test('a loan expected: what it pays for, that it came, and one that did not', async () => {
  const id = await debt.addExpectedLoan(UID, { amount: 50000, name: '', lender: 'Bank', date: on(NEXT, 2), walletId: cash, confirmed: false, notes: '', picks: [{ itemId: ids.Power } as never] }, CTX as never);
  assert.equal(source(id).expected!.amount, 50000);
  assert.deepEqual(month(NEXT).line('Power')!.funding.map((f) => f.lineId), [`debt:${id}`]);
  await debt.loanCameIn(UID, id, { amount: 48000, date: NOW, accountId: cash });
  assert.deepEqual([source(id).status, source(id).balance, held(cash)], ['active', 48000, 248000]);
  const no = await income.addLoanForecast(UID, { amount: 30000, date: on(NEXT, 4), walletId: cash, confidence: 'uncertain', changes: [], lender: 'Cousin', repayments: [{ date: on(shift(2), 4), amount: 15000 }, { date: on(shift(3), 4), amount: 15000 }] }, CTX as never);
  const nid = no.slice(5);
  assert.equal(source(nid).expected!.repayments!.length, 2);
  await income.forecastArrived(UID, { debtId: nid, id: no, name: 'Cousin', expectedOn: on(NEXT, 4), repayments: source(nid).expected!.repayments! }, { amount: 20000, date: NOW, walletId: cash }, { items: [], changes: [] });
  assert.deepEqual(source(nid).scheduled.map((x) => x.amount), [15000, 5000]);
});

test('other money that might come: later, arrived, not coming; an income stopped, edited and deleted', async () => {
  const plan = month(NEXT).line('Power')!;
  const id = await income.addIncomeForecast(UID, { name: 'Bonus', amount: 20000, date: on(NEXT, 12), walletId: cash, confidence: 'likely', changes: [changeFor(plan, income.NEW_LINE, 20000)] }, CTX as never);
  assert.equal(pages().incomeLines.find((l) => l.id === id)!.forecast?.confidence, 'likely');
  assert.ok(month(NEXT).line('Power')!.funding.some((f) => f.lineId === id));
  await income.forecastLater(UID, { debtId: null, id, expectedOn: on(NEXT, 12) }, on(shift(2), 1), [month(NEXT).line('Power')!]);
  assert.ok(!month(NEXT).line('Power')!.funding.some((f) => f.lineId === id));
  await income.forecastArrived(UID, { debtId: null, id, name: 'Bonus', expectedOn: on(shift(2), 1), repayments: [] }, { amount: 21000, date: NOW, walletId: cash }, { items: [], changes: [] });
  assert.equal(held(cash), 221000);
  assert.equal(newest().sourceItemId, id);
  await assert.rejects(income.deleteIncome(UID, { id, bucketId: null }), Refused);

  const no = await income.addIncomeForecast(UID, { name: 'Prize', amount: 9000, date: on(NEXT, 12), walletId: cash, confidence: 'uncertain', changes: [] }, CTX as never);
  await income.forecastNotComing(UID, { debtId: null, id: no, expectedOn: on(NEXT, 12) }, { changes: [], takeOut: false });
  assert.equal(pages().incomeLines.find((l) => l.id === no)!.forecast?.state, 'not_happened');

  const undo = await income.stopIncome(UID, { id: ids.Salary, bucketId: ids.pay, amount: 250000 }, M);
  assert.equal(month(NEXT).line('Salary'), null);
  await undo();
  assert.equal(month(NEXT).line('Salary')!.planned, 250000);
  await income.editIncomeLine(UID, no, { name: 'Prize money', amount: 8000, often: 'month', expectedOn: on(M, 9), walletId: momo });
  assert.equal(book().item.get(no)!.name, 'Prize money');
  await income.deleteIncome(UID, { id: no, bucketId: null });
  assert.ok(!pages().incomeLines.some((l) => l.id === no));
});

test('an investment: money in, returns, a missed one, its schedule, its own returns put back, closed', async () => {
  const id = await invest.addInvestment(UID, { name: 'Shop', runBy: 'Yaw', notes: '', amount: 60000, startDate: on(LAST, 1), walletId: cash, endDate: null, capitalBackOn: null, already: null, plan: { mode: 'percent', value: 10, every: 'month', first: on(LAST, 15), from: on(LAST, 15), walletId: momo }, settled: [], missed: [] } as never, CTX as never);
  assert.equal(held(cash), 140000);
  const v = () => pages().investments.find((x) => x.id === id)!;
  assert.equal(v().plan!.value, 6000);
  await invest.recordReturn(UID, { id, name: 'Shop' }, { amount: 6000, date: NOW, walletId: momo, note: '', due: `${LAST}-15` });
  assert.equal(held(momo), 56000);
  const undo = await invest.markMissed(UID, id, `${M}-15`);
  assert.deepEqual(v().missed, [`${M}-15`]);
  await undo();
  assert.deepEqual(v().missed, []);
  await invest.putMoreIn(UID, { id, name: 'Shop' }, 'reinvested', { amount: 2000, date: NOW, walletId: momo, note: '' });
  assert.equal(pages().transactions.find((t) => t.id === newest().id)!.investmentPart, 'reinvested');
  await invest.saveSchedule(UID, id, { amounts: [{ from: `${NEXT}-03`, amount: 5000 }], every: 'month', first: on(NEXT, 3), walletId: cash } as never, [], CTX as never, 'XAF');
  assert.equal(v().putPlan!.amounts[0].amount, 5000);
  const close = await invest.closeInvestment(UID, { id, name: 'Shop' }, { way: 'sold', amount: 70000, date: NOW, walletId: cash });
  assert.equal(v().closed!.way, 'sold');
  assert.equal(held(cash), 210000);
  const f = investmentFigures(book(), id);
  assert.equal(f.putIn, 62000);
  await close();
  assert.equal(v().closed, null);

  // An income that was really this investment's returns.
  await spend({ type: 'income', amount: '6000', toId: cash, bucketId: ids.pay, itemId: ids.Salary });
  const moved = await income.joinIncomeIntoInvestment(UID, { id: ids.Salary, bucketId: ids.pay }, id, { answers: new Map([[newest().id, `${M}-15`]]), from: NEXT, plan: [] });
  assert.equal(moved.moved, 1);
  assert.ok(pages().transactions.filter((t) => t.linkedInvestmentId === id && t.investmentDue === `${M}-15`).length === 1);
  await spend({ amount: '9000', fromId: cash, notPlanned: true, note: 'Seeds' });
  const made = await invest.investmentFromExpense(UID, { id: newest().id, date: NOW }, { name: 'Farm', runBy: '', notes: '', plan: null }, CTX as never);
  assert.equal(investmentFigures(book(), made.id).putIn, 9000);
});

test('an income turned into an investment, and undone', async () => {
  await spend({ type: 'income', amount: '250000', toId: cash, bucketId: ids.pay, itemId: ids.Salary });
  const paid = newest().id;
  const plan = month(NEXT).line('Power')!;
  await income.saveIncomePlan(UID, { month: NEXT, scope: 'future', until: null, changes: [changeFor(plan, ids.Salary, 30000)] });
  const r = await income.turnIntoInvestment(UID, { id: ids.Salary, bucketId: ids.pay, amount: 250000 }, { draft: { name: 'Cab', runBy: '', notes: '', amount: 900000, startDate: on(LAST, 1), walletId: null, endDate: null, capitalBackOn: null, already: { returned: 0 }, plan: { mode: 'fixed', value: 250000, every: 'month', first: on(M, 1), from: on(M, 1), walletId: cash } } as never, countPast: true, answers: new Map([[paid, `${M}-01`]]), from: NEXT, plan: [month(NEXT).line('Power')!] }, CTX as never);
  assert.equal(pages().transactions.find((t) => t.id === paid)!.linkedInvestmentId, r.id);
  assert.deepEqual(month(NEXT).line('Power')!.funding.map((f) => f.lineId), [`investment:${r.id}`]);
  assert.equal(month(NEXT).line('Salary'), null);
  await r.undo();
  assert.equal(pages().investments.length, 0);
  assert.equal(month(NEXT).line('Salary')!.planned, 250000);
  assert.deepEqual(month(NEXT).line('Power')!.funding.map((f) => f.lineId), [ids.Salary]);
  assert.equal(book().entries.find((e) => e.id === paid)!.sourceItemId, ids.Salary);
});

test('lines joined, archived, deleted and brought back; a payment linked; a basket archived and restored', async () => {
  const extra = await basket.saveBasketItem(UID, ids.home, 'Fixed', null, line('Electricity', 30000, 10));
  await spend({ amount: '30000', fromId: cash, notPlanned: true, note: 'Power bill' });
  const e = newest().id;
  const undo = await linkPayment(UID, e, { item: { bucketId: ids.home, itemId: extra }, income: 'plan' });
  await undo();
  assert.equal(newest().forItemId, null);
  await linkPayment(UID, e, { item: { bucketId: ids.home, itemId: extra }, income: ids.Salary });
  assert.equal(newest().sourceItemId, ids.Salary);
  await joinItems(UID, ids.home, ids.Power, extra);
  assert.equal(month(M).line('Power')!.actual, 30000);
  assert.equal(month(M).line('Electricity'), null);
  await assert.rejects(basket.removeBasketItem(UID, ids.home, ids.Power), Refused);
  assert.equal(await item.deleteItem(UID, ids.home, ids.Power), 'hidden');
  await item.showItem(UID, ids.home, ids.Power);
  const back = await item.archiveItem(UID, ids.home, ids.Power, M);
  assert.equal(month(NEXT).line('Power'), null);
  await back();
  assert.ok(month(NEXT).line('Power'));
  await basket.deleteBasket(UID, ids.home);
  assert.ok(pages().buckets.find((b) => b.id === ids.home)!.archived);
  await basket.undoDeleteBasket(UID, ids.home);
  await basket.saveBasketItem(UID, ids.home, 'Fixed', ids.Food, line('Food and drink', 65000, null));
  assert.equal(month(M).line('Food and drink')!.planned, 65000);
  // How it is spent was not asked this time, so it stays.
  assert.equal(book().item.get(ids.Food)!.behaviour.at(-1)!.is, 'bit_by_bit');
});

test('a wallet deleted and brought back; money exchanged; a statement imported and taken out', async () => {
  const done = await wallets.deleteWallet(UID, { walletId: momo, walletName: 'MoMo', balance: 50000, toWalletId: cash, recordAsExpense: false, payments: [] });
  assert.equal(held(cash), 250000);
  await done.undo();
  assert.equal(held(momo), 50000);

  const eur = await wallets.createWallet(UID, { name: 'Euros', shortName: '', type: 'Cash', startingBalance: 0, use: null, tone: 'red', blocked: false, currency: 'EUR' } as never);
  await settle(() => book().wallet.has(eur));
  await openLedger().store.saveRates(today, { EUR: 655.957 }, 'market');
  await recordExchange(UID, { date: NOW, fromAccountId: cash, fromAmount: 66000, fromCurrency: 'XAF', toAccountId: eur, toAmount: 100, toCurrency: 'EUR' }, CTX as never);
  assert.deepEqual([held(cash), held(eur)], [134000, 100]);
  await spend({ amount: '10', fromId: eur, notPlanned: true, note: 'Tea' });
  // It keeps what the euros cost, not the day's rate.
  assert.deepEqual([newest().rateToBase, newest().rateSource], [660, 'own']);

  const rows = Array.from({ length: 70 }, (_, n) => ({ line: n + 2, importId: `i${n}`, day: `${LAST}-${pad((n % 27) + 1)}`, minutes: null, name: `Row ${n}`, note: '', amount: 100, direction: n % 7 ? 'Outflow' : 'Inflow', walletId: n % 2 ? cash : momo, categoryId: null })) as never[];
  const batch = await csv.importRows(UID, rows, CTX as never);
  assert.equal(book().active.filter((e) => e.batchId === batch).length, 70);
  assert.equal((await csv.existingEntries(UID, [`${LAST}-01`, `${LAST}-28`])).filter((e) => e.importId).length, 70);
  await csv.undoImport(UID, batch);
  assert.deepEqual([held(cash), held(momo)], [134000, 50000]);
});
void round;

test('lent from New entry, and spending that turns out to be money lent: neither is spending', async () => {
  await spend({ type: 'expense', amount: '7000', charge: '100', fromId: momo, borrowed: true, lender: 'Kofi', repayBy: today });
  await settle(() => held(momo) === 42900);
  const kofi = pages().debts.find((d) => d.name === 'Loan to Kofi')!;
  assert.deepEqual([kofi.direction, kofi.currentBalance, newest().fee], ['owed', 7000, 100]);
  const spent = () => month(M).budget.flows;
  assert.deepEqual([spent().spent, spent().unplannedSpent, spent().lent], [100, 0, 7000]);

  await spend({ type: 'expense', amount: '5000', fromId: cash, notPlanned: true, why: 'could_have_waited', note: 'For Esi' });
  await settle(() => held(cash) === 195000);
  const id = newest().id;
  assert.equal(spent().unplannedSpent, 5000);
  const was = (await entry.readEntry(UID, id, 'transaction'))!;
  const undo = await entry.saveEdit(UID, was, { ...emptyEntry(NOW, 'expense'), amount: '5000', note: 'For Esi', fromId: cash, notPlanned: true, borrowed: true, lender: 'Esi' }, look(), CTX);
  await settle(() => pages().debts.some((d) => d.name === 'Loan to Esi'));
  assert.deepEqual([held(cash), spent().unplannedSpent, spent().lent, book().active.find((e) => e.id === id)!.unplannedWhy], [195000, 0, 12000, null]);
  await undo();
  await settle(() => !pages().debts.some((d) => d.name === 'Loan to Esi'));
  assert.equal(spent().unplannedSpent, 5000);

  // Kofi gives it back: not income.
  const before = month(M).budget.actualIncome;
  await debt.payDebt(UID, kofi.id, { amount: 7000, date: NOW, occurredAt: NOW, note: '', walletId: momo, scheduledId: null, planned: false, charge: 0 } as never, CTX);
  await settle(() => held(momo) === 49900);
  assert.deepEqual([month(M).budget.actualIncome, spent().lentBack], [before, 7000]);
});
