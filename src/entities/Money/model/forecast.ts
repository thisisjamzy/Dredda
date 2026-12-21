// Forecast (design page Forecast): what is left at the end of this month and
// each of the next six, from the baskets, the debts and the usual unplanned
// spending. The day by day sum is Dreda's engine (core plans/engine.ts);
// this file turns month budgets into what it reads and its answer into what
// the page shows. Trying a change never saves anything: a moved payment is
// only a new date given to the same sum. Pure; tested in
// test/moneyForecast.test.ts.

import { addMonths, monthKeyOf, type MonthBudget } from '@/src/core/shared/budget/monthBudget';
import { runEngine, type EngineIncome, type EngineInput } from '@/src/core/viewmodels/plans/engine';
import { weightedAverage } from '@/src/core/viewmodels/plans/forecast';
import { dueIn } from '@/src/core/viewmodels/plans/planDraft';
import { monthWord } from './baskets';
import type { DebtSource } from './debts';
import { marked, shortDay, shortMonth } from './format';
import type { InvestmentSource } from './investments';
import { paymentsOf, returnsOf, startOfDay, unpaid, type PlannedPayment } from './payments';

export const FORECAST_MONTHS = 6;

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = <T>(xs: T[], of: (x: T) => number) => r2(xs.reduce((s, x) => s + of(x), 0));
const listWords = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const daysIn = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
const dayOf = (month: string, day: number) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, day);

// ---------------------------------------------------------------------------
// What is expected in a month

export type ForecastLane = 'income' | 'monthly' | 'savings' | 'oneoff';

export interface ForecastRow {
  key: string;
  name: string;
  lane: ForecastLane;
  /** The basket, or "Debt repayment". */
  group: string;
  /** One-offs of a one-off basket move together, under its name. */
  bundle: string | null;
  month: string;
  /** Null when it comes or goes bit by bit, on no set day. */
  date: Date | null;
  amount: number;
  walletId: string | null;
  itemId: string | null;
  mustHave: boolean;
  /** What Dreda's move writes need; null when it cannot be moved. */
  payment: PlannedPayment | null;
}

const SELDOM = new Set(['Once', 'Quarterly', 'Yearly']);

