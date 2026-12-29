// Investments (design page Investments): what each one has brought back,
// what comes next, the figures over the list, and what the forms say before
// saving. An investment's money is its transactions, so every figure here
// is worked out from them. Pure, tested in test/moneyInvestments.test.ts.

import { dayOfReturn, returnsInMonth, type ReturnDay, type ReturnEvery } from '@/src/core/shared/budget/investmentReturns';
import { isDebtKey } from '@/src/core/shared/budget/funding';
import type { FieldDef, ListQuery } from '@/src/core/shared/listQuery/engine';
import type { InvestmentPart } from '@/src/core/shared/firestore/types';
import { dayKeyOf } from './basketForm';
import type { EntryInvestment } from './entry';
import type { PaymentCover, PaymentPeriod, PutPlan } from './investmentDays';
import { amount, marked, monthName, shortDay } from './format';

export { dayOfReturn };
export type { InvestmentPart };
export type Every = ReturnEvery;

export interface InvestmentPlan {
  mode: 'fixed' | 'percent';
  /** An amount, or a percentage of what is put in. */
  value: number;
  every: Every;
  first: Date;
  /** Returns expected before this day are not tracked. */
  from: Date;
  walletId: string | null;
}

/** What an entry says of the income that paid for it, as stored (incomeLedger.ts reads it the same way). */
export interface PaidFrom {
  item: { bucketId: string; itemId: string } | null;
  /** Undefined: whatever its item is planned from. Null: not from an income. */
  incomeId: string | null | undefined;
  /** Somebody said "not from an income" here. */
  said: boolean;
}

/** One transaction of an investment. */
export interface InvestmentEntry {
  id: string;
  part: InvestmentPart;
  amount: number;
  date: Date;
  walletId: string;
  note: string;
  /** The expected day a return answers (yyyy-MM-dd); null for an extra one. */
  due: string | null;
  /** An income of its own already counts it in its month. */
  elsewhere?: boolean;
  /** Money put in: the basket item it was planned as, and the income it was said to be paid from (see PaidFrom). */
  paid?: PaidFrom;
}

/** A past return with no transaction: its money was in the wallets already, so it names no wallet. */
export const isSettled = (e: InvestmentEntry) => e.walletId === '';

/** One stored investment with its entries, in the currency amounts are shown in. */
export interface InvestmentSource {
  id: string;
  name: string;
  runBy: string;
  notes: string;
  startDate: Date;
  endDate: Date | null;
  capitalBackOn: Date | null;
  opening: { putIn: number; returned: number; walletId: string | null } | null;
  plan: InvestmentPlan | null;
  missed: string[];
  closed: { way: CloseInvestmentWay; date: Date } | null;
  /** The investment basket's item its money is planned as. */
  basketItem?: { bucketId: string; itemId: string } | null;
  /** The currency it is kept in; amounts here are already in the one shown. */
  currency?: string;
  /** Money put in on a schedule (Payments over time). */
  putPlan?: PutPlan | null;
  /** Stretches paid before Dredda or missed. */
  periods?: PaymentPeriod[];
  /** One payment for several due days. */
  covers?: PaymentCover[];
  entries: InvestmentEntry[];
}

export interface ExpectedReturn {
  /** yyyy-MM-dd; "capital" is the money itself coming back. */
  key: string;
  date: Date;
  amount: number;
  walletId: string | null;
  overdue: boolean;
  capital: boolean;
}

