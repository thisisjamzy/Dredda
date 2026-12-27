import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKeyOf } from '../src/entities/Money/model/basketForm';
import type { InvestmentEntry, InvestmentSource } from '../src/entities/Money/model/investments';
import { amountOn, coverChoices, dayRecord, daysOf, paymentsIn, periodWords } from '../src/entities/Money/model/investmentDays';

const day = (m: number, d: number) => new Date(2026, m - 1, d);
const NOW = new Date(2026, 11, 15, 10);
const put = (id: string, date: Date, amount = 5050): InvestmentEntry => ({ id, part: 'put_in', amount, date, walletId: 'mtn', note: '', due: null });

/** The design's sample: Akwa tontine, 5 050 every day from Wed 1 Jul 2026. */
function akwa(): InvestmentSource {
  const entries: InvestmentEntry[] = [];
  for (let d = day(10, 6); d <= day(12, 14); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    const k = dayKeyOf(d);
    if (k >= '2026-11-16' && k <= '2026-11-22') continue;
    if (['2026-12-02', '2026-12-03', '2026-12-11', '2026-12-12'].includes(k)) continue;
    if (k === '2026-12-04' || k === '2026-12-10') entries.push(put(`e-${k}`, d, 15150));
    else entries.push(put(`e-${k}`, d));
  }
  return {
    id: 'akwa',
    name: 'Akwa tontine',
    runBy: 'Akwa Market Women',
    notes: '',
    startDate: day(7, 1),
    endDate: null,
    capitalBackOn: null,
    opening: null,
    plan: null,
    missed: [],
    closed: null,
    putPlan: { amounts: [{ from: '2026-07-01', amount: 5050 }], every: 'day', first: day(7, 1), walletId: 'mtn' },
    periods: [
      { id: 'b', kind: 'before_dredda', from: '2026-07-01', to: '2026-10-05', note: '', side: 'put' },
      { id: 'm1', kind: 'missed', from: '2026-08-10', to: '2026-08-23', note: 'Stall closed for repairs', side: 'put' },
      { id: 'm2', kind: 'missed', from: '2026-11-16', to: '2026-11-22', note: '', side: 'put' },
    ],
    covers: [
      { entryId: 'e-2026-12-04', days: ['2026-12-02', '2026-12-03', '2026-12-04'] },
      { entryId: 'e-2026-12-10', days: ['2026-12-10', '2026-12-11', '2026-12-12'] },
    ],
    entries,
  };
}

test('the design sample: every day from the first payment is accounted for', () => {
  const p = daysOf(akwa(), 'put', NOW)!;
  assert.equal(p.due.count, 168);
  assert.equal(p.due.amount, 848400);
  assert.equal(p.paid.count, 146);
  assert.equal(p.paid.amount, 737300);
  assert.equal(p.missed.count, 21);
  assert.equal(p.missed.amount, 106050);
  assert.equal(p.open.count, 0);
  assert.equal(p.today?.key, '2026-12-15');
  assert.equal(p.before.count, 83);
  assert.equal(p.before.amount, 419150);
  assert.deepEqual(
    p.months.map((m) => m.before + m.inDredda),
    [156550, 85850, 151500, 156550, 116150, 70700],
  );
  assert.deepEqual(p.months.map((m) => m.missedCount), [0, 14, 0, 0, 7, 0]);
  assert.equal(p.extra, 0);
});

test('a payment for several days marks the ones before it late and the ones after it ahead', () => {
  const s = akwa();
  const p = daysOf(s, 'put', NOW)!;
  const state = (k: string) => p.days.find((d) => d.key === k)!.state;
  assert.equal(state('2026-12-02'), 'late');
  assert.equal(state('2026-12-03'), 'late');
  assert.equal(state('2026-12-04'), 'paid');
  assert.equal(state('2026-12-10'), 'paid');
  assert.equal(state('2026-12-11'), 'ahead');
  assert.equal(state('2026-12-12'), 'ahead');
  assert.equal(state('2026-08-15'), 'missed');
  assert.equal(state('2026-07-15'), 'before');
});

test('recorded payments win over a marked stretch, and the later stretch wins where two overlap', () => {
  const s = akwa();
  s.periods = [...s.periods!, { id: 'x', kind: 'missed', from: '2026-12-01', to: '2026-12-14', note: '', side: 'put' }, { id: 'y', kind: 'before_dredda', from: '2026-08-20', to: '2026-08-31', note: '', side: 'put' }];
  const p = daysOf(s, 'put', NOW)!;
  const state = (k: string) => p.days.find((d) => d.key === k)!.state;
  assert.equal(state('2026-12-05'), 'paid');
  assert.equal(state('2026-08-19'), 'missed');
  assert.equal(state('2026-08-21'), 'before');
});

test('the amount can change from a day on, even in the middle of a month', () => {
  const amounts = [
    { from: '2026-07-01', amount: 5050 },
    { from: '2026-12-10', amount: 6000 },
  ];
  assert.equal(amountOn(amounts, '2026-12-09'), 5050);
  assert.equal(amountOn(amounts, '2026-12-10'), 6000);
  assert.equal(amountOn(amounts, '2026-06-01'), 5050);
  const s = akwa();
  s.putPlan = { ...s.putPlan!, amounts };
  const p = daysOf(s, 'put', NOW)!;
  assert.equal(p.months.at(-1)!.due, 9 * 5050 + 6 * 6000);
  assert.equal(p.due.amount, 848400 + 6 * 950);
});