/** Everything still to come in a month: money in, and money out from baskets and debts. */
export function forecastRows(budget: MonthBudget, debts: DebtSource[], now: Date, onceBaskets: Set<string>): ForecastRow[] {
  const { month } = budget;
  const today = startOfDay(now);
  const items = new Map(budget.items.map((i) => [i.itemId, i]));
  const open = budget.items.filter((i) => !i.archived && !i.closed);

  const income = open
    // Money still to be borrowed is not counted on.
    .filter((i) => i.type === 'Income' && i.incomeSubtype !== 'debt_financing')
    .flatMap((i): ForecastRow[] => {
      const left = r2(i.available - i.actual);
      if (left <= 0.5) return [];
      const base = { name: i.name, lane: 'income' as const, group: i.bucketName, bundle: null, month, walletId: i.accountId, itemId: i.itemId, mustHave: false, payment: null };
      if (!i.dueDates.length) return [{ ...base, key: `${i.key}-in`, date: null, amount: left }];
      // What has come in pays the earliest days first.
      let got = Math.max(0, i.actual);
      const unit = i.available / i.dueDates.length;
      return [...i.dueDates]
        .sort((a, b) => a.getTime() - b.getTime())
        .flatMap((date, n) => {
          const part = Math.min(unit, got);
          got -= part;
          return unit - part > 0.5 ? [{ ...base, key: `${i.key}-in-${n}`, date, amount: r2(unit - part) }] : [];
        });
    });

  const dated = unpaid(paymentsOf(budget, debts, now)).flatMap((p): ForecastRow[] => {
    const item = p.itemId ? items.get(p.itemId) : undefined;
    // Moving money between your own wallets leaves you with the same amount.
    if (p.kind === 'move' && item?.type !== 'Savings') return [];
    const lane: ForecastLane = p.kind === 'move' ? 'savings' : item && SELDOM.has(item.frequency) ? 'oneoff' : 'monthly';
    return [
      {
        key: p.key,
        name: p.name,
        lane,
        group: p.group,
        bundle: lane === 'oneoff' && p.bucketId && onceBaskets.has(p.bucketId) ? p.bucketId : null,
        month,
        date: p.date,
        amount: p.amount,
        walletId: p.walletId,
        itemId: p.itemId,
        mustHave: p.kind === 'debt' || item?.necessity === 'MustHave',
        payment: lane === 'oneoff' && p.canMove && p.date ? p : null,
      },
    ];
  });

  const undated = open
    .filter((i) => (i.type === 'Expense' || i.type === 'Savings') && !i.dueDates.length)
    .flatMap((i): ForecastRow[] => {
      const left = r2(i.available - Math.max(0, i.actual));
      if (left <= 0.5) return [];
      const lane: ForecastLane = i.type === 'Savings' ? 'savings' : SELDOM.has(i.frequency) && !i.recurring ? 'oneoff' : 'monthly';
      const base = { key: `${i.key}-any`, name: i.name, group: i.bucketName, month, amount: left, walletId: i.accountId, itemId: i.itemId };
      // Dreda's move writes a day, so one with no set day takes the day its money is free from.
      const payment: PlannedPayment | null =
        lane === 'oneoff'
          ? { ...base, kind: 'item', bucketId: i.bucketId, debtId: null, scheduledId: null, date: dayOf(month, i.availableFrom?.getDate() ?? 1), paid: false, overdue: false, recurring: i.recurring, categoryId: i.categoryId, item: { available: i.available, actual: Math.max(0, i.actual), occurrences: 0 }, canMove: true }
          : null;
      return [{ ...base, lane, bundle: lane === 'oneoff' && onceBaskets.has(i.bucketId) ? i.bucketId : null, date: null, mustHave: i.necessity === 'MustHave', payment }];
    });

  // What was due before today and is still owed counts from today on.
  return [...income, ...dated, ...undated].map((r) => (r.date && r.date < today && r.lane === 'income' ? { ...r, date: today } : r));
}

/** Investment returns still to come in a month, as money in. A late one is
 *  carried into this month and counts from today, like late expected income.
 *  With no basket item, the "without" what-if never drops them. */
export function returnRows(investments: InvestmentSource[], month: string, now: Date): ForecastRow[] {
  const today = startOfDay(now);
  return returnsOf(investments, month, now).filter((r) => !r.paid).map((r) => ({
    key: `fc-${r.key}`,
    name: r.capital ? `${r.name}, money back` : `${r.name} return`,
    lane: 'income',
    group: 'Investment',
    bundle: null,
    month,
    date: r.date < today ? today : r.date,
    amount: r.amount,
    walletId: r.walletId,
    itemId: null,
    mustHave: false,
    payment: null,
  }));
}

/** The usual unplanned spending in a month: recent months weigh more, as in Dreda. Rounded to 500. */
export function usualPace(months: number[]): number {
  return Math.round(weightedAverage(months) / 500) * 500;
}

// ---------------------------------------------------------------------------
// The sum

export interface ForecastInput {
  now: Date;
  /** Money you can spend today, savings left out. */
  spendable: number;
  /** This month, then the next ones, one past the last shown so "Later" is not empty. */
  months: { month: string; rows: ForecastRow[] }[];
  pace: number;
  /** Unplanned spending already done this month. */
  unplannedSpent: number;
  /** The least you want left; 0 for none. */
  cushion: number;
}

/** A row's key and the new day it is tried on. */
export type Moves = ReadonlyMap<string, Date>;
export const NO_MOVES: Moves = new Map();

export type MoneyIn = 'planned' | 'less' | 'without';
export interface WhatIf {
  pace: number;
  moneyIn: MoneyIn;
}

