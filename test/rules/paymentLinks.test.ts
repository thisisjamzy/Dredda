// Payments linked to the plan they paid for, and an income's whole past
// brought into an investment, through the real Firestore code and
// firestore.rules, on the emulator (npm run test:rules; a demo- project,
// never a real one). Every figure here is made up.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { connectFirestoreEmulator, getDoc, getDocs, query, Timestamp, updateDoc, type Query } from 'firebase/firestore';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { monthBudgetFrom } from '../../src/core/shared/hooks/useMonthBudget';
import { monthTotals } from '../../src/core/shared/budget/monthTotals';
import { recordRepayment } from '../../src/core/shared/firestore/aggregation';
import { saveScheduledRepayment } from '../../src/core/shared/firestore/debtSchedule';
import { accountRef, accountsRef, bucketLineItemRef, bucketLineItemsRef, bucketsRef, categoriesRef, debtRef, incomeLinesRef, investmentRef, investmentsRef, transactionRef, transactionsRef, transfersRef } from '../../src/core/shared/firestore/refs';
import type { FirestoreBucketLineItem } from '../../src/core/shared/firestore/types';
import { createBasket } from '../../src/entities/Money/api/basketWrites';
import { addDebt, payDebt } from '../../src/entities/Money/api/debtWrites';
import { createWallet } from '../../src/entities/Money/api/walletWrites';
import { saveEntry } from '../../src/entities/Money/api/entryWrites';
import { saveIncomePlan, turnIntoInvestment } from '../../src/entities/Money/api/incomeWrites';
import { addInvestment, catchUpReturns } from '../../src/entities/Money/api/investmentWrites';
import { linkPayment, linkPayments } from '../../src/entities/Money/api/paymentLinkWrites';
import { investmentSourceOf } from '../../src/entities/Money/api/useInvestments';
import { emptyEntry, type EntryLookups } from '../../src/entities/Money/model/entry';
import { incomePage } from '../../src/entities/Money/model/incomePage';
import { changeFor } from '../../src/entities/Money/model/incomePlanning';
import { investmentView } from '../../src/entities/Money/model/investments';
import { expectedDays } from '../../src/entities/Money/model/pastReturns';
import { suggestLinks } from '../../src/entities/Money/model/paymentLinks';
import { ensureUserDoc } from '../../src/entities/Session/api/ensureUserDoc';

const PROJECT = 'demo-dredda-links';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const UID = 'alice';
const ctx = { base: 'XAF', display: 'XAF', rates: {} };

before(() => {
  initializeApp({ projectId: PROJECT, apiKey: 'test' });
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(getFirebaseFirestore(), host, Number(port), { mockUserToken: { user_id: UID, sub: UID } });
});

let wallet = '';
/** The same save twice in a few seconds counts as one (writeGuard), so each test's baskets have their own names. */
let round = 0;
beforeEach(async () => {
  round += 1;
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await ensureUserDoc({ uid: UID, email: 'alice@dredda.test', displayName: 'Alice' } as User);
  wallet = await createWallet(UID, { name: 'Everyday', shortName: '', type: 'Bank Account', startingBalance: 500000, use: null, tone: 'red', blocked: false, currency: 'XAF' } as Parameters<typeof createWallet>[1]);
  const basket = (name: string, type: 'Income' | 'Expense', cadence: string) => ({ name: `${name} ${round}`, description: '', deadline: null, currency: 'XAF', kind: 'Variable', type, cadence }) as Parameters<typeof createBasket>[1];
  const item = (name: string, amount: number, due: Date, monthly: boolean, categoryType: string) => ({ name, description: '', amount, priority: 'Medium', necessity: 'Need', categoryId: null, categoryType, accountId: wallet, dueDate: due, recurrence: monthly ? { frequency: 'Monthly', interval: 1 } : null }) as unknown as Parameters<typeof createBasket>[2][number];
  await createBasket(UID, basket('Rent from tenant', 'Income', 'Monthly'), [item('Tenant', 40000, new Date(2026, 10, 5), true, 'Income')]);
  await createBasket(UID, basket('Home', 'Expense', 'Monthly'), [item('Power', 30000, new Date(2026, 10, 10), true, 'Expense')]);
  await createBasket(UID, basket('Repairs', 'Expense', 'Once'), [item('New roof', 100000, new Date(2027, 0, 12), false, 'Expense')]);
});

