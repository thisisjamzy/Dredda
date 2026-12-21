// Fills the test-drive account with Ama's sample (the figures ?preview shows),
// through the app's own write functions, signed in as that account, so the
// Firestore rules apply and every balance, total and link is what the app
// itself would have written.
//
// The account must already exist with its email confirmed. Run:
//   DEMO_EMAIL=... DEMO_PASSWORD=... DEMO_PIN=... npm run seed:demo
// (the account itself is made with firebase auth:import, email confirmed)
// or with --dry to see the plan and starting balances without writing.
//
// It writes only to dredda-2bcb5, and refuses an account that already has wallets.

import { getDocs } from 'firebase/firestore';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirebaseAuth } from '@/src/core/shared/config/firebaseClient';
import { env } from '@/src/core/shared/config/env';
import { accountsRef, UNJUSTIFIED_WALLET_ID } from '@/src/core/shared/firestore/refs';
import { createBucket, createBucketLineItem, createTransactionWithAggregation, recordBucketLineItemPayment, type CreateBucketLineItemInput } from '@/src/core/shared/firestore/aggregation';
import { recordMove } from '@/src/core/shared/firestore/moves';
import type { CurrencyContext } from '@/src/core/shared/firestore/currency';
import { ensureUserDoc } from '@/src/entities/Session/api/ensureUserDoc';
import { setPin } from '@/src/entities/Session/api/pin';
import { createWallet } from '@/src/entities/Money/api/walletWrites';
import { createCategory } from '@/src/entities/Money/api/categoryWrites';
import { addDebt, payDebt, planRepayment } from '@/src/entities/Money/api/debtWrites';
import { addInvestment, closeInvestment, putMoreIn, recordReturn } from '@/src/entities/Money/api/investmentWrites';
import { SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS, SAMPLE_BASKETS, SAMPLE_CATEGORY_TYPES } from '@/src/entities/Money/api/sampleBaskets';
import { SAMPLE_BUDGET_TXS, SAMPLE_CATEGORY_NAMES, SAMPLE_TRANSFERS } from '@/src/entities/Money/api/sampleBudget';
import { SAMPLE_WALLETS } from '@/src/entities/Money/api/sampleHome';
import { dayKeyOf } from '@/src/entities/Money/model/basketForm';
import { dayOfReturn, type Every } from '@/src/entities/Money/model/investments';
import { toneOf } from '@/src/entities/Money/model/wallets';
import { monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import type { CategoryType } from '@/src/entities/Money/model/categories';

const PROJECT = 'dredda-2bcb5';
const DRY = process.argv.includes('--dry');
const ctx: CurrencyContext = { base: 'XAF', display: 'XAF', rates: { XAF: 1 } };

// Sample keys to the real ids, filled as things are made.
const W: Record<string, string> = {};
const C: Record<string, string> = {};
const B: Record<string, string> = {};
const I: Record<string, string> = {};
const D: Record<string, string> = {};
const V: Record<string, string> = {};

interface Op {
  at: Date;
  label: string;
  delta: Record<string, number>;
  run: (uid: string) => Promise<unknown>;
}
const ops: Op[] = [];
const op = (at: Date, label: string, delta: Record<string, number>, run: Op['run']) => ops.push({ at, label, delta, run });
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10);

const SHORT: Record<string, string> = { everyday: 'EVD', mtn: 'MTN', cash: 'CSH', rainy: 'RNY' };
const USE: Record<string, string> = { everyday: 'Everyday spending', mtn: 'Bills', cash: 'Everyday spending', rainy: 'Savings' };
const basketType = new Map(SAMPLE_BASKETS.map((b) => [b.id, b.type ?? 'Expense']));
const itemOf = (bucketId: string, itemId: string) => SAMPLE_BASKET_ITEMS[bucketId]!.find((i) => i.id === itemId)!;