/** The income most likely to stay away: the largest with no set day, else the largest. */
export function shakyIncome(input: ForecastInput): { itemId: string; name: string } | null {
  const totals = new Map<string, { itemId: string; name: string; loose: boolean; total: number }>();
  for (const { rows } of input.months.slice(1))
    for (const r of rows) {
      if (r.lane !== 'income' || !r.itemId) continue;
      const had = totals.get(r.itemId) ?? { itemId: r.itemId, name: r.name, loose: !r.date, total: 0 };
      totals.set(r.itemId, { ...had, total: had.total + r.amount });
    }
  return [...totals.values()].sort((a, b) => Number(b.loose) - Number(a.loose) || b.total - a.total)[0] ?? null;
}

const moved = (rows: ForecastRow[], moves: Moves) =>
  rows.map((r) => {
    const to = moves.get(r.key);
    return to ? { ...r, date: r.date && to, month: monthKeyOf(to) } : r;
  });

export interface ForecastEnd {
  month: string;
  left: number;
  lowest: number;
  lowestDate: Date;
}

function run(input: ForecastInput, moves: Moves, whatIf: WhatIf): ForecastEnd[] {
  const { now } = input;
  const current = input.months[0].month;
  const months = input.months.slice(0, FORECAST_MONTHS + 1).map((m) => m.month);
  const rows = moved(input.months.flatMap((m) => m.rows), moves);
  const without = whatIf.moneyIn === 'without' ? shakyIncome(input)?.itemId : null;

  const income: EngineIncome[] = rows
    .filter((r) => r.lane === 'income' && months.includes(r.month))
    .flatMap((r) => {
      // This month's money is taken as it is planned: the question is about the months after it.
      const part = r.month === current ? 1 : whatIf.moneyIn === 'less' ? 0.9 : r.itemId && r.itemId === without ? 0 : 1;
      const full = r.amount * part;
      const base = { key: r.key, name: r.name, month: r.month, received: false };
      if (r.date) return [{ ...base, date: r.date, amount: full }];
      // On no set day: a little every day of what is left of its month.
      const first = r.month === current ? now.getDate() : 1;
      const n = daysIn(r.month) - first + 1;
      return Array.from({ length: n }, (_, i) => ({ ...base, key: `${r.key}-${i}`, date: dayOf(r.month, first + i), amount: full / n }));
    });
  const spending = rows
    .filter((r) => r.lane !== 'income')
    .map((r) => ({ key: r.key, name: r.name, kind: !r.date ? ('variable' as const) : r.lane === 'savings' ? ('savings' as const) : ('fixed' as const), need: 'must' as const, month: r.month, due: r.date, amount: r.amount }));
  const unplanned = months.map((month) => ({ key: `unplanned-${month}`, name: 'Unplanned', kind: 'variable' as const, need: 'nice' as const, month, due: null, amount: month === current ? Math.max(0, input.pace - input.unplannedSpent) : whatIf.pace }));
  const engine: EngineInput = { today: now, months, startBalance: input.spendable, income, lines: [...spending, ...unplanned], fees: [], scenario: 'expected', cushion: input.cushion };
  return runEngine(engine).months.map((m) => ({ month: m.month, left: m.endBalance, lowest: m.lowest, lowestDate: m.lowestDate }));
}

// ---------------------------------------------------------------------------
// What the page shows

export interface OneOff {
  key: string;
  name: string;
  amount: number;
  /** "Due Wed 10 Mar", "Due 4 to 20 Jan" */
  due: string;
  basket: string;
  walletId: string | null;
  /** The month it is in now, with any change being tried. */
  month: string;
  /** The month it is in without it. */
  was: string;
  rows: ForecastRow[];
  canMove: boolean;
}

export interface ForecastMonthView extends ForecastEnd {
  /** "Jan", "January", "Jan 2027" */
  label: string;
  word: string;
  title: string;
  current: boolean;
  below: boolean;
  income: number;
  /** "Salary, shop sales, rent from tenant" */
  incomeFrom: string;
  monthly: number;
  monthlyFrom: string;
  savings: number;
  savingsFor: string;
  unplanned: number;
  oneOffs: OneOff[];
  /** Every payment and income with the change being tried, for the calendar. */
  rows: ForecastRow[];
}

