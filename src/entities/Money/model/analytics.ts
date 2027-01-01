// Analytics (design page Analytics): nine questions (ten with investments), each answered with one
// figure, how it changed, one chart and one sentence. Everything is worked
// out from entries, transfers, debts, balance checks and the month budgets.
// A part-finished period is compared with the same days of the one before.
// Pure; tested in test/moneyAnalytics.test.ts.
//
// Amounts inside sentences are wrapped in MARK, so the page can hide them
// with every other amount; plainWords() takes the marks off.

import { addMonths, monthKeyOf } from '@/src/core/shared/budget/monthBudget';
import { applyQuery, hasValue, type FieldDef, type Group, type ListQuery, type Rule } from '@/src/core/shared/listQuery/engine';
import { balanceOf, replayDebt } from '@/src/core/viewmodels/debtInterest';
import { shortMonth } from '@/src/shared/lib/dates';
import { monthWord } from './baskets';
import { emergencyAverage } from './budgetKind';
import { narrowKinds } from './ledgerFields';
import { debtView, isDebt, type DebtSource } from './debts';
import { investmentView, type InvestmentSource } from './investments';
import { marked as m, shortDay } from './format';

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(xs: T[], of: (x: T) => number) => r2(xs.reduce((s, x) => s + of(x), 0));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (d: Date) => addDays(d, 0);
const monthStart = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1);
const within = (d: Date, r: Range) => d >= r.start && d < r.end;

// ---------------------------------------------------------------------------
// What it reads

export interface AnalyticsTx {
  id: string;
  date: Date;
  kind: 'income' | 'expense';
  /** Money spent, or received; a refund is negative. */
  amount: number;
  name: string;
  walletId: string;
  basketId: string | null;
  basketName: string | null;
  itemId: string | null;
  categoryId: string | null;
  categoryName: string;
  /** Money in that has to be paid back. It counts as money in, never as earned. */
  borrowed?: boolean;
  /** Dredda's own: a not planned expense that was an emergency (build brief B2). */
  emergency?: boolean;
}

export interface AnalyticsIncome {
  itemId: string;
  name: string;
  month: string;
  walletId: string | null;
  available: number;
  actual: number;
  unitAmount: number;
  /** Its days that month; empty when it comes bit by bit. */
  dueDates: Date[];
}

export interface AnalyticsInput {
  now: Date;
  txs: AnalyticsTx[];
  /** Transfers between wallets and what each one cost. */
  transfers: { id: string; date: Date; fromId: string; charges: number }[];
  /** Money into (+) and out of (-) a savings wallet. */
  savingsFlows: { date: Date; walletId: string; amount: number }[];
  wallets: { id: string; name: string; balance: number; savings: boolean }[];
  debts: DebtSource[];
  /** What each balance check found missing (+) or extra (-), by wallet. */
  checks: { at: Date; missing: Record<string, number> }[];
  /** Expected income of a month, from its budget. */
  income: (month: string) => AnalyticsIncome[];
  /** This month's planned spending not yet spent. */
  plannedLeft: number;
  /** The savings basket with a goal that has the most saved. */
  goal: { id: string; name: string; target: number; saved: number; monthly: number } | null;
  /** Investments and their entries; their returns get a card of their own. */
  investments?: InvestmentSource[];
}

// ---------------------------------------------------------------------------
// Periods

export type PeriodKind = 'week' | 'month' | 'quarter' | 'year';
export const PERIOD_KINDS: PeriodKind[] = ['week', 'month', 'quarter', 'year'];

/** From start up to, not including, end. */
export interface Range {
  start: Date;
  end: Date;
}

export interface AnalyticsPeriod {
  kind: PeriodKind;
  /** The whole period, past today when it is not over. */
  full: Range;
  /** The part up to and including today. */
  soFar: Range;
  previous: Range;
  /** The same number of days of the one before. */
  previousSoFar: Range;
  /** "December", "the last 7 days", "October to December", "2026". */
  name: string;
  /** "November", "the week before", "July to September", "2025". */
  previousName: string;
  /** "December so far, compared with November" */
  line: string;
  /** "December so far, against November" */
  choice: string;
}

const quarterWords = (r: Range) => `${monthWord(monthKeyOf(r.start))} to ${monthWord(monthKeyOf(addDays(r.end, -1)))}`;
const dayMonth = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;
/** "9 to 15 Dec", "28 Nov to 4 Dec" */
const spanWords = (a: Date, b: Date) => `${a.getMonth() === b.getMonth() ? a.getDate() : dayMonth(a)} to ${dayMonth(b)}`;
/** A name in the middle of a sentence: "salary", but "MTN pay" stays. */
const inSentence = (name: string) => (/^[A-Z][a-z ]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);

