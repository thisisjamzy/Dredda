// What one line says about itself: due, late, left, finished, over. The
// line's behaviour decides, and nothing else may (issue 34). Pure.

import type { Book } from './book';
import { addDays, daysBetween, weekdayOf } from './days';
import { round } from './make';
import { inForce, spanOf, type Due } from './periods';
import type { Behaviour, Day, Item } from './types';

export type LineIs =
  | 'paid' // or came in, or saved
  | 'due'
  | 'late'
  | 'behind' // savings only: never late
  | 'left' // bit by bit: money still to spend, or to come in
  | 'finished' // bit by bit: all used
  | 'over'
  | 'ready' // if needed, not used
  | 'used' // if needed, some of it used
  | Exclude<Due['state'], 'planned'>;

export interface LineState {
  is: LineIs;
  behaviour: Behaviour;
  /** Still to pay, spend, save or come in. */
  left: number;
  /** Only the part above the plan. */
  over: number;
  /** Bit by bit, on set days: about how much a day. null when it makes no sense. */
  perDay: number | null;
  /** Days left to spend on, or days left in the period. null when not bit by bit. */
  daysLeft: number | null;
  /** 80% used, finished or over. */
  warn: boolean;
  /** Belongs in the payments calendar and in reminders. */
  inCalendar: boolean;
}

export const behaviourOn = (item: Item, day: Day): Behaviour => inForce(item.behaviour, day)?.is ?? 'at_once';

const WARN_AT = 0.8;

function spends(item: Item, day: Day): boolean {
  if (item.spendDays === 'working') return weekdayOf(day) <= 5;
  return Array.isArray(item.spendDays) ? item.spendDays.includes(weekdayOf(day)) : true;
}

export function lineState(book: Book, item: Item, due: Due, today: Day): LineState {
  const span = spanOf(book, item, due.period);
  const behaviour = behaviourOn(item, due.due ?? span?.from ?? today);
  const left = round(Math.max(0, due.plan - due.paid));
  const over = round(Math.max(0, due.paid - due.plan));
  const base = { behaviour, left, over, perDay: null, daysLeft: null, warn: false, inCalendar: false };
  if (due.state !== 'planned') return { ...base, is: due.state, left: 0, over: 0 };
  const billed = (behaviour === 'at_once' || behaviour === 'in_parts') && due.due != null;

  // More than expected coming in, or more saved, is not a problem.
  if (item.direction !== 'out') {
    if (left === 0) return { ...base, is: 'paid', inCalendar: billed };
    if (behaviour === 'bit_by_bit') return { ...base, is: 'left', daysLeft: daysFrom(span, today) };
    const passed = due.due != null && today > due.due;
    return { ...base, is: passed ? (item.direction === 'in' ? 'late' : 'behind') : 'due', inCalendar: billed };
  }

  if (over > 0) return { ...base, is: 'over', warn: true, inCalendar: billed };
  if (behaviour === 'at_once' || behaviour === 'in_parts') {
    if (left === 0) return { ...base, is: 'paid', inCalendar: billed };
    return { ...base, is: due.due && today > due.due ? 'late' : 'due', inCalendar: billed };
  }
  if (behaviour === 'if_needed') return { ...base, is: left === 0 ? 'finished' : due.paid > 0 ? 'used' : 'ready', warn: left === 0 && due.plan > 0 };
  if (left === 0) return { ...base, is: 'finished', daysLeft: daysFrom(span, today), warn: due.plan > 0 };
  const warn = due.paid >= due.plan * WARN_AT;
  if (!span || item.spendDays == null || item.spendDays === 'any') return { ...base, is: 'left', daysLeft: daysFrom(span, today), warn };
  let days = 0;
  for (let d = today > span.from ? today : span.from; d <= span.to; d = addDays(d, 1)) if (spends(item, d)) days += 1;
  return { ...base, is: 'left', daysLeft: days, perDay: days ? Math.round(left / days) : null, warn };
}

const daysFrom = (span: { from: Day; to: Day } | null, today: Day): number | null => (span ? Math.max(0, daysBetween(today > span.from ? today : span.from, span.to) + 1) : null);

/** One payment on a line already part spent: how much is within the plan and how much is over. */
export function splitOver(plan: number, before: number, amount: number): { within: number; over: number } {
  const over = round(Math.max(0, before + amount - plan) - Math.max(0, before - plan));
  return { within: round(amount - over), over };
}