const places = (rows: ForecastRow[]) => {
  const baskets = new Set(rows.filter((r) => r.itemId).map((r) => r.group)).size;
  const debts = new Set(rows.filter((r) => !r.itemId).map((r) => r.name)).size;
  return [baskets ? `${baskets} ${baskets === 1 ? 'basket' : 'baskets'}` : '', debts ? `${debts} ${debts === 1 ? 'debt' : 'debts'}` : ''].filter(Boolean).join(', ') || 'Nothing planned';
};
const sentenceList = (names: string[]) => {
  const text = [...new Set(names)].map((n, i) => (i ? n.toLowerCase() : n)).join(', ');
  return text;
};

function oneOffsOf(rows: ForecastRow[], original: Map<string, ForecastRow>): OneOff[] {
  const bundles = new Map<string, ForecastRow[]>();
  for (const r of rows) {
    if (r.lane !== 'oneoff') continue;
    const key = r.bundle ? `${r.bundle}@${r.month}` : r.key;
    bundles.set(key, [...(bundles.get(key) ?? []), r]);
  }
  return [...bundles].map(([key, list]) => {
    const dates = list.flatMap((r) => (r.date ? [r.date] : [])).sort((a, b) => a.getTime() - b.getTime());
    const [first, last] = [dates[0], dates[dates.length - 1]];
    const due = !first ? 'No set day' : first.getTime() === last.getTime() ? `Due ${shortDay(first)}` : `Due ${first.getDate()} to ${last.getDate()} ${shortMonth(last)}`;
    const wallets = new Map<string, number>();
    for (const r of list) if (r.walletId) wallets.set(r.walletId, (wallets.get(r.walletId) ?? 0) + r.amount);
    return {
      key,
      name: list.length > 1 ? list[0].group : list[0].name,
      amount: sum(list, (r) => r.amount),
      due,
      basket: `${list[0].group} basket`,
      // Paid from several wallets: the one that gives the most.
      walletId: [...wallets].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      month: list[0].month,
      was: original.get(list[0].key)?.month ?? list[0].month,
      rows: list,
      canMove: list.every((r) => r.payment !== null),
    };
  });
}

export interface Verdict {
  good: boolean;
  title: string;
  text: string;
  /** Set when a month ends above zero but has days below it. */
  dip: string | null;
}

export interface ForecastView {
  months: ForecastMonthView[];
  later: { label: string; oneOffs: OneOff[] };
  lowest: { amount: number; month: string };
  /** Months that end below the cushion. */
  below: string[];
  totals: { income: number; monthly: number; savings: number; savingsFor: string; unplanned: number; oneOffs: number; oneOffCount: number; left: number };
  /** "Jan to Jun" */
  span: string;
  lastWord: string;
}

const AS_PLANNED = (input: ForecastInput): WhatIf => ({ pace: input.pace, moneyIn: 'planned' });