export function analyticsPeriod(kind: PeriodKind, now: Date): AnalyticsPeriod {
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const y = now.getFullYear();
  const mo = now.getMonth();
  let full: Range;
  let previous: Range;
  if (kind === 'week') {
    full = { start: addDays(today, -6), end: tomorrow };
    previous = { start: addDays(today, -13), end: full.start };
  } else if (kind === 'month') {
    full = { start: new Date(y, mo, 1), end: new Date(y, mo + 1, 1) };
    previous = { start: new Date(y, mo - 1, 1), end: full.start };
  } else if (kind === 'quarter') {
    const q = Math.floor(mo / 3) * 3;
    full = { start: new Date(y, q, 1), end: new Date(y, q + 3, 1) };
    previous = { start: new Date(y, q - 3, 1), end: full.start };
  } else {
    full = { start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) };
    previous = { start: new Date(y - 1, 0, 1), end: full.start };
  }
  // The same day of the earlier period: by month and day where months line
  // up, never past that period's own end.
  const back = kind === 'week' ? previous.end : kind === 'year' ? new Date(y - 1, mo, now.getDate() + 1) : sameDayBack(now, kind === 'month' ? 1 : 3);
  const previousSoFar = { start: previous.start, end: back > previous.end ? previous.end : back };
  const names: Record<PeriodKind, [string, string]> = {
    week: ['The last 7 days', 'the week before'],
    month: [monthWord(monthKeyOf(full.start)), monthWord(monthKeyOf(previous.start))],
    quarter: [quarterWords(full), quarterWords(previous)],
    year: [String(y), String(y - 1)],
  };
  const [name, previousName] = names[kind];
  const open = kind === 'week' ? spanWords(full.start, today) : kind === 'quarter' ? name : `${name} so far`;
  return { kind, full, soFar: { start: full.start, end: tomorrow }, previous, previousSoFar, name, previousName, line: `${open}, compared with ${previousName}`, choice: `${open}, against ${previousName}` };
}

/** The day after the same day `months` earlier, kept inside that month. */
function sameDayBack(now: Date, months: number): Date {
  const first = new Date(now.getFullYear(), now.getMonth() - months, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(now.getDate(), last) + 1);
}

interface Slot extends Range {
  label: string;
  /** "December", for what a bar says when pointed at. */
  long: string;
  /** In the period the page shows. */
  current: boolean;
}

/** The bars of a history chart: six weeks, six months, or the year's twelve. */
function slotsOf(p: AnalyticsPeriod): Slot[] {
  if (p.kind === 'week')
    return Array.from({ length: 6 }, (_, i) => {
      const start = addDays(p.full.start, (i - 5) * 7);
      return { start, end: addDays(start, 7), label: dayMonth(start), long: spanWords(start, addDays(start, 6)), current: i === 5 };
    });
  const last = p.kind === 'year' ? `${p.full.start.getFullYear()}-12` : monthKeyOf(addDays(p.soFar.end, -1));
  const n = p.kind === 'year' ? 12 : 6;
  const now = monthKeyOf(addDays(p.soFar.end, -1));
  return Array.from({ length: n }, (_, i) => {
    const key = addMonths(last, i - n + 1);
    const start = monthStart(key);
    return { start, end: monthStart(addMonths(key, 1)), label: p.kind === 'year' ? shortMonth(start)[0] : shortMonth(start), long: monthWord(key), current: p.kind === 'quarter' ? start >= p.full.start : key === now };
  });
}

// ---------------------------------------------------------------------------
// Filters

export const ANALYTICS_LIST_ID = 'analytics';
export const ANALYTICS_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [], search: '' };
const NO_BASKET = 'none';

export function analyticsFields(input: Pick<AnalyticsInput, 'txs' | 'wallets'>): FieldDef<AnalyticsTx>[] {
  const named = (pick: (t: AnalyticsTx) => [string | null, string | null]) => {
    const seen = new Map<string, string>();
    for (const t of input.txs) {
      const [id, label] = pick(t);
      if (id) seen.set(id, label || 'No name');
    }
    return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  };
  return [
    { id: 'wallet', label: 'Wallet', type: 'select', get: (t) => t.walletId, options: input.wallets.map((w) => ({ value: w.id, label: w.name })) },
    { id: 'basket', label: 'Basket', type: 'select', get: (t) => t.basketId ?? NO_BASKET, options: [...named((t) => [t.basketId, t.basketName]), { value: NO_BASKET, label: 'No basket' }] },
    { id: 'category', label: 'Category', type: 'select', get: (t) => t.categoryId, options: named((t) => [t.categoryId, t.categoryName]) },
    // Emergencies only (build brief B2): a quick choice that narrows Not planned.
    {
      id: 'plan',
      label: 'In the budget',
      type: 'select',
      get: (t) => (t.basketId ? 'planned' : t.emergency ? ['unplanned', 'emergencies'] : 'unplanned'),
      options: [
        { value: 'planned', label: 'Planned' },
        { value: 'unplanned', label: 'Not planned' },
        { value: 'emergencies', label: 'Emergencies only' },
      ],
    },
  ];
}

const rulesOf = (g: Group | null): Rule[] => (g ? g.rules.flatMap((r) => (r.kind === 'group' ? rulesOf(r) : [r])) : []);

export interface AnalyticsScope {
  txs: AnalyticsTx[];
  /** The wallets the filter lets through; null for all of them. */
  walletIds: Set<string> | null;
  /** Filtered by basket, category or plan: only spending can be told apart that way. */
  spendingOnly: boolean;
  /** " from Cash bag" when it is one wallet. */
  from: string;
}

export function analyticsScope(input: AnalyticsInput, query: ListQuery, fields = analyticsFields(input)): AnalyticsScope {
  const rules = [...query.filters, ...rulesOf(query.advanced)].filter(hasValue);
  if (!rules.length) return { txs: input.txs, walletIds: null, spendingOnly: false, from: '' };
  const txs = applyQuery(input.txs, narrowKinds(query, 'plan', 'unplanned'), fields, input.now);
  if (rules.some((r) => r.field !== 'wallet')) return { txs, walletIds: null, spendingOnly: true, from: '' };
  const blank: AnalyticsTx = { id: '', date: input.now, kind: 'expense', amount: 0, name: '', walletId: '', basketId: null, basketName: null, itemId: null, categoryId: null, categoryName: '' };
  const allowed = applyQuery(input.wallets.map((w) => ({ ...blank, id: w.id, walletId: w.id })), query, fields, input.now).map((t) => t.walletId);
  const one = allowed.length === 1 ? input.wallets.find((w) => w.id === allowed[0]) : null;
  return { txs, walletIds: new Set(allowed), spendingOnly: false, from: one ? ` from ${one.name}` : '' };
}

