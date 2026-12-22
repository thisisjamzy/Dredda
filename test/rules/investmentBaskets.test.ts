// Investment baskets, through the real Firestore code and firestore.rules
// on the emulator: an expense in one is an ordinary expense that is also
// money put into an investment. Every figure here is made up.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase/app';
import type { User } from 'firebase/auth';
import { connectFirestoreEmulator, getDoc, getDocs, query, updateDoc, type Query } from 'firebase/firestore';
import { getFirebaseFirestore } from '../../src/core/shared/config/firebaseClient';
import { fundingFor } from '../../src/core/shared/budget/funding';
import { monthBudgetFrom } from '../../src/core/shared/hooks/useMonthBudget';
import { deleteTransactionWithAggregation, duplicateBucket, updateTransactionWithAggregation } from '../../src/core/shared/firestore/aggregation';
import { accountRef, accountsRef, bucketLineItemRef, bucketLineItemsRef, bucketRef, bucketsRef, categoriesRef, incomeLinesRef, investmentRef, investmentsRef, transactionRef, transactionsRef } from '../../src/core/shared/firestore/refs';
import type { FirestoreBucketLineItem } from '../../src/core/shared/firestore/types';
import { createBasket, editBasket, savedBucketInput } from '../../src/entities/Money/api/basketWrites';
import { createWallet } from '../../src/entities/Money/api/walletWrites';
import { saveEntry } from '../../src/entities/Money/api/entryWrites';
import { saveIncomePlan } from '../../src/entities/Money/api/incomeWrites';
import { closeInvestment, editInvestment, putMoreIn } from '../../src/entities/Money/api/investmentWrites';
import { linkPayment } from '../../src/entities/Money/api/paymentLinkWrites';
import { investmentSourceOf } from '../../src/entities/Money/api/useInvestments';
import { emptyEntry, type EntryLookups } from '../../src/entities/Money/model/entry';
import { incomePage } from '../../src/entities/Money/model/incomePage';
import { changeFor } from '../../src/entities/Money/model/incomePlanning';
import { moneyFrom } from '../../src/entities/Money/model/investments';
import { ensureUserDoc } from '../../src/entities/Session/api/ensureUserDoc';

const PROJECT = 'demo-dredda-investment-baskets';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const UID = 'alice';
const ctx = { base: 'XAF', display: 'XAF', rates: {} };
const DEC = (d: number) => new Date(2026, 11, d);

before(() => {
  initializeApp({ projectId: PROJECT, apiKey: 'test' });
  const [host, port] = HOST.split(':');
  connectFirestoreEmulator(getFirebaseFirestore(), host, Number(port), { mockUserToken: { user_id: UID, sub: UID } });
});

let wallet = '';
let round = 0;
let farm = '';
let home = '';
const all = async <T,>(q: Query<T>) => (await getDocs(query(q))).docs.map((d) => ({ ...d.data(), id: d.id }) as T);