const all = async <T,>(q: Query<T>) => (await getDocs(query(q))).docs.map((d) => ({ ...d.data(), id: d.id }) as T);
async function budgetOf(month: string) {
  const buckets = await all(bucketsRef(UID));
  const itemsByBucket: Record<string, FirestoreBucketLineItem[]> = {};
  for (const b of buckets) itemsByBucket[b.id] = await all(bucketLineItemsRef(UID, b.id));
  const txs = await all(transactionsRef(UID));
  const budget = monthBudgetFrom({ month, buckets, itemsByBucket, transactions: txs.filter((t) => t.month === month), transfers: await all(transfersRef(UID)).then((l) => l.filter(() => false)), linkedEver: txs.filter((t) => t.bucketItem), allocations: [], justifications: [], accounts: await all(accountsRef(UID)), categories: await all(categoriesRef(UID)), incomeLines: await all(incomeLinesRef(UID)), investments: await all(investmentsRef(UID)), invested: txs.filter((t) => t.linkedInvestmentId), ctx });
  return { budget, totals: monthTotals(budget, new Date(2026, 11, 15)), find: (name: string) => budget.items.find((i) => i.name === name)! };
}
const balance = async () => (await getDoc(accountRef(UID, wallet))).data()!.currentBalance;
const look = (items: unknown[]) => ({ wallets: [], items, categories: [], goals: [], debts: [], unplanned: { total: 0, emergency: 0 } }) as unknown as EntryLookups;

// ---- Payments recorded without their plan (James, 22 December 2026) ----

const DEC = (d: number) => new Date(2026, 11, d);
/** A made-up copy of the case reported: a van loan paid back out of a bigger loan. */
async function vanLoan(repay = 120000) {
  const big = await addDebt(UID, { side: 'owe', amount: 900000, name: 'Long loan', lender: 'Bank', date: DEC(19), walletId: wallet, repayBy: null, notes: '', interest: null, plan: null }, ctx);
  const van = await addDebt(UID, { side: 'owe', amount: 240000, name: 'Van loan', lender: 'Garage', date: new Date(2026, 9, 1), walletId: wallet, repayBy: null, notes: '', interest: null, plan: null }, ctx);
  await saveScheduledRepayment(UID, van, { date: DEC(21), amountMode: 'set', amount: repay, paidFrom: { kind: 'account', accountId: wallet }, automation: 'off', note: '' }, String);
  const line = `debt:${big}`;
  const b = await budgetOf('2026-12');
  const item = b.budget.items.find((i) => i.name.startsWith('Van loan'))!;
  await saveIncomePlan(UID, { month: '2026-12', scope: 'month', until: null, changes: [changeFor(item, line, repay)] });
  return { van, line, itemId: item.itemId };
}
async function pageOf(line: string, month = '2026-12') {
  const { budget } = await budgetOf(month);
  const transactions = (await all(transactionsRef(UID))).filter((t) => t.month === month);
  return { v: incomePage(line, { month, now: new Date(2026, 11, 22, 10), budget, entries: { transactions, transfers: [] }, wallets: [], fmt: String })!, matches: suggestLinks(budget, transactions, { lineId: line }) };
}
const scheduleOf = async (id: string) => (await getDoc(debtRef(UID, id))).data()!.paymentPlan.scheduled!;

test('a repayment recorded on the debt counts for the plan and the income it was planned from', async () => {
  const { van, line } = await vanLoan();
  const undo = await payDebt(UID, van, { amount: 120000, date: DEC(20), walletId: wallet, note: '', scheduledId: null, planned: false }, ctx);
  const { v, matches } = await pageOf(line);
  assert.deepEqual([v.uses[0].spent, v.spentOffPlan, v.left, matches.length], [120000, 0, 780000, 0]);
  assert.ok((await scheduleOf(van))[0].repaymentId);
  await undo(UID);
  assert.equal((await pageOf(line)).v.uses[0].spent, 0);
  assert.equal((await scheduleOf(van))[0].repaymentId, null);
});

