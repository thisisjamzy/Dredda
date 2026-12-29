// Investments: the design's figures, from the sample (Tue 15 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_INVESTMENTS } from '../src/entities/Money/api/sampleInvestments';
import { answers, closeWords, dayOfReturn, deleteWords, historyRows, investmentsSummary, investmentView, paybackLines, planWords, putInPreview, returnLines, returnPreview, returnWords, rowLine, trackedFrom, type InvestmentSource } from '../src/entities/Money/model/investments';
import { returnsHeld, walletParts } from '../src/entities/Money/model/walletParts';

const now = new Date(2026, 11, 15, 9);
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const source = (id: string) => SAMPLE_INVESTMENTS.find((i) => i.id === id)!;
const view = (id: string) => investmentView(source(id), now);
const wallet = (id: string | null) => ({ everyday: 'Everyday', mtn: 'MTN MoMo', cash: 'Cash' })[id ?? ''] ?? 'No wallet';
/** Non-breaking marks read as plain spaces. */
const plain = (s: string) => s.replace(/[\u2060-\u2064\u200b\ufeff]/g, '').replace(/\s/g, ' ');

test('the list adds up as drawn', () => {
  const s = investmentsSummary(SAMPLE_INVESTMENTS.map((i) => investmentView(i, now)), now);
  assert.equal(s.figure, 994000);
  assert.equal(plain(s.line), 'Of 1 300 000 put in');
  assert.deepEqual(s.rows.map((r) => r.value), [306000, 73000]);
  assert.equal(s.percent, 24);
  assert.equal(s.profit.value, 15000);
  assert.equal(s.profit.sub, 'Market stall, closed');
});

test('rows say what comes next', () => {
  assert.equal(rowLine(view('taxi')), 'Joseph, every week');
  assert.equal(rowLine(view('bond')), 'BEAC, 6% a year');
  assert.equal(plain(returnWords(view('taxi')).short), '12 000 overdue');
  assert.equal(plain(returnWords(view('poultry')).short), 'Next 25 000, Fri 1 Jan');
  assert.equal(plain(returnWords(view('bond')).short), 'First 30 000, Fri 15 Jan');
  assert.equal(view('taxi').left, 294000);
});

test('one investment: returns, payback and on time', () => {
  const p = view('poultry');
  assert.equal(p.percent, 43);
  assert.equal(plain(returnLines(p, wallet).title), '25 000 a month, fixed');
  assert.equal(returnLines(p, wallet).line, 'On the 1st, into Everyday. All 6 came on time.');
  assert.equal(paybackLines(p).title, 'About August 2027');
  assert.equal(returnLines(view('taxi'), wallet).line, 'On Mondays, into MTN MoMo. 13 of 14 on time.');
  assert.equal(paybackLines(view('bond')).title, 'Mon 15 Jan 2029');
  assert.deepEqual(view('bond').due.map((e) => e.amount), [30000, 30000, 30000, 500000]);
});

test('previews before saving', () => {
  const t = view('taxi');
  assert.equal(answers(t, '2026-12-15')?.key, '2026-12-14');
  assert.deepEqual(returnPreview(t, 12000), { returned: 168000, percent: 37, left: 282000 });
  assert.deepEqual(putInPreview(view('poultry'), 50000), { putIn: 400000, left: 250000 });
  assert.equal(plain(closeWords(view('stall'), 0)), '60 000 put in, 75 000 back in all. That is a profit of 15 000.');
  assert.equal(plain(deleteWords(source('poultry'))).startsWith('The 6 returns'), true);
});

test('a missed return stops being overdue, and one recorded late is not on time', () => {
  const s: InvestmentSource = { ...source('taxi'), missed: ['2026-12-14'] };
  const v = investmentView(s, now);
  assert.equal(v.overdue.length, 0);
  assert.deepEqual(v.onTime, { good: 13, of: 14 });
  assert.equal(v.thisMonth, 36000);
  assert.equal(historyRows(v, wallet)[0].title, 'Return missed');
  const late = investmentView({ ...source('taxi'), entries: [...source('taxi').entries, { id: 'x', part: 'return', amount: 12000, date: at(2026, 12, 15), walletId: 'mtn', note: '', due: '2026-12-14' }] }, now);
  assert.equal(late.overdue.length, 0);
  assert.deepEqual(late.onTime, { good: 13, of: 14 });
});