// 1. Payments against basket items: expenses, income and savings.
for (const p of SAMPLE_BASKET_PAYMENTS) {
  const item = itemOf(p.bucketId, p.itemId);
  const type = basketType.get(p.bucketId)!;
  const wallet = p.walletId!;
  const month = monthKeyOf(p.date);
  const base = { categoryId: null as string | null, date: p.date, description: item.name, occurrenceMonth: month };
  if (type === 'Savings') {
    const to = item.toAccountId ?? 'rainy';
    op(p.date, `Saved ${item.name}`, { [wallet]: -p.amount, [to]: p.amount }, (uid) =>
      recordBucketLineItemPayment(uid, B[p.bucketId], I[p.itemId], p.amount, false, { ...base, accountId: W[wallet], categoryId: 'Wallet to savings', categoryType: 'Transfer', toAccountId: W[to] }, ctx),
    );
  } else {
    const income = type === 'Income';
    const once = Boolean(item.recurrence);
    op(p.date, `${income ? 'Received' : 'Paid'} ${item.name}`, { [wallet]: income ? p.amount : -p.amount }, (uid) =>
      recordBucketLineItemPayment(uid, B[p.bucketId], I[p.itemId], p.amount, once && p.amount >= item.amount, { ...base, accountId: W[wallet], categoryId: C[item.categoryId!], categoryType: income ? 'Income' : 'Expense' }, ctx),
    );
  }
}

// 2. Spending with no basket.
for (const t of SAMPLE_BUDGET_TXS.filter((x) => !x.linked)) {
  op(t.date, t.name, { [t.walletId]: -t.amount }, (uid) =>
    createTransactionWithAggregation({ id: crypto.randomUUID(), date: t.date, type: 'Expense', description: t.name, accountId: W[t.walletId], categoryId: C[t.categoryId!], amount: t.amount, direction: 'Outflow', createdBy: uid }, ctx),
  );
}

// 3. December's move to the cash bag (the roof saving is in 1).
for (const t of SAMPLE_TRANSFERS.filter((x) => !x.itemId)) {
  op(t.date, 'Moved to Cash bag', { [t.fromId]: -t.amount, [t.toId]: t.amount }, (uid) =>
    recordMove(uid, { fromWalletId: W[t.fromId], toWalletId: W[t.toId], amount: t.amount, charges: 0, date: t.date, month: monthKeyOf(t.date), note: 'For the week', savings: false }),
  );
}

// 4. Debts, as the Debts page shows them.
const noPlan = { repayBy: null, interest: null, plan: null, notes: '' };
const repay = (key: string, at: Date, amount: number, wallet: string, delta: number, planned: boolean) =>
  op(at, `Repayment ${key}`, { [wallet]: delta }, (uid) => payDebt(uid, D[key], { amount, date: at, walletId: W[wallet], note: '', scheduledId: null, planned }, ctx));

op(day(2026, 9, 15), 'School fees loan', { everyday: 100000 }, async (uid) => {
  D['fees-loan'] = await addDebt(uid, { ...noPlan, side: 'owe', amount: 100000, name: 'School fees loan', lender: 'Limbe Credit Union', date: day(2026, 9, 15), walletId: W.everyday, notes: 'School fees for the first term', interest: { rate: 2, ratePeriod: 'month', method: 'simple', compounding: null } }, ctx);
});
repay('fees-loan', day(2026, 10, 15), 22000, 'everyday', -22000, false);
repay('fees-loan', day(2026, 11, 15), 21600, 'everyday', -21600, false);
repay('fees-loan', day(2026, 12, 15), 21200, 'everyday', -21200, false);
op(day(2026, 12, 15), 'Planned fees loan repayments', {}, async (uid) => {
  await planRepayment(uid, D['fees-loan'], { date: day(2027, 1, 15), amount: 20800, walletId: W.everyday });
  await planRepayment(uid, D['fees-loan'], { date: day(2027, 2, 15), amount: 20400, walletId: W.everyday });
});