test('part of a planned repayment counts too, and the plan stays open until the rest is paid', async () => {
  const { van, line } = await vanLoan();
  await payDebt(UID, van, { amount: 50000, date: DEC(18), walletId: wallet, note: '', scheduledId: null, planned: false }, ctx);
  assert.equal((await pageOf(line)).v.uses[0].spent, 50000);
  assert.equal((await scheduleOf(van))[0].repaymentId, null);
  await payDebt(UID, van, { amount: 70000, date: DEC(20), walletId: wallet, note: 'rest', scheduledId: null, planned: false }, ctx);
  assert.equal((await pageOf(line)).v.uses[0].spent, 120000);
  assert.ok((await scheduleOf(van))[0].repaymentId);
});

test('the same from New entry', async () => {
  const { van, line } = await vanLoan();
  const debt = { ...(await getDoc(debtRef(UID, van))).data()!, id: van };
  await saveEntry(UID, { ...emptyEntry(DEC(20), 'debt'), amount: '120000', fromId: wallet, debtId: van }, look([]), debt, ctx);
  assert.equal((await pageOf(line)).v.uses[0].spent, 120000);
});

test('an old repayment that missed its plan is offered, linked, and taken back exactly as it was', async () => {
  const { van, line } = await vanLoan();
  const debt = { ...(await getDoc(debtRef(UID, van))).data()!, id: van };
  const made = await recordRepayment(UID, debt, { amount: 120000, date: DEC(20), notes: '', method: 'manual', accountId: wallet, categoryId: null }, ctx);
  const id = made.transactionId!;
  const start = await balance();
  for (const shape of ['no item'] as const) {
    const before = [await getDoc(transactionRef(UID, id)), await getDoc(debtRef(UID, van))].map((d) => d.data());
    const old = await pageOf(line);
    assert.equal(old.v.uses[0].spent, 0, shape);
    assert.deepEqual(old.matches.map((m) => m.id), [id], shape);

    const undo = await linkPayments(UID, old.matches.map((m) => ({ id: m.id, item: { bucketId: m.bucketId, itemId: m.itemId } })), ctx);
    const now = await pageOf(line);
    assert.deepEqual([now.v.uses[0].spent, now.v.left, now.matches.length], [120000, 780000, 0], shape);
    assert.equal((await scheduleOf(van))[0].repaymentId, made.repaymentId);
    assert.equal(await balance(), start);

    await undo(UID);
    const after = [await getDoc(transactionRef(UID, id)), await getDoc(debtRef(UID, van))].map((d) => d.data());
    assert.deepEqual(after, before, shape);
    assert.equal((await pageOf(line)).v.uses[0].spent, 0, shape);
  }
});

test('what Dreda saved on a loan\'s item as "not from an income" counts for the loan with nothing linked', async () => {
  const { van, line, itemId } = await vanLoan();
  const debt = { ...(await getDoc(debtRef(UID, van))).data()!, id: van };
  const made = await recordRepayment(UID, debt, { amount: 120000, date: DEC(20), notes: '', method: 'manual', accountId: wallet, categoryId: null }, ctx);
  const id = made.transactionId!;
  await updateDoc(transactionRef(UID, id), { bucketItem: { bucketId: 'debt-repayments', itemId }, fundingLineId: null, fundingSource: 'user' });
  await updateDoc(bucketLineItemRef(UID, 'debt-repayments', itemId), { payments: [{ id, kind: 'expense', amount: 120000, date: Timestamp.fromDate(DEC(20)) }], actualAmount: 120000 });
  const p = await pageOf(line);
  assert.deepEqual([p.v.uses[0].spent, p.v.spentOffPlan, p.matches.length], [120000, 0, 0]);
  // Said in Dredda, "not from an income" is kept, and is not offered again.
  const undo = await linkPayment(UID, id, { item: { bucketId: 'debt-repayments', itemId }, income: null }, ctx);
  const q = await pageOf(line);
  assert.deepEqual([q.v.uses[0].spent, q.matches.length], [0, 0]);
  await undo(UID);
  assert.equal((await pageOf(line)).v.uses[0].spent, 120000);
});

