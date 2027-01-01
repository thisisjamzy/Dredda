// When each line is due, what was planned and what has been paid. Every
// screen that shows a due day reads it from here. Pure.
//
// A period is what an entry pays: the month, for lines that repeat monthly
// or less often, and the day it was first due for anything more often. It
// keeps its name when the due day is moved.

import { amountForItem, type Book } from './book';
import { addDays, addMonths, dayIn, dayOfMonth, daysBetween, lastDay, monthOf, weekdayOf } from './days';
import { round } from './make';
import type { Basket, Change, Day, Entry, Every, Item, Month, PaidBy, Period, Repeat } from './types';

export type DueState = 'planned' | 'skipped' | 'closed' | 'missed' | 'before_dredda';

export interface Due {
  /** null on a one-time line. */
  period: Period | null;
  /** null on a one-time line with no day. */
  due: Day | null;
  plan: number;
  paid: number;
  state: DueState;
  paidBy: PaidBy[];
}

export interface Dues {
  dues: Due[];
  /** Payments whose period matches no due day, to check. They still count for the line. */
  unmatched: { entryId: string; period: Period | null; amount: number }[];
}

const MONTHS: Partial<Record<Every, number>> = { month: 1, quarter: 3, year: 12 };
export const byMonth = (every: Every): boolean => every in MONTHS;

export const scheduleOf = (item: Item, basket: Basket | null | undefined): Repeat[] => item.repeat ?? basket?.repeat ?? [];

/** The value in force on a day: the last one that started on or before it, or the first. */
export function inForce<T extends { from: Day }>(list: T[], day: Day): T | null {
  let hit: T | null = list[0] ?? null;
  for (const x of list) if (x.from <= day) hit = x;
  return hit;
}

/** The days one schedule falls on, up to `until`. */
function daysOf(r: Repeat, until: Day): Day[] {
  const out: Day[] = [];
  const step = MONTHS[r.every];
  if (step) {
    // The first month counts even when its day is before the start: a change made on the 15th to the 5th.
    for (let m = monthOf(r.from); ; m = addMonths(m, step)) {
      const d = dayIn(m, r.days[0] ?? dayOfMonth(r.from));
      if (d > until) return out;
      out.push(d);
    }
  }
  if (r.every === 'twice_a_month') {
    for (let m = monthOf(r.from); `${m}-01` <= until; m = addMonths(m, 1)) {
      for (const n of [...r.days].sort((a, b) => a - b)) {
        const d = dayIn(m, n);
        if (d >= r.from && d <= until && !out.includes(d)) out.push(d);
      }
    }
    return out;
  }
  const gap = r.every === 'week' ? 7 : r.every === 'two_weeks' ? 14 : 1;
  for (let d = r.from; d <= until; d = addDays(d, gap)) if (r.every !== 'weekday' || weekdayOf(d) <= 5) out.push(d);
  return out;
}

const earliest = (...days: (Day | null | undefined)[]): Day => days.filter((d): d is Day => Boolean(d)).sort()[0];

/** Every period a repeating line falls in, with the day it was first due. */
function periodsOf(repeat: Repeat[], endsOn: Day | null, until: Day): { period: Period; due: Day; every: Every }[] {
  const out: { period: Period; due: Day; every: Every }[] = [];
  const had = new Set<Period>();
  repeat.forEach((r, n) => {
    const next = repeat[n + 1];
    for (const due of daysOf(r, earliest(until, r.until, endsOn, next ? addDays(next.from, -1) : null))) {
      const period = byMonth(r.every) ? monthOf(due) : due;
      if (had.has(period) || (n === 0 && due < r.from)) continue;
      had.add(period);
      out.push({ period, due, every: r.every });
    }
  });
  return out;
}

const covers = (c: Change, period: Period): boolean => {
  // A change to a whole basket names months; its lines may be due by day.
  const p = c.from.length === 7 ? period.slice(0, 7) : period;
  return c.from <= p && p <= c.to;
};

const NOT_PAYMENTS = new Set<Entry['reason']>(['already_owed', 'before_dredda', 'kept_by_lender', 'written_off', 'pay_myself_back', 'let_go']);

/** The entries that pay or answer a line, with the periods each names and what it is worth. */
export function paymentsOf(book: Book, item: Item): { entry: Entry; periods: Period[]; amount: number }[] {
  const incoming = item.direction === 'in';
  const list = (incoming ? book.entriesFrom : book.entriesFor).get(item.id) ?? [];
  return list
    // A return from before Dredda that names its day does pay that day.
    .filter((e) => (!NOT_PAYMENTS.has(e.reason) || (e.reason === 'before_dredda' && (incoming ? e.sourcePeriods : e.forPeriods).length > 0)) && (!incoming || e.type === 'in' || e.type === 'off_book'))
    .map((entry) => ({ entry, periods: incoming ? entry.sourcePeriods : entry.forPeriods, amount: amountForItem(book, entry, item, incoming ? 'source' : 'for') * (entry.refund ? -1 : 1) }));
}

