// Income from end to end, through the real Firestore code and
// firestore.rules, on the emulator (npm run test:rules; a demo- project,
// never a real one): plan an income, note a loan and other money that might
// come in, record what arrives, spend outside the plan, and make an income an
// investment.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { connectFirestoreEmulator, getDoc, getDocs, query, type Query } from 'firebase/firestore';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { monthBudgetFrom } from '../../src/core/shared/hooks/useMonthBudget';
import { monthTotals } from '../../src/core/shared/budget/monthTotals';
import { fundingView } from '../../src/core/shared/budget/funding';
import { accountRef, accountsRef, bucketLineItemsRef, bucketsRef, categoriesRef, debtRef, incomeLineRef, incomeLinesRef, investmentsRef, transactionsRef, transfersRef } from '../../src/core/shared/firestore/refs';
import type { FirestoreBucketLineItem } from '../../src/core/shared/firestore/types';
import { createBasket } from '../../src/entities/Money/api/basketWrites';
import { createWallet } from '../../src/entities/Money/api/walletWrites';
import { saveEntry } from '../../src/entities/Money/api/entryWrites';
import { addIncomeForecast, addLoanForecast, archiveForecast, forecastArrived, forecastLater, forecastNotComing, NEW_LINE, saveIncomePlan, stopIncome, turnIntoInvestment } from '../../src/entities/Money/api/incomeWrites';
import { emptyEntry, type EntryLookups } from '../../src/entities/Money/model/entry';
import { changeFor } from '../../src/entities/Money/model/incomePlanning';
import { ensureUserDoc } from '../../src/entities/Session/api/ensureUserDoc';

const PROJECT = 'demo-dredda-income';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const UID = 'alice';
const ctx = { base: 'XAF', display: 'XAF', rates: {} };

before(() => {
  initializeApp({ projectId: PROJECT, apiKey: 'test' });
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(getFirebaseFirestore(), host, Number(port), { mockUserToken: { user_id: UID, sub: UID } });
});

