import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abbreviate, blockEffect, nameTaken, orderCards, patternOf, splitOf, toneOf, whereMoneySits } from '../src/entities/Money/model/wallets';
import { balancesAfter, cashFlow, chartTop, coverOf, howYouUse, latestCheck, paysFor, plannedSplit, rowsFor, windowLabel } from '../src/entities/Money/model/walletDetail';
import { SAMPLE_CHECKS, SAMPLE_WALLET_VIEWS, samplePayments, sampleWalletRows } from '../src/entities/Money/api/sampleWallets';

const now = new Date(2026, 11, 15, 10, 0);
const mtnRows = () => rowsFor(sampleWalletRows(), 'mtn');
const since = new Date(2026, 0, 12);

test('a new wallet gets an abbreviation the person can change', () => {
  assert.equal(abbreviate('MTN Mobile Money'), 'MTN');
  assert.equal(abbreviate('Cash'), 'CSH');
  assert.equal(abbreviate('Rainy day'), 'RNY');
  assert.equal(abbreviate('  '), '');
});

test('wallet names are unique, ignoring case and spaces', () => {
  assert.equal(nameTaken(' cash bag ', SAMPLE_WALLET_VIEWS), true);
  assert.equal(nameTaken('Cash bag', SAMPLE_WALLET_VIEWS, 'cash'), false);
  assert.equal(nameTaken('Online shopping', SAMPLE_WALLET_VIEWS), false);
});

test('cards take their colour from the type unless one was chosen', () => {
  assert.equal(toneOf('Current Account'), 'red');
  assert.equal(toneOf('Mobile Money'), 'black');
  assert.equal(toneOf('Cash'), 'gunmetal');
  assert.equal(toneOf('Prepaid Card'), 'slate');
  assert.equal(toneOf('Savings Account'), 'offwhite');
  assert.equal(toneOf('Cash', 'ocean'), 'ocean');
  assert.equal(toneOf('Cash', 'purple'), 'gunmetal');
  // The five names written before there were twelve.
  assert.equal(toneOf('Cash', 'brand'), 'red');
  assert.equal(toneOf('Cash', 'dark'), 'black');
  assert.equal(toneOf('Cash', 'gunmetal'), 'gunmetal');
  assert.equal(toneOf('Cash', 'grey'), 'slate');
  assert.equal(toneOf('Cash', 'light'), 'offwhite');
  assert.equal(patternOf({ type: 'Savings Account', blocked: false }), 'growth');
  assert.equal(patternOf({ type: 'Mobile Money', blocked: true }), 'growth');
  assert.equal(patternOf({ type: 'Mobile Money', blocked: false }), 'coin');
  assert.deepEqual(orderCards(SAMPLE_WALLET_VIEWS).map((w) => w.id), ['everyday', 'mtn', 'cash', 'rainy']);
});

test('where the money sits, and what blocking MTN Mobile Money changes', () => {
  assert.deepEqual(splitOf(SAMPLE_WALLET_VIEWS), { total: 600000, spendable: 412000, savings: 188000 });
  const bars = whereMoneySits(SAMPLE_WALLET_VIEWS);
  assert.deepEqual(bars.map((b) => [b.label, b.balance, b.savings]), [['EVD', 332000, false], ['MTN', 45000, false], ['CSH', 35000, false], ['RNY', 188000, true]]);
  assert.equal(bars[0].share, 1);
  const block = blockEffect(SAMPLE_WALLET_VIEWS, 'mtn', true);
  assert.deepEqual([block.after.spendable, block.after.savings], [367000, 233000]);
  const blocked = SAMPLE_WALLET_VIEWS.map((w) => (w.id === 'mtn' ? { ...w, blocked: true } : w));
  const unblock = blockEffect(blocked, 'mtn', false);
  assert.deepEqual([unblock.before.spendable, unblock.after.spendable, unblock.after.savings], [367000, 412000, 188000]);
});

test('left in the wallet after each entry, worked back from now', () => {
  const after = balancesAfter(mtnRows(), 'mtn', 45000);
  assert.equal(after.get('sales-14'), 45000);
  assert.equal(after.get('airtime-14'), 0);
  assert.equal(after.get('move-13'), 2000);
  assert.equal(after.get('eating-13'), 52000);
  assert.equal(after.get('customer-11'), 60000);
});

test('cash flow over the last 4 weeks, transfers included', () => {
  const flow = cashFlow(mtnRows(), 'mtn', 'month', now, since);
  assert.equal(flow.range, 'Last 4 weeks, 18 November to 15 December');
  assert.deepEqual(flow.bars.map((b) => b.label), ['18 Nov', '25 Nov', '2 Dec', '9 Dec']);
  assert.deepEqual(flow.bars.map((b) => [b.moneyIn, b.moneyOut]), [[40000, 21800], [30000, 12000], [40000, 24500], [70000, 63000]]);
  assert.deepEqual([flow.moneyIn, flow.moneyOut, flow.leftOver], [180000, 121300, 58700]);
});