op(day(2026, 10, 3), 'Sewing machine', {}, async (uid) => {
  D.machine = await addDebt(uid, { ...noPlan, side: 'owe', amount: 45000, name: 'Sewing machine', lender: 'Aunty Grace', date: day(2026, 10, 3), walletId: null, notes: 'For the shop', plan: { amount: 5000, interval: 'biweekly', first: day(2026, 10, 17), walletId: W.cash } }, ctx);
});
for (const d of [day(2026, 10, 17), day(2026, 10, 31), day(2026, 11, 14), day(2026, 11, 28)]) repay('machine', d, 5000, 'cash', -5000, true);

op(day(2026, 11, 3), 'Loan to Emmanuel', { everyday: -20000 }, async (uid) => {
  D.emmanuel = await addDebt(uid, { ...noPlan, side: 'owed', amount: 20000, name: 'Loan to Emmanuel', lender: 'Emmanuel', date: day(2026, 11, 3), walletId: W.everyday, plan: { amount: 5000, interval: 'monthly', first: day(2026, 12, 3), walletId: W.everyday } }, ctx);
});
repay('emmanuel', day(2026, 12, 3), 5000, 'everyday', 5000, true);

op(day(2026, 12, 5), 'Shop credit', {}, async (uid) => {
  D.shop = await addDebt(uid, { ...noPlan, side: 'owed', amount: 8000, name: 'Shop credit', lender: 'Mama Ngozi', date: day(2026, 12, 5), walletId: null, repayBy: day(2026, 12, 31) }, ctx);
});

// 5. Investments.
const invest = (key: string, name: string, runBy: string, notes: string, amount: number, start: Date, wallet: string, plan: { mode: 'fixed' | 'percent'; value: number; every: Every; first: Date; wallet: string }, extra: { endDate?: Date; already?: boolean } = {}) =>
  op(start, `Investment ${name}`, extra.already ? {} : { [wallet]: -amount }, async (uid) => {
    V[key] = await addInvestment(
      uid,
      {
        name,
        runBy,
        notes,
        amount,
        startDate: start,
        walletId: W[wallet],
        endDate: extra.endDate ?? null,
        capitalBackOn: extra.endDate ?? null,
        already: extra.already ? { returned: 0 } : null,
        plan: { mode: plan.mode, value: plan.value, every: plan.every, first: plan.first, from: start, walletId: W[plan.wallet] },
      },
      ctx,
    );
  });
const returns = (key: string, name: string, first: Date, every: Every, n: number, amount: number, wallet: string) => {
  for (let i = 0; i < n; i += 1) {
    const at = dayOfReturn(first, every, i);
    at.setHours(10);
    op(at, `Return ${name}`, { [wallet]: amount }, (uid) => recordReturn(uid, { id: V[key], name }, { amount, date: at, walletId: W[wallet], note: '', due: dayKeyOf(at) }, ctx));
  }
};

invest('poultry', 'Poultry farm', 'Brother Paul', 'Layers, 400 birds in Buea', 300000, day(2026, 6, 1), 'everyday', { mode: 'fixed', value: 25000, every: 'month', first: day(2026, 7, 1), wallet: 'everyday' });
returns('poultry', 'Poultry farm', day(2026, 7, 1), 'month', 6, 25000, 'everyday');
op(day(2026, 11, 2), 'Reinvested in Poultry farm', { everyday: -50000 }, (uid) => putMoreIn(uid, { id: V.poultry, name: 'Poultry farm' }, 'reinvested', { amount: 50000, date: day(2026, 11, 2), walletId: W.everyday, note: '' }, ctx));

invest('taxi', 'Motorbike taxi', 'Joseph', 'Bike for town rides', 450000, day(2026, 9, 7), 'everyday', { mode: 'fixed', value: 12000, every: 'week', first: day(2026, 9, 14), wallet: 'mtn' });
returns('taxi', 'Motorbike taxi', day(2026, 9, 14), 'week', 13, 12000, 'mtn');

invest('bond', 'Treasury bond', 'BEAC', '3-year bond, through my bank', 500000, day(2026, 1, 15), 'everyday', { mode: 'percent', value: 6, every: 'year', first: day(2027, 1, 15), wallet: 'everyday' }, { endDate: day(2029, 1, 15), already: true });

