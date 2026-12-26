import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basketActionHref, basketLine, basketPage, basketsOverview, buildBasketPlans, monthLine, monthsFrom, onlyMonth, orderRows } from '../src/entities/Money/model/baskets';
import { fillLinkedItem, emptyEntry, entryFromLink } from '../src/entities/Money/model/entry';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS, SAMPLE_BASKET_PAYMENTS } from '../src/entities/Money/api/sampleBaskets';

const now = new Date(2026, 11, 15, 10);
const plans = buildBasketPlans({ buckets: SAMPLE_BASKETS, itemsByBucket: SAMPLE_BASKET_ITEMS, payments: SAMPLE_BASKET_PAYMENTS, months: monthsFrom('2025-12', 25), toDisplay: (n) => n });
const plan = (id: string) => plans.find((p) => p.id === id)!;
const wallets = [
  { id: 'mtn', name: 'MTN Mobile Money', shortName: 'MTN', blocked: false },
  { id: 'everyday', name: 'Everyday', shortName: 'EVD', blocked: false },
  { id: 'rainy', name: 'Rainy day', shortName: 'RNY', blocked: true },
  { id: 'cash', name: 'Cash bag', shortName: 'CSH', blocked: false },
];

test('the Baskets summary adds up the design figures', () => {
  const o = basketsOverview(plans, now);
  assert.equal(o.count, 11);
  assert.deepEqual(o.regular, { spending: 294000, income: 400000, savings: 50000 });
  assert.equal(o.ahead?.total, 245000);
  assert.equal(o.ahead?.text, 'Holiday trip in January, car insurance in May');
  assert.equal(o.chart[0].total, 294000);
  assert.equal(o.chart[0].current, true);
});

test('each basket says how often it applies', () => {
  assert.equal(basketLine(plan('bills')), 'Every month');
  assert.equal(basketLine(plan('onetime')), 'Month by month');
  assert.equal(basketLine(plan('holiday')), 'One time, by 20 Jan');
  assert.equal(basketLine(plan('car')), 'Once a year');
  assert.equal(basketLine(plan('roof')), '188\u202f000 of 500\u202f000 saved');
  assert.equal(basketLine(plan('shop')), 'Every week, bit by bit');
  assert.equal(basketLine(plan('salary')), 'Every month, all at once');
});

test('Monthly bills in December: 44 000 left, unpaid by date then paid, latest first', () => {
  const v = basketPage(plan('bills'), '2026-12', now, wallets);
  assert.equal(v.card.figure, 44000);
  assert.equal(v.card.sub, '4 items to go');
  assert.deepEqual(
    v.rows.map((r) => r.name),
    ['Electricity', 'Internet', 'Water', 'TV subscription', 'Phone data', 'Cooking gas', 'Rent'],
  );
  assert.equal(v.stats.find((s) => s.label === 'Next')?.note, 'Electricity, 18 Dec');
  assert.equal(v.stats.find((s) => s.label === 'Paid from')?.value, 'MTN');
  assert.equal(v.months[0].note, 'Next month, 132\u202f000 to pay');
});

test('a weekly income has a row a week, filled in date order', () => {
  const v = basketPage(plan('shop'), '2026-12', now, wallets);
  assert.equal(v.card.tone, 'dark');
  assert.equal(v.card.figure, 90000);
  assert.deepEqual(
    v.rows.map((r) => `${r.name}:${r.done}`),
    ['Shop sales, week 3:false', 'Shop sales, week 4:false', 'Shop sales, week 2:true', 'Shop sales, week 1:true'],
  );
  assert.equal(v.rows[2].paidOn?.getDate(), 14);
});

test('a one-time basket shows the whole basket, not a month', () => {
  const v = basketPage(plan('holiday'), '2026-12', now, wallets);
  assert.equal(v.wholeBasket, true);
  assert.equal(v.card.figure, 185000);
  assert.equal(v.rows.length, 5);
  assert.equal(v.card.sub, '6 weeks to go');
});

