import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balanceOf, billsOf, dayMarks, moneyToMove, paymentsLeft, unaccountedOf, whereItWent, walletTone, type HomeItem, type HomeWallet } from '../src/entities/Money/model/home';
import { amount, fcfa, signed } from '../src/entities/Money/model/format';

// The design's sample month: Ama, December 2026.
const wallets: HomeWallet[] = [
  { id: 'everyday', name: 'Everyday', type: 'Current Account', balance: 332000, locked: 0, frozen: false, notSpendable: false },
  { id: 'mtn', name: 'MTN Mobile Money', type: 'Mobile Money', balance: 45000, locked: 0, frozen: false, notSpendable: false },
  { id: 'cash', name: 'Cash bag', type: 'Cash', balance: 35000, locked: 0, frozen: false, notSpendable: false },
  { id: 'rainy', name: 'Rainy day', type: 'Savings Account', balance: 188000, locked: 0, frozen: false, notSpendable: false },
];

const d = (day: number) => new Date(2026, 11, day);
const bill = (key: string, name: string, day: number, amt: number, accountId: string, actual = 0): HomeItem => ({
  key, bucketId: 'bills', bucketName: 'Monthly bills', name, type: 'Expense', archived: false, closed: false,
  due: d(day), dueDates: [d(day)], unitAmount: amt, available: amt, actual, accountId,
});

const items: HomeItem[] = [
  bill('elec', 'Electricity', 18, 12000, 'mtn'),
  bill('net', 'Internet', 20, 15000, 'mtn'),
  bill('water', 'Water', 22, 5000, 'cash'),
  bill('tv', 'TV subscription', 28, 12000, 'mtn'),
  bill('school', 'School fees', 30, 32000, 'mtn'),
  bill('rent', 'Rent', 1, 50000, 'everyday', 50000),
];

test('account balance, spendable and savings', () => {
  assert.deepEqual(balanceOf(wallets), { total: 600000, spendable: 412000, savings: 188000, walletCount: 4 });
});

test('bills left this month, soonest first', () => {
  const left = paymentsLeft(items);
  assert.deepEqual(left.map((p) => p.name), ['Electricity', 'Internet', 'Water', 'TV subscription', 'School fees']);
  assert.deepEqual(billsOf(left), { total: 76000, count: 5 });
});

test('money to move covers the wallet that runs short first', () => {
  const move = moneyToMove(wallets, paymentsLeft(items))!;
  assert.equal(move.toId, 'mtn');
  assert.equal(move.fromId, 'everyday');
  assert.equal(move.amount, 26000);
  assert.equal(move.inWallet, 45000);
  assert.equal(move.billsDue, 71000);
  assert.equal(move.by.getDate(), 30);
});

test('nothing to move when every bill is covered', () => {
  assert.equal(moneyToMove(wallets, paymentsLeft(items.slice(0, 2))), null);
});

test('calendar marks due and paid days', () => {
  const marks = dayMarks(items);
  assert.equal(marks.get(18), 'due');
  assert.equal(marks.get(1), 'paid');
  assert.equal(marks.has(15), false);
});

test('where it went groups spending by basket', () => {
  const spend: HomeItem[] = [
    { ...bill('a', 'Rent', 1, 96000, 'x', 96000) },
    { ...bill('b', 'Groceries', 2, 62000, 'x', 62000), bucketId: 'food', bucketName: 'Food' },
    { ...bill('c', 'Taxi', 3, 22000, 'x', 22000), bucketId: 'transport', bucketName: 'Transport' },
    { ...bill('d', 'Books', 4, 18000, 'x', 18000), bucketId: 'school', bucketName: 'School fees' },
  ];
  const w = whereItWent(spend, 0);
  assert.equal(w.total, 198000);
  assert.deepEqual(w.slices.map((s) => s.name), ['Monthly bills', 'Food', 'Transport', 'School fees']);
  assert.equal(whereItWent(spend, 5000).slices.at(-1)!.name, 'Everything else');
});

test('wallet card colours follow the wallet type', () => {
  assert.deepEqual(wallets.map((w) => walletTone(w.type)), ['red', 'black', 'gunmetal', 'offwhite']);
});

test('money is written with thin spaces', () => {
  assert.equal(amount(600000), '600\u202f000');
  assert.equal(fcfa(26000), '26\u202f000 FCFA');
  assert.equal(signed(45000), '+45\u202f000');
});

test('the preview sample matches the design figures', async () => {
  const { sampleHome } = await import('../src/entities/Money/api/sampleHome');
  const h = sampleHome();
  assert.equal(h.balance.total, 600000);
  assert.deepEqual(h.bills, { total: 76000, count: 5 });
  assert.equal(h.move?.amount, 26000);
  assert.equal(h.spending.total, 198000);
  assert.deepEqual(h.spending.slices.map((s) => s.amount), [96000, 62000, 22000, 18000]);
});

test('unaccounted for shows only what is missing', () => {
  assert.equal(unaccountedOf(11500), 11500);
  assert.equal(unaccountedOf(0.2), 0);
  assert.equal(unaccountedOf(-4000), 0);
});
