import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthTotals } from '../src/core/shared/budget/monthTotals';
import { buildMonthBudget } from '../src/core/shared/budget/monthBudget';
import { budgetView, quietDates, type BudgetInput } from '../src/entities/Money/model/budget';
import { budgetItemView, coverSources, leftTargets } from '../src/entities/Money/model/budgetItem';
import { keptForLater, spread, takeFrom, withMoves, type BudgetMove } from '../src/entities/Money/model/budgetMoves';
import { firstSplit, fitWays, incomePlan, oneTimeBasket, planMoves, planPlaces } from '../src/entities/Money/model/budgetPlan';
import { movesView, walletPlan } from '../src/entities/Money/model/monthMoves';
import { SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS } from '../src/entities/Money/api/sampleBaskets';
import { SAMPLE_BUDGET_BASKETS, SAMPLE_BUDGET_TXS, SAMPLE_MOVES, SAMPLE_NOTES, SAMPLE_TRANSFERS, sampleMonthBudget, sampleMonthInput } from '../src/entities/Money/api/sampleBudget';
import { SAMPLE_WALLETS } from '../src/entities/Money/api/sampleHome';
import { budgetSheet } from '../src/features/ShareEntries/model/sheet';
import { sheetPdf } from '../src/features/ShareEntries/model/pdf';

const now = new Date(2026, 11, 15, 10);
const name = (id: string | null) => SAMPLE_WALLETS.find((w) => w.id === id)?.name ?? '';
const item = (bucketId: string, itemId: string, month: string) => ({ kind: 'item' as const, bucketId, itemId, month });
let n = 0;
const move = (month: string, from: BudgetMove['from'], to: BudgetMove['to'], amount: number, reason: BudgetMove['reason'] = 'reallocate_leftover'): BudgetMove => ({ id: `t${(n += 1)}`, month, from, to, amount, reason, transferId: null, at: now });

/** A month with extra moves, through Dreda's engine, as the page reads it. */
function month(m: string, extra: BudgetMove[] = []): BudgetInput & { moves: BudgetMove[] } {
  const touching = [...SAMPLE_MOVES, ...extra].filter((x) => [x.month, ...[x.from, x.to].map((e) => (e.kind === 'item' ? e.month : ''))].includes(m));
  const raw = buildMonthBudget({ ...sampleMonthInput(m), allocations: touching.map((x) => ({ ...x, currency: 'XAF', revertedAt: null })) as never });
  return {
    month: m,
    now,
    ...withMoves(raw, monthTotals(raw, now), touching),
    wallets: SAMPLE_WALLETS,
    baskets: SAMPLE_BUDGET_BASKETS,
    txs: SAMPLE_BUDGET_TXS,
    dates: quietDates(m, SAMPLE_BASKETS, SAMPLE_BASKET_ITEMS),
    moves: touching,
    transfers: m === '2026-12' ? SAMPLE_TRANSFERS : [],
  };
}
const plans = [{ id: 'roof', target: 500000, paidEver: 188000 }];
const barsAddUp = (input: BudgetInput) => {
  for (const b of budgetView(input).chart.bars) assert.equal(b.parts.reduce((s, p) => s + p.value, 0), b.total, b.key);
};