test('a plan in words, as the forms say it', () => {
  const weekly = planWords({ putIn: 450000, returned: 0, plan: { mode: 'fixed', value: 12000, every: 'week', first: at(2026, 9, 14) }, endDate: null, capitalBackOn: null });
  assert.equal(plain(weekly), 'About 52 000 a month. At this pace the 450 000 comes back in about 38 weeks, by late May 2027.');
  const bond = planWords({ putIn: 500000, returned: 0, plan: { mode: 'percent', value: 6, every: 'year', first: at(2027, 1, 15) }, endDate: at(2029, 1, 15), capitalBackOn: at(2029, 1, 15) });
  assert.equal(plain(bond), '6% of 500 000 is 30 000 a year. By Mon 15 Jan 2029 you get the 500 000 back, plus 90 000 in returns.');
});

test('month ends hold, and a changed rhythm starts afresh', () => {
  assert.equal(dayOfReturn(at(2026, 1, 31), 'month', 1).getDate(), 28);
  assert.equal(dayOfReturn(at(2026, 1, 31), 'month', 2).getDate(), 31);
  const p = source('taxi').plan!;
  assert.equal(trackedFrom(p, p, { date: at(2026, 9, 7), already: false }, now), p.from);
  assert.deepEqual(trackedFrom(p, { every: 'month', first: at(2026, 10, 1) }, { date: at(2026, 9, 7), already: false }, now), at(2026, 12, 15));
  // Same rhythm, an earlier start: counted from the new first return.
  assert.deepEqual(trackedFrom(p, { every: p.every, first: at(2026, 7, 20) }, { date: at(2026, 7, 13), already: false }, now), at(2026, 7, 20));
});

test('a wallet: free money goes first, then returns, and savings stay', () => {
  const back = (d: number, amount: number, id = 'a') => ({ date: at(2026, 12, d), amount, investment: { id, part: 'return' as const } });
  assert.deepEqual([...returnsHeld([{ date: at(2026, 12, 1), amount: 20000 }, back(2, 25000)], 45000)], [['a', 25000]]);
  // 30 000 spent: all 20 000 free money, then 10 000 of the returns.
  assert.deepEqual([...returnsHeld([{ date: at(2026, 12, 1), amount: 20000 }, back(2, 25000), { date: at(2026, 12, 3), amount: -30000 }], 15000)], [['a', 15000]]);
  // Money that comes in later does not turn spent returns back into returns.
  assert.deepEqual([...returnsHeld([back(2, 25000), { date: at(2026, 12, 3), amount: -25000 }, { date: at(2026, 12, 4), amount: 40000 }], 40000)], []);
  // Reinvesting takes from that investment's own returns.
  assert.deepEqual([...returnsHeld([back(2, 25000), back(3, 10000, 'b'), { date: at(2026, 12, 4), amount: -10000, investment: { id: 'b', part: 'reinvested' } }], 25000)], [['a', 25000]]);
  const parts = walletParts({ balance: 45000, locked: 0, savings: false }, new Map([['taxi', 25000]]), () => true);
  assert.deepEqual(parts.map((p) => [p.kind, p.amount, Math.round(p.share * 100)]), [['free', 20000, 44], ['returns', 25000, 56]]);
});

