// What the pages are given from a ledger, where it is new or easy to get
// wrong: sections, pace, a changed rhythm, parts of a repayment, money lent.
// Made-up records.
process.env.TZ = 'Africa/Douala';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import { ALWAYS, makeBasket, makeChange, makeEntry, makeItem, makeLedger, makeWallet, type Basket, type Change, type Entry, type Item } from '../src/core/ledger';
import { pageRecords } from '../src/core/ledger/view/records';
import { withDebtPlan } from '../src/core/shared/firestore/debtPlanItems';
import { itemOccurrenceDetail } from '../src/core/shared/budget/monthBudget';
import { SAMPLE_DEBTS } from '../src/entities/Money/api/sampleDebts';
import { debtMonth } from '../src/entities/Money/model/debtMonth';
import { inSections, paceWords, sectionOf } from '../src/entities/Money/model/lineSections';
import { draftOfItem, emptyItem, itemInputOf } from '../src/entities/Money/model/basketForm';

const s = { by: 'ama', now: Timestamp.fromDate(new Date('2026-12-15T12:00')) };
const wallet = makeWallet({ id: 'momo', name: 'MoMo', type: 'mobile_money', currency: 'XAF' }, s);
function pages(g: { baskets?: Basket[]; items?: Item[]; entries?: Entry[]; changes?: Change[] }) {
  return pageRecords({ ledger: makeLedger({ id: 'l', name: 'Home', homeCurrency: 'XAF', timeZone: 'Africa/Douala', ownerName: 'Ama' }, s), wallets: [wallet], baskets: [], items: [], entries: [], changes: [], months: [], categories: [], ...g }, { uid: 'ama', today: '2026-12-15' });
}
const bills = makeBasket({ id: 'bills', type: 'spending', name: 'Bills', currency: 'XAF' }, s);
const line = (id: string, g: Partial<Item> = {}) => makeItem({ id, basketId: 'bills', name: id, direction: 'out', amounts: [{ from: ALWAYS, amount: 1000 }], repeat: [{ from: '2026-09-05', every: 'month', days: [5], until: null }], ...g }, s);

test('sections: by rhythm, with how it is spent first; one kind has no heading', () => {
  const kinds = new Map([
    ['rent', { recurrence: { frequency: 'Monthly' as const, interval: 1 }, behaviour: 'at_once' as const }],
    ['water', { recurrence: { frequency: 'Quarterly' as const, interval: 1 }, behaviour: 'at_once' as const }],
    ['taxi', { recurrence: { frequency: 'Monthly' as const, interval: 1 }, behaviour: 'bit_by_bit' as const }],
    ['tv', { recurrence: { frequency: 'Once' as const, interval: 1 }, behaviour: 'at_once' as const }],
  ]);
  const rows = ['tv', 'taxi', 'water', 'rent'].map((itemId) => ({ itemId }));
  assert.deepEqual(inSections(rows, kinds).map((x) => [x.title, x.rows.map((r) => r.itemId)]), [['Every month', ['rent']], ['Every 3 months', ['water']], ['Spent bit by bit', ['taxi']], ['One time', ['tv']]]);
  assert.deepEqual(inSections([{ itemId: 'rent' }], kinds).map((x) => x.title), [null]);
  assert.equal(sectionOf({ recurrence: { frequency: 'Weekly', interval: 2 } }), 'Every 2 weeks');
});

test('pace: about how much a day, on the days it is spent', () => {
  assert.match(paceWords({ is: 'left', perDay: 2000, daysLeft: 12, left: 24000 }, 'working')!, /^About 2\D000 a working day, 12 days left$/);
  assert.equal(paceWords({ is: 'left', perDay: null, daysLeft: 1, left: 500 }, 'any'), '1 day left');
  assert.equal(paceWords({ is: 'finished', perDay: null, daysLeft: 3, left: 0 }, 'every'), 'All used');
});

test('charges: what left the wallet has them, what the line was paid does not', () => {
  const t: { amount: number; signedAmount?: number; charges?: number } = pages({ baskets: [bills], items: [line('power')], entries: [makeEntry({ id: 'e', type: 'out', day: '2026-12-05', amount: 1000, fee: 30, fromWalletId: 'momo', forItemId: 'power' }, s)] }).transactions[0];
  assert.deepEqual([t.amount, t.signedAmount, t.charges], [1000, -1030, 30]);
});

test('a line whose rhythm changed: its months before keep their plan, and the form shows it as it is now', () => {
  const i = line('water', { amounts: [{ from: ALWAYS, amount: 1000 }, { from: '2026-12-01', amount: 3000 }], repeat: [{ from: '2026-09-05', every: 'month', days: [5], until: null }, { from: '2026-12-20', every: 'quarter', days: [20], until: null }] });
  const shown = pages({ baskets: [bills], items: [i] }).itemsByBucket.bills[0];
  const plan = (m: string) => itemOccurrenceDetail(shown, m, null)?.planned ?? 0;
  assert.deepEqual(['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-03'].map(plan), [1000, 1000, 1000, 3000, 0, 3000]);
  const d = draftOfItem(shown as never);
  assert.deepEqual([d.amount, d.often, d.due], ['3000', 'quarter', '2026-12-20']);
});