invest('stall', 'Market stall', 'Mama Ngozi', '', 60000, day(2026, 2, 2), 'cash', { mode: 'fixed', value: 10000, every: 'month', first: day(2026, 3, 2), wallet: 'cash' });
returns('stall', 'Market stall', day(2026, 3, 2), 'month', 4, 10000, 'cash');
op(day(2026, 7, 6), 'Closed Market stall', { cash: 35000 }, (uid) => closeInvestment(uid, { id: V.stall, name: 'Market stall' }, { way: 'out', amount: 35000, date: day(2026, 7, 6), walletId: W.cash }, ctx));

// 6. The months before November. The sample only lists income from November,
// so June to October get the same salary, rent and shop sales, and the shop's
// takings move to Everyday at each month end, as Ama would do.
const MOVE = 140000;
const SHOP_WEEKS = [41000, 44000, 39000, 52000, 43000];
for (let m = 6; m <= 10; m += 1) {
  const pay = (bucketId: string, itemId: string, at: Date, amount: number, wallet: string) =>
    op(at, `Received ${itemId}`, { [wallet]: amount }, (uid) =>
      recordBucketLineItemPayment(uid, B[bucketId], I[itemId], amount, false, { accountId: W[wallet], categoryId: C[itemOf(bucketId, itemId).categoryId!], date: at, description: itemOf(bucketId, itemId).name, categoryType: 'Income', occurrenceMonth: monthKeyOf(at) }, ctx),
    );
  pay('salary', 'pay', day(2026, m, 28), 180000, 'everyday');
  pay('tenant', 'tenant-rent', day(2026, m, 5), 40000, 'cash');
  // Shop sales before the basket began (November): plain income, on Mondays.
  let w = 0;
  for (let d = new Date(2026, m - 1, 1, 18); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
    if (d.getDay() !== 1) continue;
    const at = new Date(d);
    const amount = SHOP_WEEKS[w++ % SHOP_WEEKS.length];
    op(at, 'Shop sales', { mtn: amount }, (uid) =>
      createTransactionWithAggregation({ id: crypto.randomUUID(), date: at, type: 'Income', description: 'Shop sales', accountId: W.mtn, categoryId: C['cat-business'], amount, direction: 'Inflow', incomeSubtype: 'earned', createdBy: uid }, ctx),
    );
  }
  const end = day(2026, m, 29);
  op(end, 'Moved to Everyday', { mtn: -MOVE, everyday: MOVE }, (uid) =>
    recordMove(uid, { fromWalletId: W.mtn, toWalletId: W.everyday, amount: MOVE, charges: 0, date: end, month: monthKeyOf(end), note: 'Shop takings', savings: false }),
  );
}

// November's spare shop money and taxi returns put aside, and the sample's
// own move of 13 December, so MTN ends near where the sample has it.
const moveOut = (at: Date, to: string, amount: number, note: string, savings: boolean) =>
  op(at, note, { mtn: -amount, [to]: amount }, (uid) => recordMove(uid, { fromWalletId: W.mtn, toWalletId: W[to], amount, charges: 0, date: at, month: monthKeyOf(at), note, savings }));
moveOut(day(2026, 11, 30), 'rainy', 250000, 'Put aside from the shop', true);
moveOut(new Date(2026, 11, 13, 16, 40), 'everyday', 50000, 'For the week ahead', false);

// Opening balances on 1 January, chosen so no wallet goes below zero on the way.
// The sample's December balances are its design's, and do not add up from a
// whole year of entries, so the ends differ from ?preview.
ops.sort((a, b) => a.at.getTime() - b.at.getTime());
const net: Record<string, number> = {};
for (const o of ops) for (const [w, a] of Object.entries(o.delta)) net[w] = (net[w] ?? 0) + a;
const start: Record<string, number> = { everyday: Number(process.env.DEMO_EVERYDAY ?? 400000), mtn: 20000, cash: 74000, rainy: 0 };
const lowest: Record<string, number> = { ...start };
const running = { ...start };
for (const o of ops)
  for (const [w, a] of Object.entries(o.delta)) {
    running[w] += a;
    lowest[w] = Math.min(lowest[w], running[w]);
  }

