// The design's date choices for a date filter (Today, This week, This
// month, Last month, This year, Choose dates) as Dreda's engine values,
// and how a chosen period reads on its chip. Pure.

import { dateRange, type DateValue } from '@/src/core/shared/listQuery/engine';
import { dayKey, shortMonth } from '@/src/shared/lib/dates';

export type PeriodId = 'today' | 'this_week' | 'this_month' | 'last_month' | 'this_year' | 'dates';

/** The design's date choices as engine values. Last month and this year
 *  are written as dates, which Dreda's engine reads the same way. */
export function periodValue(id: Exclude<PeriodId, 'dates'>, now: Date): DateValue {
  if (id === 'today' || id === 'this_week' || id === 'this_month') return { preset: id };
  if (id === 'last_month') {
    return { from: dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: dayKey(new Date(now.getFullYear(), now.getMonth(), 0)) };
  }
  return { from: dayKey(new Date(now.getFullYear(), 0, 1)), to: dayKey(new Date(now.getFullYear(), 11, 31)) };
}

/** Which of the design's date choices a value is, if any. */
export function periodOf(value: DateValue | null | undefined, now: Date): PeriodId | null {
  if (!value) return null;
  if ('preset' in value) return value.preset === 'today' || value.preset === 'this_week' || value.preset === 'this_month' ? value.preset : 'dates';
  for (const id of ['last_month', 'this_year'] as const) {
    const v = periodValue(id, now) as { from: string; to: string };
    if ('from' in value && value.from === v.from && value.to === v.to) return id;
  }
  return 'dates';
}

const SHORT = (d: Date) => `${d.getDate()} ${shortMonth(d)}`;

/** "1 to 15 Dec", "This month", "28 Nov to 3 Dec". */
export function periodLabel(value: DateValue, now: Date): string {
  const id = periodOf(value, now);
  const named: Record<string, string> = { today: 'Today', this_week: 'This week', this_month: 'This month', last_month: 'Last month', this_year: 'This year' };
  if (id && id !== 'dates') return named[id];
  const [a, b] = dateRange(value, now);
  if (a.toDateString() === b.toDateString()) return SHORT(a);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()} to ${SHORT(b)}`;
  return `${SHORT(a)} to ${SHORT(b)}`;
}