test('plan what is left: the design split, recorded, leaves nothing unplanned', () => {
  const dec = month('2026-12');
  const { suggested, others } = planPlaces({ budget: dec.budget, next: month('2027-01').budget, nextMoves: [], baskets: SAMPLE_BUDGET_BASKETS, plans });
  assert.deepEqual(suggested.map((s) => [s.name, s.need]), [['Holiday trip', 185000], ['Roof repair', 312000]]);
  assert.ok(others.some((o) => o.name === 'Food'));
  assert.deepEqual(firstSplit(56000, suggested), [40000, 16000]);

  const moves = planMoves('2026-12', [{ place: suggested[0], amount: 40000 }, { place: suggested[1], amount: 16000 }]).map((m) => move(m.month, m.from, m.to, m.amount));
  assert.equal(moves.reduce((s, m) => s + m.amount, 0), 56000);
  const after = month('2026-12', moves);
  assert.equal(after.totals.leftToPlan, 0);
  assert.equal(after.totals.savings.planned, 66000);
  assert.equal(after.totals.expenses.planned, 294000);
  assert.equal(keptForLater(after.moves, '2026-12'), 40000);
  barsAddUp(after);
  assert.equal(budgetView(after).chart.bars.find((b) => b.key === 'all')!.total, 400000);

  // January needs 40 000 less, and the trip still plans 185 000.
  const before = month('2027-01');
  const jan = month('2027-01', moves);
  assert.equal(jan.totals.leftToPlan, before.totals.leftToPlan + 40000);
  assert.equal(jan.budget.buckets.find((b) => b.bucketId === 'holiday')!.available, 185000);
  assert.equal(planPlaces({ budget: after.budget, next: jan.budget, nextMoves: jan.moves, baskets: SAMPLE_BUDGET_BASKETS, plans }).suggested[0].need, 145000);
  barsAddUp(jan);
});

test('a split never gives a basket more than it needs', () => {
  assert.deepEqual(firstSplit(56000, [{ need: 10000 }, { need: 5000 }]), [10000, 5000]);
  assert.deepEqual(firstSplit(2000, [{ need: 10000 }]), [2000]);
  assert.deepEqual(firstSplit(2000, []), []);
});

test('ways to make January fit, and using the wallet makes it fit', () => {
  const jan = month('2027-01');
  const dec = month('2026-12');
  const ways = fitWays({ budget: jan.budget, totals: jan.totals, baskets: SAMPLE_BUDGET_BASKETS, wallets: SAMPLE_WALLETS, current: dec.budget, moves: [] });
  assert.deepEqual(ways.map((w) => w.kind), ['wallet', 'later', 'pause']);
  const over = -jan.totals.leftToPlan;
  const w = ways[0];
  assert.ok(w.kind === 'wallet' && w.walletId === 'everyday' && w.amount === over);
  assert.ok(ways[1].kind === 'later' && ways[1].itemName === 'Hotel' && ways[1].month === '2027-02' && ways[1].amount === 40000);
  assert.ok(ways[2].kind === 'pause' && ways[2].amount === 50000 && ways[2].itemIds.length === 2);

  const promised = takeFrom(w.amount, w.places).map((p) => move('2027-01', { kind: 'savings', accountId: 'everyday' }, p.place, p.amount));
  assert.equal(promised.reduce((s, m) => s + m.amount, 0), over);
  const after = month('2027-01', promised);
  assert.equal(after.totals.leftToPlan, 0);
  assert.equal(after.totals.expenses.planned, jan.totals.expenses.planned);
  barsAddUp(after);
  assert.deepEqual(fitWays({ budget: after.budget, totals: after.totals, baskets: SAMPLE_BUDGET_BASKETS, wallets: SAMPLE_WALLETS, current: dec.budget, moves: after.moves }), []);
  assert.deepEqual(fitWays({ budget: dec.budget, totals: dec.totals, baskets: SAMPLE_BUDGET_BASKETS, wallets: SAMPLE_WALLETS, current: dec.budget, moves: [] }), []);
});

const viewOf = (input: BudgetInput & { moves: BudgetMove[] }, itemId: string, notes: typeof SAMPLE_NOTES = []) => budgetItemView({ item: input.budget.items.find((i) => i.itemId === itemId)!, budget: input.budget, moves: input.moves, notes, now, dates: input.dates!, walletName: name });