test('a payment can be put on another income by hand, or on none', async () => {
  const { van, line } = await vanLoan();
  await payDebt(UID, van, { amount: 120000, date: DEC(20), walletId: wallet, note: '', scheduledId: null, planned: false }, ctx);
  const t = (await all(transactionsRef(UID))).find((x) => x.isDebtRepayment)!;
  const tenant = (await budgetOf('2026-12')).find('Tenant').itemId;
  await linkPayment(UID, t.id, { item: null, income: tenant }, ctx);
  assert.deepEqual([(await pageOf(tenant)).v.spentOffPlan, (await pageOf(line)).v.spent, (await scheduleOf(van))[0].repaymentId], [120000, 0, null]);
  await linkPayment(UID, t.id, { item: null, income: null }, ctx);
  assert.equal((await pageOf(tenant)).v.spent, 0);
});

test('an income becomes an investment with its whole past: recorded, added, missed and owed', async () => {
  const b = await budgetOf('2026-12');
  const tenant = b.find('Tenant');
  await saveEntry(UID, { ...emptyEntry(new Date(2026, 10, 5), 'income'), amount: '40000', toId: wallet, bucketId: tenant.bucketId, itemId: tenant.itemId }, look([{ ...tenant, categoryId: null }]), null, ctx);
  const receipt = (await all(transactionsRef(UID))).find((t) => t.type === 'Income')!;
  const start = await balance();
  const made = await turnIntoInvestment(
    UID,
    { id: tenant.itemId, bucketId: tenant.bucketId, amount: 40000 },
    {
      draft: { name: 'Room', runBy: '', notes: '', amount: 600000, startDate: new Date(2026, 7, 1), walletId: null, endDate: null, capitalBackOn: null, already: { returned: 0 }, plan: { mode: 'fixed', value: 40000, every: 'month', first: new Date(2026, 7, 5), from: new Date(2026, 7, 5), walletId: wallet }, missed: ['2026-08-05'], settled: [{ due: '2026-09-05', amount: 40000 }] },
      countPast: true,
      answers: new Map([[receipt.id, '2026-11-05']]),
      add: [{ due: '2026-10-05', amount: 35000, date: new Date(2026, 9, 5), walletId: wallet }],
      from: '2027-01',
      plan: [],
    },
    ctx,
  );
  const view = async () => {
    const doc = { ...(await getDoc(investmentRef(UID, made.id))).data()!, id: made.id };
    const txs = (await all(transactionsRef(UID))).filter((t) => t.linkedInvestmentId === made.id);
    return investmentView(investmentSourceOf(doc, txs, (n) => n, ctx), new Date(2026, 11, 22, 10));
  };
  const v = await view();
  assert.deepEqual([v.returned, v.left, v.overdue.map((e) => e.key)], [115000, 485000, ['2026-12-05']]);
  assert.equal(await balance(), start + 35000);

  // December's late one turns out to be in the wallet already.
  const back = await catchUpReturns(UID, v, { add: [], settled: [{ due: '2026-12-05', amount: 40000 }], missed: [] }, ctx);
  assert.deepEqual([(await view()).returned, (await view()).overdue.length, await balance()], [155000, 0, start + 35000]);
  await back(UID);
  assert.equal((await view()).overdue.length, 1);

  await made.undo(UID);
  assert.equal(await balance(), start);
  assert.equal((await getDoc(investmentRef(UID, made.id))).exists(), false);
  assert.equal((await getDoc(transactionRef(UID, receipt.id))).data()!.linkedInvestmentId, null);
});

test('sixty past weekdays are added to a wallet together, and all come back out', async () => {
  const id = await addInvestment(UID, { name: 'Bikes', runBy: '', notes: '', amount: 500000, startDate: new Date(2026, 8, 1), walletId: null, endDate: null, capitalBackOn: null, already: { returned: 0 }, plan: { mode: 'fixed', value: 5000, every: 'weekday', first: new Date(2026, 8, 1), from: new Date(2026, 8, 1), walletId: wallet } }, ctx);
  const start = await balance();
  const add = expectedDays(new Date(2026, 8, 1), 'weekday', new Date(2026, 10, 23)).slice(0, 60).map((d) => ({ due: d.key, amount: 5000, date: d.date, walletId: wallet }));
  assert.equal(add.length, 60);
  const undo = await catchUpReturns(UID, { id, name: 'Bikes' }, { add, settled: [], missed: [] }, ctx);
  assert.equal(await balance(), start + 300000);
  assert.equal((await all(transactionsRef(UID))).filter((t) => t.linkedInvestmentId === id).length, 60);
  await undo(UID);
  assert.equal(await balance(), start);
});