export function forecastView(input: ForecastInput, moves: Moves = NO_MOVES): ForecastView {
  const all = input.months.flatMap((m) => m.rows);
  const original = new Map(all.map((r) => [r.key, r]));
  const rows = moved(all, moves);
  const ends = run(input, moves, AS_PLANNED(input));
  const last = ends[ends.length - 1].month;
  const months = ends.map((e, i): ForecastMonthView => {
    const here = rows.filter((r) => r.month === e.month);
    const lane = (l: ForecastLane) => here.filter((r) => r.lane === l);
    const start = dayOf(e.month, 1);
    return {
      ...e,
      label: shortMonth(start),
      word: monthWord(e.month),
      title: `${shortMonth(start)} ${start.getFullYear()}`,
      current: i === 0,
      below: input.cushion > 0 ? e.left < input.cushion - 0.5 : e.left < -0.5,
      income: sum(lane('income'), (r) => r.amount),
      incomeFrom: sentenceList(lane('income').sort((a, b) => b.amount - a.amount).map((r) => r.name)) || 'Nothing expected',
      monthly: sum(lane('monthly'), (r) => r.amount),
      monthlyFrom: places(lane('monthly')),
      savings: sum(lane('savings'), (r) => r.amount),
      savingsFor: sentenceList(lane('savings').map((r) => r.group)) || 'Nothing planned',
      unplanned: i === 0 ? Math.max(0, r2(input.pace - input.unplannedSpent)) : input.pace,
      oneOffs: oneOffsOf(here, original),
      rows: here,
    };
  });
  const next = months.slice(1);
  const low = ends.reduce((a, b) => (b.left < a.left ? b : a));
  const oneOffs = next.flatMap((m) => m.oneOffs);
  return {
    months,
    later: { label: `${monthWord(addMonths(last, 1))} or after`, oneOffs: oneOffsOf(rows.filter((r) => r.month > last), original) },
    lowest: { amount: low.left, month: low.month },
    below: months.filter((m) => m.below).map((m) => m.month),
    totals: {
      income: sum(next, (m) => m.income),
      monthly: sum(next, (m) => m.monthly),
      savings: sum(next, (m) => m.savings),
      savingsFor: sentenceList(next.flatMap((m) => m.rows.filter((r) => r.lane === 'savings').map((r) => r.group))) || 'Nothing planned',
      unplanned: sum(next, (m) => m.unplanned),
      oneOffs: sum(oneOffs, (o) => o.amount),
      oneOffCount: oneOffs.length,
      left: ends[ends.length - 1].left,
    },
    span: `${next[0].label} to ${next[next.length - 1].label}`,
    lastWord: monthWord(last),
  };
}

/** The line at the foot of the red card. */
export function cushionLine(v: ForecastView, cushion: number): string {
  if (!v.below.length) return cushion > 0 ? `Never below your ${marked(cushion)} cushion` : 'Never below zero';
  const which = v.below.length > 3 ? `${v.below.length} months` : listWords(v.below.map((m) => monthWord(m)));
  return cushion > 0 ? `Below your ${marked(cushion)} cushion in ${which}` : `Below zero in ${which}`;
}

// ---------------------------------------------------------------------------
// Trying a move

/** The same days in another month. */
export function moveTo(rows: ForecastRow[], month: string): [string, Date][] {
  return rows.flatMap((r): [string, Date][] => (r.payment ? [[r.key, dueIn(month, r.date ?? r.payment.date)]] : []));
}

/** Adds a move; one back to where it started is taken off. */
export function withMove(input: ForecastInput, moves: Moves, to: [string, Date][]): Moves {
  const original = new Map(input.months.flatMap((m) => m.rows).map((r) => [r.key, r]));
  const out = new Map(moves);
  for (const [key, date] of to) {
    const r = original.get(key);
    if ((r?.date ?? r?.payment?.date)?.toDateString() === date.toDateString()) out.delete(key);
    else out.set(key, date);
  }
  return out;
}

/** What has moved, in words: "New phone from March to July". */
export function movedWords(input: ForecastInput, moves: Moves): { full: string; name: string; to: string }[] {
  const original = new Map(input.months.flatMap((m) => m.rows).map((r) => [r.key, r]));
  const groups = new Map<string, { name: string; from: string; to: Date }>();
  for (const [key, to] of moves) {
    const r = original.get(key);
    if (!r) continue;
    const id = r.bundle ? `${r.bundle}@${r.month}@${monthKeyOf(to)}` : key;
    groups.set(id, { name: groups.has(id) ? r.group : r.name, from: r.month, to });
  }
  return [...groups.values()].map((g) => {
    const month = monthKeyOf(g.to);
    const to = month === g.from ? shortDay(g.to) : monthWord(month);
    return { name: g.name, to, full: month === g.from ? `${g.name} to ${to}` : `${g.name} from ${monthWord(g.from)} to ${to}` };
  });
}

// ---------------------------------------------------------------------------
// "If things go on like this"