beforeEach(async () => {
  round += 1;
  await fetch(`http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await ensureUserDoc({ uid: UID, email: 'alice@dredda.test', displayName: 'Alice' } as User);
  wallet = await createWallet(UID, { name: 'Everyday', shortName: '', type: 'Bank Account', startingBalance: 500000, use: null, tone: 'red', blocked: false, currency: 'XAF' } as Parameters<typeof createWallet>[1]);
  const basket = (name: string, type: 'Income' | 'Expense', extra = {}) => ({ name: `${name} ${round}`, description: '', deadline: null, currency: 'XAF', kind: 'Variable', type, cadence: 'Monthly', ...extra }) as Parameters<typeof createBasket>[1];
  const item = (name: string, amount: number, categoryType: string) => ({ name, description: '', amount, priority: 'Medium', necessity: 'Need', categoryId: null, categoryType, accountId: wallet, dueDate: new Date(2026, 10, 10), recurrence: { frequency: 'Monthly', interval: 1 } }) as unknown as Parameters<typeof createBasket>[2][number];
  await createBasket(UID, basket('Rent from tenant', 'Income'), [item('Tenant', 90000, 'Income')]);
  await createBasket(UID, basket('Farm plan', 'Expense', { investment: true }), [item('Chickens', 60000, 'Expense'), item('Feed', 20000, 'Expense')]);
  await createBasket(UID, basket('Home', 'Expense'), [item('Power', 30000, 'Expense')]);
  const saved = await all(bucketsRef(UID));
  farm = saved.find((b) => b.name.startsWith('Farm'))!.id;
  home = saved.find((b) => b.name.startsWith('Home'))!.id;
});

async function budgetOf(month: string) {
  const buckets = await all(bucketsRef(UID));
  const itemsByBucket: Record<string, FirestoreBucketLineItem[]> = {};
  for (const b of buckets) itemsByBucket[b.id] = await all(bucketLineItemsRef(UID, b.id));
  const txs = await all(transactionsRef(UID));
  const budget = monthBudgetFrom({ month, buckets, itemsByBucket, transactions: txs.filter((t) => t.month === month), transfers: [], linkedEver: txs.filter((t) => t.bucketItem), allocations: [], justifications: [], accounts: await all(accountsRef(UID)), categories: await all(categoriesRef(UID)), incomeLines: await all(incomeLinesRef(UID)), investments: await all(investmentsRef(UID)), invested: txs.filter((t) => t.linkedInvestmentId), ctx });
  return { budget, itemsByBucket, find: (name: string) => budget.items.find((i) => i.name === name)! };
}
const balance = async () => (await getDoc(accountRef(UID, wallet))).data()!.currentBalance;
const look = (items: unknown[]) => ({ wallets: [], items, categories: [], goals: [], debts: [], unplanned: { total: 0, emergency: 0 } }) as unknown as EntryLookups;
const sources = async () => {
  const txs = await all(transactionsRef(UID));
  return (await all(investmentsRef(UID))).map((d) => investmentSourceOf(d, txs.filter((t) => t.linkedInvestmentId === d.id), (n) => n, ctx));
};
/** Records an expense from New entry, as somebody would. */
async function spend(name: string, amount: number, day: number) {
  const item = (await budgetOf('2026-12')).find(name);
  const had = new Set((await all(transactionsRef(UID))).map((t) => t.id));
  await saveEntry(UID, { ...emptyEntry(DEC(day), 'expense'), amount: String(amount), fromId: wallet, bucketId: item.bucketId, itemId: item.itemId }, look([{ ...item, categoryId: null }]), null, ctx);
  return (await all(transactionsRef(UID))).find((t) => !had.has(t.id))!;
}
const change = async (id: string, patch: Partial<Parameters<typeof updateTransactionWithAggregation>[1]>) => {
  const t = (await getDoc(transactionRef(UID, id))).data()!;
  await updateTransactionWithAggregation(UID, { id, date: t.date.toDate(), type: t.type, description: t.description, accountId: t.accountId, categoryId: t.categoryId ?? null, amount: t.amount, direction: t.direction, ...patch } as Parameters<typeof updateTransactionWithAggregation>[1], ctx);
};

test('an expense leaves the wallet, counts in the budget and makes the investment; the next one adds to it', async () => {
  await spend('Chickens', 40000, 10);
  let [inv, ...more] = await sources();
  assert.deepEqual([inv.name, inv.entries.map((e) => [e.part, e.amount]), more.length], ['Chickens', [['put_in', 40000]], 0]);
  assert.equal(inv.startDate.toDateString(), DEC(10).toDateString());
  await spend('Chickens', 20000, 8);
  [inv, ...more] = await sources();
  assert.deepEqual([inv.entries.length, more.length, inv.startDate.toDateString()], [2, 0, DEC(8).toDateString()]);
  assert.equal(await balance(), 440000);
  assert.equal((await budgetOf('2026-12')).find('Chickens').actual, 60000);
  await spend('Feed', 5000, 11);
  assert.deepEqual((await sources()).map((s) => s.name).sort(), ['Chickens', 'Feed']);
});

test('an ordinary basket makes no investment', async () => {
  const t = await spend('Power', 30000, 10);
  assert.equal((await sources()).length, 0);
  assert.equal(t.linkedInvestmentId, undefined);
});

test('the investment knows its income, and the income counts it once, as planned', async () => {
  const b = await budgetOf('2026-12');
  const tenant = b.find('Tenant').itemId;
  await saveIncomePlan(UID, { month: '2026-12', scope: 'month', until: null, changes: [changeFor(b.find('Chickens'), tenant, 60000)] });
  const t = await spend('Chickens', 60000, 10);
  const from = async () => {
    const { itemsByBucket } = await budgetOf('2026-12');
    return moneyFrom((await sources())[0], (i) => fundingFor(itemsByBucket[i.bucketId].find((x) => x.id === i.itemId)!, '2026-12', { planned: 60000, basket: null, convert: (n) => n }).map((f) => f.lineId), String).map((m) => [m.incomes.map((i) => i.id), m.amount]);
  };
  const page = async () => {
    const { budget } = await budgetOf('2026-12');
    const v = incomePage(tenant, { month: '2026-12', now: DEC(22), budget, entries: { transactions: await all(transactionsRef(UID)), transfers: [] }, wallets: [], fmt: String })!;
    return [v.uses.map((u) => u.spent), v.spentOffPlan, v.spent];
  };
  assert.deepEqual(await from(), [[[tenant], 60000]]);
  assert.deepEqual(await page(), [[60000], 0, 60000]);
  const undo = await linkPayment(UID, t.id, { item: t.bucketItem!, income: null }, ctx);
  assert.deepEqual(await from(), [[[], 60000]]);
  assert.equal((await sources())[0].entries.length, 1);
  await undo(UID);
  assert.deepEqual(await from(), [[[tenant], 60000]]);
});

test('changing the expense changes the investment', async () => {
  const t = await spend('Chickens', 40000, 10);
  await change(t.id, { amount: 45000, date: DEC(5) });
  const [inv] = await sources();
  assert.deepEqual([inv.entries[0].amount, inv.startDate.toDateString(), await balance()], [45000, DEC(5).toDateString(), 455000]);
  // On to an ordinary item: no longer an investment. And back again.
  const power = (await budgetOf('2026-12')).find('Power');
  await change(t.id, { bucketItem: { bucketId: power.bucketId, itemId: power.itemId } });
  assert.equal((await sources()).length, 0);
  assert.equal((await getDoc(transactionRef(UID, t.id))).data()!.linkedInvestmentId, null);
  await change(t.id, { bucketItem: t.bucketItem });
  assert.equal((await sources())[0].entries[0].amount, 45000);
});

test('deleting the expenses removes the investment, unless somebody has filled it in', async () => {
  const a = await spend('Chickens', 40000, 10);
  const b = await spend('Chickens', 10000, 12);
  await deleteTransactionWithAggregation(UID, a.id, ctx);
  let [inv] = await sources();
  assert.deepEqual([inv.entries.map((e) => e.amount), inv.startDate.toDateString()], [[10000], DEC(12).toDateString()]);
  await deleteTransactionWithAggregation(UID, b.id, ctx);
  assert.equal((await sources()).length, 0);
  assert.equal((await getDoc(bucketLineItemRef(UID, farm, a.bucketItem!.itemId))).data()!.investmentId, undefined);
  assert.equal(await balance(), 500000);

  const c = await spend('Chickens', 41000, 13);
  [inv] = await sources();
  await updateDoc(investmentRef(UID, inv.id), { runBy: 'Paul' });
  await deleteTransactionWithAggregation(UID, c.id, ctx);
  assert.equal((await sources())[0].entries.length, 0);
  await spend('Chickens', 42000, 14);
  const now = await sources();
  assert.deepEqual([now.length, now[0].runBy, now[0].entries[0].amount], [1, 'Paul', 42000]);
});

test('the investment can be edited, with returns, and stays in its basket', async () => {
  const t = await spend('Chickens', 40000, 10);
  const [inv] = await sources();
  await editInvestment(UID, inv, { name: 'Layers', runBy: 'Paul', notes: '', amount: 42000, startDate: DEC(9), walletId: wallet, endDate: null, capitalBackOn: null, already: null, plan: { mode: 'fixed', value: 5000, every: 'month', first: new Date(2027, 0, 9), from: DEC(9), walletId: wallet } }, ctx);
  const now = (await sources())[0];
  assert.deepEqual([now.name, now.plan?.value, now.entries[0].amount, now.basketItem], ['Layers', 5000, 42000, t.bucketItem]);
  assert.equal((await budgetOf('2026-12')).find('Chickens').actual, 42000);
  // More money from the investment's own page counts in the basket too.
  const undo = await putMoreIn(UID, now, 'put_in', { amount: 8000, date: DEC(15), walletId: wallet, note: '' } as Parameters<typeof putMoreIn>[3], ctx);
  assert.equal((await budgetOf('2026-12')).find('Chickens').actual, 50000);
  await undo(UID);
  assert.equal((await budgetOf('2026-12')).find('Chickens').actual, 42000);
});

test('once it is closed, the next expense starts another; a copied basket starts its own', async () => {
  await spend('Chickens', 40000, 10);
  await closeInvestment(UID, (await sources())[0], { way: 'out', date: DEC(12), amount: 40000, walletId: wallet } as Parameters<typeof closeInvestment>[2], ctx);
  await spend('Chickens', 15000, 14);
  const now = await sources();
  assert.deepEqual(now.map((s) => [Boolean(s.closed), s.entries.filter((e) => e.part === 'put_in').map((e) => e.amount)]).sort(), [[false, [15000]], [true, [40000]]]);
  const copy = await duplicateBucket(UID, farm);
  assert.ok((await getDoc(bucketRef(UID, copy as string))).data()!.investment);
  assert.ok((await all(bucketLineItemsRef(UID, copy as string))).every((i) => !i.investmentId));
});

test('a basket marked later can bring in the expenses it already holds, once', async () => {
  await spend('Power', 12000, 3);
  await spend('Power', 13000, 9);
  const start = await balance();
  const saved = { ...(await getDoc(bucketRef(UID, home))).data()!, id: home };
  const input = { ...savedBucketInput(saved), investment: true };
  await editBasket(UID, home, input, { currency: 'XAF' });
  let list = await sources();
  assert.deepEqual([list.length, list[0].entries.map((e) => e.amount).sort(), await balance()], [1, [12000, 13000], start]);
  await editBasket(UID, home, { ...input, name: `Home again ${round}` }, { currency: 'XAF' });
  list = await sources();
  assert.equal(list[0].entries.length, 2);
  // Turned off, what is there stays and nothing new is made.
  await editBasket(UID, home, { ...input, name: `Home off ${round}`, investment: false });
  await spend('Power', 14000, 12);
  assert.equal((await sources())[0].entries.length, 2);
});
