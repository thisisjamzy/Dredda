// Payments over time (design: Investments, section 6; James, 24 December
// 2026). An investment paid on a schedule, money put in (a tontine) or
// returns received: every due day from the first payment to today, and what
// happened on it. Recorded payments always win; then the stretches people
// marked (paid before Dredda, or missed); the rest is still open. Everything
// on the page, the dialogs and the reports comes from daysOf. Pure; tested
// in test/moneyInvestmentDays.test.ts.

import { dayOfReturn } from '@/src/core/shared/budget/investmentReturns';
import { dayKeyOf } from './basketForm';
import { amount } from './format';
import type { Every, InvestmentEntry, InvestmentSource } from './investments';

export type Side = 'put' | 'return';
export type ScheduleEvery = Exclude<Every, 'year'>;

/** The usual amount, from a day on (yyyy-MM-dd). The first one starts with the first payment. */
export interface AmountFrom {
  from: string;
  amount: number;
}

export interface PutPlan {
  amounts: AmountFrom[];
  every: ScheduleEvery;
  first: Date;
  walletId: string | null;
}

export interface PaymentPeriod {
  id: string;
  kind: 'before_dredda' | 'missed';
  /** yyyy-MM-dd, both ends included. */
  from: string;
  to: string;
  note: string;
  side: Side;
}

export interface PaymentCover {
  entryId: string;
  days: string[];
}

/**
 * paid: its own entry on its own day. late: paid by an entry on a later day.
 * ahead: paid by an entry on an earlier day. before: in a paid-before-Dredda
 * stretch. missed: marked as missed. today: due today, not paid yet. open: a
 * past day nobody has accounted for.
 */
export type DayState = 'paid' | 'late' | 'ahead' | 'before' | 'missed' | 'today' | 'open';

export interface DueDay {
  key: string;
  date: Date;
  amount: number;
  state: DayState;
  /** The entry that paid it. */
  entryId: string | null;
  /** The day that entry was made, when it is not this one. */
  paidOn: Date | null;
}

export interface Tally {
  count: number;
  amount: number;
}

export interface Bucket {
  /** yyyy-MM for a month, the Monday's yyyy-MM-dd for a week. */
  key: string;
  label: string;
  due: number;
  /** Paid with entries in Dredda (on the day, late or ahead). */
  inDredda: number;
  before: number;
  missed: number;
  missedCount: number;
  dueCount: number;
}

export interface Schedule {
  side: Side;
  every: ScheduleEvery;
  first: Date;
  walletId: string | null;
  amounts: AmountFrom[];
}

export interface PaymentDays {
  schedule: Schedule;
  /** Every due day from the first to today, oldest first. */
  days: DueDay[];
  due: Tally;
  /** Paid in any way, before Dredda included. */
  paid: Tally;
  before: Tally;
  missed: Tally;
  /** Past days nobody accounted for. */
  open: Tally;
  today: DueDay | null;
  /** Money paid beyond the due days it covers. */
  extra: number;
  /** The first entry recorded in Dredda for this side. */
  firstEntry: Date | null;
  months: Bucket[];
  weeks: Bucket[];
}

const MOST = 11000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const toDay = (key: string) => new Date(`${key}T00:00`);

/** The amount in force on a day: the latest change on or before it, or the first one. */
export function amountOn(amounts: AmountFrom[], key: string): number {
  if (amounts.length === 0) return 0;
  const sorted = [...amounts].sort((a, b) => a.from.localeCompare(b.from));
  let out = sorted[0].amount;
  for (const a of sorted) if (a.from <= key) out = a.amount;
  return out;
}

/** The schedule for one side, or null when there is none (a return plan as a percentage counts what was put in by then). */
export function scheduleOf(s: InvestmentSource, side: Side): Schedule | null {
  if (side === 'put') {
    const p = s.putPlan;
    return p && p.amounts.length ? { side, every: p.every, first: p.first, walletId: p.walletId, amounts: p.amounts } : null;
  }
  const p = s.plan;
  if (!p || p.every === 'year') return null;
  const putIn = (s.opening?.putIn ?? 0) + s.entries.filter((e) => e.part === 'put_in' || e.part === 'reinvested').reduce((t, e) => t + e.amount, 0);
  const each = p.mode === 'fixed' ? p.value : r2((putIn * p.value) / 100);
  return { side, every: p.every, first: p.first, walletId: p.walletId, amounts: [{ from: dayKeyOf(p.first), amount: each }] };
}

/** The sides an investment has a schedule for, money put in first. */
export const sidesOf = (s: InvestmentSource): Side[] => (['put', 'return'] as Side[]).filter((side) => scheduleOf(s, side));

/** Due days from the first payment up to and including `until`. */
export function dueDays(first: Date, every: ScheduleEvery, until: Date): Date[] {
  const end = startOf(until);
  const out: Date[] = [];
  for (let n = 0; n < MOST; n++) {
    const d = dayOfReturn(first, every, n);
    if (d > end) break;
    out.push(d);
  }
  return out;
}