test('savings: saved so far against the goal, with its off-plan first save', () => {
  const v = basketPage(plan('roof'), '2026-12', now, wallets);
  assert.equal(v.card.figure, 188000);
  assert.equal(v.stats[0].value, '312\u202f000');
  assert.equal(v.stats.find((s) => s.label === 'Kept in')?.note, 'Blocked');
});

test('a month line for the month filter', () => {
  assert.equal(monthLine(plan('holiday'), '2027-01'), '5 items, 4 to 20 January');
  assert.equal(monthLine(plan('shop'), '2027-01'), 'Every Monday');
  assert.equal(monthLine(plan('tenant'), '2027-01'), 'Expected 5 January');
  assert.equal(onlyMonth({ filters: [{ id: 'a', kind: 'rule', field: 'month', op: 'is', value: ['2027-01'] }], advanced: null, sorts: [], search: '' }), '2027-01');
});

test('Pay opens New entry with the item; nothing for paid or next-month rows', () => {
  const v = basketPage(plan('bills'), '2026-12', now, wallets);
  assert.equal(basketActionHref(plan('bills'), v.rows[0], now), '/new?type=expense&basket=bills&item=elec&wallet=mtn&amount=12000');
  assert.equal(basketActionHref(plan('bills'), v.rows[6], now), null);
  const jan = basketPage(plan('holiday'), '2026-12', now, wallets);
  assert.equal(basketActionHref(plan('holiday'), jan.rows[0], now), null);
  const roof = basketPage(plan('roof'), '2026-12', now, wallets);
  assert.equal(basketActionHref(plan('roof'), roof.rows[0], now), '/new?type=savings&from=everyday&to=rainy&amount=25000');
});

test('orderRows keeps rows with no date last among the unpaid', () => {
  const r = (key: string, due: Date | null, done = false) => ({ key, itemId: key, name: key, categoryId: null, walletId: null, toWalletId: null, due, amount: 1, paid: done ? 1 : 0, paidOn: done ? due : null, done });
  assert.deepEqual(
    orderRows([r('a', null), r('b', new Date(2026, 11, 3)), r('c', new Date(2026, 11, 1), true)]).map((x) => x.key),
    ['b', 'a', 'c'],
  );
});

test('a Pay link fills the item once the choices arrive', () => {
  const d = entryFromLink(new URLSearchParams('type=expense&basket=bills&item=elec&amount=12000'), now);
  assert.equal(d.itemId, 'elec');
  const item = { key: 'elec@2026-12', itemId: 'elec', bucketId: 'bills', bucketName: 'Monthly bills', name: 'Electricity', type: 'Expense' as const, categoryId: 'cat-bills', categoryName: 'Bills', left: 12000, accountId: 'mtn' };
  const filled = fillLinkedItem(d, [item]);
  assert.equal(filled?.categoryId, 'cat-bills');
  assert.equal(filled?.fromId, 'mtn');
  assert.equal(filled?.amount, '12000');
  assert.equal(fillLinkedItem(emptyEntry(now, 'expense'), [item]), null);
});

test('the list: a tag first, this month on the right, a marker only when next month changes', () => {
  const o = basketsOverview(plans, now);
  for (const r of o.rows) {
    assert.ok(['Fixed', 'Variable', 'One time', 'Savings', 'Income'].includes(r.tag), `${r.name}: ${r.tag}`);
    if (r.change) assert.notEqual(Math.round(r.change.next), Math.round(r.thisMonth));
    // A one-time basket that simply ends next month has no marker.
    if (r.tag === 'One time' && r.nextMonth < 0.5) assert.equal(r.change, null);
  }
  // Fixed needs every item to repeat; people can say otherwise.
  const bills = plans.find((p) => p.shape === 'regular' && p.flow === 'expense')!;
  const source = SAMPLE_BASKETS.find((b) => b.id === bills.id)!;
  const forced = buildBasketPlans({ buckets: [{ ...source, amountsKind: bills.kind === 'fixed' ? 'variable' : 'fixed' }], itemsByBucket: SAMPLE_BASKET_ITEMS, payments: SAMPLE_BASKET_PAYMENTS, months: monthsFrom('2025-12', 25), toDisplay: (n) => n })[0];
  assert.notEqual(forced.kind, bills.kind);
});