test('an item over plan, covered in full, then no longer open', () => {
  const nov = month('2026-11');
  const v = viewOf(nov, 'groceries');
  assert.deepEqual([v.state, v.label, v.figure, v.planned, v.actual, v.toCover], ['over', 'Over plan', 4000, 46000, 50000, 4000]);
  const sources = coverSources(nov.budget, nov.totals.leftToPlan, 'food');
  assert.ok(sources.every((s) => s.room > 0 && s.key !== 'food'));
  assert.equal(sources.at(-1)!.key, 'pool');
  const covers = takeFrom(4000, sources[0].places.concat(sources[1].places)).map((p) => move('2026-11', p.place, item('food', 'groceries', '2026-11'), p.amount, 'cover_overspend'));
  const after = viewOf(month('2026-11', covers), 'groceries');
  assert.deepEqual([after.label, after.figure, after.planned, after.toCover, after.chip], ['Over, covered', 4000, 46000, 0, 'Over, covered']);
  assert.equal(after.moves.length, covers.length);
  // Moving between baskets changes no total.
  assert.equal(month('2026-11', covers).totals.expenses.planned, nov.totals.expenses.planned);
});

test('an overspend that was covered and explained says both', () => {
  const v = viewOf(month('2026-10'), 'taxi', SAMPLE_NOTES);
  assert.equal(v.label, 'Over, explained');
  assert.equal(v.moves[0].title.replace('\u202f', ' '), '2 000 from Not planned yet');
  assert.equal(v.noteText, 'Noticed later. It could not have been avoided. Fares went up after the rains.');
});

test('money left can go to another basket, savings or next month', () => {
  const nov = month('2026-11');
  const taxi = nov.budget.items.find((i) => i.itemId === 'taxi')!;
  const v = viewOf(nov, 'taxi');
  assert.deepEqual([v.state, v.label, v.left], ['left', 'Money left', 2000]);
  const t = leftTargets(taxi, nov.budget, SAMPLE_BUDGET_BASKETS, name);
  assert.deepEqual(t.savings.map((s) => [s.name, s.walletName]), [['Roof repair', 'Rainy day']]);
  assert.ok(!t.baskets.some((b) => b.id === 'transport'));
  assert.equal(t.nextMonth!.month, '2026-12');

  const on = move('2026-11', item('transport', 'taxi', '2026-11'), t.nextMonth!.place, 2000);
  assert.equal(viewOf(month('2026-11', [on]), 'taxi').left, 0);
  // December has 2 000 more for taxis, and none of its own income is used for it.
  const dec = month('2026-12', [on]);
  assert.equal(dec.budget.items.find((i) => i.itemId === 'taxi')!.available, 38000);
  assert.equal(dec.totals.leftToPlan, 56000);
  barsAddUp(dec);
});

test('a payment still to come says its day', () => {
  const v = viewOf(month('2026-12'), 'elec');
  assert.deepEqual([v.state, v.label, v.figure], ['due', 'Due Fri 18 Dec', 12000]);
});

test('the income plan matches the design', () => {
  const dec = month('2026-12');
  const v = incomePlan(dec.budget, dec.totals, dec.dates!, name);
  assert.deepEqual([v.expected, v.received, v.toCome, v.given, v.notPlanned], [400000, 130000, 270000, 344000, 56000]);
  assert.deepEqual(new Map(v.rows.map((r) => [r.name, [r.given, r.free]])), new Map([['Salary', [160000, 20000]], ['Shop sales', [150000, 30000]], ['Rent from tenant', [34000, 6000]]]));
  assert.equal(v.noIncome, 0);
});

test('money to move: what is left, what went, and what was paid another way', () => {
  const dec = month('2026-12');
  const v = movesView(dec);
  assert.deepEqual([v.stillToMove, v.moved, v.pairs.length], [51000, 45000, 3]);
  assert.deepEqual(v.pairs.map((p) => [p.toName, p.moved, p.total, p.left]), [['Rainy day', 25000, 50000, 25000], ['MTN Mobile Money', 0, 26000, 26000], ['Cash bag', 20000, 20000, 0]]);
  assert.deepEqual(v.pairs[0].items, [{ bucketId: 'roof', itemId: 'roof-end', left: 25000 }]);
  const settled = movesView({ ...dec, resolutions: [{ id: 'r', fromId: 'everyday', toId: 'mtn', amount: 26000 }] });
  assert.equal(settled.stillToMove, 25000);
  assert.equal(settled.pairs.find((p) => p.toId === 'mtn')!.left, 0);
});