test('an income can be a return from an investment', async () => {
  const { emptyEntry, entryProblem, summaryOf, withBasket, withDay, withInvestment, fillLinkedInvestment, entryFromLink } = await import('../src/entities/Money/model/entry');
  const { investmentChoices } = await import('../src/entities/Money/model/investments');
  const investments = investmentChoices(SAMPLE_INVESTMENTS, now);
  assert.deepEqual(investments.map((i) => i.id), ['poultry', 'taxi', 'bond']);
  const look = { wallets: [{ id: 'mtn', name: 'MTN MoMo', balance: 45000, savings: false, frozen: false }], items: [], categories: [], goals: [], debts: [], investments };
  const taxi = investments.find((i) => i.id === 'taxi')!;
  const d = withInvestment(emptyEntry(now, 'income'), taxi);
  assert.deepEqual([d.amount, d.toId, d.investmentDue], ['12000', 'mtn', '2026-12-14']);
  assert.equal(entryProblem(d, look), null);
  assert.equal(summaryOf(d, look), 'Return from Motorbike taxi');
  assert.equal(withBasket(d, 'shop').investmentId, null);
  const linked = entryFromLink(new URLSearchParams('type=income&investment=taxi'), now);
  assert.equal(fillLinkedInvestment(linked, look)?.investmentDue, '2026-12-14');
  // Another date is another return; one a link names stays, whatever the date.
  assert.equal(withDay(d, '2026-12-07', taxi).day, '2026-12-07');
  const bikes = investmentChoices([weekdays([], [])], new Date(2026, 11, 29, 9))[0];
  const b = withInvestment({ ...emptyEntry(now, 'income'), day: '2026-12-29' }, bikes);
  assert.equal(b.investmentDue, '2026-12-29');
  assert.equal(withDay(b, '2026-12-24', bikes).investmentDue, '2026-12-24');
  const named = fillLinkedInvestment(entryFromLink(new URLSearchParams('type=income&investment=bikes&due=2026-12-21'), new Date(2026, 11, 29, 9)), { ...look, investments: [bikes] })!;
  assert.deepEqual([named.day, named.investmentDue], ['2026-12-29', '2026-12-21']);
  assert.equal(withDay(named, '2026-12-28', bikes).investmentDue, '2026-12-21');
  // Said to be an extra one: it stays one.
  assert.equal(withDay({ ...b, investmentDue: null }, '2026-12-24', bikes).investmentDue, null);
});

/** 5 050 every weekday since Mon 21 Sep 2026, seen on Tue 29 Dec. */
const weekdays = (got: string[], missed: string[]): InvestmentSource => ({
  id: 'bikes', name: 'Bikes', runBy: '', notes: '', startDate: at(2026, 9, 21), endDate: null, capitalBackOn: null, opening: { putIn: 550000, returned: 0, walletId: null },
  plan: { mode: 'fixed', value: 5050, every: 'weekday', first: at(2026, 9, 21), from: at(2026, 9, 21), walletId: 'om' }, missed, closed: null,
  entries: got.map((due) => ({ id: due, part: 'return' as const, amount: 5050, date: new Date(`${due}T00:00`), walletId: 'om', note: '', due })),
});

test('a weekday return is due on its own day, never on an older unpaid one', () => {
  const seen = new Date(2026, 11, 29, 7, 23);
  const of = (day: string, got: string[] = [], missed: string[] = []) => answers(investmentView(weekdays(got, missed), seen), day)?.key;
  for (const day of ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-29']) assert.equal(of(day), day);
  // On a weekend, Friday's; with Friday's in, Monday's.
  assert.equal(of('2026-12-26'), '2026-12-25');
  assert.equal(of('2026-12-27', ['2026-12-25']), '2026-12-28');
  // Today's is in: yesterday's if it is open, else tomorrow's, never September's.
  assert.equal(of('2026-12-29', ['2026-12-29']), '2026-12-28');
  assert.equal(of('2026-12-29', ['2026-12-28', '2026-12-29']), '2026-12-30');
  // Marked as missed, then it came.
  assert.equal(of('2026-12-24', [], ['2026-12-24']), '2026-12-24');
  // Before the first one, it is an extra.
  assert.equal(of('2026-09-01'), undefined);
  // The older day stays owed once a later one is recorded.
  assert.equal(investmentView(weekdays(['2026-12-29'], []), seen).overdue[0].key, '2026-09-21');
});

test('a weekly return paid late in its week is still that week\'s', () => {
  const taxi = { ...source('taxi') };
  const v = investmentView(taxi, new Date(2026, 11, 18, 9));
  assert.equal(answers(v, '2026-12-18')?.key, '2026-12-14');
});