test('cash flow for the other periods', () => {
  const week = cashFlow(mtnRows(), 'mtn', 'week', now, since);
  assert.equal(week.range, '9 to 15 December 2026');
  assert.deepEqual(week.bars.map((b) => b.label), ['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
  const quarter = cashFlow(mtnRows(), 'mtn', 'quarter', now, since);
  assert.equal(quarter.range, 'October to December 2026');
  assert.deepEqual(quarter.bars.map((b) => b.label), ['Oct', 'Nov', 'Dec']);
  const year = cashFlow(mtnRows(), 'mtn', 'year', now, since);
  assert.equal(year.bars.length, 12);
  assert.equal(year.bars[8].moneyOut, 11600);
  const all = cashFlow(mtnRows(), 'mtn', 'all', now, since);
  assert.equal(all.range, 'Since you added it on 12 January 2026');
  assert.deepEqual(all.bars.map((b) => b.label), ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec']);
  assert.deepEqual(chartTop(70000), { top: 80000, step: 20000 });
  assert.deepEqual(chartTop(0), { top: 4, step: 1 });
});

test('planned or unplanned, and what it pays for, over 4 weeks', () => {
  const split = plannedSplit(mtnRows(), now);
  assert.deepEqual([split.total, split.planned.amount, split.planned.count, split.unplanned.amount, split.unplanned.count], [71300, 53800, 7, 17500, 4]);
  assert.deepEqual(paysFor(mtnRows(), now).map((p) => [p.label, p.amount]), [['Monthly bills', 33800], ['Not in a basket', 17500], ['Food', 16000], ['Transport', 4000]]);
});

test('how the wallet is used', () => {
  assert.deepEqual(howYouUse(mtnRows(), now, since), { often: '3 times a week', entries: 11, average: 6482, unplannedMonthly: 2000, neededMonthly: 17167, months: 3 });
  assert.equal(howYouUse([], now, null).often, 'Not yet');
});

test('what MTN Mobile Money can cover this month', () => {
  const cover = coverOf(45000, samplePayments('mtn'));
  assert.equal(cover.needed, 71000);
  assert.equal(cover.count, 4);
  assert.equal(cover.missing, 26000);
  assert.equal(cover.by?.getDate(), 30);
  assert.equal(cover.until?.getDate(), 30);
  assert.equal(coverOf(100000, samplePayments('mtn')).by, null);
});

test('the latest balance check as a statement', () => {
  const check = latestCheck(SAMPLE_CHECKS, mtnRows(), 'mtn', 45000);
  assert.ok(check);
  assert.deepEqual([check.opening, check.moneyIn, check.moneyOut, check.should, check.counted, check.gap, check.status], [29000, 110000, 87500, 51500, 45000, -6500, 'off']);
  assert.equal(windowLabel(check.from, check.to), '1 to 15 December');
  assert.equal(latestCheck(SAMPLE_CHECKS, mtnRows(), 'cash', 35000), null);
});

test('nameProblems: empty, taken name, taken abbreviation, and the wallet being edited', async () => {
  const { nameProblems } = await import('../src/entities/Money/model/wallets');
  const ws = [
    { id: 'a', name: 'MTN Mobile Money', shortName: 'MTN' },
    { id: 'b', name: 'Cash bag', shortName: 'CSH' },
  ];
  assert.deepEqual(nameProblems('', '', ws), { name: 'Give this wallet a name.', shortName: 'Give it a short name for charts.' });
  assert.equal(nameProblems(' mtn mobile money ', 'NEW', ws).name, 'You already have a wallet called MTN Mobile Money. Try another name.');
  assert.equal(nameProblems('Online shopping', 'csh', ws).shortName, 'CSH is already used by Cash bag.');
  assert.deepEqual(nameProblems('MTN Mobile Money', 'MTN', ws, 'a'), { name: null, shortName: null });
});

test('amountOf reads spaces and commas, and anything else as 0', async () => {
  const { amountOf } = await import('../src/entities/Money/model/wallets');
  assert.equal(amountOf('25 000'), 25000);
  assert.equal(amountOf('25,000'), 25000);
  assert.equal(amountOf('12.345'), 12.35);
  assert.equal(amountOf('abc'), 0);
  assert.equal(amountOf('-5'), 0);
});

test('payments with no set day still count, with no date to show', () => {
  const cover = coverOf(1000, [{ key: 'groceries@2026-12', bucketId: 'food', name: 'Groceries', basket: 'Food', due: null, amount: 5000 }]);
  assert.equal(cover.count, 1);
  assert.equal(cover.until, null);
  assert.equal(cover.by, null);
  assert.equal(cover.missing, 4000);
});

test('a wallet can have a colour of its own', async () => {
  const { customColourOf, isLightColour, toneOf } = await import('../src/entities/Money/model/wallets');
  assert.equal(customColourOf('#1a2b3c'), '#1A2B3C');
  assert.equal(customColourOf('red'), null);
  assert.equal(customColourOf('#12345'), null);
  assert.equal(toneOf('Mobile Money', '#1A2B3C'), toneOf('Mobile Money'));
  assert.equal(isLightColour('#FFFFFF'), true);
  assert.equal(isLightColour('#E9041E'), false);
  assert.equal(isLightColour('#000000'), false);
});