const entriesOf = (s: InvestmentSource, side: Side) => s.entries.filter((e) => (side === 'put' ? e.part === 'put_in' : e.part === 'return')).sort((a, b) => a.date.getTime() - b.date.getTime());

/** The Monday of a day's week. */
export function mondayOf(d: Date): Date {
  const day = d.getDay();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - (day === 0 ? 6 : day - 1));
}

export function daysOf(s: InvestmentSource, side: Side, now: Date): PaymentDays | null {
  const schedule = scheduleOf(s, side);
  if (!schedule) return null;
  const today = startOf(now);
  const todayKey = dayKeyOf(today);
  const days: DueDay[] = dueDays(schedule.first, schedule.every, today).map((date) => {
    const key = dayKeyOf(date);
    return { key, date, amount: amountOn(schedule.amounts, key), state: 'open', entryId: null, paidOn: null };
  });
  const at = new Map(days.map((d) => [d.key, d]));
  const taken = new Set<string>();
  const entries = entriesOf(s, side);
  const covers = new Map((s.covers ?? []).map((c) => [c.entryId, c.days]));
  let extra = 0;

  const pay = (d: DueDay, e: InvestmentEntry) => {
    const own = dayKeyOf(e.date);
    // A settled return (already in the wallets) was not recorded on a day of its own.
    d.state = e.walletId === '' || own === d.key ? 'paid' : own > d.key ? 'late' : 'ahead';
    d.entryId = e.id;
    d.paidOn = d.state === 'paid' ? null : startOf(e.date);
    taken.add(d.key);
  };

  for (const e of entries) {
    const listed = covers.get(e.id) ?? (side === 'return' && e.due ? [e.due] : [dayKeyOf(e.date)]);
    let used = 0;
    for (const k of listed) {
      const d = at.get(k);
      if (d && !taken.has(k)) {
        pay(d, e);
        used += d.amount;
      }
    }
    // Paid after today for a day still to come: it counts as money in, beyond the due days.
    extra += Math.max(0, e.amount - used);
  }

  // Later stretches win over earlier ones where they overlap.
  const periods = (s.periods ?? []).filter((p) => p.side === side);
  const missed = new Set(side === 'return' ? s.missed : []);
  for (const d of days) {
    if (taken.has(d.key)) continue;
    const p = [...periods].reverse().find((x) => x.from <= d.key && d.key <= x.to);
    if (p) d.state = p.kind === 'missed' ? 'missed' : 'before';
    else if (missed.has(d.key)) d.state = 'missed';
    else if (d.key === todayKey) d.state = 'today';
  }

  const tally = (pick: (d: DueDay) => boolean): Tally => {
    const list = days.filter(pick);
    return { count: list.length, amount: r2(list.reduce((t, d) => t + d.amount, 0)) };
  };
  const isPaid = (d: DueDay) => d.state === 'paid' || d.state === 'late' || d.state === 'ahead' || d.state === 'before';

  const bucket = (keyOf: (d: DueDay) => string, labelOf: (d: DueDay) => string): Bucket[] => {
    const out = new Map<string, Bucket>();
    for (const d of days) {
      const k = keyOf(d);
      const b = out.get(k) ?? { key: k, label: labelOf(d), due: 0, inDredda: 0, before: 0, missed: 0, missedCount: 0, dueCount: 0 };
      b.due = r2(b.due + d.amount);
      b.dueCount += 1;
      if (d.state === 'before') b.before = r2(b.before + d.amount);
      else if (isPaid(d)) b.inDredda = r2(b.inDredda + d.amount);
      else if (d.state === 'missed') {
        b.missed = r2(b.missed + d.amount);
        b.missedCount += 1;
      }
      out.set(k, b);
    }
    return [...out.values()];
  };

  return {
    schedule,
    days,
    due: tally(() => true),
    paid: tally(isPaid),
    before: tally((d) => d.state === 'before'),
    missed: tally((d) => d.state === 'missed'),
    open: tally((d) => d.state === 'open'),
    today: days.find((d) => d.key === todayKey && d.state === 'today') ?? null,
    extra: r2(extra),
    firstEntry: entries.find((e) => e.walletId !== '')?.date ?? null,
    months: bucket(
      (d) => d.key.slice(0, 7),
      (d) => MONTHS[d.date.getMonth()],
    ),
    weeks: bucket(
      (d) => dayKeyOf(mondayOf(d.date)),
      (d) => {
        const m = mondayOf(d.date);
        return `${m.getDate()} ${MONTHS[m.getMonth()]}`;
      },
    ),
  };
}