let wallet = '';
let rentIn = '';
/** The same save twice in a few seconds counts as one (writeGuard), so each test's baskets have their own names. */
let round = 0;
beforeEach(async () => {
  round += 1;
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await ensureUserDoc({ uid: UID, email: 'alice@dredda.test', displayName: 'Alice' } as User);
  wallet = await createWallet(UID, { name: 'Everyday', shortName: '', type: 'Bank Account', startingBalance: 500000, use: null, tone: 'red', blocked: false, currency: 'XAF' } as Parameters<typeof createWallet>[1]);
  const basket = (name: string, type: 'Income' | 'Expense', cadence: string) => ({ name: `${name} ${round}`, description: '', deadline: null, currency: 'XAF', kind: 'Variable', type, cadence }) as Parameters<typeof createBasket>[1];
  const item = (name: string, amount: number, due: Date, monthly: boolean, categoryType: string) => ({ name, description: '', amount, priority: 'Medium', necessity: 'Need', categoryId: null, categoryType, accountId: wallet, dueDate: due, recurrence: monthly ? { frequency: 'Monthly', interval: 1 } : null }) as unknown as Parameters<typeof createBasket>[2][number];
  rentIn = await createBasket(UID, basket('Rent from tenant', 'Income', 'Monthly'), [item('Tenant', 40000, new Date(2026, 10, 5), true, 'Income')]);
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
const pays = async (month: string, name: string) => (await budgetOf(month)).find(name).funding.map((f) => [f.lineId, f.amount]);

test('a plan from this month on, until a month, then undone', async () => {
  const { find } = await budgetOf('2026-12');
  const tenant = find('Tenant').itemId;
  const undo = await saveIncomePlan(UID, { month: '2026-12', scope: 'future', until: '2027-01', changes: [changeFor(find('Power'), tenant, 30000)] });
  assert.deepEqual(await pays('2026-12', 'Power'), [[tenant, 30000]]);
  assert.deepEqual(await pays('2027-01', 'Power'), [[tenant, 30000]]);
  assert.deepEqual(await pays('2027-02', 'Power'), []);
  assert.deepEqual(await pays('2026-11', 'Power'), []);
  await undo(UID);
  assert.deepEqual(await pays('2026-12', 'Power'), []);
});

test('a loan that might come in: nothing counts until it arrives, for what arrives', async () => {
  const start = await balance();
  const jan = await budgetOf('2027-01');
  const key = await addLoanForecast(UID, { amount: 100000, date: new Date(2027, 0, 8), walletId: null, confidence: 'likely', lender: 'Njangi', repayments: [1, 2, 3, 4].map((m) => ({ date: new Date(2027, m, 8), amount: 25000 })), changes: [changeFor(jan.find('New roof'), NEW_LINE, 100000)] }, ctx);
  assert.match(key, /^debt:/);
  assert.equal(await balance(), start);
  assert.equal((await budgetOf('2027-01')).totals.income.expected, jan.totals.income.expected);
  assert.deepEqual(await pays('2027-01', 'New roof'), [[key, 100000]]);

  const roof = (await budgetOf('2027-01')).find('New roof');
  const id = key.slice(5);
  await forecastArrived(UID, { debtId: id, id: key, name: 'Loan from Njangi', expectedOn: new Date(2027, 0, 8), repayments: [1, 2, 3, 4].map((m) => ({ date: new Date(2027, m, 8), amount: 25000 })) }, { amount: 80000, date: new Date(2027, 0, 9), walletId: wallet }, { items: [roof], changes: [changeFor(roof, key, 80000)] }, ctx);
  assert.equal(await balance(), start + 80000);
  const debt = (await getDoc(debtRef(UID, id))).data()!;
  assert.notEqual(debt.status, 'planned');
  assert.equal(debt.principalAmount, 80000);
  assert.deepEqual(debt.plannedRepayments!.map((r) => r.amount), [25000, 25000, 25000, 5000]);
  const after = await budgetOf('2027-01');
  assert.equal(after.totals.income.expected, jan.totals.income.expected + 80000);
  assert.equal(fundingView(after.budget).rows.find((r) => r.lineId === key)!.assigned, 80000);
  assert.deepEqual(await pays('2027-01', 'New roof'), [[key, 80000]]);
});

test('a loan that comes a month later takes its one-time things with it', async () => {
  const jan = await budgetOf('2027-01');
  const key = await addLoanForecast(UID, { amount: 100000, date: new Date(2027, 0, 8), walletId: wallet, confidence: 'confirmed', lender: 'Njangi', repayments: [], changes: [changeFor(jan.find('New roof'), NEW_LINE, 70000), changeFor(jan.find('Power'), NEW_LINE, 30000)] }, ctx);
  const planned = await budgetOf('2027-01');
  await forecastLater(UID, { debtId: key.slice(5), id: key, expectedOn: new Date(2027, 0, 8) }, new Date(2027, 1, 8), [planned.find('New roof'), planned.find('Power')]);
  // What repeats stays, and is free for another income.
  assert.equal((await budgetOf('2027-01')).find('Power').planned, 30000);
  assert.deepEqual(await pays('2027-01', 'Power'), []);
  const feb = (await budgetOf('2027-02')).find('New roof');
  assert.equal(feb.planned, 100000);
  assert.deepEqual(feb.funding.map((f) => [f.lineId, f.amount]), [[key, 70000]]);
  assert.equal((await budgetOf('2027-01')).budget.items.find((i) => i.name === 'New roof')?.planned ?? 0, 0);
});

test('money that arrives a month late, and less of it: its one-time things move, fitted to what came', async () => {
  const jan = await budgetOf('2027-01');
  const id = await addIncomeForecast(UID, { name: 'A sale', amount: 130000, date: new Date(2027, 0, 20), walletId: null, confidence: 'likely', changes: [changeFor(jan.find('Power'), NEW_LINE, 30000), changeFor(jan.find('New roof'), NEW_LINE, 100000)] }, ctx);
  const planned = await budgetOf('2027-01');
  const items = [planned.find('Power'), planned.find('New roof')];
  await forecastArrived(UID, { debtId: null, id, name: 'A sale', expectedOn: new Date(2027, 0, 20), repayments: [] }, { amount: 90000, date: new Date(2027, 1, 3), walletId: wallet }, { items, changes: [changeFor(items[0], id, 0), changeFor(items[1], id, 90000)] }, ctx);
  assert.equal((await budgetOf('2027-01')).find('Power').planned, 30000);
  assert.deepEqual(await pays('2027-01', 'Power'), []);
  assert.deepEqual(await pays('2027-02', 'New roof'), [[id, 90000]]);
  assert.deepEqual([(await budgetOf('2027-02')).find('A sale').actual, (await budgetOf('2027-01')).budget.items.find((i) => i.name === 'A sale')?.planned ?? 0], [90000, 0]);
});

test('a loan that is not coming: its items stay or come out, and one added by mistake goes', async () => {
  const draft = async () => ({ amount: 100000, date: new Date(2027, 0, 8), walletId: null, confidence: 'uncertain' as const, lender: 'Njangi', repayments: [], changes: [changeFor((await budgetOf('2027-01')).find('New roof'), NEW_LINE, 100000)] });
  const one = await addLoanForecast(UID, await draft(), ctx);
  const f = { debtId: one.slice(5), id: one, expectedOn: new Date(2027, 0, 8), date: new Date(2027, 0, 8) };
  await forecastNotComing(UID, f, { changes: [changeFor((await budgetOf('2027-01')).find('New roof'), one, 0)], takeOut: false });
  assert.deepEqual(await pays('2027-01', 'New roof'), []);
  assert.equal((await budgetOf('2027-01')).find('New roof').planned, 100000);
  assert.equal((await getDoc(debtRef(UID, f.debtId))).data()!.status, 'not_happened');

  const two = await addLoanForecast(UID, { ...(await draft()), lender: 'Bank' }, ctx);
  await archiveForecast(UID, { debtId: two.slice(5), id: two, date: f.date }, [(await budgetOf('2027-01')).find('New roof')], ctx);
  assert.equal((await getDoc(debtRef(UID, two.slice(5)))).exists(), false);
  assert.deepEqual(await pays('2027-01', 'New roof'), []);

  const three = await addLoanForecast(UID, { ...(await draft()), lender: 'Aunt' }, ctx);
  await forecastNotComing(UID, { ...f, debtId: three.slice(5), id: three }, { changes: [changeFor((await budgetOf('2027-01')).find('New roof'), three, 0)], takeOut: true });
  assert.equal((await budgetOf('2027-01')).budget.items.find((i) => i.name === 'New roof')?.planned ?? 0, 0);
});

test('other money that might come in: counted only once it arrives', async () => {
  const start = await balance();
  const jan = await budgetOf('2027-01');
  const id = await addIncomeForecast(UID, { name: 'A job', amount: 60000, date: new Date(2027, 0, 20), walletId: null, confidence: 'likely', changes: [changeFor(jan.find('Power'), NEW_LINE, 30000)] }, ctx);
  assert.equal((await budgetOf('2027-01')).totals.income.expected, jan.totals.income.expected);
  assert.deepEqual(await pays('2027-01', 'Power'), [[id, 30000]]);
  await forecastArrived(UID, { debtId: null, id, name: 'A job', expectedOn: new Date(2027, 0, 20), repayments: [] }, { amount: 70000, date: new Date(2027, 0, 21), walletId: wallet }, { items: [], changes: [] }, ctx);
  const after = await budgetOf('2027-01');
  assert.equal(await balance(), start + 70000);
  assert.deepEqual([after.find('A job').planned, after.find('A job').actual], [70000, 70000]);
  assert.equal((await getDoc(incomeLineRef(UID, id))).data()!.forecast, null);
});

test('spending outside the plan keeps the income it was paid from', async () => {
  const tenant = (await budgetOf('2026-12')).find('Tenant').itemId;
  const look = { wallets: [], items: [], categories: [], goals: [], debts: [], unplanned: { total: 0, emergency: 0 }, incomes: [{ lineId: tenant, name: 'Tenant', receipts: [{ walletId: wallet, amount: 40000, date: new Date(2026, 11, 5) }], planned: 0 }], incomeSpent: {} } as unknown as EntryLookups;
  await saveEntry(UID, { ...emptyEntry(new Date(2026, 11, 15)), notPlanned: true, note: 'Umbrella', amount: '3500', fromId: wallet }, look, null, ctx);
  const t = (await all(transactionsRef(UID))).find((x) => x.description === 'Umbrella')!;
  assert.deepEqual([t.fundingLineId, t.fundingSource, t.amount], [tenant, 'suggested', 3500]);
});

test('an income becomes an investment, past payments as its returns, then undone', async () => {
  const dec = await budgetOf('2026-12');
  const tenant = dec.find('Tenant');
  const look = { wallets: [], items: [{ ...tenant, bucketId: rentIn, itemId: tenant.itemId, type: 'Income', categoryId: null }], categories: [], goals: [], debts: [], unplanned: { total: 0, emergency: 0 } } as unknown as EntryLookups;
  await saveEntry(UID, { ...emptyEntry(new Date(2026, 11, 5), 'income'), bucketId: rentIn, itemId: tenant.itemId, amount: '40000', toId: wallet }, look, null, ctx);
  await saveIncomePlan(UID, { month: '2026-12', scope: 'future', until: null, changes: [changeFor(dec.find('Power'), tenant.itemId, 30000)] });
  const start = await balance();
  const income = { id: tenant.itemId, bucketId: rentIn, amount: 40000 };
  const draft = { name: 'Flat', runBy: '', notes: '', amount: 900000, startDate: new Date(2026, 10, 5), walletId: null, endDate: null, capitalBackOn: null, already: { returned: 0 }, plan: { mode: 'fixed' as const, value: 40000, every: 'month' as const, first: new Date(2027, 0, 5), from: new Date(2027, 0, 5), walletId: wallet } };
  const { id, undo } = await turnIntoInvestment(UID, income, { draft, countPast: true, from: '2027-01', plan: [(await budgetOf('2027-01')).find('Power')] }, ctx);
  assert.equal(await balance(), start);
  const jan = await budgetOf('2027-01');
  assert.deepEqual(await pays('2027-01', 'Power'), [[`investment:${id}`, 30000]]);
  assert.equal(jan.find('Flat').planned, 40000);
  assert.equal(jan.totals.income.expected, 40000);
  assert.equal((await budgetOf('2026-12')).totals.income.expected, 40000);
  assert.equal((await all(transactionsRef(UID))).filter((t) => t.linkedInvestmentId === id && t.investmentPart === 'return').length, 1);
  await undo(UID);
  assert.equal((await budgetOf('2027-01')).find('Tenant').planned, 40000);
  assert.deepEqual(await pays('2027-01', 'Power'), [[tenant.itemId, 30000]]);
  assert.equal(await balance(), start);
});

test('an income stops after a month, and Undo brings it back', async () => {
  const tenant = (await budgetOf('2026-12')).find('Tenant').itemId;
  const undo = await stopIncome(UID, { id: tenant, bucketId: rentIn, amount: 40000 }, '2026-12');
  assert.equal((await budgetOf('2026-12')).totals.income.expected, 40000);
  assert.equal((await budgetOf('2027-01')).totals.income.expected, 0);
  await undo(UID);
  assert.equal((await budgetOf('2027-01')).totals.income.expected, 40000);
});