test('nothing marked: past days are open until someone says what happened', () => {
  const s = { ...akwa(), periods: [], covers: [] };
  const p = daysOf(s, 'put', NOW)!;
  assert.equal(p.days.find((d) => d.key === '2026-07-01')!.state, 'open');
  assert.equal(p.open.count, 97 + 7 + 4);
  // Without its cover, the 15 150 on Fri 4 Dec pays its own day and the rest is extra.
  assert.equal(p.extra, 2 * 10100);
});

test('a weekly and a weekday schedule', () => {
  const s = { ...akwa(), entries: [], periods: [], covers: [], putPlan: { amounts: [{ from: '2026-12-01', amount: 10000 }], every: 'weekday' as const, first: day(12, 1), walletId: null } };
  const p = daysOf(s, 'put', NOW)!;
  assert.equal(p.due.count, 11);
  assert.equal(p.weeks.length, 3);
  const w = { ...s, putPlan: { ...s.putPlan, every: 'week' as const } };
  assert.equal(daysOf(w, 'put', NOW)!.due.count, 3);
});

test('choosing which days a bigger payment covers', () => {
  const s = akwa();
  s.entries = s.entries.filter((e) => e.id !== 'e-2026-12-04');
  s.covers = s.covers!.filter((c) => c.entryId !== 'e-2026-12-04');
  const p = daysOf(s, 'put', NOW)!;
  assert.equal(paymentsIn(15150, 5050), 3);
  assert.equal(paymentsIn(15000, 5050), 0);
  assert.equal(paymentsIn(5050, 5050), 0);
  const choices = coverChoices(p, '2026-12-04', 15150);
  assert.deepEqual(
    choices.map((c) => [c.id, c.days]),
    [
      ['back', ['2026-12-02', '2026-12-03', '2026-12-04']],
      // Sat 5 to Mon 14 are paid already, so paying ahead goes on to the next unpaid days.
      ['ahead', ['2026-12-04', '2026-12-15', '2026-12-16']],
      ['only', ['2026-12-04']],
    ],
  );
  assert.equal(choices[0].title, 'Wed 2 Dec, Thu 3 Dec and Fri 4 Dec');
});

test('the words for a stretch', () => {
  const p = daysOf(akwa(), 'put', NOW)!;
  assert.deepEqual(periodWords(p, akwa().periods![1]), { title: 'Missed, 14 payments', dates: 'Mon 10 Aug to Sun 23 Aug' });
});

test('a statement and a weekly report, named after the investment', async () => {
  const { buildReport } = await import('../src/features/Investments/report');
  const r = buildReport(akwa(), 'put', NOW, { kind: 'statement', from: '2026-07-01', to: '2026-12-15', member: 'Ama', unit: 'FCFA' })!;
  assert.equal(r.title, 'Akwa tontine');
  assert.equal(r.byline, 'Run by Akwa Market Women. Member: Ama');
  assert.equal(r.rows.length, 168);
  assert.deepEqual(r.figures.map((f) => f.note), ['168 payments', '146 payments', '21 payments', '1 payment']);
  assert.equal(r.months.length, 6);
  assert.equal(r.gaps.length, 3);
  assert.match(r.footer, /Tracked with Dredda/);
  assert.equal(r.fileName, 'akwa-tontine-statement-2026-07-01-to-2026-12-15.pdf');
  const w = buildReport(akwa(), 'put', NOW, { kind: 'week', from: '2026-12-10', to: '2026-12-10', member: 'Ama', unit: 'FCFA' })!;
  assert.equal(w.period, 'Week of Mon 7 Dec 2026');
  assert.equal(w.rows.length, 7);
  assert.equal(w.rows.find((x) => x.date.startsWith('Fri 11'))!.what, 'Paid ahead, on Thu 10 Dec');
  const now = buildReport(akwa(), 'put', NOW, { kind: 'week', from: '2026-12-15', to: '2026-12-15', member: '', unit: 'FCFA' })!;
  assert.deepEqual(now.rows.map((x) => x.what), ['Paid', 'Due today', 'Still to come', 'Still to come', 'Still to come', 'Still to come', 'Still to come']);
  assert.equal(now.byline, 'Run by Akwa Market Women');
  assert.equal(w.bars.length, 6);
});

test('a day opens its records: the entry that paid it, or the one made that day', () => {
  const s = akwa();
  const covered = dayRecord(s, 'put', '2026-12-03', NOW);
  assert.equal(covered.due?.state, 'late');
  assert.deepEqual(covered.entries.map((e) => e.id), ['e-2026-12-04']);
  const own = dayRecord(s, 'put', '2026-12-04', NOW);
  assert.deepEqual(own.entries.map((e) => e.id), ['e-2026-12-04']);
  const missed = dayRecord(s, 'put', '2026-11-18', NOW);
  assert.equal(missed.due?.state, 'missed');
  assert.equal(missed.entries.length, 0);
  assert.equal(dayRecord(s, 'put', '2026-12-25', NOW).due, null);
});