// ---------------------------------------------------------------------------
// Cards

export type AnalyticsChart =
  /** Running totals by day; the earlier period is dashed. */
  | { kind: 'lines'; days: number; now: number[]; before: number[]; labels: { day: number; label: string }[]; names: [string, string] }
  /** Bars for each slot. `columns` says which bar each name is in: two names in one bar stand on each other. */
  | { kind: 'bars'; names: string[]; tones: ('red' | 'grey' | 'black')[]; columns?: number[]; slots: { label: string; long: string; current: boolean; values: number[] }[] }
  | { kind: 'trend'; name: string; points: { label: string; long: string; value: number }[] }
  | { kind: 'shares'; rows: { name: string; value: number }[] }
  | { kind: 'split'; planned: number; unplanned: number; emergency: number }
  | { kind: 'progress'; value: number; total: number; byNow: number; label: string };

export interface AnalyticsCard {
  id: 'spent' | 'kept' | 'where' | 'planned' | 'income' | 'savings' | 'debt' | 'returns' | 'untracked' | 'charges';
  title: string;
  figure: number;
  unit: string;
  change: { tone: 'good' | 'watch' | 'plain'; text: string };
  chart: AnalyticsChart;
  sentence: string;
  link: { href: string; label: string } | null;
}

const PERIOD_WORD: Record<PeriodKind, string> = { week: 'week', month: 'month', quarter: 'quarter', year: 'year' };
const LAST: Record<PeriodKind, string> = { week: 'the week before', month: 'last month', quarter: 'last quarter', year: 'last year' };

/** "than November by this date"; a finished stretch needs no date. */
const than = (p: AnalyticsPeriod) => `${p.previousName}${p.kind === 'week' ? '' : ' by this date'}`;

/** Whether the period before has any entry at all to compare with. */
const hasPrevious = (txs: AnalyticsTx[], p: AnalyticsPeriod) => txs.some((t) => within(t.date, p.previous));

/** How much more or less than before, in francs. */
function moreOrLess(now: number, before: number, p: AnalyticsPeriod, good: 'more' | 'less', known = true): AnalyticsCard['change'] {
  if (!known) return { tone: 'plain', text: `Nothing recorded in ${p.previousName} to compare with` };
  const diff = r2(now - before);
  if (Math.abs(diff) <= 0.5) return { tone: 'plain', text: `Same as ${than(p)}` };
  const way = diff > 0 ? 'more' : 'less';
  return { tone: way === good ? 'good' : 'watch', text: `${m(Math.abs(diff))} ${way} than ${than(p)}` };
}

/** What planned expenses still have to pay; an item over its plan adds nothing. */
export const plannedSpendingLeft = (items: { type: string; closed: boolean; archived: boolean; available: number; actual: number }[]) =>
  sum(items.filter((i) => i.type === 'Expense' && !i.closed && !i.archived), (i) => Math.max(0, i.available - i.actual));

const spentIn = (txs: AnalyticsTx[], r: Range) => sum(txs.filter((t) => t.kind === 'expense' && within(t.date, r)), (t) => t.amount);
const incomeIn = (txs: AnalyticsTx[], r: Range, borrowed: boolean) => sum(txs.filter((t) => t.kind === 'income' && Boolean(t.borrowed) === borrowed && within(t.date, r)), (t) => t.amount);
/** What came in as income of your own, without loans. */
const earnedIn = (txs: AnalyticsTx[], r: Range) => incomeIn(txs, r, false);
const borrowedIn = (txs: AnalyticsTx[], r: Range) => incomeIn(txs, r, true);

function runningTotal(txs: AnalyticsTx[], r: Range): number[] {
  const out: number[] = [];
  let total = 0;
  for (let d = r.start; d < r.end; d = addDays(d, 1)) {
    total += spentIn(txs, { start: d, end: addDays(d, 1) });
    out.push(r2(total));
  }
  return out;
}

function spentCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const spent = spentIn(s.txs, p.soFar);
  const before = spentIn(s.txs, p.previousSoFar);
  const pct = before > 0.5 ? Math.round(((spent - before) / before) * 100) : null;
  const change: AnalyticsCard['change'] =
    pct === null
      ? { tone: 'plain', text: hasPrevious(s.txs, p) ? `Nothing spent in ${than(p)}` : `Nothing recorded in ${p.previousName} to compare with` }
      : Math.abs(pct) < 1
        ? { tone: 'plain', text: `About the same as ${than(p)}` }
        : { tone: pct < 0 ? 'good' : 'watch', text: `${Math.abs(pct)}% ${pct < 0 ? 'less' : 'more'} than ${than(p)}` };
  const link = { href: '/budget', label: 'Open budget' };
  const base = { id: 'spent' as const, title: `How did this ${PERIOD_WORD[p.kind]} go?`, figure: spent, unit: `spent${s.from}`, change, link };

  if (p.kind === 'year') {
    const slots = slotsOf(p).map((x) => ({ ...x, values: [spentIn(s.txs, x)] }));
    const top = slots.reduce((a, b) => (b.values[0] > a.values[0] ? b : a));
    return { ...base, chart: { kind: 'bars', names: ['Spent'], tones: ['red'], slots }, sentence: top.values[0] > 0.5 ? `${top.long} was the highest month, with ${m(top.values[0])}.` : 'Nothing is recorded yet this year.' };
  }
  const now = runningTotal(s.txs, p.soFar);
  const earlier = runningTotal(s.txs, p.previous);
  const days = Math.max(Math.round((p.full.end.getTime() - p.full.start.getTime()) / 86_400_000), earlier.length);
  const marks = p.kind === 'week' ? [1, 3, 5, 7] : p.kind === 'month' ? [1, 8, 15, 22, days] : [1, 31, 61, days];
  const pace = pct === null ? '' : Math.abs(pct) <= 2 ? `You are spending about as fast as ${LAST[p.kind]}.` : `You are spending ${Math.abs(pct) < 15 ? 'a little ' : ''}${pct < 0 ? 'slower' : 'faster'} than ${LAST[p.kind]}.`;
  const left = p.kind === 'month' && !s.walletIds && !s.spendingOnly && input.plannedLeft > 0.5 ? `${m(input.plannedLeft)} of planned spending is still to come.` : '';
  return {
    ...base,
    chart: {
      kind: 'lines',
      days,
      now,
      before: earlier,
      labels: marks.map((day) => ({ day, label: p.kind === 'month' ? String(day) : dayMonth(addDays(p.full.start, day - 1)) })),
      names: p.kind === 'week' ? ['This week', 'The week before'] : [p.name, p.previousName],
    },
    sentence: [pace, left].filter(Boolean).join(' ') || 'Every expense you add shows up here.',
  };
}

/** The next set-day income of this month that has not come in. */
function nextIncome(input: AnalyticsInput, s: AnalyticsScope): { name: string; amount: number; date: Date } | null {
  const rows = input
    .income(monthKeyOf(input.now))
    .filter((i) => i.dueDates.length && i.available - i.actual > 0.5 && (!s.walletIds || (i.walletId && s.walletIds.has(i.walletId))))
    .flatMap((i) => i.dueDates.filter((d) => d >= startOfDay(input.now)).map((date) => ({ name: i.name, amount: Math.min(i.unitAmount, i.available - i.actual), date })));
  return rows.sort((a, b) => a.date.getTime() - b.date.getTime())[0] ?? null;
}

/**
 * Money in against money out. A loan is money in, shown apart from what was
 * earned (James, 22 December 2026, as Dreda's Insights did); whether money
 * was kept, month after month, is judged on earnings alone.
 */
function keptCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const own = (r: Range) => r2(earnedIn(s.txs, r) - spentIn(s.txs, r));
  const net = (r: Range) => r2(own(r) + borrowedIn(s.txs, r));
  const lent = (r: Range) => borrowedIn(s.txs, r) > 0.5;
  const now = net(p.soFar);
  const next = p.kind === 'week' ? null : nextIncome(input, s);
  const compared = moreOrLess(now, net(p.previousSoFar), p, 'more', hasPrevious(s.txs, p));
  const change: AnalyticsCard['change'] =
    next && now < 0
      ? { tone: 'plain', text: `${next.name} of ${m(next.amount)} comes on ${shortDay(next.date)}` }
      : // More money because of a loan is not good news, nor less without one bad news.
        lent(p.soFar) || lent(p.previousSoFar)
        ? { ...compared, tone: 'plain' }
        : compared;
  const slots = slotsOf(p).filter((x) => x.start < p.soFar.end);
  const past = slots.filter((x) => x.end <= p.soFar.end && (earnedIn(s.txs, x) > 0.5 || spentIn(s.txs, x) > 0.5));
  const kept = past.filter((x) => own(x) > 0.5).length;
  const before = net(p.previous);
  const hadBefore = earnedIn(s.txs, p.previous) > 0.5 || borrowedIn(s.txs, p.previous) > 0.5 || spentIn(s.txs, p.previous) > 0.5;
  const alone = own(p.soFar);
  const loans = lent(p.soFar)
    ? `You earned ${m(earnedIn(s.txs, p.soFar))} and borrowed ${m(borrowedIn(s.txs, p.soFar))}. ${alone < -0.5 ? `Without what you borrowed, ${m(-alone)} more went out than came in.` : `Without what you borrowed, you kept ${m(Math.max(0, alone))}.`}`
    : '';
  const alsoLent = lent(p.previous) ? `, with ${m(borrowedIn(s.txs, p.previous))} borrowed` : '';
  const sentence =
    p.kind === 'year'
      ? [loans, past.length ? `You kept money${lent(p.soFar) ? ' you earned' : ''} in ${kept} of ${count(past.length, 'full month')}.` : 'The first full month is still going.'].filter(Boolean).join(' ')
      : [
          loans,
          now < 0 && next ? `Normal while ${inSentence(next.name)} is still to come.` : '',
          hadBefore ? (before >= 0 ? `In ${p.previousName} you kept ${m(before)} of what came in${alsoLent}.` : `In ${p.previousName} ${m(-before)} more went out than came in${alsoLent}.`) : '',
        ]
          .filter(Boolean)
          .join(' ') || 'Income and spending you add show up here.';
  const bars = slotsOf(p);
  const split = bars.some(lent);
  return {
    id: 'kept',
    title: 'Am I spending less than comes in?',
    figure: Math.abs(now),
    unit: now < -0.5 ? 'more out than in' : lent(p.soFar) ? 'left, with what you borrowed' : 'kept',
    change,
    chart: {
      kind: 'bars',
      ...(split ? { names: ['Earned', 'Borrowed', 'Spent'], tones: ['grey', 'black', 'red'], columns: [0, 0, 1] } : { names: ['Came in', 'Spent'], tones: ['grey', 'red'] }),
      slots: bars.map((x) => ({ label: x.label, long: x.long, current: x.current, values: split ? [earnedIn(s.txs, x), borrowedIn(s.txs, x), spentIn(s.txs, x)] : [earnedIn(s.txs, x), spentIn(s.txs, x)] })),
    },
    sentence: p.kind === 'week' ? sentence.replace('In the week before', 'The week before') : sentence,
    link: null,
  };
}