test('days of a daily line changed or skipped are the month\'s own total', () => {
  const i = line('bread', { repeat: [{ from: '2026-12-01', every: 'week', days: [], until: null }] });
  const changes = [makeChange({ kind: 'changed', itemId: 'bread', from: '2026-12-08', amount: 1500 }, s), makeChange({ kind: 'skipped', itemId: 'bread', from: '2026-12-15' }, s)];
  const shown = pages({ baskets: [bills], items: [i], changes }).itemsByBucket.bills[0];
  // 1, 8, 15, 22 and 29 December: one skipped, one at 1 500.
  assert.equal(itemOccurrenceDetail(shown, '2026-12', null)!.planned, 4500);
});

test('money lent and repaid belongs to its debt in the month, not to unplanned spending', () => {
  const debt = (id: string, direction: 'owe' | 'owed') => makeBasket({ id, type: 'debt', name: id, currency: 'XAF', startsOn: '2026-12-01', debt: { direction, toYourself: false, with: null, interest: null, priority: null, confidence: null } }, s);
  const side = (id: string, basketId: string, direction: 'in' | 'out', g: Partial<Item> = {}) => makeItem({ id, basketId, name: id, direction, repeat: [], ...g }, s);
  const r = pages({
    baskets: [debt('kofi', 'owed'), debt('bank', 'owe')],
    items: [side('k-out', 'kofi', 'out'), side('k-in', 'kofi', 'in'), side('b-in', 'bank', 'in'), side('b-out', 'bank', 'out'), side('b-20', 'bank', 'out', { dueDate: '2026-12-20', amounts: [{ from: ALWAYS, amount: 400 }] }), side('b-rest', 'bank', 'out', { dueDate: '2027-02-01' })],
    entries: [
      makeEntry({ id: 'lent', type: 'out', day: '2026-12-02', amount: 700, fromWalletId: 'momo', forItemId: 'k-out' }, s),
      makeEntry({ id: 'got', type: 'in', day: '2026-12-02', amount: 1000, toWalletId: 'momo', sourceItemId: 'b-in' }, s),
      makeEntry({ id: 'part', type: 'out', day: '2026-12-10', amount: 150, fromWalletId: 'momo', forItemId: 'b-20' }, s),
    ],
  });
  const bank = r.debts.find((d) => d.id === 'bank')!;
  // Paid in part, it is still planned for the rest. No amount: everything left that day.
  assert.deepEqual(bank.paymentPlan.scheduled!.map((x) => [x.amountMode, x.amount, x.repaymentId]), [['set', 250, null], ['everything', null, null]]);
  assert.equal(bank.currentBalance, 850);
  const month = withDebtPlan({ buckets: [], itemsByBucket: {}, debts: r.debts, transactions: r.transactions, now: new Date('2026-12-15T12:00') });
  assert.deepEqual(month.transactions.filter((t) => t.direction === 'Outflow').map((t) => t.bucketItem?.bucketId), ['debt-repayments', 'debt-repayments']);
  assert.ok(month.itemsByBucket['debt-repayments'].some((i) => i.name === 'Lent: kofi'));
  // The Debt repayments page is about what you pay back: money lent is not on it.
  const src = (i: number, id: string, side: 'owe' | 'owed') => ({ ...SAMPLE_DEBTS[i], id, name: id, side });
  const row = (id: string, actual: number) => ({ bucketId: 'debt-repayments', itemId: `debt_${id}_paid_x`, name: id, planned: actual, actual, due: null, accountId: null, archived: false }) as never;
  const page = debtMonth([row('kofi', 700), row('bank', 150)], [src(1, 'kofi', 'owed'), src(0, 'bank', 'owe')], new Date('2026-12-15T12:00'));
  assert.deepEqual([page.groups.map((g) => g.name), page.planned, page.lent], [['bank'], 150, 700]);
});

test('the item form says how it is spent, for spending only', () => {
  const d = { ...emptyItem(), name: 'Taxi', amount: '20000', how: 'bit_by_bit' as const, spendDays: 'working' as const };
  const how = (x: ReturnType<typeof itemInputOf>) => x as { behaviour?: string; spendDays?: string | null };
  const on = how(itemInputOf(d, { kind: 'expense', startMonth: '', neededBy: '' }));
  assert.deepEqual([on.behaviour, on.spendDays], ['bit_by_bit', 'working']);
  assert.equal(how(itemInputOf(d, { kind: 'income', startMonth: '', neededBy: '' })).behaviour, undefined);
  assert.equal(how(itemInputOf({ ...d, how: 'at_once' }, { kind: 'expense', startMonth: '', neededBy: '' })).spendDays, null);
});
