// The days an investment should pay, and how much each time. Pure: read by
// the Investments pages and by the month budget, so both agree. Tested in
// test/moneyInvestments.test.ts and test/otherIncome.test.ts.

/** `weekday` is Monday to Friday. */
export type ReturnEvery = 'day' | 'weekday' | 'week' | 'month' | 'year';

export interface ReturnPlan {
  mode: 'fixed' | 'percent';
  /** An amount, or a percentage of what is put in. */
  value: number;
  every: ReturnEvery;
  first: Date;
  /** Returns expected before this day are not tracked. */
  from: Date;
}

/** The nth expected day. The 31st stays the last day of a shorter month. */
export function dayOfReturn(first: Date, every: ReturnEvery, n: number): Date {
  const [y, m, d] = [first.getFullYear(), first.getMonth(), first.getDate()];
  if (every === 'day') return new Date(y, m, d + n);
  if (every === 'weekday') {
    // Counted from the Monday of its week; a first day on a weekend waits for Monday.
    const day = first.getDay();
    const monday = day === 0 ? d + 1 : day === 6 ? d + 2 : d - (day - 1);
    const at = (day === 0 || day === 6 ? 0 : day - 1) + n;
    return new Date(y, m, monday + Math.floor(at / 5) * 7 + (at % 5));
  }
  if (every === 'week') return new Date(y, m, d + n * 7);
  const months = every === 'year' ? n * 12 : n;
  const last = new Date(y, m + months + 1, 0).getDate();
  return new Date(y, m + months, Math.min(d, last));
}

/** How many steps to look through: enough for a daily return over 30 years. */
const MOST = 11000;
const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export interface ReturnDay {
  /** yyyy-MM-dd */
  key: string;
  date: Date;
  amount: number;
}

/** Every return expected in a month (yyyy-MM), paid or not; days marked missed are left out. */
export function returnsInMonth(plan: ReturnPlan | null, month: string, opts: { putIns: { date: Date; amount: number }[]; opening: number; until: Date | null; missed: string[] }): ReturnDay[] {
  if (!plan) return [];
  const [y, m] = month.split('-').map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 1);
  const from = new Date(plan.from.getFullYear(), plan.from.getMonth(), plan.from.getDate());
  const missed = new Set(opts.missed);
  const out: ReturnDay[] = [];
  for (let n = 0; n < MOST; n++) {
    const date = dayOfReturn(plan.first, plan.every, n);
    if (date >= end || (opts.until && date > opts.until)) break;
    if (date < start || date < from) continue;
    const key = keyOf(date);
    if (missed.has(key)) continue;
    // A percentage is of what was put in by that day.
    const base = opts.opening + opts.putIns.filter((p) => p.date < new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)).reduce((s, p) => s + p.amount, 0);
    const amount = plan.mode === 'fixed' ? plan.value : Math.round(base * plan.value) / 100;
    if (amount > 0.5) out.push({ key, date, amount });
  }
  return out;
}