function byBasket(txs: AnalyticsTx[], r: Range): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of txs) if (t.kind === 'expense' && within(t.date, r)) out.set(t.basketName ?? 'No basket', r2((out.get(t.basketName ?? 'No basket') ?? 0) + t.amount));
  return out;
}

function whereCard(s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const now = byBasket(s.txs, p.soFar);
  const before = byBasket(s.txs, p.previousSoFar);
  const rows = [...now].filter(([, v]) => v > 0.5).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  const total = sum(rows, (r) => r.value);
  const top = rows[0];
  const pct = top ? Math.round((top.value / total) * 100) : 0;
  const share = pct >= 100 ? 'All' : pct >= 48 && pct <= 52 ? 'Half' : `${pct}%`;
  const grew = rows.map((r) => ({ name: r.name, by: r2(r.value - (before.get(r.name) ?? 0)) })).filter((r) => r.by > 0.5).sort((a, b) => b.by - a.by)[0];
  const shown = rows.length > 5 ? [...rows.slice(0, 4), { name: `${rows.length - 4} more`, value: sum(rows.slice(4), (r) => r.value) }] : rows;
  return {
    id: 'where',
    title: 'Where did my money go?',
    figure: top?.value ?? 0,
    unit: top ? (top.name === 'No basket' ? 'in no basket' : `on ${top.name}`) : 'spent',
    change: { tone: 'plain', text: top ? `${share} of what you spent` : 'Nothing spent yet' },
    chart: { kind: 'shares', rows: shown },
    sentence: !top ? 'Spending shows here by basket.' : before.size === 0 ? `There is nothing in ${p.previousName} to compare with.` : grew ? `${grew.name === 'No basket' ? 'Spending in no basket' : grew.name} grew most: ${m(grew.by)} more than ${than(p)}.` : `No basket took more than in ${than(p)}.`,
    link: { href: '/transactions', label: 'See transactions' },
  };
}

function plannedCard(s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const loose = (r: Range) => s.txs.filter((t) => t.kind === 'expense' && !t.basketId && within(t.date, r));
  const rows = loose(p.soFar);
  const unplanned = sum(rows, (t) => t.amount);
  const spent = spentIn(s.txs, p.soFar);
  const names = new Map<string, number>();
  for (const t of rows) names.set(t.name, (names.get(t.name) ?? 0) + t.amount);
  const most = [...names].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const inHundred = spent > 0.5 ? Math.round((unplanned / spent) * 100) : 0;
  const emergency = sum(rows.filter((t) => t.emergency), (t) => t.amount);
  const rainy = emergency > 0.5 ? emergencyAverage(wholeMonthEmergencies(s.txs, p.soFar.end)) : 0;
  const rainyWords = rainy > 0.5 ? ` Emergencies took about ${m(rainy)} a month. A rainy day basket of ${m(rainy)} would cover them.` : '';
  return {
    id: 'planned',
    title: 'Planned against unplanned spending',
    figure: unplanned,
    unit: 'not planned',
    change: moreOrLess(unplanned, sum(loose(p.previousSoFar), (t) => t.amount), p, 'less', hasPrevious(s.txs, p)),
    chart: { kind: 'split', planned: r2(Math.max(0, spent - unplanned)), unplanned, emergency: r2(Math.min(emergency, unplanned)) },
    sentence:
      unplanned <= 0.5
        ? spent > 0.5
          ? `Everything you spent${s.from} was planned.`
          : 'Spending you did not plan shows here.'
        : `${inHundred < 1 ? 'Less than 1' : inHundred} in every 100 francs you spent ${inHundred === 1 ? 'was' : 'were'} not planned. ${most.length > 1 ? `${most[0][0]} and ${inSentence(most[1][0])} were` : `${most[0][0]} was`} ${names.size > 2 ? 'most' : 'all'} of it.${rainyWords}`,
    link: unplanned > 0.5 ? { href: '/budget/unplanned', label: 'See what it was' } : null,
  };
}

/** Emergency spending in each whole month before the one `now` is in, from
 *  the first month with any spending; months with none count as nought. */
export function wholeMonthEmergencies(txs: AnalyticsTx[], now: Date): number[] {
  const current = monthKeyOf(now);
  const spentMonths = txs.filter((t) => t.kind === 'expense').map((t) => monthKeyOf(t.date)).filter((k) => k < current);
  if (spentMonths.length === 0) return [];
  const first = spentMonths.reduce((a, b) => (a < b ? a : b));
  const out: number[] = [];
  for (let k = first; k < current; k = addMonths(k, 1)) out.push(sum(txs.filter((t) => t.emergency && t.kind === 'expense' && !t.basketId && monthKeyOf(t.date) === k), (t) => t.amount));
  return out;
}

/** The months a range touches. */
function monthsOf(r: Range): string[] {
  const out: string[] = [];
  const last = monthKeyOf(addDays(r.end, -1));
  for (let k = monthKeyOf(r.start); k <= last; k = addMonths(k, 1)) out.push(k);
  return out;
}

function incomeCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const month = monthKeyOf(input.now);
  const came = earnedIn(s.txs, p.soFar);
  const wanted = monthsOf(p.full)
    // Months before the first entry were never recorded, so nothing was late in them.
    .filter((k) => input.txs.some((t) => monthKeyOf(t.date) <= k))
    .flatMap((k) => input.income(k))
    .filter((i) => i.available > 0.5 || i.actual > 0.5)
    .filter((i) => !s.walletIds || (i.walletId !== null && s.walletIds.has(i.walletId)));
  let total = 0;
  let byNow = 0;
  const late: { name: string; by: number }[] = [];
  const open: { name: string; left: number }[] = [];
  for (const i of wanted) {
    const unit = i.dueDates.length ? i.available / i.dueDates.length : 0;
    const inWeek = p.kind === 'week';
    const passed = i.dueDates.filter((d) => startOfDay(d) <= input.now);
    if (i.dueDates.length) {
      total += unit * i.dueDates.filter((d) => within(d, p.full)).length;
      byNow += unit * passed.filter((d) => within(d, p.full)).length;
      const short = r2(unit * passed.length - i.actual);
      if (short > 0.5) late.push({ name: i.name, by: short });
    } else if (inWeek) {
      const got = sum(s.txs.filter((t) => t.kind === 'income' && t.itemId === i.itemId && monthKeyOf(t.date) === i.month && within(t.date, p.full)), (t) => t.amount);
      total += got;
      byNow += got;
    } else {
      total += i.available;
      // Bit by bit: what has come is what was expected, until its month is over.
      byNow += i.month < month ? i.available : Math.min(i.actual, i.available);
      if (i.month < month && i.available - i.actual > 0.5) late.push({ name: i.name, by: r2(i.available - i.actual) });
    }
    if (i.month === month && i.available - i.actual > 0.5) open.push({ name: i.name, left: r2(i.available - i.actual) });
  }
  total = r2(total);
  byNow = r2(byNow);
  const short = sum(late, (l) => l.by);
  const long = p.kind === 'quarter' || p.kind === 'year';
  const change: AnalyticsCard['change'] =
    total <= 0.5 && came <= 0.5
      ? { tone: 'plain', text: s.walletIds ? 'No income is expected there' : 'No income is planned' }
      : short <= 0.5
        ? { tone: 'good', text: 'All on time' }
        : long && byNow > 0.5
          ? { tone: 'watch', text: `${Math.min(99, Math.round((Math.max(0, byNow - short) / byNow) * 100))}% of what you expected by now` }
          : { tone: 'watch', text: `${m(short)} is late` };
  const toCome = r2(Math.max(0, total - came));
  const most = open.sort((a, b) => b.left - a.left)[0];
  const names = [...new Set(late.map((l) => l.name))];
  const coming = !long && p.kind === 'month' && toCome > 0.5 && most ? `${m(toCome)} is still to come, most of it ${inSentence(most.name)}.` : '';
  return {
    id: 'income',
    title: 'Did income arrive as expected?',
    figure: came,
    unit: p.kind === 'week' ? 'came in' : 'in so far',
    change,
    chart: { kind: 'progress', value: came, total: Math.max(total, came), byNow, label: `Expected this ${PERIOD_WORD[p.kind]}` },
    sentence:
      [names.length ? `${names.slice(0, 2).join(' and ')} came in short or late.` : came > 0.5 ? 'What was due by today has come in.' : '', coming].filter(Boolean).join(' ') || (total > 0.5 ? 'Nothing was due by today.' : 'Plan an income basket to see what is expected.'),
    link: null,
  };
}

function savingsCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const wallets = input.wallets.filter((w) => w.savings && (!s.walletIds || s.walletIds.has(w.id)));
  const ids = new Set(wallets.map((w) => w.id));
  const flows = input.savingsFlows.filter((f) => ids.has(f.walletId));
  const today = sum(wallets, (w) => w.balance);
  const at = (end: Date) => r2(today - sum(flows.filter((f) => f.date >= end), (f) => f.amount));
  const moved = sum(flows.filter((f) => within(f.date, p.soFar)), (f) => f.amount);
  const goal = s.walletIds ? null : input.goal;
  const left = goal ? Math.max(0, goal.target - goal.saved) : 0;
  const reach = goal && goal.monthly > 0.5 ? monthWord(addMonths(monthKeyOf(input.now), Math.ceil(left / goal.monthly)), true) : null;
  return {
    id: 'savings',
    title: 'Are my savings growing?',
    figure: today,
    unit: 'saved',
    change: !wallets.length
      ? { tone: 'plain', text: s.walletIds ? 'No savings are kept there' : 'No savings wallet yet' }
      : Math.abs(moved) <= 0.5
        ? { tone: 'plain', text: `No change this ${PERIOD_WORD[p.kind]}` }
        : { tone: moved > 0 ? 'good' : 'watch', text: `${m(Math.abs(moved))} ${moved > 0 ? 'more' : 'less'} this ${PERIOD_WORD[p.kind]}` },
    chart: { kind: 'trend', name: 'Saved', points: slotsOf(p).filter((x) => x.start < p.soFar.end).map((x) => ({ label: x.label, long: x.long, value: at(x.end) })) },
    sentence: !wallets.length
      ? s.walletIds
        ? 'Choose a savings wallet to see it grow.'
        : 'Add a savings wallet to start.'
      : goal
        ? left <= 0.5
          ? `${goal.name} has reached its ${m(goal.target)} target.`
          : reach
            ? `At ${m(goal.monthly)} a month, ${goal.name} reaches its ${m(goal.target)} target in ${reach}.`
            : `${goal.name} is ${Math.round((goal.saved / goal.target) * 100)}% of the way.`
        : 'Give a savings basket a target to see when you reach it.',
    link: goal ? { href: `/baskets/${encodeURIComponent(goal.id)}`, label: `Open ${goal.name}` } : null,
  };
}