/** Every due day of a line up to `until`, with what was planned and paid. */
export function duesOf(book: Book, item: Item, until: Day): Dues {
  const basket = book.basket.get(item.basketId) ?? null;
  const repeat = scheduleOf(item, basket);
  const own = book.changesOf.get(item.id) ?? [];
  const changes = [...(book.changesOf.get(item.basketId) ?? []), ...own];
  const moves = book.changes.filter((c) => c.status === 'active' && c.kind === 'plan_moved' && (c.itemId === item.id || c.toItemId === item.id));
  const amountOn = (d: Day) => inForce(item.amounts, d)?.amount ?? 0;
  const planned = (period: Period, due: Day | null, plan: number): Due => {
    const o: Due = { period, due, plan, paid: 0, state: 'planned', paidBy: inForce(item.paidBy, due ?? '9999-12-31')?.by ?? [] };
    for (const c of changes) {
      if (c.kind === 'plan_moved' || c.kind === 'overspend_explained' || !covers(c, period)) continue;
      if (c.kind === 'changed') {
        if (c.due) o.due = c.due;
        if (c.amount != null) o.plan = c.amount;
        if (c.paidBy) o.paidBy = c.paidBy;
      } else o.state = c.kind;
    }
    for (const c of moves) {
      if (c.itemId === item.id && covers({ ...c, to: c.from }, period)) o.plan = round(o.plan - (c.amount ?? 0));
      if (c.toItemId === item.id && (c.toPeriod ?? c.from) === period) o.plan = round(o.plan + (c.amount ?? 0));
    }
    return o;
  };
  const pays = paymentsOf(book, item);

  if (!repeat.length) {
    // One time: every entry linked to it counts, whenever it was made.
    const due = item.dueDate;
    const one = planned(due ? monthOf(due) : '', due, item.amounts.at(-1)?.amount ?? 0);
    return { dues: [{ ...one, period: null, paid: round(pays.reduce((n, p) => n + p.amount, 0)) }], unmatched: [] };
  }

  const dues = periodsOf(repeat, basket?.endsOn ?? null, until).map((p) => planned(p.period, p.due, amountOn(p.due)));
  // Planned for just one month in a month it has no day of its own.
  for (const c of own) {
    if (c.kind !== 'changed' || c.amount == null || !c.due || c.due > until || c.from !== c.to || dues.some((d) => d.period === c.from)) continue;
    dues.push(planned(c.from, c.due, c.amount));
  }
  dues.sort((a, b) => (a.period! < b.period! ? -1 : 1));
  const at = new Map(dues.map((d) => [d.period!, d]));
  const unmatched: Dues['unmatched'] = [];
  for (const { entry, periods, amount } of pays) {
    // Fill each period it names up to its plan, in order. What is over goes on the last.
    let left = amount;
    (periods.length ? periods : [null]).forEach((period, n, all) => {
      const d = period ? at.get(period) : undefined;
      const part = n === all.length - 1 ? left : Math.min(left, Math.max(0, (d?.plan ?? 0) - (d?.paid ?? 0)));
      left = round(left - part);
      if (d) d.paid = round(d.paid + part);
      else if (part && !(period && daysAfter(period, until))) unmatched.push({ entryId: entry.id, period, amount: round(part) });
    });
  }
  return { dues, unmatched };
}

/** Paid ahead: the period is after the last day asked for, so it is not a mismatch. */
const daysAfter = (period: Period, until: Day) => (period.length === 7 ? period > monthOf(until) : period > until);

/** How far from a due day a payment can be and still be taken as paying it. */
const REACH: Record<Every, number> = { day: 0, weekday: 3, week: 6, two_weeks: 13, twice_a_month: 14, month: 0, quarter: 45, year: 180 };

/** The period a new entry pays, when the person did not say. Empty: a one-time line, or an extra payment. */
export function choosePeriods(book: Book, item: Item, day: Day, month: Month = monthOf(day)): Period[] {
  const repeat = scheduleOf(item, book.basket.get(item.basketId));
  const every = inForce(repeat, day)?.every;
  if (!every) return [];
  const until = [addDays(day, REACH[every]), lastDay(month)].sort().at(-1)!;
  const open = duesOf(book, item, until).dues.filter((d) => d.state === 'planned');
  if (byMonth(every)) {
    if (open.some((d) => d.period === month)) return [month];
  } else {
    const same = open.find((d) => d.due === day) ?? open.find((d) => d.period === day);
    if (same) return [same.period!];
  }
  const near = open
    .filter((d) => d.paid < d.plan && Math.abs(daysBetween(day, d.due!)) <= REACH[every])
    .sort((a, b) => Math.abs(daysBetween(day, a.due!)) - Math.abs(daysBetween(day, b.due!)) || (a.due! < b.due! ? -1 : 1));
  return near.length ? [near[0].period!] : [];
}

/** The days a period runs over: for how many days are left in it. */
export function spanOf(book: Book, item: Item, period: Period | null): { from: Day; to: Day } | null {
  const basket = book.basket.get(item.basketId) ?? null;
  if (!period) {
    const to = item.dueDate ?? basket?.endsOn;
    return to ? { from: basket?.startsOn && basket.startsOn <= to ? basket.startsOn : `${monthOf(to)}-01`, to } : null;
  }
  const start = period.length === 7 ? `${period}-01` : period;
  const every = inForce(scheduleOf(item, basket), start)?.every;
  if (!every) return null;
  const months = MONTHS[every];
  if (months) return { from: start, to: lastDay(addMonths(monthOf(start), months - 1)) };
  if (every === 'week') return { from: start, to: addDays(start, 6) };
  if (every === 'two_weeks') return { from: start, to: addDays(start, 13) };
  if (every === 'twice_a_month') {
    const next = duesOf({ ...book, changes: [], changesOf: new Map(), entriesFor: new Map(), entriesFrom: new Map() }, item, addDays(start, 31)).dues.find((d) => d.due! > start);
    return { from: start, to: next ? addDays(next.due!, -1) : lastDay(monthOf(start)) };
  }
  return { from: start, to: start };
}

