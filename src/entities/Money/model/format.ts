// Money as Dredda writes it: whole francs, groups of three split by a
// thin space ("600 000"), "FCFA" after the amount only where the design
// shows it. Pure, tested in test/money.test.ts.

import { shortMonth } from '@/src/shared/lib/dates';

const THIN = '\u202f';

/** How groups of three are split: a thin space unless the person chose
 *  otherwise in Preferences (model/numberStyle.ts sets it on this device). */
let group = THIN;
export type NumberStyle = 'space' | 'comma' | 'dot';
export function setNumberStyle(style: NumberStyle): void {
  group = style === 'comma' ? ',' : style === 'dot' ? '.' : THIN;
}

export function amount(n: number): string {
  const whole = Math.round(Math.abs(n));
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return n < -0.5 ? `-${grouped}` : grouped;
}

const MARK = '\u2063';
/** An amount inside a sentence, marked so the page can hide it with the others. */
export const marked = (n: number) => `${MARK}${amount(n)}${MARK}`;
/** Splits a sentence into words and amounts. */
export const wordParts = (text: string) => text.split(MARK).map((value, i) => ({ value, money: i % 2 === 1 }));
export const plainWords = (text: string) => text.split(MARK).join('');

export function signed(n: number): string {
  return n > 0.5 ? `+${amount(n)}` : amount(n);
}

/** What follows a shown amount: FCFA, or the display currency's code
 *  (build brief D4). Set by the app shell before anything is drawn. */
let unitLabel = 'FCFA';
export function setDisplayUnit(label: string): void {
  unitLabel = label || 'FCFA';
}
export const unit = () => unitLabel;

/** An amount with its unit: "600 000 FCFA", "1 560 000 NGN". */
export function fcfa(n: number): string {
  return `${amount(n)} ${unitLabel}`;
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