/** What a debt stood at just before `end`, with the interest charged by then. */
export function debtLeftAt(d: DebtSource, end: Date): number {
  if (d.startDate >= end) return 0;
  if (d.status !== 'active' && (!d.settled || d.settled.date < end)) return 0;
  const paid = d.repayments.filter((r) => r.date < end);
  const state = replayDebt({ principalAmount: d.principal, startDate: d.startDate, interest: d.terms }, paid, addDays(end, -1)).state;
  return Math.max(0, balanceOf(state));
}

function debtCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const debts = input.debts.filter((d) => isDebt(d) && d.side === 'owe' && (!s.walletIds || s.walletIds.has(d.planWalletId ?? d.walletId ?? '')));
  const views = debts.map((d) => debtView(d, input.now)).filter((v) => v.open);
  const left = sum(views, (v) => v.left);
  const at = (end: Date) => sum(debts, (d) => debtLeftAt(d, end));
  const start = at(addDays(p.full.start, 1));
  const diff = r2(left - start);
  const late = views.filter((v) => v.overdue);
  const ends = views.map((v) => v.clearsOn);
  const clears = ends.length && ends.every(Boolean) ? new Date(Math.max(...ends.map((d) => d!.getTime()))) : null;
  const who = views.length === 1 ? views[0].name : views.length === 2 ? 'both debts' : `all ${views.length} debts`;
  const clearDay = clears ? `${shortDay(clears)}${clears.getFullYear() > input.now.getFullYear() + 1 ? ` ${clears.getFullYear()}` : ''}` : '';
  const plan = !views.length ? '' : clears ? `On plan, ${who} ${views.length === 1 ? 'is' : 'are'} cleared by ${clearDay}.` : 'Not every debt has a plan that clears it.';
  return {
    id: 'debt',
    title: 'Is my debt going down?',
    figure: left,
    unit: 'to pay',
    change:
      left <= 0.5 && start <= 0.5
        ? { tone: 'plain', text: s.walletIds ? 'No debt is paid from there' : 'You owe nothing' }
        : Math.abs(diff) <= 0.5
          ? { tone: 'plain', text: `Same as on ${dayMonth(p.full.start)}` }
          : { tone: diff < 0 ? 'good' : 'watch', text: `${m(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than on ${dayMonth(p.full.start)}` },
    chart: { kind: 'bars', names: ['Still to pay'], tones: ['red'], slots: slotsOf(p).map((x) => ({ label: x.label, long: x.long, current: x.current, values: [x.start < p.soFar.end ? (x.end >= p.soFar.end ? left : at(x.end)) : 0] })) },
    sentence: [plan, late.length ? `${late.length === 1 ? 'One repayment is' : `${late.length} repayments are`} overdue.` : ''].filter(Boolean).join(' ') || 'Money you borrow shows here until it is paid back.',
    link: debts.length ? { href: '/debts', label: 'Open debts' } : null,
  };
}

/** Returns received, against what was expected: what came in plus what is
 *  still owed for that stretch (a return marked as missed is not expected). */
function returnsCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard | null {
  const all = input.investments ?? [];
  if (!all.length) return null;
  const inScope = (walletId: string | null) => !s.walletIds || s.walletIds.has(walletId ?? '');
  const got = all.flatMap((x) => x.entries.filter((e) => e.part === 'return' && inScope(e.walletId)));
  const views = all.map((x) => investmentView(x, input.now));
  const owed = views.flatMap((v) => v.due.filter((e) => !e.capital && e.date <= input.now && inScope(e.walletId)));
  const gotIn = (r: Range) => sum(got.filter((e) => within(e.date, r)), (e) => e.amount);
  const owedIn = (r: Range) => sum(owed.filter((e) => within(e.date, r)), (e) => e.amount);
  const now = gotIn(p.soFar);
  const open = views.filter((v) => v.open);
  const putIn = sum(open, (v) => v.putIn);
  const back = sum(open, (v) => v.returned);
  const share = putIn > 0 ? Math.min(100, Math.round((back / putIn) * 100)) : 0;
  const late = open.reduce((n, v) => n + v.overdue.filter((e) => !e.capital).length, 0);
  const slots = fromFirst(slotsOf(p).map((x) => ({ label: x.label, long: x.long, current: x.current, values: [gotIn(x), r2(gotIn(x) + owedIn(x))] })), p);
  const recovered = open.length ? `${share}% of the ${m(putIn)} put into ${open.length === 1 ? open[0].name : `${open.length} investments`} has come back.` : 'Every investment is closed.';
  return {
    id: 'returns',
    title: 'What did my investments bring in?',
    figure: now,
    unit: 'in returns',
    change: moreOrLess(now, gotIn(p.previousSoFar), p, 'more', got.some((e) => within(e.date, p.previous))),
    chart: { kind: 'bars', names: ['Received', 'Expected'], tones: ['red', 'grey'], slots },
    sentence: [recovered, late ? `${late === 1 ? 'One return is' : `${late} returns are`} late.` : ''].filter(Boolean).join(' '),
    link: { href: '/investments', label: 'Open investments' },
  };
}