/** Your pace, then three faster ones on round figures. */
export function paceChoices(pace: number): number[] {
  if (pace <= 0) return [0, 10000, 20000, 50000];
  const step = pace >= 20000 ? 5000 : pace >= 4000 ? 1000 : 500;
  const out = [pace];
  for (const f of [4 / 3, 1.55, 2]) {
    const n = Math.round((pace * f) / step) * step;
    out.push(n > out[out.length - 1] ? n : out[out.length - 1] + step);
  }
  return out;
}

const MONEY_IN_WORDS: Record<MoneyIn, (name: string) => string> = { planned: () => '', less: () => 'with 10% less coming in', without: (name) => `with no ${name.toLowerCase()}` };

export function whatIfView(input: ForecastInput, moves: Moves, whatIf: WhatIf): { ends: ForecastEnd[]; same: boolean; verdict: Verdict } {
  const ends = run(input, moves, whatIf);
  const same = whatIf.pace === input.pace && whatIf.moneyIn === 'planned';
  const short = ends.filter((e) => e.left < -0.5);
  const low = ends.reduce((a, b) => (b.left < a.left ? b : a));
  const how = MONEY_IN_WORDS[whatIf.moneyIn](shakyIncome(input)?.name ?? 'income');
  const pace = whatIf.pace === input.pace ? (how ? `At your pace and ${how}` : 'At your pace') : `At ${marked(whatIf.pace)} a month${how ? ` and ${how}` : ''}`;

  if (!short.length) {
    const c = input.cushion;
    const against = c > 0 ? `, ${low.left < c - 0.5 ? 'below' : 'above'} your cushion of ${marked(c)}` : '';
    const under = ends.filter((e) => e.lowest < -0.5).sort((a, b) => a.lowest - b.lowest)[0];
    return {
      ends,
      same,
      verdict: {
        good: true,
        title: under ? 'You end every month above zero' : `You stay above zero for ${FORECAST_MONTHS} months`,
        text: `${pace}, the lowest point is ${marked(low.left)} in ${monthWord(low.month)}${against}.`,
        dip: under ? `Within ${monthWord(under.month)} you could be about ${marked(Math.max(1000, Math.round(-under.lowest / 1000) * 1000))} short around ${shortDay(under.lowestDate)}, before more money comes in.` : null,
      },
    };
  }

  const shortWords = short.length > 3 ? `${marked(-short[0].left)} short in ${monthWord(short[0].month)}, and up to ${marked(-low.left)} short after` : listWords(short.map((e) => `${marked(-e.left)} short in ${monthWord(e.month)}`));
  // The least to cut each month that keeps every month end at zero or more.
  const cut = Math.ceil(Math.max(...short.map((e) => -e.left / Math.max(1, ends.findIndex((x) => x.month === e.month)))) / 1000) * 1000;
  const less = cut <= whatIf.pace ? `spending ${marked(cut)} less each month` : '';
  // The latest one-off that is enough on its own to move past the end.
  const last = ends[ends.length - 1].month;
  const after = addMonths(last, 1);
  const original = new Map(input.months.flatMap((m) => m.rows).map((r) => [r.key, r]));
  const one = oneOffsOf(moved([...original.values()], moves).filter((r) => r.month <= last), original)
    .filter((o) => o.canMove)
    .sort((a, b) => b.month.localeCompare(a.month))
    .find((o) => run(input, new Map([...moves, ...moveTo(o.rows, after)]), whatIf).every((e) => e.left >= -0.5));
  const ways = [less, one ? `moving ${one.name} to ${monthWord(after)}` : ''].filter(Boolean).join(', or ');
  const way = ways ? `${ways[0].toUpperCase()}${ways.slice(1)}${less && one ? ',' : ''} keeps you above zero.` : 'No single change is enough: spend less and move a payment together.';
  return {
    ends,
    same,
    verdict: { good: false, title: `You run out of money in ${monthWord(short[0].month, true)}`, text: `${pace} you are ${shortWords}. ${way}`, dip: null },
  };
}

export const onNoDay = (m: ForecastMonthView) => m.rows.filter((r) => !r.date);
export const onDayOf = (m: ForecastMonthView, date: Date) => m.rows.filter((r) => r.date?.toDateString() === date.toDateString());