export interface InvestmentView {
  id: string;
  name: string;
  runBy: string;
  open: boolean;
  putIn: number;
  returned: number;
  left: number;
  percent: number;
  /** Above what was put in; below it only once closed (a loss). */
  profit: number;
  /** Overdue first, then the next ones. */
  due: ExpectedReturn[];
  next: ExpectedReturn | null;
  overdue: ExpectedReturn[];
  onTime: { good: number; of: number };
  /** Expected in this month, what already came in it included. */
  thisMonth: number;
  /** The expected return that reaches what was put in. */
  payback: { date: Date; returns: number } | null;
  source: InvestmentSource;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const fullDay = (d: Date) => `${shortDay(d)} ${d.getFullYear()}`;
const later = (a: Date | null, b: Date | null) => (a && b ? (a < b ? a : b) : (a ?? b));

export const EVERY_OPTIONS: { value: Every; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'weekday', label: 'Weekday, Mon to Fri' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

// ---- Expected days ----

/** How many steps to look through: enough for a daily return over 30 years. */
const MOST = 11000;

const planAmount = (p: InvestmentPlan, putIn: number) => (p.mode === 'fixed' ? p.value : r2((putIn * p.value) / 100));

const isIn = (e: InvestmentEntry) => e.part === 'put_in' || e.part === 'reinvested';
const total = (list: InvestmentEntry[]) => r2(list.reduce((s, e) => s + e.amount, 0));

export function investmentView(s: InvestmentSource, now: Date): InvestmentView {
  const today = startOf(now);
  const putIns = s.entries.filter(isIn);
  const putIn = r2((s.opening?.putIn ?? 0) + total(putIns));
  const returned = r2((s.opening?.returned ?? 0) + total(s.entries.filter((e) => !isIn(e))));
  const open = !s.closed;
  const left = open ? r2(Math.max(0, putIn - returned)) : 0;
  const share = putIn > 0 ? Math.round((returned / putIn) * 100) : 0;
  const percent = Math.min(left > 0.5 ? 99 : 100, share);

  const answered = new Set(s.entries.flatMap((e) => (e.part === 'return' && e.due ? [e.due] : [])));
  const missed = new Set(s.missed);
  const stretches = (s.periods ?? []).filter((x) => x.side === 'return');
  const returnIds = new Set(s.entries.filter((e) => e.part === 'return').map((e) => e.id));
  const covered = new Set((s.covers ?? []).filter((c) => returnIds.has(c.entryId)).flatMap((c) => c.days));
  const marked = (key: string) => covered.has(key) || stretches.some((x) => x.from <= key && key <= x.to);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const due: ExpectedReturn[] = [];
  let upcoming = 0;
  let thisMonth = 0;
  let payback: InvestmentView['payback'] = null;
  const p = open ? s.plan : null;

  if (p) {
    const until = later(s.endDate, s.capitalBackOn);
    const from = startOf(p.from);
    let toGo = left;
    let coming = 0;
    for (let n = 0; n < MOST; n++) {
      const date = dayOfReturn(p.first, p.every, n);
      if (until && date > until) break;
      if (date < from) continue;
      const key = dayKeyOf(date);
      // A stretch marked on Payments over time (paid before Dredda, or missed) is not owed,
      // so this and that page always agree on what is owed.
      if (marked(key)) continue;
      // A percentage is of what was put in by that day.
      const base = date < today ? r2((s.opening?.putIn ?? 0) + total(putIns.filter((e) => startOf(e.date) <= date))) : putIn;
      const value = planAmount(p, base);
      const here = !missed.has(key);
      if (here && date >= monthStart && date < monthEnd) thisMonth += value;
      if (here && !answered.has(key) && value > 0.5) {
        // Every late one is owed; the ones ahead go on for ever, so only some are listed.
        if (date < today || upcoming < 60) due.push({ key, date, amount: value, walletId: p.walletId, overdue: date < today, capital: false });
        if (date >= today) upcoming += 1;
        if (!payback && left > 0.5) {
          toGo -= value;
          coming += 1;
          if (toGo <= 0.5) payback = { date, returns: coming };
        }
      }
      if (date >= monthEnd && upcoming >= 60 && (payback || left <= 0.5)) break;
    }
  }
  if (open && s.capitalBackOn) {
    due.push({ key: 'capital', date: s.capitalBackOn, amount: putIn, walletId: p?.walletId ?? s.opening?.walletId ?? putIns[0]?.walletId ?? null, overdue: s.capitalBackOn < today, capital: true });
    if (s.capitalBackOn >= monthStart && s.capitalBackOn < monthEnd) thisMonth += putIn;
  }
  due.sort((a, b) => a.date.getTime() - b.date.getTime());

  const overdue = due.filter((e) => e.overdue);
  const good = s.entries.filter((e) => e.part === 'return' && !isSettled(e) && e.due && dayKeyOf(e.date) <= e.due).length;
  // Nobody recorded the day a settled one came, so it is neither on time nor late.
  const settled = new Set(s.entries.flatMap((e) => (isSettled(e) && e.due ? [e.due] : [])));
  const past = answered.size - settled.size + s.missed.filter((k) => !answered.has(k)).length + overdue.filter((e) => !e.capital).length;
  return {
    id: s.id,
    name: s.name,
    runBy: s.runBy,
    open,
    putIn,
    returned,
    left,
    percent,
    profit: open ? r2(Math.max(0, returned - putIn)) : r2(returned - putIn),
    due,
    next: due[0] ?? null,
    overdue,
    onTime: { good: Math.min(good, past), of: past },
    thisMonth: r2(thisMonth),
    payback,
    source: s,
  };
}

/** Every return an investment should bring in a month, paid or not. */
export const returnsIn = (s: InvestmentSource, month: string): ReturnDay[] =>
  s.closed ? [] : returnsInMonth(s.plan, month, { putIns: s.entries.filter(isIn), opening: s.opening?.putIn ?? 0, until: later(s.endDate, s.capitalBackOn), missed: [...s.missed, ...s.entries.flatMap((e) => (e.due && (isSettled(e) || e.elsewhere) ? [e.due] : []))] });

// ---- The list ----

const EACH: Record<Every, string> = { day: 'every day', weekday: 'every weekday', week: 'every week', month: 'every month', year: 'every year' };
const PER: Record<Every, string> = { day: 'a day', weekday: 'a weekday', week: 'a week', month: 'a month', year: 'a year' };
const percentOf = (n: number) => `${String(r2(n))}%`;

/** "Joseph, every week", "BEAC, 6% a year". */
export function rowLine(v: InvestmentView): string {
  const p = v.source.plan;
  const how = !p ? 'no returns planned' : p.mode === 'percent' ? `${percentOf(p.value)} ${PER[p.every]}` : EACH[p.every];
  return v.runBy ? `${v.runBy}, ${how}` : how.charAt(0).toUpperCase() + how.slice(1);
}

/** A row's next return: "12 000 overdue", "Next 25 000, Fri 1 Jan"; the wide table splits it in two. */
export function returnWords(v: InvestmentView): { short: string; amount: string; when: string; overdue: boolean } {
  if (v.source.closed) {
    const line = `Closed ${shortDay(v.source.closed.date)}`;
    return { short: line, amount: 'Closed', when: line, overdue: false };
  }
  if (!v.next) return { short: 'No return expected', amount: 'Not set', when: 'No return expected', overdue: false };
  const day = shortDay(v.next.date);
  const n = marked(v.next.amount);
  if (v.next.overdue) return { short: `${n} overdue`, amount: n, when: `Overdue since ${day}`, overdue: true };
  const first = v.returned < 0.5;
  return { short: `${first ? 'First' : 'Next'} ${n}, ${day}`, amount: n, when: first ? `First, ${day}` : `Expected ${day}`, overdue: false };
}

export interface InvestmentsSummary {
  figure: number;
  line: string;
  rows: { label: string; value: number }[];
  percent: number;
  profit: { label: string; value: number; sub: string; href: string | null };
}

export function investmentsSummary(views: InvestmentView[], now: Date): InvestmentsSummary {
  const open = views.filter((v) => v.open);
  const sum = (list: InvestmentView[], of: (v: InvestmentView) => number) => r2(list.reduce((s, v) => s + of(v), 0));
  const putIn = sum(open, (v) => v.putIn);
  const returned = sum(open, (v) => v.returned);
  const won = views.filter((v) => Math.abs(v.profit) > 0.5);
  const profit = sum(won, (v) => v.profit);
  const one = won.length === 1 ? won[0] : null;
  return {
    figure: sum(open, (v) => v.left),
    line: `Of ${marked(putIn)} put in`,
    rows: [
      { label: 'Returns so far', value: returned },
      { label: `Expected in ${monthName(now)}`, value: sum(open, (v) => v.thisMonth) },
    ],
    percent: putIn > 0 ? Math.min(100, Math.round((returned / putIn) * 100)) : 0,
    profit: {
      label: profit < -0.5 ? 'Lost so far' : 'Profit so far',
      value: Math.abs(profit),
      sub: one ? `${one.name}${one.open ? '' : ', closed'}` : won.length ? `Across ${count(won.length, 'investment')}` : 'None yet',
      href: one ? `/investments/${encodeURIComponent(one.id)}` : null,
    },
  };
}

/** "3 open investments", "1 closed investment", "1 of 4 investments". */
export function investmentsCount(shown: InvestmentView[], all: InvestmentView[], query: ListQuery): string {
  const open = all.filter((v) => v.open).length;
  if (query.filters.length === 0 && !query.search.trim()) return open === 0 ? 'No open investments' : count(open, 'open investment');
  const only = query.filters.length === 1 && !query.search.trim() ? query.filters[0] : null;
  const value = only?.op === 'any_of' && Array.isArray(only.value) && only.value.length === 1 ? String(only.value[0]) : null;
  if (only?.field === 'state' && value) return count(shown.length, `${value} investment`);
  return `${shown.length} of ${count(all.length, 'investment')}`;
}

export const INVESTMENTS_LIST_ID = 'investments-list';
export const INVESTMENTS_DEFAULTS: ListQuery = { filters: [], advanced: null, sorts: [{ id: 'next', field: 'next', dir: 'asc' }], search: '' };

/** Every wallet it has used: where the money came from and where returns go. */
export const walletsOf = (s: InvestmentSource): string[] => [...new Set([s.opening?.walletId, s.plan?.walletId, ...s.entries.map((e) => e.walletId)].filter((x): x is string => Boolean(x)))];

export function investmentFields(views: InvestmentView[], walletName: (id: string | null) => string): FieldDef<InvestmentView>[] {
  const people = [...new Set(views.map((v) => v.runBy).filter(Boolean))].sort();
  const wallets = [...new Set(views.flatMap((v) => walletsOf(v.source)))];
  return [
    { id: 'next', label: 'Next return', type: 'date', get: (v) => v.next?.date ?? null, directions: { asc: 'Soonest first', desc: 'Latest first' } },
    { id: 'who', label: 'Run by', type: 'select', get: (v) => v.runBy || null, options: people.map((p) => ({ value: p, label: p })) },
    { id: 'wallet', label: 'Wallet', type: 'select', get: (v) => walletsOf(v.source), options: wallets.map((w) => ({ value: w, label: walletName(w) })) },
    { id: 'every', label: 'How often it pays', type: 'select', get: (v) => v.source.plan?.every ?? 'none', options: [...EVERY_OPTIONS.map((o) => ({ value: o.value as string, label: o.value === 'weekday' ? 'Every weekday' : `Every ${o.label.toLowerCase()}` })), { value: 'none', label: 'No returns planned' }] },
    { id: 'state', label: 'Open or closed', type: 'select', get: (v) => (v.open ? 'open' : 'closed'), options: [{ value: 'open', label: 'Open' }, { value: 'closed', label: 'Closed' }] },
    { id: 'left', label: 'Still to recover', type: 'currency', get: (v) => v.left },
    { id: 'name', label: 'Name', type: 'text', get: (v) => v.name, searchable: true },
  ];
}

/** Closed investments stay out of the list until a filter asks about them. */
export const listableInvestments = (views: InvestmentView[], query: ListQuery) => (query.filters.some((f) => f.field === 'state') ? views : views.filter((v) => v.open));

// ---- One investment ----

const ORDINAL = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
};

/** "On Mondays", "On the 1st", "On 15 January", "Every day". */
export function onDays(p: Pick<InvestmentPlan, 'every' | 'first'>): string {
  if (p.every === 'day') return 'Every day';
  if (p.every === 'weekday') return 'Every weekday, Monday to Friday';
  if (p.every === 'week') return `On ${p.first.toLocaleString('en-GB', { weekday: 'long' })}s`;
  if (p.every === 'month') return `On the ${ORDINAL(p.first.getDate())}`;
  return `On ${p.first.getDate()} ${monthName(p.first)}`;
}

/** The Returns section: "25 000 a month, fixed", "On the 1st, into Everyday. All 6 came on time." */
export function returnLines(v: InvestmentView, walletName: (id: string | null) => string): { title: string; line: string } {
  const p = v.source.plan;
  if (!p) return { title: 'No returns planned', line: 'Say what it should pay and how often, so you see when one is late.' };
  const title = p.mode === 'fixed' ? `${marked(p.value)} ${PER[p.every]}, fixed` : `${percentOf(p.value)} ${PER[p.every]}, ${marked(planAmount(p, v.putIn))}`;
  const { good, of } = v.onTime;
  const kept = of === 0 ? '' : of === 1 ? (good ? ' The first came on time.' : ' The first did not come on time.') : good === of ? ` All ${of} came on time.` : ` ${good} of ${of} on time.`;
  return { title, line: `${onDays(p)}${p.walletId ? `, into ${walletName(p.walletId)}` : ''}.${kept}` };
}

/** The Payback section: "About August 2027", "200 000 to go. Every return after that is profit." */
export function paybackLines(v: InvestmentView): { title: string; line: string } {
  const s = v.source;
  if (v.left <= 0.5 && v.putIn > 0) return { title: 'Paid back', line: v.profit > 0.5 ? `Every return is profit now, ${marked(v.profit)} so far.` : 'Every return from here is profit.' };
  if (s.capitalBackOn && (!v.payback || v.payback.date > s.capitalBackOn)) return { title: fullDay(s.capitalBackOn), line: `The ${marked(v.putIn)} comes back that day. Returns on top are profit.` };
  if (v.payback) return { title: `About ${monthName(v.payback.date)} ${v.payback.date.getFullYear()}`, line: `${marked(v.left)} to go. Every return after that is profit.` };
  if (s.plan) return { title: 'Not by the end date', line: `The returns planned do not cover the ${marked(v.left)} to go.` };
  return { title: 'Not known yet', line: `${marked(v.left)} to go. Plan the returns to see when it pays back.` };
}

export function investmentFacts(v: InvestmentView, walletName: (id: string | null) => string): { label: string; value: string }[] {
  const s = v.source;
  const from = s.opening ? s.opening.walletId : (firstPutIn(s)?.walletId ?? null);
  return [
    { label: 'Run by', value: s.runBy || 'Not said' },
    { label: 'Started on', value: fullDay(s.startDate) },
    ...(s.endDate ? [{ label: 'Ends on', value: fullDay(s.endDate) }] : []),
    ...(s.capitalBackOn ? [{ label: 'Money back on', value: fullDay(s.capitalBackOn) }] : []),
    { label: 'Came from', value: from ? walletName(from) : 'No wallet' },
    ...(s.plan?.walletId ? [{ label: 'Returns go to', value: walletName(s.plan.walletId) }] : []),
    ...(s.notes ? [{ label: 'Notes', value: s.notes }] : []),
  ];
}

/** Oldest first: by day, then as they were recorded. */
const inOrder = (list: InvestmentEntry[]) => [...list].sort((a, b) => a.date.getTime() - b.date.getTime());

/** The money it began with, when a transaction holds it. */
export const firstPutIn = (s: InvestmentSource): InvestmentEntry | null => inOrder(s.entries).find((e) => e.part === 'put_in') ?? null;

export interface HistoryRow {
  entry: InvestmentEntry | null;
  /** A day that was not paid; tapping it brings it back. */
  missed: string | null;
  date: Date;
  title: string;
  note: string;
  wallet: string;
  amount: string;
  /** Returns so far, after it. */
  soFar: number;
}

export const ENTRY_TITLE_OF: Record<InvestmentPart, string> = { put_in: 'Put in', reinvested: 'Reinvested', return: 'Return', closing: 'Came back' };

/** Everything after the first money in, newest first. */
export function historyRows(v: InvestmentView, walletName: (id: string | null) => string): HistoryRow[] {
  const s = v.source;
  const start = s.opening ? null : firstPutIn(s);
  let soFar = s.opening?.returned ?? 0;
  const all = [
    ...s.entries.filter((e) => e !== start && e.amount > 0.004).map((e) => ({ date: e.date, e, missed: null as string | null })),
    ...s.missed.map((key) => ({ date: new Date(`${key}T00:00`), e: null, missed: key })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
  return all
    .map(({ date, e, missed }): HistoryRow => {
      if (!e) return { entry: null, missed, date, title: 'Return missed', note: shortDay(date).slice(4), wallet: '', amount: '0', soFar };
      const back = !isIn(e);
      if (back) soFar = r2(soFar + e.amount);
      if (isSettled(e)) return { entry: e, missed: null, date, title: ENTRY_TITLE_OF[e.part], note: `${shortDay(date).slice(4)}, already in your wallets`, wallet: '', amount: `+${marked(e.amount)}`, soFar };
      const wallet = walletName(e.walletId);
      return { entry: e, missed: null, date, title: ENTRY_TITLE_OF[e.part], note: `${shortDay(date).slice(4)}, ${back ? 'into' : 'from'} ${wallet}`, wallet, amount: `${back ? '+' : ''}${marked(e.amount)}`, soFar };
    })
    .reverse();
}

/** The first line of its story: "Put in", "1 Jun 2026, from Everyday". */
export function startLine(v: InvestmentView, walletName: (id: string | null) => string): { note: string; amount: string } {
  const s = v.source;
  const first = s.opening ?? firstPutIn(s);
  const day = `${fullDay(s.startDate).slice(4)}`;
  const value = s.opening ? s.opening.putIn : (firstPutIn(s)?.amount ?? 0);
  return { note: `${day}${first?.walletId ? `, from ${walletName(first.walletId)}` : ''}${s.opening ? ', before Dredda' : ''}`, amount: marked(value) };
}

/** The incomes one entry was paid from: what it says itself, or what its item is planned from (`plan`). */
export function incomesOfEntry(p: PaidFrom | undefined, plan: string[]): string[] {
  if (!p) return [];
  if (p.incomeId) return [p.incomeId];
  if (!p.item) return [];
  // A payment of something planned from a loan never names the loan: its part counts all the same.
  return p.incomeId === null ? (p.said ? [] : plan.filter(isDebtKey)) : plan;
}

/** Money put in from the same incomes. */
export interface MoneyFrom {
  /** Empty: not from an income. */
  incomes: { id: string; name: string }[];
  amount: number;
  entries: InvestmentEntry[];
}

/** Where the money put in came from, the biggest first. */
export function moneyFrom(s: InvestmentSource, planOf: (item: { bucketId: string; itemId: string }, date: Date) => string[], nameOf: (id: string) => string): MoneyFrom[] {
  const groups = new Map<string, MoneyFrom>();
  for (const e of s.entries) {
    if (e.part !== 'put_in') continue;
    const ids = [...new Set(incomesOfEntry(e.paid, e.paid?.item ? planOf(e.paid.item, e.date) : []))];
    const key = [...ids].sort().join('|');
    const g = groups.get(key) ?? { incomes: ids.map((id) => ({ id, name: nameOf(id) })), amount: 0, entries: [] };
    g.amount = r2(g.amount + e.amount);
    g.entries.push(e);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

// ---- What a form says before saving ----

/** The longest a return can wait for the next one, in days. */
const PERIOD: Record<Every, number> = { day: 1, weekday: 3, week: 7, month: 31, year: 366 };
const daysApart = (a: Date, b: Date) => Math.abs(Math.round((startOf(a).getTime() - startOf(b).getTime()) / 86_400_000));

/**
 * Which expected return money that came in on `day` (yyyy-MM-dd) answers. A
 * return is due on its own day (James, 29 December 2026): the one due that
 * day, else the last one due before it when it is still open (a Monday return
 * paid on Tuesday), else the closest one still open within one period. An old
 * unpaid day is never filled by a later return; it is recorded from that day.
 */
export function answers(v: InvestmentView, day: string): ExpectedReturn | null {
  const { source: s } = v;
  const p = v.open ? s.plan : null;
  if (!p) return null;
  const on = new Date(`${day}T00:00`);
  const until = later(s.endDate, s.capitalBackOn);
  let own: Date | null = null;
  let before: Date | null = null;
  for (let n = 0; n < MOST; n++) {
    const date = dayOfReturn(p.first, p.every, n);
    if (date > on || (until && date > until)) break;
    if (dayKeyOf(date) === day) own = date;
    else before = date;
  }
  const waiting = v.due.filter((e) => !e.capital);
  if (own) {
    const open = waiting.find((e) => e.key === day);
    if (open) return open;
    // Marked as missed, or from before returns were tracked, and the money came after all: still that day's return.
    const paid = s.entries.some((e) => e.part === 'return' && (e.due === day || s.covers?.some((c) => c.entryId === e.id && c.days.includes(day))));
    if (!paid) {
      const base = r2((s.opening?.putIn ?? 0) + total(s.entries.filter((e) => isIn(e) && startOf(e.date) <= own)));
      return { key: day, date: own, amount: planAmount(p, base), walletId: p.walletId, overdue: false, capital: false };
    }
  }
  const last = before && waiting.find((e) => e.key === dayKeyOf(before));
  if (last) return last;
  return waiting.filter((e) => daysApart(e.date, on) <= PERIOD[p.every]).sort((a, b) => daysApart(a.date, on) - daysApart(b.date, on))[0] ?? null;
}

/** After a return of `n`. */
export function returnPreview(v: InvestmentView, n: number): { returned: number; percent: number; left: number } {
  const returned = r2(v.returned + n);
  const left = r2(Math.max(0, v.putIn - returned));
  return { returned, left, percent: v.putIn > 0 ? Math.min(left > 0.5 ? 99 : 100, Math.round((returned / v.putIn) * 100)) : 0 };
}

/** After putting `n` more in. */
export function putInPreview(v: InvestmentView, n: number): { putIn: number; left: number } {
  const putIn = r2(v.putIn + n);
  return { putIn, left: r2(Math.max(0, putIn - v.returned)) };
}

/** How many payouts a month usually has. */
export const A_MONTH: Record<Every, number> = { day: 365 / 12, weekday: (365 / 12) * (5 / 7), week: 52 / 12, month: 1, year: 1 / 12 };
const thirdOf = (d: Date) => (d.getDate() <= 10 ? 'early' : d.getDate() <= 20 ? 'mid' : 'late');

/** What a plan comes to, under the form: "About 52 000 a month. At this pace the 450 000 comes back in about 38 weeks, by late May 2027." */
export function planWords(draft: { putIn: number; returned: number; plan: Omit<InvestmentPlan, 'from' | 'walletId'>; endDate: Date | null; capitalBackOn: Date | null }): string {
  const { putIn, returned, plan: p } = draft;
  const each = planAmount({ ...p, from: p.first, walletId: null }, putIn);
  if (!(each > 0) || !(putIn > 0)) return '';
  const is = p.mode === 'percent' ? `${percentOf(p.value)} of ${amount(putIn)} is ${amount(each)} ${PER[p.every]}.` : '';
  const steps = (until: Date) => {
    let n = 0;
    while (n < MOST && dayOfReturn(p.first, p.every, n) <= until) n++;
    return n;
  };
  if (draft.capitalBackOn) {
    const until = later(draft.endDate, draft.capitalBackOn)!;
    return `${is || `${amount(each)} ${PER[p.every]}.`} By ${fullDay(draft.capitalBackOn)} you get the ${amount(putIn)} back, plus ${amount(each * steps(until))} in returns.`;
  }
  const monthly = is || (p.every === 'month' ? `${amount(each)} a month.` : `About ${amount(each * A_MONTH[p.every])} a month.`);
  const left = Math.max(0, putIn - returned);
  if (left < 0.5) return `${monthly} It has already paid back what you put in.`;
  const needed = Math.ceil((left - 0.5) / each);
  if (draft.endDate && steps(draft.endDate) < needed) return `${monthly} By ${fullDay(draft.endDate)} that is ${amount(each * steps(draft.endDate))}, less than the ${amount(left)} to recover.`;
  const last = dayOfReturn(p.first, p.every, needed - 1);
  return `${monthly} At this pace the ${amount(left)} comes back in about ${count(needed, p.every)}, by ${thirdOf(last)} ${monthName(last)} ${last.getFullYear()}.`;
}

/** The day a plan would usually start: one step after the investment does, or after today when it was already running. */
export const firstReturnAfter = (start: Date, every: Every) =>
  every === 'weekday' ? dayOfReturn(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1), every, 0) : dayOfReturn(startOf(start), every, 1);

/** From which day returns are expected. A changed rhythm starts afresh, so days of the old one are not asked for. */
export function trackedFrom(before: InvestmentPlan | null, next: { every: Every; first: Date }, start: { date: Date; already: boolean }, now: Date): Date {
  if (before && before.every === next.every && dayKeyOf(before.first) === dayKeyOf(next.first)) return before.from;
  // Only the start moved (James, 25 December 2026): returns are counted from the new first one,
  // earlier days included; Payments over time can then mark them as paid before Dredda or missed.
  if (before && before.every === next.every && !start.already) return startOf(next.first);
  if (before || start.already) return next.first > startOf(now) ? next.first : startOf(now);
  return startOf(start.date);
}

// ---- Closing and deleting ----

export type CloseInvestmentWay = 'out' | 'sold' | 'failed';

export const CLOSE_INVESTMENT_WAYS: { value: CloseInvestmentWay; title: string; note: string }[] = [
  { value: 'out', title: 'I took my money out', note: 'You enter what came back' },
  { value: 'sold', title: 'I sold my share', note: 'You enter the price you got' },
  { value: 'failed', title: 'It failed', note: 'What did not come back is a loss' },
];

/** How closing it now would end: "That is a profit of 15 000 in all." */
export function closeWords(v: InvestmentView, back: number): string {
  const result = r2(v.returned + back - v.putIn);
  const parts = `${amount(v.putIn)} put in, ${amount(v.returned + back)} back in all.`;
  if (Math.abs(result) < 0.5) return `${parts} You got back exactly what you put in.`;
  return result > 0 ? `${parts} That is a profit of ${amount(result)}.` : `${parts} That is a loss of ${amount(-result)}.`;
}

/** What deleting leaves behind. */
export function deleteWords(s: InvestmentSource): string {
  const of = (part: InvestmentPart) => s.entries.filter((e) => e.part === part);
  const returns = of('return').length;
  const again = total(of('reinvested'));
  const first = total(of('put_in'));
  const back = total(of('closing'));
  const bits = [returns ? (returns === 1 ? 'return' : `${returns} returns`) : '', again ? `${amount(again)} reinvested` : '', first && !returns && !again ? `${amount(first)} put in` : '', back ? `${amount(back)} that came back` : ''].filter(Boolean);
  if (!bits.length) return 'Only the investment and its plan are removed. Your balances do not change.';
  const listed = bits.length > 1 ? `${bits.slice(0, -1).join(', the ')} and the ${bits[bits.length - 1]}` : bits[0];
  const one = bits.length === 1 && !(returns > 1);
  return `The ${listed} ${one ? 'stays' : 'stay'} in your transactions. Only the investment and its plan are removed.`;
}

// ---- New entry ----

/** Open investments, each with the return that money on a day would answer. */
export function investmentChoices(list: InvestmentSource[], now: Date): EntryInvestment[] {
  return list
    .filter((i) => !i.closed)
    .map((i) => {
      const view = investmentView(i, now);
      return { id: i.id, name: i.name, dueOn: (day) => answers(view, day), walletId: i.plan?.walletId ?? null };
    });
}