/** Leaves out the empty months before the first one with something in it, but keeps four. */
function fromFirst<T extends { values: number[] }>(slots: T[], p: AnalyticsPeriod): T[] {
  if (p.kind === 'year') return slots;
  const first = slots.findIndex((x) => x.values.some((v) => v > 0.5));
  return slots.slice(Math.min(first < 0 ? slots.length : first, slots.length - 4));
}

/** Checks are few and not on set days, so the whole period before is compared. */
function versus(now: number, before: number, p: AnalyticsPeriod): AnalyticsCard['change'] {
  const diff = r2(now - before);
  if (Math.abs(diff) <= 0.5) return { tone: 'plain', text: `Same as ${p.previousName}` };
  return { tone: diff < 0 ? 'good' : 'watch', text: `${m(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than ${p.previousName}` };
}

function untrackedCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const gaps = input.checks.flatMap((c) => Object.entries(c.missing).map(([walletId, missing]) => ({ at: c.at, walletId, missing }))).filter((g) => g.missing > 0.5 && (!s.walletIds || s.walletIds.has(g.walletId)));
  const inRange = (r: Range) => sum(gaps.filter((g) => within(g.at, r)), (g) => g.missing);
  const now = inRange(p.soFar);
  const checked = input.checks.some((c) => within(c.at, p.soFar));
  const slots = fromFirst(slotsOf(p).map((x) => ({ label: x.label, long: x.long, current: x.current, values: [inRange(x)] })), p);
  const worst = new Map<string, number>();
  for (const g of gaps) if (g.at >= slotsOf(p)[0].start) worst.set(g.walletId, (worst.get(g.walletId) ?? 0) + 1);
  const top = [...worst].sort((a, b) => b[1] - a[1])[0];
  const name = top ? input.wallets.find((w) => w.id === top[0])?.name : null;
  return {
    id: 'untracked',
    title: 'How much money went untracked?',
    figure: now,
    unit: 'unaccounted for',
    change: !checked
      ? { tone: 'plain', text: `No balance check this ${PERIOD_WORD[p.kind]}` }
      : !input.checks.some((c) => within(c.at, p.previous))
        ? { tone: 'plain', text: p.kind === 'week' ? 'Found in your last balance check' : `No balance check in ${p.previousName} to compare with` }
        : versus(now, inRange(p.previous), p),
    chart: { kind: 'bars', names: ['Unaccounted for'], tones: ['grey'], slots },
    sentence: !input.checks.length ? 'Count your wallets to see money that was never recorded.' : name && worst.size > 1 ? `Most gaps are in ${name}. Recording spending on the day keeps this low.` : name ? `Every gap was in ${name}.` : 'Your balance checks found nothing missing.',
    link: { href: '/settings/balance-check', label: 'Check your balances' },
  };
}

function chargesCard(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard {
  const rows = input.transfers.filter((t) => t.charges > 0.005 && (!s.walletIds || s.walletIds.has(t.fromId)));
  const inRange = (r: Range) => sum(rows.filter((t) => within(t.date, r)), (t) => t.charges);
  const here = rows.filter((t) => within(t.date, p.soFar));
  const now = inRange(p.soFar);
  const from = [...new Set(here.map((t) => t.fromId))];
  const name = from.length === 1 ? input.wallets.find((w) => w.id === from[0])?.name : null;
  return {
    id: 'charges',
    title: 'What did charges cost?',
    figure: now,
    unit: 'in charges',
    change: moreOrLess(now, inRange(p.previousSoFar), p, 'less', hasPrevious(input.txs, p)),
    chart: { kind: 'bars', names: ['Charges'], tones: ['grey'], slots: fromFirst(slotsOf(p).map((x) => ({ label: x.label, long: x.long, current: x.current, values: [inRange(x)] })), p) },
    sentence: here.length ? `${count(here.length, 'entry', 'entries')} with a charge this ${PERIOD_WORD[p.kind]}${name ? `, ${here.length === 1 ? '' : 'all '}from ${name}` : ''}. These are the charges you entered.` : 'Charges you enter on a transfer or an expense add up here.',
    link: null,
  };
}

/** Something from before this month is needed to compare with. */
export const hasEnoughData = (input: Pick<AnalyticsInput, 'txs' | 'now'>) => input.txs.some((t) => t.date < new Date(input.now.getFullYear(), input.now.getMonth(), 1));

export function analyticsCards(input: AnalyticsInput, s: AnalyticsScope, p: AnalyticsPeriod): AnalyticsCard[] {
  // A basket or category says nothing about savings, debt, checks or charges, so those questions are left out rather than answered wrongly.
  if (s.spendingOnly) return [spentCard(input, s, p), whereCard(s, p), plannedCard(s, p)];
  return [spentCard(input, s, p), keptCard(input, s, p), whereCard(s, p), plannedCard(s, p), incomeCard(input, s, p), savingsCard(input, s, p), debtCard(input, s, p), returnsCard(input, s, p), untrackedCard(input, s, p), chargesCard(input, s, p)].filter((c): c is AnalyticsCard => c !== null);
}

/** Round steps for an axis: at most four above zero. */
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0];
  const rough = max / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * power).find((k) => k >= rough - 1e-9)!;
  const out = [0];
  while (out[out.length - 1] < max - 1e-9) out.push(r2(out[out.length - 1] + step));
  return out;
}

/** "200k", "1.5k", "500", "2M". */
export function axisLabel(n: number): string {
  const short = (v: number) => String(Math.round(v * 10) / 10);
  return n >= 1_000_000 ? `${short(n / 1_000_000)}M` : n >= 1000 ? `${short(n / 1000)}k` : short(n);
}