test('savings: what is already set aside counts, live from its wallet', async () => {
  const { startAmount, monthlyToReach } = await import('../src/entities/Money/model/baskets');
  const { emptyBasket, itemInputsOf, savingsPlanOf, basketProblems } = await import('../src/entities/Money/model/basketForm');
  const w = [{ id: 'sgc', name: 'SGC Bali', shortName: 'SGC', blocked: false, balance: 2_000_000 }];
  assert.equal(startAmount({ start: { walletId: 'sgc', mode: 'all', value: 0 }, growth: 'whenever', floor: null }, w), 2_000_000);
  assert.equal(startAmount({ start: { walletId: 'sgc', mode: 'percent', value: 40 }, growth: 'whenever', floor: null }, w), 800_000);
  assert.equal(startAmount({ start: { walletId: 'sgc', mode: 'amount', value: 3_000_000 }, growth: 'whenever', floor: null }, w), 2_000_000);
  assert.equal(startAmount(null, w), 0);
  // By a date: 5 000 000, 800 000 set aside, December to May is 6 months.
  assert.equal(monthlyToReach(5_000_000, 800_000, new Date(2027, 4, 31), '2026-12'), 700_000);
  const d = { ...emptyBasket('savings', new Date(2026, 11, 15)), name: 'Rainy Day', growth: 'whenever' as const, floor: '500000', startOn: true, startWalletId: 'sgc', startMode: 'percent' as const, startValue: '40', toId: 'rainy' };
  assert.deepEqual(savingsPlanOf(d), { start: { walletId: 'sgc', mode: 'percent', value: 40 }, growth: 'whenever', floor: 500_000 });
  // Whenever needs no amount and no wallet to take from, and plans nothing.
  const p = basketProblems(d, []);
  assert.equal(p.each, null);
  assert.equal(p.wallet, null);
  assert.equal(itemInputsOf(d, null)[0].amount, 0);
});

test('a skipped item stays in sight, with what it would plan, and every item shows its months', async () => {
  const { everyItem, skippedIn } = await import('../src/entities/Money/model/baskets');
  const bills = SAMPLE_BASKET_ITEMS.bills;
  const rent = bills.find((i) => i.name === 'Rent')!;
  const skippedItems = bills.map((i) => (i.id === rent.id ? { ...i, excludedMonths: ['2027-01'] } : i));
  const basket = SAMPLE_BASKETS.find((b) => b.id === 'bills')!;
  const s = skippedIn(skippedItems, '2027-01', basket);
  assert.deepEqual(s.map((x) => x.name), ['Rent']);
  assert.ok(s[0].usual > 0);
  assert.deepEqual(skippedIn(skippedItems, '2026-12', basket), []);
  const again = buildBasketPlans({ buckets: SAMPLE_BASKETS, itemsByBucket: { ...SAMPLE_BASKET_ITEMS, bills: skippedItems }, payments: SAMPLE_BASKET_PAYMENTS, months: monthsFrom('2025-12', 25), toDisplay: (n) => n });
  const rows = everyItem(again.find((p) => p.id === 'bills')!, skippedItems, ['2026-11', '2026-12', '2027-01'], '2026-12');
  const r = rows.find((x) => x.name === 'Rent')!;
  assert.deepEqual(r.marks.map((m) => m.mark), ['paid', 'paid', 'skipped']);
  assert.equal(r.stopped, false);
});