console.log(`${ops.length} entries from ${dayKeyOf(ops[0].at)} to ${dayKeyOf(ops[ops.length - 1].at)}`);
for (const w of SAMPLE_WALLETS) console.log(`${w.name}: starts at ${start[w.id]}, lowest ${lowest[w.id]}, ends at ${running[w.id]} (sample ${w.balance})`);
if (Object.values(lowest).some((n) => n < 0)) throw new Error('A wallet would go below zero on the way.');

async function main() {
  if (DRY) return;
  if (env.firebase.projectId !== PROJECT) throw new Error(`Refusing: the project is ${env.firebase.projectId}, not ${PROJECT}.`);
  const email = process.env.DEMO_EMAIL;
  const password = process.env.DEMO_PASSWORD;
  const pin = process.env.DEMO_PIN;
  if (!email || !password || !pin) throw new Error('Set DEMO_EMAIL, DEMO_PASSWORD and DEMO_PIN.');

  const { user } = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
  if (!user.emailVerified) throw new Error('Confirm the email first.');
  const uid = user.uid;
  await ensureUserDoc(user);
  const existing = (await getDocs(accountsRef(uid))).docs.filter((d) => d.id !== UNJUSTIFIED_WALLET_ID);
  if (existing.length) throw new Error(`Refusing: this account already has ${existing.length} wallets.`);
  await setPin(uid, pin);
  console.log('Account ready, PIN set');

  for (const w of SAMPLE_WALLETS)
    W[w.id] = await createWallet(uid, { name: w.name, shortName: SHORT[w.id], type: w.type, startingBalance: start[w.id], use: USE[w.id], tone: toneOf(w.type), blocked: false, currency: 'XAF' });
  for (const [id, name] of Object.entries(SAMPLE_CATEGORY_NAMES)) C[id] = await createCategory(uid, name, (SAMPLE_CATEGORY_TYPES[id] ?? 'Expense') as CategoryType, '');
  console.log('Wallets and categories made');

  // Income first: the other items say which income pays for them.
  const order = [...SAMPLE_BASKETS].sort((a, b) => Number(b.type === 'Income') - Number(a.type === 'Income'));
  for (const b of order) {
    const once = b.cadence === 'Once';
    const kind = once ? 'Variable' : 'Fixed';
    B[b.id] = await createBucket(uid, {
      name: b.name,
      description: b.description ?? '',
      deadline: b.deadline?.toDate() ?? null,
      currency: 'XAF',
      kind,
      type: b.type ?? 'Expense',
      cadence: b.cadence ?? null,
      repeats: once ? 'once' : 'monthly',
      targetAmount: b.targetAmount ?? null,
    });
    for (const it of SAMPLE_BASKET_ITEMS[b.id] ?? []) {
      const input: CreateBucketLineItemInput = {
        name: it.name,
        description: '',
        amount: it.amount,
        priority: 'Medium',
        necessity: 'MustHave',
        categoryId: C[it.categoryId!] ?? '',
        categoryType: (b.type ?? 'Expense') as CreateBucketLineItemInput['categoryType'],
        accountId: it.accountId ? W[it.accountId] : null,
        toAccountId: it.toAccountId ? W[it.toAccountId] : null,
        dueDate: it.dueDate?.toDate() ?? null,
        recurrence: it.recurrence ?? null,
        incomeMode: it.incomeMode ?? null,
        itemKind: it.itemKind ?? null,
        funding: it.funding?.map((f) => ({ lineId: I[f.lineId], amount: f.amount })) ?? null,
      };
      I[it.id] = await createBucketLineItem(uid, B[b.id], kind, input);
    }
  }
  console.log('Baskets made');

  for (const [n, o] of ops.entries()) {
    await o.run(uid);
    if ((n + 1) % 20 === 0) console.log(`${n + 1} of ${ops.length}`);
  }
  console.log(`Done: ${ops.length} entries for ${email}`);
  await signOut(getFirebaseAuth());
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