test('spread fills in order and keeps the rest; takeFrom never goes past the room', () => {
  const places = [{ place: 'a', room: 30 }, { place: 'b', room: 20 }];
  assert.deepEqual(spread(60, places), [{ place: 'a', amount: 30 }, { place: 'b', amount: 30 }]);
  assert.deepEqual(takeFrom(60, places), [{ place: 'a', amount: 30 }, { place: 'b', amount: 20 }]);
  assert.deepEqual(takeFrom(0, places), []);
});

test('the one-time basket is found by name, never an archived one', () => {
  assert.equal(oneTimeBasket(SAMPLE_BASKETS)?.id, 'onetime');
  assert.equal(oneTimeBasket([{ id: 'x', name: 'One time', type: 'Expense', archived: true }]), null);
});

test('the budget sheet adds up, and becomes a PDF', async () => {
  const dec = month('2026-12');
  const o = { income: true, expenses: true, items: true, savings: true, unplanned: true, wallet: false };
  const s = budgetSheet({ ...dec, walletName: name }, 'Ama', now, o);
  const plain = (v: string[]) => v.map((x) => x.replace(/\u202f/g, ' '));
  assert.deepEqual(s.sections.map((x) => plain(x.total)), [['400 000', '130 000', '270 000'], ['294 000', '172 000', '122 000'], ['50 000', '25 000', '25 000']]);
  assert.equal(s.unplanned?.replace('\u202f', ' '), '26 000');
  assert.equal(budgetSheet({ ...dec, walletName: name }, 'Ama', now, { ...o, items: false }).sections[1].rows.length, 5);
  const bytes = await sheetPdf(s);
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), '%PDF-');
});

test('the sample month is the same through either door', () => {
  assert.equal(sampleMonthBudget('2026-12').plannedOutflow, month('2026-12').budget.plannedOutflow);
});

test('money to move: each wallet needs, has, and what moves follow from it', () => {
  const dec = month('2026-12');
  const p = walletPlan(dec);
  const mtn = p.wallets.find((w) => w.id === 'mtn')!;
  assert.ok(mtn.short > 0.5);
  assert.equal(r0(mtn.needs - mtn.has), r0(mtn.short));
  const into = p.moves.filter((m) => m.toId === 'mtn');
  assert.equal(into.reduce((t, m) => t + m.amount, 0), Math.ceil(mtn.short));

  // Money moved into it already: the move drops by that much.
  const topped = walletPlan({ ...dec, wallets: dec.wallets.map((w) => (w.id === 'mtn' ? { ...w, balance: w.balance + 10000 } : w)) });
  assert.equal(topped.moves.filter((m) => m.toId === 'mtn').reduce((t, m) => t + m.amount, 0), Math.ceil(mtn.short) - 10000);

  // A bill planned from it paid from another wallet: it no longer counts against it.
  const bill = mtn.bills.find((b) => !b.move)!;
  const paid = { ...dec, budget: { ...dec.budget, items: dec.budget.items.map((i) => (i.key === bill.key ? { ...i, actual: i.available } : i)) } };
  const after = walletPlan(paid).wallets.find((w) => w.id === 'mtn')!;
  assert.equal(r0(after.needs), r0(mtn.needs - bill.amount));

  // One wallet without enough spare: the move is split, or left uncovered.
  const poor = walletPlan({ ...dec, wallets: dec.wallets.map((w) => (w.id === 'mtn' ? w : { ...w, balance: 0 })) });
  assert.equal(poor.moves.filter((m) => m.toId === 'mtn').length, 0);
  assert.equal(r0(poor.uncovered) >= r0(mtn.short), true);
});

test('money to move a month ahead: what each wallet needs against the income planned into it', () => {
  const p = walletPlan(month('2027-01'));
  assert.equal(p.when, 'ahead');
  for (const w of p.wallets) assert.equal(w.has, w.income);
  const moved = p.moves.reduce((t, m) => t + m.amount, 0);
  const short = p.wallets.reduce((t, w) => t + Math.ceil(w.short), 0);
  assert.equal(r0(moved + p.uncovered), short);
});

const r0 = (x: number) => Math.round(x);