/** How many usual payments an amount is, when it is a whole number of two or more. */
export function paymentsIn(n: number, each: number): number {
  if (each <= 0 || n <= 0) return 0;
  const k = Math.round(n / each);
  return k >= 2 && Math.abs(n - k * each) < 0.5 ? k : 0;
}

export interface CoverChoice {
  id: 'back' | 'ahead' | 'only';
  days: string[];
  title: string;
  note: string;
}

const short = (key: string) => {
  const d = toDay(key);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
const listWords = (keys: string[]) => {
  const words = [...keys].sort().map(short);
  return words.length <= 1 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
};

/**
 * One payment of several usual amounts on a day (design: Record a payment,
 * several days): the unpaid days before it, the days after it, or only its
 * own day with the rest as extra money.
 */
export function coverChoices(p: PaymentDays, day: string, n: number): CoverChoice[] {
  const each = amountOn(p.schedule.amounts, day);
  const k = paymentsIn(n, each);
  if (!k) return [];
  const isDue = (key: string) => p.days.some((d) => d.key === key);
  const own = isDue(day) && !p.days.some((d) => d.key === day && d.entryId) ? [day] : [];
  const free = p.days.filter((d) => d.key < day && !d.entryId && (d.state === 'open' || d.state === 'missed' || d.state === 'today')).map((d) => d.key);
  const back = [...own, ...free.slice(-(k - own.length))].sort();
  // Days after it: the schedule goes on past today.
  const later = dueDays(p.schedule.first, p.schedule.every, new Date(toDay(day).getTime() + (k + 2) * 40 * 86_400_000))
    .map(dayKeyOf)
    .filter((key) => key > day && !p.days.some((d) => d.key === key && d.entryId))
    .slice(0, k - own.length);
  const ahead = [...own, ...later];
  const out: CoverChoice[] = [];
  if (back.length === k && free.length > 0)
    out.push({ id: 'back', days: back, title: listWords(back), note: `${back.length - own.length === 1 ? 'The unpaid day' : `The ${back.length - own.length} unpaid days`} before it${own.length ? `, and ${short(day)}` : ''}` });
  if (ahead.length === k) out.push({ id: 'ahead', days: ahead, title: listWords(ahead), note: `${own.length ? `${short(day)} and the` : 'The'} next ${ahead.length - own.length === 1 ? 'unpaid day' : `${ahead.length - own.length} unpaid days`}, paid ahead` });
  if (own.length) out.push({ id: 'only', days: own, title: `Only ${short(day)}`, note: `The other ${amount(n - each)} counts as extra money` });
  return out;
}

/** How many due days a stretch holds, and what they come to. */
export function periodTally(p: PaymentDays, from: string, to: string): Tally {
  const list = p.days.filter((d) => d.key >= from && d.key <= to);
  return { count: list.length, amount: r2(list.reduce((t, d) => t + d.amount, 0)) };
}

/** The words for one stretch: "Missed, 14 payments" and "Mon 10 Aug to Sun 23 Aug". */
export function periodWords(p: PaymentDays, period: PaymentPeriod): { title: string; dates: string } {
  const t = periodTally(p, period.from, period.to);
  const n = `${t.count} ${t.count === 1 ? 'payment' : 'payments'}`;
  return {
    title: period.kind === 'missed' ? `Missed, ${n}` : `Paid before Dredda, ${n}`,
    dates: period.from === period.to ? short(period.from) : `${short(period.from)} to ${short(period.to)}`,
  };
}

/** "5 050 every day", for the schedule line. */
export const EVERY_WORDS: Record<ScheduleEvery, string> = { day: 'every day', weekday: 'every weekday', week: 'every week', month: 'every month' };

export const STATE_WORDS: Record<DayState, string> = {
  paid: 'Paid',
  late: 'Paid late',
  ahead: 'Paid ahead',
  before: 'Paid before Dredda',
  missed: 'Missed',
  today: 'Due today',
  open: 'Not accounted for',
};

export { short as shortDayKey };

/** One day on an investment's calendar (James, 27 December 2026): what was
 *  due, and every entry for it, the one that paid it and any made that day. */
export interface DayRecord {
  key: string;
  date: Date;
  side: Side;
  /** The due day, or null when nothing was due. */
  due: DueDay | null;
  entries: InvestmentEntry[];
}

export function dayRecord(s: InvestmentSource, side: Side, key: string, now: Date): DayRecord {
  const due = daysOf(s, side, now)?.days.find((d) => d.key === key) ?? null;
  const ids = new Set<string>();
  const entries: InvestmentEntry[] = [];
  const add = (e: InvestmentEntry | undefined) => {
    if (e && !ids.has(e.id)) {
      ids.add(e.id);
      entries.push(e);
    }
  };
  add(s.entries.find((e) => e.id === due?.entryId));
  for (const e of s.entries) if (dayKeyOf(e.date) === key) add(e);
  return { key, date: new Date(`${key}T00:00`), side, due, entries };
}
