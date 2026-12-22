// The payouts an investment should have made before today (James, 22 December
// 2026): every expected day, which recorded payment answers it, and what the
// person says about the rest: it came in, it was missed, or it is still owed.
// Pure; tested in test/moneyPastReturns.test.ts.

import { dayKeyOf } from './basketForm';
import { dayOfReturn, type Every } from './investments';

const DAY = 86_400_000;
/** Enough for about ten years of daily payouts. */
const MOST = 4000;
/** How far from its day a payment can still be the one for it. */
const REACH: Record<Every, number> = { day: 1, weekday: 3, week: 3, month: 12, year: 60 };
const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PastDay {
  /** yyyy-MM-dd */
  key: string;
  date: Date;
}

/** Every day a payout was expected, from the first one up to and including `until`. */
export function expectedDays(first: Date, every: Every, until: Date): PastDay[] {
  const end = startOf(until);
  const out: PastDay[] = [];
  for (let n = 0; n < MOST; n++) {
    const date = dayOfReturn(first, every, n);
    if (date > end) break;
    out.push({ key: dayKeyOf(date), date });
  }
  return out;
}

/** The first payout after today. */
export function nextReturn(first: Date, every: Every, now: Date): Date {
  let n = 0;
  while (n < MOST && dayOfReturn(first, every, n) <= now) n++;
  return dayOfReturn(first, every, n);
}

export interface MatchedDays {
  /** The day each payment answers, by payment id. A payment for no expected day is an extra. */
  answers: Map<string, string>;
  /** Days a bigger payment covered as well: one payment for three days answers three. */
  covered: string[];
  /** Expected, with nothing recorded for them. */
  open: PastDay[];
}

/** Puts each recorded payment on the day it was for: the same day first, then the closest one still open. */
export function matchReturns(days: PastDay[], receipts: { id: string; date: Date; amount: number }[], every: Every, each: number): MatchedDays {
  const free = new Map(days.map((d) => [d.key, d]));
  const answers = new Map<string, string>();
  const sorted = [...receipts].sort((a, b) => a.date.getTime() - b.date.getTime());
  const take = (id: string, key: string) => {
    answers.set(id, key);
    free.delete(key);
  };
  for (const r of sorted) if (free.has(dayKeyOf(r.date))) take(r.id, dayKeyOf(r.date));
  for (const r of sorted) {
    if (answers.has(r.id)) continue;
    const at = startOf(r.date).getTime();
    const close = [...free.values()].map((d) => ({ d, gap: Math.abs(d.date.getTime() - at) })).filter((x) => x.gap <= (REACH[every] + 0.5) * DAY).sort((a, b) => a.gap - b.gap)[0];
    if (close) take(r.id, close.d.key);
  }
  const covered: string[] = [];
  for (const r of sorted) {
    let more = answers.has(r.id) && each > 0 ? Math.round(r.amount / each) - 1 : 0;
    // Only the open days right before it, so one large payment never hides an old gap.
    for (const d of [...days].reverse()) {
      if (more <= 0) break;
      if (d.date > r.date || d.key === answers.get(r.id)) continue;
      if (!free.has(d.key)) break;
      covered.push(d.key);
      free.delete(d.key);
      more -= 1;
    }
  }
  return { answers, covered: covered.sort(), open: days.filter((d) => free.has(d.key)) };
}

export type PastState = 'owed' | 'paid' | 'missed';
export interface PastChoice {
  state: PastState;
  amount: number;
}

/** What each open day is: what was said about that day, else what was said about all of them. */
export function pastChoices(open: PastDay[], all: PastState, own: Record<string, PastState>, typed: Record<string, number>, each: number): (PastDay & PastChoice)[] {
  return open.map((d) => ({ ...d, state: own[d.key] ?? all, amount: typed[d.key] ?? each }));
}

export function pastTotals(list: PastChoice[]): Record<PastState, { days: number; amount: number }> {
  const of = (state: PastState) => {
    const some = list.filter((c) => c.state === state);
    return { days: some.length, amount: r2(some.reduce((s, c) => s + c.amount, 0)) };
  };
  return { owed: of('owed'), paid: of('paid'), missed: of('missed') };
}
