// Money as Dredda writes it: whole francs, groups of three split by a
// thin space ("600 000"), "FCFA" after the amount only where the design
// shows it. Pure, tested in test/money.test.ts.

import { shortMonth } from '@/src/shared/lib/dates';

const THIN = '\u202f';

export function amount(n: number): string {
  const whole = Math.round(Math.abs(n));
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, THIN);
  return n < -0.5 ? `-${grouped}` : grouped;
}

export function signed(n: number): string {
  return n > 0.5 ? `+${amount(n)}` : amount(n);
}

export function fcfa(n: number): string {
  return `${amount(n)} FCFA`;
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short' });
export { shortMonth } from '@/src/shared/lib/dates';
const MONTH_LONG = new Intl.DateTimeFormat('en-GB', { month: 'long' });

/** "Wed 30 Dec" */
export function shortDay(d: Date): string {
  return `${DAY.format(d)} ${d.getDate()} ${shortMonth(d)}`;
}

/** "15 Dec 2026, 09:12" */
export function dayAndTime(d: Date): string {
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${d.getDate()} ${shortMonth(d)} ${d.getFullYear()}, ${t}`;
}

/** "Tuesday 15 December 2026" */
export function longDate(d: Date): string {
  return `${d.toLocaleString('en-GB', { weekday: 'long' })} ${d.getDate()} ${MONTH_LONG.format(d)} ${d.getFullYear()}`;
}

export function monthName(d: Date): string {
  return MONTH_LONG.format(d);
}
