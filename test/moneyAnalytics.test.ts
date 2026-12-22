import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sampleAnalytics } from '../src/entities/Money/api/sampleAnalytics';
import { ANALYTICS_DEFAULTS, analyticsCards, analyticsPeriod, analyticsScope, axisLabel, axisTicks, debtLeftAt, hasEnoughData, wholeMonthEmergencies, type AnalyticsCard, type AnalyticsInput, type PeriodKind } from '../src/entities/Money/model/analytics';
import { plainWords, wordParts } from '../src/entities/Money/model/format';

// The design's sample: Ama, Tuesday 15 December 2026.
const input = sampleAnalytics();
const only = (field: string, value: string) => ({ ...ANALYTICS_DEFAULTS, filters: [{ id: 'f', kind: 'rule' as const, field, op: 'any_of' as const, value: [value] }] });
const cards = (kind: PeriodKind, query = ANALYTICS_DEFAULTS, data: AnalyticsInput = input) => new Map(analyticsCards(data, analyticsScope(data, query), analyticsPeriod(kind, data.now)).map((c) => [c.id, c]));
const change = (c?: AnalyticsCard) => [c?.change.tone, plainWords(c?.change.text ?? '').replace(/\u202f/g, ' ')];
const says = (c?: AnalyticsCard) => plainWords(c?.sentence ?? '').replace(/\u202f/g, ' ');

test('the four periods and what each is compared with', () => {
  const at = (kind: PeriodKind, now = input.now) => analyticsPeriod(kind, now);
  assert.equal(at('week').choice, '9 to 15 Dec, against the week before');
  assert.equal(at('month').line, 'December so far, compared with November');
  assert.equal(at('quarter').choice, 'October to December, against July to September');
  assert.equal(at('year').line, '2026 so far, compared with 2025');
  // The 31st is compared with the whole of a shorter month.
  assert.deepEqual(at('month', new Date(2027, 2, 31)).previousSoFar.end, new Date(2027, 2, 1));
  assert.deepEqual(at('month').previousSoFar.end, new Date(2026, 10, 16));
});

test('December answers the nine questions with the design figures', () => {
  const c = cards('month');
  const figures = Object.fromEntries([...c].map(([id, x]) => [id, x.figure]));
  assert.deepEqual(figures, { spent: 198000, kept: 68000, where: 88000, planned: 26000, income: 130000, savings: 188000, debt: 65000, untracked: 11500, charges: 1250 });
  assert.equal(c.get('kept')!.unit, 'more out than in');
  assert.match(says(c.get('spent')), /122 000 of planned spending is still to come/);
  assert.deepEqual(change(c.get('kept')), ['plain', 'Salary of 180 000 comes on Mon 28 Dec']);
  assert.match(says(c.get('planned')), /^13 in every 100 francs/);
  assert.deepEqual(change(c.get('income')), ['good', 'All on time']);
  assert.match(says(c.get('income')), /270 000 is still to come, most of it salary/);
  assert.deepEqual(change(c.get('savings')), ['good', '25 000 more this month']);
  assert.deepEqual(change(c.get('untracked')), ['watch', '3 500 more than November']);
  assert.deepEqual(change(c.get('charges')), ['good', '250 less than November by this date']);
});

test('a part month is compared with the same days of the one before', () => {
  const c = cards('month').get('spent')!;
  // 231 000 by 15 November, not its 328 000 in all.
  assert.deepEqual(change(c), ['good', '14% less than November by this date']);
  assert.ok(c.chart.kind === 'lines' && c.chart.now.length === 15 && c.chart.before.length === 30 && c.chart.before[14] === 231000);
});

test('a year with nothing before it says so instead of "more"', () => {
  const c = cards('year');
  for (const id of ['spent', 'kept', 'planned', 'charges'] as const) assert.deepEqual(change(c.get(id)), ['plain', 'Nothing recorded in 2025 to compare with']);
  assert.ok(c.get('spent')!.chart.kind === 'bars');
});

test('the bars follow the period', () => {
  const labels = (kind: PeriodKind) => {
    const chart = cards(kind).get('kept')!.chart;
    return chart.kind === 'bars' ? chart.slots.map((s) => s.label + (s.current ? '*' : '')).join(' ') : '';
  };
  assert.equal(labels('month'), 'Jul Aug Sep Oct Nov Dec*');
  assert.equal(labels('quarter'), 'Jul Aug Sep Oct* Nov* Dec*');
  assert.equal(labels('year'), 'J F M A M J J A S O N D*');
});

test('one wallet: every question is about that wallet', () => {
  const c = cards('month', only('wallet', 'cash'));
  assert.equal(c.size, 9);
  assert.equal(c.get('spent')!.unit, 'spent from Cash bag');
  assert.equal(c.get('debt')!.figure, 25000);
  assert.equal(c.get('untracked')!.figure, 5000);
  assert.equal(c.get('charges')!.figure, 0);
  assert.deepEqual(change(c.get('savings')), ['plain', 'No savings are kept there']);
});

test('a basket filter leaves out what a basket cannot answer', () => {
  assert.deepEqual([...cards('month', only('basket', 'food')).keys()], ['spent', 'where', 'planned']);
  assert.equal(cards('month', only('plan', 'unplanned')).get('spent')!.figure, 26000);
});

