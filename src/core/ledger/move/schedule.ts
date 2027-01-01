// How an old line's schedule becomes the ledger's: dated repeats, amounts,
// kinds and sources, and a change for each month that was different. Pure.

import { dayIn as dayOfInstant } from '@/src/core/viewmodels/transactionTime';
import { itemSchedule, parseRRule } from '@/src/core/shared/budget/cadence';
import type { FirestoreBucket, FirestoreBucketLineItem, Frequency } from '@/src/core/shared/firestore/types';
import { addMonths, dayOfMonth, lastDay, monthOf, weekdayOf } from '../days';
import { ALWAYS } from '../make';
import type { Day, Every, Item, Month, Repeat } from '../types';

type OldItem = Omit<FirestoreBucketLineItem, 'id'> & { id: string };
export type Dated = { toDate(): Date } | null | undefined;

export const dayFrom = (t: Dated, zone: string): Day | null => (t && typeof t.toDate === 'function' ? dayOfInstant(t.toDate(), zone) : null);

const EVERY: Partial<Record<Frequency, Every>> = { Daily: 'day', Weekly: 'week', Monthly: 'month', Quarterly: 'quarter', Yearly: 'year' };

/** The ledger's word for a frequency and its interval. null when it has none. */
export function everyOf(frequency: Frequency, interval: number, rule: string | null | undefined, anchor: Day): { every: Every; days: number[] } | null {
  const own = [dayOfMonth(anchor)];
  if (rule) {
    const r = parseRRule(rule);
    if (!r || r.count || r.byMonth.length || r.byDay.some((d) => d.nth)) return null;
    const week = r.byDay.map((d) => d.day || 7).sort((a, b) => a - b);
    if (week.join() === '1,2,3,4,5' && r.interval === 1 && (r.freq === 'WEEKLY' || r.freq === 'DAILY')) return { every: 'weekday', days: [] };
    if (r.freq === 'WEEKLY' && week.length <= 1 && (!week.length || week[0] === weekdayOf(anchor))) return everyOf('Weekly', r.interval, null, anchor);
    if (r.freq === 'MONTHLY' && !week.length && r.interval === 1 && r.byMonthDay.length === 2) return { every: 'twice_a_month', days: r.byMonthDay.map((d) => (d < 0 ? 31 : d)) };
    if (r.freq === 'MONTHLY' && !week.length && r.byMonthDay.length <= 1) {
      const m = everyOf('Monthly', r.interval, null, anchor);
      return m && { ...m, days: r.byMonthDay.length ? [r.byMonthDay[0] < 0 ? 31 : r.byMonthDay[0]] : own };
    }
    if (!week.length && !r.byMonthDay.length) return everyOf(r.freq === 'DAILY' ? 'Daily' : r.freq === 'YEARLY' ? 'Yearly' : 'Weekly', r.interval, null, anchor);
    return null;
  }
  const n = Math.max(1, Math.round(interval) || 1);
  if (frequency === 'Weekly' && n === 2) return { every: 'two_weeks', days: [] };
  if (frequency === 'Monthly' && n === 3) return { every: 'quarter', days: own };
  if (frequency === 'Monthly' && n === 12) return { every: 'year', days: own };
  const every = n === 1 ? EVERY[frequency] : undefined;
  return every ? { every, days: ['month', 'quarter', 'year'].includes(every) ? own : [] } : null;
}

const later = (a: Day, b: Day | null) => (b && b > a ? b : a);
const sooner = (a: Day | null, b: Day | null) => (a && b ? (a < b ? a : b) : (a ?? b));

export interface OldSchedule {
  /** null: one time. */
  repeat: Repeat[] | null;
  dueDate: Day | null;
  /** The ledger has no word for it (every 2 months, the second Tuesday). */
  unknown: string | null;
}

/**
 * When a line is due. A line that followed its basket gets the schedule
 * as its own, because its day was its own. `lastMonth` stops the lines of
 * an archived basket.
 */
export function scheduleFrom(item: OldItem, basket: Omit<FirestoreBucket, 'id'> | null, zone: string, lastMonth: Month | null = null): OldSchedule {
  const spec = itemSchedule(item, basket);
  const dueDate = dayFrom(item.dueDate, zone);
  if (!spec) return { repeat: null, dueDate, unknown: null };
  const anchor = dueDate ?? `${spec.anchor.getFullYear()}-${String(spec.anchor.getMonth() + 1).padStart(2, '0')}-01`;
  if (spec.frequency === 'Once' && !spec.rule) return { repeat: null, dueDate: anchor, unknown: null };
  const how = everyOf(spec.frequency, spec.interval, spec.rule, anchor);
  if (!how) return { repeat: null, dueDate: anchor, unknown: spec.rule ?? `${spec.frequency}, every ${spec.interval}` };
  const end = spec.endDate ? dayOfInstant(spec.endDate, zone) : null;
  const monthly = ['month', 'quarter', 'year'].includes(how.every);
  const until = sooner(sooner(end && monthly ? lastDay(monthOf(end)) : end, item.retiredAfter ? lastDay(item.retiredAfter) : null), lastMonth ? lastDay(lastMonth) : null);
  let from = later(anchor, item.activeFrom ? `${item.activeFrom}-01` : null);
  if (from !== anchor && !monthly) from = nextOnGrid(anchor, how.every, from);
  if (from !== anchor && monthly) {
    // Start on the first month the schedule really lands in.
    const step = how.every === 'quarter' ? 3 : how.every === 'year' ? 12 : 1;
    let m = monthOf(anchor);
    while (`${m}-31` < from) m = addMonths(m, step);
    from = `${m}-01`;
  }
  const repeat: Repeat[] = [{ from, every: how.every, days: how.days, until }];
  if (monthly) {
    for (const [month, c] of Object.entries(item.changesFrom ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (c.dueDay == null) continue;
      // A change from before it started is simply its day.
      if (`${month}-01` <= from) repeat[repeat.length - 1].days = [c.dueDay];
      else repeat.push({ from: `${month}-01`, every: how.every, days: [c.dueDay], until });
    }
    // A changed day keeps the first due day in its month.
    if (repeat[0].days[0] !== dayOfMonth(anchor)) repeat[0].from = `${monthOf(from)}-01`;
  }
  return { repeat, dueDate: null, unknown: null };
}

function nextOnGrid(anchor: Day, every: Every, from: Day): Day {
  const gap = every === 'week' ? 7 : every === 'two_weeks' ? 14 : 1;
  const days = Math.round((Date.parse(from) - Date.parse(anchor)) / 86_400_000);
  return new Date(Date.parse(anchor) + Math.ceil(days / gap) * gap * 86_400_000).toISOString().slice(0, 10);
}

/** The amount, with the day each one starts. */
export function amountsFrom(first: number, changes: Record<string, { amount?: number }> | null | undefined): Item['amounts'] {
  const out: Item['amounts'] = [{ from: ALWAYS, amount: first }];
  for (const [month, c] of Object.entries(changes ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))) if (c.amount != null) out.push({ from: `${month}-01`, amount: c.amount });
  return out;
}