test('late income is named, and is not "on time"', () => {
  const late: AnalyticsInput = { ...input, income: (month) => input.income(month).map((i) => (i.itemId === 'tenant-rent' && month === '2026-12' ? { ...i, actual: 15000 } : i)) };
  const c = cards('month', ANALYTICS_DEFAULTS, late).get('income')!;
  assert.deepEqual(change(c), ['watch', '25 000 is late']);
  assert.match(says(c), /^Rent from tenant came in short or late/);
});

test('a debt at an earlier day counts only what was paid by then', () => {
  const machine = input.debts.find((d) => d.id === 'machine')!;
  assert.equal(debtLeftAt(machine, new Date(2026, 9, 1)), 0);
  assert.equal(debtLeftAt(machine, new Date(2026, 10, 1)), 35000);
  assert.equal(debtLeftAt(machine, new Date(2026, 11, 1)), 25000);
});

test('the first month has nothing to compare with', () => {
  assert.equal(hasEnoughData(input), true);
  assert.equal(hasEnoughData({ ...input, txs: input.txs.filter((t) => t.date.getMonth() === 11) }), false);
  // Nothing at all must still answer without breaking.
  const empty: AnalyticsInput = { ...input, txs: [], transfers: [], savingsFlows: [], wallets: [], debts: [], checks: [], income: () => [], plannedLeft: 0, goal: null };
  for (const kind of ['week', 'month', 'quarter', 'year'] as const) for (const c of cards(kind, ANALYTICS_DEFAULTS, empty).values()) assert.ok(c.figure === 0 && c.sentence && c.change.text && !/NaN|undefined|Infinity/.test(JSON.stringify(c)));
});

test('amounts in sentences are marked so they can be hidden', () => {
  const parts = wordParts(cards('month').get('charges')!.change.text);
  assert.deepEqual(parts.map((x) => [x.value, x.money]), [['', false], ['250', true], [' less than November by this date', false]]);
});

test('axis steps are round and reach past the top', () => {
  assert.deepEqual(axisTicks(328000), [0, 200000, 400000]);
  assert.deepEqual(axisTicks(0), [0]);
  assert.deepEqual(axisTicks(15000), [0, 5000, 10000, 15000]);
  assert.deepEqual([axisLabel(200000), axisLabel(1500), axisLabel(500), axisLabel(2500000)], ['200k', '1.5k', '500', '2.5M']);
});

test('returns card: only with investments; received against expected, late ones named', async () => {
  const { SAMPLE_INVESTMENTS } = await import('../src/entities/Money/api/sampleInvestments');
  assert.equal(cards('month').has('returns'), false);
  const withInv: AnalyticsInput = { ...input, investments: SAMPLE_INVESTMENTS };
  const c = cards('month', ANALYTICS_DEFAULTS, withInv).get('returns')!;
  assert.ok(c);
  assert.equal(c.chart.kind, 'bars');
  if (c.chart.kind === 'bars') for (const x of c.chart.slots) assert.ok(x.values[1] + 0.5 >= x.values[0], 'expected is never below received');
  assert.match(c.sentence, /has come back/);
});

test('planned against unplanned splits off emergencies and suggests a rainy day basket (build brief B2)', () => {
  const planned = cards('month').get('planned')!;
  assert.equal(planned.chart.kind, 'split');
  if (planned.chart.kind === 'split') assert.equal(planned.chart.emergency, 4000);
  // November's phone repair (15 000) is the only whole month emergency before December.
  const months = wholeMonthEmergencies(input.txs, input.now);
  assert.equal(months.at(-1), 15000);
  assert.match(planned.sentence, /Emergencies took about .* a month\. A rainy day basket of .* would cover them\.$/);
});

test('a loan is money in, shown apart from what was earned, and never counts as income arriving', () => {
  const loan = (id: string, date: Date, amount: number) => ({ ...input.txs.find((t) => t.kind === 'income')!, id, date, amount, name: 'Loan', basketId: null, basketName: null, itemId: null, borrowed: true });
  const data = { ...input, txs: [...input.txs, loan('l1', new Date(2026, 11, 10), 500000), loan('l2', new Date(2026, 8, 10), 90000)] };
  const [c, plain] = [cards('month', ANALYTICS_DEFAULTS, data), cards('month')];
  // 130 000 earned and 198 000 spent: 68 000 short before the loan.
  assert.deepEqual([c.get('kept')!.figure, c.get('kept')!.unit, change(c.get('kept'))[0]], [432000, 'left, with what you borrowed', 'plain']);
  assert.match(says(c.get('kept')), /^You earned 130 000 and borrowed 500 000\. Without what you borrowed, 68 000 more went out than came in\./);
  const chart = c.get('kept')!.chart;
  assert.ok(chart.kind === 'bars');
  assert.deepEqual([chart.names, chart.columns, chart.slots.at(-1)!.values, chart.slots[2].values.slice(0, 2)], [['Earned', 'Borrowed', 'Spent'], [0, 0, 1], [130000, 500000, 198000], [410000, 90000]]);
  // Every other question answers as it did.
  for (const [id, card] of plain) if (id !== 'kept') assert.deepEqual(c.get(id), card, id);
  // Nothing borrowed in any bar: the two bars as designed.
  const before = plain.get('kept')!.chart;
  assert.ok(before.kind === 'bars' && before.columns === undefined);
  assert.deepEqual(before.names, ['Came in', 'Spent']);
  // Months are judged on what was earned.
  const months = (x: AnalyticsCard) => /in (\d+) of/.exec(says(x))![1];
  assert.equal(months(cards('year', ANALYTICS_DEFAULTS, data).get('kept')!), months(cards('year').get('kept')!));
});
